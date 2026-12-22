// 교육 영상 "폴더 돌아다니기" 의 그림. 왼쪽은 폴더 나무, 오른쪽은 터미널:
// 나무 → pwd 는 내 자리 → ls 는 여기 있는 것 → cd 로 이동 → .. 과 ~ → 절대 · 상대 경로 → 탭.
import script from './term-move.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  curve,
  faces,
  host,
  layer,
  mix,
  note,
  popIn,
  rules,
  scene,
  sheet,
  terminal,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('taesik')

export function cues(c) {
  const w = c.word
  return {
    folder: w('black', '폴더예요'),
    tree: c.from('tree') - 0.2,
    root: w('tree', '맨 위가'),
    split: w('tree', '그 아래로'),
    pwd: c.from('pwd'),
    pwdRun: w('pwd', '피더블유디'),
    addr: w('pwd', '내 자리를'),
    ls: c.from('ls') - 0.1,
    lsRun: w('ls', '엘에스'),
    all: w('ls', '대시'),
    cd: c.from('cd') - 0.1,
    cdRun: w('cd', '씨디'),
    up: c.from('up') - 0.1,
    upRun: w('up', '한 칸'),
    home: w('up', '물결표는'),
    path: c.from('path') - 0.2,
    abs: w('path', '맨 위부터'),
    rel: w('path', '지금 자리부터'),
    none: w('path', '없는'),
    tab: c.from('tab') - 0.2,
    few: w('tab', '몇 글자만'),
    press: w('tab', '탭 키를'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '뭐가'),
    r3: w('end', '어디로'),
    total: c.total,
  }
}

/** The tree: id → [name, x, y, parent]. */
const TREE = {
  root: ['/', 430, 190],
  home: ['home', 240, 340, 'root'],
  srv: ['srv', 640, 340, 'root'],
  dev: ['dev', 240, 490, 'home'],
  app: ['commute-app', 240, 640, 'dev'],
  src: ['src', 150, 790, 'app'],
  test: ['test', 560, 790, 'app'],
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.tree, () => {
    box(ctx, { x: 150, y: 230, w: 1010, h: 440, r: 24 }, { fill: color.ink })
    text(ctx, 'dev@dativus:~$', 200, 320, { size: 48, font: MONO, weight: 700, fill: color.skyMid })
    if (t % 1 < 0.55) box(ctx, { x: 625, y: 280, w: 24, h: 50, r: 3 }, { fill: color.white })
    popIn(ctx, t, q.folder, 655, 520, () => chip(ctx, '글자로 여는 폴더', 655, 520, { size: 52, fill: color.sky }))
  })

  // ── The tree and where I am ──
  scene(ctx, t, q.tree + 0.2, q.path, () => {
    const at = (id) => (id === 'root' ? q.root : q.split + (Object.keys(TREE).indexOf(id) - 1) * 0.16)
    for (const [id, [, x, y, up]] of Object.entries(TREE))
      if (up) curve(ctx, [TREE[up][1], TREE[up][2]], [x, y], on(at(id), 0.4), { stroke: color.skyMid, width: 6 })
    // My place moves: app → src → app → dev.
    const steps = [
      ['app', q.addr],
      ['src', q.cdRun + 0.8],
      ['app', q.upRun + 0.5],
      ['dev', q.home + 0.7],
    ].filter(([, a]) => t >= a)
    const here = steps.at(-1)
    for (const [id, [name, x, y]] of Object.entries(TREE)) {
      const mine = here?.[0] === id
      const look = during(q.ls, q.cd) > 0.5 && (id === 'src' || id === 'test')
      layer(ctx, { alpha: arrive(t, at(id)) }, () =>
        chip(ctx, name, x, y, { size: 38, font: MONO, fill: mine ? color.sky : look ? color.skyMid : color.ink }),
      )
    }
    if (here) {
      const prev = steps.at(-2)
      const p = prev ? on(here[1], 0.5) : 1
      const spot = (id) => [TREE[id][1] + (id === 'app' ? 190 : 85), TREE[id][2]]
      const a = spot(prev?.[0] ?? here[0])
      const b = spot(here[0])
      layer(ctx, { alpha: on(q.addr) }, () =>
        text(ctx, '← 지금 나', mix(a[0], b[0], p), mix(a[1], b[1], p) + 13, { size: 36, weight: 800, fill: color.sky }),
      )
    }
    layer(ctx, { alpha: on(q.home) }, () => text(ctx, '~ 내 홈', 48, 503, { size: 34, weight: 700, fill: color.gray }))
  })
  const shell = (from, to, rows) =>
    scene(ctx, t, from, to, () => terminal(ctx, t, { x: 860, y: 260, w: 970, size: 40, rows }), 0.3)
  shell(q.pwd, q.ls, [
    { cmd: 'pwd', at: q.pwdRun },
    { out: '/home/dev/commute-app', at: q.addr },
  ])
  shell(q.ls, q.cd, [
    { cmd: 'ls', at: q.lsRun },
    { out: 'src  test  README.md', at: q.lsRun + 0.5 },
    { cmd: 'ls -a', at: q.all },
    { out: '.git  .gitignore  src  test …', at: q.all + 0.7 },
  ])
  shell(q.cd, q.up, [{ cmd: 'cd src', at: q.cdRun }])
  shell(q.up, q.path, [
    { cmd: 'cd ..', at: q.upRun - 0.1 },
    { cmd: 'cd ~', at: q.home + 0.1 },
  ])
  note(ctx, t, '숨은 파일은 -a 로', q.all + 0.7, q.cd, { x: 1345, y: 660, fill: color.sky })
  note(ctx, t, '..  한 칸 위', q.upRun + 0.2, q.home, { x: 1345, y: 560, fill: color.sky })
  note(ctx, t, '~  내 홈', q.home + 0.3, q.path, { x: 1345, y: 560, fill: color.sky })

  // ── From the top, or from here ──
  scene(ctx, t, q.path + 0.2, q.tab, () => {
    const row = (y, at, code, head, tail, hot) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x: 180, y, w: 1560, h: 190, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, code, 240, y + 118, { size: 52, font: MONO, weight: 700 })
        box(ctx, { x: 236, y: y + 138, w: 31, h: 8, r: 4 }, { fill: hot })
        text(ctx, head, 1680, y + 88, { size: 46, weight: 800, align: 'right', fill: hot })
        text(ctx, tail, 1680, y + 142, { size: 34, align: 'right', fill: color.gray })
      })
    row(220, q.path + 0.3, '/home/dev/commute-app/src', '맨 위부터', '어디서 쳐도 같은 곳', color.sky)
    row(450, q.rel - 0.2, 'commute-app/src', '지금 자리부터', '내가 어디 있느냐에 따라 달라요', color.ink)
  })
  note(ctx, t, 'No such file or directory → pwd 부터', q.none, q.tab, { y: 760, fill: color.warn, size: 46 })

  // ── Tab ──
  scene(ctx, t, q.tab + 0.2, q.bye, () => {
    box(ctx, { x: 260, y: 300, w: 1400, h: 150, r: 20 }, { fill: color.ink })
    const f = { size: 60, font: MONO, weight: 600 }
    text(ctx, '$', 310, 396, { ...f, fill: color.skyMid })
    const typed = 'cd comm'.slice(0, Math.max(0, Math.floor((t - q.few) * 9)))
    text(ctx, typed, 370, 396, { ...f, fill: color.white })
    layer(ctx, { alpha: on(q.press + 0.5) }, () =>
      text(ctx, 'ute-app/', 370 + 7 * 36, 396, { ...f, fill: color.skyMid }),
    )
    popIn(ctx, t, q.press, 960, 620, () => {
      box(
        ctx,
        { x: 850, y: 550, w: 220, h: 140, r: 24 },
        { fill: color.white, stroke: color.ink, width: 6, shadow: true },
      )
      text(ctx, 'Tab', 960, 640, { size: 56, weight: 800, align: 'center' })
    })
    arrow(ctx, [960, 540], [960, 465], on(q.press + 0.3, 0.3))
  })

  rules(ctx, t, [
    { at: q.r1, head: '어디 있나', word: 'pwd', mono: true },
    { at: q.r2, head: '뭐가 있나', word: 'ls', mono: true },
    { at: q.r3, head: '어디로 갈까', word: 'cd', mono: true },
  ])
  host(ctx, t, img, '오태식 · 리눅스 서버 담당', q.tree, q.bye)
}
export const poster = (q) => q.addr + 1

export function sounds(q) {
  return [
    { kind: 'pop', at: q.folder },
    { kind: 'pop', at: q.root },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'tick', at: q.split + i * 0.16 })),
    { kind: 'type', at: q.pwdRun, letters: 3 },
    { kind: 'chime', at: q.addr, soft: true },
    { kind: 'type', at: q.lsRun, letters: 2 },
    { kind: 'type', at: q.all, letters: 5 },
    { kind: 'type', at: q.cdRun, letters: 6 },
    { kind: 'slide', at: q.cdRun + 0.8 },
    { kind: 'slide', at: q.upRun + 0.5 },
    { kind: 'slide', at: q.home + 0.7 },
    { kind: 'pop', at: q.path + 0.3 },
    { kind: 'pop', at: q.rel - 0.2, up: 2 },
    { kind: 'low', at: q.none },
    { kind: 'type', at: q.few, letters: 7 },
    { kind: 'thud', at: q.press },
    { kind: 'chime', at: q.press + 0.5, soft: true },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'pop', at: q.r3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.tab, mood: 'open' },
]
