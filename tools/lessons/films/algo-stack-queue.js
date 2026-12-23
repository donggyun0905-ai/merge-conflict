// 교육 영상 "스택과 큐" 의 그림: 쌓인 접시와 선 줄 → 되돌리기 · 주문 → 괄호 ( [ ) ] 를 하나씩 → 남은 괄호 → deque.
import script from './algo-stack-queue.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, mix, note, text } from '../draw.js'
import { bar, code } from '../interview.js'
import { cells, lecture } from '../lecture.js'

export { script }

const plate = (ctx, x, y, s, tone = color.sky, w = 360) => {
  box(ctx, { x: x - w / 2, y, w, h: 84, r: 20 }, { fill: color.white, stroke: tone, width: 6 })
  text(ctx, s, x, y + 57, { size: 42, weight: 800, align: 'center' })
}
const UNDO = ['글자 쓰기', '색 바꾸기', '줄 지우기']

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['접시 쌓기와', '줄 서기'],
  cues: (w) => ({
    line: w('ask', '줄은'),
    out: w('stack', '먼저 꺼내요'),
    undo: w('stack', '방금'),
    first: w('queue', '먼저 꺼내요'),
    order: w('queue', '먼저 온'),
    push: w('paren', '여는'),
    top: w('paren', '닫는'),
    no: w('bad', '맨 위가'),
    wrong: w('bad', '틀린'),
    remain: w('left', '남아'),
    dq: w('deque', '덱을'),
    shift: w('deque', '뒤에'),
  }),
  rules: [
    ['가장', '가장 최근 것이 필요하면', '스택', 'list: append · pop'],
    ['기다린', '기다린 순서대로면', '큐', 'deque: append · popleft'],
  ],
  turn: 'paren',
  hard: 'bad',
  poster: (q) => q.first + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'stack', () => {
      ;[3, 2, 1].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, 0.7 + (2 - i) * 0.2) }, () => plate(ctx, 330, 480 + i * 100, `접시 ${n}`)),
      )
      ;[1, 2, 3].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, q.line + i * 0.2) }, () =>
          plate(ctx, 700 + i * 200, 580, `${n}번`, color.ink, 180),
        ),
      )
    })
    S('stack', 'paren', () => {
      const pop = on(q.out, 0.7)
      chip(ctx, '스택', 480, 180, { size: 46, fill: color.sky })
      UNDO.forEach((s, i) => {
        const last = i === 2
        layer(ctx, { alpha: last ? 1 - pop * 0.65 : 1 }, () =>
          plate(ctx, 480 + (last ? pop * 90 : 0), 560 - i * 100 - (last ? pop * 90 : 0), s),
        )
      })
      box(ctx, { x: 260, y: 660, w: 440, h: 12, r: 6 }, { fill: color.ink })
      layer(ctx, { alpha: on(q.undo) }, () =>
        text(ctx, '되돌리기: 방금 한 일부터', 480, 750, { size: 42, weight: 800, align: 'center', fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q._queue) }, () => {
        const go = on(q.first, 0.7)
        chip(ctx, '큐', 1370, 180, { size: 46 })
        ;['주문 1', '주문 2', '주문 3'].forEach((s, i) =>
          layer(ctx, { alpha: i ? 1 : 1 - go * 0.65 }, () =>
            plate(ctx, 1100 + i * 250 - (i ? 0 : go * 110), 440 - (i ? 0 : go * 60), s, color.ink, 220),
          ),
        )
        arrow(ctx, [1220, 640], [1000, 640], on(q.first), { width: 9, stroke: color.ink })
        layer(ctx, { alpha: on(q.order) }, () =>
          text(ctx, '먼저 온 것부터', 1370, 750, { size: 42, weight: 800, align: 'center' }),
        )
      })
    })
    S('paren', 'left', () => {
      const at = t > q.no ? 2 : t > q.push + 0.8 ? 1 : t > q.push ? 0 : -1
      const wrong = t > q.no
      cells(
        ctx,
        ['(', '[', ')', ']'].map((s, i) => ({
          s,
          fill: i === 2 && wrong ? color.warnSoft : i <= at ? color.skySoft : color.white,
          stroke: i === 2 && wrong ? color.warn : i <= at ? color.sky : color.faint,
        })),
        { x: 180, y: 300, w: 160, h: 160, gap: 26, size: 90, r: 24 },
      )
      chip(ctx, '스택', 1420, 200, { size: 42, fill: color.sky })
      box(ctx, { x: 1230, y: 690, w: 380, h: 12, r: 6 }, { fill: color.ink })
      ;['(', '['].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, q.push + i * 0.8) }, () => {
          const y = mix(300, 580 - i * 130, arrive(t, q.push + i * 0.8))
          const bad = i === 1 && wrong
          box(
            ctx,
            { x: 1290, y, w: 260, h: 110, r: 20 },
            { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.sky, width: 6 },
          )
          text(ctx, s, 1420, y + 78, { size: 70, font: MONO, weight: 800, align: 'center' })
        }),
      )
      arrow(ctx, [640, 500], [1270, 500], on(q.top), {
        width: 9,
        stroke: wrong ? color.warn : color.sky,
        dash: [20, 16],
      })
      layer(ctx, { alpha: on(q.top) }, () =>
        text(ctx, '맨 위와 짝인가요?', 930, 570, {
          size: 44,
          weight: 800,
          align: 'center',
          fill: wrong ? color.warn : color.sky,
        }),
      )
    })
    note(ctx, t, ') 의 짝은 ( 인데 맨 위는 [', q.wrong, q._left, { y: 810, fill: color.warn, size: 48 })
    S('left', 'deque', () => {
      cells(
        ctx,
        ['(', '[', ']'].map((s) => ({ s, fill: color.skySoft, stroke: color.sky })),
        { x: 260, y: 350, w: 160, h: 160, gap: 26, size: 90, r: 24 },
      )
      chip(ctx, '스택', 1420, 250, { size: 42, fill: color.sky })
      box(ctx, { x: 1230, y: 590, w: 380, h: 12, r: 6 }, { fill: color.ink })
      const hot = t > q.remain
      box(
        ctx,
        { x: 1290, y: 470, w: 260, h: 110, r: 20 },
        { fill: hot ? color.warnSoft : color.white, stroke: hot ? color.warn : color.sky, width: 6 },
      )
      text(ctx, '(', 1420, 548, { size: 70, font: MONO, weight: 800, align: 'center' })
    })
    note(ctx, t, '닫지 않은 괄호가 남았어요', q.remain, q._deque, { y: 780, fill: color.warn, size: 48 })
    S('deque', 'end', () => {
      code(ctx, ['q = deque(jobs)', 'q.popleft()      # 앞에서 꺼내기'], 380, 170, 1160, {
        size: 50,
        hot: t > q.dq ? [1] : [],
      })
      const s = { x: 150, w: 1330, left: 430, h: 96 }
      layer(ctx, { alpha: on(q.shift - 1) }, () => {
        text(ctx, '10만 개의 맨 앞을 하나 꺼내면', 960, 500, {
          size: 42,
          weight: 700,
          align: 'center',
          fill: color.gray,
        })
        bar(ctx, {
          ...s,
          y: 560,
          name: 'list.pop(0)',
          p: arrive(t, q.shift, 0.9) * 0.8,
          value: t > q.shift ? '10만 번 옮김' : '',
          tone: color.warn,
        })
        bar(ctx, { ...s, y: 700, name: 'deque', p: 0.01, value: '한 번' })
      })
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: 0.8 },
    { kind: 'tick', at: q.line, up: 1 },
    { kind: 'pop', at: q.out },
    { kind: 'pop', at: q.first, up: 1 },
    { kind: 'tick', at: q.push },
    { kind: 'tick', at: q.push + 0.8, up: 1 },
    { kind: 'low', at: q.top },
    { kind: 'thud', at: q.no },
    { kind: 'thud', at: q.remain },
    { kind: 'chime', at: q.dq },
    { kind: 'low', at: q.shift },
  ],
})
