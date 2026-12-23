// 교육 영상 "Redis 캐시와 TTL" 의 그림. 왼쪽부터 앱, Redis, 바깥 API:
// 매번 느린 API → 적어 두고 바로 답함 → 옛 값이 남음 → 30초 수명 → TTL -1 → 고치면 지우기 → FLUSHALL 금지.
import script from './redis-cache.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  clamp,
  color,
  faces,
  host,
  layer,
  note,
  place,
  popIn,
  rules,
  scene,
  sheet,
  terminal,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('jaehyun')

export function cues(c) {
  const w = c.word
  return {
    ask: w('slow', '느린'),
    cache: c.from('cache') - 0.2,
    put: w('cache', '적어'),
    name: w('cache', '캐시예요'),
    hit: c.from('hit') - 0.1,
    fast: w('hit', '바로'),
    hitWord: w('hit', '히트'),
    miss: w('hit', '미스'),
    old: c.from('old') - 0.1,
    left: w('old', '버스는'),
    stale: w('old', '화면은'),
    ttl: c.from('ttl') - 0.2,
    life: w('ttl', '삼십'),
    die: w('ttl', '저절로'),
    minus: c.from('minus') - 0.1,
    m1: w('minus', '마이너스'),
    stay: w('minus', '지울'),
    del: c.from('del') - 0.2,
    wipe: w('del', '같이'),
    fresh: w('del', '새 값을'),
    flush: c.from('flush') - 0.2,
    login: w('flush', '로그인'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '깜빡해도'),
    total: c.total,
  }
}

const KEY = 'bus:arrival:101'

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.cache, () => {
    place(ctx, { x: 90, y: 330, w: 330, h: 260 }, '앱', { size: 42 })
    place(ctx, { x: 860, y: 330, w: 380, h: 260 }, '바깥 API', { size: 42, tone: color.gray })
    for (let i = 0; i < 3; i++)
      arrow(ctx, [440, 420 + i * 60], [840, 420 + i * 60], on(0.6 + i * 0.6, 0.9), { width: 6 })
    popIn(ctx, t, q.ask, 1050, 510, () => chip(ctx, '한 번에 2초', 1050, 510, { size: 42, fill: color.warn }))
  })

  // ── App, Redis, API ──
  scene(ctx, t, q.cache + 0.2, q.del, () => {
    const s = t < q.ttl ? 0 : t < q.minus ? 1 : 2
    place(ctx, { x: 70, y: 300, w: 380, h: 400 }, '앱', { size: 42 })
    place(ctx, { x: 640, y: 300, w: 640, h: 400 }, 'Redis', { size: 42, tone: color.sky })
    place(ctx, { x: 1470, y: 300, w: 380, h: 400 }, '바깥 API', { size: 42, tone: color.gray })
    const stale = on(q.left)
    // The bus on the far side moves on; the cache does not.
    layer(ctx, { alpha: on(q.cache + 0.4) }, () =>
      text(ctx, stale > 0.5 && s !== 1 ? '떠났음' : '3분 전', 1660, 520, {
        size: 50,
        weight: 800,
        align: 'center',
        fill: stale > 0.5 && s !== 1 ? color.warn : color.ink,
      }),
    )
    if (s === 0 && t < q.hit) arrow(ctx, [1450, 510], [1300, 510], on(q.put - 0.5, 0.5))
    const age = s === 1 ? clamp((t - q.life) / Math.max(0.5, q.die - q.life), 0, 1) : 0
    const alive = s === 1 ? 1 - on(q.die + 0.1, 0.5) : on(q.put)
    layer(ctx, { alpha: alive }, () => {
      box(
        ctx,
        { x: 690, y: 430, w: 540, h: 150, r: 20 },
        {
          fill: stale > 0.5 && s !== 1 ? color.warnSoft : color.skySoft,
          stroke: stale > 0.5 && s !== 1 ? color.warn : color.sky,
          width: 5,
        },
      )
      text(ctx, KEY, 720, 490, { size: 36, font: MONO, weight: 700 })
      text(ctx, '3분 전', 720, 548, { size: 40, weight: 800, fill: color.sky })
      if (s === 1)
        text(ctx, `${Math.max(0, Math.ceil(30 - age * 30))}초`, 1200, 548, {
          size: 40,
          font: MONO,
          weight: 700,
          align: 'right',
          fill: color.warn,
        })
      if (s === 2)
        layer(ctx, { alpha: on(q.m1) }, () =>
          text(ctx, '수명 없음', 1200, 548, { size: 38, weight: 800, align: 'right', fill: color.warn }),
        )
    })
    if (s === 1) {
      box(ctx, { x: 690, y: 610, w: 540, h: 30, r: 15 }, { fill: '#e3ebf1' })
      if (age < 1) box(ctx, { x: 690, y: 610, w: Math.max(30, 540 * (1 - age)), h: 30, r: 15 }, { fill: color.sky })
      layer(ctx, { alpha: on(q.die + 0.5) }, () =>
        text(ctx, '비어 있음: 다시 물어보러 가요', 960, 520, {
          size: 34,
          weight: 700,
          align: 'center',
          fill: color.gray,
        }),
      )
    }
    const got = Math.max(during(q.fast, q.ttl), s === 2 ? on(q.stay) : 0)
    arrow(ctx, [620, 510], [470, 510], got, { stroke: stale > 0.5 ? color.warn : color.sky })
    layer(ctx, { alpha: got }, () =>
      text(ctx, '3분 전', 260, 520, {
        size: 50,
        weight: 800,
        align: 'center',
        fill: stale > 0.5 ? color.warn : color.sky,
      }),
    )
  })
  note(ctx, t, '캐시: 답을 잠깐 적어 두기', q.name, q.hit, { y: 810, fill: color.sky })
  note(ctx, t, '있으면 히트', q.hitWord, q.old, { x: 760, y: 810, fill: color.sky })
  note(ctx, t, '없으면 미스', q.miss, q.old, { x: 1160, y: 810, fill: color.gray })
  note(ctx, t, '화면은 옛 값 그대로', q.stale, q.ttl, { y: 810, fill: color.warn })
  note(ctx, t, '지울 때까지 옛 값', q.stay, q.del, { y: 810, fill: color.warn })
  const shell = (from, to, rows) =>
    scene(ctx, t, from, to, () => terminal(ctx, t, { x: 260, y: 90, w: 1400, size: 40, prompt: 'redis>', rows }), 0.3)
  shell(q.ttl, q.minus, [{ cmd: `SET ${KEY} '3분 전' EX 30`, at: q.ttl + 0.4 }])
  shell(q.minus, q.del, [
    { cmd: `TTL ${KEY}`, at: q.minus + 0.1 },
    { out: '(integer) -1', at: q.m1, warn: true },
  ])

  // ── Change the source, drop the copy ──
  scene(ctx, t, q.del + 0.2, q.flush, () => {
    const step = (x, at, n, head, s, tone) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 260, w: 500, h: 360, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        text(ctx, n, x + 250, 350, { size: 56, weight: 800, align: 'center', fill: tone })
        text(ctx, head, x + 250, 445, { size: 46, weight: 800, align: 'center' })
        text(ctx, s, x + 250, 535, { size: 34, font: MONO, weight: 600, align: 'center', fill: color.gray })
      })
    step(120, q.del + 0.3, '1', '원본 고치기', 'UPDATE …', color.ink)
    step(710, q.wipe, '2', '캐시 지우기', 'DEL station:2204', color.sky)
    step(1300, q.fresh, '3', '새 값 가져옴', '다음 사람이', color.sky)
    arrow(ctx, [630, 440], [700, 440], on(q.wipe))
    arrow(ctx, [1220, 440], [1290, 440], on(q.fresh))
  })

  // ── Not everything ──
  scene(ctx, t, q.flush + 0.2, q.bye, () => {
    terminal(ctx, t, {
      x: 460,
      y: 170,
      w: 1000,
      size: 50,
      prompt: 'redis>',
      rows: [{ cmd: 'FLUSHALL', at: q.flush + 0.3 }],
    })
    const gone = on(q.login, 0.5)
    ;['캐시', '로그인 정보', '락', '랭킹'].forEach((s, i) => {
      const x = 170 + i * 400
      layer(ctx, { alpha: arrive(t, q.flush + 0.5 + i * 0.12) * (1 - gone * 0.55) }, () => {
        box(
          ctx,
          { x, y: 400, w: 370, h: 190, r: 24 },
          {
            fill: gone > 0.5 ? color.warnSoft : color.white,
            stroke: gone > 0.5 ? color.warn : color.sky,
            width: 6,
            shadow: true,
            dash: gone > 0.5 ? [18, 14] : undefined,
          },
        )
        text(ctx, s, x + 185, 513, { size: 48, weight: 800, align: 'center' })
      })
    })
  })
  note(ctx, t, '전부 같이 지워져요. 필요한 키만 지우세요', q.login + 0.3, q.bye, { y: 750, fill: color.warn, size: 46 })

  rules(ctx, t, [
    { at: q.r1, head: '고치면', word: '지우기', code: 'DEL 키' },
    { at: q.r2, head: '깜빡해도', word: '수명이 지워 줘요', code: 'SET 키 값 EX 30' },
  ])
  host(ctx, t, img, '문재현 · Redis 담당', q.cache, q.bye)
}
export const poster = (q) => q.stale + 0.8

export function sounds(q) {
  return [
    { kind: 'slide', at: 0.6 },
    { kind: 'low', at: q.ask },
    { kind: 'pop', at: q.put },
    { kind: 'chime', at: q.fast, soft: true },
    { kind: 'pop', at: q.hitWord, up: 2 },
    { kind: 'low', at: q.miss },
    { kind: 'slide', at: q.left },
    { kind: 'thud', at: q.stale },
    { kind: 'type', at: q.ttl + 0.4, letters: 34 },
    { kind: 'chime', at: q.die, soft: true },
    { kind: 'type', at: q.minus + 0.1, letters: 19 },
    { kind: 'thud', at: q.m1 },
    { kind: 'pop', at: q.del + 0.3 },
    { kind: 'pop', at: q.wipe, up: 2 },
    { kind: 'chime', at: q.fresh },
    { kind: 'type', at: q.flush + 0.3, letters: 8 },
    { kind: 'thud', at: q.login },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.left, mood: 'held' },
  { from: q.ttl, mood: 'open' },
]
