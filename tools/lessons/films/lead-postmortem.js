// 교육 영상 "비난 없는 회고" 의 그림: 늦게 알게 되는 사고 → 질문 바꾸기 → 막지 못한 셋 → 센 숫자 → 잘한 것 → 할 일 표.
import script from './lead-postmortem.script.js'
import { arrive, arrow, box, color, dot, layer, text } from '../draw.js'
import { card, lecture, table } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['"누가', '그랬어요?"'],
  cues: (w) => ({
    ten: w('hide', '십 분'),
    hour: w('hide', '한 시간'),
    not: w('turn', '누가'),
    what: w('turn', '무엇이'),
    s1: w('sys', '리뷰가'),
    s2: w('sys', '검사가'),
    s3: w('sys', '되돌리는'),
    fix: w('sys', '이 셋은'),
    n1: w('num', '사십이'),
    n2: w('num', '삼천이백'),
    g1: w('good', '오 분'),
    g2: w('good', '바로'),
    own: w('act', '담당과'),
  }),
  rules: [
    ['무엇이', '묻는 말은', '무엇이 못 막았나', '리뷰 · 검사 · 되돌리기'],
    ['담당을', '남길 것은', '센 숫자와 담당', '언제까지, 누가'],
  ],
  turn: 'turn',
  hard: 'hide',
  poster: (q) => q.fix + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'hide', () => {
      layer(ctx, { alpha: arrive(t, 0.6) }, () =>
        card(ctx, { x: 120, y: 470, w: 620, h: 200 }, '"누가 그랬어요?"', '', { size: 60, tone: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, 2.4) }, () =>
        card(ctx, { x: 790, y: 560, w: 380, h: 200 }, '"…"', '', { size: 80, tone: color.gray }),
      )
    })
    S('hide', 'turn', () =>
      [
        ['말할 수 있을 때', 10, '10분', q.ten, color.sky],
        ['혼날 걸 알 때', 60, '1시간', q.hour, color.warn],
      ].forEach(([s, m, v, at, c], i) => {
        const y = 260 + i * 240
        text(ctx, s, 200, y + 80, { size: 52, weight: 800 })
        box(ctx, { x: 660, y, w: m * 15 * on(at, 0.9), h: 130, r: 18 }, { fill: c })
        layer(ctx, { alpha: arrive(t, at + 0.6) }, () =>
          text(ctx, v, 690 + m * 15, y + 85, { size: 64, weight: 800, fill: c }),
        )
      }),
    )
    S('turn', 'sys', () => {
      layer(ctx, { alpha: arrive(t, q.not) * (1 - on(q.what) * 0.7) }, () =>
        card(ctx, { x: 170, y: 340, w: 700, h: 230 }, '누가 그랬나', '', { size: 72, tone: color.gray }),
      )
      arrow(ctx, [890, 455], [1030, 455], on(q.what), { width: 11 })
      layer(ctx, { alpha: arrive(t, q.what) }, () =>
        card(ctx, { x: 1050, y: 340, w: 700, h: 230 }, '무엇이 못 막았나', '', { size: 72 }),
      )
    })
    S('sys', 'num', () => {
      dot(ctx, 170, 460, 40, color.warn)
      text(ctx, '실수', 170, 570, { size: 48, weight: 800, align: 'center' })
      ;[
        ['리뷰', '못 봤음', q.s1],
        ['검사', '없었음', q.s2],
        ['되돌리기', '버튼 없음', q.s3],
      ].forEach(([h, s, at], i) => {
        const ok = t > q.fix + i * 0.2
        arrow(ctx, [230 + i * 500, 460], [330 + i * 500, 460], on(at), {
          width: 11,
          stroke: ok ? color.sky : color.warn,
        })
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 345 + i * 500, y: 350, w: 370, h: 220 }, h, ok ? '고칠 수 있음' : s, {
            size: 60,
            tone: ok ? color.sky : color.warn,
            fill: ok ? color.skySoft : color.warnSoft,
          }),
        )
      })
    })
    S('num', 'good', () =>
      [
        ['꽤 오래', '42분', q.n1],
        ['많이', '3,200건', q.n2],
      ].forEach(([a, b, at], i) => {
        const y = 240 + i * 270
        layer(ctx, { alpha: arrive(t, at - 0.9) * (1 - on(at) * 0.6) }, () =>
          card(ctx, { x: 260, y, w: 520, h: 200 }, a, '', { size: 64, tone: color.gray }),
        )
        arrow(ctx, [800, y + 100], [960, y + 100], on(at), { width: 11 })
        layer(ctx, { alpha: arrive(t, at) }, () => card(ctx, { x: 980, y, w: 680, h: 200 }, b, '', { size: 96 }))
      }),
    )
    S('good', 'act', () =>
      [
        ['5분 만에 알아챔', q.g1],
        ['바로 연락함', q.g2],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 200 + i * 790, y: 340, w: 730, h: 230 }, s, '잘한 것', { size: 66, fill: color.skySoft }),
        ),
      ),
    )
    S('act', 'end', () => {
      const o = t > q.own
      table(ctx, t, {
        x: 260,
        y: 270,
        cols: [760, 330, 310],
        head: ['할 일', '담당', '언제까지'],
        rows: [
          ['배포 전 검사 한 단계 더하기', o ? '최유나' : '', o ? '금요일' : ''],
          ['되돌리기 버튼 만들기', o ? '박지훈' : '', o ? '다음 주 수' : ''],
        ],
        at: q._act + 0.2,
        size: 48,
        rh: 110,
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.6 },
    { kind: 'tick', at: q.ten },
    { kind: 'low', at: q.hour },
    { kind: 'chime', at: q.what },
    { kind: 'tick', at: q.s1 },
    { kind: 'tick', at: q.s2, up: 1 },
    { kind: 'tick', at: q.s3, up: 2 },
    { kind: 'chime', at: q.fix },
    { kind: 'pop', at: q.n1 },
    { kind: 'pop', at: q.n2, up: 1 },
    { kind: 'pop', at: q.g1 },
    { kind: 'pop', at: q.g2, up: 1 },
    { kind: 'chime', at: q.own, soft: true },
  ],
})
