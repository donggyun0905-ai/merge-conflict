// 교육 영상 "Airflow" 의 그림: 빈 7일 칸 → 파일과 꺾쇠 → 화살표가 순서 → ds 와 오늘 → clear → backfill.
import script from './airflow-dags.script.js'
import { arrive, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['오늘은 10일,', '빈 건 7일 치'],
  cues: (w) => ({
    file: w('file', '파이썬'),
    link: w('file', '꺾쇠'),
    loose: w('arrow', '안 이으면'),
    ds: w('ds', '십일에'),
    seven: w('ds', '디에스는 칠일'),
    bad: w('today', '칠일 치가'),
    clr: w('clear', '클리어'),
    down: w('clear', '뒤 작업까지'),
    fill: w('back', '빈 날만'),
    skip: w('back', '건너뛰어요'),
  }),
  rules: [
    ['화살표로', '날짜는', '오늘이 아니라 ds', 'out/{{ ds }}.csv'],
    ['고쳤으면', '고친 다음', 'clear, 밀렸으면 backfill', '뒤 작업까지 다시 돌아요'],
  ],
  turn: 'file',
  poster: (q) => q.down + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'file', () =>
      ['5일', '6일', '7일', '8일', '9일'].forEach((d, i) =>
        layer(ctx, { alpha: arrive(t, 0.4 + i * 0.12) }, () => {
          box(
            ctx,
            { x: 120 + i * 215, y: 480, w: 190, h: 190, r: 22 },
            { fill: i === 2 ? color.warnSoft : color.sky, stroke: i === 2 ? color.warn : color.sky, width: 6 },
          )
          text(ctx, i === 2 ? '빔' : '끝', 215 + i * 215, 595, {
            size: 54,
            weight: 800,
            align: 'center',
            fill: i === 2 ? color.warn : color.white,
          })
          text(ctx, d, 215 + i * 215, 735, { size: 46, weight: 700, align: 'center' })
        }),
      ),
    )
    S('file', 'ds', () => {
      const a = t > q._arrow
      const loose = t > q.loose
      code(
        ctx,
        [
          'with DAG("daily_settlement") as dag:',
          '    fetch = PythonOperator(…)',
          '    build = PythonOperator(…)',
          loose ? '' : t > q.link ? '    fetch >> build' : '',
        ],
        260,
        160,
        1400,
        { size: 46, hot: t > q.link && !loose ? [3] : [] },
      )
      const p = loose ? on(q.loose + 0.3, 1.4) : a ? on(q._arrow + 0.3, 2) : 0
      ;['fetch', 'build'].forEach((n, i) => {
        const start = loose ? 0 : i * 0.5
        const w = Math.max(0, Math.min(0.5, p - start)) * 2
        text(ctx, n, 280, 640 + i * 130, { size: 48, font: MONO, weight: 700 })
        box(
          ctx,
          { x: 500 + start * 1100, y: 585 + i * 130, w: Math.max(1, w * 540), h: 84, r: 14 },
          { fill: loose && i ? color.warn : color.sky },
        )
      })
    })
    note(ctx, t, '받기도 전에 만들기 시작', q.loose + 1, q._ds, { x: 1420, y: 758, fill: color.warn, size: 42 })
    S('ds', 'clear', () => {
      const bad = t > q._today
      ;[
        ['돌린 날', '10일', q.ds],
        ['ds (그날 치)', '7일', q.seven],
      ].forEach(([h, v, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 250 + i * 740, y: 180, w: 680, h: 250 }, v, h, {
            size: 110,
            tone: i ? color.sky : color.gray,
          }),
        ),
      )
      if (bad) {
        layer(ctx, { alpha: arrive(t, q.bad) }, () => {
          code(ctx, ['out/{today}.csv'], 250, 500, 680, { size: 46 })
          card(ctx, { x: 250, y: 640, w: 680, h: 170 }, '10일 파일', '7일 치가 들어감', {
            size: 56,
            tone: color.warn,
            fill: color.warnSoft,
          })
        })
        layer(ctx, { alpha: arrive(t, q.bad + 1) }, () => {
          code(ctx, ['out/{ds}.csv'], 990, 500, 680, { size: 46, hot: [0] })
          card(ctx, { x: 990, y: 640, w: 680, h: 170 }, '7일 파일', '제자리', { size: 56 })
        })
      }
    })
    S('clear', 'end', () => {
      const b = t > q._back
      const days = ['5', '6', '7', '8', '9']
      ;['fetch', 'build', 'report'].forEach((n, r) => {
        text(ctx, n, 260, 375 + r * 170, { size: 48, font: MONO, weight: 700 })
        days.forEach((d, c) => {
          const at = b ? (c > 2 ? q.fill + (c - 3) * 0.7 + r * 0.2 : -9) : c === 2 ? q.down + r * 0.3 : c > 2 ? 9e9 : -9
          const done = t > at
          const cleared = c === 2 && t > q.clr
          const fail = !done && c === 2 && !cleared
          box(
            ctx,
            { x: 540 + c * 225, y: 285 + r * 170, w: 200, h: 145, r: 20 },
            {
              fill: done ? color.sky : fail ? (r ? color.faint : color.warn) : color.white,
              stroke: c === 2 && !b ? color.ink : color.faint,
              width: 6,
            },
          )
          if (!r) text(ctx, `${d}일`, 640 + c * 225, 250, { size: 46, weight: 700, align: 'center' })
        })
      })
      chip(ctx, b ? 'backfill -s 5일 -e 9일' : 'clear 7일', 960, 160, { size: 46, font: MONO, fill: color.sky })
    })
    note(ctx, t, '이미 된 날은 그대로', q.skip, q._end, { x: 855, y: 855, fill: color.ink, size: 46 })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.7 },
    { kind: 'pop', at: q.file },
    { kind: 'tick', at: q.link },
    { kind: 'low', at: q.loose + 1 },
    { kind: 'pop', at: q.ds },
    { kind: 'chime', at: q.seven },
    { kind: 'thud', at: q.bad },
    { kind: 'tick', at: q.clr },
    { kind: 'chime', at: q.down },
    { kind: 'slide', at: q.fill },
    { kind: 'pop', at: q.skip },
  ],
})
