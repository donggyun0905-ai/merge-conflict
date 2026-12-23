// 교육 영상 "Spark 잡" 의 그림: 계획만 세우는 줄 → 조각과 태스크 → 셔플에서 나뉘는 단계 → 작은 표 복사 → UI 의 긴 태스크.
import script from './spark-jobs.script.js'
import { arrive, arrow, box, chip, color, curve, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['아홉 줄은 순식간,', '마지막 줄만 10분'],
  cues: (w) => ({
    plan: w('lazy', '계획만'),
    act: w('lazy', '결과를'),
    task: w('part', '태스크'),
    own: w('stage', '자기'),
    meet: w('stage', '같은 키끼리'),
    move: w('shuf', '오가요'),
    cost: w('shuf', '제일'),
    copy: w('bcast', '작은 표를'),
    still: w('bcast', '큰 표는'),
    long: w('ui', '하나만'),
  }),
  rules: [
    ['계획은', '느린 줄을 찾을 땐', '계획은 마지막에 한꺼번에', 'count · show · write 가 부를 때'],
    ['비싼', '줄일 곳은', '셔플', '작은 표는 F.broadcast 로'],
  ],
  turn: 'lazy',
  hard: 'shuf',
  poster: (q) => q.move + 1.2,
  body(ctx, t, q, { on, S }) {
    S('ask', 'lazy', () => {
      ;['read', 'filter', 'join', 'groupBy', 'write'].forEach((s, i) => {
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.25) }, () => {
          text(ctx, s, 130, 500 + i * 82, { size: 48, font: MONO, weight: 700 })
          box(
            ctx,
            { x: 420, y: 462 + i * 82, w: i < 4 ? 26 : 26 + 640 * on(2.6, 1.8), h: 52, r: 12 },
            { fill: i < 4 ? color.sky : color.warn },
          )
        })
      })
    })
    S('lazy', 'part', () => {
      const go = t > q.act + 0.4
      ;['read', 'filter', 'groupBy'].forEach((s, i) => {
        card(ctx, { x: 110 + i * 430, y: 330, w: 370, h: 210 }, s, go ? '도는 중' : '계획', {
          size: 62,
          tone: go ? color.sky : color.gray,
          fill: go ? color.skySoft : color.white,
        })
        arrow(ctx, [488 + i * 430, 435], [534 + i * 430, 435], 1, { width: 8, stroke: go ? color.sky : color.gray })
      })
      layer(ctx, { alpha: arrive(t, q.act) }, () =>
        card(ctx, { x: 1400, y: 330, w: 400, h: 210 }, 'write', '결과를 달라', { size: 62, tone: color.ink }),
      )
      note(ctx, t, '아직 아무것도 안 읽었어요', q.plan, q.act, { y: 700, fill: color.gray, size: 50 })
      note(ctx, t, '여기서 한꺼번에 돌아요', q.act + 0.5, q._part, { y: 700, fill: color.sky, size: 50 })
    })
    S('part', 'bcast', () => {
      const st = t > q._stage
      const p = on(q.move, 1.2)
      const keys = [
        ['A', 'B', 'C'],
        ['C', 'A', 'B'],
        ['B', 'C', 'A'],
      ]
      keys.forEach((ks, r) => {
        const y = 200 + r * 205
        layer(ctx, { alpha: arrive(t, q._part + r * 0.15) }, () => {
          box(ctx, { x: 130, y, w: 560, h: 170, r: 22 }, { fill: color.white, stroke: color.sky, width: 5 })
          if (!st) text(ctx, `조각 ${r + 1}`, 410, y + 102, { size: 52, weight: 800, align: 'center' })
        })
        if (!st) {
          arrow(ctx, [710, y + 85], [990, y + 85], on(q.task + r * 0.1), { width: 10 })
          layer(ctx, { alpha: arrive(t, q.task + r * 0.1) }, () =>
            card(ctx, { x: 1010, y, w: 560, h: 170 }, `태스크 ${r + 1}`, '', { size: 56, tone: color.ink }),
          )
        }
      })
      if (st) {
        layer(ctx, { alpha: arrive(t, q.meet) }, () =>
          ['A', 'B', 'C'].forEach((k, r) => {
            box(
              ctx,
              { x: 1230, y: 200 + r * 205, w: 560, h: 170, r: 22 },
              { fill: color.white, stroke: color.ink, width: 5 },
            )
          }),
        )
        keys.forEach((ks, r) =>
          ks.forEach((k, c) => {
            const to = 'ABC'.indexOf(k)
            const [x0, y0, x1, y1] = [160 + c * 172, 225 + r * 205, 1260 + r * 172, 225 + to * 205]
            const [x, y] = [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p]
            const tone = [color.sky, color.ink, color.skyMid][to]
            box(ctx, { x, y, w: 156, h: 120, r: 16 }, { fill: tone })
            text(ctx, k, x + 78, y + 82, {
              size: 64,
              weight: 800,
              align: 'center',
              fill: to === 2 ? color.ink : color.white,
            })
          }),
        )
        layer(ctx, { alpha: arrive(t, q._shuf) }, () => {
          chip(ctx, '셔플', 960, 165, { size: 54, fill: color.warn })
          chip(ctx, '1단계', 410, 855, { size: 40 })
          chip(ctx, '2단계', 1510, 855, { size: 40 })
        })
      }
    })
    note(ctx, t, '제일 비싸요', q.cost, q._bcast, { y: 855, fill: color.warn, size: 50 })
    S('bcast', 'ui', () => {
      const p = on(q.copy, 1)
      card(ctx, { x: 710, y: 170, w: 500, h: 160 }, '작은 표', '10MB', { size: 56 })
      ;[0, 1, 2].forEach((i) => {
        const x = 170 + i * 560
        card(ctx, { x, y: 560, w: 460, h: 230 }, `큰 표 조각 ${i + 1}`, t > q.still ? '제자리' : '', {
          size: 52,
          tone: color.ink,
        })
        curve(ctx, [960, 340], [x + 230, 470], p, { stroke: color.sky, width: 9 })
        layer(ctx, { alpha: p }, () => chip(ctx, '작은 표', x + 230, 510, { size: 40, fill: color.sky }))
      })
    })
    S('ui', 'end', () => {
      chip(ctx, 'Spark UI: 태스크 시간', 960, 180, { size: 48 })
      ;[1, 1.1, 0.9, 6.2, 1.05].forEach((v, i) => {
        const p = on(q._ui + 0.3, 1.2)
        const hot = i === 3 && t > q.long
        text(ctx, `태스크 ${i + 1}`, 200, 320 + i * 110, { size: 44, weight: 700 })
        box(
          ctx,
          { x: 460, y: 276 + i * 110, w: Math.min(v, p * 6.2) * 190, h: 70, r: 14 },
          { fill: hot ? color.warn : color.sky },
        )
      })
      layer(ctx, { alpha: arrive(t, q.long + 0.4) }, () => chip(ctx, '쏠림', 1550, 735, { size: 52, fill: color.warn }))
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.6 },
    { kind: 'tick', at: q.plan },
    { kind: 'chime', at: q.act + 0.4 },
    { kind: 'pop', at: q.task },
    { kind: 'pop', at: q.meet },
    { kind: 'slide', at: q.move },
    { kind: 'thud', at: q.cost },
    { kind: 'slide', at: q.copy },
    { kind: 'chime', at: q.still, soft: true },
    { kind: 'low', at: q.long },
  ],
})
