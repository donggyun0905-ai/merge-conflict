// 교육 영상 "커밋 하나만 옮겨 오기" 의 그림. 위는 릴리스 브랜치, 아래는 날씨 기능 브랜치 (수정 하나가 섞임):
// merge 면 통째로 → cherry-pick 이면 하나만 → 내용은 같고 해시는 다름 → 섞인 커밋은 못 고름.
import script from './collab-cherry-pick.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  curve,
  dot,
  hexMix,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  terminal,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  yuna: 'src/assets/sprites/yuna-neutral.webp',
  yunaSmile: 'src/assets/sprites/yuna-smile.webp',
}

const RELEASE = 'release/2.1'
const WEATHER = 'feat/weather-retry'
/** The weather branch: [message, hash, is it the fix]. */
const COMMITS = [
  ['feat: 날씨 재시도', 'c41e0aa', false],
  ['fix: 화면 멈춤 수정', '1a2b3c4', true],
  ['feat: 백오프 실험', '9d07f52', false],
]

export function cues(c) {
  const w = c.word
  return {
    stuck: w('today', '화면이'),
    mixed: c.from('mixed') - 0.3,
    half: w('mixed', '아직'),
    merge: c.from('merge'),
    whole: w('merge', '통째로'),
    tag: w('merge', '덜 된'),
    pick: c.from('pick') - 0.2,
    one: w('pick', '하나예요'),
    find: c.from('find'),
    hash: w('find', '해시를'),
    copy: c.from('copy'),
    go: w('copy', '해시를'),
    only: w('copy', '그 커밋이'),
    differ: w('hash', '새로'),
    differ2: w('hash', '해시는'),
    single: c.from('one') - 0.3,
    mess: w('one', '섞여'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '하나만'),
    total: c.total,
  }
}

const X = (i) => 560 + i * 440
const TOP = 290
const LOW = 640
const CARD = { w: 390, h: 132 }

function commit(ctx, x, y, [msg, hash, fix], o = {}) {
  box(
    ctx,
    { x: x - CARD.w / 2, y, ...CARD, r: 18 },
    {
      fill: fix ? color.skySoft : color.white,
      stroke: o.stroke ?? (fix ? color.sky : color.faint),
      width: 5,
      shadow: true,
    },
  )
  text(ctx, msg, x, y + 56, { size: 34, weight: 700, align: 'center', fill: fix ? color.ink : color.gray })
  text(ctx, hash, x, y + 104, {
    size: 30,
    font: MONO,
    weight: 700,
    align: 'center',
    fill: o.hot ? color.sky : color.gray,
  })
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── The job ──
  const intro = 1 - on(q.mixed, 0.5)
  layer(ctx, { alpha: intro }, () => {
    text(ctx, '오늘 나가는 버전', 150, 330, { size: 46, weight: 700, fill: color.gray })
    text(ctx, '2.1', 150, 510, { size: 170, weight: 800 })
    layer(ctx, { alpha: on(q.stuck), scale: pop(t, q.stuck), x: 420, y: 650 }, () =>
      chip(ctx, '버스 화면이 가끔 멈춤', 150, 650, { align: 'left', size: 46, fill: color.warn }),
    )
  })

  const map = on(q.mixed + 0.1, 0.6) * (1 - on(q.single, 0.5))
  if (map > 0)
    layer(ctx, { alpha: map }, () => {
      // The two branches.
      chip(ctx, RELEASE, 90, TOP - 40, { align: 'left', size: 32, font: MONO })
      chip(ctx, WEATHER, 90, LOW - 40, { align: 'left', size: 32, font: MONO, fill: color.sky })
      const line = (y, tone, to, p) => {
        curve(ctx, [130, y], [to, y], p, { stroke: tone, width: 9 })
        dot(ctx, 130, y, 18, tone)
      }
      line(
        TOP + 66,
        color.ink,
        mix(240, during(q.whole, q.pick) > 0 ? X(2) : X(0), Math.max(during(q.whole, q.pick), on(q.go))),
        1,
      )
      line(LOW + 66, color.sky, X(2), on(q.mixed + 0.3, 0.9))
      const focus = on(q.one)
      COMMITS.forEach((c, i) => {
        layer(ctx, { alpha: arrive(t, q.mixed + 0.5 + i * 0.25) }, () => {
          commit(ctx, X(i), LOW, c, { hot: c[2] && on(q.hash) > 0.5 })
          if (!c[2])
            box(
              ctx,
              { x: X(i) - CARD.w / 2 - 6, y: LOW - 6, w: CARD.w + 12, h: CARD.h + 12, r: 22 },
              { fill: `rgba(244, 249, 253, ${focus * 0.6})` },
            )
          layer(ctx, { alpha: c[2] ? 0 : on(q.half) * (1 - focus * 0.5) }, () =>
            chip(ctx, '덜 됨', X(i), LOW + 166, { size: 30, fill: color.warnSoft, ink: color.warn }),
          )
        })
      })

      // merge: all three come up.
      const all = during(q.whole, q.pick, 0.6)
      COMMITS.forEach((c, i) =>
        layer(ctx, { alpha: all }, () => {
          const p = on(q.whole + i * 0.12, 0.8)
          commit(ctx, X(i), mix(LOW, TOP, p), c, { stroke: !c[2] && on(q.tag) > 0.5 ? color.warn : undefined })
        }),
      )
      // cherry-pick: a copy of one.
      const p = on(q.go, 0.9)
      if (p > 0) {
        const fresh = on(q.differ)
        const x = mix(X(1), X(0), p)
        const y = mix(LOW, TOP, p)
        commit(ctx, x, y, ['fix: 화면 멈춤 수정', fresh > 0.5 ? '7be90d1' : '1a2b3c4', true], { hot: fresh > 0.5 })
        layer(ctx, { alpha: on(q.differ2) }, () => {
          arrow(ctx, [X(1) - 60, LOW - 14], [X(0) + 60, TOP + CARD.h + 14], 1, { stroke: color.skyMid, width: 6 })
          chip(ctx, '내용은 같고, 해시는 다름', X(1) + 130, (TOP + LOW + CARD.h) / 2, { size: 38, fill: color.sky })
        })
      }
    })
  note(ctx, t, '덜 된 기능까지 같이 들어와요', q.tag, q.pick, { fill: color.warn, y: 890 })
  note(ctx, t, '필요한 건 이것 하나', q.one, q.find, { fill: color.sky, x: X(1), y: 850 })
  note(ctx, t, '그 커밋의 변경만', q.only, q.differ, { fill: color.sky, x: X(0) + 480, y: TOP + 66 })

  // ── The commands ──
  const strip = (from, to, rows) => {
    const a = arrive(t, from, 0.45) * (1 - on(to))
    if (a > 0) layer(ctx, { alpha: a }, () => terminal(ctx, t, { x: 210, y: mix(0, 40, a), w: 1500, rows, size: 36 }))
  }
  strip(q.merge, q.pick - 0.1, [{ cmd: `git merge ${WEATHER}`, at: q.merge + 0.1 }])
  strip(q.find, q.copy - 0.1, [
    { cmd: `git log --oneline ${WEATHER}`, at: q.find + 0.1 },
    { out: '1a2b3c4 fix: 버스 API 응답 없을 때 화면 멈춤 수정', at: q.hash - 0.1 },
  ])
  strip(q.copy, q.single - 0.1, [
    { cmd: `git switch ${RELEASE}`, at: q.copy + 0.1 },
    { cmd: 'git cherry-pick 1a2b3c4', at: q.go - 0.5 },
  ])

  // ── One commit, one job ──
  const single = during(q.single + 0.2, q.bye, 0.5)
  layer(ctx, { alpha: single }, () => {
    const pack = (x, parts, good, from) =>
      layer(ctx, { alpha: on(from) }, () => {
        text(ctx, good ? '한 커밋에 한 가지' : '한 커밋에 두 가지', x + 370, 240, {
          size: 46,
          weight: 800,
          align: 'center',
        })
        if (!good)
          box(
            ctx,
            { x, y: 300, w: 740, h: 320, r: 28 },
            { fill: color.white, stroke: color.warn, width: 6, shadow: true },
          )
        parts.forEach((s, i) => {
          const y = 330 + i * (good ? 160 : 140)
          box(
            ctx,
            { x: x + 40, y, w: 660, h: 116, r: 18 },
            {
              fill: i ? '#eef2f5' : color.skySoft,
              stroke: good ? hexMix(color.sky, color.gray, i) : undefined,
              width: 5,
            },
          )
          text(ctx, s, x + 370, y + 72, { size: 38, weight: 700, align: 'center' })
        })
        layer(ctx, { alpha: on(from + 0.5) }, () =>
          chip(ctx, good ? '하나만 골라 올 수 있음' : '하나만 못 가져옴', x + 370, 720, {
            size: 42,
            fill: good ? color.sky : color.warn,
          }),
        )
      })
    pack(150, ['버그 수정', '날씨 재시도'], true, q.single + 0.3)
    pack(1030, ['버그 수정', '날씨 재시도'], false, q.mess)
  })

  rules(ctx, t, [
    { at: q.r1, head: '브랜치를 통째로', word: 'git merge', mono: true, code: `git merge ${WEATHER}` },
    { at: q.r2, head: '커밋 하나만', word: 'git cherry-pick', mono: true, code: 'git cherry-pick 1a2b3c4' },
  ])
  teacher(ctx, t, bye > 0 ? img.yunaSmile : img.yuna, '최유나 · Git 담당', bye > 0 ? bye : 1 - on(q.mixed, 0.7))
}
export const poster = (q) => q.differ2 + 0.8

export function sounds(q) {
  return [
    { kind: 'low', at: q.stuck },
    { kind: 'slide', at: q.mixed },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.mixed + 0.55 + i * 0.25, up: i })),
    { kind: 'type', at: q.merge + 0.1, letters: 28 },
    { kind: 'slide', at: q.whole },
    { kind: 'thud', at: q.tag },
    { kind: 'pop', at: q.one },
    { kind: 'type', at: q.find + 0.1, letters: 36 },
    { kind: 'tick', at: q.hash },
    { kind: 'type', at: q.copy + 0.1, letters: 22 },
    { kind: 'slide', at: q.go },
    { kind: 'chime', at: q.go + 0.8, soft: true },
    { kind: 'tick', at: q.differ },
    { kind: 'slide', at: q.single },
    { kind: 'low', at: q.mess },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.merge, mood: 'held' },
  { from: q.go, mood: 'open' },
]
