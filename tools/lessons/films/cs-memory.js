// 교육 영상 "메모리" 의 그림: 메모리 칸이 차오름 → 디스크로 밀려남 → 죽음 (137) → 범인 한 줄 → 흘려보내기 → 그래프 두 모양.
import script from './cs-memory.script.js'
import { arrive, arrow, box, chip, clamp, color, layer, mix, note, popIn, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const grid = (ctx, x, y, cols, n, tone, name, { rows = 4, s = 78 } = {}) => {
  chip(ctx, name, x + (cols * s) / 2, y - 55, { size: 38 })
  for (let i = 0; i < cols * rows; i++)
    box(
      ctx,
      { x: x + (i % cols) * s, y: y + Math.floor(i / cols) * s, w: s - 10, h: s - 10, r: 12 },
      { fill: i < n ? tone(i) : color.white, stroke: i < n ? tone(i) : color.faint, width: 4 },
    )
}
/** A graph in a frame; f(0..1) → 0..1, drawn up to p. */
const graph = (ctx, x, name, f, p, tone) => {
  box(ctx, { x, y: 230, w: 720, h: 430, r: 26 }, { fill: color.white, stroke: color.faint, width: 5, shadow: true })
  text(ctx, name, x + 40, 300, { size: 44, weight: 800, fill: tone })
  ctx.save()
  ctx.strokeStyle = tone
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i <= 120 * p; i++) ctx.lineTo(x + 50 + (i / 120) * 620, 620 - f(i / 120) * 270)
  ctx.stroke()
  ctx.restore()
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['매일 새벽 3시,', '종료 코드 137'],
  cues: (w) => ({
    fake: w('virt', '진짜가'),
    link: w('virt', '진짜 자리를'),
    out: w('swap', '디스크로'),
    slow: w('swap', '훨씬'),
    kill: w('oom', '골라'),
    num: w('oom', '백삼십칠'),
    all: w('read', '한꺼번에'),
    same: w('line', '메모리는'),
    stair: w('graph', '계단처럼'),
    spike: w('graph', '어떤 때만'),
  }),
  rules: [
    ['한도를', '137 을 보면', '메모리부터', '한도를 넘어 죽은 것'],
    ['왜', '한도를 올리기 전에', '왜 그만큼 쓰나', 'for line in f:'],
  ],
  turn: 'read',
  hard: 'swap',
  poster: (q) => q.num + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'virt', () =>
      ['월', '화', '수', '목'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.8 + i * 0.35) }, () =>
          card(ctx, { x: 120 + i * 275, y: 500, w: 250, h: 190 }, s, '03:00 멈춤', {
            size: 50,
            tone: color.warn,
            fill: color.warnSoft,
          }),
        ),
      ),
    )
    S('virt', 'swap', () => {
      ;['프로그램 A', '프로그램 B'].forEach((s, i) => {
        const y = 230 + i * 330
        chip(ctx, s, 240, y + 90, { size: 38, fill: i ? color.ink : color.sky })
        for (let k = 0; k < 4; k++)
          box(ctx, { x: 410 + k * 95, y: y + 50, w: 82, h: 82, r: 12 }, { fill: i ? color.gray : color.skyMid })
      })
      grid(
        ctx,
        1240,
        260,
        5,
        20,
        (i) => ([1, 4, 11, 13].includes(i) ? color.skyMid : [2, 7, 8, 17].includes(i) ? color.gray : color.white),
        '진짜 메모리',
        { s: 96 },
      )
      ;[1, 4, 11, 13].forEach((s, k) =>
        arrow(
          ctx,
          [450 + k * 95, 365],
          [1286 + (s % 5) * 96, 303 + Math.floor(s / 5) * 96],
          on(q.link + k * 0.12, 0.6),
          { width: 5 },
        ),
      )
      ;[2, 7, 8, 17].forEach((s, k) =>
        arrow(
          ctx,
          [450 + k * 95, 605],
          [1286 + (s % 5) * 96, 303 + Math.floor(s / 5) * 96],
          on(q.link + 0.4 + k * 0.12, 0.6),
          { width: 5, stroke: color.gray },
        ),
      )
    })
    note(ctx, t, '보이는 주소는 진짜 자리가 아니에요', q.fake, q._swap, { y: 850, fill: color.ink, size: 44 })
    S('swap', 'read', () => {
      const oom = t > q._oom
      const fill = Math.min(32, Math.floor(clamp((t - q._swap) / 1.6) * 32))
      const dead = t > q.kill + 0.4
      grid(ctx, 180, 290, 8, dead ? 9 : fill, () => (oom ? color.warn : color.sky), '메모리')
      card(ctx, { x: 1330, y: 340, w: 420, h: 220 }, '디스크', oom ? '여기도 가득' : '', { size: 58, tone: color.ink })
      arrow(ctx, [830, 450], [1310, 450], on(q.out), { width: 11, stroke: color.warn })
      for (let k = 0; k < 4 && !oom; k++) {
        const p = ((t - q.out) / 2.4 + k / 4) % 1
        if (t > q.out) box(ctx, { x: mix(840, 1240, p), y: 365, w: 56, h: 56, r: 12 }, { fill: color.warn })
      }
      if (dead)
        popIn(ctx, t, q.kill + 0.4, 490, 445, () => chip(ctx, '골라서 죽임', 490, 445, { size: 54, fill: color.ink }))
      popIn(ctx, t, q.num, 1080, 640, () =>
        text(ctx, '137', 1080, 690, { size: 150, weight: 800, align: 'center', fill: color.warn }),
      )
    })
    note(ctx, t, '스왑: 디스크는 훨씬 느려요', q.slow, q._oom, { y: 760, fill: color.warn, size: 48 })
    S('read', 'graph', () => {
      const line = t > q._line
      code(
        ctx,
        line
          ? ['with open("events.csv") as f:', '    for line in f:', '        total += 1']
          : ['rows = open("events.csv").read()', '', ''],
        260,
        170,
        1400,
        { size: 52, hot: line ? [1] : [0] },
      )
      box(ctx, { x: 260, y: 590, w: 1400, h: 110, r: 20 }, { fill: color.white, stroke: color.faint, width: 5 })
      const p = line ? 0.03 : arrive(t, q.all, 1.4)
      box(ctx, { x: 260, y: 590, w: Math.max(30, 1400 * p), h: 110, r: 20 }, { fill: line ? color.sky : color.warn })
      text(ctx, line ? '메모리: 한 줄만큼' : p > 0.5 ? '메모리: 3GB 를 모두' : '메모리', 260, 770, {
        size: 46,
        weight: 800,
        fill: line ? color.sky : color.warn,
      })
      layer(ctx, { alpha: on(q.same) }, () =>
        text(ctx, '파일이 30GB 여도 그대로', 1660, 770, { size: 46, weight: 800, align: 'right', fill: color.sky }),
      )
    })
    S('graph', 'end', () => {
      layer(ctx, { alpha: arrive(t, q._graph + 0.1) }, () =>
        graph(
          ctx,
          190,
          '계단처럼 계속',
          (u) => 0.12 + Math.floor(u * 6) * 0.15,
          arrive(t, q.stair - 0.4, 1.4),
          color.warn,
        ),
      )
      layer(ctx, { alpha: arrive(t, q._graph + 0.4) }, () =>
        graph(
          ctx,
          1010,
          '어떤 때만',
          (u) => 0.15 + 0.75 * Math.exp(-(((u - 0.6) / 0.05) ** 2)),
          arrive(t, q.spike - 0.2, 1.4),
          color.sky,
        ),
      )
      layer(ctx, { alpha: on(q.stair + 0.8) }, () =>
        text(ctx, '새고 있어요', 550, 760, { size: 50, weight: 800, align: 'center', fill: color.warn }),
      )
      layer(ctx, { alpha: on(q.spike + 0.9) }, () =>
        text(ctx, '큰 데이터가 지나갔어요', 1370, 760, { size: 50, weight: 800, align: 'center', fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.8 },
    { kind: 'thud', at: 1.85 },
    { kind: 'tick', at: q.link },
    { kind: 'low', at: q.out },
    { kind: 'thud', at: q.slow },
    { kind: 'thud', at: q.kill + 0.4 },
    { kind: 'low', at: q.num },
    { kind: 'low', at: q.all },
    { kind: 'chime', at: q._line + 0.2 },
    { kind: 'pop', at: q.same, up: 1 },
    { kind: 'slide', at: q.stair },
    { kind: 'slide', at: q.spike },
  ],
})
