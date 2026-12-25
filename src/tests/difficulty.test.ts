import { afterEach, describe, expect, it } from 'vitest'
import { ranks } from '../data/ranks'
import { drawWork } from '../game/black'
import { store } from '../game/store'
import { missionById, missions } from '../missions'
import { blackSpecs } from '../missions/black'
import { deal, DEALS, inPlay } from '../missions/black/deal'
import { blackMission } from '../missions/black/kit'
import { difficulty, worded } from '../missions/difficulty'
import { effort } from '../missions/effort'
import { hintTiers } from '../missions/hintTiers'
import { freshDisk, testWorkspace } from './helpers'

afterEach(() => (difficulty.now = 'normal'))

const of = (rank: string) => missions.filter((m) => m.rank === rank && !m.id.startsWith('edu-'))
const steps = (rank: string) => of(rank).flatMap((m) => m.steps.map((s) => ({ m, s, parts: hintTiers(m, s) })))

describe('난이도', () => {
  it('글 하나에 두 말: 매우 쉬움은 앞의 것, 기본은 뒤의 것 (없으면 뺀다)', () => {
    expect(worded('고치기: ⟦캐시를 비운다¦자꾸 자란다⟧ (a.py)', 'easy')).toBe('고치기: 캐시를 비운다 (a.py)')
    expect(worded('고치기: ⟦캐시를 비운다¦자꾸 자란다⟧ (a.py)', 'normal')).toBe('고치기: 자꾸 자란다 (a.py)')
    expect(worded('주문만 ⟦(취소는 빼고)⟧ 세기', 'normal')).toBe('주문만 세기')
  })

  it('표시 글자는 어느 난이도에서도 화면에 나오지 않는다', () => {
    for (const how of ['easy', 'normal'] as const) {
      difficulty.now = how
      for (const m of missions) {
        const all = [m.title, m.summary, ...m.steps.map((s) => s.label), ...m.solution.map((s) => s.title)]
        for (const s of m.steps) all.push(s.hint, s.gui ?? '', ...hintTiers(m, s))
        expect(all.join('\n'), m.id).not.toMatch(/[⟦⟧¦]/)
      }
    }
  })

  it('하던 업무의 말도 바로 바뀐다', () => {
    const step = missionById['black-memory-truth']!.steps[3]!
    expect(step.label).toContain('요청이 올 때마다 자라고')
    difficulty.now = 'easy'
    expect(step.label).toContain('가장 오래 안 쓴 것부터 버리기')
  })

  it('두 난이도의 말은 고칠 파일과 테스트 이름이 같다', () => {
    const names = (label: string) => [...new Set(label.match(/\b[\w./-]+\.(py|sh|ya?ml|txt|md)\b/g) ?? [])].sort()
    for (const m of missions) {
      const now = m.steps.map((s) => names(s.label))
      difficulty.now = 'easy'
      m.steps.forEach((s, i) => expect(now[i], `${m.id} ${i + 1}`).toEqual(expect.arrayContaining(names(s.label))))
      difficulty.now = 'normal'
    }
  })
})

describe('나눠 주는 힌트', () => {
  it('매우 쉬움은 힌트를 한 번에 다 준다', () => {
    difficulty.now = 'easy'
    for (const m of missions) for (const s of m.steps) expect(hintTiers(m, s)).toEqual([s.hint])
  })

  it('모든 단계에 힌트가 하나는 있고, 셋을 넘지 않는다', () => {
    for (const m of missions)
      for (const s of m.steps) {
        const parts = hintTiers(m, s)
        expect(parts.length, m.id).toBeGreaterThan(0)
        expect(parts.length, m.id).toBeLessThanOrEqual(3)
      }
  })

  it('주니어는 끝까지 물으면 명령까지 나온다', () => {
    for (const { m, s, parts } of steps('주니어'))
      for (const code of s.hint.match(/`[^`]+`/g) ?? []) expect(parts.join(' '), m.id).toContain(code)
  })

  it('시니어 · 리드 · CTO 힌트에는 값까지 든 조회 명령이 없다', () => {
    for (const rank of ['시니어', '리드', 'CTO'])
      for (const { m, parts } of steps(rank))
        for (const code of parts.join(' ').match(/`[^`]+`/g) ?? [])
          expect(code, m.id).not.toMatch(/\bSELECT\b.*\bFROM [a-z_]+|\bawk .*'\{|\bgrep .*\w+ \S+\.log/)
  })

  it('가린 식은 이름이라도 남긴다: 파이썬 · Dockerfile 을 SQL 로 읽지 않는다', () => {
    const part = (id: string, i: number) => hintTiers(missionById[id]!, missionById[id]!.steps[i]!)[1]!
    expect(part('coupon-redis-lock', 0)).toContain('`r.set(…)`')
    expect(part('lead-tech-debt', 0)).toContain('score 는 `___`')
    expect(part('lead-build-daily-pipeline', 1)).toContain('`with DAG(…)`')
    expect(part('lead-build-ship-service', 0)).toContain('`COPY …`')
    expect(part('black-big-delete', 3)).toContain('`db.delete(…)`')
    expect(part('black-mixed-docs', 7)).toContain('`mongosh collMod`')
    expect(part('black-no-backup', 1)).toContain('`DISTINCT ON`')
    for (const m of missions) for (const s of m.steps) expect(hintTiers(m, s)[1] ?? '', m.id).not.toContain('`…`')
  })

  it('terraform · amtool 도 명령으로 알아보고 값을 가린다', () => {
    const last = (id: string, i: number) => hintTiers(missionById[id]!, missionById[id]!.steps[i]!).at(-1)!
    expect(last('terraform-handmade-bucket', 0)).toContain('`terraform import`')
    expect(last('terraform-handmade-bucket', 0)).not.toContain('import aws_s3_bucket')
    expect(last('terraform-handmade-bucket', 2)).toContain('`terraform apply tfplan`')
  })

  it('리드 · CTO 는 둘까지만', () => {
    for (const rank of ['리드', 'CTO'])
      for (const { m, parts } of steps(rank)) expect(parts.length, m.id).toBeLessThan(3)
  })
})

it('하드에서 뽑은 업무는 직급마다 쉬운 것부터 온다', () => {
  drawWork()
  for (const { id } of ranks) {
    const works = (store.black.drawn?.[id] ?? []).map((x) => effort(missionById[x]!))
    expect(works, id).toEqual([...works].sort((a, b) => a - b))
  }
  expect(Object.keys(store.black.drawn ?? {}).length).toBeGreaterThan(2)
})

describe('하드 업무를 설명과 힌트만 보고 풀 때', () => {
  afterEach(() => {
    deal.now = 0
  })
  const jobs = () =>
    Array.from({ length: DEALS }, (_, n) => n).flatMap((n) => {
      deal.now = n
      return blackSpecs.map((job) => {
        const m = blackMission(job)
        const { steps } = inPlay(job)
        return { m, steps, labels: m.steps.map((s) => s.label), parts: m.steps.map((s) => hintTiers(m, s).join(' ')) }
      })
    })

  it('통과해야 하는 테스트는 이름이 설명이나 힌트에 있다', () => {
    for (const { m, steps, labels, parts } of jobs())
      steps.forEach((s, i) => {
        for (const c of s.check)
          if ('pythonPass' in c && m.id !== 'black-ci-lie') expect(labels[i]! + parts[i]!, m.id).toContain(c.pythonPass)
      })
  })

  it('글로 적는 단계의 설명이 앞에서 구할 숫자를 미리 말하지 않는다', () => {
    for (const { m, steps, labels } of jobs()) {
      const found = new Set<string>()
      steps.forEach((s, i) => {
        if (/^\S+\.md: /.test(labels[i]!))
          for (const n of labels[i]!.match(/\d+/g) ?? []) expect(found.has(n), `${m.id} ${i + 1}: ${n}`).toBe(false)
        for (const c of s.check)
          if ('answer' in c) for (const n of String(c.answer).match(/\d{2,}/g) ?? []) found.add(n)
      })
    }
  })

  it('부르는 서버 주소가 설명 · 힌트 · 작업 폴더 어딘가에 있다', async () => {
    for (const job of blackSpecs) {
      const m = blackMission(job)
      const hosts = new Set(JSON.stringify(m.solution).match(/(?<=http:\/\/)[\w.-]+:\d+/g) ?? [])
      if (!hosts.size) continue
      const disk = freshDisk()
      await m.setup(disk)
      let seen = JSON.stringify([m.story, m.steps.map((s) => [s.label, ...hintTiers(m, s)])])
      const read = async (dir: string) => {
        for (const name of await disk.pfs.readdir(dir)) {
          const path = `${dir}/${name}`
          if (name === '.git') continue
          if (await disk.isDir(path)) await read(path)
          else seen += await disk.readText(path)
        }
      }
      await read('/home')
      // The shell's own `help` says where Prometheus is.
      for (const h of hosts) if (h !== 'prometheus:9090') expect(seen, m.id).toContain(h)
    }
  })

  it('글의 첫머리가 답이면 힌트가 미리 말하지 않는다', () => {
    for (const { m, parts } of jobs()) {
      if (m.id === 'black-lost-stock') expect(parts[5]).not.toContain('첫머리')
      if (m.id === 'black-one-trace') expect(parts[5]).not.toMatch(/\d+초:/)
    }
  })

  it('조회 결과가 조금 다르면 얼마나 다른지 말해 준다. 소수점 아래 0 은 봐준다', async () => {
    const disk = freshDisk()
    const m = missionById['black-hiring-case']!
    await m.setup!(disk)
    const { ws } = testWorkspace(disk)
    await m.setupDb!(ws.db)
    const step = m.steps[1]!
    const [check] = inPlay(blackSpecs.find((s) => s.id === m.id)!).steps[1]!.check
    if (!check || !('sql' in check)) throw new Error('black_over52 를 조회로 봐야 해요')
    const view = async (rows: (string | null)[][], more = 0) => {
      const values = rows.map(([team, n]) => `('${team}', ${Number(n) + more}::numeric(10, 2))`).join(', ')
      await ws.db.exec(`DROP VIEW IF EXISTS black_over52; CREATE VIEW black_over52 (team, cases) AS VALUES ${values}`)
    }
    expect(await step.stuck!(ws)).toBeNull()
    await view(check.rows.slice(1))
    expect(await step.stuck!(ws)).toContain('줄 수가 달라요')
    await view(check.rows, 1)
    expect(await step.stuck!(ws)).toContain('값이 다른 줄이 있어요')
    await view(check.rows)
    expect(await step.check(ws)).toBe(true)
  })
})
