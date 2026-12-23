// 교육 영상 "스키마 레지스트리" 의 그림: 이름 하나에 멈춘 다섯 팀 → 접수처 → 거절 → 기본값 → 이름은 옮기기 → 읽는 쪽 먼저.
import script from './schema-registry.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '서지윤 · 스트리밍 담당',
  title: ['이름 하나 바꿨는데', '다섯 팀이 멈췄어요'],
  cues: (w) => ({
    late: w('json', '받고 나서야'),
    desk: w('reg', '접수처를'),
    must: w('reg', '등록해야'),
    cmp: w('check', '비교해요'),
    no: w('check', '거절'),
    dflt: w('add', '기본값을'),
    fill: w('add', '그 값으로'),
    del: w('name', '지우고'),
    move: w('name', '새 필드를'),
    gone: w('name', '옛것을'),
    read: w('first', '읽는 쪽을'),
    old: w('first', '옛 데이터도'),
  }),
  rules: [
    ['보내기', '보내기 전에', '등록하고 검사받기', '깨질 모양은 409 로 거절돼요'],
    ['더할', '더할 때는', '기본값을 같이', '이름은 바꾸지 말고 새로 더해 옮기기'],
  ],
  turn: 'reg',
  hard: 'json',
  poster: (q) => q.no + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'json', () => {
      code(ctx, ['device  →  device_name'], 120, 430, 1000, { size: 52 })
      ;['추천', '정산', '광고', '분석', 'CS'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 2.2 + i * 0.18) }, () =>
          card(ctx, { x: 120 + i * 214, y: 590, w: 196, h: 170 }, s, '멈춤', {
            size: 46,
            tone: color.warn,
            fill: color.warnSoft,
          }),
        ),
      )
    })
    S('json', 'add', () => {
      const r = t > q._reg
      card(ctx, { x: 110, y: 370, w: 440, h: 220 }, '앱팀', '보내는 쪽', { size: 62, tone: color.ink })
      const bad = r ? 0 : t > q.late ? 1 : 0
      card(ctx, { x: 1370, y: 370, w: 440, h: 220 }, '받는 팀들', bad ? '받고 나서 멈춤' : '받는 쪽', {
        size: 62,
        tone: bad ? color.warn : color.sky,
        fill: bad ? color.warnSoft : color.white,
      })
      if (!r) {
        arrow(ctx, [570, 480], [1350, 480], on(q._json + 0.3, 1.6), { stroke: color.warn, width: 12 })
        text(ctx, '막는 곳이 없어요', 960, 430, { size: 46, weight: 700, align: 'center', fill: color.gray })
      } else {
        layer(ctx, { alpha: arrive(t, q.desk) }, () =>
          card(
            ctx,
            { x: 730, y: 330, w: 460, h: 300 },
            '레지스트리',
            t > q.no ? '409 거절' : t > q.cmp ? '옛 모양과 비교 중' : '모양을 적어 두는 곳',
            { size: 62, tone: t > q.no ? color.warn : color.sky, fill: t > q.no ? color.warnSoft : color.white },
          ),
        )
        arrow(ctx, [570, 480], [715, 480], on(q.must), { width: 11 })
        if (t > q.no) arrow(ctx, [715, 560], [570, 560], on(q.no), { width: 11, stroke: color.warn })
        else if (t < q._check) arrow(ctx, [1205, 480], [1350, 480], on(q.must + 0.5), { width: 11 })
      }
    })
    note(ctx, t, '한 건도 나가기 전에 막았어요', q.no + 0.7, q._add, { y: 780, fill: color.sky, size: 48 })
    S('add', 'first', () => {
      const n = t > q._name
      const two = t > q.move
      const gone = on(q.gone, 0.6)
      const F = (y, name, extra, tone, alpha) =>
        layer(ctx, { alpha }, () => {
          box(
            ctx,
            { x: 200, y, w: 880, h: 120, r: 18 },
            {
              fill: tone === 1 ? color.skySoft : tone === 2 ? color.warnSoft : color.white,
              stroke: tone === 1 ? color.sky : tone === 2 ? color.warn : color.faint,
              width: 5,
            },
          )
          text(ctx, name, 240, y + 78, { size: 50, font: MONO, weight: 700 })
          text(ctx, extra, 1050, y + 76, { size: 42, font: MONO, weight: 700, align: 'right', fill: color.gray })
        })
      F(210, 'user_id', 'int', 0, 1)
      if (!n) {
        F(350, 'device', '', t > q.dflt ? 1 : 2, arrive(t, q._add + 0.3))
        layer(ctx, { alpha: arrive(t, q.dflt) }, () =>
          text(ctx, 'default: null', 1050, 426, { size: 42, font: MONO, weight: 700, align: 'right', fill: color.sky }),
        )
        layer(ctx, { alpha: arrive(t, q.fill - 0.5) }, () => {
          card(
            ctx,
            { x: 1240, y: 210, w: 540, h: 260 },
            '옛 메시지',
            t > q.fill ? 'device = null 로 채움' : 'device 가 없음',
            { size: 62, tone: t > q.fill ? color.sky : color.gray },
          )
        })
      } else {
        F(350, 'device', t > q.del && !two ? '지움' : 'string', t > q.del && !two ? 2 : 0, (1 - gone * 0.8) * 1)
        F(490, 'device_name', 'default: null', two ? 1 : 2, arrive(t, q.del))
        layer(ctx, { alpha: arrive(t, q.del) * (two ? 0 : 1) }, () =>
          chip(ctx, '거절', 1430, 480, { size: 72, fill: color.warn }),
        )
        if (two)
          ['둘 다 보내기', '받는 팀이 옮기기', '옛것 지우기'].forEach((s, i) =>
            layer(ctx, { alpha: arrive(t, i === 2 ? q.gone : q.move + i * 0.6) }, () =>
              chip(ctx, `${i + 1}. ${s}`, 1190, 270 + i * 140, { size: 46, fill: color.sky, align: 'left' }),
            ),
          )
      }
    })
    S('first', 'end', () => {
      ;[
        ['1. 읽는 쪽', '새 모양을 알아요', q.read, color.sky],
        ['2. 보내는 쪽', '그다음에 올려요', q.read + 0.7, color.ink],
      ].forEach(([h, s, at, c], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 200 + i * 800, y: 270, w: 720, h: 240 }, h, s, { size: 70, tone: c }),
        ),
      )
      layer(ctx, { alpha: arrive(t, q.old) }, () =>
        chip(ctx, '새 눈으로 옛 데이터 읽기: 됨', 960, 660, { size: 52, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 2.2 },
    { kind: 'low', at: q.late },
    { kind: 'pop', at: q.desk },
    { kind: 'tick', at: q.cmp },
    { kind: 'thud', at: q.no },
    { kind: 'chime', at: q.dflt },
    { kind: 'low', at: q.del },
    { kind: 'pop', at: q.move },
    { kind: 'tick', at: q.gone },
    { kind: 'chime', at: q.old, soft: true },
  ],
})
