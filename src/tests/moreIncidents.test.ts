import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { incidentById, incidents } from '../data/incidents'
import { startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { checkIncident, failIncident, startIncident, useIncidentWorkspace } from '../game/incidents'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { gitignores } from '../missions/helpers'
import { runSql } from '../sql/console'
import { REPO_DIR } from '../terminal/fs'
import { readAtRef } from '../terminal/git'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())

beforeAll(() => installRules())
beforeEach(async () => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
  t = testWorkspace(freshDisk())
  await seedCommuteApp(t.ws.disk)
  t.ws.afterChange = checkIncident
  useIncidentWorkspace(t.ws)
})

const done = () => ({ doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null })

/** Morning of `day` with nothing else going on, a minute before `minute`. */
function quietMorning(day: number, minute: number) {
  for (const i of incidents) if (i.minDay < day) store.incidentLog[i.id] = 'resolved'
  startDay(day)
  store.work.completed = true
  store.clock = minute - 1
}

describe('긴급 이벤트 추가', { timeout: 60_000 }, () => {
  it('모든 사고의 미션이 있고, 날짜 순서대로 정해진 시각에 터진다', async () => {
    // 지옥회사의 것은 그 루트에서만 (tests/hellIncidents.test.ts).
    for (const def of incidents.filter((i) => !i.hell)) {
      expect(missionById[def.missionId], def.id).toBeTruthy()
      if (def.id === 'db-delete') continue
      Object.assign(store, initialProgress(), { visit: null, banner: null })
      t = testWorkspace(freshDisk())
      await seedCommuteApp(t.ws.disk)
      useIncidentWorkspace(t.ws)
      if (def.minRank) store.career.rank = def.minRank
      if (def.after) store.records[def.after] = done()
      quietMorning(def.minDay, def.startAt)
      tickMinute()
      await vi.waitFor(() => expect(store.incident?.id).toBe(def.id), { timeout: 20_000 })
      await failIncident()
    }
  })

  it('Kafka 장애는 첫 Kafka 업무 (그 앞의 Kafka 교육) 를 끝내야 터진다', async () => {
    for (const id of ['consumer-lag', 'kafka-disk']) {
      const def = incidentById[id]!
      expect(def.after).toBe('engram-outbox')
      Object.assign(store, initialProgress(), { visit: null, banner: null })
      store.career.rank = 'senior'
      quietMorning(def.minDay, def.startAt)
      for (const i of incidents) if (i.id !== id) store.incidentLog[i.id] = 'resolved'
      // Setting up the damage is the first thing an emergency does, before it shows.
      const mission = missionById[def.missionId]!
      const setup = vi.spyOn(mission, mission.prepareWork ? 'prepareWork' : 'setup')
      tickMinute()
      expect(setup).not.toHaveBeenCalled()
      setup.mockRestore()
      store.records['engram-outbox'] = done()
      tickMinute()
      await vi.waitFor(() => expect(store.incident?.id).toBe(id), { timeout: 20_000 })
      await failIncident()
    }
  })

  it(`사고 사이엔 최소 ${balance.incidents.gapDays}일 간격`, () => {
    store.incidentLog['db-delete'] = 'resolved'
    store.lastIncidentDay = 9
    startDay(9 + balance.incidents.gapDays - 1)
    store.work.completed = true
    store.clock = 15 * 60
    tickMinute()
    expect(store.incident).toBeNull()
  })

  it('작업 PC에서는 내 커밋을 건드리지 않고 사고 브랜치만 생긴다', async () => {
    await t.shell.run('cd ~/commute-app')
    await t.shell.run('git switch -c feat/mine')
    const before = await readAtRef(t.ws.disk.fs, REPO_DIR, 'HEAD', 'README.md')
    store.career.day = 9
    await startIncident('secret-leak')
    expect(await readAtRef(t.ws.disk.fs, REPO_DIR, 'HEAD', 'README.md')).toBe(before)
    expect(await readAtRef(t.ws.disk.fs, REPO_DIR, 'feat/push-alert', 'config/push.env')).toContain('PUSH_API_KEY')
    expect(store.flags.dbAccess).toBe(false) // git 사고는 DB 권한과 무관
    await failIncident()
  })

  it('API 키 유출: 풀이대로 하면 해결되고 수당을 받는다', async () => {
    const def = incidentById['secret-leak']!
    store.career.day = def.minDay
    await startIncident(def.id)
    const cash = store.wallet.cash
    for (const step of missionById[def.missionId]!.solution)
      for (const cmd of step.commands ?? []) await t.shell.run(cmd)
    await vi.waitFor(() => expect(store.incidentLog[def.id]).toBe('resolved'))
    expect(store.wallet.cash).toBe(cash + def.reward)
    // --cached: the key file stays on the PC for local runs
    expect(await t.ws.disk.readText(`${REPO_DIR}/config/push.env`)).toContain('PUSH_API_KEY')
  })

  it('등급 사고: 이력 전체로 되돌리면 예전 VIP 승급이 꼬여 해결되지 않을 수 있다', async () => {
    store.career.day = 12
    await startIncident('grade-accident')
    expect(store.flags.dbAccess).toBe(true)
    await runSql(t.ws, `SELECT * FROM grade_audit LIMIT 3;`)
    await runSql(
      t.ws,
      `UPDATE members m SET grade = a.old_grade FROM grade_audit a WHERE a.member_id = m.id AND a.changed_by = 'admin';`,
    )
    await checkIncident()
    expect(store.incident?.done).toEqual([true, false, false])
    await runSql(
      t.ws,
      `UPDATE members m SET grade = a.old_grade FROM grade_audit a WHERE a.member_id = m.id AND a.changed_by = 'jihoon';`,
    )
    await runSql(t.ws, `SELECT grade, count(*) FROM members GROUP BY grade;`)
    await vi.waitFor(() => expect(store.incidentLog['grade-accident']).toBe('resolved'))
  })

  it('등급 사고를 놓치면 DBA가 대신 복구한다', async () => {
    store.career.day = 12
    await startIncident('grade-accident')
    await failIncident()
    const { results } = await runSql(t.ws, `SELECT count(*)::int AS n FROM members WHERE grade = 'EVENT';`)
    expect(results[0]?.rows[0]).toMatchObject({ n: 0 })
  })
})

describe('셸 · git 보강', () => {
  it('echo > 와 >> 로 파일을 쓴다', async () => {
    await t.shell.run('cd ~/commute-app')
    await t.shell.run('echo "*.env" > .gitignore')
    await t.shell.run('echo node_modules/ >> .gitignore')
    expect(await t.ws.disk.readText(`${REPO_DIR}/.gitignore`)).toBe('*.env\nnode_modules/\n')
  })

  it('git rm 은 파일을 지우고, --cached 는 저장소에서만 뺀다', async () => {
    await t.shell.run('cd ~/commute-app')
    await t.shell.run('git rm --cached README.md')
    expect(await t.ws.disk.exists(`${REPO_DIR}/README.md`)).toBe(true)
    await t.shell.run('git rm src/WeatherService.java')
    expect(await t.ws.disk.exists(`${REPO_DIR}/src/WeatherService.java`)).toBe(false)
    await t.shell.run('git commit -m "chore: 정리"')
    expect(await readAtRef(t.ws.disk.fs, REPO_DIR, 'HEAD', 'README.md')).toBeNull()
    expect(t.output.join('')).toContain("rm 'src/WeatherService.java'")
  })

  it.each([
    ['*.env', true],
    ['config/push.env', true],
    ['/config/', true],
    ['config/*.env', true],
    ['**/*.env', true],
    ['push.env', true],
    ['.env', false],
    ['*.env\n!push.env', false],
    ['# *.env', false],
  ])('.gitignore "%s" → config/push.env 무시 %s', (text, want) => {
    expect(gitignores(text, 'config/push.env')).toBe(want)
  })
})
