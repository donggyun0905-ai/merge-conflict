import { describe, expect, it } from 'vitest'
import { founderTopicById, founderTopics } from '../founder'
import { judgeBehavior, judgeTests, splitStatements } from '../founder/judge'
import { docsChecks, qualityChecks, recordChecks, scoreProject } from '../founder/score'
import type { NoteLike } from '../founder/score'
import { applyMutant } from '../founder/types'
import { freshDisk } from './helpers'

const sum = (checks: { ok: boolean; points: number }[]) => checks.reduce((s, c) => s + (c.ok ? c.points : 0), 0)

const GOOD_README = `# 출근길 출발 알리미

도착 시각과 날씨로 언제 나가고 무엇을 챙길지 알려 주는 작은 라이브러리예요.

## 실행

\`\`\`bash
python3 -c "from departure import leave_time; print(leave_time('09:00', 35))"
\`\`\`

## 사용 예시

| 호출 | 결과 |
| --- | --- |
| leave_time('09:00', 35) | '08:20' |

## 설계

시각 검사는 한 곳(_minutes)에서만 해요. [[ADR: 시각 형식]]

## 한계와 다음 할 일

- 실시간 버스 API 연결은 아직이에요.
`

const adr = (title: string, day: number, tag: string): NoteLike => ({
  title,
  template: 'adr',
  created: day,
  body: `상태: 결정\n\n## 맥락\n시각 입력이 여러 함수로 들어와요.\n\n## 선택지\n| 선택지 | 장점 | 단점 |\n| --- | --- | --- |\n| A |  |  |\n\n## 결정\n_minutes 한 곳에서 검사한다.\n\n## 결과\n- 좋아지는 점: 오류 문구가 하나로 모여요\n- 감수할 점: \n\n#ADR #${tag}`,
})

function notesFor(tag: string): NoteLike[] {
  return [
    ...[1, 2, 3, 4, 5].map((d) => ({
      title: `개발일지 ${d}`,
      template: 'devlog' as const,
      created: d,
      body: `## 오늘 한 일\n- 구현\n\n#개발일지 #${tag}`,
    })),
    adr('ADR: 시각 형식', 2, tag),
    adr('ADR: 버스 고르기', 3, tag),
    { title: '트러블슈팅', template: 'trouble', created: 4, body: `## 증상\n자정에 틀림\n\n#${tag}` },
  ]
}

describe.each(founderTopics.map((t) => [t.id, t] as const))('창업 주제 %s', { timeout: 120_000 }, (_, t) => {
  it('계약: SPEC 에 키트의 이름이 다 나오고, 시나리오는 기본 · 경계 · 실패가 고루 있다', () => {
    const names = t.lang === 'python' ? [...new Set(t.scenarios.map((s) => s.fn))] : t.views
    for (const n of names) {
      expect(t.spec, n).toContain(n)
      expect(t.kitCode + (t.lang === 'sql' ? t.spec : ''), n).toContain(n)
    }
    expect(new Set(t.scenarios.map((s) => s.id)).size).toBe(t.scenarios.length)
    const count = (g: string) => t.scenarios.filter((s) => s.group === g).length
    expect(count('basic')).toBeGreaterThanOrEqual(6)
    expect(count('edge')).toBeGreaterThanOrEqual(4)
    expect(count('failure')).toBeGreaterThanOrEqual(2)
    expect(t.mutants.length).toBeGreaterThanOrEqual(3)
  })

  it('모범 구현은 동작 30/30', async () => {
    const r = await judgeBehavior(freshDisk(), t, t.reference)
    expect(r.error).toBeUndefined()
    expect(r.failedIds).toEqual([])
    expect(r.points).toBe(30)
  })

  it('빈 키트는 동작 0', async () => {
    const r = await judgeBehavior(freshDisk(), t, t.kitCode)
    expect(r.points).toBe(0)
  })

  it('돌연변이는 하나하나 시나리오에 걸린다', async () => {
    for (const m of t.mutants) {
      expect(t.reference.split(m.find).length - 1, `${m.id}: find 가 정확히 한 번`).toBe(1)
      const r = await judgeBehavior(freshDisk(), t, applyMutant(t.reference, m))
      expect(r.failedIds.length, `${m.id} 가 어떤 시나리오에도 걸리지 않음`).toBeGreaterThan(0)
    }
  })

  it('모범 테스트는 통과하고 돌연변이를 전부 잡아 테스트 15/15, 시작 테스트는 그보다 적다', async () => {
    const full = await judgeTests(freshDisk(), t, t.reference, t.referenceTests)
    expect(full.wrongOnReference).toBe(false)
    expect(full.caught.length).toBe(t.mutants.length)
    expect(full.points).toBe(15)
    const kit = await judgeTests(freshDisk(), t, t.reference, t.kitTests)
    expect(kit.points).toBeLessThan(15)
    expect(kit.failureCase).toBe(false)
  })

  it('코드 품질: 모범 구현은 15, 빈 키트는 TODO 가 남아 있다', () => {
    expect(sum(qualityChecks(t, t.reference))).toBe(15)
    const kit = qualityChecks(t, t.kitCode)
    if (t.lang === 'python') expect(kit.find((c) => c.label.startsWith('TODO'))!.ok).toBe(false)
    else expect(sum(kit)).toBeLessThan(15)
  })
})

describe('창업 프로젝트 채점', () => {
  it('모범 구현 · 모범 테스트 · 갖춘 README · 기록이면 자동 점수 80', async () => {
    const t = founderTopicById.departure!
    const s = await scoreProject(
      freshDisk(),
      t,
      { code: t.reference, tests: t.referenceTests, readme: GOOD_README },
      notesFor(t.tag),
    )
    expect(s.points).toEqual({ behavior: 30, tests: 15, quality: 15, docs: 10, records: 10 })
    expect(s.auto).toBe(80)
  }, 120_000)

  it('키트 그대로면 거의 0 (품질은 무엇이 돌아야 센다)', async () => {
    const t = founderTopicById.departure!
    const s = await scoreProject(freshDisk(), t, { code: t.kitCode, tests: t.kitTests, readme: t.readme }, [])
    expect(s.points.behavior).toBe(0)
    expect(s.points.quality).toBe(0)
    expect(s.points.docs).toBe(0)
    expect(s.points.records).toBe(0)
    expect(s.tests.pass).toBe(false)
  }, 120_000)

  it('모범 구현에서 실패하는 테스트는 돌연변이를 잡아도 점수가 없다', async () => {
    const t = founderTopicById.departure!
    const wrong = `from departure import leave_time\n\n\ndef test_wrong():\n    assert leave_time('09:00', 35) == '08:25'\n`
    const r = await judgeTests(freshDisk(), t, t.reference, wrong)
    expect(r.wrongOnReference).toBe(true)
    expect(r.caught).toEqual([])
    expect(r.points).toBe(0)
  }, 120_000)

  it('README 체크리스트: 다섯 항목 각 2점', () => {
    expect(sum(docsChecks(GOOD_README))).toBe(10)
    expect(sum(docsChecks('# 제목\n'))).toBe(0)
    const noRun = GOOD_README.replace(/## 실행[\s\S]*?## 사용/, '## 사용')
    expect(sum(docsChecks(noRun))).toBe(8)
  })

  it('기록: 그 프로젝트 태그가 붙은 노트만, ADR 은 맥락 · 결정 · 결과를 채워야 센다', () => {
    expect(sum(recordChecks(notesFor('출근길알리미'), '출근길알리미'))).toBe(10)
    expect(sum(recordChecks(notesFor('다른프로젝트'), '출근길알리미'))).toBe(0)
    const empty: NoteLike = {
      title: 'ADR',
      template: 'adr',
      created: 1,
      body: '## 맥락\n\n\n## 결정\n\n\n## 결과\n- 좋아지는 점: \n- 감수할 점: \n\n#출근길알리미',
    }
    const notes = [...notesFor('출근길알리미').filter((n) => n.template !== 'adr'), empty, empty]
    expect(recordChecks(notes, '출근길알리미')[1]!.ok).toBe(false)
    // 같은 날 쓴 개발일지는 하루로 센다
    const sameDay = notesFor('출근길알리미').map((n) => (n.template === 'devlog' ? { ...n, created: 1 } : n))
    expect(recordChecks(sameDay, '출근길알리미')[0]!.ok).toBe(false)
  })

  it('SQL 나누기: 따옴표 · 주석 안의 ; 는 그대로, -- expect error 는 다음 문장에 붙는다', () => {
    const s = splitStatements(
      "INSERT INTO a VALUES ('x;y'); -- 설명; 이것도 주석\nSELECT 1;\n-- expect error\nINSERT INTO a VALUES (1);",
    )
    expect(s).toEqual([
      { sql: "INSERT INTO a VALUES ('x;y')", expectError: false },
      { sql: 'SELECT 1', expectError: false },
      { sql: 'INSERT INTO a VALUES (1)', expectError: true },
    ])
  })
})
