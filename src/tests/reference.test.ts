import { beforeAll, describe, expect, it } from 'vitest'
import { chapterById } from '../data/textbook'
import { refBooks, refEntries, refEntryById } from '../data/reference'
import { missionsUsing, prepareExample, searchEntries, sqlStep } from '../game/reference'
import { formatSql, parseSqlTable } from '../sql/format'
import { linuxErrno } from '../python/runner'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Commit hashes and dates change with every run; the rest must match the book exactly. */
const normalize = (s: string) =>
  s
    .replace(/\b[0-9a-f]{40}\b/g, '<oid>')
    .replace(/\b[0-9a-f]{7}\b/g, '<hash>')
    .replace(/^((?:\|\s*)*)Date: .*$/gm, '$1Date: <date>')
    .replace(/ in \d+\.\d+s\b/g, ' in <time>s')

describe('레퍼런스 책 구성', () => {
  it('기초 네 권은 15개씩, 데이터 플랫폼 책은 9~12개씩', () => {
    expect(refBooks.map((b) => [b.id, b.entries.length, !!b.soon])).toEqual([
      ['linux', 29, false],
      ['git', 20, false],
      ['sql', 18, false],
      ['python', 17, false],
      ['redis', 12, false],
      ['mongo', 12, false],
      ['kafka', 10, false],
      ['duck', 10, false],
      ['pipeline', 11, false],
      ['docs', 3, false],
      ['infra', 11, false],
    ])
  })

  it('항목 id 는 겹치지 않고, 연결된 위키 장 · 관련 항목은 실제로 있다', () => {
    expect(new Set(refEntries.map((e) => e.id)).size).toBe(refEntries.length)
    for (const e of refEntries) {
      expect(e.syntax.length, e.id).toBeGreaterThan(0)
      expect(e.examples.length, e.id).toBeGreaterThan(0)
      for (const c of e.chapters) expect(chapterById[c], `${e.id} → ${c}`).toBeTruthy()
      for (const s of e.seeAlso) expect(refEntryById[s], `${e.id} → ${s}`).toBeTruthy()
    }
  })

  it('이 명령을 쓰는 업무를 풀이에서 찾는다', () => {
    expect(missionsUsing(refEntryById['git-commit']!).length).toBeGreaterThan(3)
    expect(missionsUsing(refEntryById['grep']!).map((m) => m.id)).toContain('api-timeout-logs')
    // `git` 은 `git status` 가 아니고, 파이프 뒤의 명령도 센다
    expect(missionsUsing(refEntryById['wc']!).length).toBeGreaterThan(0)
    // SQL · Python 은 풀이의 SQL · 코드에서 찾는다
    expect(missionsUsing(refEntryById['sql-group-by']!).length).toBeGreaterThan(1)
    expect(missionsUsing(refEntryById['sql-transaction']!).length).toBeGreaterThan(0)
    expect(missionsUsing(refEntryById['sql-select']!).length).toBeGreaterThan(
      missionsUsing(refEntryById['sql-join']!).length,
    )
    // 데이터 플랫폼 책도 업무 풀이와 이어진다
    expect(missionsUsing(refEntryById['duck-hive']!).length).toBeGreaterThan(0)
    expect(missionsUsing(refEntryById['pipe-idempotent']!).map((m) => m.id)).toContain('mart-backfill-idempotent')
    // 클러스터 · 배포 책도
    expect(missionsUsing(refEntryById['yarn']!).map((m) => m.id)).toContain('yarn-container-oom')
    expect(missionsUsing(refEntryById['hdfs-dfs']!).map((m) => m.id)).toContain('hdfs-small-files')
  })

  it('검색은 이름 · 한 줄 설명 · 본문에서', () => {
    expect(searchEntries('linux', '정렬').map((e) => e.id)).toContain('sort')
    expect(searchEntries('git', 'STASH').map((e) => e.id)).toEqual(['git-stash'])
    expect(searchEntries('linux', '').length).toBe(29)
    expect(searchEntries('sql', 'having').map((e) => e.id)).toEqual(['sql-having'])
    expect(searchEntries('python', '파일').map((e) => e.id)).toContain('py-open-read')
    expect(searchEntries('redis', '락').map((e) => e.id)).toContain('redis-set')
    expect(searchEntries('kafka', 'LAG').map((e) => e.id)).toContain('kafka-groups-describe')
    expect(searchEntries('pipeline', '멱등').map((e) => e.id)).toContain('pipe-idempotent')
    expect(searchEntries('infra', '메모리').map((e) => e.id)).toContain('yarn')
  })
})

describe('SQL 결과 글자', () => {
  it('콘솔처럼: 표 · 영향받은 행 · 에러', () => {
    const table = {
      columns: ['grade', 'n'],
      rows: [
        { grade: 'VIP', n: 12 },
        { grade: null, n: 0 },
      ],
      affected: 0,
    }
    expect(formatSql([table], null)).toBe(['grade | n', 'VIP | 12', 'NULL | 0', '(2행)'].join('\n'))
    expect(formatSql([{ columns: [], rows: [], affected: 3 }], null)).toBe('완료 · 3행 영향')
    expect(formatSql([], 'syntax error')).toBe('ERROR: syntax error')
    expect(parseSqlTable(['grade | n', 'VIP | 12', '(1행)'].join('\n'))).toEqual({
      columns: ['grade', 'n'],
      rows: [['VIP', '12']],
      footer: '(1행)',
    })
    expect(parseSqlTable('완료 · 3행 영향')).toBeNull()
  })

  it('파이썬 OS 에러 번호는 리눅스 번호로', () => {
    expect(linuxErrno('FileNotFoundError: [Errno 44] No such file')).toBe('FileNotFoundError: [Errno 2] No such file')
    expect(linuxErrno('[Errno 999] x')).toBe('[Errno 999] x')
  })
})

describe('예시는 실제로 실행해서 책과 같은 결과가 나온다', () => {
  // DuckDB loads once per run and says so the first time; load it before any example prints.
  beforeAll(async () => {
    await (await import('../duck/backend')).duckBackend()
  }, 60_000)

  for (const e of refEntries) {
    for (const [i, ex] of e.examples.entries()) {
      if (ex.readOnly) continue
      it(`${e.name} — ${ex.title}`, async () => {
        const t = testWorkspace(freshDisk())
        await prepareExample(t.ws, ex, (l) => t.shell.run(l), e.book)
        for (const step of ex.steps) {
          const from = t.output.length
          if (e.book === 'sql') {
            expect(await sqlStep(t.ws, step.cmd), `${e.id} 예시 ${i + 1}: ${step.cmd}`).toBe(step.out)
            continue
          }
          await t.shell.run(step.cmd)
          const got = plainText(t.output.slice(from).join('')).trimEnd()
          expect(normalize(got), `${e.id} 예시 ${i + 1}: ${step.cmd}`).toBe(normalize(step.out))
        }
      }, 30_000)
    }
  }

  it('읽기 전용 예시는 이 PC에서 실제로 실행되지 않는 명령이다', async () => {
    const readOnly = refEntries.flatMap((e) => e.examples.filter((x) => x.readOnly).map((x) => ({ e, x })))
    expect(readOnly.length).toBeGreaterThan(0)
    for (const { x } of readOnly) {
      const t = testWorkspace(freshDisk())
      await prepareExample(t.ws, x, (l) => t.shell.run(l))
      const from = t.output.length
      await t.shell.run(x.steps[0]!.cmd)
      expect(plainText(t.output.slice(from).join(''))).toMatch(/hint|지원하지|이 PC/)
    }
  })
})
