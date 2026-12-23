// 교육 영상 "주소창에 치면" 의 그림: 길 하나가 계속 남고 한 칸씩 켜져요. DNS → 연결 → 로드 밸런서 → 앱 · 캐시 · DB → 그리기 → 어디가 고장?
import script from './cs-url.script.js'
import { MONO, arrive, box, chip, clamp, color, dot, layer, mix, note, popIn, text } from '../draw.js'
import { lecture } from '../lecture.js'

export { script }

const N = {
  me: [90, 400, 290, '브라우저'],
  dns: [90, 130, 290, 'DNS'],
  lb: [560, 400, 300, '로드 밸런서'],
  a: [1040, 270, 260, '서버 1'],
  b: [1040, 530, 260, '서버 2'],
  redis: [1500, 270, 300, 'Redis'],
  db: [1500, 530, 300, 'DB'],
}
const H = 130
const c = (n) => [N[n][0] + N[n][2] / 2, N[n][1] + H / 2]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['주소를 치고 엔터.', '그다음은?'],
  cues: (w) => ({
    name: w('dns', '디엔에스에'),
    ip: w('dns', '서버의'),
    tcp: w('conn', '연결하고'),
    key: w('conn', '비밀'),
    none: w('conn', '아직'),
    pick: w('lb', '건강한'),
    cache: w('app', '캐시를'),
    db: w('app', '데이터베이스에'),
    slow: w('app', '느린'),
    draw: w('paint', '화면을'),
    more: w('paint', '그림과'),
    e1: w('broken', '이름을'),
    e2: w('broken', '답이'),
    e3: w('broken', '오백'),
  }),
  rules: [
    ['한 걸음마다', '순서를 외우지 말고', '한 걸음씩 따라가기', '이름 → 연결 → 서버 → DB → 화면'],
    ['무엇이', '걸음마다', '무엇이 고장 날지', '어디부터 볼지 알게 돼요'],
  ],
  turn: 'paint',
  poster: (q) => q.db + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'dns', () => {
      box(
        ctx,
        { x: 120, y: 480, w: 1060, h: 120, r: 60 },
        { fill: color.white, stroke: color.sky, width: 6, shadow: true },
      )
      const s = 'commute.dev'.slice(0, Math.max(0, Math.floor((t - 0.8) * 9)))
      text(ctx, s, 190, 560, { size: 58, font: MONO, weight: 700 })
      popIn(ctx, t, 2.4, 1080, 540, () => chip(ctx, '엔터', 1080, 540, { size: 40, fill: color.sky }))
    })
    S('dns', 'end', () => {
      const broken = t > q._broken
      const seen = { me: 0, dns: q._dns, lb: q.tcp, a: q._lb, b: q._lb + 0.2, redis: q.cache - 0.3, db: q.db - 0.3 }
      const wire = (x, y) => {
        const p = Math.min(arrive(t, seen[x]), arrive(t, seen[y]))
        const [from, to] = [c(x), c(y)]
        layer(ctx, { alpha: p }, () => {
          ctx.save()
          ctx.beginPath()
          ctx.moveTo(...from)
          ctx.lineTo(...to)
          ctx.strokeStyle = color.skyMid
          ctx.lineWidth = 9
          ctx.stroke()
          ctx.restore()
        })
      }
      ;[
        ['me', 'dns'],
        ['me', 'lb'],
        ['lb', 'a'],
        ['lb', 'b'],
        ['a', 'redis'],
        ['a', 'db'],
        ['b', 'db'],
      ].forEach(([x, y]) => wire(x, y))
      // Under the boxes, so a passing dot never hides a name.
      const go = (path, from, len = 1.2) => {
        const p = clamp((t - from) / len) * (path.length - 1)
        if (p <= 0 || p >= path.length - 1) return
        const i = Math.floor(p)
        const [u, v] = [c(path[i]), c(path[i + 1])]
        dot(ctx, mix(u[0], v[0], p - i), mix(u[1], v[1], p - i), 24, color.sky)
      }
      go(['me', 'dns', 'me'], q.name, 1.8)
      go(['me', 'lb', 'me'], q.tcp, 1.2)
      go(['me', 'lb', 'me'], q.key, 1.2)
      go(['me', 'lb', 'a'], q._lb + 0.8, 1.8)
      go(['a', 'redis', 'a'], q.cache, 1.2)
      go(['a', 'db', 'a'], q.db, 1.4)
      go(['db', 'a', 'lb', 'me'], q._paint, 1.4)
      const hot =
        t < q._conn
          ? 'dns'
          : t < q._lb
            ? 'lb'
            : t < q._app
              ? t > q.pick
                ? 'a'
                : 'lb'
              : t < q.db
                ? 'redis'
                : t < q._paint
                  ? 'db'
                  : broken
                    ? ''
                    : 'me'
      const bad = { dns: q.e1, lb: q.e2, a: q.e3, b: q.e3 }
      Object.entries(N).forEach(([n, [x, y, w, label]]) =>
        layer(ctx, { alpha: arrive(t, seen[n]) }, () => {
          const wrong = broken && t > (bad[n] ?? 1e9)
          box(
            ctx,
            { x, y, w, h: H, r: 26 },
            {
              fill: wrong ? color.warnSoft : hot === n ? color.skySoft : color.white,
              stroke: wrong ? color.warn : hot === n ? color.sky : color.faint,
              width: 7,
              shadow: true,
            },
          )
          text(ctx, label, x + w / 2, y + 82, {
            size: 46,
            weight: 800,
            align: 'center',
            fill: wrong ? color.warn : color.ink,
          })
        }),
      )
      layer(ctx, { alpha: on(q.ip) }, () =>
        text(ctx, '203.0.113.7', 410, 208, { size: 40, font: MONO, weight: 700, fill: color.sky }),
      )
      layer(ctx, { alpha: on(q.tcp) * (t < q._lb ? 1 : 0) }, () =>
        chip(ctx, '연결 (TCP)', 470, 610, { size: 36, fill: color.ink }),
      )
      layer(ctx, { alpha: on(q.key) * (t < q._lb ? 1 : 0) }, () =>
        chip(ctx, '비밀 열쇠 (TLS)', 470, 700, { size: 36, fill: color.sky }),
      )
      // The page, painted under the browser.
      layer(ctx, { alpha: arrive(t, q.draw) * (broken ? 1 - on(q._broken) : 1) }, () => {
        box(
          ctx,
          { x: 90, y: 580, w: 440, h: 270, r: 22 },
          { fill: color.white, stroke: color.sky, width: 6, shadow: true },
        )
        box(ctx, { x: 120, y: 615, w: 280, h: 34, r: 10 }, { fill: color.ink })
        box(ctx, { x: 120, y: 670, w: 370, h: 20, r: 8 }, { fill: color.faint })
        layer(ctx, { alpha: on(q.more) }, () => {
          box(ctx, { x: 120, y: 710, w: 170, h: 110, r: 14 }, { fill: color.skyMid })
          box(ctx, { x: 320, y: 710, w: 170, h: 110, r: 14 }, { fill: color.skySoft })
        })
      })
      if (broken) {
        popIn(ctx, t, q.e1, 620, 195, () => chip(ctx, '이름을 못 찾음', 620, 280, { size: 36, fill: color.warn }))
        popIn(ctx, t, q.e2, 710, 610, () => chip(ctx, '답이 없음: 방화벽', 710, 600, { size: 36, fill: color.warn }))
        popIn(ctx, t, q.e3, 1170, 730, () => chip(ctx, '500 · 502', 1170, 730, { size: 36, fill: color.warn }))
      }
    })
    note(ctx, t, '아직 데이터는 한 글자도 안 갔어요', q.none, q._lb, { y: 860, fill: color.ink })
    note(ctx, t, '느린 곳은 대개 여기', q.slow, q._paint, { x: 1500, y: 760, fill: color.warn })
  },
  sounds: (q) => [
    { kind: 'type', at: 0.8, letters: 11 },
    { kind: 'pop', at: 2.4 },
    { kind: 'slide', at: q.name },
    { kind: 'chime', at: q.ip, soft: true },
    { kind: 'tick', at: q.tcp },
    { kind: 'tick', at: q.key, up: 2 },
    { kind: 'slide', at: q._lb + 0.8 },
    { kind: 'pop', at: q.cache },
    { kind: 'pop', at: q.db, up: 1 },
    { kind: 'chime', at: q.draw },
    { kind: 'low', at: q.e1 },
    { kind: 'low', at: q.e2 },
    { kind: 'low', at: q.e3 },
  ],
})
