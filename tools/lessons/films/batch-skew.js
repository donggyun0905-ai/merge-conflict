// 교육 영상 "데이터 쏠림" 의 그림: 일곱은 끝나고 하나만 남음 → 같은 키는 같은 일꾼 → 늘려도 그대로 → 소금 → 두 번 세기.
import script from './batch-skew.script.js'
import { arrive, box, chip, color, curve, layer } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['일곱은 끝났는데', '하나만 남았어요'],
  cues: (w) => ({
    key: w('same', '같은 사용자의'),
    one: w('big', '그 일꾼'),
    skew: w('big', '쏠림이라고'),
    twice: w('more', '두 배로'),
    no: w('more', '안 돼요'),
    num: w('salt', '번호를'),
    eight: w('salt', '여덟'),
    a: w('two', '조각마다'),
    b: w('two', '번호를'),
    done: w('time', '십 분으로'),
  }),
  rules: [
    ['하나만', '하나만 유독 길면', '쏠림', '일꾼을 늘려도 안 줄어요'],
    ['몰린', '몰린 키에', '소금 치기', '조각별로 세고, 번호를 떼고 더하기'],
  ],
  turn: 'same',
  hard: 'big',
  poster: (q) => q.skew + 0.6,
  body(ctx, t, q, { on, S }) {
    const works = (x, y, w, h, vals, tone, p = 1) => {
      const bw = w / vals.length
      vals.forEach((v, i) => {
        box(ctx, { x: x + i * bw, y: y + 6, w: bw - 12, h: 6, r: 3 }, { fill: color.ink })
        const k = Math.min(v, p * 1.0001) * h
        box(ctx, { x: x + i * bw + 6, y: y - k, w: bw - 24, h: k, r: 12 }, { fill: tone(i) })
      })
    }
    const BIG = [0.18, 0.2, 0.16, 1, 0.21, 0.17, 0.19, 0.15]
    S('ask', 'same', () => works(120, 830, 1100, 380, BIG, (i) => (i === 3 ? color.warn : color.sky), on(0.8, 3.4)))
    S('same', 'big', () => {
      ;['7', '12', '7', '30', '7', '12'].forEach((u, i) => {
        const p = on(q.key + i * 0.12, 0.7)
        const to = { 7: 0, 12: 1, 30: 2 }[u]
        const x = 230 + i * 250
        const n = [0, 0, 1, 0, 2, 1][i]
        box(
          ctx,
          { x: 240 + to * 520, y: 520, w: 480, h: 300, r: 26 },
          { fill: i < 4 && [0, 1, 3].includes(i) ? color.white : null, stroke: color.faint, width: 5 },
        )
        layer(ctx, {}, () =>
          card(
            ctx,
            { x: x + (270 + to * 520 + n * 150 - x) * p, y: 220 + 400 * p, w: 135 + 65 * (1 - p), h: 130 },
            u,
            '',
            { size: 56, tone: u === '7' ? color.sky : color.ink },
          ),
        )
      })
      ;['일꾼 1', '일꾼 2', '일꾼 3'].forEach((s, i) => chip(ctx, s, 480 + i * 520, 570, { size: 40 }))
    })
    S('big', 'salt', () => {
      const m = t > q._more
      const vals = m ? [...BIG.map((v) => (v === 1 ? 1 : v / 2)), ...BIG.map((v) => (v === 1 ? 0.1 : v / 2))] : BIG
      works(
        210,
        790,
        1500,
        560,
        t > q.twice || !m ? vals : BIG,
        (i) => (i === 3 ? color.warn : color.sky),
        m ? 1 : on(q._big + 0.2, 1.2),
      )
      if (!m)
        layer(ctx, { alpha: arrive(t, q.skew) }, () =>
          chip(ctx, '쏠림 (skew)', 1270, 300, { size: 58, fill: color.warn }),
        )
      else
        layer(ctx, { alpha: arrive(t, q.no) }, () =>
          chip(ctx, '산더미는 그대로', 1270, 300, { size: 54, fill: color.warn }),
        )
    })
    S('salt', 'two', () => {
      const p = on(q.eight, 0.9)
      layer(ctx, { alpha: 1 - p }, () =>
        card(ctx, { x: 560, y: 220, w: 800, h: 240 }, t > q.num ? '사용자 7 _ 번호' : '사용자 7', '', {
          size: 80,
          tone: color.warn,
        }),
      )
      Array.from({ length: 8 }, (_, i) =>
        layer(ctx, { alpha: p }, () => {
          const [x, y] = [150 + (i % 4) * 420, 250 + Math.floor(i / 4) * 260]
          card(ctx, { x: 770 + (x - 770) * p, y: 280 + (y - 280) * p, w: 380, h: 210 }, `7_${i}`, `일꾼 ${i + 1}`, {
            size: 68,
          })
        }),
      )
    })
    S('two', 'time', () => {
      const vals = [201, 205, 198, 203, 204, 199, 202, 203]
      vals.forEach((v, i) => {
        layer(ctx, { alpha: arrive(t, q.a + i * 0.08) }, () =>
          card(ctx, { x: 125 + i * 210, y: 220, w: 196, h: 190 }, String(v), `7_${i}`, { size: 60 }),
        )
        curve(ctx, [223 + i * 210, 425], [960, 570], on(q.b), { stroke: color.sky, width: 9 })
      })
      layer(ctx, { alpha: arrive(t, q.b + 0.5) }, () =>
        card(ctx, { x: 610, y: 580, w: 700, h: 230 }, '1,615', '사용자 7', { size: 100, tone: color.ink }),
      )
    })
    S('time', 'end', () => {
      works(
        210,
        790,
        1500,
        560,
        BIG.map((v) => (v === 1 ? 0.3 : v + 0.1)),
        () => color.sky,
        on(q._time + 0.1, 0.8),
      )
      layer(ctx, { alpha: arrive(t, q.done) }, () =>
        chip(ctx, '1시간  →  10분', 960, 340, { size: 76, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.6 },
    { kind: 'slide', at: q.key },
    { kind: 'thud', at: q.one },
    { kind: 'low', at: q.no },
    { kind: 'tick', at: q.num },
    { kind: 'slide', at: q.eight },
    { kind: 'pop', at: q.a },
    { kind: 'chime', at: q.b + 0.5 },
    { kind: 'chime', at: q.done },
  ],
})
