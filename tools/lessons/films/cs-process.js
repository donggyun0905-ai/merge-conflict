// 교육 영상 "프로세스와 스레드" 의 그림: 집 (프로세스) 과 사람 (스레드) 이 계속 남아요 → 탭 → 바꾸는 시간 → GIL → 고르기.
import script from './cs-process.script.js'
import { arrive, arrow, box, chip, clamp, color, dot, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

/** A process: its own memory on top, `n` threads below. `state`: 'ok' | 'dead'. */
const house = (ctx, x, y, name, n, { dead = false, w = 400, h = 380 } = {}) => {
  const tone = dead ? color.warn : color.sky
  box(ctx, { x, y, w, h, r: 30 }, { fill: dead ? color.warnSoft : color.white, stroke: tone, width: 7, shadow: true })
  chip(ctx, name, x + w / 2, y, { size: 38, fill: dead ? color.warn : color.ink })
  box(
    ctx,
    { x: x + 40, y: y + 60, w: w - 80, h: 110, r: 16 },
    { fill: dead ? color.white : color.skySoft, stroke: tone, width: 5 },
  )
  text(ctx, '메모리', x + w / 2, y + 130, { size: 42, weight: 800, align: 'center' })
  for (let i = 0; i < n; i++) dot(ctx, x + w / 2 + (i - (n - 1) / 2) * 100, y + 270, 38, dead ? color.warn : color.ink)
}
const lane = (ctx, x, y, w, tone, s) => {
  box(ctx, { x, y, w, h: 84, r: 14 }, { fill: tone })
  if (s && w > 90) text(ctx, s, x + w / 2, y + 56, { size: 36, weight: 800, align: 'center', fill: color.white })
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['크롬은 왜 메모리를', '많이 먹을까요?'],
  cues: (w) => ({
    die: w('proc', '하나가'),
    share: w('thread', '메모리를'),
    crash: w('thread', '하나가 사고를'),
    split: w('tab', '프로세스로'),
    tabdie: w('tab', '탭 하나가'),
    swap: w('switch', '하던 걸'),
    lost: w('switch', '일을 못'),
    one: w('gil', '한 순간에'),
    cpu: w('pick', '계산이'),
    wait: w('pick', '기다림이'),
  }),
  rules: [
    ['따로', '따로 쓰면 안전', '프로세스', '계산이 많을 때'],
    ['같이', '같이 쓰면 가벼움', '스레드', '기다림이 많을 때'],
  ],
  turn: 'tab',
  hard: 'thread',
  poster: (q) => q.tabdie + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'proc', () =>
      ['메일', '지도', '영상'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.8 + i * 0.3) }, () =>
          card(ctx, { x: 120 + i * 370, y: 500, w: 340, h: 190 }, s, ['420MB', '610MB', '890MB'][i], { size: 52 }),
        ),
      ),
    )
    S('proc', 'thread', () => {
      house(ctx, 440, 270, '프로세스 A', 1, { dead: t > q.die })
      house(ctx, 1080, 270, '프로세스 B', 1)
      layer(ctx, { alpha: on(q.die) }, () =>
        text(ctx, '죽음', 640, 730, { size: 50, weight: 800, align: 'center', fill: color.warn }),
      )
      layer(ctx, { alpha: on(q.die + 0.6) }, () =>
        text(ctx, '멀쩡함', 1280, 730, { size: 50, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    S('thread', 'tab', () => {
      const dead = t > q.crash
      house(ctx, 610, 250, '프로세스 하나', 4, { dead: t > q.crash + 0.5, w: 700, h: 430 })
      if (!dead)
        for (let i = 0; i < 4; i++)
          arrow(ctx, [810 + i * 100, 475], [810 + i * 100, 428], on(q.share + i * 0.12), { width: 7 })
      if (dead) dot(ctx, 810, 520, 44, color.warn)
    })
    note(ctx, t, '스레드 넷이 메모리를 같이 써요', q.share, q.crash, { y: 780, fill: color.sky, size: 46 })
    note(ctx, t, '하나의 사고가 모두의 사고', q.crash + 0.4, q._tab, { y: 780, fill: color.warn, size: 46 })
    S('tab', 'switch', () =>
      ['메일', '지도', '영상'].forEach((s, i) => {
        const dead = i === 1 && t > q.tabdie
        layer(ctx, { alpha: arrive(t, Math.min(q.split, q._tab + 0.5) + i * 0.15) }, () =>
          house(ctx, 230 + i * 500, 260, s, 2, { dead }),
        )
        layer(ctx, { alpha: on(q.tabdie + (i === 1 ? 0 : 0.5)) }, () =>
          text(ctx, dead ? '멈춤' : '그대로', 430 + i * 500, 720, {
            size: 46,
            weight: 800,
            align: 'center',
            fill: dead ? color.warn : color.sky,
          }),
        )
      }),
    )
    S('switch', 'gil', () => {
      text(ctx, 'CPU 하나', 160, 250, { size: 44, weight: 800 })
      let x = 160
      for (let i = 0; i < 7; i++) {
        const p = clamp((t - q._switch - 0.5 - i * 0.55) / 0.5)
        if (p <= 0) break
        lane(ctx, x, 300, 170 * p, i % 2 ? color.ink : color.sky, i % 2 ? '일 B' : '일 A')
        x += 176
        if (i < 6 && p === 1) lane(ctx, x, 300, 46, color.warn, '')
        x += 52
      }
      layer(ctx, { alpha: on(q.swap) }, () => {
        lane(ctx, 640, 520, 46, color.warn, '')
        text(ctx, '하던 것 적기 + 새것 꺼내기', 720, 577, { size: 44, weight: 800, fill: color.warn })
      })
    })
    note(ctx, t, '바꾸는 동안에는 일을 못 해요', q.lost, q._gil, { y: 760, fill: color.warn, size: 48 })
    S('gil', 'pick', () => {
      ;[0, 1, 2, 3].forEach((i) => {
        const y = 210 + i * 140
        text(ctx, `스레드 ${i + 1}`, 480, y + 58, { size: 42, weight: 800, align: 'right' })
        for (let k = 0; k < 12; k++) {
          const now = k % 4 === i
          layer(ctx, { alpha: k * 0.35 < t - q._gil ? 1 : 0.15 }, () =>
            box(
              ctx,
              { x: 530 + k * 92, y, w: 80, h: 88, r: 12 },
              { fill: now ? color.sky : color.white, stroke: color.faint, width: 4 },
            ),
          )
        }
      })
    })
    note(ctx, t, '넷이어도 한 번에 하나만', q.one, q._pick, { y: 840, fill: color.ink, size: 46 })
    S('pick', 'end', () =>
      [
        ['계산이 많다', '압축 · 집계', '프로세스', 'CPU 코어 수만큼', q.cpu],
        ['기다림이 많다', 'API · DB', '스레드', '가벼워서 충분해요', q.wait],
      ].forEach(([a, b, c, d, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 200 + i * 300
          card(ctx, { x: 240, y, w: 600, h: 230 }, a, b, { size: 58, tone: color.ink })
          arrow(ctx, [860, y + 115], [1060, y + 115], on(at + 0.3), { width: 11 })
          card(ctx, { x: 1080, y, w: 600, h: 230 }, c, d, { size: 58, fill: color.skySoft })
        }),
      ),
    )
  },
  sounds: (q) => [
    { kind: 'thud', at: q.die },
    { kind: 'chime', at: q.die + 0.6, soft: true },
    { kind: 'pop', at: q.share },
    { kind: 'thud', at: q.crash },
    { kind: 'pop', at: q.split, up: 1 },
    { kind: 'low', at: q.tabdie },
    { kind: 'chime', at: q.tabdie + 0.5 },
    { kind: 'tick', at: q.swap },
    { kind: 'low', at: q.lost },
    { kind: 'tick', at: q.one },
    { kind: 'pop', at: q.cpu },
    { kind: 'pop', at: q.wait, up: 1 },
  ],
})
