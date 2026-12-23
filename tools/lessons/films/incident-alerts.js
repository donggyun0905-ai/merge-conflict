// 교육 영상 "알림" 의 그림: 쏟아지는 알림 → 식 하나 → 잠깐 튄 것 → for 5m → pending · firing → 라벨로 나뉘는 길.
import script from './incident-alerts.script.js'
import { arrive, arrow, box, chip, color, curve, layer, MONO, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['하룻밤에', '알림 200개'],
  cues: (w) => ({
    expr: w('rule', '남은'),
    ring: w('rule', '울려요'),
    pop1: w('spike', '잠깐'),
    tired: w('spike', '사람이'),
    five: w('for', '오 분'),
    pass: w('for', '잠깐 튄'),
    pend: w('state', '펜딩'),
    fire: w('state', '파이어링'),
    page: w('route', '급한 건'),
    room: w('route', '덜'),
    del: w('act', '지우세요'),
  }),
  rules: [
    ['잠깐은', '잠깐 튄 건', 'for 로 참아 주기', 'for: 5m'],
    ['급한', '깨우는 건', '급한 것만', 'severity: page 는 전화, warning 은 채팅방'],
  ],
  turn: 'rule',
  hard: 'spike',
  poster: (q) => q.fire + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'rule', () =>
      Array.from({ length: 24 }, (_, i) =>
        layer(ctx, { alpha: arrive(t, 0.4 + i * 0.07) }, () =>
          box(
            ctx,
            { x: 120 + (i % 8) * 134, y: 450 + Math.floor(i / 8) * 124, w: 116, h: 104, r: 16 },
            { fill: i === 13 ? color.warn : color.skyMid },
          ),
        ),
      ),
    )
    S('rule', 'route', () => {
      const y0 = 700
      const lim = 520
      const val = (u) => (u < 0.2 || (u > 0.26 && u < 0.6) ? 90 : u < 0.26 ? 330 : 330 + Math.sin(u * 60) * 12)
      if (t < q._spike) code(ctx, ['남은 디스크 / 전체 < 0.2'], 410, 170, 1100, { size: 54, hot: [0] })
      const p = t > q._for ? on(q._for + 0.2, 6) : on(q._rule + 0.3, 2.4) * 0.5
      const only = t < q._spike
      layer(ctx, { alpha: arrive(t, q._rule) }, () => {
        box(ctx, { x: 200, y: y0, w: 1520, h: 8, r: 4 }, { fill: color.ink })
        text(ctx, '쓴 디스크', 200, 760, { size: 40, weight: 700, fill: color.gray })
        ctx.save()
        ctx.setLineDash([20, 16])
        ctx.strokeStyle = color.warn
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.moveTo(200, lim)
        ctx.lineTo(1720, lim)
        ctx.stroke()
        ctx.restore()
        text(ctx, '80%', 1735, lim + 14, { size: 38, weight: 700, fill: color.warn })
        ctx.save()
        ctx.strokeStyle = color.sky
        ctx.lineWidth = 12
        ctx.lineJoin = 'round'
        ctx.beginPath()
        for (let i = 0; i <= 200 * p; i++) {
          const u = i / 200
          const y = y0 - val(u)
          if (i) ctx.lineTo(200 + u * 1520, y)
          else ctx.moveTo(200, y)
        }
        ctx.stroke()
        ctx.restore()
      })
      const spike = arrive(t, only ? q.ring : q.pop1)
      if (t < q._for) layer(ctx, { alpha: spike }, () => chip(ctx, '울림!', 760, 400, { size: 46, fill: color.warn }))
      else {
        chip(ctx, 'for: 5m', 960, 180, { size: 56, font: MONO, fill: color.sky })
        layer(ctx, { alpha: arrive(t, q.pass) }, () =>
          chip(ctx, '그냥 지나감', 800, 400, { size: 42, fill: color.gray }),
        )
        const w = on(q._state, q.fire - q._state) * 380
        if (t > q._state) {
          box(ctx, { x: 1120, y: 760, w: 380, h: 70, r: 16 }, { fill: color.white, stroke: color.sky, width: 5 })
          box(ctx, { x: 1120, y: 760, w, h: 70, r: 16 }, { fill: t > q.fire ? color.warn : color.sky })
          chip(ctx, t > q.fire ? 'firing' : 'pending', 960, 796, {
            size: 46,
            font: MONO,
            fill: t > q.fire ? color.warn : color.sky,
          })
          text(ctx, '5분', 1530, 812, { size: 46, weight: 700 })
        }
      }
    })
    S('route', 'act', () => {
      card(ctx, { x: 130, y: 380, w: 480, h: 200 }, '알림', '라벨을 봐요', { size: 62, tone: color.ink })
      ;[
        ['severity: page', '당번의 전화', '바로 깨움', q.page, 230, color.warn],
        ['severity: warning', '팀 채팅방', '아침에 봄', q.room, 560, color.sky],
      ].forEach(([l, h, s, at, y, c]) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          curve(ctx, [620, 480], [1190, y + 95], 1, { stroke: c, width: 10 })
          card(ctx, { x: 1210, y, w: 560, h: 190 }, h, s, { size: 58, tone: c })
          chip(ctx, l, 900, y === 230 ? 290 : 730, { size: 40, font: MONO, fill: c })
        }),
      )
    })
    S('act', 'end', () =>
      [
        ['디스크 20% 밑', '옛 로그 지우기', 0],
        ['CPU 잠깐 70%', '할 일 없음', 1],
        ['백업 실패', '다시 돌리기', 0],
      ].forEach(([a, b, no], i) =>
        layer(ctx, { alpha: arrive(t, q._act + 0.2 + i * 0.25) * (no ? 1 - on(q.del) * 0.8 : 1) }, () => {
          card(ctx, { x: 200, y: 200 + i * 210, w: 680, h: 175 }, a, '', {
            size: 56,
            tone: no ? color.gray : color.sky,
          })
          arrow(ctx, [900, 288 + i * 210], [1020, 288 + i * 210], 1, { width: 9, stroke: no ? color.gray : color.sky })
          card(ctx, { x: 1040, y: 200 + i * 210, w: 680, h: 175 }, b, '', {
            size: 56,
            tone: no ? color.gray : color.sky,
          })
        }),
      ),
    )
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.4 },
    { kind: 'tick', at: 1 },
    { kind: 'low', at: q.ring },
    { kind: 'low', at: q.tired },
    { kind: 'pop', at: q.five },
    { kind: 'chime', at: q.pass, soft: true },
    { kind: 'thud', at: q.fire },
    { kind: 'slide', at: q.page },
    { kind: 'slide', at: q.room },
    { kind: 'thud', at: q.del },
  ],
})
