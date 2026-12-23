// 면접 5 "인덱스는 왜 빠를까" 의 그림: 세 층짜리 나무를 타고 내려가기 → 소용없는 세 경우 → 쓰기 비용 → 다른 방법과 견주기.
import script from './iv-index.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { bar, code, interview, ways } from '../interview.js'

export { script }

// The path to 강남: which box of each level, and what it narrows to.
const LEVELS = [
  { y: 200, n: 1, go: 0, left: '1,000,000줄' },
  { y: 400, n: 5, go: 1, left: '3,000줄' },
  { y: 600, n: 9, go: 2, left: '한 쪽' },
]
const boxOf = (l, i) => {
  const { n, y } = LEVELS[l]
  const w = l === 2 ? 118 : 170
  const gap = l === 2 ? 28 : 70
  return { x: 700 - (n * w + (n - 1) * gap) / 2 + i * (w + gap), y, w, h: 100 }
}

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '윤성호 · DBA',
  question: ['인덱스를 걸면', '왜 빨라지나요?'],
  weak: { text: '찾아보기 같아서요', word: '찾아보기' },
  rail: [
    ['tree', '왜 빠른지'],
    ['when', '언제 안 되는지'],
    ['cost', '무엇을 내주는지'],
    ['other', '다른 방법'],
  ],
  bones: [
    ['왜 빠른지', '왜 빠른지', '갈림길 서너 번'],
    ['언제', '언제 안 되는지', '절반 · 함수 · 앞 열'],
    ['무엇을', '무엇을 내주는지', '쓰기가 느려져요'],
  ],
  turn: 'when',
  cues: (w) => ({
    fork: w('tree', '갈림길을'),
    name: w('tree', '비 트리'),
    narrow: w('down', '수백'),
    few: w('down', '서너'),
    all: w('many', '다 읽는'),
    wrap: w('func', '감싸면'),
    miss: w('left', '없으면'),
    book: w('left', '성을'),
    write: w('cost', '쓰기가'),
    pre: w('other', '미리'),
    part: w('other', '파티션도'),
  }),
  body(ctx, t, q, { on, S }) {
    S('tree', 'when', () => {
      const step = [on(q._down + 0.3), on(q.narrow), on(q.few)]
      LEVELS.forEach((lv, l) => {
        for (let i = 0; i < lv.n; i++) {
          const b = boxOf(l, i)
          layer(ctx, { alpha: arrive(t, (l === 2 ? q._tree + 0.3 : q.fork) + (2 - l) * 0.35 + i * 0.05) }, () => {
            if (l) {
              const p = boxOf(l - 1, l === 1 ? 0 : Math.min(4, Math.floor(i / 2)))
              const hot = i === lv.go && step[l] > 0.5
              arrow(ctx, [p.x + p.w / 2, p.y + 104], [b.x + b.w / 2, b.y - 6], 1, {
                width: hot ? 9 : 3,
                stroke: hot ? color.sky : color.faint,
              })
            }
            const lit = i === lv.go ? step[l] : 0
            box(
              ctx,
              { ...b, r: 14 },
              { fill: lit > 0.5 ? color.sky : color.white, stroke: lit > 0.5 ? color.sky : color.gray, width: 4 },
            )
            const name =
              l === 2
                ? '가락 가산 강남 구로 도봉 마포 사당 역삼 종로'.split(' ')[i]
                : l === 1
                  ? ['가~', '강~', '도~', '사~', '자~'][i]
                  : '가 ~ 하'
            text(ctx, name, b.x + b.w / 2, b.y + 64, {
              size: 40,
              weight: 800,
              align: 'center',
              fill: lit > 0.5 ? color.white : color.ink,
            })
          })
        }
        layer(ctx, { alpha: step[l] }, () =>
          text(ctx, lv.left, 1480, lv.y + 66, { size: 54, weight: 800, fill: color.sky }),
        )
      })
      layer(ctx, { alpha: on(q._down) }, () =>
        text(ctx, '남은 범위', 1480, 190, { size: 34, weight: 700, fill: color.gray }),
      )
    })
    note(ctx, t, 'B-tree', q.name, q._down, { y: 790, fill: color.sky, size: 48 })
    note(ctx, t, '100만 줄도 서너 번', q.few, q._when, { y: 790, fill: color.sky, size: 48 })

    S('when', 'many', () => {
      text(ctx, '그럼, 언제 소용이 없나요?', 960, 480, { size: 84, weight: 800, align: 'center' })
      layer(ctx, { alpha: on(q._when + 0.6) }, () => chip(ctx, '꼬리 질문', 960, 320, { size: 46, fill: color.sky }))
    })
    S('when', 'cost', () => {
      const now = ['many', 'func', 'left'].findLastIndex((id) => t > q[`_${id}`])
      ways(ctx, t, [
        {
          at: q._many,
          head: '절반을 가져올 때',
          lit: now === 0 ? 1 : 0,
          plus: '다 읽는 게 더 빨라요',
          plusAt: q.all,
          draw(c, x, y, w) {
            for (let i = 0; i < 40; i++)
              box(
                c,
                { x: x + w / 2 - 195 + (i % 10) * 40, y: y + 40 + Math.floor(i / 10) * 50, w: 32, h: 40, r: 6 },
                { fill: (i * 7) % 2 ? color.warn : '#d5dce2' },
              )
          },
        },
        {
          at: q._func,
          head: '열을 감쌀 때',
          lit: now === 1 ? 1 : 0,
          plus: '열은 그대로 두고 범위로',
          plusAt: q.wrap + 1,
          draw(c, x, y, w) {
            code(c, ['WHERE date(at)', "  = '2026-03-04'"], x + 30, y + 50, w - 60, { size: 38, hot: [0] })
          },
        },
        {
          at: q._left,
          head: '앞 열이 없을 때',
          lit: now === 2 ? 1 : 0,
          plus: '성을 모르고 전화번호부 찾기',
          plusAt: q.book,
          draw(c, x, y, w) {
            text(c, '(성, 이름) 인덱스', x + w / 2, y + 50, {
              size: 38,
              weight: 700,
              align: 'center',
              fill: color.gray,
            })
            ;['성', '이름'].forEach((s, i) => {
              const gone = i === 0 && t > q.miss
              box(
                c,
                { x: x + w / 2 - 210 + i * 220, y: y + 90, w: 200, h: 110, r: 16 },
                {
                  fill: gone ? color.white : color.sky,
                  stroke: gone ? color.warn : color.sky,
                  width: 5,
                  dash: gone ? [14, 12] : undefined,
                },
              )
              text(c, gone ? '없음' : s, x + w / 2 - 110 + i * 220, y + 162, {
                size: 46,
                weight: 800,
                align: 'center',
                fill: gone ? color.warn : color.white,
              })
            })
          },
        },
      ])
    })
    S('cost', 'other', () => {
      text(ctx, '줄 하나 넣을 때 고칠 것', 960, 270, { size: 50, weight: 800, align: 'center' })
      ;[
        ['인덱스 없음', 1],
        ['인덱스 1개', 2],
        ['인덱스 3개', 4],
      ].forEach(([name, n], i) => {
        const a = arrive(t, q._cost + 0.4 + i * 0.6)
        layer(ctx, { alpha: a }, () =>
          bar(ctx, {
            x: 240,
            y: 340 + i * 130,
            w: 1300,
            h: 84,
            left: 330,
            name,
            p: (n / 4) * a,
            value: `${n}곳`,
            tone: i === 2 && t > q.write ? color.warn : color.sky,
          }),
        )
      })
    })
    S('other', null, () => {
      const card = (x, at, head, a, b) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x, y: 260, w: 520, h: 360, r: 28 },
            { fill: color.white, stroke: color.sky, width: 5, shadow: true },
          )
          text(ctx, a, x + 260, 350, { size: 40, weight: 700, align: 'center', fill: color.gray })
          text(ctx, head, x + 260, 455, { size: 56, weight: 800, align: 'center', fill: color.sky })
          text(ctx, b, x + 260, 550, { size: 34, font: MONO, weight: 600, align: 'center' })
        })
      card(140, q._other + 0.2, '인덱스', '몇 줄만 콕 집을 때', 'CREATE INDEX')
      card(700, q.pre - 0.4, '미리 계산', '매번 큰 집계를 할 때', 'MATERIALIZED VIEW')
      card(1260, q.part - 0.6, '파티션', '날짜로만 거를 때', 'PARTITION BY')
      layer(ctx, { alpha: on(q.part + 0.4) }, () =>
        chip(ctx, '무엇을 자주 하는지에 따라 달라요', 960, 760, { size: 48 }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'chime', at: q.name, soft: true },
    { kind: 'tick', at: q._down + 0.3 },
    { kind: 'tick', at: q.narrow, up: 2 },
    { kind: 'chime', at: q.few },
    { kind: 'pop', at: q._many },
    { kind: 'pop', at: q._func, up: 1 },
    { kind: 'pop', at: q._left, up: 2 },
    { kind: 'low', at: q.miss },
    { kind: 'low', at: q.write },
    { kind: 'pop', at: q.pre },
    { kind: 'pop', at: q.part, up: 2 },
  ],
})
