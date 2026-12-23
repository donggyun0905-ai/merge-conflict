// 교육 영상 "이중 쓰기와 Outbox 패턴" 의 그림. 왼쪽부터 서비스, DB, Kafka:
// 저장하고 알리기 → 사이에서 멈추면 DB 에만 → 순서를 바꾸면 Kafka 에만 → 편지함을 DB 안에 → 릴레이가 보냄 → 두 번은 번호로 거름.
import script from './event-outbox.script.js'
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
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  jiyoon: 'src/assets/sprites/jiyoon-neutral.webp',
  jiyoonSmile: 'src/assets/sprites/jiyoon-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    db: w('two', '디비에'),
    kafka: w('two', '카프카로'),
    stage: c.from('die') - 0.3,
    saved: w('die', '저장한'),
    stop: w('die', '카프카가'),
    lost: c.from('lost') - 0.1,
    nobody: w('lost', '아무도'),
    dual: w('lost', '이중'),
    swap: c.from('swap') - 0.2,
    told: w('swap', '먼저'),
    fail: w('swap', '저장이'),
    ghost: w('swap', '없는'),
    box: c.from('box') - 0.2,
    put: w('box', '편지함을'),
    name: w('box', '아웃박스'),
    same: c.from('same'),
    tx: w('same', '한 트랜잭션'),
    both: w('same', '둘 다'),
    relay: c.from('relay') - 0.2,
    who: w('relay', '릴레이가'),
    send: w('relay', '하나씩'),
    mark: w('relay', '보냄'),
    wait: c.from('wait') - 0.2,
    stay: w('wait', '편지는'),
    alive: w('wait', '살아나면'),
    twice: c.from('twice') - 0.2,
    dup: w('twice', '두 번'),
    filter: w('twice', '번호로'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '그 사이에서'),
    total: c.total,
  }
}

const letter = (ctx, x, y, s, tone = color.sky) => {
  box(ctx, { x: x - 95, y: y - 42, w: 190, h: 84, r: 14 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
  text(ctx, s, x, y + 13, { size: 36, font: MONO, weight: 700, align: 'center', fill: tone })
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  layer(ctx, { alpha: 1 - on(q.stage, 0.4) }, () => {
    box(ctx, { x: 90, y: 380, w: 380, h: 180, r: 26 }, { fill: color.ink, shadow: true })
    text(ctx, '대화 저장', 280, 488, { size: 52, weight: 800, align: 'center', fill: color.white })
    const job = (y, from, head, s) => {
      arrow(ctx, [490, 470], [770, y + 80], on(from, 0.5))
      layer(ctx, { alpha: arrive(t, from + 0.2) }, () => {
        box(ctx, { x: 790, y, w: 450, h: 160, r: 24 }, { fill: color.white, stroke: color.sky, width: 6, shadow: true })
        text(ctx, head, 1015, y + 72, { size: 46, weight: 800, align: 'center' })
        text(ctx, s, 1015, y + 126, { size: 34, align: 'center', fill: color.gray })
      })
    }
    job(260, q.db, '1. DB', '대화를 남기기')
    job(520, q.kafka, '2. Kafka', '새 대화라고 알리기')
  })

  // ── Two writes, and what happens in between ──
  const bad = during(q.stage + 0.2, q.box, 0.45)
  layer(ctx, { alpha: bad }, () => {
    const flipped = t > q.swap
    place(ctx, { x: 100, y: 300, w: 400, h: 330 }, '서비스', { size: 42 })
    place(ctx, { x: 760, y: 300, w: 400, h: 330 }, 'DB', { size: 42, tone: color.sky })
    place(ctx, { x: 1420, y: 300, w: 400, h: 330 }, 'Kafka', { size: 42, tone: color.sky })
    if (!flipped) {
      arrow(ctx, [515, 480], [745, 480], on(q.saved, 0.5))
      layer(ctx, { alpha: arrive(t, q.saved + 0.4) }, () => letter(ctx, 960, 490, '대화 42'))
      arrow(ctx, [1175, 480], [1405, 480], on(q.stop, 0.5) * 0.55, { stroke: color.warn, dash: [18, 16] })
      layer(ctx, { alpha: on(q.stop), scale: pop(t, q.stop), x: 1620, y: 490 }, () =>
        chip(ctx, '멈춤', 1620, 490, { size: 50, fill: color.warn }),
      )
      layer(ctx, { alpha: on(q.nobody) }, () => {
        text(ctx, '있음', 960, 595, { size: 40, weight: 800, align: 'center', fill: color.sky })
        text(ctx, '모름', 1620, 595, { size: 40, weight: 800, align: 'center', fill: color.warn })
      })
    } else {
      chip(ctx, '순서를 바꾸면', 300, 210, { size: 42 })
      layer(ctx, { alpha: arrive(t, q.told + 0.4) }, () => letter(ctx, 1620, 490, '대화 42'))
      ctx.save()
      const p = on(q.told, 0.6)
      if (p > 0) {
        arrow(ctx, [515, 700], [mix(515, 1500, p), 700], 1, { stroke: color.sky })
        text(ctx, '1. 알리기', 960, 760, { size: 38, weight: 700, align: 'center', fill: color.sky })
      }
      ctx.restore()
      arrow(ctx, [515, 480], [745, 480], on(q.fail, 0.5) * 0.7, { stroke: color.warn, dash: [18, 16] })
      layer(ctx, { alpha: on(q.fail), scale: pop(t, q.fail), x: 960, y: 490 }, () =>
        chip(ctx, '저장 실패', 960, 490, { size: 46, fill: color.warn }),
      )
      layer(ctx, { alpha: on(q.ghost) }, () => {
        text(ctx, '없음', 960, 595, { size: 40, weight: 800, align: 'center', fill: color.warn })
        text(ctx, '알려짐', 1620, 595, { size: 40, weight: 800, align: 'center', fill: color.sky })
      })
    }
  })
  note(ctx, t, '이중 쓰기 문제', q.dual, q.swap, { y: 780, size: 52, fill: color.warn })
  note(ctx, t, '없는 대화를 알렸어요', q.ghost + 0.3, q.box, { y: 860, size: 44, fill: color.warn })

  // ── The outbox ──
  const good = during(q.box + 0.2, q.bye, 0.5)
  layer(ctx, { alpha: good }, () => {
    const later = on(q.relay, 0.7)
    const dbx = mix(560, 90, later)
    place(ctx, { x: dbx, y: 200, w: 800, h: 540 }, 'DB', { size: 42, tone: color.sky })
    const half = (x, name, lit) => {
      box(
        ctx,
        { x, y: 320, w: 350, h: 380, r: 22 },
        { fill: '#eef4f8', stroke: lit > 0.5 ? color.sky : color.faint, width: 5 },
      )
      text(ctx, name, x + 175, 378, { size: 36, weight: 800, align: 'center' })
    }
    half(dbx + 35, '대화 표', 0)
    layer(ctx, { alpha: arrive(t, q.put), scale: pop(t, q.put), x: dbx + 590, y: 510 }, () =>
      half(dbx + 415, t > q.name ? '아웃박스 표' : '보낼 편지함', 1),
    )
    const saved = arrive(t, q.tx)
    const second = t > q.stay ? arrive(t, q.stay) : 0
    if (t > q.same) {
      const row = (y, a, s, sent) =>
        layer(ctx, { alpha: a }, () => {
          letter(ctx, dbx + 210, y, `대화 ${s}`, color.ink)
          letter(ctx, dbx + (sent > 0 ? 530 : 590), y, `편지 ${s}`)
          layer(ctx, { alpha: sent }, () => chip(ctx, '보냄', dbx + 692, y, { size: 30, fill: color.sky }))
        })
      row(465, saved, 42, on(q.mark))
      row(590, second, 43, on(q.dup + 0.6))
      layer(ctx, { alpha: during(q.tx, q.relay) }, () => {
        box(ctx, { x: dbx + 85, y: 405, w: 635, h: 120, r: 22 }, { stroke: color.sky, width: 7, dash: [20, 14] })
        chip(ctx, '트랜잭션 하나', dbx + 400, 580, { size: 40, fill: color.sky })
      })
    }

    // The relay and Kafka.
    layer(ctx, { alpha: later }, () => {
      const down = during(q.wait, q.alive)
      layer(ctx, { alpha: on(q.who) }, () => {
        box(ctx, { x: 1010, y: 390, w: 280, h: 150, r: 26 }, { fill: color.ink, shadow: true })
        text(ctx, '릴레이', 1150, 482, { size: 48, weight: 800, align: 'center', fill: color.white })
        arrow(ctx, [905, 465], [995, 465], on(q.who + 0.2))
      })
      place(ctx, { x: 1480, y: 200, w: 360, h: 540 }, 'Kafka', { size: 42, tone: down > 0.5 ? color.gray : color.sky })
      layer(ctx, { alpha: down }, () => chip(ctx, '멈춤', 1660, 330, { size: 40, fill: color.warn }))
      const fly = (from, y, s) => {
        const p = on(from, 0.8)
        if (p > 0)
          layer(ctx, { alpha: Math.min(1, p * 3) }, () => letter(ctx, mix(1150, 1660, p), mix(465, y, p), `편지 ${s}`))
      }
      arrow(ctx, [1305, 465], [1465, 465], on(q.send, 0.5) * (1 - down), {})
      fly(q.send, 420, 42)
      fly(q.alive + 0.3, 530, 43)
      fly(q.dup - 0.3, 640, 43)
      layer(ctx, { alpha: on(q.filter) }, () => {
        box(ctx, { x: 1550, y: 583, w: 220, h: 114, r: 20 }, { stroke: color.warn, width: 7, dash: [16, 12] })
      })
    })
  })
  note(ctx, t, 'DB 안에 있는 보낼 편지함', q.name, q.same, { y: 830, fill: color.sky })
  note(ctx, t, '둘 다 남거나, 둘 다 안 남아요', q.both, q.relay, { y: 830, fill: color.sky, size: 46 })
  note(ctx, t, '편지는 DB 에 그대로 남아 있어요', q.stay, q.alive, { y: 830, fill: color.sky })
  note(ctx, t, '살아나면 나가요', q.alive + 0.2, q.twice, { y: 830, fill: color.sky })
  note(ctx, t, '보냈는데 표시를 못 함: 또 보내요', q.twice + 0.5, q.filter, { y: 830, fill: color.warn })
  note(ctx, t, '편지 43 은 이미 받은 번호: 넘어가요', q.filter, q.bye, { y: 830, fill: color.sky })

  rules(ctx, t, [
    { at: q.r1, head: '저장과 알림이 따로 있으면', word: '그 사이가 비어요', code: 'DB 에 쓰기 · Kafka 에 보내기' },
    { at: q.r2, head: '꼭 물어볼 것', word: '사이에서 죽으면?', code: 'Outbox: 편지를 DB 에 같이 저장' },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.jiyoonSmile : img.jiyoon,
    '서지윤 · 스트리밍 담당',
    bye > 0 ? bye : 1 - on(q.stage, 0.7),
  )
}
export const poster = (q) => q.mark + 1

export function sounds(q) {
  return [
    { kind: 'pop', at: q.db },
    { kind: 'pop', at: q.kafka, up: 2 },
    { kind: 'slide', at: q.saved },
    { kind: 'thud', at: q.stop },
    { kind: 'low', at: q.nobody },
    { kind: 'thud', at: q.dual },
    { kind: 'slide', at: q.told },
    { kind: 'thud', at: q.fail },
    { kind: 'low', at: q.ghost },
    { kind: 'pop', at: q.put, up: 3 },
    { kind: 'chime', at: q.both, soft: true },
    { kind: 'pop', at: q.who },
    { kind: 'slide', at: q.send },
    { kind: 'tick', at: q.mark },
    { kind: 'low', at: q.wait + 0.2 },
    { kind: 'chime', at: q.alive + 0.3 },
    { kind: 'slide', at: q.dup - 0.3 },
    { kind: 'tick', at: q.filter },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.stop, mood: 'held' },
  { from: q.put, mood: 'open' },
]
