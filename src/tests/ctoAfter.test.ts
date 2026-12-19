import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { systemPrompt } from '../ai/persona'
import { campaign, rankTrack } from '../data/campaign'
import { startDay } from '../game/career'
import { closeEnding, ending, retrospective } from '../game/ending'
import { namingLine } from '../game/naming'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { MissionRecord } from '../game/store'
import { setRandom } from '../game/visits'
import { SERVERS, TABLE, ctoCloudCost, savings, toStop, total } from '../missions/ctoCloudCost'
import { PET, plan, roadmapOk } from '../missions/ctoRoadmap'
import { budgets, decisionOk } from '../missions/ctoSlo'
import { runSql } from '../sql/console'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const done = (day = 1): MissionRecord => ({
  doneAt: `Day ${day} 10:00`,
  runs: 0,
  stars: 0,
  bestSeconds: null,
  bestCommands: null,
})

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  ending.open = false
  setRandom(() => 0.99)
})

/** A CTO who has seen the ending and finished every earlier piece of work. */
function newCto() {
  store.career.rank = 'cto'
  store.ending.seen = true
  for (const p of campaign) for (const id of p.missions) store.records[id] = done()
  for (const r of ['junior', 'mid', 'senior', 'lead'] as const)
    for (const id of rankTrack[r] ?? []) store.records[id] = done()
}

describe('CTO 가 된 뒤의 업무', () => {
  it('CTO 업무 셋이 하루 하나씩 차례로 온다', () => {
    expect(rankTrack.cto).toEqual([
      'cto-error-budget',
      'cto-isms-audit',
      'cto-outage-notice',
      'cto-cloud-cost',
      'cto-build-or-buy',
      'cto-roadmap',
    ])
    newCto()
    // Days 301–303 have no review, contest or capstone round on them.
    for (const [i, id] of (rankTrack.cto ?? []).entries()) {
      startDay(301 + i)
      expect(store.work.current, `Day ${301 + i}`).toBe(id)
      store.records[id] = done(301 + i)
      store.work.completed = true
    }
  })

  it('세 결정을 다 내린 다음 날 아침, CTO 1년 차 회고가 한 번 열린다', () => {
    newCto()
    for (const id of rankTrack.cto ?? []) store.records[id] = done(300)
    startDay(304)
    expect(ending.open).toBe(true)
    expect(ending.mode).toBe('epilogue')
    const r = retrospective()
    expect(r.decisions.map((d) => d.title)).toEqual([
      '에러 예산: 어디를 멈춰 세우나',
      'ISMS-P 심사: 없는 증적은 만들지 않는다',
      '대외 공지: 줄이지 않고, 탓하지 않고',
      '클라우드 청구서 30% 줄이기',
      '사서 쓸까 만들까: 3년 총비용으로',
      '내년 로드맵: 대표님 아이디어를 거절하기',
    ])
    closeEnding()
    expect(store.ending.epilogue).toBe(true)
    expect(store.messages.at(-1)).toMatchObject({ from: 'cto' })
    expect(store.messages.at(-1)!.text).toContain('1년 동안 내린 결정')
    expect(namingLine(ctoCloudCost)).toBe('이름은 이대로 써 주십쇼: `cloud_servers`. 다들 이 이름으로 찾습니다.')
    startDay(305)
    expect(ending.open).toBe(false)
  })

  it('결정을 다 내리기 전에는 회고가 다시 열리지 않는다', () => {
    newCto()
    store.records['cto-error-budget'] = done(300)
    startDay(306)
    expect(ending.open).toBe(false)
  })
})

describe('에러 예산 결정', () => {
  const doc = (freeze: string, keep: string, numbers?: string) =>
    `# 결정\n\n## 숫자\n${
      numbers ??
      budgets()
        .map((b) => `${b.service} ${b.availability.toFixed(2)}% 남은 ${b.left.toFixed(1)}분`)
        .join('\n')
    }\n\n## 동결\n${freeze}\n\n## 계속\n${keep}\n\n## 해제 조건\n2주 장애 0분\n`

  it('장애가 가장 긴 곳이 아니라 약속을 넘은 곳만 멈춘다', () => {
    const b = Object.fromEntries(budgets().map((x) => [x.service, x]))
    expect(b['admin']!.down).toBeGreaterThan(b['commute-app']!.down)
    expect(b['admin']!.left).toBeGreaterThan(0)
    expect(b['commute-app']!.left).toBeCloseTo(-16.8, 5)
    expect(decisionOk(doc('commute-app', 'weather-api, admin'))).toBe(true)
    expect(decisionOk(doc('admin', 'commute-app, weather-api'))).toBe(false)
    expect(decisionOk(doc('commute-app, admin', 'weather-api'))).toBe(false)
    expect(decisionOk(doc('commute-app', 'weather-api, admin', 'commute-app 99.9%'))).toBe(false)
  })
})

describe('클라우드 비용', { timeout: 60_000 }, () => {
  it('노는 서버를 멈추면 30% 넘게 아끼지만, 재해 복구 대기 서버까지 끄면 통과가 아니다', async () => {
    expect(savings() / total()).toBeGreaterThanOrEqual(0.3)
    expect(toStop()).not.toContain('dr-db-standby')
    expect(SERVERS.filter((s) => s.cpu < 5)).toHaveLength(toStop().length + 2)

    const { ws } = testWorkspace(freshDisk())
    await ctoCloudCost.setupDb!(ws.db)
    await runSql(ws, `SELECT team, sum(monthly_cost) FROM ${TABLE} GROUP BY team;`)
    await runSql(ws, `UPDATE ${TABLE} SET status = 'stopped' WHERE cpu_avg < 5;`)
    expect(await passedSteps(ctoCloudCost, ws)).toBe(1)
    await runSql(ws, `UPDATE ${TABLE} SET status = 'running' WHERE role = 'dr';`)
    expect(await passedSteps(ctoCloudCost, ws)).toBe(2)
  })

  it('서버를 지워 버리면 통과가 아니다', async () => {
    const { ws } = testWorkspace(freshDisk())
    await ctoCloudCost.setupDb!(ws.db)
    await runSql(ws, `SELECT team, sum(monthly_cost) FROM ${TABLE} GROUP BY team;`)
    await runSql(ws, `UPDATE ${TABLE} SET status = 'stopped' WHERE cpu_avg < 5 AND role <> 'dr';`)
    await runSql(ws, `DELETE FROM ${TABLE} WHERE name = 'gpu-trial';`)
    expect(await passedSteps(ctoCloudCost, ws)).toBe(1)
  })
})

describe('로드맵', () => {
  const doc = (yes: string, no: string) =>
    `# 로드맵\n\n## 한다\n${yes}\n\n## 하지 않는다\n${no}\n\n## 팀에게\n집중합니다\n`

  it('점수로 고른 것을 하고, 대표님 아이디어는 이유와 함께 뺀다', () => {
    const { picked, skipped } = plan()
    expect(picked).toEqual(['R-4', 'R-1', 'R-3'])
    expect(skipped).toContain(PET)
    expect(roadmapOk(doc('R-4, R-1, R-3', 'R-5 는 하반기에 작게 시험'))).toBe(true)
    expect(roadmapOk(doc('R-4, R-1, R-3, R-5', 'R-5 는 나중에'))).toBe(false)
    expect(roadmapOk(doc('R-4, R-1', 'R-5'))).toBe(false)
  })
})

describe('동료 대화', () => {
  it('회사에 있는 사람만 이름으로 부른다', () => {
    const prompt = systemPrompt({ who: 'taesik', messages: [{ role: 'user', content: '서버가 느려요' }] })
    expect(prompt).toContain('오태식 책임')
    expect(prompt).toContain('Never invent other coworkers')
  })
})
