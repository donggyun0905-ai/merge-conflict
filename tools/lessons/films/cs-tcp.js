// 교육 영상 "TCP 와 UDP" 의 그림: 보내는 쪽과 받는 쪽이 양끝에 남고, 조각이 오가요. 번호 → 사라짐 → 다시 보냄 → 속도 → 인사 → 다시 쓰기 → UDP.
import script from './cs-tcp.script.js'
import { arrive, arrow, box, chip, clamp, color, layer, mix, note, text } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const ends = (ctx, a = '보내는 쪽', b = '받는 쪽') => {
  card(ctx, { x: 90, y: 350, w: 320, h: 200 }, a, '', { size: 48, tone: color.ink })
  card(ctx, { x: 1510, y: 350, w: 320, h: 200 }, b, '', { size: 48, tone: color.ink })
}
/** One numbered piece on its way from left (p = 0) to right (p = 1); `lost` stops half way. */
const piece = (ctx, s, p, y, { tone = color.sky, lost = false } = {}) => {
  if (p <= 0 || (p >= 1 && !lost)) return
  const q = lost ? Math.min(p, 0.5) : p
  const x = mix(440, 1400, q)
  layer(ctx, { alpha: lost && p > 0.5 ? 1 - (p - 0.5) * 2 : 1 }, () => {
    box(ctx, { x, y: y - 42, w: 84, h: 84, r: 16 }, { fill: lost && p > 0.42 ? color.warn : tone })
    text(ctx, s, x + 42, y + 18, { size: 50, weight: 800, align: 'center', fill: color.white })
  })
}
const got = (ctx, list, y = 640) =>
  [1, 2, 3, 4].forEach((n, i) => {
    const here = list.includes(n)
    box(
      ctx,
      { x: 1470 + i * 100, y, w: 84, h: 84, r: 16 },
      {
        fill: here ? color.skySoft : color.white,
        stroke: here ? color.sky : color.warn,
        width: 5,
        ...(here ? {} : { dash: [12, 10] }),
      },
    )
    if (here) text(ctx, String(n), 1512 + i * 100, y + 60, { size: 50, weight: 800, align: 'center' })
  })

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['수백 조각 중에', '하나가 사라지면?'],
  cues: (w) => ({
    gone: w('ask', '하나가'),
    label: w('num', '번호를'),
    ack: w('num', '여기까지'),
    miss: w('lost', '삼 번이 안'),
    resend: w('lost', '삼 번만'),
    order: w('lost', '순서도'),
    recv: w('speed', '받는'),
    road: w('speed', '길이'),
    trip: w('hello', '한 번 다녀오는'),
    total: w('hello', '정하느라'),
    again: w('reuse', '다시'),
    pool: w('reuse', '커넥션'),
    just: w('udp', '그냥'),
    late: w('udp', '지나간'),
  }),
  rules: [
    ['빠지면', '빠지면 안 되면', 'TCP', '웹 · 결제 · 파일 · DB'],
    ['늦으면', '늦으면 소용없으면', 'UDP', '통화 · 게임 · DNS'],
    ['연결은', '맺은 연결은', '다시 쓰기', '커넥션 풀'],
  ],
  turn: 'lost',
  hard: 'hello',
  poster: (q) => q.resend + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'num', () => {
      for (let i = 0; i < 24; i++) {
        const lost = i === 13
        const gone = lost ? on(q.gone) : 0
        layer(ctx, { alpha: arrive(t, 0.6 + i * 0.03) }, () =>
          box(
            ctx,
            { x: 130 + (i % 8) * 122, y: 470 + Math.floor(i / 8) * 122, w: 106, h: 106, r: 16 },
            {
              fill: gone > 0.5 ? color.white : color.skyMid,
              stroke: gone > 0.5 ? color.warn : color.skyMid,
              width: 6,
              ...(gone > 0.5 ? { dash: [14, 10] } : {}),
            },
          ),
        )
      }
    })
    S('num', 'speed', () => {
      ends(ctx)
      const lost = t > q._lost
      ;[1, 2, 3, 4].forEach((n, i) =>
        piece(ctx, String(n), clamp((t - q.label - i * 0.45) / 1.3), 450, { lost: n === 3 }),
      )
      piece(ctx, '3', clamp((t - q.resend) / 1.1), 450)
      const base = [1, 2, 4].filter((n) => t > q.label + (n - 1) * 0.45 + 1.2)
      got(ctx, t > q.resend + 1.1 ? [1, 2, 3, 4] : base)
      layer(ctx, { alpha: on(q.ack) * (1 - on(q.resend)) }, () => {
        arrow(ctx, [1480, 590], [430, 590], 1, { width: 8, stroke: color.gray, dash: [18, 14] })
        text(ctx, '2번까지 받았어요', 950, 650, {
          size: 44,
          weight: 800,
          align: 'center',
          fill: lost ? color.warn : color.gray,
        })
      })
    })
    note(ctx, t, '3번만 다시 보내기', q.resend, q.order, { y: 810, fill: color.warn, size: 48 })
    note(ctx, t, '번호대로 맞춰서 1 2 3 4', q.order, q._speed, { y: 810, fill: color.sky, size: 48 })
    S('speed', 'hello', () =>
      [
        ['받는 쪽이 벅차면', '천천히', q.recv],
        ['길이 막히면', '천천히', q.road],
      ].forEach(([a, b, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 200 + i * 290
          card(ctx, { x: 200, y, w: 660, h: 220 }, a, ['흐름 제어', '혼잡 제어'][i], { size: 56, tone: color.ink })
          // Eight pieces close together and quick, then four far apart and slow.
          const [n, v] = t < at + 0.8 ? [8, 380] : [4, 110]
          for (let k = 0; k < n; k++)
            box(
              ctx,
              { x: 960 + ((k * (800 / n) + t * v) % 800), y: y + 78, w: 64, h: 64, r: 14 },
              { fill: n === 8 ? color.warn : color.sky },
            )
          text(ctx, b, 1360, y + 205, { size: 40, weight: 800, align: 'center', fill: color.gray })
        }),
      ),
    )
    S('hello', 'udp', () => {
      const reuse = t > q._reuse
      ends(ctx, '앱', '서버')
      const hi = q._hello + 0.3
      if (!reuse) {
        ;[
          ['인사 (TCP)', q.trip, 300],
          ['열쇠 정하기 (HTTPS)', q.trip + 1.2, 470],
        ].forEach(([s, at, y]) => {
          arrow(ctx, [440, y], [1480, y], on(at, 0.5), { width: 9 })
          arrow(ctx, [1480, y + 60], [440, y + 60], on(at + 0.5, 0.5), { width: 9, stroke: color.gray })
          layer(ctx, { alpha: on(at) }, () =>
            text(ctx, `${s} · 50ms`, 960, y - 24, { size: 42, weight: 800, align: 'center' }),
          )
        })
        layer(ctx, { alpha: t > hi ? on(q.total) : 0 }, () =>
          chip(ctx, '데이터는 아직 0글자, 100ms', 960, 700, { size: 50, fill: color.warn }),
        )
      } else {
        box(ctx, { x: 420, y: 420, w: 1080, h: 60, r: 30 }, { fill: color.skySoft, stroke: color.sky, width: 6 })
        text(ctx, '맺어 둔 연결', 960, 390, { size: 42, weight: 800, align: 'center', fill: color.sky })
        for (let k = 0; k < 5; k++) {
          const p = ((t - q.again) / 1.6 + k / 5) % 1
          if (t > q.again) box(ctx, { x: mix(430, 1430, p), y: 428, w: 60, h: 44, r: 12 }, { fill: color.sky })
        }
        layer(ctx, { alpha: on(q.pool) }, () => {
          const s = { x: 330, w: 1100, left: 330, h: 70 }
          bar(ctx, { ...s, y: 620, name: '새로 맺기', p: 0.9, value: '150ms', tone: color.warn })
          bar(ctx, { ...s, y: 720, name: '다시 쓰기', p: 0.3, value: '50ms' })
        })
      }
    })
    S('udp', 'end', () => {
      ends(ctx, '카메라', '상대 화면')
      for (let k = 0; k < 18; k++) {
        const at = q.just + k * 0.42
        piece(ctx, String(k + 1), clamp((t - at) / 1.1), 450, { lost: k === 3 })
      }
    })
    note(ctx, t, '4번은 그냥 넘어가요. 지금 화면이 더 중요하니까', q.late, q._end - 0.3, {
      y: 760,
      fill: color.ink,
      size: 46,
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.gone },
    { kind: 'tick', at: q.label },
    { kind: 'tick', at: q.label + 0.45, up: 1 },
    { kind: 'low', at: q.label + 1.6 },
    { kind: 'low', at: q.miss },
    { kind: 'slide', at: q.resend },
    { kind: 'chime', at: q.order },
    { kind: 'pop', at: q.recv },
    { kind: 'pop', at: q.road, up: 1 },
    { kind: 'slide', at: q.trip },
    { kind: 'slide', at: q.trip + 1.2 },
    { kind: 'thud', at: q.total },
    { kind: 'chime', at: q.again },
    { kind: 'tick', at: q.just },
    { kind: 'pop', at: q.late },
  ],
})
