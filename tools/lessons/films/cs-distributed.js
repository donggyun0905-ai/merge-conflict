// 교육 영상 "복제와 샤딩" 의 그림: 원본과 복제본 → 늦게 닿음 → 나눠 담은 샤드 → 날짜와 회원 번호 → 끊김 → 순서.
import script from './cs-distributed.script.js'
import { arrive, arrow, box, chip, clamp, color, layer, mix, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const STEPS = ['인덱스', '캐시', '읽기 복제본', '더 큰 서버', '샤딩']

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['고쳤는데 가끔', '옛날 사진이 나와요'],
  cues: (w) => ({
    copy: w('rep', '여러 대에'),
    write: w('rep', '쓰기는'),
    read: w('rep', '읽기는'),
    slow: w('lag', '조금'),
    old: w('lag', '옛날'),
    mine: w('lag', '내가'),
    split: w('shard', '나눠요'),
    date: w('key', '날짜로'),
    hot: w('key', '몰려요'),
    id: w('key', '회원 번호로'),
    cut: w('cap', '끊기면'),
    stop: w('cap', '틀린'),
    ans: w('cap', '조금 옛날'),
    use: w('cap', '잔액은'),
    ladder: w('first', '인덱스'),
  }),
  rules: [
    ['읽기가', '읽기가 많으면', '복제', '내가 쓴 것은 원본에서'],
    ['쓰기가', '쓰기가 넘치면', '샤딩, 맨 마지막에', '키는 고르게 퍼지는 것'],
  ],
  turn: 'shard',
  hard: 'lag',
  poster: (q) => q.old + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'rep', () =>
      [
        ['고침', '새 사진', color.sky],
        ['새로고침', '옛날 사진?', color.warn],
      ].forEach(([a, b, tone], i) =>
        layer(ctx, { alpha: arrive(t, 0.7 + i * 1.6) }, () =>
          card(ctx, { x: 120 + i * 560, y: 490, w: 510, h: 210 }, a, b, {
            size: 56,
            tone,
            fill: i ? color.warnSoft : color.white,
          }),
        ),
      ),
    )
    S('rep', 'shard', () => {
      const lag = t > q._lag
      const mine = t > q.mine
      card(ctx, { x: 740, y: 200, w: 440, h: 190 }, '원본', lag ? '새 사진' : '쓰기', { size: 56, tone: color.ink })
      ;[0, 1, 2].forEach((i) => {
        const x = 210 + i * 540
        const late = lag && i === 2
        layer(ctx, { alpha: arrive(t, q.copy + i * 0.15) }, () => {
          arrow(ctx, [960, 400], [x + 210, 560], lag ? (late ? 0.55 : 1) : 1, {
            width: 8,
            stroke: late ? color.warn : color.sky,
            ...(late ? { dash: [18, 14] } : {}),
          })
          card(
            ctx,
            { x, y: 570, w: 420, h: 180 },
            `복제본 ${i + 1}`,
            lag ? (late && t > q.slow ? '옛날 사진' : '새 사진') : '읽기',
            { size: 50, tone: late ? color.warn : color.sky, fill: late ? color.warnSoft : color.white },
          )
        })
      })
      layer(ctx, { alpha: on(q.write) * (lag ? 0 : 1) }, () => {
        arrow(ctx, [430, 295], [720, 295], 1, { width: 10, stroke: color.ink })
        chip(ctx, '쓰기', 340, 295, { size: 42 })
      })
      layer(ctx, { alpha: on(q.old) * (1 - on(q.mine)) }, () => {
        chip(ctx, '나', 1500, 470, { size: 42, fill: color.warn })
        arrow(ctx, [1500, 510], [1500, 565], 1, { width: 9, stroke: color.warn })
      })
      if (mine)
        layer(ctx, { alpha: on(q.mine) }, () => {
          chip(ctx, '나', 1540, 295, { size: 42, fill: color.sky })
          arrow(ctx, [1480, 295], [1200, 295], 1, { width: 10 })
        })
    })
    note(ctx, t, '아직 안 닿은 복제본에서 읽었어요', q.old, q.mine, { y: 845, fill: color.warn, size: 44 })
    note(ctx, t, '내가 쓴 것은 원본에서 읽기', q.mine, q._shard, { y: 845, fill: color.sky, size: 44 })
    S('shard', 'cap', () => {
      const keyed = t > q._key
      const byId = t > q.id
      const load = !keyed ? [4, 4, 4] : byId ? [4, 4, 4] : [1, 1, 1 + Math.floor(clamp((t - q.hot + 0.6) / 1.2) * 9)]
      ;[0, 1, 2].forEach((i) => {
        const x = 210 + i * 540
        const hot = load[i] > 6
        const p = keyed ? 1 : arrive(t, q.split + i * 0.15)
        layer(ctx, { alpha: p }, () => {
          box(
            ctx,
            { x: mix(750, x, p), y: 300, w: 420, h: 370, r: 28 },
            { fill: hot ? color.warnSoft : color.white, stroke: hot ? color.warn : color.sky, width: 7, shadow: true },
          )
          chip(
            ctx,
            !keyed
              ? `샤드 ${i + 1}`
              : byId
                ? `회원 ${['0, 3, 6 …', '1, 4, 7 …', '2, 5, 8 …'][i]}`
                : ['그제', '어제', '오늘'][i],
            mix(960, x + 210, p),
            300,
            { size: 38, fill: hot ? color.warn : color.ink },
          )
          for (let k = 0; k < load[i]; k++)
            box(
              ctx,
              { x: x + 45 + (k % 5) * 68, y: 390 + Math.floor(k / 5) * 100, w: 56, h: 76, r: 12 },
              { fill: hot ? color.warn : color.skyMid },
            )
        })
      })
    })
    note(ctx, t, '날짜로: 오늘만 바빠요', q.hot, q.id, { y: 790, fill: color.warn, size: 48 })
    note(ctx, t, '회원 번호로: 고르게', q.id, q._cap, { y: 790, fill: color.sky, size: 48 })
    S('cap', 'first', () => {
      card(ctx, { x: 260, y: 180, w: 420, h: 170 }, '서버 1', '', { size: 52, tone: color.ink })
      card(ctx, { x: 1240, y: 180, w: 420, h: 170 }, '서버 2', '', { size: 52, tone: color.ink })
      const c = on(q.cut)
      arrow(ctx, [700, 265], [mix(1220, 900, c), 265], 1, { width: 10, stroke: c ? color.warn : color.sky })
      layer(ctx, { alpha: c }, () => chip(ctx, '끊김', 1070, 265, { size: 44, fill: color.warn }))
      ;[
        ['답하지 않기', '틀릴 바엔', '통장 잔액', q.stop],
        ['옛날 답이라도', '조금 늦어도', '좋아요 수', q.ans],
      ].forEach(([a, b, c2, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const x = 200 + i * 800
          card(ctx, { x, y: 470, w: 720, h: 190 }, a, b, { size: 56, tone: i ? color.sky : color.ink })
          layer(ctx, { alpha: on(q.use + i * 0.8) }, () =>
            chip(ctx, c2, x + 360, 750, { size: 46, fill: i ? color.sky : color.ink }),
          )
        }),
      )
    })
    S('first', 'end', () =>
      STEPS.forEach((s, i) => {
        const last = i === 4
        layer(ctx, { alpha: arrive(t, last ? q.ladder + 3 : q.ladder + i * 0.6) }, () => {
          const y = 700 - i * 130
          box(
            ctx,
            { x: 330 + i * 190, y, w: 470, h: 112, r: 22 },
            {
              fill: last ? color.warnSoft : color.white,
              stroke: last ? color.warn : color.sky,
              width: 6,
              shadow: true,
            },
          )
          text(ctx, `${i + 1}. ${s}`, 565 + i * 190, y + 74, {
            size: 48,
            weight: 800,
            align: 'center',
            fill: last ? color.warn : color.ink,
          })
        })
      }),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: 2.3 },
    { kind: 'pop', at: q.copy },
    { kind: 'tick', at: q.write },
    { kind: 'thud', at: q.old },
    { kind: 'chime', at: q.mine },
    { kind: 'slide', at: q.split },
    { kind: 'thud', at: q.hot },
    { kind: 'chime', at: q.id },
    { kind: 'thud', at: q.cut },
    { kind: 'pop', at: q.stop },
    { kind: 'pop', at: q.ans, up: 1 },
    ...[0, 1, 2, 3].map((i) => ({ kind: 'pop', at: q.ladder + i * 0.6, up: i })),
    { kind: 'low', at: q.ladder + 3 },
  ],
})
