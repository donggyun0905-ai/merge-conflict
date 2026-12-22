// 교육 영상 "서버 접속: 키와 bastion" 의 그림. 왼쪽은 내 컴퓨터, 오른쪽은 회사 서버:
// 키 한 쌍 → 공개 키 (자물쇠) 는 서버에, 개인 키 (열쇠) 는 나에게 → 증명만 보냄 → bastion 을 거쳐 안쪽으로.
import script from './linux-ssh.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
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
  bora: 'src/assets/sprites/bora-neutral.webp',
  boraSmile: 'src/assets/sprites/bora-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    server: w('door', '서버에서'),
    ssh: w('door', '에스에스'),
    pair: c.from('pair') - 0.2,
    priv: w('pair', '개인'),
    pub: w('pair', '공개'),
    lock: c.from('public') - 0.1,
    hang: w('public', '서버에'),
    seen: w('public', '누가'),
    key: c.from('private'),
    stay: w('private', '내 컴퓨터'),
    login: c.from('login'),
    check: w('login', '내가 맞는'),
    never: w('login', '열쇠 자체는'),
    inside: c.from('inside') - 0.2,
    blocked: w('inside', '막혀'),
    bastion: w('bastion', '배스천'),
    one: w('bastion', '문이 하나면'),
    jump: c.from('jump'),
    hop: w('jump', '배스천을'),
    hop2: w('jump', '안쪽'),
    prompt: c.from('prompt') - 0.2,
    where: w('prompt', '어느'),
    runs: w('prompt', '거기서'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.3,
    r2: w('end', '개인'),
    total: c.total,
  }
}

function key(ctx, x, y, s, tone) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.strokeStyle = tone
  ctx.lineWidth = 16
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(-50, 0, 30, 0, 7)
  ctx.moveTo(-20, 0)
  ctx.lineTo(80, 0)
  ctx.lineTo(80, 30)
  ctx.moveTo(45, 0)
  ctx.lineTo(45, 24)
  ctx.stroke()
  ctx.restore()
}
function lock(ctx, x, y, s, tone, open = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.strokeStyle = tone
  ctx.lineWidth = 14
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-28, -8 - open * 6)
  ctx.lineTo(-28, -30 - open * 14)
  ctx.arc(0, -30 - open * 14, 28, Math.PI, 0)
  ctx.lineTo(28, -8 - open * 26)
  ctx.stroke()
  box(ctx, { x: -48, y: -8, w: 96, h: 74, r: 14 }, { fill: tone })
  box(ctx, { x: -7, y: 14, w: 14, h: 30, r: 7 }, { fill: color.white })
  ctx.restore()
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  layer(ctx, { alpha: 1 - on(q.pair, 0.4) }, () => {
    place(ctx, { x: 90, y: 300, w: 420, h: 330 }, '내 컴퓨터', { size: 40 })
    layer(ctx, { alpha: on(q.server) }, () => {
      place(ctx, { x: 830, y: 300, w: 420, h: 330 }, '서버', { size: 40, tone: color.sky })
      text(ctx, '출근길 서비스', 1040, 490, { size: 40, weight: 700, align: 'center' })
      text(ctx, '여기서 돌아요', 1040, 548, { size: 34, align: 'center', fill: color.gray })
    })
    arrow(ctx, [525, 470], [815, 470], on(q.ssh, 0.6))
    layer(ctx, { alpha: on(q.ssh) }, () => chip(ctx, 'ssh', 670, 410, { size: 46, font: MONO, fill: color.sky }))
  })

  // ── One pair ──
  const pair = during(q.pair + 0.2, q.lock, 0.45)
  layer(ctx, { alpha: pair }, () => {
    const card = (x, from, head, file, tone, art) =>
      layer(ctx, { alpha: arrive(t, from), scale: pop(t, from, 0.5), x: x + 350, y: 450 }, () => {
        box(ctx, { x, y: 230, w: 700, h: 440, r: 30 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        art(x + 350)
        text(ctx, head, x + 350, 540, { size: 54, weight: 800, align: 'center' })
        text(ctx, file, x + 350, 610, { size: 36, font: MONO, weight: 600, align: 'center', fill: color.gray })
      })
    card(200, q.priv, '개인 키', '~/.ssh/id_ed25519', color.ink, (x) => key(ctx, x - 15, 370, 1.4, color.ink))
    card(1020, q.pub, '공개 키', '~/.ssh/id_ed25519.pub', color.sky, (x) => lock(ctx, x, 375, 1.5, color.sky))
  })

  // ── Mine and the server's ──
  const both = during(q.lock + 0.2, q.inside, 0.45)
  const hung = on(q.hang, 0.8)
  const opened = on(q.check + 1.2, 0.5)
  layer(ctx, { alpha: both }, () => {
    place(ctx, { x: 110, y: 220, w: 640, h: 480 }, '내 컴퓨터', { size: 42, lit: during(q.stay, q.login) })
    place(ctx, { x: 1170, y: 220, w: 640, h: 480 }, '서버 web-01', { size: 42, tone: color.sky })
    key(ctx, 415, 420, 1.4, color.ink)
    text(ctx, '개인 키', 430, 540, { size: 42, weight: 800, align: 'center' })
    layer(ctx, { alpha: on(q.stay) }, () => chip(ctx, '밖으로 나가지 않아요', 430, 620, { size: 38, fill: color.warn }))
    lock(ctx, mix(640, 1490, hung), 445, 1.25, color.sky, opened)
    layer(ctx, { alpha: hung }, () => {
      text(ctx, '공개 키', 1490, 585, { size: 42, weight: 800, align: 'center' })
      text(ctx, '~/.ssh/authorized_keys', 1490, 640, { size: 32, font: MONO, align: 'center', fill: color.gray })
    })
    layer(ctx, { alpha: on(q.login + 0.2) }, () => {
      arrow(ctx, [1155, 350], [765, 350], on(q.check - 0.8, 0.6), { stroke: color.gray })
      arrow(ctx, [765, 520], [1155, 520], on(q.check + 0.3, 0.6))
      layer(ctx, { alpha: on(q.check - 0.5) }, () =>
        text(ctx, '맞는 열쇠 있어요?', 960, 315, { size: 36, weight: 700, align: 'center', fill: color.gray }),
      )
      layer(ctx, { alpha: on(q.check + 0.5) }, () => {
        text(ctx, '열쇠로 한 서명', 960, 575, { size: 36, weight: 800, align: 'center', fill: color.sky })
      })
    })
  })
  note(ctx, t, '누가 봐도 괜찮아요', q.seen, q.key, { x: 1490, y: 800, fill: color.sky, size: 40 })
  note(ctx, t, '열쇠는 보내지 않고, 가졌다는 증명만 보내요', q.never, q.inside, { y: 810 })

  // ── The bastion ──
  const net = during(q.inside + 0.2, q.prompt, 0.5)
  layer(ctx, { alpha: net }, () => {
    place(ctx, { x: 70, y: 400, w: 330, h: 230 }, '내 컴퓨터', { size: 36 })
    box(
      ctx,
      { x: 640, y: 220, w: 1210, h: 590, r: 34 },
      { fill: '#eaf2f8', stroke: color.gray, width: 6, dash: [20, 16] },
    )
    text(ctx, '회사 안쪽 네트워크', 1810, 280, { size: 36, weight: 700, align: 'right', fill: color.gray })
    const servers = ['web-01', 'batch-01', 'db-01']
    servers.forEach((s, i) => {
      const y = 320 + i * 156
      const lit = i === 0 ? on(q.hop2 + 0.4) : 0
      box(
        ctx,
        { x: 1390, y, w: 400, h: 126, r: 20 },
        {
          fill: lit > 0.5 ? color.skySoft : color.white,
          stroke: lit > 0.5 ? color.sky : color.faint,
          width: 6,
          shadow: true,
        },
      )
      text(ctx, s, 1590, y + 77, { size: 42, font: MONO, weight: 700, align: 'center' })
    })
    const no = during(q.blocked - 0.5, q.bastion)
    layer(ctx, { alpha: no }, () => {
      arrow(ctx, [415, 515], [625, 515], on(q.blocked - 0.5), { stroke: color.warn })
      chip(ctx, '막힘', 520, 455, { size: 40, fill: color.warn })
    })
    layer(ctx, { alpha: arrive(t, q.bastion), scale: pop(t, q.bastion, 0.5), x: 830, y: 515 }, () => {
      box(ctx, { x: 660, y: 420, w: 340, h: 190, r: 24 }, { fill: color.sky, shadow: true })
      text(ctx, 'bastion', 830, 510, { size: 48, font: MONO, weight: 800, align: 'center', fill: color.white })
      text(ctx, '하나뿐인 문', 830, 565, { size: 34, weight: 700, align: 'center', fill: color.white })
    })
    const via = Math.max(on(q.bastion + 0.5) * 1, 0)
    arrow(ctx, [415, 515], [648, 515], via)
    arrow(ctx, [1012, 515], [1378, 383], on(q.hop2, 0.6))
  })
  note(ctx, t, '여기만 잘 지키면 돼요', q.one, q.jump, { x: 900, y: 700, fill: color.sky, size: 36 })
  const shell = arrive(t, q.jump, 0.4) * (1 - on(q.prompt, 0.3))
  layer(ctx, { alpha: shell }, () =>
    terminal(ctx, t, { x: 260, y: 60, w: 1400, size: 44, rows: [{ cmd: 'ssh -J bastion web-01', at: q.jump + 0.1 }] }),
  )

  // ── Where am I? ──
  const where = during(q.prompt + 0.2, q.bye, 0.45)
  layer(ctx, { alpha: where }, () => {
    box(ctx, { x: 260, y: 270, w: 1400, h: 330, r: 26 }, { fill: color.ink })
    const row = (y, who, tone, cmd, a) =>
      layer(ctx, { alpha: a }, () => {
        text(ctx, who, 320, y, { size: 54, font: MONO, weight: 800, fill: tone })
        text(ctx, cmd, 320 + (who.length + 1) * 32.4, y, { size: 54, font: MONO, weight: 500, fill: color.white })
      })
    row(385, 'me@laptop:~$', '#b9c7d3', 'ssh -J bastion web-01', 1)
    row(505, 'dev@web-01:~$', color.skyMid, 'hostname', 1)
    layer(ctx, { alpha: on(q.where) }, () => {
      box(ctx, { x: 306, y: 446, w: 10 * 32.4 + 16, h: 84, r: 12 }, { stroke: color.sky, width: 7 })
      chip(ctx, '지금 여기', 480, 670, { size: 42, fill: color.sky })
    })
  })
  note(ctx, t, '지금 치는 명령은 web-01 에서 돌아요', q.runs, q.bye, { y: 800, fill: color.warn, size: 46 })

  rules(ctx, t, [
    { at: q.r1, head: '보내도 돼요', word: 'id_ed25519.pub', mono: true, code: '공개 키 · 자물쇠' },
    { at: q.r2, head: '누구에게도 주지 않아요', word: 'id_ed25519', mono: true, code: '개인 키 · 열쇠' },
  ])
  teacher(ctx, t, bye > 0 ? img.boraSmile : img.bora, '강보라 · 보안', bye > 0 ? bye : 1 - on(q.pair, 0.7))
}
export const poster = (q) => q.hop2 + 1.2

export function sounds(q) {
  return [
    { kind: 'pop', at: q.server },
    { kind: 'slide', at: q.ssh },
    { kind: 'pop', at: q.priv },
    { kind: 'pop', at: q.pub, up: 3 },
    { kind: 'slide', at: q.hang },
    { kind: 'tick', at: q.hang + 0.75 },
    { kind: 'low', at: q.stay },
    { kind: 'slide', at: q.check - 0.8 },
    { kind: 'slide', at: q.check + 0.3 },
    { kind: 'chime', at: q.check + 1.2, soft: true },
    { kind: 'thud', at: q.blocked },
    { kind: 'pop', at: q.bastion, up: 2 },
    { kind: 'type', at: q.jump + 0.1, letters: 21 },
    { kind: 'slide', at: q.hop2 },
    { kind: 'chime', at: q.hop2 + 0.5 },
    { kind: 'tick', at: q.where },
    { kind: 'low', at: q.runs },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.blocked, mood: 'held' },
  { from: q.hop2, mood: 'open' },
]
