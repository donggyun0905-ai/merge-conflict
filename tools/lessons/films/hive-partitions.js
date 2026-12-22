// 교육 영상 "Hive 파티션" 의 그림: 폴더와 설명 → 하루 폴더만 → 함수를 씌우면 전부 → 등록 안 된 폴더 → 표를 지워도 파일은 남음.
import script from './hive-partitions.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['하루 치만 셌는데', '1년 치를 읽었대요'],
  cues: (w) => ({
    hive: w('file', '하이브는'),
    only: w('part', '그 폴더만'),
    fn: w('fn', '함수를'),
    all: w('fn', '전부'),
    range: w('raw', '언제부터'),
    miss: w('reg', '조회에'),
    reg: w('reg', '적재 끝에'),
    drop: w('drop', '외부'),
    stay: w('drop', '파일은 그대로'),
  }),
  rules: [
    ['날짜', '날짜 열은', '함수 없이 그대로', "dt BETWEEN '2026-03-01' AND '2026-03-31'"],
    ['새', '새 폴더는', '등록까지', 'MSCK REPAIR TABLE app_events'],
  ],
  turn: 'part',
  hard: 'fn',
  poster: (q) => q.all + 1,
  body(ctx, t, q, { on, S }) {
    const folders = (y, lit, extra) =>
      Array.from({ length: 12 }, (_, i) => {
        const v = lit(i)
        const [x, yy] = [170 + (i % 6) * 270, y + Math.floor(i / 6) * 175]
        layer(ctx, { alpha: v === 0 ? 0.45 : 1 }, () => {
          box(
            ctx,
            { x, y: yy - 14, w: 90, h: 34, r: 8 },
            { fill: v === 1 ? color.sky : v === 2 ? color.warn : color.skyMid },
          )
          box(
            ctx,
            { x, y: yy, w: 245, h: 145, r: 14 },
            {
              fill: v === 1 ? color.sky : v === 2 ? color.warn : color.skySoft,
              stroke: v === 1 ? color.sky : v === 2 ? color.warn : color.skyMid,
              width: 4,
            },
          )
          text(ctx, extra?.(i) ?? `03-${String(i + 1).padStart(2, '0')}`, x + 122, yy + 92, {
            size: 50,
            font: MONO,
            weight: 700,
            align: 'center',
            fill: v ? color.white : color.ink,
          })
        })
      })
    S('ask', 'file', () => {
      text(ctx, '읽은 양', 130, 500, { size: 46, weight: 700, fill: color.gray })
      ;[
        ['하루 치라면', 3, color.sky],
        ['실제로', 960, color.warn],
      ].forEach(([s, w, c], i) => {
        text(ctx, s, 130, 580 + i * 160, { size: 42, weight: 700 })
        box(ctx, { x: 130, y: 600 + i * 160, w: Math.max(8, w * on(0.8 + i, 1.2)), h: 70, r: 12 }, { fill: c })
      })
    })
    S('file', 'part', () => {
      ;['part-0.csv', 'part-1.csv', 'part-2.csv'].forEach((s, i) =>
        card(ctx, { x: 170, y: 200 + i * 205, w: 560, h: 170 }, s, 'HDFS', { size: 52, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.hive) }, () => {
        arrow(ctx, [1060, 480], [760, 480], on(q.hive), { width: 11 })
        card(ctx, { x: 1080, y: 290, w: 660, h: 380 }, 'app_events 라는 표', 'user_id · event · ts', { size: 60 })
        chip(ctx, 'Hive: 설명', 1410, 740, { size: 46, fill: color.sky })
      })
    })
    S('part', 'reg', () => {
      const f = t > q._fn && t < q._raw
      const r = t > q._raw
      const line =
        f || (r && t < q.range)
          ? "WHERE substr(dt, 6, 2) = '03'"
          : r
            ? "WHERE dt BETWEEN '2026-03-01' AND '2026-03-05'"
            : "WHERE dt = '2026-03-06'"
      code(ctx, [line], 260, 165, 1400, { size: 48, hot: f ? [] : [0] })
      folders(360, (i) =>
        f ? (t > q.all + i * 0.05 ? 2 : 0) : r ? (t > q.range ? (i < 5 ? 1 : 0) : 2) : t > q.only && i === 5 ? 1 : 0,
      )
    })
    note(ctx, t, '어느 폴더인지 몰라서 전부', q.all + 0.5, q._raw, { y: 790, fill: color.warn, size: 48 })
    note(ctx, t, '그 폴더만 열어요', q.only, q._fn, { y: 790, fill: color.sky, size: 48 })
    S('reg', 'drop', () => {
      const ok = t > q.reg + 0.6
      folders(200, (i) => (i === 11 ? (ok ? 1 : 2) : 0))
      layer(ctx, { alpha: arrive(t, q.miss) * (ok ? 0 : 1) }, () =>
        chip(ctx, '메타스토어가 모르는 폴더', 1440, 580, { size: 42, fill: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.reg) }, () =>
        code(ctx, ['MSCK REPAIR TABLE app_events;'], 460, 650, 1000, { size: 50, hot: [0] }),
      )
    })
    S('drop', 'end', () => {
      const p = on(q.drop + 0.4, 0.6)
      layer(ctx, { alpha: 1 - p * 0.85 }, () =>
        card(ctx, { x: 180, y: 320, w: 680, h: 260 }, 'app_events', '설명 (메타스토어)', {
          size: 66,
          tone: color.gray,
        }),
      )
      layer(ctx, { alpha: arrive(t, q.drop) }, () =>
        chip(ctx, 'DROP TABLE', 520, 680, { size: 48, font: MONO, fill: color.warn }),
      )
      card(ctx, { x: 1060, y: 320, w: 680, h: 260 }, '폴더와 파일', t > q.stay ? '그대로' : 'HDFS', {
        size: 66,
        fill: t > q.stay ? color.skySoft : color.white,
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.4 },
    { kind: 'pop', at: q.hive },
    { kind: 'chime', at: q.only },
    { kind: 'tick', at: q.fn },
    { kind: 'thud', at: q.all + 0.3 },
    { kind: 'chime', at: q.range },
    { kind: 'low', at: q.miss },
    { kind: 'chime', at: q.reg + 0.6, soft: true },
    { kind: 'thud', at: q.drop + 0.4 },
    { kind: 'pop', at: q.stay },
  ],
})
