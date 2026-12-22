// 교육 영상 "HTTPS" 의 그림: 왼쪽 나, 오른쪽 은행, 가운데 엿보는 사람. 엽서 → 가짜 은행 → 인증서 → 같은 열쇠 → 잠긴 상자 → 만료.
import script from './cs-https.script.js'
import { MONO, arrive, arrow, box, chip, clamp, color, layer, mix, note, place, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const ME = { x: 90, y: 300, w: 400, h: 330 }
const BANK = { x: 1430, y: 300, w: 400, h: 330 }

/** A small letter going from me to the bank between two moments. */
const letter = (ctx, t, from, len, s, locked) => {
  const p = clamp((t - from) / len)
  if (p <= 0 || p >= 1) return
  const x = mix(560, 1360, p)
  box(
    ctx,
    { x: x - 150, y: 420, w: 300, h: 90, r: 16 },
    { fill: locked ? color.ink : color.white, stroke: locked ? color.ink : color.warn, width: 5, shadow: true },
  )
  text(ctx, s, x, 480, { size: 38, font: MONO, weight: 700, align: 'center', fill: locked ? color.skyMid : color.warn })
}
const key = (ctx, x, y, fill) => {
  ctx.save()
  ctx.strokeStyle = fill
  ctx.lineWidth = 14
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(x - 40, y, 26, 0, Math.PI * 2)
  ctx.moveTo(x - 12, y)
  ctx.lineTo(x + 66, y)
  ctx.moveTo(x + 38, y)
  ctx.lineTo(x + 38, y + 24)
  ctx.moveTo(x + 62, y)
  ctx.lineTo(x + 62, y + 24)
  ctx.stroke()
  ctx.restore()
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['카페 와이파이로', '로그인해도 될까?'],
  cues: (w) => ({
    safe: w('ask', '내용은'),
    read: w('plain', '비밀번호를'),
    fake: w('fake', '가짜 은행'),
    alone: w('fake', '아주'),
    show: w('cert', '인증서를'),
    sign: w('cert', '서명한'),
    mat: w('key', '재료를'),
    same: w('key', '같은'),
    never: w('key', '열쇠 자체는'),
    lock: w('fast', '잠가'),
    big: w('fast', '큰'),
    day: w('expire', '끝나는'),
    down: w('expire', '모두'),
  }),
  rules: [
    ['누구인지', '누구인지는', '인증서로 확인', '기관의 서명'],
    ['열쇠를', '내용은', '둘만의 열쇠로 잠그기', '빠른 대칭 키'],
  ],
  turn: 'cert',
  hard: 'plain',
  poster: (q) => q.sign + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'plain', () => {
      box(
        ctx,
        { x: 120, y: 480, w: 1060, h: 120, r: 60 },
        { fill: color.white, stroke: color.faint, width: 5, shadow: true },
      )
      text(ctx, 'https', 240, 558, { size: 54, font: MONO, weight: 700, fill: color.sky })
      text(ctx, '://bank.example', 405, 558, { size: 54, font: MONO, weight: 600, fill: color.gray })
      popIn(ctx, t, q.safe, 480, 690, () =>
        chip(ctx, '오가는 내용은 잠겨 있어요', 480, 690, { size: 44, fill: color.sky }),
      )
    })
    S('plain', 'expire', () => {
      const fake = t > q._fake + 0.2 && t < q._cert
      place(ctx, ME, '내 브라우저', { size: 40 })
      place(ctx, BANK, fake ? '가짜 은행' : '은행 서버', {
        size: 40,
        tone: fake ? color.warn : color.ink,
        stroke: fake ? color.warn : undefined,
      })
      box(ctx, { x: 510, y: 560, w: 900, h: 10, r: 5 }, { fill: t > q.lock || fake ? color.sky : color.faint })
      if (t < q._fake) {
        letter(ctx, t, q._plain + 0.4, 2.2, 'pw=1234')
        letter(ctx, t, q._plain + 3, 2.4, 'pw=1234')
      }
      if (fake) letter(ctx, t, q.fake + 0.4, 3, 'x9#f…', true)
      if (t > q.lock) for (let i = 0; i < 2; i++) letter(ctx, t, q.lock + i * 1.1, 2.4, 'x9#f…', true)
      // Someone listening on the wire.
      const spy = t < q._cert || t > q.lock
      layer(ctx, { alpha: spy ? 1 : 0.25 }, () => {
        const sees = t > q.read && t < q._fake
        card(
          ctx,
          { x: 760, y: 660, w: 400, h: 140 },
          '엿보는 사람',
          sees ? 'pw=1234 읽음' : t > q.lock ? '뜻 모를 글자' : '',
          { tone: sees ? color.warn : color.gray, size: 40 },
        )
      })
      layer(ctx, { alpha: on(q.show) * (t < q._key ? 1 : 0.0) }, () => {
        const p = arrive(t, q.show, 0.9)
        const x = mix(1450, 760, p)
        box(ctx, { x, y: 180, w: 400, h: 250, r: 22 }, { fill: color.white, stroke: color.sky, width: 6, shadow: true })
        text(ctx, '인증서', x + 200, 245, { size: 44, weight: 800, align: 'center', fill: color.sky })
        text(ctx, 'bank.example', x + 200, 310, { size: 36, font: MONO, weight: 700, align: 'center' })
        popIn(ctx, t, q.sign, x + 200, 375, () => chip(ctx, '기관 서명', x + 200, 375, { size: 34, fill: color.ink }))
      })
      if (t > q._key) {
        const go = 1 - on(q._fast - 0.1)
        layer(ctx, { alpha: go }, () => {
          arrow(ctx, [530, 420], [1390, 420], on(q.mat, 0.8), { width: 8 })
          arrow(ctx, [1390, 490], [530, 490], on(q.mat + 0.4, 0.8), { width: 8 })
        })
        if (t < q._fast)
          layer(ctx, { alpha: on(q.mat) }, () => chip(ctx, '재료만 오가요', 960, 350, { size: 38, fill: color.sky }))
        ;[ME, BANK].forEach((r) => layer(ctx, { alpha: on(q.same) }, () => key(ctx, r.x + 190, r.y + 200, color.sky)))
      }
    })
    note(ctx, t, '잠갔지만, 상대가 가짜면 소용없어요', q.alone, q._cert, { y: 850, fill: color.warn })
    note(ctx, t, '이 주소의 주인이 맞음', q.sign + 0.4, q._key, { y: 850, fill: color.sky })
    note(ctx, t, '열쇠는 보내지 않아요', q.never, q._fast, { y: 850, fill: color.sky })
    note(ctx, t, '큰 데이터도 빠르게', q.big, q._expire, { y: 850, fill: color.sky })
    S('expire', 'end', () => {
      const dead = on(q.down)
      ;['3월', '4월', '5월', '6월'].forEach((s, i) => {
        const last = i === 3
        box(
          ctx,
          { x: 320 + i * 330, y: 230, w: 290, h: 200, r: 26 },
          { fill: last ? color.warnSoft : color.white, stroke: last && t > q.day ? color.warn : color.sky, width: 6 },
        )
        text(ctx, s, 465 + i * 330, 325, { size: 60, weight: 800, align: 'center' })
        if (last)
          layer(ctx, { alpha: on(q.day) }, () =>
            text(ctx, '끝나는 날', 465 + i * 330, 390, { size: 36, weight: 700, align: 'center', fill: color.warn }),
          )
      })
      layer(ctx, { alpha: dead }, () => {
        box(
          ctx,
          { x: 460, y: 530, w: 1000, h: 190, r: 28 },
          { fill: color.white, stroke: color.warn, width: 6, shadow: true },
        )
        text(ctx, '연결이 비공개로 설정되어 있지 않습니다', 960, 645, {
          size: 46,
          weight: 800,
          align: 'center',
          fill: color.warn,
        })
      })
    })
    note(ctx, t, '남은 날짜를 모니터링해요', q.down + 0.8, q._end - 0.25, { y: 820, fill: color.ink })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.safe },
    { kind: 'slide', at: q._plain + 0.4 },
    { kind: 'low', at: q.read },
    { kind: 'thud', at: q.fake },
    { kind: 'slide', at: q.show },
    { kind: 'chime', at: q.sign },
    { kind: 'slide', at: q.mat },
    { kind: 'chime', at: q.same, soft: true },
    { kind: 'tick', at: q.lock },
    { kind: 'low', at: q.day },
    { kind: 'thud', at: q.down },
  ],
})
