// 면접 12 "TCP 와 HTTP" 의 그림: 위아래 층 → 말과 배달 → 세 번 인사 → 사라지면 다시 → UDP → 이어 쓰기 → HTTP/3.
import script from './iv-tcp-http.script.js'
import { MONO, arrive, arrow, box, chip, clamp, color, layer, mix, note, popIn, text } from '../draw.js'
import { interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '오태식 · 인프라',
  question: ['TCP 와 HTTP 의', '차이는요?'],
  rail: [
    ['http', '층 나누기'],
    ['shake', '어떻게 지키나'],
    ['udp', 'UDP 와 비교'],
    ['keep', '빠르게 하는 법'],
  ],
  bones: [
    ['무슨', 'HTTP', '무슨 말을 할지'],
    ['어떻게', 'TCP', '어떻게 배달할지'],
  ],
  turn: 'udp',
  cues: (w) => ({
    ask: w('http', '이 주소'),
    reply: w('http', '여기'),
    inorder: w('tcp', '순서대로'),
    s1: w('shake', '들려요?'),
    s2: w('shake', '들려요, 내'),
    s3: w('shake', '내 말은요? ') + 0.5,
    drop: w('lost', '사라지면'),
    resend: w('lost', '다시'),
    none: w('udp', '인사도'),
    call: w('udp', '화상'),
    one: w('keep', '한 번'),
    on3: w('three', '유디피'),
    quic: w('three', '퀵이'),
    free: w('three', '나머지는'),
  }),
  body(ctx, t, q, { on, S }) {
    const ends = () => {
      ;['브라우저', '서버'].forEach((s, i) => {
        box(
          ctx,
          { x: 150 + i * 1320, y: 210, w: 300, h: 520, r: 28 },
          { fill: color.white, stroke: color.ink, width: 5, shadow: true },
        )
        text(ctx, s, 300 + i * 1320, 290, { size: 46, weight: 800, align: 'center' })
      })
    }
    // One message across the gap; `p` is how far, `fade` where it is lost.
    const send = (y, s, at, back, { tone = color.sky, lost = 0, len = 0.8, size = 40 } = {}) => {
      if (t < at) return
      const p = clamp((t - at) / len)
      const stop = lost ? Math.min(p, lost) : p
      const [a, b] = back ? [1460, 460] : [460, 1460]
      arrow(ctx, [a, y], [mix(a, b, Math.max(0.12, stop)), y], 1, {
        stroke: tone,
        width: 8,
        dash: lost ? [20, 14] : undefined,
      })
      layer(ctx, { alpha: clamp(p * 3) }, () =>
        text(ctx, s, 960, y - 24, { size, weight: 800, align: 'center', fill: tone }),
      )
    }
    S('http', 'shake', () => {
      ends()
      ;[
        ['HTTP', q._http + 0.1, 330, color.sky],
        ['TCP', q._tcp + 0.1, 560, color.ink],
      ].forEach(([s, at, y, tone]) =>
        [0, 1].forEach((i) =>
          layer(ctx, { alpha: arrive(t, at) }, () => {
            box(ctx, { x: 175 + i * 1320, y, w: 250, h: 130, r: 20 }, { fill: tone })
            text(ctx, s, 300 + i * 1320, y + 82, { size: 48, weight: 800, align: 'center', fill: color.white })
          }),
        ),
      )
      send(380, 'GET /menu  이 주소 주세요', q.ask, false)
      send(470, '200 OK  여기 있어요', q.reply, true)
      if (t > q._tcp)
        for (let i = 0; i < 4; i++) {
          const p = on(q.inorder - 0.4 + i * 0.2, 1)
          layer(ctx, { alpha: clamp(p * 4) }, () => {
            const x = mix(500, 1330 - i * 110, p)
            box(ctx, { x, y: 590, w: 88, h: 80, r: 14 }, { fill: color.ink })
            text(ctx, `${i + 1}`, x + 44, 645, {
              size: 44,
              font: MONO,
              weight: 700,
              align: 'center',
              fill: color.white,
            })
          })
        }
    })
    S('shake', 'lost', () => {
      ends()
      send(370, '들려요?   (SYN)', q.s1, false, { size: 46 })
      send(500, '들려요. 내 말은요?   (SYN · ACK)', q.s2, true, { size: 46 })
      send(630, '들려요   (ACK)', q.s3, false, { size: 46 })
    })
    S('lost', 'udp', () => {
      ends()
      send(360, '1번', q._lost + 0.1, false, { len: 0.5, size: 44 })
      send(480, '2번', q.drop - 0.3, false, { lost: 0.55, tone: color.warn, len: 0.7, size: 44 })
      popIn(ctx, t, q.drop + 0.4, 1130, 480, () => chip(ctx, '사라짐', 1130, 480, { size: 42, fill: color.warn }))
      send(620, '답이 없으니 2번 다시', q.resend, false, { size: 44 })
    })
    S('udp', 'keep', () => {
      const line = (c, x, y, w, marks) =>
        marks.forEach((s, i) => {
          const at = x + w / 2 + (i - 2) * 105
          box(
            c,
            { x: at - 44, y: y + 70, w: 88, h: 88, r: 14 },
            {
              fill: s ? color.sky : color.white,
              stroke: s ? color.sky : color.warn,
              width: 4,
              dash: s ? undefined : [10, 8],
            },
          )
          if (s) text(c, `${s}`, at, y + 130, { size: 44, font: MONO, weight: 700, align: 'center', fill: color.white })
        })
      ways(ctx, t, [
        {
          at: q._udp - 0.1,
          head: 'TCP',
          plus: '빠짐없이, 순서대로',
          minus: '인사하고 확인하느라 느려요',
          draw: (c, x, y, w) => line(c, x, y, w, [1, 2, 3, 4, 5]),
        },
        {
          at: q._udp + 0.3,
          head: 'UDP',
          lit: 1,
          plus: '빨라서 화상 통화에',
          plusAt: q.call,
          minus: '빠져도 다시 안 보내요',
          minusAt: q.none,
          draw: (c, x, y, w) => line(c, x, y, w, [1, 2, 0, 4, 5]),
        },
      ])
    })
    S('keep', 'three', () => {
      ends()
      send(340, '인사', q._keep + 0.2, false, { len: 0.4, tone: color.gray })
      ;['요청 1', '요청 2', '요청 3'].forEach((s, i) => send(460 + i * 110, s, q.one + i * 0.5, false, { len: 0.5 }))
      layer(ctx, { alpha: on(q.one + 1.6) }, () =>
        chip(ctx, '한 번 연 길을 이어서 쓰기', 960, 800, { size: 46, fill: color.sky }),
      )
    })
    S('three', null, () => {
      const stack = (x, items, at) =>
        items.forEach(([s, tone, a], i) =>
          layer(ctx, { alpha: arrive(t, a ?? at + i * 0.15) }, () => {
            box(ctx, { x, y: 250 + i * 145, w: 560, h: 125, r: 22 }, { fill: tone })
            text(ctx, s, x + 280, 330 + i * 145, { size: 50, weight: 800, align: 'center', fill: color.white })
          }),
        )
      text(ctx, '지금까지', 560, 225, { size: 38, weight: 700, align: 'center', fill: color.gray })
      text(ctx, 'HTTP/3', 1360, 225, { size: 38, weight: 700, align: 'center', fill: color.gray })
      stack(
        280,
        [
          ['HTTP/1.1 · HTTP/2', color.sky],
          ['TLS', color.gray],
          ['TCP', color.ink],
        ],
        q._three,
      )
      stack(
        1080,
        [
          ['HTTP/3', color.sky],
          ['QUIC', color.warn, q.quic],
          ['UDP', color.ink, q.on3],
        ],
        q._three + 0.4,
      )
    })
    note(ctx, t, '하나가 늦어도 나머지는 안 기다려요', q.free, q._end - 0.25, { y: 800, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.ask },
    { kind: 'slide', at: q.reply },
    { kind: 'chime', at: q.inorder + 1, soft: true },
    { kind: 'tick', at: q.s1 },
    { kind: 'tick', at: q.s2, up: 2 },
    { kind: 'tick', at: q.s3, up: 4 },
    { kind: 'thud', at: q.drop + 0.4 },
    { kind: 'chime', at: q.resend + 0.6 },
    { kind: 'low', at: q.none },
    { kind: 'pop', at: q.one },
    { kind: 'pop', at: q.one + 0.5, up: 1 },
    { kind: 'pop', at: q.one + 1, up: 2 },
    { kind: 'pop', at: q.on3 },
    { kind: 'chime', at: q.quic },
  ],
})
