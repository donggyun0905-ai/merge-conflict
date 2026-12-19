import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievements } from '../data/achievements'
import { blackEndingLine, SUBSIDIARY } from '../data/black'
import { blackTrack, blackTrackUpTo, rankTrack } from '../data/campaign'
import type { RankId } from '../data/ranks'
import { startBlack } from '../game/black'
import { closeEnding, ending, epilogueDue, maybeShowEnding, openEnding, retrospective } from '../game/ending'
import { collect, gallery } from '../game/gallery'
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
  it('열세 개가 있고, 직급마다 둘 · 셋, 모두 그 루트 전용이며 바꾼 문화 한 줄이 있다', () => {
    expect(blackMissions).toHaveLength(13)
    expect(blackTrackUpTo('cto')).toEqual(blackMissions.map((m) => m.id))
    for (const ids of Object.values(blackTrack)) expect(ids.length).toBeGreaterThanOrEqual(2)
    for (const m of blackMissions) {
      expect(missionById[m.id]).toBe(m)
      expect(m.path).toBe('black')
      expect(m.culture?.length).toBeGreaterThan(5)
      expect(m.from).toBe('devil')
    }
  })

  it('블랙기업 루트에서는 그 직급까지의 전용 업무가 먼저 온다 (늦게 와도 앞 직급 것부터)', () => {
    startBlack()
    store.career.rank = 'mid'
    expect(nextTrackMission()).toBe('black-crunch-schedule')
    for (const id of blackTrackUpTo('mid')) record(id)
    expect(nextTrackMission()).toBe(rankTrack.mid![0])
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

describe('블랙기업 CTO 엔딩', () => {
  function blackCto(changed: number) {
    startBlack()
    store.career.rank = 'cto'
    store.career.day = 300
    store.log.lateDays = 41
    for (const id of blackTrackUpTo('cto').slice(0, changed)) record(id)
  }

  it('블랙기업 루트에서 CTO 가 되면 블랙기업 회고가 열린다: 야근 일수 · 바꾼 문화 · 편지', () => {
    blackCto(11)
    maybeShowEnding()
    expect(ending.open).toBe(true)
    expect(ending.mode).toBe('black')
    const r = retrospective()
    expect(r.black?.title).toBe('문화를 바꾼 블랙기업 CTO')
    expect(r.black?.lateDays).toBe(41)
    expect(r.black?.culture).toHaveLength(11)
    expect(r.black?.cultureTotal).toBe(13)
    expect(r.black?.culture[0]!.line).toBe(missionById['black-crunch-schedule']!.culture)
    expect(r.black?.how).toBe('start')
    expect(r.letters.find((l) => l.from === 'angel')!.text).toContain(SUBSIDIARY)
  })

  it('바꾼 문화가 적으면 다른 제목', () => {
    blackCto(6)
    expect(retrospective().black?.title).toBe('버티며 바꾼 블랙기업 CTO')
    store.records = {}
    expect(retrospective().black?.title).toBe('끝까지 남은 블랙기업 CTO')
  })

  it('처음 닫으면 마도진이 한마디 하고, 갤러리에 블랙기업 엔딩으로 남는다', () => {
    blackCto(13)
    openEnding()
    closeEnding()
    expect(store.ending.seen).toBe(true)
    expect(store.messages.some((m) => m.from === 'devil' && m.text === blackEndingLine)).toBe(true)
    collect(store as unknown as Progress)
    expect(gallery.endings.black).toBe(300)
    expect(gallery.endings.cto).toBeUndefined()
  })

  it('블랙기업 루트에는 CTO 1년 차 회고가 없고, CTO 루트 회고는 그대로', () => {
    blackCto(13)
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
