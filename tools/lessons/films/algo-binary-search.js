// 교육 영상 "이진 탐색" 의 그림: 숫자 열여섯 칸이 계속 남아요. 가운데를 보고 반을 흐리게 → 네 번 → 10억도 30번 → 인덱스 → 정렬.
import script from './algo-binary-search.script.js'
import { arrive, arrow, box, chip, color, layer, mix, note, popIn, text } from '../draw.js'
import { bar } from '../interview.js'
import { card, cells, lecture } from '../lecture.js'

export { script }

const NUMS = [1, 3, 4, 6, 8, 11, 13, 16, 18, 19, 23, 38, 41, 47, 52, 60]
const MIXED = [23, 4, 60, 11, 1, 47, 8, 38, 16, 3, 52, 13, 19, 41, 6, 18]
const at = { x: 104, y: 380, w: 96, h: 110, gap: 12 }
const mid = (i) => at.x + i * 108 + 48

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['23은 어디 있을까?', '앞에서부터 보면 11번'],
  cues: (w) => ({
    see1: w('mid', '십육'),
    cut1: w('mid', '왼쪽'),
    see2: w('again', '가운데를'),
    cut2: w('again', '오른쪽을'),
    see3: w('found', '볼 때마다'),
    see4: w('found', '네 번이면'),
    many: w('big', '십억'),
    thirty: w('big', '서른'),
    twice: w('big', '두 배로'),
    down: w('index', '한 번에'),
    mess: w('sorted', '뒤죽박죽'),
    lost: w('sorted', '버릴'),
  }),
  rules: [
    ['순서가', '순서가 있으면', '가운데부터', '정렬되어 있어야 해요'],
    ['그리고', '볼 때마다', '틀린 절반을 버리기', '10억 개도 30번'],
  ],
  turn: 'found',
  poster: (q) => q.cut1 + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'mid', () =>
      cells(ctx, NUMS.map((n, i) => ({ s: String(n), fill: i === 10 ? color.skySoft : undefined })).slice(0, 11), {
        x: 120,
        y: 480,
        w: 88,
        h: 100,
        size: 38,
      }),
    )
    S('mid', 'big', () => {
      const lo = [0, 8, 8, 10][t < q.cut1 ? 0 : t < q.cut2 ? 1 : t < q.see3 + 0.7 ? 2 : 3]
      const hi = t < q.cut2 ? 15 : 10
      const looks = [
        [7, q.see1],
        [11, q.see2],
        [9, q.see3],
        [10, q.see4],
      ]
      const now = looks.findLast(([, s]) => t >= s)
      const done = t > q.see4 + 0.3
      cells(
        ctx,
        NUMS.map((n, i) => ({
          s: String(n),
          alpha: i < lo || i > hi ? 0.22 : 1,
          fill: done && i === 10 ? color.sky : now?.[0] === i ? color.skySoft : color.white,
          stroke: now?.[0] === i ? color.sky : color.faint,
          ink: done && i === 10 ? color.white : color.ink,
        })),
        at,
      )
      if (now) {
        const prev = looks[looks.indexOf(now) - 1]?.[0] ?? 7
        const x = mix(mid(prev), mid(now[0]), arrive(t, now[1], 0.4))
        arrow(ctx, [x, 250], [x, 360], on(q.see1), { width: 10 })
        chip(ctx, `${looks.indexOf(now) + 1}번째`, x, 210, { size: 36 })
      }
      layer(ctx, { alpha: on(q._mid) }, () => chip(ctx, '찾는 수 23', 960, 100, { size: 44, fill: color.sky }))
    })
    note(ctx, t, '16 < 23: 왼쪽은 볼 필요 없음', q.cut1, q._again, { y: 660 })
    note(ctx, t, '38 > 23: 오른쪽도 버림', q.cut2, q._found, { y: 660 })
    note(ctx, t, '네 번 만에 찾음', q.see4 + 0.3, q._big, { y: 660, fill: color.sky, size: 52 })
    S('big', 'index', () => {
      const b = { x: 160, w: 1500, left: 430, h: 90 }
      bar(ctx, {
        ...b,
        y: 260,
        name: '앞에서부터',
        p: arrive(t, q.many, 1.2) * 0.62,
        value: '10억 번',
        tone: color.warn,
      })
      bar(ctx, { ...b, y: 440, name: '반씩 버리기', p: on(q.thirty) * 0.02, value: t > q.thirty ? '30번' : '' })
      layer(ctx, { alpha: on(q.twice) }, () =>
        text(ctx, '20억 개면? 31번', 960, 690, { size: 60, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    S('index', 'sorted', () => {
      const go = on(q.down, 1)
      card(ctx, { x: 760, y: 130, w: 400, h: 130 }, '1 ~ 900만')
      ;[0, 1, 2].forEach((i) => {
        const hot = i === 1
        layer(ctx, { alpha: arrive(t, q._index + 0.3 + i * 0.1) * (hot ? 1 : 1 - go * 0.7) }, () => {
          arrow(ctx, [960, 270], [430 + i * 530, 370], 1, { width: 6, stroke: hot ? color.sky : color.gray })
          card(ctx, { x: 240 + i * 530, y: 380, w: 380, h: 130 }, ['1 ~ 300만', '~ 600만', '~ 900만'][i], '', {
            tone: hot ? color.sky : color.faint,
          })
        })
      })
      ;[0, 1, 2].forEach((i) =>
        layer(ctx, { alpha: arrive(t, q.down + 0.5 + i * 0.1) * (i === 2 ? 1 : 0.35) }, () => {
          arrow(ctx, [960, 520], [630 + i * 330, 620], 1, { width: 6, stroke: i === 2 ? color.sky : color.gray })
          card(ctx, { x: 490 + i * 330, y: 630, w: 280, h: 110 }, i === 2 ? '찾는 줄' : '…', '', {
            tone: i === 2 ? color.sky : color.faint,
          })
        }),
      )
    })
    note(ctx, t, '인덱스도 크게 버리면서 내려가요', q.down + 0.8, q._sorted, { y: 840, fill: color.sky })
    S('sorted', 'end', () => {
      const m = on(q.mess, 0.6)
      cells(
        ctx,
        NUMS.map((n, i) => ({
          s: String(m > 0.5 ? MIXED[i] : n),
          stroke: m > 0.5 ? color.warn : color.sky,
          fill: m > 0.5 ? color.warnSoft : color.skySoft,
        })),
        { ...at, y: 340 },
      )
      popIn(ctx, t, q.lost, 960, 600, () => {
        box(ctx, { x: 560, y: 540, w: 800, h: 130, r: 26 }, { fill: color.white, stroke: color.warn, width: 5 })
        text(ctx, '왼쪽? 오른쪽? 알 수 없어요', 960, 623, { size: 48, weight: 800, align: 'center', fill: color.warn })
      })
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: q.see1 },
    { kind: 'slide', at: q.cut1 },
    { kind: 'tick', at: q.see2, up: 1 },
    { kind: 'slide', at: q.cut2 },
    { kind: 'tick', at: q.see3, up: 2 },
    { kind: 'chime', at: q.see4 + 0.3 },
    { kind: 'low', at: q.many },
    { kind: 'chime', at: q.thirty, soft: true },
    { kind: 'slide', at: q.down },
    { kind: 'thud', at: q.mess },
  ],
})
