// 교육 영상 "HTTP · API: 요청과 응답" 의 그림. 왼쪽 앱, 오른쪽 서버, 그 사이를 요청과 응답이 오가요.
// 요청 (메서드 + 주소) → 응답 (상태 코드 + 본문) → 200 · 400 · 500 번대 → curl 로 404 → 고치고 jq.
import script from './linux-http.script.js'
import {
  MONO,
  arrow,
  box,
  chip,
  color,
  hexMix,
  layer,
  mix,
  note,
  place,
  pop,
  rules,
  teacher,
  terminal,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  park: 'src/assets/sprites/park-neutral.webp',
  parkSmile: 'src/assets/sprites/park-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    tap: w('send', '버스'),
    go: w('send', '앱이 서버로'),
    parts: c.from('parts') - 0.3,
    what: w('parts', '무엇을'),
    where: w('parts', '어디로'),
    method: c.from('method'),
    post: w('method', '포스트'),
    query: c.from('query'),
    mine: w('query', '이 정류장'),
    reply: c.from('reply') - 0.3,
    status: w('reply', '맨 앞에는'),
    body: w('reply', '그 아래'),
    codes: c.from('codes') - 0.3,
    c200: w('codes', '이백'),
    c400: w('codes', '사백'),
    c500: w('codes', '오백'),
    curl: c.from('curl') - 0.3,
    flag: w('curl', '대시'),
    got: w('curl', '상태'),
    four: c.from('four'),
    look: w('four', '내가 쓴'),
    wrong: w('four', '정류장'),
    jq: c.from('jq') - 0.3,
    pipe: w('jq', '제이큐'),
    out: w('jq', '필요한'),
    bye: c.from('end') - 0.4,
    r4: c.from('end') + 0.6,
    r5: w('end', '오면'),
    total: c.total,
  }
}

const APP = { x: 90, y: 250, w: 400, h: 560 }
const API = { x: 1430, y: 250, w: 400, h: 560 }

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── 1. The app asks, the server answers ──
  const talk = 1 - on(q.codes, 0.5)
  if (talk > 0)
    layer(ctx, { alpha: talk }, () => {
      place(ctx, APP, '맑은 출근길 앱')
      const tapped = during(q.tap, q.go + 0.5)
      box(ctx, { x: 130, y: 400, w: 320, h: 100, r: 20 }, { fill: hexMix(color.sky, color.ink, tapped), shadow: true })
      text(ctx, '버스 도착 보기', 290, 463, { size: 38, weight: 700, align: 'center', fill: color.white })
      layer(ctx, { alpha: on(q.body + 0.5) }, () => {
        text(ctx, '7770', 150, 600, { size: 46, weight: 800 })
        text(ctx, '4분 뒤', 430, 600, { size: 42, weight: 700, align: 'right', fill: color.sky })
        text(ctx, '수원역환승센터', 150, 660, { size: 32, fill: color.gray })
      })
      layer(ctx, { alpha: on(q.parts, 0.5) }, () =>
        place(ctx, API, '서버', { tone: color.sky, under: 'localhost:8080' }),
      )

      // The request: first a plain letter, then opened up.
      const open = on(q.parts, 0.7)
      const asked = on(q.go, 0.7) * (1 - on(q.reply, 0.5))
      layer(ctx, { alpha: asked }, () => {
        const w = mix(300, 820, open)
        const x = mix(560, 550, open)
        box(
          ctx,
          { x, y: 330, w, h: mix(110, 250, open), r: 22 },
          { fill: color.white, stroke: color.ink, width: 5, shadow: true },
        )
        layer(ctx, { alpha: 1 - open }, () =>
          text(ctx, '요청', x + 150, 400, { size: 44, weight: 800, align: 'center' }),
        )
        layer(ctx, { alpha: open }, () => {
          const m = on(q.what)
          const isPost = during(q.post, q.query)
          layer(ctx, { alpha: m, scale: pop(t, q.what), x: 660, y: 430 }, () =>
            chip(ctx, isPost > 0.5 ? 'POST' : 'GET', 660, 430, {
              size: 46,
              font: MONO,
              fill: isPost > 0.5 ? color.sky : color.ink,
            }),
          )
          layer(ctx, { alpha: m }, () =>
            text(ctx, '메서드', 660, 530, { size: 34, weight: 700, align: 'center', fill: color.gray }),
          )
          layer(ctx, { alpha: on(q.where) }, () => {
            text(ctx, isPost > 0.5 ? '/api/favorites' : '/api/bus', 770, 446, { size: 44, font: MONO, weight: 700 })
            layer(ctx, { alpha: on(q.query) }, () =>
              text(ctx, '?station=228000710', 1000, 446, { size: 32, font: MONO, weight: 700, fill: color.sky }),
            )
            text(ctx, '주소', 770, 530, { size: 34, weight: 700, fill: color.gray })
            layer(ctx, { alpha: on(q.mine) }, () =>
              text(ctx, '이 정류장 것만', 1000, 530, { size: 34, weight: 700, fill: color.sky }),
            )
          })
        })
      })
      layer(ctx, { alpha: open * asked }, () =>
        arrow(ctx, [520, 660], [1400, 660], on(q.parts + 0.3, 0.9), { stroke: color.ink, width: 9 }),
      )

      // The answer.
      const back = on(q.reply + 0.1, 0.6)
      layer(ctx, { alpha: back }, () => {
        const x = mix(640, 550, back)
        box(ctx, { x, y: 300, w: 820, h: 420, r: 22 }, { fill: color.white, stroke: color.sky, width: 5, shadow: true })
        layer(ctx, { alpha: on(q.status), scale: pop(t, q.status), x: x + 160, y: 370 }, () =>
          chip(ctx, '200 OK', x + 160, 372, { size: 46, font: MONO, fill: color.sky }),
        )
        layer(ctx, { alpha: on(q.status) }, () =>
          text(ctx, '상태 코드', x + 330, 386, { size: 34, weight: 700, fill: color.gray }),
        )
        layer(ctx, { alpha: on(q.body) }, () => {
          const f = { size: 30, font: MONO, weight: 500 }
          text(ctx, '{ "station": "228000710",', x + 50, 490, f)
          text(ctx, '  "arrivals": [', x + 50, 546, f)
          text(ctx, '    { "route": "7770", "minutes": 4 }, …', x + 50, 602, f)
          text(ctx, '  ] }', x + 50, 658, f)
          text(ctx, 'JSON 본문', x + 780, 690, { size: 34, weight: 700, align: 'right', fill: color.gray })
        })
        arrow(ctx, [1400, 780], [520, 780], on(q.reply + 0.3, 0.8), { stroke: color.sky, width: 9 })
      })
    })
  note(ctx, t, 'GET 읽기', q.method, q.post, { fill: color.ink })
  note(ctx, t, 'POST 새로 만들기 (즐겨찾기)', q.post, q.query, { fill: color.sky })

  // ── 2. Three families of numbers ──
  const codes = during(q.codes + 0.2, q.curl, 0.5)
  layer(ctx, { alpha: codes }, () => {
    const family = (i, from, n, word, who, tone, list) =>
      layer(ctx, { alpha: on(from), scale: pop(t, from), x: 360 + i * 600, y: 480 }, () => {
        const x = 90 + i * 600
        box(ctx, { x, y: 220, w: 540, h: 560, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        text(ctx, n, x + 270, 350, { size: 100, font: MONO, weight: 800, align: 'center', fill: tone })
        text(ctx, word, x + 270, 440, { size: 48, weight: 800, align: 'center' })
        text(ctx, who, x + 270, 500, { size: 34, weight: 600, align: 'center', fill: color.gray })
        list.forEach((s, k) => text(ctx, s, x + 70, 590 + k * 62, { size: 34, font: MONO, weight: 600 }))
      })
    family(0, q.c200, '2xx', '성공', '그대로 쓰면 돼요', color.sky, ['200 OK', '201 만들어짐', '204 본문 없음'])
    family(1, q.c400, '4xx', '보낸 쪽 문제', '내 요청을 고쳐요', color.warn, [
      '400 요청이 틀림',
      '401 누구인지 모름',
      '404 없는 주소',
    ])
    family(2, q.c500, '5xx', '서버 쪽 문제', '서버 로그를 봐요', color.ink, [
      '500 서버 오류',
      '503 잠깐 못 받음',
      '504 답이 늦음',
    ])
  })

  // ── 3. By hand: a 404, then the right number ──
  const hand = during(q.curl + 0.2, q.jq, 0.4)
  layer(ctx, { alpha: hand }, () => {
    terminal(ctx, t, {
      x: 160,
      y: 160,
      w: 1600,
      size: 44,
      rows: [
        { cmd: `curl ${t > q.flag ? '-i ' : ''}'localhost:8080/api/bus?station=1'`, at: q.curl + 0.4 },
        { out: 'HTTP/1.1 404 Not Found', at: q.got, warn: true },
        { out: 'Content-Type: application/json', at: q.got + 0.15 },
        { out: '{"code":"STATION_NOT_FOUND", … "없는 정류장이에요: 1"}', at: q.got + 0.3 },
      ],
    })
    layer(ctx, { alpha: on(q.four), scale: pop(t, q.four), x: 960, y: 620 }, () =>
      chip(ctx, '4로 시작: 내 요청부터', 960, 620, { size: 50, fill: color.warn }),
    )
    layer(ctx, { alpha: on(q.wrong) }, () => {
      text(ctx, 'station=1', 560, 770, { size: 50, font: MONO, weight: 700, align: 'center', fill: color.warn })
      arrow(ctx, [740, 754], [900, 754], on(q.wrong + 0.4, 0.4), { stroke: color.gray })
      layer(ctx, { alpha: on(q.wrong + 0.6) }, () =>
        text(ctx, 'station=228000710', 1230, 770, {
          size: 50,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: color.sky,
        }),
      )
    })
  })
  const jq = during(q.jq + 0.2, q.bye, 0.4)
  layer(ctx, { alpha: jq }, () => {
    terminal(ctx, t, {
      x: 90,
      y: 160,
      w: 1740,
      size: 37,
      rows: [
        { cmd: "curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals[0]'", at: q.jq + 0.4 },
        ...['{', '  "route": "7770",', '  "minutes": 4,', '  "seatsLeft": 12', '}'].map((out, i) => ({
          out,
          at: Math.max(q.out, q.jq + 3) + i * 0.1,
        })),
      ],
    })
    const step = (s, x, from, o) =>
      layer(ctx, { alpha: on(from), scale: pop(t, from), x, y: 720 }, () => chip(ctx, s, x, 720, { size: 42, ...o }))
    step('JSON 전체', 480, q.pipe - 0.4, { fill: color.gray })
    layer(ctx, { alpha: on(q.pipe) }, () => arrow(ctx, [620, 720], [800, 720], on(q.pipe, 0.4), { stroke: color.sky }))
    step('jq', 880, q.pipe, { fill: color.sky, font: MONO })
    layer(ctx, { alpha: on(q.out) }, () => arrow(ctx, [960, 720], [1130, 720], on(q.out, 0.4), { stroke: color.sky }))
    step('첫 번째 버스만', 1330, q.out + 0.2, { fill: color.ink })
  })

  rules(ctx, t, [
    { at: q.r4, head: '4로 시작하면', word: '내 요청부터', code: '주소 · 메서드 · 본문 · 토큰' },
    { at: q.r5, head: '5로 시작하면', word: '서버부터', code: '서버 로그 · 상태' },
  ])
  const there = bye > 0 ? bye : 1 - on(q.parts, 0.7)
  teacher(ctx, t, bye > 0 ? img.parkSmile : img.park, '박지훈 · 백엔드', there)
}
export const poster = (q) => q.c500 + 1

export function sounds(q) {
  return [
    { kind: 'tick', at: q.tap },
    { kind: 'slide', at: q.go },
    { kind: 'slide', at: q.parts },
    { kind: 'pop', at: q.what },
    { kind: 'pop', at: q.where, up: 2 },
    { kind: 'tick', at: q.post },
    { kind: 'tick', at: q.query },
    { kind: 'slide', at: q.reply },
    { kind: 'chime', at: q.status, soft: true },
    { kind: 'pop', at: q.c200 },
    { kind: 'pop', at: q.c400, up: 2 },
    { kind: 'pop', at: q.c500, up: 4 },
    { kind: 'type', at: q.curl + 0.4, letters: 42 },
    { kind: 'thud', at: q.got },
    { kind: 'pop', at: q.wrong },
    { kind: 'type', at: q.jq + 0.4, letters: 68 },
    { kind: 'chime', at: q.out + 0.2 },
    { kind: 'pop', at: q.r4 },
    { kind: 'pop', at: q.r5, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.got, mood: 'held' },
  { from: q.jq, mood: 'open' },
]
