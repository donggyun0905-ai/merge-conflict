// 교육 영상 "Kafka 보존 기간" 의 그림: 읽어도 안 지워짐 → 시간이 지우기 → 곱셈 → 너무 짧은 기간 → 가장 늦게 읽는 사람.
import script from './kafka-retention.script.js'
import { arrive, box, chip, color, dot, layer, note, terminal, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '서지윤 · 스트리밍 담당',
  title: ['다 읽어 갔는데', '왜 안 줄어들까요?'],
  cues: (w) => ({
    read: w('stay', '읽었다고'),
    team: w('stay', '다른 팀이'),
    cut: w('time', '오래된'),
    day: w('math', '하루에'),
    by: w('math', '며칠을'),
    night: w('short', '밤에만'),
    lost: w('short', '사라져요'),
    slow: w('slow', '가장 늦게'),
    spare: w('slow', '여유를'),
    grp: w('del', '읽는 그룹이'),
    gone: w('del', '안 돌아와요'),
  }),
  rules: [
    ['읽은 게', '지우는 건', '읽음이 아니라 시간', '디스크 = 하루 양 × 두는 날'],
    ['가장 늦게', '기간은', '가장 늦게 읽는 사람 + 여유', 'retention.ms 를 토픽마다'],
  ],
  turn: 'stay',
  hard: 'short',
  poster: (q) => q.spare + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'stay', () => {
      text(ctx, '디스크', 130, 500, { size: 46, weight: 700, fill: color.gray })
      box(ctx, { x: 130, y: 530, w: 960, h: 130, r: 24 }, { fill: color.white, stroke: color.ink, width: 6 })
      box(ctx, { x: 142, y: 542, w: 936 * (0.7 + 0.28 * on(0.8, 2)), h: 106, r: 16 }, { fill: color.warn })
      text(ctx, `${Math.round(70 + 28 * on(0.8, 2))}%`, 1090, 760, {
        size: 96,
        weight: 800,
        align: 'right',
        fill: color.warn,
      })
    })
    S('stay', 'math', () => {
      const cut = on(q.cut, 1)
      const X = (i) => 150 + i * 163
      Array.from({ length: 10 }, (_, i) => {
        const old = i < 3 ? cut : 0
        layer(ctx, { alpha: 1 - old * 0.85 }, () => {
          box(
            ctx,
            { x: X(i), y: 380 + old * 40, w: 148, h: 150, r: 16 },
            {
              fill: t > q._time && i < 3 ? color.warnSoft : color.skySoft,
              stroke: t > q._time && i < 3 ? color.warn : color.sky,
              width: 5,
            },
          )
          text(ctx, String(i), X(i) + 74, 476 + old * 40, { size: 56, weight: 800, align: 'center' })
        })
      })
      if (t < q._time) {
        const p = on(q._stay + 0.2, 2)
        chip(ctx, '분석팀', X(0) + 74 + p * 1467, 270, { size: 40, fill: color.ink })
        if (p >= 1) text(ctx, '다 읽어도 그대로', 960, 660, { size: 52, weight: 700, align: 'center', fill: color.ink })
        layer(ctx, { alpha: arrive(t, q.team) }, () =>
          chip(ctx, '추천팀도 읽는 중', X(3) + 74, 780, { size: 42, fill: color.sky }),
        )
      } else {
        layer(ctx, { alpha: arrive(t, q._time) }, () => {
          box(ctx, { x: X(3) - 13, y: 250, w: 10, h: 380, r: 5 }, { fill: color.warn })
          chip(ctx, '보존 기간', X(3) + 130, 230, { size: 42, fill: color.warn })
          text(ctx, '오래된 쪽', X(0), 650, { size: 42, weight: 700, fill: color.gray })
          text(ctx, '새 메시지', X(9) + 148, 650, { size: 42, weight: 700, align: 'right', fill: color.gray })
        })
      }
    })
    S('math', 'short', () => {
      ;[
        ['40GB', '하루에 오는 양', q.day],
        ['7일', '두는 날', q.by],
        ['280GB', '디스크', q.by + 1],
      ].forEach(([h, s, at], i) => {
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x: 110 + i * 600, y: 330, w: 480, h: 260 }, h, s, {
            size: 96,
            tone: i === 2 ? color.ink : color.sky,
          })
          if (i) text(ctx, i === 1 ? '×' : '=', 650 + (i - 1) * 600, 495, { size: 100, weight: 800, align: 'center' })
        })
      })
    })
    S('short', 'del', () => {
      const s = t > q._slow
      const x0 = 200
      const hour = 1500 / 30
      box(ctx, { x: x0, y: 600, w: 1500, h: 10, r: 5 }, { fill: color.ink })
      ;[
        ['메시지 도착', 0],
        ['밤 배치가 읽음', 20],
      ].forEach(([n, h], i) =>
        layer(ctx, { alpha: arrive(t, i ? (s ? -9 : q.night) : q._short) }, () => {
          dot(ctx, x0 + h * hour, 605, 26, i ? color.sky : color.ink)
          text(ctx, n, x0 + h * hour + (i ? 0 : -20), 690, { size: 44, weight: 700, align: i ? 'center' : 'left' })
        }),
      )
      const keep = s ? 20 * on(q.slow, 0.8) + 7 * on(q.spare, 0.6) : 12 * on(q._short + 0.2)
      box(
        ctx,
        { x: x0, y: 380, w: Math.max(20, Math.max(keep, s ? 12 : 0) * hour), h: 130, r: 18 },
        { fill: s ? color.sky : color.warnSoft, stroke: s ? color.sky : color.warn, width: 5 },
      )
      text(ctx, s ? '보존 기간: 넉넉히 하루 넘게' : '보존 12시간', x0 + 40, 462, {
        size: 46,
        weight: 800,
        fill: s ? color.white : color.ink,
      })
      if (!s)
        layer(ctx, { alpha: arrive(t, q.lost) }, () =>
          chip(ctx, '이미 없음', x0 + 20 * hour, 445, { size: 50, fill: color.warn }),
        )
    })
    note(ctx, t, '가장 늦게 읽는 때 + 여유', q.spare, q._del, { y: 820, fill: color.sky, size: 50 })
    S('del', 'end', () => {
      terminal(ctx, t, {
        x: 260,
        y: 230,
        w: 1400,
        size: 44,
        rows: [
          { cmd: 'kafka-consumer-groups.sh --describe --all-groups', at: q.grp - 0.6 },
          { out: '그룹          토픽           밀림', at: q.grp + 0.6 },
          { out: 'recommend    clicks         0', at: q.grp + 0.7 },
          { out: 'settle       orders         12', at: q.grp + 0.8 },
        ],
      })
      layer(ctx, { alpha: arrive(t, q.gone) }, () =>
        chip(ctx, 'clicks.debug: 읽는 그룹 없음, 지워도 돼요', 960, 720, { size: 48, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.6 },
    { kind: 'slide', at: q._stay + 0.2 },
    { kind: 'pop', at: q.team },
    { kind: 'slide', at: q.cut },
    { kind: 'pop', at: q.day },
    { kind: 'pop', at: q.by, up: 1 },
    { kind: 'thud', at: q.by + 1 },
    { kind: 'thud', at: q.lost },
    { kind: 'chime', at: q.spare },
    { kind: 'tick', at: q.grp },
    { kind: 'pop', at: q.gone },
  ],
})
