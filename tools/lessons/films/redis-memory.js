// 교육 영상 "Redis 메모리" 의 그림: 가득 찬 통 → 쓰기 거절 → allkeys-lru → volatile-lru → 수명 없는 큰 키.
import script from './redis-memory.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, terminal, text } from '../draw.js'
import { code } from '../interview.js'
import { lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '문재현 · 캐시 담당',
  title: ['로그인이 안 돼요.', '서버는 멀쩡한데요'],
  cues: (w) => ({
    lim: w('full', '한도에'),
    keep: w('no', '아무것도'),
    deny: w('no', '막아요'),
    old: w('lru', '오래'),
    cache: w('lru', '다시'),
    safe: w('vol', '버리면'),
    pick: w('vol', '수명이'),
    big: w('who', '한 번'),
    none: w('who', '수명도'),
    tag: w('ttl', '수명을'),
  }),
  rules: [
    ['캐시면', '가득 찼을 때', '캐시는 allkeys, 섞였으면 volatile', 'CONFIG SET maxmemory-policy …'],
    ['그리고', '그보다 먼저', '키에 수명 붙이기', 'SET tmp:export … EX 3600'],
  ],
  turn: 'full',
  hard: 'no',
  poster: (q) => q.deny + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'full', () =>
      terminal(ctx, t, {
        x: 110,
        y: 440,
        w: 1090,
        size: 42,
        rows: [
          { cmd: 'SET session:81 …', at: 1.5 },
          { out: 'OOM command not allowed when', at: 3, warn: true },
          { out: "used memory > 'maxmemory'", at: 3.1, warn: true },
        ],
      }),
    )
    S('full', 'ttl', () => {
      const lru = t > q._lru
      const vol = t > q._vol
      const who = t > q._who
      const name = who ? '' : vol ? 'volatile-lru' : lru ? 'allkeys-lru' : t > q._no ? 'noeviction' : 'maxmemory'
      if (name)
        chip(ctx, name, 960, 165, { size: 52, font: MONO, fill: name === 'noeviction' ? color.warn : color.ink })
      box(
        ctx,
        { x: 300, y: 240, w: 1320, h: 480, r: 30 },
        { fill: color.white, stroke: !lru && t > q.lim ? color.warn : color.ink, width: 8 },
      )
      const fillN = Math.floor(18 * on(q._full + 0.3, q.lim - q._full))
      Array.from({ length: 18 }, (_, i) => {
        const [x, y] = [330 + (i % 6) * 212, 270 + Math.floor(i / 6) * 146]
        const ttl = i % 3 !== 1
        const oldie = [2, 6, 9].includes(i)
        const drop = vol ? (oldie ? on(q.pick + 0.6) : 0) : lru ? ([1, 6, 10].includes(i) ? on(q.old + 0.3) : 0) : 0
        if (who) return
        layer(ctx, { alpha: (i < fillN || lru ? 1 : 0) * (1 - drop * 0.88) }, () => {
          const lock = vol && !ttl && t > q.safe
          box(
            ctx,
            { x, y, w: 190, h: 126, r: 16 },
            {
              fill: lock ? color.ink : drop ? color.faint : color.skySoft,
              stroke: lock ? color.ink : color.sky,
              width: 4,
            },
          )
          text(ctx, vol ? (ttl ? '수명 있음' : '꼭 필요') : lru ? (drop ? '오래됨' : '캐시') : '키', x + 95, y + 78, {
            size: 34,
            weight: 700,
            align: 'center',
            fill: lock ? color.white : color.ink,
          })
        })
      })
      if (who) {
        ;[0, 1, 2, 3, 4].forEach((i) =>
          box(
            ctx,
            { x: 1420 + (i % 2) * 90, y: 280 + Math.floor(i / 2) * 90, w: 76, h: 76, r: 12 },
            { fill: color.skySoft, stroke: color.sky, width: 4 },
          ),
        )
        layer(ctx, { alpha: arrive(t, q.big) }, () => {
          box(ctx, { x: 340, y: 280, w: 1030, h: 400, r: 24 }, { fill: color.warnSoft, stroke: color.warn, width: 8 })
          text(ctx, 'tmp:export:2026-02', 855, 450, { size: 68, font: MONO, weight: 800, align: 'center' })
          text(ctx, '6.1GB', 855, 560, { size: 84, weight: 800, align: 'center', fill: color.warn })
        })
        layer(ctx, { alpha: arrive(t, q.none) }, () =>
          chip(ctx, '수명: 없음', 960, 800, { size: 52, fill: color.warn }),
        )
      }
      if (t > q._no && !lru)
        layer(ctx, { alpha: arrive(t, q.deny - 0.3) }, () =>
          chip(ctx, '로그인 쓰기: 거절', 960, 800, { size: 52, fill: color.warn }),
        )
    })
    note(ctx, t, '버려도 다시 만들면 돼요', q.cache, q._vol, { y: 800, fill: color.sky, size: 48 })
    S('ttl', 'end', () => {
      code(ctx, ['SET tmp:export:2026-02 …'], 310, 260, 1300, { size: 52 })
      layer(ctx, { alpha: arrive(t, q.tag) }, () => {
        arrow(ctx, [960, 400], [960, 480], 1, { width: 11 })
        code(ctx, ['SET tmp:export:2026-02 … EX 3600'], 310, 510, 1300, { size: 52, hot: [0] })
        chip(ctx, '한 시간 뒤 저절로 사라져요', 960, 720, { size: 50, fill: color.sky })
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 3 },
    { kind: 'low', at: q.lim },
    { kind: 'thud', at: q.deny },
    { kind: 'slide', at: q.old + 0.3 },
    { kind: 'chime', at: q.cache, soft: true },
    { kind: 'tick', at: q.safe },
    { kind: 'slide', at: q.pick + 0.6 },
    { kind: 'thud', at: q.big },
    { kind: 'chime', at: q.tag },
  ],
})
