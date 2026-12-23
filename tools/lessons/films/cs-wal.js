// 교육 영상 "WAL" 의 그림: 위에 메모리, 아래에 디스크 (일기와 표). 흩어진 표 → 일기 끝에 한 줄 → 완료 → 전원 꺼짐 → 되살리기 → 복제 · CDC.
import script from './cs-wal.script.js'
import { arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const page = (ctx, x, y, name, v, { fresh, gone } = {}) => {
  box(
    ctx,
    { x, y, w: 300, h: 130, r: 20 },
    {
      fill: gone ? '#e6eaee' : fresh ? color.skySoft : color.white,
      stroke: gone ? color.gray : fresh ? color.sky : color.faint,
      width: 5,
      dash: gone ? [16, 12] : undefined,
    },
  )
  text(ctx, name, x + 150, y + 48, { size: 32, weight: 700, align: 'center', fill: color.gray })
  text(ctx, gone ? '사라짐' : v, x + 150, y + 104, {
    size: 46,
    weight: 800,
    align: 'center',
    fill: gone ? color.gray : color.ink,
  })
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['송금 완료, 그리고', '전원이 꺼졌어요'],
  cues: (w) => ({
    off: w('ask', '전원이'),
    far: w('spread', '여기저기에'),
    slow: w('spread', '너무'),
    line: w('diary', '무엇을'),
    name: w('diary', '왈이에요'),
    ok: w('commit', '완료라고'),
    later: w('commit', '나중에'),
    out: w('crash', '전원이'),
    left: w('crash', '일기는'),
    read: w('replay', '일기를'),
    again: w('replay', '그대로'),
    copy: w('more', '복제가'),
    cdc: w('more', '변경'),
  }),
  rules: [
    ['먼저', '먼저 적고', '그다음에 답하기', 'WAL → COMMIT'],
    ['천천히', '표는', '나중에 모아서 고치기', '죽어도 일기로 되살려요'],
  ],
  turn: 'crash',
  hard: 'spread',
  poster: (q) => q.ok + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'spread', () => {
      const dark = on(q.off, 0.2)
      box(
        ctx,
        { x: 120, y: 450, w: 900, h: 330, r: 34 },
        { fill: dark > 0.5 ? color.ink : color.white, stroke: color.ink, width: 7, shadow: true },
      )
      if (dark < 0.5) {
        text(ctx, '송금 완료', 570, 610, { size: 76, weight: 800, align: 'center', fill: color.sky })
        text(ctx, '10만 원', 570, 700, { size: 48, weight: 700, align: 'center', fill: color.gray })
      } else text(ctx, '?', 570, 660, { size: 130, weight: 800, align: 'center', fill: color.warn })
    })
    S('spread', 'diary', () => {
      box(
        ctx,
        { x: 260, y: 150, w: 1400, h: 600, r: 36 },
        { fill: color.white, stroke: color.ink, width: 6, shadow: true },
      )
      chip(ctx, '디스크의 표', 960, 150, { size: 40 })
      const hot = [
        [1, 2],
        [4, 0],
        [6, 3],
        [2, 4],
      ]
      for (let c = 0; c < 8; c++)
        for (let r = 0; r < 5; r++)
          box(ctx, { x: 340 + c * 156, y: 220 + r * 100, w: 136, h: 80, r: 12 }, { fill: color.skySoft })
      hot.forEach(([c, r], i) => {
        const at = q.far + i * 0.35
        const p = [340 + c * 156 + 68, 220 + r * 100 + 40]
        layer(ctx, { alpha: on(at) }, () =>
          box(
            ctx,
            { x: p[0] - 68, y: p[1] - 40, w: 136, h: 80, r: 12 },
            { fill: color.warnSoft, stroke: color.warn, width: 6 },
          ),
        )
        if (i) {
          const o = [340 + hot[i - 1][0] * 156 + 68, 220 + hot[i - 1][1] * 100 + 40]
          arrow(ctx, o, p, on(at, 0.3), { width: 7, stroke: color.warn })
        }
      })
    })
    note(ctx, t, '여기저기 찾아가서 쓰기: 느려요', q.slow, q._diary, { y: 840, fill: color.warn })
    S('diary', 'more', () => {
      const dead = t > q.out + 0.1 && t < q._replay
      const lost = t > q.out + 0.1
      box(
        ctx,
        { x: 300, y: 90, w: 1320, h: 240, r: 30 },
        { fill: dead ? '#dfe4e8' : color.white, stroke: color.faint, width: 5 },
      )
      chip(ctx, dead ? '메모리 (꺼짐)' : '메모리', 440, 90, { size: 36, fill: dead ? color.gray : color.ink })
      page(ctx, 620, 145, '내 통장', '90만', { fresh: true, gone: lost })
      page(ctx, 1000, 145, '친구 통장', '40만', { fresh: true, gone: lost })
      box(ctx, { x: 300, y: 400, w: 1320, h: 400, r: 30 }, { fill: '#e9f1f7', stroke: color.ink, width: 6 })
      chip(ctx, '디스크', 440, 400, { size: 36 })
      // The diary: old lines, then ours.
      box(ctx, { x: 350, y: 455, w: 1220, h: 110, r: 18 }, { fill: color.ink })
      text(ctx, '일기', 385, 524, { size: 38, weight: 800, fill: color.skyMid })
      text(ctx, '… 앞의 기록', 500, 523, { size: 36, weight: 600, fill: '#7d8a95' })
      layer(ctx, { alpha: arrive(t, q.line) }, () => {
        box(ctx, { x: 740, y: 470, w: 640, h: 80, r: 14 }, { fill: color.sky })
        text(ctx, '내 -10만 · 친구 +10만 · 확정', 1060, 523, {
          size: 38,
          weight: 800,
          align: 'center',
          fill: color.white,
        })
      })
      const fixed = t > q.again
      page(ctx, 620, 625, '내 통장', fixed ? '90만' : '100만', { fresh: fixed })
      page(ctx, 1000, 625, '친구 통장', fixed ? '40만' : '30만', { fresh: fixed })
      if (t > q.read && t < q._more) {
        arrow(ctx, [860, 560], [780, 620], on(q.read + 0.4), { width: 10 })
        arrow(ctx, [1100, 560], [1150, 620], on(q.read + 0.7), { width: 10 })
      }
      popIn(ctx, t, q.ok, 1745, 510, () =>
        t < q._crash ? chip(ctx, '완료!', 1745, 510, { size: 44, fill: color.sky }) : undefined,
      )
    })
    note(ctx, t, 'WAL: 먼저 쓰는 로그', q.name, q._commit, { y: 865, fill: color.sky })
    note(ctx, t, '표는 아직 옛 값. 나중에 모아서', q.later, q._crash, { y: 865, fill: color.ink })
    note(ctx, t, '일기는 남아 있어요', q.left, q._replay, { y: 865, fill: color.sky })
    note(ctx, t, '송금한 돈은 그대로', q.again + 0.3, q._more, { y: 865, fill: color.sky })
    S('more', 'end', () => {
      box(ctx, { x: 170, y: 370, w: 460, h: 160, r: 24 }, { fill: color.ink })
      text(ctx, '일기 (WAL)', 400, 468, { size: 50, weight: 800, align: 'center', fill: color.skyMid })
      arrow(ctx, [660, 420], [980, 290], on(q._more + 0.6), { width: 10 })
      arrow(ctx, [660, 480], [980, 640], on(q.cdc - 0.4), { width: 10 })
      layer(ctx, { alpha: arrive(t, q.copy - 0.3) }, () =>
        card(ctx, { x: 1010, y: 190, w: 720, h: 190 }, '다른 서버가 따라 함', '복제', { size: 50 }),
      )
      layer(ctx, { alpha: arrive(t, q.cdc) }, () =>
        card(ctx, { x: 1010, y: 550, w: 720, h: 190 }, 'Kafka 로 흘려보냄', '변경 데이터 수집 (CDC)', { size: 50 }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.off },
    { kind: 'low', at: q.slow },
    { kind: 'type', at: q.line, letters: 16 },
    { kind: 'chime', at: q.ok },
    { kind: 'thud', at: q.out },
    { kind: 'chime', at: q.left, soft: true },
    { kind: 'slide', at: q.read + 0.4 },
    { kind: 'chime', at: q.again },
    { kind: 'pop', at: q.copy - 0.3 },
    { kind: 'pop', at: q.cdc, up: 2 },
  ],
})
