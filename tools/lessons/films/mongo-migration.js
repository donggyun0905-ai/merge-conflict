// 교육 영상 "문서 스키마 이관" 의 그림: 세 가지 모양 → 세기 → 오타 → 백업 → 새 모양과 버전 도장 → 다시 돌려도 안전.
import script from './mongo-migration.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const SHAPES = [
  [['name: "김민지"', 'phone: "010-…"'], '옛 모양', '8,120'],
  [['name: "이도윤"', 'tel: "010-…"'], '옛 모양 (오타)', '214'],
  [['profile: { … }', 'contact: { … }'], '새 모양', '3,066'],
]
/** One document: braces and its fields. */
const doc = (ctx, x, y, w, lines, size, tone) => {
  const lh = size * 1.75
  box(
    ctx,
    { x, y, w, h: lh * (lines.length + 2) + 20, r: 22 },
    { fill: color.white, stroke: tone, width: 6, shadow: true },
  )
  ;['{', ...lines, '}'].forEach((s, i) =>
    text(ctx, s, x + 28 + (i && i <= lines.length ? size * 0.9 : 0), y + lh * (i + 0.8), {
      size,
      font: MONO,
      weight: 700,
    }),
  )
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '문재현 · 캐시 담당',
  title: ['같은 회원인데', '모양이 세 가지'],
  cues: (w) => ({
    mix: w('why', '몇 년이'),
    n: w('count', '옛 모양이'),
    kinds: w('count', '모양이 몇'),
    tel: w('typo', '텔로'),
    miss: w('typo', '빠졌을'),
    date: w('back', '날짜를'),
    prof: w('move', '이름은'),
    cont: w('move', '번호는'),
    v: w('move', '버전'),
    only: w('again', '버전 없는'),
  }),
  rules: [
    ['세고', '옮기기 전에', '세고, 백업하기', "$out: 'members_backup_0306'"],
    ['마지막에', '옮긴 뒤에', '남은 게 0 인지', '{ schemaVersion: { $exists: false } }'],
  ],
  turn: 'count',
  poster: (q) => q.v + 0.9,
  body(ctx, t, q, { on, S }) {
    S('ask', 'count', () => {
      const y = t > q._why
      SHAPES.forEach(([lines], i) =>
        layer(ctx, { alpha: arrive(t, (y ? -9 : 0.8) + i * 0.4) }, () =>
          doc(
            ctx,
            y ? 130 + i * 580 : 110 + i * 370,
            y ? 330 : 470,
            y ? 500 : 345,
            lines,
            y ? 38 : 27,
            y && t > q.mix && i ? color.warn : color.faint,
          ),
        ),
      )
      if (y)
        ['2023년', '2024년', '2026년'].forEach((s, i) =>
          layer(ctx, { alpha: arrive(t, q.mix + i * 0.2) }, () => chip(ctx, s, 380 + i * 580, 260, { size: 44 })),
        )
    })
    S('count', 'back', () => {
      const ty = t > q._typo
      SHAPES.forEach(([lines, name, n], i) => {
        layer(ctx, { alpha: ty && i !== 1 ? 0.35 : 1 }, () => {
          doc(ctx, 130 + i * 580, 210, 500, lines, 38, ty && i === 1 ? color.warn : color.faint)
          layer(ctx, { alpha: arrive(t, i ? q.kinds + i * 0.2 : q.n) }, () => {
            text(ctx, n, 380 + i * 580, 640, {
              size: 96,
              weight: 800,
              align: 'center',
              fill: i === 1 ? color.warn : color.sky,
            })
            text(ctx, name, 380 + i * 580, 710, { size: 42, align: 'center', weight: 700, fill: color.gray })
          })
        })
      })
      if (t > q.tel) box(ctx, { x: 740, y: 350, w: 440, h: 66, r: 12 }, { stroke: color.warn, width: 7 })
    })
    note(ctx, t, '안 세었으면 214명이 빠질 뻔', q.miss - 0.3, q._back, { y: 830, fill: color.warn, size: 48 })
    S('back', 'move', () => {
      card(ctx, { x: 180, y: 350, w: 640, h: 230 }, 'members', '원본', { size: 64 })
      arrow(ctx, [840, 465], [1060, 465], on(q._back + 0.5), { width: 12 })
      layer(ctx, { alpha: arrive(t, q._back + 0.9) }, () =>
        card(ctx, { x: 1080, y: 350, w: 680, h: 230 }, t > q.date ? 'backup_0306' : 'backup', '통째로 떠 둔 것', {
          size: 64,
          tone: color.ink,
        }),
      )
    })
    S('move', 'end', () => {
      const a = t > q._again
      if (!a) {
        doc(ctx, 140, 290, 620, ['name: "김민지"', 'phone: "010-…"'], 46, color.faint)
        arrow(ctx, [790, 420], [960, 420], on(q._move + 0.3), { width: 12 })
        const L = ['profile: { name: "김민지" }', 'contact: { phone: "010-…" }', 'schemaVersion: 2']
        const n = t > q.v ? 3 : t > q.cont ? 2 : t > q.prof ? 1 : 0
        if (n) doc(ctx, 970, 250, 860, L.slice(0, n), 46, color.sky)
        layer(ctx, { alpha: arrive(t, q.v + 0.1) }, () => chip(ctx, 'v2', 1760, 690, { size: 60, fill: color.sky }))
      } else
        [1, 1, 0, 1, 0, 1].forEach((v, i) => {
          const hot = !v && t > q.only
          const now = hot && t > q.only + 1.2
          layer(ctx, { alpha: v && t > q.only ? 0.35 : 1 }, () =>
            card(
              ctx,
              { x: 200 + (i % 3) * 520, y: 230 + Math.floor(i / 3) * 270, w: 470, h: 220 },
              `회원 ${i + 1}`,
              v || now ? 'v2' : '버전 없음',
              { size: 58, tone: hot ? (now ? color.sky : color.warn) : v ? color.sky : color.gray },
            ),
          )
        })
    })
    note(ctx, t, '버전 없는 문서만 골라서', q.only, q._end, { y: 820, fill: color.ink, size: 46 })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.8 },
    { kind: 'pop', at: 1.2, up: 1 },
    { kind: 'pop', at: 1.6, up: 2 },
    { kind: 'tick', at: q.n },
    { kind: 'tick', at: q.kinds, up: 1 },
    { kind: 'thud', at: q.tel },
    { kind: 'slide', at: q._back + 0.5 },
    { kind: 'slide', at: q.prof },
    { kind: 'slide', at: q.cont },
    { kind: 'chime', at: q.v },
    { kind: 'pop', at: q.only },
  ],
})
