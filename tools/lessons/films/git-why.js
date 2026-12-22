// 교육 영상 "Git은 왜 쓰나요?" 의 그림. 고친 파일 하나가 네 곳을 차례로 지나가요:
// 이름만 다른 파일 더미 → 기록 한 장 → 작업 폴더 · 스테이징 · 내 저장소 · 원격 저장소 → 쌓인 기록에서 되돌아가기.
import script from './git-why.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  curve,
  dot,
  face,
  hexMix,
  layer,
  mix,
  pop,
  ramp,
  teacher,
  terminal,
  text,
  W,
} from '../draw.js'

export { script }
export const images = {
  yuna: 'src/assets/sprites/yuna-neutral.webp',
  yunaSmile: 'src/assets/sprites/yuna-smile.webp',
  park: 'src/assets/sprites/park-smile.webp',
}

const PILE = ['DustGrade.java', 'DustGrade_수정.java', 'DustGrade_최종.java', 'DustGrade_진짜최종.java']
const PLACES = [
  { name: '작업 폴더', note: '고치는 중' },
  { name: '스테이징', note: '담아 둔 것' },
  { name: '내 저장소', note: '내 컴퓨터' },
  { name: '원격 저장소', note: '회사 · 팀 모두' },
]
const COL = (i) => ({ x: 70 + i * 455, y: 260, w: 415, h: 480 })
const FILE = { w: 355, h: 92 }

export function cues(c) {
  const w = c.word
  return {
    yesterday: w('pile', '어제'),
    why: c.from('why') - 0.2,
    who: w('why', '누가'),
    when: w('why', '언제'),
    reason: w('why', '왜'),
    four: c.from('four') - 0.3,
    places: w('four', '네 곳'),
    work: c.from('work'),
    two: w('work', '두 개를'),
    add: c.from('add'),
    pick: w('add', '넣을 것만'),
    stage: w('add', '골라서'),
    commit: c.from('commit'),
    message: w('commit', '메시지'),
    record: w('commit', '내 저장소'),
    mine: c.from('mine'),
    team: w('mine', '팀에서'),
    push: c.from('push'),
    up: w('push', '회사'),
    others: w('push', '다른'),
    back: c.from('back') - 0.3,
    anytime: w('back', '언제든'),
    bye: c.from('end') - 0.4,
    one: c.from('end'),
    step2: w('end', '기록하고'),
    step3: w('end', '올린다'),
    total: c.total,
  }
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const on = (from, len = 0.35) => ramp(t, from, len)
  const during = (from, to, len = 0.35) => on(from, len) * (1 - on(to, len))

  // ── Copies named "final" ──
  const pile = 1 - on(q.why, 0.5)
  PILE.forEach((name, i) => {
    const a = arrive(t, 0.4 + i * 0.45)
    layer(ctx, { alpha: a * pile }, () => {
      const y = 230 + i * 140
      const x = 130 + i * 40
      box(ctx, { x, y, w: 780, h: 112, r: 18 }, { fill: color.white, stroke: color.faint, width: 4, shadow: true })
      text(ctx, name, x + 44, y + 70, { size: 42, font: MONO })
    })
  })
  layer(ctx, { alpha: pile * on(q.yesterday), scale: pop(t, q.yesterday), x: 560, y: 850 }, () =>
    chip(ctx, '어제 것이 어느 거였더라?', 560, 850, { size: 42, fill: color.warn }),
  )

  // ── One record ──
  const card = during(q.why + 0.2, q.four, 0.5)
  layer(ctx, { alpha: card }, () => {
    box(ctx, { x: 130, y: 220, w: 1000, h: 560, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
    chip(ctx, '커밋: 기록 한 장', 180, 300, { align: 'left', size: 40, fill: color.sky })
    const row = (y, from, label, value, font) =>
      layer(ctx, { alpha: on(from), scale: 1 }, () => {
        text(ctx, label, 190, y, { size: 38, weight: 700, fill: color.gray })
        text(ctx, value, 360, y, { size: 44, weight: 700, font })
      })
    row(440, q.who, '누가', '박지훈')
    layer(ctx, { alpha: on(q.who), scale: pop(t, q.who), x: 620, y: 425 }, () =>
      face(ctx, img.park, 620, 425, 56, color.sky),
    )
    row(570, q.when, '언제', '3월 2일 월요일 09:12')
    row(700, q.reason, '왜', 'fix: 미세먼지 기준 수정', MONO)
  })

  // ── The four places ──
  const map = during(q.four + 0.2, q.back, 0.5)
  if (map > 0)
    layer(ctx, { alpha: map }, () => {
      const active = [during(q.work, q.add), during(q.stage, q.commit), during(q.record, q.push), on(q.up)]
      PLACES.forEach((p, i) => {
        const c = COL(i)
        layer(ctx, { alpha: arrive(t, q.four + 0.3 + i * 0.22) }, () => {
          box(
            ctx,
            { ...c, r: 26 },
            {
              fill: hexMix(color.white, '#e9f5fd', active[i]),
              stroke: hexMix(color.faint, color.sky, active[i]),
              width: 5,
              shadow: true,
            },
          )
          text(ctx, p.name, c.x + c.w / 2, c.y + 70, { size: 44, weight: 800, align: 'center' })
          text(ctx, p.note, c.x + c.w / 2, c.y + 118, { size: 30, weight: 600, align: 'center', fill: color.gray })
        })
      })
      // What is on this computer, and what is not.
      layer(ctx, { alpha: during(q.mine, q.push) }, () => {
        const a = COL(0)
        const b = COL(2)
        box(
          ctx,
          { x: a.x - 20, y: a.y - 20, w: b.x + b.w - a.x + 40, h: a.h + 40, r: 36 },
          { stroke: color.gray, width: 5, dash: [18, 14] },
        )
        chip(ctx, '내 컴퓨터', a.x + 20, a.y + a.h + 74, { align: 'left', size: 38, fill: color.gray })
        layer(ctx, { alpha: on(q.team), scale: pop(t, q.team), x: COL(3).x + 207, y: 560 }, () =>
          chip(ctx, '아직 안 올라옴', COL(3).x + 207, 560, { size: 38, fill: color.warnSoft, ink: color.warn }),
        )
      })

      const fileCard = (x, y, name, mark, o = {}) => {
        box(
          ctx,
          { x, y, ...FILE, r: 16 },
          { fill: o.fill ?? color.white, stroke: o.stroke ?? color.ink, width: 4, shadow: o.lift },
        )
        text(ctx, name, x + 26, y + 58, { size: 31, font: MONO, weight: 600, fill: o.ink ?? color.ink })
        if (mark) dot(ctx, x + FILE.w - 30, y + FILE.h / 2, 13, color.warn)
      }
      const at = (i, row) => ({ x: COL(i).x + 30, y: COL(i).y + 170 + row * 120 })
      // The file left behind keeps waiting in the working folder.
      layer(ctx, { alpha: arrive(t, q.work + 0.4) }, () => {
        const p = at(0, 1)
        fileCard(p.x, p.y, 'memo.txt', on(q.two) > 0.5)
      })
      layer(ctx, { alpha: during(q.pick, q.commit) }, () =>
        text(ctx, '이번엔 안 담음', at(0, 1).x + 26, at(0, 1).y + 134, { size: 30, weight: 700, fill: color.gray }),
      )
      // The chosen one: to staging, into a record, up to the company.
      const s1 = on(q.stage, 0.7)
      const s2 = on(q.record - 0.2, 0.7)
      const asCommit = on(q.message, 0.4)
      const a = at(0, 0)
      const b = at(1, 0)
      const c = at(2, 0)
      const x = mix(mix(a.x, b.x, s1), c.x, s2)
      const y = a.y - Math.sin(s1 * Math.PI) * 60 - Math.sin(s2 * Math.PI) * 60
      layer(ctx, { alpha: arrive(t, q.work + 0.2) * (1 - asCommit) }, () =>
        fileCard(x, y, 'DustGrade.java', on(q.two) > 0.5 && s1 < 0.5, {
          fill: hexMix(color.white, color.skySoft, on(q.pick)),
          stroke: hexMix(color.ink, color.sky, on(q.pick)),
          lift: s1 > 0 && s1 < 1,
        }),
      )
      const record = (rx, ry, alpha) =>
        layer(ctx, { alpha }, () => {
          box(ctx, { x: rx, y: ry, w: FILE.w, h: 130, r: 16 }, { fill: color.ink, shadow: true })
          text(ctx, 'fix: 기준 수정', rx + 26, ry + 56, { size: 34, weight: 700, fill: color.white })
          text(ctx, 'DustGrade.java', rx + 26, ry + 102, { size: 26, font: MONO, fill: '#b9c7d3' })
        })
      record(x, y, asCommit)
      const s3 = on(q.up - 0.1, 0.8)
      if (s3 > 0) record(mix(c.x, at(3, 0).x, s3), c.y - Math.sin(s3 * Math.PI) * 60, 1)
      layer(ctx, { alpha: on(q.others), scale: pop(t, q.others), x: COL(3).x + 207, y: 640 }, () => {
        face(ctx, img.park, COL(3).x + 130, 640, 56, color.sky)
        chip(ctx, '받기 가능', COL(3).x + 280, 640, { size: 32, fill: color.sky })
      })
    })

  // ── The command that moves it ──
  const strip = (from, to, cmd) => {
    const p = arrive(t, from, 0.45) * (1 - on(to))
    if (p > 0)
      layer(ctx, { alpha: p }, () =>
        terminal(ctx, t, { x: 260, y: mix(20, 60, p), w: 1400, rows: [{ cmd, at: from + 0.1 }], size: 40 }),
      )
  }
  strip(q.add, q.commit - 0.2, 'git add DustGrade.java')
  strip(q.commit, q.mine - 0.1, 'git commit -m "fix: 기준 수정"')
  strip(q.push, q.back, 'git push')

  // ── The records in a row, and going back along them ──
  const line = during(q.back + 0.1, q.bye, 0.5)
  if (line > 0)
    layer(ctx, { alpha: line }, () => {
      const SAVED = [
        ['월요일', '첫 화면', '기준 100'],
        ['화요일', '기준 넣기', '기준 80'],
        ['수요일', '기준 수정', '기준 30'],
        ['오늘', '문구 정리', '기준 30'],
      ]
      const X = (i) => 270 + i * 460
      curve(ctx, [X(0), 330], [X(3), 330], on(q.back + 0.2, 1), { stroke: color.sky, width: 10 })
      SAVED.forEach(([day, msg], i) => {
        const p = pop(t, q.back + 0.3 + i * 0.25)
        dot(ctx, X(i), 330, 28 * p, color.ink)
        layer(ctx, { alpha: clamp(p) }, () => {
          text(ctx, day, X(i), 262, { size: 34, weight: 700, align: 'center', fill: color.gray })
          text(ctx, msg, X(i), 412, { size: 38, weight: 800, align: 'center' })
        })
      })
      // The ring walks back to Tuesday, and the file with it.
      const go = on(q.anytime, 1)
      const rx = mix(X(3), X(1), go)
      layer(ctx, { alpha: arrive(t, q.back + 1.1) }, () => {
        ctx.beginPath()
        ctx.arc(rx, 330, 46, 0, Math.PI * 2)
        ctx.strokeStyle = color.sky
        ctx.lineWidth = 9
        ctx.stroke()
        const now = go > 0.75 ? 1 : go > 0.3 ? 2 : 3
        box(
          ctx,
          { x: rx - 230, y: 520, w: 460, h: 220, r: 24 },
          { fill: color.white, stroke: color.sky, width: 5, shadow: true },
        )
        text(ctx, 'DustGrade.java', rx, 590, { size: 34, font: MONO, align: 'center', fill: color.gray })
        text(ctx, SAVED[now][2], rx, 680, { size: 60, weight: 800, align: 'center' })
      })
    })

  // ── Pick, record, push ──
  const bye = on(q.bye, 0.8)
  const step = (i, from, word, cmd) =>
    layer(ctx, { alpha: on(from) }, () => {
      const y = 200 + i * 210
      const x = mix(60, 110, arrive(t, from))
      box(ctx, { x, y, w: 1060, h: 176, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
      dot(ctx, x + 90, y + 88, 38, color.sky)
      text(ctx, String(i + 1), x + 90, y + 104, { size: 44, weight: 800, align: 'center', fill: color.white })
      text(ctx, word, x + 175, y + 106, { size: 54, weight: 800 })
      text(ctx, cmd, x + 1010, y + 104, { size: 44, font: MONO, align: 'right', fill: color.sky })
    })
  step(0, q.one, '고르고', 'git add')
  step(1, q.step2, '기록하고', 'git commit')
  step(2, q.step3, '올린다', 'git push')
  teacher(ctx, t, bye > 0 ? img.yunaSmile : img.yuna, '최유나 · Git 담당', bye > 0 ? bye : 1 - on(q.four, 0.7))
}
export const poster = (q) => q.others + 0.8

export function sounds(q) {
  return [
    ...[0, 1, 2, 3].map((i) => ({ kind: 'pop', at: 0.45 + i * 0.45, up: i })),
    { kind: 'low', at: q.yesterday },
    { kind: 'slide', at: q.why },
    { kind: 'tick', at: q.who },
    { kind: 'tick', at: q.when },
    { kind: 'tick', at: q.reason },
    { kind: 'slide', at: q.four },
    { kind: 'pop', at: q.two },
    { kind: 'type', at: q.add + 0.1, letters: 22 },
    { kind: 'slide', at: q.stage },
    { kind: 'type', at: q.commit + 0.1, letters: 30 },
    { kind: 'chime', at: q.record + 0.3, soft: true },
    { kind: 'low', at: q.team },
    { kind: 'type', at: q.push + 0.1, letters: 8 },
    { kind: 'slide', at: q.up },
    { kind: 'chime', at: q.others },
    { kind: 'slide', at: q.back },
    { kind: 'slide', at: q.anytime },
    { kind: 'pop', at: q.one },
    { kind: 'pop', at: q.step2, up: 2 },
    { kind: 'pop', at: q.step3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.mine, mood: 'held' },
  { from: q.up, mood: 'open' },
]
