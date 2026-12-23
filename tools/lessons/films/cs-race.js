// 교육 영상 "경쟁 상태와 락" 의 그림: 가운데 값 하나와 양쪽 스레드 → 끼어듦 → 자물쇠 → 두 자물쇠의 고리 → 같은 순서.
import script from './cs-race.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, popIn, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const lane = (ctx, t, x, name, steps) => {
  box(ctx, { x, y: 250, w: 520, h: 500, r: 30 }, { fill: color.white, stroke: color.faint, width: 5, shadow: true })
  chip(ctx, name, x + 260, 250, { size: 40 })
  steps.forEach(([s, at, bad], i) =>
    layer(ctx, { alpha: arrive(t, at) }, () => {
      box(
        ctx,
        { x: x + 40, y: 310 + i * 140, w: 440, h: 110, r: 20 },
        { fill: bad ? color.warnSoft : color.skySoft, stroke: bad ? color.warn : color.sky, width: 5 },
      )
      text(ctx, s, x + 260, 382 + i * 140, {
        size: 44,
        weight: 800,
        align: 'center',
        fill: bad ? color.warn : color.ink,
      })
    }),
  )
}
const value = (ctx, v, bad) => {
  box(
    ctx,
    { x: 790, y: 380, w: 340, h: 220, r: 30 },
    { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.ink, width: 7, shadow: true },
  )
  text(ctx, 'count', 960, 445, { size: 38, font: MONO, weight: 700, align: 'center', fill: color.gray })
  text(ctx, String(v), 960, 555, { size: 96, weight: 800, align: 'center', fill: bad ? color.warn : color.ink })
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['1 더하기, 두 번', '그런데 1만 늘었어요'],
  cues: (w) => ({
    eleven: w('ask', '열하나'),
    s1: w('three', '읽고'),
    s2: w('three', '더하고'),
    s3: w('three', '쓰기'),
    read: w('clash', '다른 하나가'),
    both: w('clash', '둘 다 열을'),
    write: w('clash', '둘 다 열하나'),
    in: w('lock', '자물쇠를'),
    wait: w('lock', '다음 사람은'),
    ring: w('two', '서로'),
    stop: w('two', '영원히'),
    same: w('order', '같은 순서로'),
    noring: w('order', '고리가'),
    find: w('test', '함께'),
  }),
  rules: [
    ['함께', '함께 고치는 값은', '잠그기', 'with lock:'],
    ['잠그는 순서는', '자물쇠가 여럿이면', '모두 같은 순서', 'A 다음 B'],
  ],
  turn: 'lock',
  hard: 'clash',
  poster: (q) => q.write + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'three', () => {
      ;['10', '12', '11'].forEach((v, i) =>
        popIn(ctx, t, [0.8, 2.4, q.eleven][i], 260 + i * 370, 600, () => {
          const bad = i === 2
          box(
            ctx,
            { x: 120 + i * 370, y: 490, w: 280, h: 240, r: 30 },
            { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.sky, width: 6 },
          )
          text(ctx, ['처음', '기대', '실제'][i], 260 + i * 370, 555, {
            size: 36,
            weight: 700,
            align: 'center',
            fill: color.gray,
          })
          text(ctx, v, 260 + i * 370, 675, {
            size: 96,
            weight: 800,
            align: 'center',
            fill: bad ? color.warn : color.ink,
          })
        }),
      )
    })
    S('three', 'clash', () => {
      code(ctx, ['count += 1'], 660, 170, 600, { size: 62 })
      ;['1. 읽기', '2. 더하기', '3. 쓰기'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, [q.s1, q.s2, q.s3][i]) }, () => {
          card(ctx, { x: 200 + i * 540, y: 460, w: 440, h: 200 }, s, ['10', '10 + 1', '11'][i], { size: 56 })
          if (i) arrow(ctx, [110 + i * 540, 560], [190 + i * 540, 560], 1)
        }),
      )
    })
    S('clash', 'lock', () => {
      lane(ctx, t, 140, '스레드 A', [
        ['읽기: 10', q._clash + 0.3],
        ['10 + 1', q.both],
        ['쓰기: 11', q.write, true],
      ])
      lane(ctx, t, 1260, '스레드 B', [
        ['읽기: 10', q.read, true],
        ['10 + 1', q.both + 0.2],
        ['쓰기: 11', q.write + 0.5, true],
      ])
      value(ctx, t > q.write ? 11 : 10, t > q.write + 0.5)
      arrow(ctx, [790, 440], [670, 370], on(q._clash + 0.3), { width: 7 })
      arrow(ctx, [1130, 440], [1250, 370], on(q.read), { width: 7, stroke: color.warn })
      arrow(ctx, [670, 640], [790, 560], on(q.write), { width: 7 })
      arrow(ctx, [1250, 640], [1130, 560], on(q.write + 0.5), { width: 7, stroke: color.warn })
    })
    note(ctx, t, '하나가 덮어써서 사라졌어요', q.write + 0.9, q._lock, { y: 850, fill: color.warn })
    S('lock', 'two', () => {
      const a = t < q.wait + 1.5
      lane(ctx, t, 140, '스레드 A', [
        ['잠그기', q.in],
        ['읽기 10 → 쓰기 11', q.in + 0.7],
        ['풀기', q.wait + 1.4],
      ])
      lane(ctx, t, 1260, '스레드 B', [
        [a ? '밖에서 기다림' : '잠그기', q.wait, a],
        ['읽기 11 → 쓰기 12', q.wait + 2],
      ])
      value(ctx, t > q.wait + 2.4 ? 12 : t > q.in + 1 ? 11 : 10)
      layer(ctx, { alpha: on(q.in) }, () =>
        chip(ctx, a ? '잠김: A' : '잠김: B', 960, 660, { size: 40, fill: color.sky }),
      )
    })
    const pair = (goodAt) => {
      const good = goodAt !== null
      ;['A', 'B'].forEach((n, i) => {
        const x = 800
        const y = 200 + i * 340
        box(ctx, { x, y, w: 320, h: 180, r: 30 }, { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true })
        text(ctx, `자물쇠 ${n}`, 960, y + 112, { size: 52, weight: 800, align: 'center' })
      })
      ;[360, 1560].forEach((x, i) => {
        dot(ctx, x, 440, 90, good ? color.sky : t > q.stop ? color.warn : color.ink)
        text(ctx, `스레드 ${i + 1}`, x, 454, { size: 40, weight: 800, align: 'center', fill: color.white })
      })
    }
    S('two', 'order', () => {
      pair(null)
      const bad = t > q.ring ? color.warn : color.sky
      arrow(ctx, [450, 370], [785, 290], on(q._two + 0.5), { width: 10 })
      arrow(ctx, [1470, 510], [1135, 620], on(q._two + 0.9), { width: 10 })
      arrow(ctx, [450, 510], [785, 620], on(q.ring), { width: 10, stroke: bad, dash: [20, 16] })
      arrow(ctx, [1470, 370], [1135, 290], on(q.ring + 0.5), { width: 10, stroke: bad, dash: [20, 16] })
      layer(ctx, { alpha: on(q._two + 0.9) }, () => {
        text(ctx, '가짐', 590, 285, { size: 36, weight: 800, align: 'center', fill: color.sky })
        text(ctx, '가짐', 1330, 635, { size: 36, weight: 800, align: 'center', fill: color.sky })
      })
      layer(ctx, { alpha: on(q.ring + 0.5) }, () => {
        text(ctx, '기다림', 590, 635, { size: 36, weight: 800, align: 'center', fill: color.warn })
        text(ctx, '기다림', 1330, 285, { size: 36, weight: 800, align: 'center', fill: color.warn })
      })
    })
    note(ctx, t, '교착 상태: 아무도 못 움직여요', q.stop, q._order, { y: 850, fill: color.warn })
    S('order', 'test', () => {
      pair(q.same)
      arrow(ctx, [450, 370], [785, 290], on(q.same), { width: 10 })
      arrow(ctx, [960, 390], [960, 530], on(q.same + 0.5), { width: 10 })
      arrow(ctx, [1470, 370], [1135, 290], on(q.same + 0.9), { width: 10, stroke: color.gray, dash: [20, 16] })
      layer(ctx, { alpha: on(q.same + 0.9) }, () =>
        text(ctx, '차례 기다림', 1360, 285, { size: 36, weight: 800, align: 'center', fill: color.gray }),
      )
    })
    note(ctx, t, '모두 A 다음 B: 고리가 없어요', q.noring, q._test, { y: 850, fill: color.sky })
    S('test', 'end', () => {
      for (let i = 0; i < 60; i++) {
        const bad = i === 43
        layer(ctx, { alpha: arrive(t, q._test + 0.1 + i * 0.02) }, () =>
          box(
            ctx,
            { x: 390 + (i % 15) * 78, y: 170 + Math.floor(i / 15) * 78, w: 62, h: 62, r: 14 },
            { fill: bad ? color.warn : color.skySoft },
          ),
        )
      }
      layer(ctx, { alpha: on(q._test + 1.4) }, () =>
        text(ctx, '60번 가운데 한 번만 틀려요', 960, 555, { size: 40, weight: 700, align: 'center', fill: color.warn }),
      )
      layer(ctx, { alpha: on(q.find) }, () =>
        code(ctx, ['global count      # 함께 고치는 값', 'count += 1        # 락이 없어요'], 480, 610, 960, {
          size: 42,
          hot: [1],
        }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.eleven },
    { kind: 'tick', at: q.s1 },
    { kind: 'tick', at: q.s2, up: 1 },
    { kind: 'tick', at: q.s3, up: 2 },
    { kind: 'low', at: q.read },
    { kind: 'thud', at: q.write + 0.5 },
    { kind: 'chime', at: q.in },
    { kind: 'pop', at: q.wait },
    { kind: 'low', at: q.ring },
    { kind: 'thud', at: q.stop },
    { kind: 'chime', at: q.noring },
    { kind: 'low', at: q._test + 1.4 },
  ],
})
