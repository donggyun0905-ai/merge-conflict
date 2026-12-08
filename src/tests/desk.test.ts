import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { achievementById } from '../data/achievements'
import { bondStories } from '../data/cutscenes/bond'
import { deskItemById, deskItems, slotBox, STICKER_MAX, stickerArea, stickerDesigns } from '../data/deskItems'
import type { DeskShape } from '../data/deskItems'
import { shopItemById } from '../data/shop'
import { installConditionRules } from '../game/condition'
import {
  addSticker,
  BLOOM_DAYS,
  boardLines,
  clockLine,
  deskColor,
  deskSlots,
  installDeskRules,
  moodLampOn,
  ownedStickers,
  placeDesk,
  receiveDesk,
  setDeskColor,
  slotOf,
  toggleDesk,
  waterPlant,
} from '../game/desk'
import { emit } from '../game/events'
import { migrate } from '../game/saveMigrations'
import { buy } from '../game/shop'
import { initialProgress, store } from '../game/store'

beforeAll(() => {
  installDeskRules()
  installConditionRules()
})
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true, view: 'office' })
  store.wallet.cash = 50_000_000
  store.career.day = 20
})

describe('물건 데이터', () => {
  it('인연 100 선물 13개가 모두 책상 물건으로 있고, 못 사요', () => {
    const giftIds = Object.values(bondStories).map((s) => s.gift.id)
    expect(giftIds).toHaveLength(13)
    for (const id of giftIds) {
      expect(deskItemById[id], id).toBeTruthy()
      expect(deskItemById[id]!.price).toBeNull()
      expect(deskItemById[id]!.name).toBe(Object.values(bondStories).find((s) => s.gift.id === id)!.gift.name)
      expect(shopItemById[id], id).toBeUndefined()
      expect(buy(id)).toBe('없는 상품이에요.')
    }
  })

  it('다티몰 책상 분류: 12개 안팎, 5만 ~ 300만', () => {
    const sold = deskItems.filter((i) => i.price !== null)
    expect(sold.length).toBeGreaterThanOrEqual(10)
    expect(sold.length).toBeLessThanOrEqual(14)
    for (const i of sold) {
      expect(shopItemById[i.id]?.category, i.id).toBe('desk')
      expect(i.price!).toBeGreaterThanOrEqual(50_000)
      expect(i.price!).toBeLessThanOrEqual(3_000_000)
    }
  })

  it('그림은 자기 칸 안에 있어요 (좌표가 상자 밖으로 안 나감)', () => {
    const points = (s: DeskShape): [number, number][] => {
      const a = s.a ?? {}
      const n = (k: string) => Number(a[k] ?? 0)
      if (s.kids) return s.kids.flatMap(points)
      switch (s.t) {
        case 'rect':
          return [
            [n('x'), n('y')],
            [n('x') + n('width'), n('y') + n('height')],
          ]
        case 'circle':
          return [
            [n('cx') - n('r'), n('cy') - n('r')],
            [n('cx') + n('r'), n('cy') + n('r')],
          ]
        case 'ellipse': {
          // Rotated ellipses (leaves) are checked by their longest side.
          const turned = String(a.transform ?? '').includes('rotate')
          const rx = turned ? Math.max(n('rx'), n('ry')) : n('rx')
          const ry = turned ? Math.max(n('rx'), n('ry')) : n('ry')
          return [
            [n('cx') - rx, n('cy') - ry],
            [n('cx') + rx, n('cy') + ry],
          ]
        }
        case 'line':
          return [
            [n('x1'), n('y1')],
            [n('x2'), n('y2')],
          ]
        case 'path': {
          const nums = String(a.d)
            .match(/-?\d+(\.\d+)?/g)!
            .map(Number)
          // Arcs (A rx ry rot large sweep x y) carry radii and flags: only take the end points.
          if (/A/.test(String(a.d))) return []
          const out: [number, number][] = []
          for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i]!, nums[i + 1]!])
          return out
        }
        case 'text':
          return [[n('x'), n('y')]]
        default:
          return []
      }
    }
    for (const item of deskItems) {
      if (item.slot === 'color' || item.slot === 'sticker') continue
      const [l, t, r, b] = slotBox[item.slot]
      for (const s of item.shapes)
        for (const [x, y] of points(s)) {
          expect(x, `${item.id} x`).toBeGreaterThanOrEqual(l)
          expect(x, `${item.id} x`).toBeLessThanOrEqual(r)
          expect(y, `${item.id} y`).toBeGreaterThanOrEqual(t)
          expect(y, `${item.id} y`).toBeLessThanOrEqual(b)
        }
    }
  })

  it('스티커는 묶음 6장 + 선물 2장, 색은 하늘색 · 검정 · 흰색 · 회색 계열만', () => {
    expect(stickerDesigns.filter((s) => s.from === 'desk-stickers')).toHaveLength(6)
    expect(stickerDesigns.filter((s) => s.from.startsWith('gift-'))).toHaveLength(2)
    const allowed = new Set([
      '#121417',
      '#8fcdf0',
      '#2f8fd0',
      '#8e979f',
      '#ffffff',
      '#e9f7ff',
      '#d6efff',
      '#e9ecef',
      '#252b33',
      '#5fae7e', // plants: the same greens as the office's own plants
      '#4c9a6c',
      'none',
    ])
    const colors = (s: DeskShape): string[] => [
      ...['fill', 'stroke'].flatMap((k) => (s.a?.[k] !== undefined ? [String(s.a[k])] : [])),
      ...(s.kids ?? []).flatMap(colors),
    ]
    for (const item of [...deskItems, ...stickerDesigns])
      for (const s of item.shapes) for (const c of colors(s)) expect(allowed, `${item.id} ${c}`).toContain(c)
  })
})

describe('사고 놓기', () => {
  it('다티몰에서 사면 내 것이 되고, 빈 칸이면 바로 책상에 놓여요', () => {
    expect(buy('desk-clock')).toBeNull()
    expect(store.desk.owned).toContain('desk-clock')
    expect(store.desk.placed.right).toBe('desk-clock')
    expect(buy('desk-clock')).toBe('보유 중')
  })

  it('산 물건만 놓기, 칸 하나에 하나, 책상 위 물건은 왼쪽 · 오른쪽 어디든', () => {
    expect(placeDesk('desk-pot', 'right')).toBe('아직 없는 물건이에요.')
    buy('desk-clock')
    buy('desk-pot') // right is taken: goes to the left
    expect(store.desk.placed).toMatchObject({ right: 'desk-clock', left: 'desk-pot' })
    expect(placeDesk('desk-pot', 'right')).toBeNull()
    expect(store.desk.placed.right).toBe('desk-pot')
    expect(store.desk.placed.left).toBeUndefined()
    expect(slotOf('desk-clock')).toBeNull() // back in the drawer, still owned
    expect(store.desk.owned).toContain('desk-clock')
    expect(placeDesk('desk-pot', 'wall')).toBe('거기에는 안 맞아요.')
  })

  it('세 번째 책상 물건은 자리가 없으면 서랍에 (놓인 것은 그대로)', () => {
    buy('desk-clock')
    buy('desk-pot')
    buy('desk-fan')
    expect(store.desk.placed).toMatchObject({ right: 'desk-clock', left: 'desk-pot' })
    expect(slotOf('desk-fan')).toBeNull()
  })

  it('인연 100 선물도 받으면 빈 칸에 놓여요', () => {
    receiveDesk('gift-park-coupon')
    receiveDesk('gift-jiyoon-cheatsheet')
    expect(store.desk.placed.wall).toBe('gift-park-coupon')
    expect(store.desk.owned).toEqual(['gift-park-coupon', 'gift-jiyoon-cheatsheet'])
  })

  it('책상 색: 산 색만, 기본은 검정 (null)', () => {
    expect(setDeskColor('desk-sky')).toBe('아직 없는 색이에요.')
    buy('desk-sky')
    expect(deskColor()).toBe('#8fcdf0')
    setDeskColor(null)
    expect(deskColor()).toBeNull()
  })

  it('블랙기업 책상은 칸이 셋, 스티커는 못 붙여요', () => {
    store.path.id = 'black'
    expect(deskSlots()).toEqual(['left', 'right', 'monitor'])
    receiveDesk('gift-park-coupon')
    expect(store.desk.placed.wall).toBeUndefined()
    expect(placeDesk('gift-park-coupon', 'wall')).toBe('이 책상에는 그 자리가 없어요.')
    buy('desk-stickers')
    expect(addSticker('st-cloud', 900, 550)).toContain('스티커를 붙일 데가 없어요')
  })

  it('스티커: 가진 디자인만, 서랍 앞 안으로, 12장까지', () => {
    expect(addSticker('st-cloud', 900, 550)).toBe('없는 스티커예요.')
    buy('desk-stickers')
    receiveDesk('gift-cto-sticker')
    expect(ownedStickers()).toHaveLength(7)
    expect(addSticker('st-cloud', 0, 9999)).toBeNull()
    const s = store.desk.stickers[0]!
    expect(s.x).toBeGreaterThanOrEqual(stickerArea.x)
    expect(s.y).toBeLessThanOrEqual(stickerArea.y + stickerArea.h)
    for (let i = 1; i < STICKER_MAX; i++) addSticker('gift-cto-sticker', 900, 550)
    expect(addSticker('st-cloud', 900, 550)).toContain('12장까지')
  })
})

describe('누르면', () => {
  it('화분: 하루 한 번, 7일 연속이면 꽃 (업적), 하루 거르면 처음부터', () => {
    buy('desk-pot')
    expect(waterPlant('desk-pot')).toContain('물을 줬다')
    expect(waterPlant('desk-pot')).toContain('이미')
    store.career.day += 2 // skipped a day
    waterPlant('desk-pot')
    expect(store.desk.plants['desk-pot']!.streak).toBe(1)
    for (let i = 1; i < BLOOM_DAYS; i++) {
      store.career.day += 1
      waterPlant('desk-pot')
    }
    expect(store.desk.bloomed).toEqual(['desk-pot'])
    expect(achievementById['desk-bloom']!.check(store)).toBe(true)
    expect(store.achievements['desk-bloom']).toBeTruthy()
  })

  it('탁상시계: 퇴근까지 남은 시간', () => {
    store.clock = balance.workEnd - 90
    expect(clockLine()).toContain('1시간 30분')
    store.clock = balance.workEnd + 20
    expect(clockLine()).toContain('20분 지났다')
  })

  it('화이트보드: 최근 노트 제목을 두 줄로', () => {
    expect(boardLines()[0]).toBe('(비어 있음)')
    store.notes.items.unshift({
      id: 'n1',
      title: '레디스 캐시 TTL 정리하기 메모',
      body: '',
      template: 'blank' as never,
      created: 1,
      updated: 1,
    })
    const [a, b] = boardLines()
    expect(a).toBe('레디스 캐시 T')
    expect(b.endsWith('…') || b.length <= 8).toBe(true)
  })

  it('무드등을 켜 두면 야근 때 컨디션이 조금 덜 닳아요 (낮에는 그대로)', () => {
    const wear = (minutes: number, from: number) => {
      store.condition.value = 80
      store.view = 'computer'
      for (let m = 0; m < minutes; m++) emit('clock.tick', { minute: from + m })
      return 80 - store.condition.value
    }
    const late = balance.workEnd + 1
    // Three hours of overtime.
    const without = wear(180, late)
    const day = wear(180, 9 * 60)
    buy('desk-mood-lamp')
    expect(moodLampOn()).toBe(true)
    const withLamp = wear(180, late)
    expect(withLamp).toBeLessThan(without)
    expect(without - withLamp).toBeLessThanOrEqual(2) // a small help only
    expect(wear(180, 9 * 60)).toBe(day) // daytime: the same with or without
    toggleDesk('desk-mood-lamp')
    expect(moodLampOn()).toBe(false)
    expect(wear(180, late)).toBe(without)
  })
})

describe('세이브', () => {
  it('예전 세이브 (v5, desk 에 owned 만) 를 열면 나머지가 채워져요', () => {
    const old = {
      version: 5,
      diskId: 'x',
      savedAt: 0,
      progress: { ...initialProgress(), desk: { owned: ['gift-park-coupon'] } },
    }
    const save = migrate(old)!
    expect(save.progress.desk).toEqual({
      owned: ['gift-park-coupon'],
      placed: {},
      stickers: [],
      color: null,
      off: [],
      plants: {},
      bloomed: [],
    })
  })
})
