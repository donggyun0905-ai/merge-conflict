// 교육 영상 "그림 고르기" 의 그림: 흐름도 → 구조도 → 시퀀스 → 글로 그리기 → 바뀐 줄 → 화살표 방향.
import script from './doc-diagram.script.js'
import { arrive, arrow, box, color, layer, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['10분을 설명했는데', '다들 다르게 이해했어요'],
  cues: (w) => ({
    fork: w('flow', '갈림길'),
    fl: w('flow', '흐름도'),
    data: w('arch', '데이터가'),
    st: w('arch', '구조도'),
    call: w('seq', '누가'),
    sq: w('seq', '시퀀스'),
    down: w('seq', '위에서'),
    type: w('text', '화살표'),
    mer: w('text', '머메이드'),
    red: w('diff', '바뀌었는지'),
    rev: w('diff', '리뷰를'),
    way: w('dir', '데이터가'),
    opp: w('dir', '반대일'),
  }),
  rules: [
    ['순서는', '고르기', '순서 흐름도, 자리 구조도', '주고받기는 시퀀스'],
    ['시퀀스예요', '그리기', '글로 그려서 리뷰받기', 'A --> B'],
  ],
  turn: 'flow',
  hard: 'dir',
  poster: (q) => q.sq + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'flow', () =>
      [
        ['지훈', 'A → B → C'],
        ['하늘', 'A → C'],
        ['유나', 'C → A ?'],
      ].forEach(([n, s], i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.35) }, () =>
          card(ctx, { x: 120 + i * 355, y: 480, w: 320, h: 210 }, n, s, { size: 56, tone: i ? color.gray : color.sky }),
        ),
      ),
    )
    const node = (x, y, s, w = 320, tone = color.ink, fill = color.white) =>
      card(ctx, { x, y, w, h: 130 }, s, undefined, { size: 48, tone, fill })
    S('flow', 'arch', () => {
      node(180, 400, '주문 받기')
      arrow(ctx, [510, 465], [640, 465], on(q._flow + 0.5), {})
      layer(ctx, { alpha: arrive(t, q.fork) }, () => {
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(830, 330)
        ctx.lineTo(1010, 465)
        ctx.lineTo(830, 600)
        ctx.lineTo(650, 465)
        ctx.closePath()
        ctx.fillStyle = color.skySoft
        ctx.fill()
        ctx.strokeStyle = color.sky
        ctx.lineWidth = 7
        ctx.stroke()
        ctx.restore()
        text(ctx, '재고?', 830, 482, { size: 50, weight: 800, align: 'center' })
        arrow(ctx, [930, 395], [1270, 275], arrive(t, q.fork + 0.3), {})
        arrow(ctx, [930, 535], [1270, 655], arrive(t, q.fork + 0.3), {})
        text(ctx, '있음', 1050, 290, { size: 42, weight: 700, align: 'center', fill: color.sky })
        text(ctx, '없음', 1050, 670, { size: 42, weight: 700, align: 'center', fill: color.sky })
        node(1290, 210, '보내기')
        node(1290, 590, '알림')
      })
      note(ctx, t, '흐름도: 순서와 갈림길', q.fl, q._arch, { y: 840, fill: color.sky, size: 52 })
    })
    S('arch', 'seq', () => {
      node(200, 380, '앱')
      node(800, 380, 'API 서버')
      node(1400, 230, 'DB')
      node(1400, 530, '캐시')
      const p = on(q.data, 0.8)
      arrow(ctx, [530, 445], [790, 445], p, {})
      arrow(ctx, [1130, 430], [1390, 300], p, {})
      arrow(ctx, [1130, 460], [1390, 595], p, {})
      note(ctx, t, '구조도: 어디 있고 어디로 흐르나', q.st, q._seq, { y: 840, fill: color.sky, size: 52 })
    })
    S('seq', 'text', () => {
      const xs = [380, 960, 1540]
      ;['앱', 'API', 'DB'].forEach((s, i) => {
        node(xs[i] - 140, 110, s, 280)
        box(ctx, { x: xs[i] - 3, y: 245, w: 6, h: 500, r: 3 }, { fill: color.gray })
      })
      ;[
        [0, 1, '주문 넣기', 330],
        [1, 2, '저장', 440],
        [2, 1, '됐어요', 550],
        [1, 0, '주문 번호', 660],
      ].forEach(([a, b, s, y], i) => {
        const at = q.call + 0.2 + i * 0.55
        const s1 = a < b ? 12 : -12
        arrow(ctx, [xs[a] + s1, y], [xs[b] - s1, y], arrive(t, at), { stroke: a < b ? color.sky : color.ink })
        layer(ctx, { alpha: arrive(t, at + 0.15) }, () =>
          text(ctx, s, (xs[a] + xs[b]) / 2, y - 22, { size: 42, weight: 700, align: 'center' }),
        )
      })
      layer(ctx, { alpha: arrive(t, q.down) }, () => {
        arrow(ctx, [180, 300], [180, 740], arrive(t, q.down, 0.8), { stroke: color.warn, width: 10 })
        text(ctx, '시간', 180, 270, { size: 44, weight: 800, align: 'center', fill: color.warn })
      })
      note(ctx, t, '시퀀스: 누가 누구를 언제', q.sq, q._text, { y: 850, fill: color.sky, size: 52 })
    })
    S('text', 'dir', () => {
      const d = t > q.red
      code(
        ctx,
        [
          'flowchart LR',
          '  앱 --> API',
          d ? '- API --> DB' : '  API --> DB',
          ...(d ? ['+ API --> 캐시', '+ 캐시 --> DB'] : []),
        ],
        180,
        230,
        720,
        { size: 50, hot: d ? [3, 4] : t > q.type ? [1, 2] : [] },
      )
      const p = arrive(t, q.type + 0.4, 0.8)
      layer(ctx, { alpha: p }, () => {
        node(1000, 260, '앱', 220)
        arrow(ctx, [1230, 325], [1360, 325], p, {})
        node(1380, 260, 'API', 220)
        if (d) {
          arrow(ctx, [1490, 400], [1490, 470], arrive(t, q.red), {})
          node(1380, 485, '캐시', 220, color.sky, color.skySoft)
          arrow(ctx, [1370, 550], [1240, 550], arrive(t, q.red + 0.2), {})
          node(1000, 485, 'DB', 220)
        } else {
          arrow(ctx, [1490, 400], [1490, 470], p, {})
          node(1380, 485, 'DB', 220)
        }
      })
      note(ctx, t, 'Mermaid', q.mer, q._diff, { y: 800, fill: color.sky, size: 56 })
      note(ctx, t, '바뀐 줄이 보이니 리뷰를 받아요', q.rev, q._dir, { y: 800, fill: color.sky, size: 52 })
    })
    S('dir', 'end', () => {
      node(300, 350, '화면', 400)
      node(1220, 350, '서버', 400)
      layer(ctx, { alpha: arrive(t, q.way) }, () => {
        arrow(ctx, [1200, 385], [720, 385], arrive(t, q.way, 0.8), { width: 12 })
        text(ctx, '데이터 (구조도)', 960, 345, { size: 46, weight: 800, align: 'center', fill: color.sky })
      })
      layer(ctx, { alpha: arrive(t, q.opp) }, () => {
        arrow(ctx, [720, 450], [1200, 450], arrive(t, q.opp, 0.8), { stroke: color.gray, width: 8, dash: [18, 14] })
        text(ctx, '부르는 쪽', 960, 520, { size: 46, weight: 800, align: 'center', fill: color.gray })
      })
      note(ctx, t, '화살표 = 데이터가 가는 쪽', q.way + 0.5, q._end, { y: 700, fill: color.sky, size: 54 })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.2 },
    { kind: 'pop', at: q.fork },
    { kind: 'chime', at: q.fl },
    { kind: 'slide', at: q.data },
    { kind: 'tick', at: q.call + 0.2 },
    { kind: 'tick', at: q.call + 0.75, up: 1 },
    { kind: 'tick', at: q.call + 1.3, up: 2 },
    { kind: 'tick', at: q.call + 1.85, up: 3 },
    { kind: 'pop', at: q.type },
    { kind: 'pop', at: q.red, up: 1 },
    { kind: 'slide', at: q.way },
    { kind: 'slide', at: q.opp },
  ],
})
