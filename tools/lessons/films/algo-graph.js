// 교육 영상 "BFS" 의 그림: 역 그림 하나가 계속 남고, 아래에 큐가 있어요. 번짐 → 줄 서기 → 표시 → 처음 닿은 때 → DFS.
import script from './algo-graph.script.js'
import { arrive, arrow, box, chip, color, dot, layer, note, ramp, text } from '../draw.js'
import { lecture } from '../lecture.js'

export { script }

// 출발에서 몇 정거장인지 (d) 가 번지는 순서예요.
const S0 = {
  강남: [250, 330, 0],
  역삼: [600, 190, 1],
  교대: [600, 470, 1],
  선릉: [980, 130, 2],
  사당: [980, 330, 2],
  서초: [980, 530, 2],
  시청: [1400, 330, 3],
}
const E = [
  ['강남', '역삼'],
  ['강남', '교대'],
  ['역삼', '선릉'],
  ['역삼', '사당'],
  ['교대', '사당'],
  ['교대', '서초'],
  ['사당', '시청'],
]
const link = (ctx, a, b, stroke, width) => {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(S0[a][0], S0[a][1])
  ctx.lineTo(S0[b][0], S0[b][1])
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.stroke()
  ctx.restore()
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['강남에서 시청까지', '가장 적게 지나는 길'],
  cues: (w) => ({
    r1: w('ring', '먼저 한'),
    r2: w('ring', '그다음'),
    line: w('queue', '줄 세워'),
    take: w('queue', '먼저 넣은'),
    back: w('next', '줄 뒤에'),
    front: w('next', '가까운'),
    mark: w('seen', '표시해'),
    loop: w('seen', '빙글빙글'),
    hit: w('first', '처음'),
    path: w('first', '가장 짧은'),
    deep: w('dfs', '끝까지'),
    group: w('dfs', '어디까지'),
  }),
  rules: [
    ['가장 짧은', '가장 짧은 길은', 'BFS: 큐로 넓게', '가까운 곳부터 한 겹씩'],
    ['이어진', '이어진 덩어리는', 'DFS: 깊게', '갈 수 있는 데까지 파고들기'],
  ],
  turn: 'first',
  poster: (q) => q.back + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'ring', () => {
      ctx.save()
      ctx.translate(0, 390)
      ctx.scale(0.78, 0.78)
      E.forEach(([a, b]) => link(ctx, a, b, color.faint, 12))
      Object.entries(S0).forEach(([n, [x, y]]) => {
        const end = n === '강남' || n === '시청'
        dot(ctx, x, y, 50, end ? color.sky : color.white, color.sky)
        text(ctx, n, x, y + 14, { size: 38, weight: 800, align: 'center', fill: end ? color.white : color.ink })
      })
      ctx.restore()
    })
    S('ring', 'end', () => {
      const dfs = t > q._dfs
      // When each station is reached.
      const D = dfs
        ? {
            강남: q._dfs,
            역삼: q.deep,
            선릉: q.deep + 0.7,
            사당: q.deep + 1.7,
            시청: q.deep + 2.4,
            교대: q.group,
            서초: q.group + 0.6,
          }
        : t < q._queue
          ? { 강남: q._ring, 역삼: q.r1, 교대: q.r1, 선릉: q.r2, 사당: q.r2, 서초: q.r2, 시청: 1e9 }
          : { 강남: 0, 역삼: q.line, 교대: q.line + 0.3, 선릉: q.back, 사당: q.back + 0.3, 서초: q.front, 시청: q.hit }
      const fade = t < q._queue ? 1 - on(q._queue - 0.3) : 1
      const lit = (n) => ramp(t, D[n], 0.4) * fade
      E.forEach(([a, b]) => {
        const used = dfs ? !(a === '강남' && b === '교대') : true
        link(ctx, a, b, color.faint, 12)
        layer(ctx, { alpha: used ? Math.min(lit(a), lit(b)) : 0 }, () => link(ctx, a, b, color.skyMid, 12))
      })
      if (!dfs && t > q.path)
        [
          ['강남', '역삼'],
          ['역삼', '사당'],
          ['사당', '시청'],
        ].forEach(([a, b], i) => layer(ctx, { alpha: on(q.path + i * 0.25) }, () => link(ctx, a, b, color.sky, 22)))
      Object.entries(S0).forEach(([n, [x, y, d]]) => {
        const p = lit(n)
        dot(ctx, x, y, 56, p > 0.5 ? color.sky : color.white, p > 0.5 ? color.white : color.sky)
        text(ctx, n, x, y + 14, { size: 38, weight: 800, align: 'center', fill: p > 0.5 ? color.white : color.ink })
        if (!dfs && d && p > 0.5)
          text(ctx, `${d}`, x, y - 78, { size: 38, weight: 800, align: 'center', fill: color.sky })
        if (!dfs)
          layer(ctx, { alpha: p * on(q.mark) * (n === '시청' ? 0 : 1) }, () =>
            chip(ctx, '봤음', x, y + 88, { size: 28, fill: color.ink }),
          )
      })
    })
    // The queue under the map.
    S('queue', 'dfs', () => {
      box(ctx, { x: 200, y: 700, w: 1300, h: 120, r: 24 }, { fill: color.white, stroke: color.ink, width: 5 })
      chip(ctx, '큐', 200, 700, { size: 34 })
      const steps = [
        [q._queue, ['강남']],
        [q.line, ['역삼', '교대']],
        [q.back, ['교대', '선릉', '사당']],
        [q.front, ['선릉', '사당', '서초']],
        [q._first, ['사당', '서초']],
        [q.hit, ['서초', '시청']],
      ]
      const [from, list] = steps.findLast(([s]) => t >= s) ?? steps[0]
      list.forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, from + i * 0.12) }, () => {
          const x = 260 + i * 220
          box(ctx, { x, y: 722, w: 200, h: 76, r: 18 }, { fill: i ? color.skySoft : color.sky })
          text(ctx, n, x + 100, 774, { size: 40, weight: 800, align: 'center', fill: i ? color.ink : color.white })
        }),
      )
      layer(ctx, { alpha: on(q.take) }, () => {
        arrow(ctx, [190, 760], [70, 760], 1, { width: 8 })
        text(ctx, '꺼내기', 130, 850, { size: 32, weight: 700, align: 'center', fill: color.sky })
      })
      layer(ctx, { alpha: on(q.back) }, () => {
        arrow(ctx, [1660, 760], [1515, 760], 1, { width: 8 })
        text(ctx, '뒤에 붙이기', 1600, 850, { size: 32, weight: 700, align: 'center', fill: color.sky })
      })
    })
    note(ctx, t, '표시가 없으면 강남 → 역삼 → 강남 → 역삼 …', q.loop, q._first, { y: 880, size: 36, fill: color.warn })
    note(ctx, t, '세 정거장: 처음 닿은 길이 가장 짧아요', q.path, q._dfs, { y: 880, size: 38, fill: color.sky })
    note(ctx, t, 'DFS: 한 길을 끝까지, 막히면 돌아와서', q.deep, q._end - 0.25, { y: 780, fill: color.ink })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'slide', at: q.line },
    { kind: 'tick', at: q.take },
    { kind: 'slide', at: q.back },
    { kind: 'tick', at: q.mark, up: 1 },
    { kind: 'low', at: q.loop },
    { kind: 'chime', at: q.hit },
    { kind: 'pop', at: q.deep },
    { kind: 'pop', at: q.deep + 0.7, up: 1 },
    { kind: 'pop', at: q.deep + 1.7, up: 2 },
    { kind: 'pop', at: q.deep + 2.4, up: 3 },
  ],
})
