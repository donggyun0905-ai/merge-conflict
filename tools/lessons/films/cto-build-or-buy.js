// 교육 영상 "사기와 만들기" 의 그림: 처음 값 → 숨은 돌보는 비용 → 3년 더하기 → 뒤집힘 → 우리 무기 → 한 군데로 모으기 → 다시 볼 숫자.
import script from './cto-build-or-buy.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['살까요,', '만들까요?'],
  cues: (w) => ({
    care: w('hide', '누군가'),
    night: w('hide', '새벽'),
    add: w('three', '만드는 돈'),
    run: w('three', '매달'),
    man: w('three', '돌보는'),
    buy: w('turn', '일억'),
    make: w('turn', '이억'),
    core: w('core', '무기라면'),
    same: w('core', '똑같이'),
    one: w('lock', '한 군데로'),
    fix: w('lock', '거기만'),
    num: w('again', '삼십'),
  }),
  rules: [
    ['삼', '값은', '3년 치로 더해 보기', '만드는 돈 + 매달 + 돌보는 사람'],
    ['우리', '만드는 건', '우리 무기만', '남들도 쓰는 건 사기'],
  ],
  turn: 'three',
  hard: 'hide',
  poster: (q) => q.make + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'hide', () => {
      layer(ctx, { alpha: arrive(t, 0.4) }, () =>
        card(ctx, { x: 120, y: 470, w: 500, h: 220 }, '사기', '매달 300만 원', { size: 70, tone: color.ink }),
      )
      layer(ctx, { alpha: arrive(t, 1.8) }, () =>
        card(ctx, { x: 680, y: 470, w: 500, h: 220 }, '만들기', '두 달이면 끝?', { size: 70 }),
      )
    })
    S('hide', 'three', () => {
      text(ctx, '만들기', 240, 250, { size: 56, weight: 800 })
      box(ctx, { x: 240, y: 300, w: 180, h: 200, r: 20 }, { fill: color.sky })
      text(ctx, '2달', 330, 415, { size: 52, weight: 800, align: 'center', fill: color.white })
      const p = on(q.care, 1.4)
      if (p > 0.05) {
        box(
          ctx,
          { x: 435, y: 300, w: 1230 * p, h: 200, r: 20 },
          { fill: color.warnSoft, stroke: color.warn, width: 6, dash: [18, 12] },
        )
        layer(ctx, { alpha: arrive(t, q.care + 0.8) }, () =>
          text(ctx, '고치고 · 올리고 · 지켜보기, 계속', 1050, 418, {
            size: 54,
            weight: 800,
            align: 'center',
            fill: color.warn,
          }),
        )
      }
      note(ctx, t, '새벽 3시에 부르는 것도 우리', q.night, q._three, { y: 640, fill: color.warn, size: 50 })
    })
    S('three', 'core', () => {
      // 1 억 = 560 px.
      const u = 560
      const parts = [
        ['사기', [[1, color.ink, '3년 요금', q.run, color.white]], '1억', q.buy],
        [
          '만들기',
          [
            [0.4, color.sky, '만들기', q.add, color.white],
            [0.3, color.skyMid, '매달', q.run, color.ink],
            [1.5, color.warn, '돌보는 사람', q.man, color.white],
          ],
          '2억 2천',
          q.make,
        ],
      ]
      parts.forEach(([s, ps, sum, at], i) => {
        const y = 250 + i * 270
        text(ctx, s, 200, y - 25, { size: 50, weight: 800 })
        let x = 200
        ps.forEach(([n, c, l, a, ink]) => {
          const p = arrive(t, a, 0.7)
          if (p > 0.02) box(ctx, { x, y, w: Math.max(4, n * u * p - 6), h: 140, r: 16 }, { fill: c })
          layer(ctx, { alpha: arrive(t, a + 0.4) }, () =>
            text(ctx, l, x + (n * u) / 2, y + 88, {
              size: n < 0.35 ? 42 : 46,
              weight: 800,
              align: 'center',
              fill: ink,
            }),
          )
          x += n * u
        })
        layer(ctx, { alpha: arrive(t, at) }, () =>
          text(ctx, sum, x + 30, y + 92, { size: 62, weight: 800, fill: i ? color.warn : color.ink }),
        )
      })
      layer(ctx, { alpha: arrive(t, q._three + 0.3) }, () =>
        chip(ctx, '3년 치로', 960, 130, { size: 50, fill: color.sky }),
      )
    })
    S('core', 'lock', () => {
      layer(ctx, { alpha: arrive(t, q.core) }, () => {
        card(ctx, { x: 240, y: 250, w: 660, h: 250 }, '우리만의 무기', '배차 순서 정하기', {
          size: 64,
          fill: color.skySoft,
        })
        chip(ctx, '만들어요', 570, 600, { size: 56, fill: color.sky })
      })
      layer(ctx, { alpha: arrive(t, q.same) }, () => {
        card(ctx, { x: 1020, y: 250, w: 660, h: 250 }, '남들도 똑같이', '문자 보내기 · 로그인', {
          size: 64,
          tone: color.ink,
        })
        chip(ctx, '사요', 1350, 600, { size: 56, fill: color.ink })
      })
    })
    S('lock', 'again', () => {
      const names = ['주문', '배송', '회원']
      const o = arrive(t, q.one, 0.7)
      const swap = t > q.fix
      names.forEach((n, i) => {
        const y = 200 + i * 200
        card(ctx, { x: 200, y, w: 330, h: 150 }, n, undefined, { size: 54, tone: color.ink })
        arrow(ctx, [540, y + 75], o > 0 ? [780, 475] : [1340, 475], o > 0 ? o : 1, {
          stroke: o > 0 ? color.sky : color.warn,
          width: 7,
        })
      })
      layer(ctx, { alpha: o }, () => {
        card(ctx, { x: 800, y: 370, w: 350, h: 210 }, '보내기', swap ? '여기만 고침' : '한 군데', {
          size: 56,
          fill: swap ? color.white : color.skySoft,
        })
        arrow(ctx, [1160, 475], [1350, 475], o, { width: 8 })
      })
      card(ctx, { x: 1370, y: 370, w: 350, h: 210 }, swap ? '업체 B' : '업체 A', swap ? '갈아탐' : '사서 쓰는 중', {
        size: 56,
        tone: color.ink,
      })
    })
    S('again', 'end', () => {
      layer(ctx, { alpha: arrive(t, q._again + 0.2) }, () =>
        card(ctx, { x: 460, y: 250, w: 1000, h: 280 }, '값이 30% 오르면', '3년 치를 다시 계산하기', { size: 84 }),
      )
      note(ctx, t, '300만 → 390만 원', q.num, q._end, { y: 660, fill: color.warn, size: 56 })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: q.care },
    { kind: 'tick', at: q.add },
    { kind: 'tick', at: q.run, up: 1 },
    { kind: 'thud', at: q.man },
    { kind: 'pop', at: q.buy },
    { kind: 'low', at: q.make },
    { kind: 'pop', at: q.core },
    { kind: 'pop', at: q.same, up: 1 },
    { kind: 'slide', at: q.one },
    { kind: 'chime', at: q.fix },
    { kind: 'pop', at: q.num },
  ],
})
