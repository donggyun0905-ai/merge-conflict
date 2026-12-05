import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { defaultLook, outfits, outfitUnlocked, staffLooks, validLook } from '../data/looks'
import { ranks } from '../data/ranks'
import { staff } from '../data/staff'
import { emit } from '../game/events'
import { closeLook, lookEditor, openLook, playerLook, setLook } from '../game/look'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  lookEditor.open = false
})

describe('외형', () => {
  it('처음엔 책상 앞 그 모습 (하늘색 후드티 · 헤드폰), 새 게임마다 따로', () => {
    expect(store.look).toEqual(defaultLook)
    setLook({ hair: 'long' })
    expect(initialProgress().look.hair).toBe('short')
  })

  it('동료는 모두 그린 얼굴이 있고, 상사 둘은 따로 그린다', () => {
    for (const s of staff) {
      if (s.boss) expect(staffLooks).not.toHaveProperty(s.id)
      else expect(staffLooks).toHaveProperty(s.id)
    }
  })

  it('옷은 직급마다 하나씩 열리고, 아직 안 열린 옷은 못 입는다', () => {
    for (const r of ranks.slice(1))
      expect(
        outfits.some((o) => o.from === r.id),
        r.id,
      ).toBe(true)
    expect(setLook({ outfit: 'blazer' })).toBe(false)
    expect(playerLook.value.outfit).toBe('hoodie')
    store.career.rank = 'lead'
    expect(setLook({ outfit: 'blazer', outfitColor: '#121417' })).toBe(true)
    expect(playerLook.value).toMatchObject({ outfit: 'blazer', outfitColor: '#121417' })
    expect(outfitUnlocked('turtleneck', 'lead')).toBe(false)
  })

  it('알 수 없는 값이 저장돼 있으면 그 부분만 기본으로', () => {
    const l = validLook({ ...defaultLook, hair: 'mohawk' as never, skin: 'red', outfit: 'turtleneck' }, 'junior')
    expect(l).toEqual({ ...defaultLook })
    // An old save without a look at all.
    expect(validLook(undefined, 'intern')).toEqual(defaultLook)
  })

  it('진급하면 새로 열린 옷을 알려 준다', () => {
    store.career.rank = 'senior'
    emit('career.promoted', { from: 'mid', to: 'senior' })
    expect(store.messages.at(-1)).toMatchObject({ from: 'angel' })
    expect(store.messages.at(-1)!.text).toContain('재킷')
  })

  it('거울을 보는 동안 시계는 멈춘다', () => {
    openLook()
    expect(store.examOpen).toBe(true)
    closeLook()
    expect(store.examOpen).toBe(false)
    expect(lookEditor.open).toBe(false)
  })
})
