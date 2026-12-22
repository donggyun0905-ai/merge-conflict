// 교육 영상 "SLO 와 에러 예산" 의 그림. 한 달을 긴 막대로, 예산을 통장처럼:
// 99.9% 약속 → 멈춰도 되는 43.2분 → 장애가 깎음 → 남으면 배포 · 다 쓰면 동결 → 60분 A 와 75분 B 중 A.
import script from './cto-error-budget.script.js'
import {
  arrive,
  box,
  chip,
  color,
  faces,
  host,
  layer,
  note,
  popIn,
  rules,
  scene,
  sheet,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('cto')

export function cues(c) {
  const w = c.word
  return {
    none: w('zero', '없어요'),
    howlong: w('zero', '얼마까지'),
    slo: c.from('slo') - 0.2,
    three9: w('slo', '구십구'),
    word: w('slo', '에스엘오'),
    budget: c.from('budget') - 0.1,
    part: w('budget', '영 점'),
    min: w('budget', '사십삼'),
    name: w('budget', '에러'),
    spend: c.from('spend') - 0.2,
    down: w('spend', '예산이'),
    rest: c.from('rest') - 0.1,
    ship: w('rest', '새 기능을'),
    freeze: c.from('freeze') - 0.1,
    stop: w('freeze', '배포를'),
    two: c.from('two') - 0.2,
    a: w('two', '에이는'),
    b: w('two', '비는'),
    answer: c.from('answer') - 0.1,
    a43: w('answer', '사십삼'),
    b216: w('answer', '이백십육'),
    over: w('answer', '약속을'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '싸우지'),
    total: c.total,
  }
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on } = timers(t)

  scene(ctx, t, -1, q.slo, () => {
    text(ctx, '절대 안 멈추는 서비스', 640, 380, { size: 68, weight: 800, align: 'center' })
    const p = on(q.none, 0.5)
    if (p > 0) box(ctx, { x: 310, y: 352, w: 660 * p, h: 10, r: 5 }, { fill: color.warn })
    popIn(ctx, t, q.howlong, 640, 560, () => chip(ctx, '얼마까지 멈춰도 될까', 640, 560, { size: 56, fill: color.sky }))
  })

  // ── A month as a bar; the sliver that may be down ──
  scene(ctx, t, q.slo + 0.2, q.spend, () => {
    const cut = on(q.budget + 0.2, 0.6)
    text(ctx, '한 달 43,200분', 160, 260, { size: 44, weight: 800, fill: color.gray })
    box(ctx, { x: 160, y: 300, w: 1600, h: 150, r: 24 }, { fill: color.sky })
    text(ctx, '살아 있기로 한 시간', 900, 392, { size: 46, weight: 800, align: 'center', fill: color.white })
    layer(ctx, { alpha: on(q.three9) * (1 - cut) }, () =>
      text(ctx, '99.9%', 960, 610, { size: 130, weight: 800, align: 'center', fill: color.sky }),
    )
    layer(ctx, { alpha: cut }, () => {
      box(ctx, { x: 1744, y: 280, w: 24, h: 190, r: 6 }, { fill: color.warn })
      text(ctx, '0.1%', 1756, 262, { size: 40, weight: 800, align: 'center', fill: color.warn })
    })
    popIn(ctx, t, q.min, 960, 610, () => {
      box(
        ctx,
        { x: 610, y: 530, w: 700, h: 190, r: 30 },
        { fill: color.warnSoft, stroke: color.warn, width: 7, shadow: true },
      )
      text(ctx, '43.2분', 960, 664, { size: 110, weight: 800, align: 'center', fill: color.warn })
    })
  })
  note(ctx, t, 'SLO: 이만큼은 살아 있겠다는 약속', q.word, q.budget, { y: 780, fill: color.sky, size: 46 })
  note(ctx, t, '에러 예산: 멈춰도 되는 시간', q.name, q.spend, { y: 810, fill: color.warn, size: 46 })

  // ── The budget goes down ──
  scene(ctx, t, q.spend + 0.2, q.two, () => {
    const used = [
      [q.down, 12],
      [q.down + 0.7, 9],
      [q.freeze + 0.5, 22.2],
    ].reduce((n, [at, m]) => n + on(at, 0.5) * m, 0)
    const left = Math.max(0, 43.2 - used)
    text(ctx, '남은 예산', 160, 220, { size: 44, weight: 800, fill: color.gray })
    text(ctx, `${left.toFixed(1)}분`, 1760, 225, {
      size: 70,
      weight: 800,
      align: 'right',
      fill: left > 1 ? color.sky : color.warn,
    })
    box(ctx, { x: 160, y: 260, w: 1600, h: 120, r: 24 }, { fill: color.white, stroke: color.faint, width: 5 })
    if (left > 0.5) box(ctx, { x: 160, y: 260, w: (1600 * left) / 43.2, h: 120, r: 24 }, { fill: color.sky })
    ;[
      ['로그인 장애', 12, q.down],
      ['버스 API 장애', 9, q.down + 0.7],
      ['DB 장애', 22.2, q.freeze + 0.5],
    ].forEach(([s, m, at], i) =>
      layer(ctx, { alpha: arrive(t, at) }, () =>
        chip(ctx, `${s} −${m}분`, 420 + i * 540, 450, { size: 40, fill: color.warn }),
      ),
    )
    const card = (x, at, head, s, tone) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 540, w: 780, h: 230, r: 28 }, { fill: color.white, stroke: tone, width: 7, shadow: true })
        text(ctx, head, x + 390, 625, { size: 42, weight: 700, align: 'center', fill: color.gray })
        text(ctx, s, x + 390, 710, { size: 58, weight: 800, align: 'center', fill: tone })
      })
    card(160, q.ship - 0.4, '예산이 남았으면', '새 기능 배포', color.sky)
    card(980, q.stop - 0.8, '다 썼으면', '배포 멈추고 안정화', color.warn)
  })

  // ── Which one stops? ──
  scene(ctx, t, q.two + 0.2, q.bye, () => {
    const col = (y, at, name, slo, down, budget, seen) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        const over = down > budget
        const done = on(q.over) > 0.5
        box(
          ctx,
          { x: 160, y, w: 1600, h: 280, r: 28 },
          { fill: color.white, stroke: done && over ? color.warn : color.faint, width: 7, shadow: true },
        )
        text(ctx, name, 220, y + 85, { size: 56, weight: 800 })
        layer(ctx, { alpha: seen }, () =>
          text(ctx, `SLO ${slo}`, 420, y + 82, { size: 38, weight: 700, fill: color.gray }),
        )
        const k = 1200 / 216
        layer(ctx, { alpha: seen }, () => {
          box(
            ctx,
            { x: 220, y: y + 125, w: budget * k, h: 90, r: 14 },
            { fill: color.skySoft, stroke: color.sky, width: 5 },
          )
          text(ctx, `예산 ${budget}분`, 1710, y + 82, { size: 42, weight: 800, align: 'right', fill: color.sky })
        })
        const p = on(at + 0.3, 0.7)
        box(
          ctx,
          { x: 220, y: y + 145, w: Math.max(24, down * k * p), h: 50, r: 12 },
          { fill: seen > 0.5 && over ? color.warn : color.ink },
        )
        text(ctx, `${down}분 멈춤`, 220 + Math.max(down, seen > 0.5 ? budget : 0) * k + 26, y + 186, {
          size: 40,
          weight: 800,
          fill: seen > 0.5 && over ? color.warn : color.ink,
        })
      })
    col(170, q.a - 0.2, 'A', '99.9%', 60, 43.2, on(q.a43))
    col(490, q.b - 0.2, 'B', '99.5%', 75, 216, on(q.b216))
  })
  note(ctx, t, 'A 가 약속을 넘었어요: 16.8분', q.over, q.bye, { y: 850, fill: color.warn, size: 46 })

  rules(ctx, t, [
    { at: q.r1, head: '예산이 있으면', word: '숫자로 정해요', code: '전체 분 × (1 - SLO)' },
    { at: q.r2, head: '비교할 것', word: '멈춘 시간 말고 예산', code: '남은 예산 = 에러 예산 - 장애 분' },
  ])
  host(ctx, t, img, '백도윤 · CTO', q.slo, q.bye)
}
export const poster = (q) => q.over + 1

export function sounds(q) {
  return [
    { kind: 'low', at: q.none },
    { kind: 'pop', at: q.howlong },
    { kind: 'chime', at: q.three9, soft: true },
    { kind: 'slide', at: q.budget + 0.2 },
    { kind: 'thud', at: q.min },
    { kind: 'low', at: q.down },
    { kind: 'low', at: q.down + 0.7 },
    { kind: 'chime', at: q.ship, soft: true },
    { kind: 'thud', at: q.freeze + 0.5 },
    { kind: 'low', at: q.stop },
    { kind: 'pop', at: q.a },
    { kind: 'pop', at: q.b, up: 2 },
    { kind: 'thud', at: q.a43 },
    { kind: 'chime', at: q.b216, soft: true },
    { kind: 'low', at: q.over },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.freeze, mood: 'held' },
  { from: q.answer, mood: 'open' },
]
