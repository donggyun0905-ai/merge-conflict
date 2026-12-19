import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { campaign, rankTrack, trainingBefore } from '../data/campaign'
import { incidentById } from '../data/incidents'
import { startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { failIncident, startIncident, useIncidentWorkspace } from '../game/incidents'
import { installRules, nextTrackMission, quietMorning } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { MissionRecord } from '../game/store'
import { setRandom } from '../game/visits'
import { cherryPickHotfix } from '../missions/cherryPickHotfix'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const done = (): MissionRecord => ({ doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null })

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
  useIncidentWorkspace(testWorkspace(freshDisk()).ws)
})

// Days 81–97: no review (every 20th), contest (15 + 30n) or capstone round (50 + 60n) on them.
describe('미들 업무', () => {
  it('미들 순번 업무는 일곱 개, cherry-pick · JOIN · Redis 랭킹 · Mongo 이관이 들어 있다', () => {
    expect(rankTrack.mid).toHaveLength(18)
    expect(rankTrack.mid).toContain('ci-flaky-test')
    expect(rankTrack.mid).toContain('log-archive-cron')
    expect(rankTrack.mid).toContain('edu-network-basics')
    expect(rankTrack.mid).toContain('docker-batch-image')
    expect(rankTrack.mid).toContain('hdfs-small-files')
    expect(rankTrack.mid).toContain('hive-partition-scan')
    expect(rankTrack.mid).toContain('walk-weekly-ranking')
    expect(rankTrack.mid).toContain('member-schema-migration')
    expect(rankTrack.mid).toContain('cherry-pick-hotfix')
    expect(rankTrack.mid).toContain('orphan-reports-join')
  })

  it('시니어 순번은 열여덟 개로 줄고, 미들에서 안 한 옮긴 업무는 시니어 순번 맨 앞에 온다 (예전 세이브)', () => {
    expect(rankTrack.senior).toHaveLength(21)
    store.career.rank = 'senior'
    for (const p of campaign) for (const id of p.missions) store.records[id] = done()
    expect(nextTrackMission()).toBe('docker-batch-image')
    store.records['docker-batch-image'] = done()
    store.records['hdfs-small-files'] = done()
    expect(nextTrackMission()).toBe(rankTrack.senior![0])
  })

  it('미들이 되면 다섯 업무가 하루 하나씩 차례로 온다', () => {
    store.career.rank = 'mid'
    for (const p of campaign) for (const id of p.missions) store.records[id] = done()
    for (const [i, id] of (rankTrack.mid ?? []).entries()) {
      startDay(81 + i)
      // A first job with a new tool comes after its 기초 교육, on the same morning.
      const edu = trainingBefore[id] ?? []
      expect([store.work.current, ...store.work.queue], `Day ${81 + i}`).toEqual([...edu, id])
      for (const t of edu) store.records[t] = done()
      store.work.queue = []
      store.records[id] = done()
      store.work.completed = true
    }
  })
})

describe('할 일 없는 아침', () => {
  it('다음 진급까지 남은 조건을 알려 준다', () => {
    store.career.rank = 'mid'
    for (const p of campaign) for (const id of p.missions) store.records[id] = done()
    for (const id of rankTrack.mid ?? []) store.records[id] = done()
    startDay(66)
    expect(store.work.current).toBeNull()
    const text = store.messages.find((m) => m.text.includes('진급까지 남은 것'))?.text ?? ''
    expect(text).toContain('시니어 진급까지 남은 것')
    expect(text).toContain('긴급 장애 4건 이상 해결')
    expect(text).not.toContain('미들 업무 모두 완료')
  })

  it('CTO 는 다음 진급이 없으니 평소 아침 인사', () => {
    store.career.rank = 'cto'
    expect(quietMorning()).toBeNull()
  })
})

describe('놓친 긴급 장애는 다시 온다', { timeout: 30_000 }, () => {
  const DB = incidentById['db-delete']!

  async function failOn(day: number) {
    startDay(day)
    store.work.completed = true
    await startIncident(DB.id)
    await failIncident()
    expect(store.incidentLog[DB.id]).toBe('failed')
  }

  function tryDay(day: number) {
    startDay(day)
    store.work.completed = true
    store.clock = DB.startAt - 1
    tickMinute()
  }

  it(`실패하고 ${balance.incidents.retryAfterDays}일이 지나야 다시 터지고, 다시 왔다고 알려 준다`, async () => {
    await failOn(4)
    tryDay(4 + balance.incidents.retryAfterDays - 1)
    expect(store.incident).toBeNull()
    tryDay(4 + balance.incidents.retryAfterDays)
    await vi.waitFor(() => expect(store.incident?.id).toBe(DB.id), { timeout: 20_000 })
    expect(store.messages.some((m) => m.text.includes('지난번에 놓쳤던 그 장애'))).toBe(true)
  })

  it('해결한 장애는 다시 오지 않는다', () => {
    store.incidentLog[DB.id] = 'resolved'
    tryDay(41)
    expect(store.incident).toBeNull()
  })
})

describe('git cherry-pick', { timeout: 60_000 }, () => {
  async function setup() {
    const disk = freshDisk()
    await cherryPickHotfix.setup(disk)
    const t = testWorkspace(disk)
    const run = async (line: string) => {
      const from = t.output.length
      await t.shell.run(line)
      return plainText(t.output.slice(from).join('')).trimEnd()
    }
    await run('cd commute-app')
    return { ...t, disk, run }
  }

  it('옮긴 커밋은 원래 작성자 · 메시지를 지키고 원본을 적어 둔다', async () => {
    const { run } = await setup()
    await run('git switch release/2.1')
    expect(await run('git cherry-pick feat/weather-retry~1')).toContain('fix: 버스 API 응답 없을 때 화면 멈춤 수정')
    const log = await run('git log')
    expect(log).toContain('박지훈 대리')
    expect(log).toContain('cherry picked from commit')
    expect(await run('cat src/WeatherService.java')).not.toContain('RetryPolicy')
  })

  it('실수로 브랜치째 merge 했으면 push 전에 reset --hard 로 되돌리고 다시 옮긴다', async () => {
    const { run, ws } = await setup()
    await run('git switch release/2.1')
    await run('git merge feat/weather-retry')
    expect(await run('cat src/WeatherService.java')).toContain('RetryPolicy')
    expect(await run('git reset --hard HEAD~1')).toContain('HEAD is now at')
    expect(await run('cat src/WeatherService.java')).not.toContain('RetryPolicy')
    await run('git cherry-pick feat/weather-retry~1')
    const oneline = await run('git log --oneline')
    expect(oneline.split('\n')[0]).toMatch(/^[0-9a-f]{7} fix: 버스 API 응답 없을 때 화면 멈춤 수정$/)
    expect(oneline).not.toContain('cherry picked')
    await run('git push origin release/2.1')
    expect(await passedSteps(cherryPickHotfix, ws)).toBe(3)
    // Throwing away what was already pushed gets a warning.
    expect(await run('git reset --hard HEAD~1')).toContain('이미 push 됐어요')
    expect(await run('git reset HEAD~1')).toContain('reset --hard')
  })

  it('같은 커밋을 또 옮기거나, 지금 브랜치에 있는 커밋을 옮기면 알려 준다', async () => {
    const { run } = await setup()
    await run('git switch release/2.1')
    await run('git cherry-pick feat/weather-retry~1')
    expect(await run('git cherry-pick feat/weather-retry~1')).toContain('이미 같은 수정이 들어 있어요')
    expect(await run('git cherry-pick HEAD~1')).toContain('이미 지금 브랜치에 있어요')
  })

  it('커밋 안 한 변경이 있거나, 같은 파일이 다르게 바뀌어 있으면 옮기지 않는다', async () => {
    const { run, disk } = await setup()
    await run('git switch release/2.1')
    // A different length: git judges "changed" by size and time first, and the switch may share this millisecond.
    await disk.writeText('/home/intern/commute-app/VERSION', '2.1.1-hotfix\n')
    expect(await run('git cherry-pick feat/weather-retry')).toContain('커밋하지 않은 변경')
    await run('git restore VERSION')
    await disk.writeText('/home/intern/commute-app/src/WeatherService.java', 'changed\n')
    await run('git commit -am "chore: 다르게 바꿈"')
    expect(await run('git cherry-pick feat/weather-retry')).toContain('자동으로 옮길 수 없어요')
  })
})
