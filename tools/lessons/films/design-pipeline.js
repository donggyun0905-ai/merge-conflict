// 교육 영상 "로그에서 대시보드까지" 의 그림: 갈림길 하나가 칸을 더하며 자라요. 받기 → 원본 → 빠른 길 · 정확한 길 → 다시 만들기 → 빠른 길 접기.
import script from './design-pipeline.script.js'
import { arrive, arrow, box, chip, clamp, color, dot, layer, mix, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const flow = (ctx, t, from, a, b, { every = 0.3, tone = color.sky } = {}) => {
  for (let s = from; s < t; s += every) {
    const p = clamp((t - s) / 0.7)
    if (p < 1) dot(ctx, mix(a[0], b[0], p), mix(a[1], b[1], p), 12, tone)
  }
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['클릭을 모아서', '아침 대시보드로'],
  cues: (w) => ({
    fork: w('when', '둘로'),
    recv: w('raw', '카프카로'),
    keep: w('raw', '원본은'),
    day: w('raw', '날짜마다'),
    alert: w('fast', '오류'),
    dawn: w('slow', '새벽에'),
    dup: w('slow', '겹친'),
    check: w('slow', '검사를'),
    wrong: w('bug', '틀린'),
    redo: w('bug', '두 달을'),
    morning: w('need', '아침이면'),
    drop: w('need', '빠른'),
  }),
  rules: [
    ['원본은', '원본은 그대로', '다시 돌려도 같게', '날짜 폴더를 통째로 덮어쓰기'],
    ['빠른', '빠른 길은', '꼭 필요할 때만', '행동이 달라질 때'],
  ],
  turn: 'raw',
  hard: 'bug',
  poster: (q) => q.check + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'when', () =>
      [
        ['대시보드', '아침 9시', 0.9, color.sky],
        ['장애 알림', '1분 안에', 2.8, color.warn],
      ].forEach(([a, b, at, tone], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 120 + i * 550, y: 490, w: 500, h: 220 }, a, b, {
            size: 60,
            tone,
            fill: i ? color.warnSoft : color.white,
          }),
        ),
      ),
    )
    S('when', 'raw', () => {
      card(ctx, { x: 200, y: 370, w: 400, h: 200 }, '클릭', '', { size: 64, tone: color.ink })
      ;[
        ['1분', '빠르게', 210, color.warn],
        ['하루', '정확하게', 560, color.sky],
      ].forEach(([a, b, y, tone], i) => {
        arrow(ctx, [620, 470], [1180, y + 100], on(q.fork + i * 0.3, 0.6), { width: 12, stroke: tone })
        layer(ctx, { alpha: arrive(t, q.fork + 0.4 + i * 0.3) }, () =>
          card(ctx, { x: 1200, y, w: 480, h: 200 }, a, b, { size: 70, tone }),
        )
      })
    })
    S('raw', 'end', () => {
      const bug = t > q._bug
      const need = t > q._need
      const off = need ? on(q.drop) : 0
      const dim = bug && !need ? 0.35 : 1
      const c = (at, r, a, b, o) => layer(ctx, { alpha: arrive(t, at) }, () => card(ctx, r, a, b, { size: 46, ...o }))
      c(q._raw, { x: 80, y: 380, w: 250, h: 160 }, '클릭', '', { tone: color.ink })
      c(q.recv, { x: 430, y: 380, w: 280, h: 160 }, 'Kafka', '', {})
      arrow(ctx, [340, 460], [420, 460], on(q.recv), { width: 8 })
      flow(ctx, t, q.recv, [340, 460], [420, 460])
      // The kept original: a folder a day.
      layer(ctx, { alpha: arrive(t, q.keep) }, () => {
        arrow(ctx, [570, 550], [570, 610], 1, { width: 8 })
        box(
          ctx,
          { x: 390, y: 620, w: 760, h: 170, r: 24 },
          {
            fill: color.white,
            stroke: bug && !need ? color.sky : color.ink,
            width: bug && !need ? 9 : 6,
            shadow: true,
          },
        )
        chip(ctx, '원본 (그대로)', 540, 620, { size: 34 })
        for (let i = 0; i < 7; i++)
          layer(ctx, { alpha: arrive(t, q.day + i * 0.08) }, () => {
            const hot = bug && !need && t > q.redo + i * 0.15
            box(ctx, { x: 420 + i * 102, y: 675, w: 88, h: 84, r: 12 }, { fill: hot ? color.sky : color.skySoft })
            text(ctx, `${i + 1}일`, 464 + i * 102, 730, {
              size: 32,
              weight: 800,
              align: 'center',
              fill: hot ? color.white : color.ink,
            })
          })
      })
      // The quick way.
      layer(ctx, { alpha: arrive(t, q._fast) * dim * (1 - off * 0.8) }, () => {
        arrow(ctx, [720, 420], [860, 270], 1, { width: 8, stroke: color.warn })
        card(ctx, { x: 870, y: 170, w: 370, h: 160 }, '오류 수 세기', '1분마다', { size: 44, tone: color.warn })
        arrow(ctx, [1250, 250], [1400, 250], on(q.alert), { width: 8, stroke: color.warn })
        layer(ctx, { alpha: on(q.alert) }, () =>
          card(ctx, { x: 1410, y: 170, w: 380, h: 160 }, '알림', '', {
            size: 50,
            tone: color.warn,
            fill: color.warnSoft,
          }),
        )
      })
      // The exact way.
      layer(ctx, { alpha: arrive(t, q.dawn) }, () => {
        arrow(ctx, [1160, 705], [1250, 705], 1, { width: 8 })
        const s =
          bug && !need
            ? t > q.redo
              ? '고친 코드로 다시'
              : '틀린 코드'
            : t > q.check
              ? '검사 통과'
              : t > q.dup
                ? '겹친 것 지우기'
                : '새벽 배치'
        const bad = bug && !need && t < q.redo
        card(ctx, { x: 1260, y: 620, w: 530, h: 170 }, s, '새벽 배치', {
          size: 46,
          tone: bad ? color.warn : color.sky,
          fill: bad ? color.warnSoft : color.white,
        })
        layer(ctx, { alpha: on(q.check) }, () => {
          arrow(ctx, [1525, 610], [1525, 555], 1, { width: 8 })
          const wrong = bug && !need && t > q.wrong && t < q.redo + 1.2
          card(ctx, { x: 1260, y: 400, w: 530, h: 145 }, wrong ? '대시보드: 틀린 두 달' : '대시보드', '', {
            size: 48,
            tone: wrong ? color.warn : color.ink,
            fill: wrong ? color.warnSoft : color.skySoft,
          })
        })
      })
      if (off) layer(ctx, { alpha: off }, () => chip(ctx, '없어도 됨', 1330, 250, { size: 50, fill: color.gray }))
    })
    note(ctx, t, '원본이 있으면 다시 만들 수 있어요', q.redo, q._need, { y: 870, fill: color.sky, size: 42 })
    note(ctx, t, '모두가 아침이면 된다면', q.morning, q._end - 0.3, { y: 870, fill: color.ink, size: 42 })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.9 },
    { kind: 'low', at: 2.8 },
    { kind: 'slide', at: q.fork },
    { kind: 'pop', at: q.recv },
    { kind: 'pop', at: q.keep, up: 1 },
    { kind: 'tick', at: q.day },
    { kind: 'low', at: q.alert },
    { kind: 'pop', at: q.dawn },
    { kind: 'chime', at: q.check },
    { kind: 'thud', at: q.wrong },
    { kind: 'chime', at: q.redo + 1.2 },
    { kind: 'slide', at: q.drop },
  ],
})
