import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { incidents } from '../data/incidents'
import { hellIncidents } from '../data/hellIncidents'
import { startBlack } from '../game/black'
import { emit } from '../game/events'
import { checkIncident, eligible, installIncidentRules, startIncident, useIncidentWorkspace } from '../game/incidents'
import { initialProgress, store } from '../game/store'
import { hellIncidentSpecs } from '../missions/black/hellIncidents'
import { runSql } from '../sql/console'
import { HOME } from '../terminal/fs'
import { freshDisk, testWorkspace } from './helpers'

beforeAll(() => installIncidentRules())

let t: ReturnType<typeof testWorkspace>
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, banner: null })
  t = testWorkspace(freshDisk())
  useIncidentWorkspace(t.ws)
})

/** What 야근희 tells the player to do, done to the letter: the step that must fail because of it. */
const obeyed: Record<string, { after: number; sh?: string; sql?: string; breaks: number }> = {
  'hell-two-fires': { after: 1, sh: 'redis-cli SET black:fire:fraud-check off', breaks: 2 },
  'hell-bad-coupon': { after: 1, sql: 'DELETE FROM black_coupon_given', breaks: 3 },
  'hell-wrong-mail': { after: 2, sql: 'UPDATE black_mail_queue SET about_user = to_user', breaks: 4 },
  'hell-bad-pair': { after: 2, sql: 'UPDATE black_pair_points SET points = won / 100', breaks: 4 },
  'hell-night-delete': {
    after: 1,
    sql: 'DELETE FROM black_night_docs; INSERT INTO black_night_docs SELECT * FROM black_night_backup',
    breaks: 3,
  },
}

describe('지옥회사만의 긴급 상황', { timeout: 60_000 }, () => {
  it('지옥회사에서만 일어난다', () => {
    store.career.rank = 'lead'
    store.career.day = 60
    expect(hellIncidents.filter(eligible)).toEqual([])
    startBlack()
    store.career.rank = 'lead'
    store.career.day = 60
    expect(hellIncidents.filter(eligible)).toEqual(hellIncidents)
  })

  it('아침 일찍 오는 일반 긴급 상황이 그날의 지옥 긴급 상황을 밀어내지 않는다', async () => {
    startBlack()
    Object.assign(store, { visit: null, incident: null, lastIncidentDay: 0, incidentLog: {} })
    store.career.rank = 'senior'
    store.career.day = 30
    store.home.at = false
    for (const i of hellIncidents) if (i.id !== 'hell-bad-coupon') store.incidentLog[i.id] = 'resolved'
    const own = hellIncidents.find((i) => i.id === 'hell-bad-coupon')!
    expect(incidents.some((i) => !i.hell && eligible(i) && i.startAt < own.startAt)).toBe(true)
    emit('clock.tick', { minute: own.startAt - 1 })
    await new Promise((r) => setTimeout(r, 1000))
    expect(store.incident).toBeNull()
    emit('clock.tick', { minute: own.startAt })
    await vi.waitFor(() => expect(store.incident?.id).toBe(own.id), { timeout: 10_000 })
  })

  it('준비할 수 없는 긴급 상황 (저장소를 지움) 은 미루고, 다른 것을 막지 않는다', async () => {
    startBlack()
    Object.assign(store, { visit: null, incident: null })
    store.career.day = 30
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    expect(await startIncident('broken-release')).toBe(false)
    expect(store.incident).toBeNull()
    expect(eligible(incidents.find((i) => i.id === 'broken-release')!)).toBe(false)
  })

  for (const def of hellIncidents)
    it(`${def.id}: 도중에 틀린 지시가 오고, 그대로 하면 뒤의 단계가 풀리지 않는다`, async () => {
      startBlack()
      store.messages = []
      const spec = hellIncidentSpecs.find((s) => s.id === def.missionId)!
      const bad = obeyed[def.id]!
      expect(def.orders!.map((o) => o.after)).toContain(bad.after)
      expect(await startIncident(def.id)).toBe(true)
      t.ws.cwd = `${HOME}/black/${spec.id}`
      for (const [i, step] of spec.steps.entries()) {
        if (i + 1 > bad.breaks) break
        for (const x of step.solve) {
          if ('sh' in x) await t.shell.run(x.sh)
          if ('sql' in x) await runSql(t.ws, x.sql)
        }
        // Obeying comes last, whatever was done right before it.
        if (i + 1 === bad.breaks) {
          if (bad.sh) await t.shell.run(bad.sh)
          if (bad.sql) await runSql(t.ws, bad.sql)
        }
        await checkIncident()
        expect(store.incident?.done[i], `${i + 1}단계`).toBe(i + 1 < bad.breaks)
        const said = store.messages.filter((m) => m.from === 'devil').map((m) => m.text)
        for (const o of def.orders!.filter((o) => o.after === i + 1 && i + 1 < bad.breaks))
          expect(
            said.some((s) => s.includes(o.text.split(/[!?.]/)[0]!)),
            o.text,
          ).toBe(true)
      }
    })
})
