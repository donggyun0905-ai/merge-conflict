// 교육 영상 "CI: push 하면 테스트가 저절로" 의 그림. 왼쪽은 내 컴퓨터, 가운데는 저장소, 오른쪽은 러너:
// push 하면 러너가 코드를 받아 차례로 검사 → 실패하면 멈춤 → 로그 → 빠진 파일 → 다시 push 해서 통과.
import script from './collab-ci.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  layer,
  note,
  place,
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
  park: 'src/assets/sprites/park-neutral.webp',
  parkSmile: 'src/assets/sprites/park-smile.webp',
}

const STEPS = [
  ['코드 받기', 'git clone'],
  ['형식 검사', 'npm run lint'],
  ['테스트', 'npm test'],
  ['빌드', 'npm run build'],
]
const FAILED = 2

export function cues(c) {
  const w = c.word
  return {
    ok: w('mypc', '되는데'),
    no: w('mypc', '안 된다'),
    ci: c.from('ci') - 0.2,
    push: w('ci', '푸시할'),
    other: w('ci', '깨끗한'),
    runner: c.from('runner'),
    clone: w('runner', '코드를'),
    lint: w('order', '형식'),
    test: w('order', '테스트'),
    build: w('order', '빌드'),
    fail: w('fail', '실패하면'),
    skip: w('fail', '뒤에'),
    red: w('red', '빨간'),
    block: w('red', '이런'),
    log: c.from('log') - 0.2,
    open: w('log', '실패한'),
    missing: c.from('missing') - 0.2,
    file: w('missing', '커밋하지'),
    only: w('missing', '러너는'),
    green: c.from('green') - 0.2,
    again: w('green', '처음부터'),
    pass: w('green', '모두'),
    merge: w('green', '합칠'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.3,
    total: c.total,
  }
}

const PC = { x: 70, y: 200, w: 470, h: 560 }
const REPO = { x: 700, y: 200, w: 400, h: 560 }
const RUNNER = { x: 1260, y: 200, w: 590, h: 560 }

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── It works here ──
  layer(ctx, { alpha: 1 - on(q.ci, 0.5) }, () => {
    const card = (x, name, s, good, from) =>
      layer(ctx, { alpha: arrive(t, from), scale: pop(t, from, 0.5), x: x + 250, y: 430 }, () => {
        box(
          ctx,
          { x, y: 260, w: 500, h: 340, r: 28 },
          { fill: color.white, stroke: good ? color.sky : color.warn, width: 6, shadow: true },
        )
        text(ctx, name, x + 250, 360, { size: 48, weight: 800, align: 'center' })
        chip(ctx, s, x + 250, 480, { size: 44, fill: good ? color.sky : color.warn })
      })
    card(100, '내 컴퓨터', '테스트 통과', true, q.ok - 0.3)
    card(680, '다른 컴퓨터', '테스트 실패', false, q.no - 0.3)
  })

  // ── The three places ──
  const second = on(q.green, 0.5)
  const board = on(q.ci + 0.2, 0.6) * (1 - on(q.log, 0.4)) + second * (1 - on(q.bye, 0.5))
  /** How far a step has got, this time round: 0 waiting, 0.5 running, 1 done, -1 failed, -2 skipped. */
  const state = (i) => {
    if (second > 0) {
      const at = q.again + ((q.pass - q.again) / 4) * i
      return t > at + (q.pass - q.again) / 4 ? 1 : t > at ? 0.5 : 0
    }
    const at = [q.clone, q.lint, q.test, q.build][i]
    if (i === FAILED) return t > q.fail ? -1 : t > at ? 0.5 : 0
    if (i > FAILED) return t > q.skip ? -2 : 0
    return t > at + 0.7 ? 1 : t > at ? 0.5 : 0
  }
  if (board > 0.01)
    layer(ctx, { alpha: Math.min(1, board) }, () => {
      place(ctx, PC, '내 컴퓨터', { size: 40 })
      place(ctx, REPO, '저장소', { size: 40, lit: 1 })
      layer(ctx, { alpha: second || on(q.other) }, () => place(ctx, RUNNER, '러너', { size: 40, tone: color.sky }))

      const pushed = second ? on(q.green + 0.5, 0.8) : on(q.push, 0.8)
      const red = second ? 0 : on(q.red)
      const ok = second ? on(q.pass) : 0
      box(ctx, { x: 105, y: 400, w: 400, h: 110, r: 16 }, { fill: color.ink })
      text(ctx, 'git push', 305, 468, { size: 44, font: MONO, weight: 700, align: 'center', fill: color.white })
      arrow(ctx, [552, 455], [688, 455], pushed)

      layer(ctx, { alpha: second || pushed }, () => {
        const tone = ok > 0.5 ? color.sky : red > 0.5 ? color.warn : color.gray
        box(ctx, { x: 730, y: 380, w: 340, h: 150, r: 18 }, { fill: color.white, stroke: tone, width: 6 })
        text(ctx, second ? '새 커밋' : '커밋', 900, 440, { size: 38, weight: 700, align: 'center' })
        text(ctx, ok > 0.5 ? '모두 통과' : red > 0.5 ? '실패' : '검사 기다리는 중', 900, 498, {
          size: 36,
          weight: 800,
          align: 'center',
          fill: tone,
        })
      })
      const verdict = second ? on(q.merge) : on(q.block)
      layer(ctx, { alpha: verdict, scale: pop(t, second ? q.merge : q.block), x: 900, y: 630 }, () =>
        chip(ctx, second ? '합칠 수 있음' : '합치지 않음', 900, 630, {
          size: 42,
          fill: second ? color.sky : color.warn,
        }),
      )
      const got = second ? on(q.again - 0.4) : on(q.clone, 0.7)
      arrow(ctx, [1112, 455], [1248, 455], got)

      layer(ctx, { alpha: second || on(q.runner) }, () =>
        STEPS.forEach(([name, cmd], i) => {
          const s = state(i)
          const y = 316 + i * 108
          const tone = s === -1 ? color.warn : s > 0 ? color.sky : color.faint
          box(
            ctx,
            { x: 1290, y, w: 530, h: 92, r: 16 },
            { fill: s === -1 ? color.warnSoft : s === 1 ? color.skySoft : color.white, stroke: tone, width: 5 },
          )
          text(ctx, name, 1318, y + 58, { size: 36, weight: 800, fill: s === -2 ? color.gray : color.ink })
          const word = s === 1 ? '통과' : s === 0.5 ? '도는 중' : s === -1 ? '실패' : s === -2 ? '안 돎' : cmd
          text(ctx, word, 1796, y + 58, {
            size: word === cmd ? 28 : 34,
            font: word === cmd ? MONO : undefined,
            weight: 700,
            align: 'right',
            fill: s === -1 ? color.warn : s > 0 ? color.sky : color.gray,
          })
        }),
      )
    })
  note(ctx, t, '여기서 멈춰요', q.fail + 0.2, q.red, { fill: color.warn, x: 1555, y: 830 })

  // ── The log ──
  const log = on(q.log + 0.1, 0.5) * (1 - on(q.missing, 0.4))
  layer(ctx, { alpha: log }, () => {
    STEPS.forEach(([name], i) => {
      const hot = i === FAILED
      const y = 230 + i * 120
      layer(ctx, { alpha: hot ? 1 : 1 - on(q.open) * 0.5 }, () => {
        box(
          ctx,
          { x: 110, y, w: 420, h: 96, r: 16 },
          { fill: hot ? color.warnSoft : color.white, stroke: hot ? color.warn : color.faint, width: 5 },
        )
        text(ctx, name, 140, y + 62, { size: 38, weight: 800 })
        text(ctx, hot ? '실패' : i > FAILED ? '안 돎' : '통과', 505, y + 62, {
          size: 34,
          weight: 700,
          align: 'right',
          fill: hot ? color.warn : color.gray,
        })
      })
    })
    arrow(ctx, [545, 518], [625, 518], on(q.open), { stroke: color.warn })
    layer(ctx, { alpha: on(q.open + 0.2) }, () =>
      terminal(ctx, t, {
        x: 650,
        y: 230,
        w: 1170,
        size: 34,
        rows: [
          { cmd: 'npm test', at: q.open + 0.2 },
          { out: 'FAIL  src/bus.test.js', at: q.open + 0.8, warn: true },
          { out: "Cannot find module './config.js'", at: q.open + 1.1, warn: true },
          { out: 'Tests: 1 failed, 41 passed', at: q.open + 1.4 },
        ],
      }),
    )
  })

  // ── The file that was never committed ──
  const files = on(q.missing + 0.2, 0.5) * (1 - on(q.green, 0.4))
  layer(ctx, { alpha: files }, () => {
    const list = (x, name, tone, last) => {
      place(ctx, { x, y: 200, w: 760, h: 500 }, name, { size: 42, tone })
      ;['src/bus.js', 'src/bus.test.js', 'src/config.js'].forEach((f, i) => {
        const y = 330 + i * 114
        const odd = i === 2
        const show = odd && last === '없음' ? on(q.only) : 1
        layer(ctx, { alpha: show }, () => {
          box(
            ctx,
            { x: x + 40, y, w: 680, h: 94, r: 16 },
            {
              fill: odd && on(q.file) > 0.5 ? color.warnSoft : '#eef4f8',
              stroke: odd && on(q.file) > 0.5 ? color.warn : undefined,
              width: 5,
              dash: odd && last === '없음' ? [14, 12] : undefined,
            },
          )
          text(ctx, f, x + 70, y + 60, {
            size: 38,
            font: MONO,
            weight: 600,
            fill: odd && last === '없음' ? color.gray : color.ink,
          })
          if (odd)
            layer(ctx, { alpha: on(q.file) }, () =>
              text(ctx, last, x + 690, y + 60, { size: 34, weight: 800, align: 'right', fill: color.warn }),
            )
        })
      })
    }
    list(130, '내 컴퓨터', color.ink, '커밋 안 함')
    layer(ctx, { alpha: on(q.only - 0.2) }, () => list(1030, '러너', color.sky, '없음'))
    arrow(ctx, [905, 450], [1015, 450], on(q.only))
  })
  note(ctx, t, 'git status 로 확인해요', q.file + 1, q.green, { y: 800 })

  rules(ctx, t, [
    { at: q.r1, head: '사람', word: '가끔 잊어요', code: '바쁘면 테스트를 건너뛰기도 해요' },
    { at: q.r1 + 0.9, head: 'CI', word: '매번 확인해요', code: 'push 할 때마다 · 깨끗한 컴퓨터에서' },
  ])
  teacher(ctx, t, bye > 0 ? img.parkSmile : img.park, '박지훈 · 백엔드', bye > 0 ? bye : 1 - on(q.ci, 0.7))
}
export const poster = (q) => q.block + 1

export function sounds(q) {
  const lap = (q.pass - q.again) / 4
  return [
    { kind: 'pop', at: q.ok - 0.3 },
    { kind: 'low', at: q.no - 0.3 },
    { kind: 'slide', at: q.push },
    { kind: 'pop', at: q.other, up: 2 },
    { kind: 'tick', at: q.clone },
    { kind: 'tick', at: q.lint },
    { kind: 'tick', at: q.test },
    { kind: 'thud', at: q.fail },
    { kind: 'low', at: q.red },
    { kind: 'thud', at: q.block },
    { kind: 'type', at: q.open + 0.2, letters: 8 },
    { kind: 'low', at: q.file },
    { kind: 'slide', at: q.only },
    { kind: 'slide', at: q.green + 0.5 },
    ...[1, 2, 3, 4].map((i) => ({ kind: 'pop', at: q.again + lap * i, up: i })),
    { kind: 'chime', at: q.merge },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r1 + 0.9, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.fail, mood: 'held' },
  { from: q.green, mood: 'open' },
]
