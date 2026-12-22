// 면접 3 "가장 어려웠던 문제" 의 그림: 20분 → 3시간 → 의심 셋 → 둘은 아님 → 작업 200개 중 하나 → 쪼개기 → 알림.
import script from './iv-trouble.script.js'
import { MONO, arrive, box, chip, color, layer, mix, note, popIn, text } from '../draw.js'
import { bar, interview } from '../interview.js'

export { script }

const GUESS = ['데이터가 늘었나', '서버가 느려졌나', '한쪽으로 몰렸나']

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '김하늘 · 데이터 엔지니어',
  question: ['가장 어려웠던 문제가', '뭐였나요?'],
  rail: [
    ['symptom', '증상'],
    ['guess', '의심'],
    ['check', '확인'],
    ['fix', '고침'],
    ['again', '다시 안 생기게'],
  ],
  bones: [
    ['증상', '증상', '20분 → 3시간'],
    ['의심', '의심', '셋을 적어 보기'],
    ['확인', '확인', '하나씩 지우기'],
    ['고침', '고침', '방법과 이유'],
    ['다시', '다시 안 생기게', '알림 · 테스트'],
  ],
  turn: 'fix',
  cues: (w) => ({
    slow: w('symptom', '세 시간'),
    g0: w('guess', '데이터가'),
    g1: w('guess', '서버가'),
    g2: w('guess', '한쪽으로'),
    n0: w('check', '데이터 양은'),
    n1: w('check', '서버도'),
    one: w('found', '딱 하나만'),
    shop: w('found', '한 매장에'),
    split: w('fix', '여러 조각'),
    done: w('fix', '이십오'),
    alarm: w('again', '알림이'),
    why: w('wrong', '왜 아니라고'),
  }),
  body(ctx, t, q, { on, S }) {
    S('symptom', 'guess', () => {
      bar(ctx, { x: 160, y: 330, w: 1350, h: 90, name: '평소', p: 0.11 * on(q._symptom + 0.6), value: '20분' })
      if (t > q.slow - 0.2)
        bar(ctx, {
          x: 160,
          y: 520,
          w: 1350,
          h: 90,
          name: '그날',
          p: on(q.slow - 0.2, 1),
          value: '3시간',
          tone: color.warn,
        })
    })
    S('guess', 'found', () => {
      GUESS.forEach((g, i) =>
        layer(ctx, { alpha: arrive(t, q[`g${i}`]) }, () => {
          const y = 230 + i * 190
          const no = i < 2 ? on(q[`n${i}`], 0.4) : 0
          box(
            ctx,
            { x: 360, y, w: 1200, h: 150, r: 26 },
            { fill: color.white, stroke: i === 2 && t > q.n1 + 1 ? color.sky : color.faint, width: 6, shadow: true },
          )
          text(ctx, g, 430, y + 94, { size: 56, weight: 800, fill: no > 0.5 ? color.gray : color.ink })
          if (no > 0) {
            box(ctx, { x: 420, y: y + 72, w: 375 * no, h: 9, r: 4 }, { fill: color.gray })
            layer(ctx, { alpha: no }, () =>
              text(ctx, '그대로', 1500, y + 94, { size: 48, weight: 800, align: 'right', fill: color.gray }),
            )
          }
        }),
      )
    })
    S('found', 'again', () => {
      // 40 thin bars stand for the 200 tasks; the last one never ends.
      const cut = on(q.split, 0.8)
      for (let i = 0; i < 40; i++) {
        const long = i === 27
        const h = long ? mix(60, 480, on(q.one - 0.3, 0.8)) : 46 + ((i * 37) % 30)
        const x = 180 + i * 39
        if (long && cut > 0) {
          for (let k = 0; k < 8; k++)
            box(
              ctx,
              {
                x: mix(x, 960 + (k - 3.5) * 62, cut),
                y: mix(700 - h + k * 60, 330, cut),
                w: mix(28, 48, cut),
                h: 58,
                r: 8,
              },
              { fill: color.sky },
            )
        } else
          box(ctx, { x, y: 700 - h, w: 28, h, r: 6 }, { fill: long && t > q.one - 0.3 ? color.warn : color.skyMid })
      }
      text(ctx, '작업 200개', 180, 770, { size: 40, weight: 700, fill: color.gray })
      layer(ctx, { alpha: on(q.shop) * (1 - cut) }, () =>
        chip(ctx, '한 매장에 몰림', 1470, 290, { size: 44, fill: color.warn }),
      )
      popIn(ctx, t, q.done, 960, 510, () => chip(ctx, '3시간 → 25분', 960, 510, { size: 62, fill: color.sky }))
    })
    S('again', 'wrong', () => {
      bar(ctx, { x: 160, y: 330, w: 1400, h: 80, name: '평소', p: 0.17, value: '' })
      bar(ctx, {
        x: 160,
        y: 480,
        w: 1400,
        h: 80,
        name: '지금',
        p: 0.17 + 0.8 * on(q._again + 0.8, 2),
        value: '',
        tone: color.warn,
      })
      box(ctx, { x: 160 + 250 + 1150 * 0.85, y: 290, w: 8, h: 310, r: 4 }, { fill: color.ink })
      text(ctx, '5배', 160 + 250 + 1150 * 0.85, 660, { size: 48, font: MONO, weight: 700, align: 'center' })
      popIn(ctx, t, q.alarm, 960, 780, () => chip(ctx, '알림', 960, 780, { size: 56, fill: color.warn }))
    })
    S('wrong', null, () => {
      box(
        ctx,
        { x: 260, y: 270, w: 1400, h: 380, r: 30 },
        { fill: color.white, stroke: color.sky, width: 6, shadow: true },
      )
      text(ctx, '처음엔 데이터가 늘어난 줄 알았어요.', 340, 390, { size: 58, weight: 700, fill: color.gray })
      layer(ctx, { alpha: on(q.why) }, () =>
        text(ctx, '세어 보니 어제와 같아서, 아니라고 봤어요.', 340, 530, { size: 58, weight: 800, fill: color.sky }),
      )
    })
    note(ctx, t, '틀린 추측을 지운 이유가 실력', q.why + 0.8, q._end - 0.25, { y: 780, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.slow - 0.2 },
    { kind: 'pop', at: q.g0 },
    { kind: 'pop', at: q.g1, up: 1 },
    { kind: 'pop', at: q.g2, up: 2 },
    { kind: 'low', at: q.one },
    { kind: 'slide', at: q.split },
    { kind: 'chime', at: q.done },
    { kind: 'chime', at: q.alarm, soft: true },
  ],
})
