import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievements } from '../data/achievements'
import { blackEndingLine, SUBSIDIARY } from '../data/black'
import { allTraining, blackTrack, blackTrackUpTo, rankTrack } from '../data/campaign'
import type { RankId } from '../data/ranks'
import { optionalTraining, startBlack, transferToSubsidiary } from '../game/black'
import { startDay } from '../game/career'
import { requirementStatus } from '../game/promotion'
import { assign } from '../game/work'
import { closeEnding, ending, epilogueDue, maybeShowEnding, openEnding, retrospective } from '../game/ending'
import { collect, gallery } from '../game/gallery'
import { incidents } from '../data/incidents'
import { eligible } from '../game/incidents'
import { installRules, nextTrackMission } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { Progress } from '../game/store'
import { missionById, missions } from '../missions'
import { blackMissions } from '../missions/black'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  ending.open = false
  gallery.endings = {}
})

const record = (id: string) =>
  (store.records[id] = { doneAt: 'Day 9', runs: 0, stars: 2, bestSeconds: null, bestCommands: null })

const RANKS: RankId[] = ['intern', 'junior', 'mid', 'senior', 'lead', 'cto']

describe('블랙기업 전용 업무', () => {
  it('스물세 개가 있고, 직급마다 셋 이상, 모두 그 루트 전용이며 바꾼 문화 한 줄이 있다', () => {
    expect(blackMissions).toHaveLength(23)
    expect(blackTrackUpTo('cto')).toEqual(blackMissions.map((m) => m.id))
    for (const ids of Object.values(blackTrack)) expect(ids.length).toBeGreaterThanOrEqual(3)
    for (const m of blackMissions) {
      expect(missionById[m.id]).toBe(m)
      expect(m.path).toBe('black')
      expect(m.culture?.length).toBeGreaterThan(5)
      expect(m.from).toBe('devil')
    }
  })

  it('블랙기업 루트에서는 그 직급까지의 전용 업무가 먼저 온다 (전출로 늦게 와도 앞 직급 것부터)', () => {
    transferToSubsidiary()
    store.career.rank = 'mid'
    expect(nextTrackMission()).toBe('black-crunch-schedule')
    for (const id of blackTrackUpTo('mid')) record(id)
    expect(nextTrackMission()).toBe(rankTrack.mid![0])
  })

  it('경력직 (새 게임 모드) 은 미들 것부터: 인턴 · 주니어 업무와 기초 교육은 배정되지 않는다', () => {
    startBlack()
    startDay(1)
    expect(store.work.current).toBe('black-weekend-hotfix')
    expect(store.work.queue).toEqual([])
    const given: string[] = []
    for (let id = nextTrackMission(); id; id = nextTrackMission()) {
      record(id)
      given.push(id)
    }
    expect(given.filter((id) => /^(edu|onboard)-/.test(id))).toEqual([])
    // The day-by-day campaign never comes, however many days pass, not even back at 본사.
    store.work.current = null
    startDay(8)
    expect([store.work.current, ...store.work.queue]).not.toContain('commute-dust-grade')
  })

  it('경력직의 진급: 교육 없이도 미들 업무가 끝나고, 경력 40일이 근무일에 더해진다', () => {
    startBlack()
    const req = (word: string) => requirementStatus().find((r) => r.label.includes(word))!
    for (const id of rankTrack.mid!) if (!id.startsWith('edu-')) record(id)
    expect(req('미들 업무').met).toBe(true)
    expect(req('근무').label).toContain('경력 40일')
    const need = Number(req('근무').label.match(/근무 (\d+)일/)![1])
    store.career.day = need - 41
    expect(req('근무').met).toBe(false)
    store.career.day = need - 40
    expect(req('근무').met).toBe(true)
  })

  it('경력직은 기록실에서 기초 교육을 골라 듣고, 다른 슬롯은 그럴 수 없다', () => {
    expect(allTraining).toContain('edu-kafka-basics')
    expect(allTraining.every((id) => missionById[id])).toBe(true)
    expect(optionalTraining('edu-kafka-basics')).toBe(false)
    startBlack()
    expect(optionalTraining('edu-kafka-basics')).toBe(true)
    expect(optionalTraining('commute-dust-grade')).toBe(false)
    // Handed out anyway (an old queue): practice has no deadline and no handover step.
    assign('edu-kafka-basics')
    expect(store.work.black).toBe(false)
    expect(store.work.deadline).toBeNull()
  })

  it('CTO 루트에서는 어느 직급에서도 전용 업무가 오지 않는다', () => {
    for (const rank of RANKS) {
      store.career.rank = rank
      expect(nextTrackMission() ?? '', rank).not.toMatch(/^black-/)
    }
  })

  it('"다 해 봤어요" 는 한 루트 전용 업무 없이도 받을 수 있다', () => {
    const all = achievements.find((a) => a.id === 'missions-all')!
    const p = { ...initialProgress(), records: {} } as Progress
    for (const m of missions) if (!m.path) p.records[m.id] = { ...store.records[m.id], doneAt: 'Day 1' } as never
    expect(all.check(p)).toBe(true)
    delete p.records['commute-dust-grade']
    expect(all.check(p)).toBe(false)
  })
})

describe('경력직의 긴급 장애', () => {
  it('건너뛴 업무 뒤에 오는 장애도 나고, 앞으로 받을 업무 뒤의 장애는 그 업무를 기다린다', () => {
    const inc = (id: string) => incidents.find((i) => i.id === id)!
    startBlack()
    store.career.day = 60
    for (const i of incidents)
      if ((i.minRank ?? 'intern') !== 'senior' && i.minRank !== 'lead') expect(eligible(i), i.id).toBe(true)
    store.career.rank = 'senior'
    expect(eligible(inc('consumer-lag'))).toBe(false)
    record('engram-outbox')
    expect(eligible(inc('consumer-lag'))).toBe(true)
    // Everyone else still waits for the work first.
    Object.assign(store, initialProgress())
    store.career.rank = 'mid'
    store.career.day = 60
    expect(eligible(inc('api-5xx'))).toBe(false)
  })
})

describe('블랙기업 CTO 엔딩', () => {
  function blackCto(changed: number) {
    startBlack()
    store.career.rank = 'cto'
    store.career.day = 300
    store.log.lateDays = 41
    for (const id of blackTrackUpTo('cto', 'mid').slice(0, changed)) record(id)
  }

  it('블랙기업 루트에서 CTO 가 되면 블랙기업 회고가 열린다: 야근 일수 · 바꾼 문화 · 편지', () => {
    blackCto(14)
    maybeShowEnding()
    expect(ending.open).toBe(true)
    expect(ending.mode).toBe('black')
    const r = retrospective()
    expect(r.black?.title).toBe('문화를 바꾼 블랙기업 CTO')
    expect(r.black?.lateDays).toBe(41)
    expect(r.black?.culture).toHaveLength(14)
    expect(r.black?.cultureTotal).toBe(17)
    expect(r.black?.culture[0]!.line).toBe(missionById['black-weekend-hotfix']!.culture)
    expect(r.black?.how).toBe('start')
    expect(r.timeline[0]).toEqual({ day: 1, rank: 'mid' })
    expect(r.letters.find((l) => l.from === 'angel')!.text).toContain(SUBSIDIARY)
  })

  it('바꾼 문화가 적으면 다른 제목', () => {
    blackCto(7)
    expect(retrospective().black?.title).toBe('버티며 바꾼 블랙기업 CTO')
    store.records = {}
    expect(retrospective().black?.title).toBe('끝까지 남은 블랙기업 CTO')
  })

  it('처음 닫으면 마도진이 한마디 하고, 갤러리에 블랙기업 엔딩으로 남는다', () => {
    blackCto(17)
    openEnding()
    closeEnding()
    expect(store.ending.seen).toBe(true)
    expect(store.messages.some((m) => m.from === 'devil' && m.text === blackEndingLine)).toBe(true)
    collect(store as unknown as Progress)
    expect(gallery.endings.black).toBe(300)
    expect(gallery.endings.cto).toBeUndefined()
  })

  it('블랙기업 루트에는 CTO 1년 차 회고가 없고, CTO 루트 회고는 그대로', () => {
    blackCto(17)
    store.ending.seen = true
    for (const id of rankTrack.cto ?? []) record(id)
    expect(epilogueDue()).toBe(false)
    openEnding()
    expect(ending.mode).toBe('black')

    Object.assign(store, initialProgress())
    store.career.rank = 'cto'
    openEnding()
    expect(ending.mode).toBe('cto')
    expect(retrospective().black).toBeNull()
  })
})
