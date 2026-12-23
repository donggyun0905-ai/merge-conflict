// 교육 영상 "흐름 관리" 의 그림: 따로 도는 작업 → 화살표로 잇기 → 실패하면 멈춤 → 재시도 → 실행 날짜 → 건너뛴 검사.
import script from './orchestration.script.js'
import { arrive, arrow, box, chip, color, curve, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

/** One job of the DAG in its place; st: 0 waiting, 1 done, 2 failed, 3 never started. */
const flowOne = (ctx, i, name, st) => {
  if (i)
    arrow(ctx, [60 + i * 435, 430], [106 + i * 435, 430], 1, { width: 9, stroke: st === 3 ? color.gray : color.sky })
  layer(ctx, { alpha: st === 3 ? 0.4 : 1 }, () =>
    card(ctx, { x: 110 + i * 435, y: 325, w: 380, h: 210 }, name, ['대기', '끝', '실패', '시작 안 함'][st], {
      size: 62,
      tone: [color.gray, color.sky, color.warn, color.gray][st],
      fill: [color.white, color.skySoft, color.warnSoft, color.white][st],
    }),
  )
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['검사에서 걸린 게', '왜 나갔을까요?'],
  cues: (w) => ({
    apart: w('order', '따로'),
    ran: w('order', '뒤는'),
    a1: w('dag', '적재'),
    a2: w('dag', '검사'),
    a3: w('dag', '표'),
    a4: w('dag', '대시보드'),
    dag: w('dag', '대그예요'),
    halt: w('stop', '멈춰요'),
    again: w('retry', '알아서'),
    day: w('date', '삼월'),
    any: w('date', '언제'),
    skip: w('hand', '검사만'),
    whole: w('hand', '처음부터요'),
  }),
  rules: [
    ['순서를', '작업은', '화살표로 잇기', '앞이 실패하면 뒤는 시작 안 함'],
    ['날짜로', '다시 돌릴 때', '날짜를 정해서 처음부터', '검사를 빼지 않아요'],
  ],
  turn: 'dag',
  hard: 'order',
  poster: (q) => q.halt + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'order', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 500, h: 220 }, '품질 검사', '실패', {
          size: 60,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
      layer(ctx, { alpha: arrive(t, 1.4) }, () =>
        card(ctx, { x: 680, y: 470, w: 500, h: 220 }, '대시보드', '새 숫자 올라감', { size: 60, tone: color.ink }),
      )
    })
    S('order', 'dag', () =>
      [
        ['검사', '02:00', 0.35, 1, q.apart],
        ['표 만들기', '02:10', 0.5, 0, q.ran],
      ].forEach(([n, h, w, bad, at], i) => {
        const y = 260 + i * 250
        text(ctx, n, 170, y + 85, { size: 54, weight: 800 })
        box(
          ctx,
          { x: 520 + i * 230, y, w: 1150 * w * on(at, 1.1), h: 130, r: 18 },
          { fill: bad ? color.warn : color.sky },
        )
        layer(ctx, { alpha: arrive(t, at) }, () =>
          text(ctx, h, 520 + i * 230, y + 180, { size: 42, weight: 700, fill: color.gray }),
        )
        layer(ctx, { alpha: arrive(t, at + 1) }, () =>
          chip(ctx, bad ? '실패' : '모르고 출발', 560 + i * 230 + 1150 * w, y + 65, {
            size: 44,
            fill: color.warn,
            align: 'left',
          }),
        )
      }),
    )
    S('dag', 'date', () => {
      const N = ['적재', '검사', '표', '대시보드']
      const at = [q.a1, q.a2, q.a3, q.a4]
      const s = t > q._stop
      const r = t > q._retry
      N.forEach((n, i) => {
        if (t < at[i]) return
        const st = r
          ? i === 0 && t < q.again
            ? 2
            : i === 0 || t > q.again + 0.6 + i * 0.4
              ? 1
              : 0
          : s
            ? [1, 2, t > q.halt ? 3 : 0, t > q.halt ? 3 : 0][i]
            : 0
        flowOne(ctx, i, n, st)
      })
      layer(ctx, { alpha: arrive(t, q.dag) * (s ? 0 : 1) }, () =>
        chip(ctx, 'DAG', 960, 690, { size: 64, fill: color.sky }),
      )
      if (r && t < q.again)
        layer(ctx, { alpha: arrive(t, q._retry) }, () =>
          chip(ctx, '네트워크 끊김', 300, 640, { size: 44, fill: color.warn }),
        )
      if (r)
        layer(ctx, { alpha: arrive(t, q.again) }, () =>
          chip(ctx, '5분 뒤 자동으로 다시', 390, 640, { size: 44, fill: color.sky }),
        )
    })
    note(ctx, t, '뒤는 시작하지 않아요', q.halt + 0.4, q._retry, { y: 690, fill: color.warn, size: 50 })
    S('date', 'hand', () => {
      ;[
        ['3월 5일에 돌림', 0],
        ['3월 9일에 다시', 1],
      ].forEach(([s, i]) => {
        const y = 230 + i * 270
        layer(ctx, { alpha: arrive(t, i ? q.any : q.day) }, () => {
          card(ctx, { x: 180, y, w: 620, h: 200 }, s, '실행 날짜 3월 4일', { size: 58, tone: color.ink })
          arrow(ctx, [820, y + 100], [1080, y + 100], 1, { width: 11 })
          card(ctx, { x: 1100, y, w: 620, h: 200 }, '3월 4일 데이터', '', { size: 62, fill: color.skySoft })
        })
      })
    })
    S('hand', 'end', () => {
      const ok = t > q.whole
      ;['적재', '검사', '표', '대시보드'].forEach((n, i) => {
        const sk = i === 1 && t > q.skip && !ok
        layer(ctx, { alpha: sk ? 0.3 : 1 }, () =>
          flowOne(ctx, i, n, ok ? (t > q.whole + i * 0.25 ? 1 : 0) : sk ? 3 : 0),
        )
      })
      if (!ok) {
        curve(ctx, [300, 560], [1170, 560], on(q.skip, 0.8), { stroke: color.warn, width: 11 })
        layer(ctx, { alpha: arrive(t, q.skip) }, () =>
          chip(ctx, '급해서 건너뜀', 735, 650, { size: 48, fill: color.warn }),
        )
      }
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 1.4 },
    { kind: 'low', at: q.apart + 1 },
    { kind: 'low', at: q.ran + 1 },
    { kind: 'pop', at: q.a1 },
    { kind: 'pop', at: q.a2, up: 1 },
    { kind: 'pop', at: q.a3, up: 2 },
    { kind: 'pop', at: q.a4, up: 3 },
    { kind: 'thud', at: q.halt },
    { kind: 'chime', at: q.again },
    { kind: 'pop', at: q.any },
    { kind: 'low', at: q.skip },
    { kind: 'chime', at: q.whole },
  ],
})
