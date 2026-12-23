// 교육 영상 "이미 push 한 커밋 되돌리기" 의 그림. 위는 내 기록, 아래는 팀원이 받아 간 기록:
// 섞인 커밋 → 내 쪽만 지우면 어긋남 → 반대 커밋을 하나 더 쌓음 → 팀원도 그대로 이어 받음.
import script from './collab-revert.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  curve,
  face,
  hexMix,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  terminal,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  yuna: 'src/assets/sprites/yuna-neutral.webp',
  yunaSmile: 'src/assets/sprites/yuna-smile.webp',
  park: 'src/assets/sprites/park-neutral.webp',
}

const COMMITS = [
  { msg: 'feat: 날씨 설정 분리' },
  { msg: 'chore: 테스트 서버로', bad: true },
  { msg: 'feat: 버스 알림' },
  { msg: 'Revert "테스트 서버…"', undo: true },
]

export function cues(c) {
  const w = c.word
  return {
    addr: w('oops', '테스트'),
    pushed: w('oops', '이미'),
    row: c.from('erase') - 0.3,
    gone: w('erase', '지워'),
    mate: w('erase', '팀원이'),
    broken: c.from('broken'),
    clash: w('broken', '어긋나요') - 0.2,
    revert: c.from('revert') - 0.2,
    cmd: w('revert', '깃'),
    stack: w('revert', '반대로'),
    minus: c.from('minus') - 0.1,
    out: w('minus', '빼고'),
    back: w('minus', '다시'),
    keep: c.from('keep') - 0.1,
    stay: w('keep', '그대로'),
    share: c.from('share'),
    pull: w('share', '받기만'),
    reason: c.from('reason') - 0.2,
    why: w('reason', '이유를'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '이미'),
    total: c.total,
  }
}

const X = (i) => 300 + i * 410
const MINE = 330
const MATE = 640
const CARD = { w: 370, h: 104 }

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  const intro = 1 - on(q.row, 0.5)
  layer(ctx, { alpha: intro }, () => {
    box(ctx, { x: 120, y: 270, w: 1080, h: 330, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
    text(ctx, 'src/ApiConfig.java', 170, 345, { size: 34, font: MONO, fill: color.gray })
    const line = (y, from, s, warn) =>
      layer(ctx, { alpha: on(from) }, () => {
        box(ctx, { x: 160, y: y - 52, w: 1000, h: 76, r: 12 }, { fill: warn ? color.warnSoft : '#eef2f5' })
        text(ctx, s, 184, y, { size: 35, font: MONO, weight: 600, fill: warn ? color.warn : color.gray })
      })
    line(440, 0.4, '- WEATHER_BASE = "https://apis.data.go.kr"')
    line(536, q.addr, '+ WEATHER_BASE = "http://localhost:8080/mock"', true)
    layer(ctx, { alpha: on(q.pushed), scale: pop(t, q.pushed), x: 660, y: 700 }, () =>
      chip(ctx, '이미 push 함', 660, 700, { size: 46, fill: color.warn }),
    )
  })

  // ── My record above, the teammate's below ──
  const map = on(q.row + 0.1, 0.6) * (1 - on(q.minus, 0.4)) + on(q.keep, 0.5) * (1 - on(q.reason, 0.5))
  if (map > 0.01)
    layer(ctx, { alpha: Math.min(1, map) }, () => {
      const cut = during(q.gone, q.revert, 0.6)
      const added = on(q.stack, 0.7)
      const got = on(q.pull, 0.8)
      const card = (i, y, o = {}) => {
        const c = COMMITS[i]
        const tone = c.bad ? color.warn : c.undo ? color.sky : color.ink
        box(
          ctx,
          { x: X(i) - CARD.w / 2, y, ...CARD, r: 18 },
          {
            fill: c.bad ? color.warnSoft : c.undo ? color.skySoft : color.white,
            stroke: o.dash ? color.gray : tone,
            width: 5,
            dash: o.dash ? [14, 12] : undefined,
            shadow: !o.dash,
          },
        )
        text(ctx, c.msg, X(i), y + 65, { size: 33, weight: 700, align: 'center' })
      }
      const row = (y, name, tone, alpha) => {
        layer(ctx, { alpha }, () => {
          text(ctx, name, X(0) - CARD.w / 2, y - 32, { size: 36, weight: 800, fill: tone })
        })
      }
      row(MINE, '내 기록', color.ink, 1)
      curve(ctx, [X(0), MINE + 52], [X(2), MINE + 52], on(q.row + 0.3, 0.8), { stroke: color.ink })
      if (added > 0) curve(ctx, [X(2), MINE + 52], [X(3), MINE + 52], added, { stroke: color.sky })
      for (let i = 0; i < 3; i++)
        layer(ctx, { alpha: arrive(t, q.row + 0.3 + i * 0.15) }, () => {
          if (i !== 1) return card(i, MINE)
          box(ctx, { x: X(1) - CARD.w / 2, y: MINE, ...CARD, r: 18 }, { fill: color.paper })
          layer(ctx, { alpha: 1 - cut * 0.6 }, () => card(i, MINE - cut * 24, { dash: cut > 0.5 }))
        })
      layer(ctx, { alpha: added, scale: pop(t, q.stack, 0.5), x: X(3), y: MINE + 52 }, () => card(3, MINE))
      layer(ctx, { alpha: during(q.stay, q.reason) }, () =>
        chip(ctx, '그대로', X(2), MINE + 146, { size: 34, fill: color.sky }),
      )

      const mate = on(q.mate, 0.5)
      layer(ctx, { alpha: mate }, () => {
        face(ctx, img.park, X(0) - CARD.w / 2 + 34, MATE - 44, 36, color.sky)
        text(ctx, '박지훈이 받아 간 기록', X(0) - CARD.w / 2 + 86, MATE - 32, {
          size: 36,
          weight: 800,
          fill: color.sky,
        })
        curve(ctx, [X(0), MATE + 52], [X(2), MATE + 52], 1, { stroke: color.skyMid })
        if (got > 0) curve(ctx, [X(2), MATE + 52], [X(3), MATE + 52], got, { stroke: color.skyMid })
        for (let i = 0; i < 3; i++) card(i, MATE)
        layer(ctx, { alpha: got }, () => card(3, mix(MINE, MATE, got)))
      })
      layer(ctx, { alpha: during(q.clash, q.revert), scale: pop(t, q.clash), x: X(1), y: 540 }, () =>
        chip(ctx, '여기부터 서로 달라요', X(1), 530, { size: 38, fill: color.warn }),
      )
    })
  note(ctx, t, '팀원은 git pull 만', q.pull + 0.3, q.reason, { fill: color.sky, y: 860 })

  const strip = (from, to, cmd) => {
    const a = arrive(t, from, 0.45) * (1 - on(to))
    if (a > 0)
      layer(ctx, { alpha: a }, () =>
        terminal(ctx, t, { x: 260, y: mix(0, 60, a), w: 1400, rows: [{ cmd, at: from + 0.1 }], size: 40 }),
      )
  }
  strip(q.cmd, q.minus - 0.1, 'git revert HEAD~1')
  strip(q.share, q.reason - 0.1, 'git push')

  // ── A commit and its opposite ──
  const flip = during(q.minus + 0.1, q.keep, 0.45)
  layer(ctx, { alpha: flip }, () => {
    const side = (x, name, tone, from, first, second) => {
      box(ctx, { x, y: 230, w: 830, h: 430, r: 26 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
      chip(ctx, name, x + 415, 300, { size: 40, fill: tone })
      const row = (y, at, sign, s) =>
        layer(ctx, { alpha: on(at) }, () => {
          box(
            ctx,
            { x: x + 35, y, w: 760, h: 92, r: 14 },
            { fill: sign === '+' ? hexMix(color.skySoft, color.white, 0.2) : '#eef2f5' },
          )
          text(ctx, sign, x + 62, y + 62, {
            size: 50,
            font: MONO,
            weight: 800,
            fill: sign === '+' ? color.sky : color.gray,
          })
          text(ctx, s, x + 120, y + 60, { size: 36, font: MONO, weight: 600 })
        })
      row(390, from[0], ...first)
      row(510, from[1], ...second)
    }
    side(90, '잘못 들어간 커밋', color.warn, [q.minus, q.minus], ['-', 'apis.data.go.kr'], ['+', 'localhost:8080/mock'])
    side(1000, 'revert 커밋', color.sky, [q.out, q.back], ['-', 'localhost:8080/mock'], ['+', 'apis.data.go.kr'])
    arrow(ctx, [930, 445], [990, 445], on(q.out), { stroke: color.gray })
  })
  note(ctx, t, '결과: 넣기 전과 같은 파일', q.back + 0.5, q.keep, { fill: color.sky, y: 780 })

  // ── Why, in the message ──
  const why = during(q.reason + 0.2, q.bye, 0.45)
  layer(ctx, { alpha: why }, () => {
    box(
      ctx,
      { x: 260, y: 210, w: 1400, h: 480, r: 28 },
      { fill: color.white, stroke: color.sky, width: 5, shadow: true },
    )
    chip(ctx, 'revert 커밋의 메시지', 320, 290, { align: 'left', size: 38, fill: color.sky })
    text(ctx, 'Revert "chore: 로컬 테스트 서버로 변경"', 320, 420, { size: 44, font: MONO, weight: 700 })
    layer(ctx, { alpha: on(q.why) }, () => {
      box(ctx, { x: 300, y: 480, w: 1320, h: 150, r: 18 }, { fill: color.skySoft })
      text(ctx, '이유: 운영에서 날씨 화면이 비었어요.', 340, 540, { size: 42, weight: 700 })
      text(ctx, '테스트 서버 주소가 같이 올라가서 되돌려요.', 340, 600, { size: 42, weight: 700 })
    })
  })

  rules(ctx, t, [
    { at: q.r1, head: '아직 나만 갖고 있으면', word: '지워도 돼요', code: 'git reset --hard HEAD~1' },
    { at: q.r2, head: '이미 push 했으면', word: '반대 커밋을 쌓아요', code: 'git revert HEAD~1' },
  ])
  teacher(ctx, t, bye > 0 ? img.yunaSmile : img.yuna, '최유나 · Git 담당', bye > 0 ? bye : 1 - on(q.row, 0.7))
}
export const poster = (q) => q.pull + 1

export function sounds(q) {
  return [
    { kind: 'type', at: q.addr, letters: 24 },
    { kind: 'thud', at: q.pushed },
    { kind: 'slide', at: q.row },
    { kind: 'slide', at: q.gone },
    { kind: 'pop', at: q.mate },
    { kind: 'thud', at: q.clash },
    { kind: 'type', at: q.cmd + 0.1, letters: 17 },
    { kind: 'chime', at: q.stack + 0.3, soft: true },
    { kind: 'tick', at: q.out },
    { kind: 'tick', at: q.back },
    { kind: 'pop', at: q.stay },
    { kind: 'type', at: q.share + 0.1, letters: 8 },
    { kind: 'slide', at: q.pull },
    { kind: 'chime', at: q.pull + 0.7 },
    { kind: 'type', at: q.why, letters: 30 },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.gone, mood: 'held' },
  { from: q.stack, mood: 'open' },
]
