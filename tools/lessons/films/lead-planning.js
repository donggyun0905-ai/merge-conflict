// 교육 영상 "용량으로 계획하기" 의 그림: 40칸 상자 → 우선순위대로 담기 → 넘치는 8칸 → 고르기 → 다음에서 당겨 쓰기.
import script from './lead-planning.script.js'
import { arrive, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['"하나만 더', '넣어 주세요"'],
  cues: (w) => ({
    forty: w('cap', '사십'),
    p0: w('fill', '꼭'),
    p1: w('fill', '그다음'),
    p2: w('fill', '남으면'),
    over: w('new', '넘쳐요'),
    out: w('new', '무엇을'),
    push: w('say', '검색'),
    which: w('say', '어느'),
    big: w('night', '키울'),
    owe: w('night', '다음 두 주에서'),
  }),
  rules: [
    ['상자', '계획은', '용량 안에 담기', '꼭 → 하고 싶은 → 여유 있으면'],
    ['넣을', '하나 더 넣을 땐', '뺄 것을 같이 말하기', '"어느 쪽을 고를까요?"'],
  ],
  turn: 'cap',
  hard: 'new',
  poster: (q) => q.which + 0.8,
  body(ctx, t, q, { on, S }) {
    // Forty cells of work: 1200 px wide, 30 px a cell.
    const items = [
      ['결제 오류', 12, q.p0, color.ink],
      ['정산 자동화', 10, q.p0 + 0.3, color.ink],
      ['알림 설정', 8, q.p1, color.sky],
      ['검색 개선', 8, q.p1 + 0.3, color.sky],
      ['문구', 2, q.p2, color.skyMid],
    ]
    const bar = (y, n, x0, s, tone, dash) => {
      box(
        ctx,
        { x: x0 + 3, y, w: n * 38 - 6, h: 190, r: 14 },
        { fill: dash ? color.warnSoft : tone, stroke: dash ? color.warn : tone, width: 5 },
      )
      text(ctx, s, x0 + (n * 38) / 2, y + 112, {
        size: n < 5 ? 30 : 42,
        weight: 800,
        align: 'center',
        fill: tone === color.skyMid || dash ? color.ink : color.white,
      })
    }
    S('ask', 'cap', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 1040, h: 230 }, '할인 쿠폰, 이번에 꼭!', '기획팀 요청 · 8칸', {
          size: 66,
          tone: color.warn,
        }),
      )
    })
    S('cap', 'night', () => {
      const y = 330
      const nw = t > q._new
      const say = t > q.push
      box(
        ctx,
        { x: 190, y: y - 18, w: 40 * 38 + 20, h: 226, r: 26 },
        { fill: color.white, stroke: color.ink, width: 8 },
      )
      layer(ctx, { alpha: arrive(t, q.forty) }, () => text(ctx, '두 주 = 40칸', 200, 270, { size: 50, weight: 800 }))
      let x = 200
      items.forEach(([s, n, at, c]) => {
        const out = say && s === '검색 개선'
        layer(ctx, { alpha: arrive(t, at) }, () => {
          if (out) {
            const p = on(q.push, 0.8)
            bar(y + p * 290, n, x + p * 100, s, c)
          } else bar(y, n, x, s, c)
        })
        x += n * 38
      })
      if (nw) {
        const p = say ? on(q.push + 0.5, 0.8) : 0
        const x0 = 1416 + (200 + 30 * 38 - 1416) * p
        layer(ctx, { alpha: arrive(t, q._new + 0.2) }, () => bar(y + 240 * (1 - p), 8, x0, '쿠폰', color.warn, true))
      }
    })
    note(ctx, t, '넘쳐요: 뺄 것을 골라야 해요', q.over, q._say, { y: 720, fill: color.warn, size: 50 })
    S('say', 'night', () =>
      layer(ctx, { alpha: arrive(t, q.which) }, () =>
        chip(ctx, '쿠폰  /  검색 개선: 어느 쪽?', 700, 850, { size: 50, fill: color.sky }),
      ),
    )
    S('night', 'end', () => {
      const p = on(q.big, 0.8)
      ;[
        ['이번 두 주', 40 + 8 * p, color.sky],
        ['다음 두 주', 40 - 8 * on(q.owe, 0.8), color.ink],
      ].forEach(([s, n, c], i) => {
        const y = 270 + i * 250
        text(ctx, s, 180, y + 80, { size: 52, weight: 800 })
        box(ctx, { x: 500, y, w: 40 * 28, h: 130, r: 18 }, { fill: color.white, stroke: color.gray, width: 5 })
        box(ctx, { x: 500, y, w: n * 28, h: 130, r: 18 }, { fill: i === 0 && p > 0.1 ? color.warn : c })
        text(ctx, `${Math.round(n)}칸`, 530, y + 84, { size: 54, weight: 800, fill: color.white })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.5 },
    { kind: 'pop', at: q.forty },
    { kind: 'tick', at: q.p0 },
    { kind: 'tick', at: q.p1, up: 1 },
    { kind: 'tick', at: q.p2, up: 2 },
    { kind: 'thud', at: q.over },
    { kind: 'slide', at: q.push },
    { kind: 'chime', at: q.which },
    { kind: 'low', at: q.owe },
  ],
})
