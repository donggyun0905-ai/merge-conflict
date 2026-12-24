import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievements } from '../data/achievements'
import { balance } from '../config/balance'
import { blackEndingLine, HELL } from '../data/black'
import { halfBossFor } from '../data/bosses'
import { allTraining, blackPool, blackReview, blackTrack, blackTrackUpTo, rankTrack } from '../data/campaign'
import type { RankId } from '../data/ranks'
import { staffById } from '../data/staff'
import {
  optionalTraining,
  ownWork,
  startBlack as begin,
  trackOf,
  transferToSubsidiary as transfer,
} from '../game/black'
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

/** Without the draw of a new game (blackDraw.test.ts): the first list, in its order. */
function startBlack() {
  begin()
  store.black.drawn = {}
}
function transferToSubsidiary() {
  transfer()
  store.black.drawn = {}
}

describe('블랙기업 전용 업무', () => {
  it('직급마다 셋 이상, 모두 그 루트 전용이며 바꾼 문화 한 줄이 있다', () => {
    expect(blackMissions.length).toBeGreaterThanOrEqual(27)
    expect(RANKS.flatMap(blackPool).sort()).toEqual(blackMissions.map((m) => m.id).sort())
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
    expect(nextTrackMission()).toBe(blackReview.mid![0])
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

  it('미들부터는 자회사 업무가 순번이고, 일반 업무는 복습 몇 개만 사이에 온다', () => {
    startBlack()
    for (const rank of ['mid', 'senior', 'lead'] as RankId[]) {
      const own = ownWork(rank)
      const review = blackReview[rank]!
      // Black work of the ranks before comes first, if any is left.
      const half = halfBossFor(rank)!.missionId
      const track = trackOf(rank)
        .filter((id) => id !== half)
        .slice(-(own.length + review.length))
      expect(track.filter((id) => !own.includes(id))).toEqual(review)
      expect(review.length).toBeLessThan(own.length)
      for (const id of review) expect(rankTrack[rank]).toContain(id)
      expect(own).toContain(track[0])
      expect(track[2]).toBe(review[0])
    }
    // Two bosses' other paths keep the whole track.
    Object.assign(store, initialProgress())
    expect(trackOf('mid')).toEqual(rankTrack.mid)
  })

  it('자회사의 진급 요건은 자회사 업무로 재고, 근무일이 짧다', () => {
    startBlack()
    const met = () => requirementStatus().filter((r) => r.met).length
    const req = (word: string) => requirementStatus().find((r) => r.label.includes(word))!
    expect(req('캡스톤')).toBeUndefined()
    for (const id of trackOf('mid')) record(id)
    expect(req('자회사 미들 업무').met).toBe(true)
    store.career.day = 13
    expect(req('근무 14일').met).toBe(false)
    store.career.day = 14
    expect(req('근무 14일').met).toBe(true)
    expect(met()).toBeGreaterThan(1)
    // Back at 본사 the usual list asks again, with the earlier career counted.
    store.path = { id: 'cto', since: 60, how: 'return' }
    expect(req('근무').label).toContain('경력 40일')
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
  it('경력직의 첫 이틀에는 장애가 없다', () => {
    startBlack()
    for (const day of [1, balance.black.firstIncidentDay - 1]) {
      store.career.day = day
      expect(incidents.filter(eligible)).toEqual([])
    }
    store.career.day = balance.black.firstIncidentDay
    expect(incidents.filter(eligible).length).toBeGreaterThan(0)
  })

  it('건너뛴 업무 뒤에 오는 장애도 나고, 앞으로 받을 업무 뒤의 장애는 그 업무를 기다린다', () => {
    const inc = (id: string) => incidents.find((i) => i.id === id)!
    startBlack()
    store.career.day = 60
    for (const i of incidents)
      if ((i.minRank ?? 'intern') !== 'senior' && i.minRank !== 'lead') expect(eligible(i), i.id).toBe(true)
    store.career.rank = 'senior'
    // engram-outbox is never handed out at the subsidiary, back at 본사 it is.
    expect(eligible(inc('consumer-lag'))).toBe(true)
    store.path = { id: 'cto', since: 60, how: 'return' }
    expect(eligible(inc('consumer-lag'))).toBe(false)
    // Everyone else still waits for the work first.
    Object.assign(store, initialProgress())
    store.career.rank = 'mid'
    store.career.day = 60
    expect(eligible(inc('api-5xx'))).toBe(false)
  })
})

describe('블랙기업 CTO 엔딩', () => {
  const TOTAL = blackTrackUpTo('cto', 'mid').length
  const MOST = Math.ceil(TOTAL * 0.8)
  function blackCto(changed: number) {
    startBlack()
    store.career.rank = 'cto'
    store.career.day = 300
    store.log.lateDays = 41
    for (const id of blackTrackUpTo('cto', 'mid').slice(0, changed)) record(id)
  }

  it('블랙기업 루트에서 CTO 가 되면 블랙기업 회고가 열린다: 야근 일수 · 바꾼 문화 · 편지', () => {
    blackCto(MOST)
    maybeShowEnding()
    expect(ending.open).toBe(true)
    expect(ending.mode).toBe('black')
    const r = retrospective()
    expect(r.black?.title).toBe('문화를 바꾼 지옥회사 CTO')
    expect(r.black?.lateDays).toBe(41)
    expect(r.black?.culture).toHaveLength(MOST)
    expect(r.black?.cultureTotal).toBe(TOTAL)
    expect(r.black?.culture[0]!.line).toBe(missionById['black-weekend-hotfix']!.culture)
    expect(r.black?.how).toBe('start')
    expect(r.timeline[0]).toEqual({ day: 1, rank: 'mid' })
    expect(r.letters.find((l) => l.from === 'angel')!.text).toContain(HELL)
  })

  it('바꾼 문화가 적으면 다른 제목', () => {
    blackCto(Math.ceil(TOTAL * 0.4))
    expect(retrospective().black?.title).toBe('버티며 바꾼 지옥회사 CTO')
    store.records = {}
    expect(retrospective().black?.title).toBe('끝까지 남은 지옥회사 CTO')
  })

  it('처음 닫으면 마도진이 한마디 하고, 갤러리에 블랙기업 엔딩으로 남는다', () => {
    blackCto(TOTAL)
    openEnding()
    closeEnding()
    expect(store.ending.seen).toBe(true)
    expect(store.messages.some((m) => m.from === 'devil' && m.text.includes(blackEndingLine))).toBe(true)
    collect(store as unknown as Progress)
    expect(gallery.endings.black).toBe(300)
    expect(gallery.endings.cto).toBeUndefined()
  })

  it('블랙 CTO 가 돼도 본사 백도윤은 상무 그대로고, 마도진은 마감 안내도 존댓말로 한다', () => {
    blackCto(TOTAL)
    expect(staffById.cto.title).toBe('상무')
    store.messages = []
    assign('cto-error-budget')
    const said = store.messages.filter((m) => m.from === 'devil').map((m) => m.text)
    expect(said.at(-1)).toContain('체크해 두십쇼')
  })

  it('블랙기업 루트에는 CTO 1년 차 회고가 없고, CTO 루트 회고는 그대로', () => {
    blackCto(TOTAL)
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
