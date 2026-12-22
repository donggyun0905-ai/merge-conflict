// 교육 영상 "데이터 품질 검사" 의 그림: 퍼지는 나쁜 줄 → 문 앞 검사 → 네 규칙 → 걸린 수 → 0 도 적기 → 따로 빼 두기.
import script from './data-quality.script.js'
import { arrive, arrow, box, chip, color, curve, layer, MONO, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const RULES = [
  ['겹친 줄', 'order_id 가 두 번', 12],
  ['이상한 숫자', 'amount <= 0', 3],
  ['빈칸', 'user_id IS NULL', 16],
  ['모르는 값', 'status NOT IN (…)', 0],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['매출이', '마이너스예요'],
  cues: (w) => ({
    d1: w('spread', '대시보드로'),
    d2: w('spread', '정산으로'),
    d3: w('spread', '모델로'),
    door: w('gate', '문 앞에서'),
    r1: w('rules', '겹친'),
    r2: w('rules', '말이'),
    r3: w('rules', '빈칸'),
    r4: w('rules', '모르는'),
    num: w('count', '몇 줄이'),
    zero: w('zero', '영인'),
    aside: w('keep', '따로'),
    why: w('keep', '왜'),
  }),
  rules: [
    ['문 앞에서', '검사는', '넣기 전에, 숫자로', '0 인 규칙도 한 줄 적어요'],
    ['흔적을', '걸린 줄은', '지우지 말고 빼 두기', '몇 줄을, 왜 뺐는지'],
  ],
  turn: 'gate',
  hard: 'spread',
  poster: (q) => q.num + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'spread', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () => {
        text(ctx, '오늘 매출', 140, 520, { size: 48, weight: 700, fill: color.gray })
        text(ctx, '-1,240만', 130, 680, { size: 170, weight: 800, fill: color.warn })
      })
    })
    S('spread', 'rules', () => {
      const g = t > q._gate
      card(ctx, { x: 110, y: 390, w: 400, h: 190 }, 'orders.csv', '-5,000원', {
        size: 50,
        tone: color.warn,
        fill: color.warnSoft,
      })
      if (g) {
        layer(ctx, { alpha: arrive(t, q.door) }, () => {
          box(ctx, { x: 690, y: 230, w: 40, h: 510, r: 20 }, { fill: color.ink })
          chip(ctx, '검사', 710, 790, { size: 48 })
        })
        arrow(ctx, [530, 485], [675, 485], on(q.door + 0.2), { width: 11, stroke: color.warn })
      }
      card(ctx, { x: 860, y: 390, w: 380, h: 190 }, '레이크', '', {
        size: 54,
        tone: g ? color.sky : color.warn,
        fill: g ? color.white : color.warnSoft,
      })
      if (!g) arrow(ctx, [530, 485], [840, 485], on(q._spread + 0.1), { width: 11, stroke: color.warn })
      ;[
        ['대시보드', q.d1],
        ['정산', q.d2],
        ['모델', q.d3],
      ].forEach(([s, at], i) => {
        curve(ctx, [1250, 485], [1380, 275 + i * 210], g ? 1 : on(at), {
          stroke: g ? color.skyMid : color.warn,
          width: 9,
        })
        card(ctx, { x: 1400, y: 190 + i * 210, w: 400, h: 170 }, s, '', {
          size: 52,
          tone: !g && t > at ? color.warn : color.sky,
          fill: !g && t > at ? color.warnSoft : color.white,
        })
      })
    })
    S('rules', 'keep', () => {
      const c = t > q._count
      RULES.forEach(([h, s, n], i) => {
        const y = 170 + i * 165
        const at = [q.r1, q.r2, q.r3, q.r4][i]
        const z = n === 0 && t > q.zero
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x: 260, y, w: 1400, h: 145, r: 22 },
            { fill: z ? color.skySoft : color.white, stroke: z ? color.sky : color.faint, width: 5, shadow: true },
          )
          text(ctx, h, 310, y + 92, { size: 54, weight: 800 })
          text(ctx, s, 700, y + 90, { size: 40, font: MONO, weight: 700, fill: color.gray })
          if (c)
            layer(ctx, { alpha: arrive(t, q.num + i * 0.2) }, () =>
              text(ctx, `${n}줄`, 1610, y + 95, {
                size: 64,
                weight: 800,
                align: 'right',
                fill: n ? color.warn : color.sky,
              }),
            )
        })
      })
    })
    S('keep', 'end', () => {
      card(ctx, { x: 150, y: 330, w: 500, h: 230 }, '받은 파일', '5,000줄', { size: 60, tone: color.ink })
      curve(ctx, [670, 445], [1010, 285], on(q._keep + 0.3), { stroke: color.sky, width: 11 })
      card(ctx, { x: 1030, y: 180, w: 720, h: 210 }, '레이크', '4,969줄', { size: 60 })
      curve(ctx, [670, 445], [1010, 635], on(q.aside), { stroke: color.warn, width: 11 })
      layer(ctx, { alpha: arrive(t, q.aside + 0.2) }, () =>
        card(
          ctx,
          { x: 1030, y: 510, w: 720, h: 250 },
          'rejected/0307.csv',
          t > q.why ? '31줄: 겹침 12 · 음수 3 · 빈칸 16' : '31줄',
          { size: 54, tone: color.warn },
        ),
      )
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.5 },
    { kind: 'low', at: q.d1 },
    { kind: 'low', at: q.d2 },
    { kind: 'low', at: q.d3 },
    { kind: 'chime', at: q.door },
    { kind: 'tick', at: q.r1 },
    { kind: 'tick', at: q.r2, up: 1 },
    { kind: 'tick', at: q.r3, up: 2 },
    { kind: 'tick', at: q.r4, up: 3 },
    { kind: 'pop', at: q.num },
    { kind: 'pop', at: q.zero, up: 1 },
    { kind: 'slide', at: q.aside },
    { kind: 'chime', at: q.why, soft: true },
  ],
})
