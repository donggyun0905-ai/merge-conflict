// 교육 영상 "레이크하우스" 의 그림: 반만 바뀐 폴더 → 목록 한 장 → 옆에 쓰고 목록만 바꾸기 → 어제 목록 → 한 파일만 새로.
import script from './lakehouse.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['볼 때마다', '숫자가 달라요'],
  cues: (w) => ({
    mid: w('half', '중간에'),
    paper: w('list', '목록을'),
    aside: w('swap', '옆에'),
    flip: w('swap', '목록만'),
    old: w('time', '어제 목록으로'),
    one: w('row', '그 사람이'),
    ok: w('small', '통째로'),
  }),
  rules: [
    ['파일은', '쓸 때는', '옆에 다 쓰고', '읽는 사람은 아직 옛것만 봐요'],
    ['목록은', '바꿀 때는', '목록을 한 번에', '전이나 후, 둘 중 하나만'],
  ],
  turn: 'list',
  hard: 'half',
  poster: (q) => q.flip + 1,
  body(ctx, t, q, { on, S }) {
    const file = (x, y, s, kind, alpha = 1, w = 230) =>
      layer(ctx, { alpha }, () => {
        box(
          ctx,
          { x, y, w, h: 130, r: 16 },
          {
            fill: kind === 2 ? color.warnSoft : kind === 1 ? color.sky : color.white,
            stroke: kind === 2 ? color.warn : kind === 1 ? color.sky : color.gray,
            width: 5,
          },
        )
        text(ctx, s, x + w / 2, y + 82, {
          size: 48,
          weight: 800,
          align: 'center',
          fill: kind === 1 ? color.white : color.ink,
        })
      })
    const list = (x, y, title, items, live, alpha = 1) =>
      layer(ctx, { alpha }, () => {
        box(
          ctx,
          { x, y, w: 420, h: 150 + items.length * 66, r: 20 },
          { fill: color.white, stroke: live ? color.sky : color.gray, width: live ? 9 : 5, shadow: true },
        )
        chip(ctx, title, x + 210, y + 58, { size: 40, fill: live ? color.sky : color.gray })
        items.forEach((s, i) => text(ctx, s, x + 210, y + 155 + i * 66, { size: 46, weight: 700, align: 'center' }))
      })
    S('ask', 'half', () =>
      ['1,240', '980', '1,510'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.6) }, () =>
          card(ctx, { x: 120 + i * 360, y: 480, w: 330, h: 210 }, s, `${i + 1}번째 조회`, {
            size: 72,
            tone: i ? color.warn : color.sky,
          }),
        ),
      ),
    )
    S('half', 'list', () => {
      const n = Math.min(3, Math.floor(6 * on(q._half + 0.4, 3)))
      Array.from({ length: 6 }, (_, i) =>
        file(230 + (i % 3) * 270, 260 + Math.floor(i / 3) * 190, i < n ? '새것' : '옛것', i < n ? 1 : 0),
      )
      layer(ctx, { alpha: arrive(t, q.mid) }, () => {
        arrow(ctx, [1330, 420], [1080, 420], 1, { width: 11, stroke: color.warn })
        card(ctx, { x: 1350, y: 310, w: 420, h: 220 }, '읽는 사람', '반은 새것, 반은 옛것', {
          size: 54,
          tone: color.warn,
          fill: color.warnSoft,
        })
      })
    })
    S('list', 'row', () => {
      const s = t > q._swap
      const back = t > q.old
      const flip = t > q.flip && !back
      const now = flip ? ['D', 'E', 'F'] : ['A', 'B', 'C']
      ;['A', 'B', 'C'].forEach((c, i) => file(130 + i * 250, 260, c, 0))
      if (s) ['D', 'E', 'F'].forEach((c, i) => file(130 + i * 250, 480, c, 1, arrive(t, q.aside + i * 0.35)))
      layer(ctx, { alpha: arrive(t, q.paper) }, () => {
        if (t > q._time) {
          list(960, 230, '어제 목록', ['A · B · C'], back)
          list(960, 520, '오늘 목록', ['D · E · F'], !back)
        } else list(960, 270, '지금 목록', now, true)
      })
      layer(ctx, { alpha: arrive(t, q.paper + 0.6) }, () => {
        const y = t > q._time ? (back ? 338 : 628) : 440
        arrow(ctx, [1500, y], [1400, y], 1, { width: 10 })
        card(
          ctx,
          { x: 1515, y: y - 90, w: 310, h: 180 },
          '읽는 사람',
          back ? '어제 표' : flip || t > q._time ? '새것만' : '옛것만',
          { size: 46 },
        )
      })
    })
    S('row', 'small', () => {
      ;['D', 'E', 'F'].forEach((c, i) =>
        file(200 + i * 300, 260, c, i === 1 ? 2 : 1, i === 1 && t > q.one + 1 ? 0.3 : 1, 260),
      )
      text(ctx, '지울 사람은 E 에', 630, 210, { size: 42, weight: 700, align: 'center', fill: color.warn })
      layer(ctx, { alpha: arrive(t, q.one) }, () => {
        arrow(ctx, [630, 410], [630, 500], 1, { width: 10 })
        file(500, 520, "E'", 1, 1, 260)
      })
      layer(ctx, { alpha: arrive(t, q.one + 1) }, () => list(1260, 290, '새 목록', ['D', "E'", 'F'], true))
    })
    S('small', 'end', () => {
      ;['dt=03-04', 'dt=03-05', 'dt=03-06'].forEach((s, i) =>
        card(ctx, { x: 180 + i * 540, y: 310, w: 480, h: 220 }, s, i === 2 && t > q.ok ? '통째로 바꿈' : '날짜 폴더', {
          size: 60,
          fill: i === 2 && t > q.ok ? color.skySoft : color.white,
        }),
      )
    })
    note(ctx, t, '혼자 쓰면 이걸로 충분해요', q.ok + 0.5, q._end, { y: 680, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.5 },
    { kind: 'low', at: 1.1 },
    { kind: 'low', at: 1.7 },
    { kind: 'thud', at: q.mid },
    { kind: 'pop', at: q.paper },
    { kind: 'tick', at: q.aside },
    { kind: 'chime', at: q.flip },
    { kind: 'slide', at: q.old },
    { kind: 'pop', at: q.one },
    { kind: 'chime', at: q.ok, soft: true },
  ],
})
