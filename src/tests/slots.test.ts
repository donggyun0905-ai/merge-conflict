import { beforeEach, describe, expect, it } from 'vitest'
import { SAVE_VERSION, migrate } from '../game/saveMigrations'
import { SLOTS, activeSlot, deleteSlot, slotStorage, slotSummaries, slotSummary } from '../game/slots'
import { createDisk } from '../terminal/fs'

const v4 = (rank: string, day: number) => ({
  version: 4,
  diskId: 'disk',
  savedAt: 1234,
  progress: { career: { rank, day }, introSeen: true, records: {} },
})

const idbNames = async () => (await indexedDB.databases()).map((d) => d.name)

beforeEach(() => localStorage.clear())

describe('세이브 슬롯 저장 위치', () => {
  it('1번 슬롯은 슬롯 전 이름 그대로라 기존 게임이 그대로 1번이 된다', () => {
    expect(slotStorage(1)).toEqual({
      save: 'merge-conflict:save',
      cloud: 'merge-conflict:cloud',
      wipeFlag: 'merge-conflict:wipe-disk',
      disk: 'merge-conflict-disk',
      db: 'merge-conflict-db',
      morning: 'merge-conflict-morning',
    })
  })

  it('세 슬롯은 진행 · 클라우드 코드 · 디스크 · DB 를 하나도 같이 쓰지 않는다', () => {
    const all = SLOTS.flatMap((s) => Object.values(slotStorage(s)))
    expect(new Set(all).size).toBe(all.length)
    // The practice disk and database are shared on purpose (wiped every run); no slot may use them.
    expect(all).not.toContain('merge-conflict-practice')
    expect(all).not.toContain('merge-conflict-practice-db')
  })

  it('고른 슬롯이 없으면 1번으로 시작한다', () => {
    expect(activeSlot).toBe(1)
  })

  it('슬롯마다 디스크가 따로라 한 슬롯의 파일이 다른 슬롯에 보이지 않는다', async () => {
    const one = createDisk('slots-test-a', true)
    const two = createDisk('slots-test-b', true)
    await one.writeText('/memo.txt', '1번 슬롯')
    expect(await one.readText('/memo.txt')).toBe('1번 슬롯')
    expect(await two.exists('/memo.txt')).toBe(false)
  })
})

describe('세이브 v5', () => {
  it('v4 세이브는 이름 없는 프로필이 생기고 나머지는 그대로', () => {
    const save = migrate(v4('junior', 30))
    expect(save?.version).toBe(SAVE_VERSION)
    expect(save?.progress.profile).toEqual({ name: null })
    expect(save?.progress.career).toEqual({ rank: 'junior', day: 30 })
    expect(save?.progress.introSeen).toBe(true)
  })

  it('이름이 있는 세이브는 이름을 그대로 둔다', () => {
    const save = migrate({ ...v4('intern', 2), progress: { ...v4('intern', 2).progress, profile: { name: '하늘' } } })
    expect(save?.progress.profile.name).toBe('하늘')
  })
})

describe('슬롯 카드', () => {
  it('게임을 불러오지 않고 저장된 내용만 읽는다: 빈 슬롯 · 옛 세이브 · 망가진 세이브', () => {
    localStorage.setItem(slotStorage(2).save, JSON.stringify(v4('senior', 120)))
    localStorage.setItem(slotStorage(3).save, '{망가짐')
    expect(slotSummaries()).toEqual([
      { slot: 1, empty: true, name: null, rank: null, day: null, savedAt: null, look: null, hard: 0, path: 'cto' },
      {
        slot: 2,
        empty: false,
        name: null,
        rank: 'senior',
        day: 120,
        savedAt: 1234,
        look: null,
        hard: 0,
        path: 'cto',
        bought: [],
      },
      { slot: 3, empty: true, name: null, rank: null, day: null, savedAt: null, look: null, hard: 0, path: 'cto' },
    ])
  })

  it('읽을 수 없는 버전도 빈 슬롯으로 보인다', () => {
    localStorage.setItem(slotStorage(2).save, JSON.stringify({ version: 99, diskId: 'x', progress: {} }))
    expect(slotSummary(2).empty).toBe(true)
  })
})

/** Make an IndexedDB database the way a slot's disk or database would be, and close it. */
const makeIdb = (name: string) =>
  new Promise<void>((resolve) => {
    const req = indexedDB.open(name)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onsuccess = () => {
      req.result.close()
      resolve()
    }
  })

describe('슬롯 지우기', () => {
  it('세이브 · 클라우드 코드 · 디스크 · DB 를 모두 지우고, 다른 슬롯은 건드리지 않는다', async () => {
    const two = slotStorage(2)
    const one = slotStorage(1)
    localStorage.setItem(two.save, JSON.stringify(v4('lead', 200)))
    localStorage.setItem(two.cloud, JSON.stringify({ code: 'ABCDEFGHJKLMNPQR' }))
    localStorage.setItem(one.save, JSON.stringify(v4('intern', 3)))
    await makeIdb(two.disk)
    await makeIdb(`/pglite/${two.db}`)
    await makeIdb(two.morning)
    await makeIdb('slots-test-other')

    expect(await deleteSlot(2)).toBe(true)

    expect(localStorage.getItem(two.save)).toBeNull()
    expect(localStorage.getItem(two.cloud)).toBeNull()
    const left = await idbNames()
    expect(left).not.toContain(two.disk)
    expect(left).not.toContain(`/pglite/${two.db}`)
    expect(left).not.toContain(two.morning)
    expect(left).toContain('slots-test-other')
    expect(slotSummary(2).empty).toBe(true)
    expect(slotSummary(1)).toMatchObject({ empty: false, rank: 'intern', day: 3 })
  })

  it('다른 탭에서 그 슬롯을 열고 있으면 다 지우지 못했다고 알려 준다', async () => {
    const three = slotStorage(3)
    const disk = createDisk(three.disk) // stays open, like a game running in another tab
    await disk.writeText('/memo.txt', '열려 있음')
    localStorage.setItem(three.save, JSON.stringify(v4('junior', 40)))

    expect(await deleteSlot(3)).toBe(false)
    expect(slotSummary(3).empty).toBe(true)
  })

  it('지금 하고 있는 슬롯은 지울 수 없다 (새 게임으로 다시 시작)', async () => {
    await expect(deleteSlot(activeSlot)).rejects.toThrow()
  })
})
