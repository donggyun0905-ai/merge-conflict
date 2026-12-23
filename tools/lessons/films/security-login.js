// 교육 영상 "로그인을 지키는 법" 의 그림. 앞은 비밀번호 대입, 뒤는 SQL 인젝션:
// 한 곳에서 온 실패 → 횟수 제한 → 입력을 이어 붙인 SQL → 따옴표 하나에 조건이 사라짐 → 물음표 자리.
import script from './security-login.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  faces,
  host,
  layer,
  mix,
  note,
  popIn,
  rules,
  scene,
  sheet,
  text,
  timers,
  widthOf,
} from '../draw.js'

export { script }
export const images = faces('bora')

export function cues(c) {
  const w = c.word
  return {
    count: w('night', '주소를'),
    one: w('night', '거의'),
    guess: c.from('guess') - 0.2,
    robot: w('guess', '사람이'),
    limit: c.from('limit') - 0.2,
    stop: w('limit', '잠깐'),
    swap: w('limit', '바꿔서'),
    each: w('limit', '계정마다'),
    input: c.from('input') - 0.2,
    join: w('input', '그대로'),
    quote: w('break', '따옴표를'),
    part: w('break', '입력이'),
    gone: w('break', '비밀번호'),
    holder: c.from('holder') - 0.2,
    mark: w('holder', '물음표만'),
    apart: w('holder', '값은'),
    value: w('value', '무엇이'),
    plain: w('value', '그냥'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '자리를'),
    total: c.total,
  }
}

/** Pieces of code in a row, each its own colour; returns where it ends. */
function pieces(ctx, x, y, size, list) {
  for (const [s, fill, back, dim = 1] of list) {
    const f = { size, font: MONO, weight: 600 }
    const w = widthOf(ctx, s, f)
    layer(ctx, { alpha: dim }, () => {
      if (back) box(ctx, { x: x - 4, y: y - size * 1.02, w: w + 8, h: size * 1.42, r: 8 }, { fill: back })
      text(ctx, s, x, y, { ...f, fill })
    })
    x += w
  }
  return x
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on } = timers(t)

  // ── The night's log ──
  scene(ctx, t, -1, q.guess, () => {
    box(ctx, { x: 90, y: 170, w: 1120, h: 400, r: 22 }, { fill: color.ink })
    for (let i = 0; i < 6; i++)
      layer(ctx, { alpha: on(0.3 + i * 0.22) }, () =>
        text(ctx, `03:1${i}:0${i + 2} login failed  ip=${i === 3 ? '10.20.3.8' : '203.0.113.7'}`, 130, 240 + i * 58, {
          size: 36,
          font: MONO,
          weight: 600,
          fill: i !== 3 && t > q.one ? '#f0b26a' : '#b9c7d3',
        }),
      )
    popIn(ctx, t, q.one, 650, 680, () => chip(ctx, '203.0.113.7 에서 312번', 650, 680, { size: 48, fill: color.warn }))
  })

  // ── Guessing, and a limit ──
  scene(ctx, t, q.guess + 0.2, q.limit, () => {
    const tries = ['123456', 'password', 'qwerty', '111111', 'iloveyou', 'admin']
    const k = Math.max(0, Math.floor((t - q.guess) / 0.42))
    box(ctx, { x: 560, y: 200, w: 800, h: 420, r: 30 }, { fill: color.white, stroke: color.faint, shadow: true })
    text(ctx, '로그인', 960, 285, { size: 48, weight: 800, align: 'center' })
    const field = (y, s) => {
      box(ctx, { x: 640, y, w: 640, h: 96, r: 16 }, { fill: '#eef4f8' })
      text(ctx, s, 670, y + 62, { size: 42, font: MONO, weight: 600 })
    }
    field(330, 'member1024')
    field(460, tries[k % tries.length])
    chip(ctx, '틀림', 1200, 508, { size: 34, fill: color.warn })
  })
  note(ctx, t, '프로그램이 밤새 넣어 봐요', q.robot, q.limit, { y: 730, fill: color.warn, size: 46 })
  scene(ctx, t, q.limit + 0.2, q.input, () => {
    const row = (y, at, head, s, good) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(
          ctx,
          { x: 260, y, w: 1400, h: 170, r: 26 },
          { fill: color.white, stroke: good ? color.sky : color.faint, width: 6, shadow: true },
        )
        text(ctx, head, 320, y + 104, { size: 48, weight: 800 })
        chip(ctx, s, 1290, y + 86, { size: 42, fill: good ? color.sky : color.warn })
      })
    row(180, q.stop - 0.4, '몇 번 틀리면', '잠깐 막기', true)
    row(390, q.swap - 0.6, '주소만 막으면', '바꿔서 또 와요', false)
    row(600, q.each - 0.2, '계정마다', '틀린 횟수를 세기', true)
  })

  // ── The input that becomes a command ──
  scene(ctx, t, q.input + 0.2, q.holder, () => {
    const bad = t > q.quote
    const cut = on(q.gone)
    text(ctx, '아이디 칸', 200, 235, { size: 38, weight: 700, fill: color.gray })
    box(
      ctx,
      { x: 200, y: 260, w: 620, h: 110, r: 18 },
      { fill: color.white, stroke: bad ? color.warn : color.sky, width: 6, shadow: true },
    )
    text(ctx, bad ? "admin'--" : 'admin', 236, 332, {
      size: 50,
      font: MONO,
      weight: 700,
      fill: bad ? color.warn : color.ink,
    })
    layer(ctx, { alpha: on(q.join) }, () => {
      arrow(ctx, [510, 385], [510, 455], 1, { stroke: bad ? color.warn : color.sky })
      box(ctx, { x: 100, y: 475, w: 1720, h: 210, r: 22 }, { fill: color.ink })
      text(ctx, 'SELECT * FROM members', 150, 550, { size: 38, font: MONO, weight: 600, fill: color.white })
      const hot = bad ? color.warn : color.sky
      const tail = bad ? '#7c8790' : color.white
      pieces(ctx, 150, 630, 38, [
        ["WHERE username = '", color.white],
        [bad ? "admin'--" : 'admin', color.white, hot],
        ["' AND password_hash = '…'", tail, undefined, 1 - cut * 0.55],
      ])
      if (cut > 0) box(ctx, { x: 740, y: 614, w: 575 * cut, h: 6, r: 3 }, { fill: color.warn })
    })
  })
  note(ctx, t, '입력이 명령의 일부가 됐어요', q.part, q.gone, { y: 790, fill: color.warn, size: 46 })
  note(ctx, t, '비밀번호 확인이 사라졌어요', q.gone + 0.2, q.holder, { y: 790, fill: color.warn, size: 46 })

  // ── A place for the value ──
  scene(ctx, t, q.holder + 0.2, q.bye, () => {
    box(ctx, { x: 200, y: 210, w: 1520, h: 210, r: 22 }, { fill: color.ink })
    text(ctx, 'SELECT * FROM members', 250, 285, { size: 40, font: MONO, weight: 600, fill: color.white })
    const m = t > q.mark
    pieces(ctx, 250, 370, 40, [
      ['WHERE username = ', color.white],
      [' ? ', color.white, m ? color.sky : undefined],
      [' AND password_hash = ', color.white],
      [' ? ', color.white, m ? color.sky : undefined],
    ])
    const p = on(q.apart, 0.7)
    layer(ctx, { alpha: p }, () => {
      const y = mix(720, 590, p)
      box(
        ctx,
        { x: 420, y: y - 60, w: 480, h: 120, r: 20 },
        { fill: color.white, stroke: color.sky, width: 6, shadow: true },
      )
      text(ctx, t > q.value ? "admin'--" : 'admin', 660, y + 18, {
        size: 48,
        font: MONO,
        weight: 700,
        align: 'center',
        fill: t > q.value ? color.warn : color.ink,
      })
      arrow(ctx, [660, y - 75], [690, 435], on(q.apart + 0.4))
    })
    layer(ctx, { alpha: on(q.plain) }, () =>
      text(ctx, '그런 이름의 회원 없음', 1250, 606, { size: 46, weight: 800, align: 'center', fill: color.sky }),
    )
  })
  note(ctx, t, '명령과 값을 따로 넘겨요', q.apart + 0.3, q.plain, { y: 780, fill: color.sky, size: 46 })
  note(ctx, t, '무엇이 들어와도 그냥 글자', q.plain, q.bye, { y: 780, fill: color.sky, size: 46 })

  rules(ctx, t, [
    { at: q.r1, head: '하지 않기', word: '글자로 이어 붙이기', code: `"… = '" + username + "'"` },
    { at: q.r2, head: '이렇게', word: '자리 만들고 값은 따로', code: 'username = ?' },
  ])
  host(ctx, t, img, '강보라 · 보안', q.guess, q.bye)
}
export const poster = (q) => q.gone + 1

export function sounds(q) {
  return [
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'tick', at: 0.3 + i * 0.22 })),
    { kind: 'thud', at: q.one },
    { kind: 'low', at: q.robot },
    { kind: 'pop', at: q.stop - 0.4 },
    { kind: 'low', at: q.swap - 0.6 },
    { kind: 'pop', at: q.each - 0.2, up: 3 },
    { kind: 'slide', at: q.join },
    { kind: 'thud', at: q.quote },
    { kind: 'low', at: q.gone },
    { kind: 'pop', at: q.mark, up: 2 },
    { kind: 'slide', at: q.apart },
    { kind: 'low', at: q.value },
    { kind: 'chime', at: q.plain },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'held' },
  { from: q.limit, mood: 'calm' },
  { from: q.quote, mood: 'held' },
  { from: q.mark, mood: 'open' },
]
