import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { incidentById } from '../data/incidents'
import { books } from '../data/textbook'
import { startDay } from '../game/career'
import { askAngelForHint } from '../game/help'
import { startIncident, useIncidentWorkspace } from '../game/incidents'
import { usesSql } from '../game/practice'
import { installRules } from '../game/rules'
import { initialProgress, say, store } from '../game/store'
import { missionById, missions } from '../missions'
import { PLAYER } from '../terminal/account'
import { freshDisk, testWorkspace } from './helpers'

// Bugs found by playing the whole game through (intern → CTO epilogue).

describe('업무 기록실', () => {
  it('풀이에 SQL 이 있는 업무는 연습에서도 DB 클라이언트를 쓸 수 있다', () => {
    const withSql = missions.filter((m) => m.solution.some((s) => s.sql?.length))
    expect(withSql.map((m) => m.id)).toContain('slow-commute-postmortem')
    for (const m of withSql) expect(usesSql(m), m.id).toBe(true)
    expect(usesSql(missionById['commute-dust-grade']!)).toBe(false)
  })
})

describe('긴급 장애 중 메신저', { timeout: 30_000 }, () => {
  beforeAll(() => installRules())
  beforeEach(() => {
    Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
    useIncidentWorkspace(testWorkspace(freshDisk()).ws)
  })

  it('장애 메시지와 힌트는 제한 시간을 깎지 않는다', async () => {
    const def = incidentById['lead-command']!
    store.career.rank = 'lead'
    startDay(def.minDay)
    store.work.completed = true
    store.clock = def.startAt
    expect(await startIncident(def.id)).toBe(true)
    const { deadline } = store.incident!
    const before = store.clock
    for (let i = 0; i < 3; i++) await askAngelForHint()
    expect(store.clock).toBe(before)
    expect(deadline - store.clock).toBe(def.limitMinutes)
  })

  it('장애가 없을 땐 메시지를 읽는 데 몇 분이 든다', () => {
    startDay(2)
    const before = store.clock
    say('angel', '좋은 아침이에요!')
    expect(store.clock).toBeGreaterThan(before)
  })
})

describe('플레이어 계정', () => {
  it('인턴부터 CTO 까지 같은 계정: 교과서의 프롬프트 설명도 같은 이름', () => {
    const intro = books.flatMap((b) => b.chapters).flatMap((c) => JSON.stringify(c))
    expect(intro.join('')).toContain(`${PLAYER.user}@${PLAYER.host}:~/commute-app`)
    expect(intro.join('')).not.toContain('intern@dativus')
    expect(PLAYER.email).toBe(`${PLAYER.user}@${PLAYER.host}.example`)
  })
})
