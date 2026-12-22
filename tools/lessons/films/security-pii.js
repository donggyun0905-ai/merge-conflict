// 교육 영상 "마스킹 뷰" 의 그림: 흘러 다니는 엑셀 → 필요한 열만 → 뷰라는 창문 → 가린 이메일 → 원본은 거절.
import script from './security-pii.script.js'
import { arrive, arrow, box, chip, color, curve, layer, MONO, note, text } from '../draw.js'
import { card, lecture, table } from '../lecture.js'

export { script }

const ROWS = [
  ['김민지', 'mj@shop.kr', '010-0000-1', 'vip', '3월'],
  ['이도윤', 'dy@mail.com', '010-0000-2', 'basic', '5월'],
  ['박서준', 'sj@mail.com', '010-0000-3', 'gold', '9월'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '강보라 · 보안 담당',
  title: ['회원 표를', '통째로 줄까요?'],
  cues: (w) => ({
    mail: w('leak', '메일로'),
    msg: w('leak', '메신저로'),
    lost: w('leak', '다시'),
    grade: w('need', '등급'),
    no: w('need', '이름과'),
    win: w('view', '창문이에요'),
    hide: w('mask', '앞부분을'),
    dom: w('mask', '도메인만'),
    chg: w('live', '원본이'),
    same: w('live', '같이'),
    ok: w('grant', '권한은'),
    deny: w('grant', '거절돼요'),
  }),
  rules: [
    ['필요한', '달라고 하면', '필요한 만큼만', '이름 · 전화번호는 빼고, 이메일은 가리기'],
    ['그게', '줄 때는', '뷰에만 권한', 'GRANT SELECT ON 뷰 TO 분석팀'],
  ],
  turn: 'view',
  hard: 'leak',
  poster: (q) => q.dom + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'leak', () =>
      table(ctx, t, {
        x: 110,
        y: 450,
        cols: [190, 400, 260, 180],
        head: ['이름', '이메일', '전화', '등급'],
        rows: ROWS.map((r) => [r[0], r[1], r[2], r[3]]),
        at: 0.5,
        size: 36,
        rh: 84,
      }),
    )
    S('leak', 'need', () => {
      card(ctx, { x: 130, y: 380, w: 460, h: 200 }, 'members.xlsx', '4만 8천 명', { size: 52, tone: color.warn })
      ;[
        ['메일', q.mail],
        ['메신저', q.msg],
        ['누군가의 노트북', q.msg + 0.6],
        ['회사 밖', q.lost],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const [x, y] = [760 + (i % 2) * 560, 240 + Math.floor(i / 2) * 310]
          if (i < 2) curve(ctx, [600, 480], [x - 15, y + 95], i ? 0 : 1, { stroke: color.warn, width: 8 })
          if (i % 2) arrow(ctx, [x - 95, y + 95], [x - 15, y + 95], 1, { stroke: color.warn, width: 8 })
          if (i === 2) curve(ctx, [600, 480], [x - 15, y + 95], 1, { stroke: color.warn, width: 8 })
          card(ctx, { x, y, w: 460, h: 190 }, s, '', {
            size: 50,
            tone: color.warn,
            fill: i === 3 ? color.warnSoft : color.white,
          })
        }),
      )
    })
    S('need', 'end', () => {
      const v = t > q._view
      const X = v ? 60 : 330
      const names = ['이름', '이메일', '전화', '등급', '가입']
      const W = [170, 330, 230, 150, 170]
      const k = v ? 0.78 : 1.2
      const drawT = (x, y, cols, rows, scale, state) => {
        let cx = x
        cols.forEach((c) => {
          const w = W[c] * scale
          const st = state(c)
          layer(ctx, { alpha: st < 0 ? 0.22 : 1 }, () => {
            box(ctx, { x: cx, y, w: w - 8, h: 76, r: 12 }, { fill: st > 0 ? color.sky : color.ink })
            text(ctx, names[c], cx + 16, y + 52, { size: 36 * Math.min(scale, 1.1), weight: 700, fill: color.white })
            rows.forEach((r, i) => {
              box(
                ctx,
                { x: cx, y: y + 86 + i * 86, w: w - 8, h: 76, r: 12 },
                { fill: color.white, stroke: color.faint, width: 3 },
              )
              text(ctx, r[c], cx + 16, y + 136 + i * 86, { size: 33 * Math.min(scale, 1.15), weight: 700 })
            })
          })
          cx += w
        })
      }
      const changed = ROWS.map((r, i) => (i === 1 && t > q.chg ? [r[0], r[1], r[2], 'vip', r[4]] : r))
      const need = (c) => (c > 2 ? (t > q.grade ? 1 : 0) : t > q.no && c !== 1 ? -1 : 0)
      if (v) text(ctx, '원본', X + 10, 250, { size: 44, weight: 800, fill: color.gray })
      drawT(X, 290, [0, 1, 2, 3, 4], changed, k, v ? () => 0 : need)
      if (v) {
        layer(ctx, { alpha: arrive(t, q._view + 0.3) }, () => {
          text(ctx, '뷰  members_for_analytics', 1070, 250, { size: 42, weight: 800, fill: color.sky })
          box(ctx, { x: 1040, y: 270, w: 800, h: 380, r: 26 }, { stroke: color.sky, width: 10 })
          const seen = changed.map((r) => [r[0], t > q.hide ? `***@${r[1].split('@')[1]}` : r[1], r[2], r[3], r[4]])
          drawT(1075, 290, [1, 3, 4], seen, 1.12, () => 1)
        })
        arrow(ctx, [890, 460], [1025, 460], on(q.win), { width: 10 })
        if (t > q._grant) {
          layer(ctx, { alpha: arrive(t, q.ok) }, () =>
            chip(ctx, '분석팀: 볼 수 있어요', 1440, 750, { size: 46, fill: color.sky }),
          )
          layer(ctx, { alpha: arrive(t, q.deny) }, () =>
            chip(ctx, 'permission denied', 470, 750, { size: 46, font: MONO, fill: color.warn }),
          )
        }
      }
    })
    note(ctx, t, '복사가 아니라 창문', q.win + 0.2, q._mask, { y: 770, fill: color.ink, size: 48 })
    note(ctx, t, '원본 → 뷰, 바로 따라 바뀌어요', q.same, q._grant, { y: 770, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.mail },
    { kind: 'slide', at: q.msg },
    { kind: 'thud', at: q.lost },
    { kind: 'pop', at: q.grade },
    { kind: 'low', at: q.no },
    { kind: 'chime', at: q.win, soft: true },
    { kind: 'slide', at: q.hide },
    { kind: 'pop', at: q.same },
    { kind: 'chime', at: q.ok },
    { kind: 'thud', at: q.deny },
  ],
})
