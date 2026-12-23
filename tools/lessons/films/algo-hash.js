// 교육 영상 "해시" 의 그림: 끝까지 훑는 리스트 → 계산해서 여는 칸 → 같은 칸에 둘 → 7 만들기 (본 것을 적어 두기) → 못 하는 일.
import script from './algo-hash.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { card, cells, lecture } from '../lecture.js'

export { script }

const BINS = ['', '박서연', '', '김하늘', '', '이도윤']
const NUMS = [3, 8, 5, 2]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['백만 명 가운데', '이 번호가 있나요?'],
  cues: (w) => ({
    scan: w('list', '하나씩'),
    million: w('list', '백만'),
    calc: w('hash', '계산해서'),
    bin: w('hash', '몇 번'),
    open: w('hash', '그 칸만'),
    same: w('coll', '같은 칸에'),
    few: w('coll', '그 칸에서만'),
    seven: w('pair', '칠이'),
    ask: w('pair', '내 짝을'),
    n0: 0.2 + w('walk', '삼의'),
    n1: w('walk', '팔은'),
    n2: w('walk', '오의 짝은'),
    n3: w('walk', '이의 짝은 아까'),
    got: w('walk', '본 오'),
    near: w('limit', '가장'),
    tree: w('limit', '정렬이나'),
  }),
  rules: [
    ['있나', '있나 없나 · 몇 개인가', '해시', 'set · dict · Counter'],
    ['본 적', '두 번 보지 말고', '본 것을 적어 두기', 'seen[x] = i'],
  ],
  turn: 'hash',
  hard: 'list',
  poster: (q) => q.open + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'list', () => {
      layer(ctx, { alpha: arrive(t, 0.8) }, () =>
        card(ctx, { x: 120, y: 500, w: 500, h: 200 }, '회원 100만 명', '', { size: 54 }),
      )
      layer(ctx, { alpha: arrive(t, 2.6) }, () =>
        card(ctx, { x: 680, y: 500, w: 500, h: 200 }, '질문 10만 번', '', { size: 54, tone: color.ink }),
      )
    })
    S('list', 'hash', () => {
      const at = Math.floor((t - q.scan) / 0.09)
      for (let i = 0; i < 60; i++)
        box(
          ctx,
          { x: 270 + (i % 15) * 92, y: 230 + Math.floor(i / 15) * 92, w: 78, h: 78, r: 14 },
          {
            fill: t > q.scan && i <= at ? color.warnSoft : color.white,
            stroke: t > q.scan && i <= at ? color.warn : color.faint,
            width: 4,
          },
        )
      layer(ctx, { alpha: on(q.million) }, () =>
        text(ctx, '없다는 걸 알려면 100만 번', 960, 730, { size: 56, weight: 800, align: 'center', fill: color.warn }),
      )
    })
    S('hash', 'pair', () => {
      const coll = t > q._coll
      card(ctx, { x: 130, y: 400, w: 340, h: 170 }, coll ? '최지호' : '김하늘', '', { size: 58, tone: color.ink })
      arrow(ctx, [480, 485], [630, 485], on(q.calc), { width: 10 })
      layer(ctx, { alpha: on(q.calc) }, () =>
        card(ctx, { x: 640, y: 390, w: 330, h: 190 }, '해시', t > q.bin ? '3번 칸' : '계산', { size: 56 }),
      )
      BINS.forEach((s, i) => {
        const y = 170 + i * 110
        const hot = i === 3 && t > q.open
        box(
          ctx,
          { x: 1240, y, w: 330, h: 94, r: 14 },
          { fill: hot ? color.skySoft : color.white, stroke: hot ? color.sky : color.faint, width: hot ? 7 : 4 },
        )
        text(ctx, String(i), 1200, y + 62, { size: 40, font: MONO, weight: 700, align: 'right', fill: color.gray })
        if (s) text(ctx, s, 1405, y + 62, { size: 42, weight: 800, align: 'center' })
      })
      arrow(ctx, [980, 485], [1155, 540], on(q.bin), { width: 10 })
      popIn(ctx, t, q.same, 1735, 547, () =>
        card(ctx, { x: 1600, y: 500, w: 270, h: 94 }, '최지호', '', {
          size: 42,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    note(ctx, t, '한 칸만 열면 끝', q.open + 0.4, q._coll, { x: 560, y: 740, fill: color.sky, size: 48 })
    note(ctx, t, '이 칸에서만 두 개를 비교', q.few, q._pair, { x: 560, y: 740, fill: color.ink, size: 46 })
    S('pair', 'limit', () => {
      const n = t > q.n3 ? 3 : t > q.n2 ? 2 : t > q.n1 ? 1 : t > q.n0 ? 0 : -1
      const won = t > q.got
      text(ctx, '더해서 7', 960, 200, {
        size: 64,
        weight: 800,
        align: 'center',
        fill: t > q.seven ? color.sky : color.ink,
      })
      cells(
        ctx,
        NUMS.map((v, i) => ({
          s: String(v),
          fill: won && (i === 2 || i === 3) ? color.sky : i === n ? color.skySoft : color.white,
          stroke: i <= n ? color.sky : color.faint,
          ink: won && (i === 2 || i === 3) ? color.white : color.ink,
        })),
        { x: 620, y: 260, w: 150, h: 150, gap: 26, size: 72, r: 24 },
      )
      layer(ctx, { alpha: on(q.ask) }, () => {
        box(ctx, { x: 480, y: 620, w: 960, h: 160, r: 26 }, { fill: color.white, stroke: color.ink, width: 6 })
        chip(ctx, '본 적 있는 수', 960, 620, { size: 36 })
      })
      ;[3, 8, 5].forEach((v, i) => {
        // A number is written down after its own turn.
        const at = [q.n1, q.n2, q.n3][i] - 0.3
        popIn(ctx, t, at, 700 + i * 260, 710, () =>
          chip(ctx, String(v), 700 + i * 260, 712, { size: 52, fill: won && v === 5 ? color.sky : color.gray }),
        )
      })
      if (n >= 0)
        text(ctx, ['짝 4: 없음', '7보다 큼', '짝 2: 아직 없음', '짝 5: 있다!'][n], 695 + n * 176, 480, {
          size: 44,
          weight: 800,
          align: 'center',
          fill: won ? color.sky : color.gray,
        })
    })
    S('limit', 'end', () =>
      [
        ['있나? 몇 개?', '해시', q._limit + 0.2, color.sky],
        ['가장 가까운 값? 범위?', '정렬 · 트리', q.near, color.ink],
      ].forEach(([a, b, at, tone], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 230 + i * 270
          card(ctx, { x: 220, y, w: 700, h: 200 }, a, '', { size: 56, tone })
          layer(ctx, { alpha: i ? on(q.tree) : 1 }, () => {
            arrow(ctx, [940, y + 100], [1100, y + 100], 1, { width: 10, stroke: tone })
            card(ctx, { x: 1120, y, w: 560, h: 200 }, b, '', { size: 60, tone, fill: i ? color.white : color.skySoft })
          })
        }),
      ),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: q.scan },
    { kind: 'thud', at: q.million },
    { kind: 'tick', at: q.calc },
    { kind: 'pop', at: q.bin, up: 1 },
    { kind: 'chime', at: q.open },
    { kind: 'low', at: q.same },
    { kind: 'tick', at: q.n0 },
    { kind: 'tick', at: q.n1 },
    { kind: 'tick', at: q.n2 },
    { kind: 'tick', at: q.n3 },
    { kind: 'chime', at: q.got },
    { kind: 'pop', at: q.near },
    { kind: 'pop', at: q.tree, up: 1 },
  ],
})
