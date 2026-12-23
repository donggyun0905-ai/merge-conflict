// 교육 영상 "배포 지표 네 가지" 의 그림: 속도 둘 · 안정 둘 → 큰 배포와 작은 배포 → 가운데 값 → 제일 나쁜 하나 → 사람을 재지 않기.
import script from './lead-metrics.script.js'
import { arrive, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['우리 팀,', '빠른 편일까요?'],
  cues: (w) => ({
    m1: w('fast', '얼마나 자주'),
    m2: w('fast', '코드를'),
    m3: w('safe', '얼마나 사고가'),
    m4: w('safe', '되돌리는'),
    small: w('both', '작게'),
    back: w('both', '금방'),
    med: w('mid', '가운데'),
    old: w('mid', '한 달'),
    worst: w('one', '제일'),
    next: w('one', '다음 달에'),
    no: w('not', '모두가'),
  }),
  rules: [
    ['속도', '네 가지로 보기', '속도 둘 · 안정 둘', '빈도 · 걸린 시간 · 실패율 · 복구 시간'],
    ['제일', '보고할 때는', '나쁜 하나, 바꿀 하나', '사람을 재는 자가 아니에요'],
  ],
  turn: 'fast',
  poster: (q) => q.m4 + 0.8,
  body(ctx, t, q, { on, S }) {
    const M = [
      ['배포 빈도', '주 6번', 'm1'],
      ['걸린 시간', '1.5일', 'm2'],
      ['실패율', '18%', 'm3'],
      ['복구 시간', '25분', 'm4'],
    ]
    S('ask', 'fast', () =>
      layer(ctx, { alpha: arrive(t, 0.6) }, () =>
        card(ctx, { x: 120, y: 480, w: 1000, h: 220 }, '"꽤 빠른 것 같은데요?"', '느낌', {
          size: 64,
          tone: color.gray,
        }),
      ),
    )
    const four = (hot) =>
      M.forEach(([h, v, id], i) =>
        layer(ctx, { alpha: arrive(t, q[id]) * (hot && i !== 2 ? 0.35 : 1) }, () =>
          card(ctx, { x: 250 + (i % 2) * 730, y: 190 + Math.floor(i / 2) * 290, w: 690, h: 250 }, v, h, {
            size: 96,
            tone: hot && i === 2 ? color.warn : i < 2 ? color.sky : color.ink,
            fill: hot && i === 2 ? color.warnSoft : color.white,
          }),
        ),
      )
    S('fast', 'both', () => {
      four(false)
      layer(ctx, { alpha: arrive(t, q._fast) }, () => chip(ctx, '속도', 140, 315, { size: 46, fill: color.sky }))
      layer(ctx, { alpha: arrive(t, q._safe) }, () => chip(ctx, '안정', 140, 605, { size: 46, fill: color.ink }))
    })
    S('both', 'mid', () => {
      text(ctx, '한 번에 크게', 200, 250, { size: 50, weight: 800, fill: color.gray })
      box(ctx, { x: 200, y: 290, w: 1000 * on(q._both + 0.3, 1.2), h: 140, r: 20 }, { fill: color.warn })
      layer(ctx, { alpha: arrive(t, q._both + 1.4) }, () =>
        text(ctx, '틀리면 전부 되돌림', 1240, 380, { size: 48, weight: 700, fill: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.small) }, () => {
        text(ctx, '작게 자주', 200, 560, { size: 50, weight: 800, fill: color.sky })
        Array.from({ length: 8 }, (_, i) =>
          box(ctx, { x: 200 + i * 126, y: 600, w: 112, h: 140, r: 16 }, { fill: i === 4 ? color.warn : color.sky }),
        )
      })
      layer(ctx, { alpha: arrive(t, q.back) }, () =>
        text(ctx, '하나만 되돌림', 1240, 690, { size: 48, weight: 700, fill: color.sky }),
      )
    })
    S('mid', 'one', () => {
      const d = [1, 1, 1.2, 1.5, 1.8, 2, 30]
      d.forEach((v, i) => {
        const h = Math.min(v * 45, 560) * on(q._mid + 0.2 + i * 0.08)
        const m = i === 3 && t > q.med
        const o = i === 6 && t > q.old
        box(
          ctx,
          { x: 260 + i * 170, y: 790 - h, w: 130, h, r: 14 },
          { fill: o ? color.warn : m ? color.sky : color.skyMid },
        )
        text(ctx, `${v}일`, 325 + i * 170, 850, {
          size: 42,
          weight: 700,
          align: 'center',
          fill: o ? color.warn : color.ink,
        })
      })
      layer(ctx, { alpha: arrive(t, q.med) }, () =>
        chip(ctx, '가운데 값 1.5일', 730, 330, { size: 50, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q.old) }, () => chip(ctx, '평균 5.5일', 730, 450, { size: 50, fill: color.warn }))
    })
    S('one', 'not', () => {
      four(t > q.worst)
      layer(ctx, { alpha: arrive(t, q.next) }, () =>
        chip(ctx, '다음 달: 배포 전 검사 한 단계', 960, 810, { size: 48, fill: color.sky }),
      )
    })
    S('not', 'end', () => {
      const p = on(q.no, 1)
      ;['지훈', '유나', '하늘', '태식'].forEach((n, i) => {
        const v = [22, 9, 14, 6][i] * (1 + p * 4)
        text(ctx, n, 260, 290 + i * 140, { size: 50, weight: 800 })
        box(ctx, { x: 450, y: 235 + i * 140, w: Math.min(v * 10, 1200), h: 82, r: 14 }, { fill: color.gray })
        text(ctx, `${Math.round(v)}개`, 470, 294 + i * 140, { size: 44, weight: 800, fill: color.white })
      })
    })
    note(ctx, t, '커밋만 늘고, 하는 일은 그대로', q.no + 0.8, q._end, { y: 840, fill: color.warn, size: 48 })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.6 },
    { kind: 'pop', at: q.m1 },
    { kind: 'pop', at: q.m2, up: 1 },
    { kind: 'pop', at: q.m3, up: 2 },
    { kind: 'pop', at: q.m4, up: 3 },
    { kind: 'slide', at: q.small },
    { kind: 'chime', at: q.back },
    { kind: 'tick', at: q.med },
    { kind: 'thud', at: q.old },
    { kind: 'low', at: q.worst },
    { kind: 'pop', at: q.next },
    { kind: 'low', at: q.no },
  ],
})
