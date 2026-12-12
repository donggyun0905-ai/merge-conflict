import { beforeEach, describe, expect, it } from 'vitest'
import { hardMissions } from '../data/hard'
import {
  LINES_KEPT,
  collect,
  collectAllSlots,
  collection,
  gallery,
  missionOpen,
  outfitOpen,
  personMet,
  recordGalleryRun,
  resetGallery,
  setOpenAll,
} from '../game/gallery'
import { SAVE_VERSION } from '../game/saveMigrations'
import { deleteSlot, slotStorage } from '../game/slots'
import { store } from '../game/store'
import type { MissionRecord, Progress } from '../game/store'
import { missions } from '../missions'
import { outfits } from '../data/looks'
import { staff } from '../data/staff'
import { achievements } from '../data/achievements'
import { cutsceneInfo } from '../data/cutscenes'

const [first, second] = missions

const msg = (from: string, text: string, extra: { mine?: boolean; system?: boolean } = {}) =>
  ({ from, time: '09:00', text, ...extra }) as Progress['messages'][number]

const rec = (stars: number, bestSeconds: number): MissionRecord => ({
  stars,
  bestSeconds,
  bestCommands: null,
  runs: 1,
  doneAt: 'Day 1',
})

const saveIn = (slot: 1 | 2 | 3, progress: Partial<Progress>) =>
  localStorage.setItem(
    slotStorage(slot).save,
    JSON.stringify({
      version: SAVE_VERSION,
      diskId: 'disk',
      savedAt: 1,
      progress: { profile: { name: null }, ...progress },
    }),
  )

beforeEach(() => {
  localStorage.clear()
  resetGallery()
})

describe('갤러리 수집', () => {
  it('끝낸 업무는 별과 최고 시간을, 받기만 한 업무는 기록 없이 열린다', () => {
    collect({
      records: { [first.id]: rec(2, 300) },
      work: { current: second.id } as Progress['work'],
    })
    expect(gallery.missions[first.id]).toEqual({ stars: 2, bestSeconds: 300 })
    expect(gallery.missions[second.id]).toEqual({ stars: 0, bestSeconds: null })
    expect(missionOpen(first.id) && missionOpen(second.id)).toBe(true)
    expect(missionOpen(missions[2].id)).toBe(false)
  })

  it('여러 슬롯의 기록 중 가장 좋은 별과 시간을 따로따로 남긴다', () => {
    collect({ records: { [first.id]: rec(3, 400) } })
    collect({ records: { [first.id]: rec(1, 200) } })
    expect(gallery.missions[first.id]).toEqual({ stars: 3, bestSeconds: 200 })
    expect(collect({ records: { [first.id]: rec(1, 500) } })).toBe(false)
  })

  it('동료가 메신저로 한 말만 인물 도감에 남고, 내 말 · 시스템 알림은 빠진다', () => {
    collect({
      messages: [
        msg('angel', '어서 와요'),
        msg('angel', '어서 와요'),
        msg('angel', '네!', { mine: true }),
        msg('devil', '호감도 +5', { system: true }),
      ],
    })
    expect(gallery.people.angel?.lines).toEqual(['어서 와요'])
    expect(gallery.people.devil).toBeUndefined()
    expect(personMet('angel')).toBe(true)
    expect(personMet('devil')).toBe(false)
  })

  it(`대사는 사람마다 최근 ${LINES_KEPT}개까지만 남긴다`, () => {
    collect({ messages: Array.from({ length: LINES_KEPT + 5 }, (_, i) => msg('angel', `대사 ${i}`)) })
    const lines = gallery.people.angel!.lines
    expect(lines).toHaveLength(LINES_KEPT)
    expect(lines[0]).toBe('대사 5')
    expect(lines.at(-1)).toBe(`대사 ${LINES_KEPT + 4}`)
  })

  it('호감도는 어느 슬롯에서든 가장 높았던 값이 남는다', () => {
    collect({ affinity: { angel: 80, devil: 20 } })
    collect({ affinity: { angel: 40, devil: 60 } })
    expect(gallery.people.angel?.affinity).toBe(80)
    expect(gallery.people.devil?.affinity).toBe(60)
  })

  it('옷은 어느 슬롯에서든 오른 가장 높은 직급까지 열린다', () => {
    collect({ career: { rank: 'mid' } as Progress['career'] })
    collect({ career: { rank: 'junior' } as Progress['career'] })
    expect(gallery.topRank).toBe('mid')
    expect(outfitOpen('mid')).toBe(true)
    expect(outfitOpen('senior')).toBe(false)
  })

  it('"전부 보기" 는 보이는 것만 열고 수집률은 그대로다', () => {
    const before = collection()
    setOpenAll(true)
    expect(missionOpen(missions.at(-1)!.id)).toBe(true)
    expect(personMet(staff.at(-1)!.id)).toBe(true)
    expect(outfitOpen('cto')).toBe(true)
    expect(collection()).toEqual(before)
  })

  it('수집률은 업무 · 인물 · 옷 · 업적 · 하드 · 엔딩 · 앨범을 모두 센다', () => {
    const c0 = collection()
    expect(c0.total).toEqual({
      missions: missions.length,
      people: staff.length,
      outfits: outfits.length,
      achievements: achievements.length,
      hard: hardMissions.length,
      endings: 3, // CTO, 블랙기업 and 창업자
      scenes: cutsceneInfo.filter((c) => !c.dev).length,
    })
    expect(c0.found.missions).toBe(0)
    collect({
      records: { [first.id]: rec(1, 10) },
      messages: [msg('angel', '안녕')],
    })
    const c1 = collection()
    expect(c1.found.missions).toBe(1)
    expect(c1.found.people).toBe(1)
    // The percent is floored, so one more item may not move it; it never goes down.
    const sum = (c: typeof c0) => Object.values(c.found).reduce((n, v) => n + v, 0)
    expect(sum(c1)).toBeGreaterThan(sum(c0))
    expect(c1.percent).toBeGreaterThanOrEqual(c0.percent)
  })

  it('갤러리는 따로 저장되어 다시 읽어도 남는다', () => {
    collect({ records: { [first.id]: rec(2, 50) } })
    const saved = JSON.parse(localStorage.getItem('merge-conflict:gallery')!)
    expect(saved.missions[first.id]).toEqual({ stars: 2, bestSeconds: 50 })
  })
})

describe('갤러리 연습', () => {
  it('갤러리 연습 기록은 갤러리에만 남고 슬롯 기록은 건드리지 않는다', () => {
    const records = JSON.stringify(store.records)
    expect(recordGalleryRun(first.id, 2, 120)).toBe(true)
    expect(recordGalleryRun(first.id, 3, 150)).toBe(false)
    expect(recordGalleryRun(first.id, 1, 90)).toBe(true)
    expect(gallery.missions[first.id]).toEqual({ stars: 3, bestSeconds: 90 })
    expect(JSON.stringify(store.records)).toBe(records)
  })
})

describe('슬롯에서 모으기', () => {
  it('세 슬롯을 모두 읽고, 슬롯을 지워도 열린 것은 남는다', async () => {
    saveIn(1, { records: { [first.id]: rec(1, 99) } })
    saveIn(3, { messages: [msg('devil', '보고서 올려')], career: { rank: 'senior' } as Progress['career'] })
    localStorage.setItem(slotStorage(2).save, '{broken')
    collectAllSlots()
    expect(gallery.missions[first.id]?.stars).toBe(1)
    expect(gallery.people.devil?.lines).toEqual(['보고서 올려'])
    expect(gallery.topRank).toBe('senior')

    expect(await deleteSlot(3)).toBe(true)
    collectAllSlots()
    expect(gallery.people.devil?.lines).toEqual(['보고서 올려'])
    expect(gallery.topRank).toBe('senior')
  })
})
