// 교육 영상 "클라우드 거버넌스" 의 그림: 활짝 열린 버킷 → 서명된 주소 → 공개 차단 → 최소 권한 → 거절이 이김 → 쌓이는 비용 → 수명 주기.
import script from './cloud-governance.script.js'
import { arrive, arrow, box, chip, color, curve, layer, note, place, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '강보라 · 보안 담당',
  title: ['버킷이 온 세상에', '열려 있었어요'],
  cues: (w) => ({
    one: w('sign', '그 파일만'),
    close: w('sign', '저절로'),
    wall: w('block', '공개 차단은'),
    stop: w('block', '여기서'),
    mart: w('least', '분석가는'),
    rest: w('least', '나머지는'),
    win: w('deny', '거절이 이겨요'),
    pay: w('cost', '매달'),
    ia: w('life', '한 달'),
    del: w('life', '일 년'),
  }),
  rules: [
    ['한 파일만', '보여 줄 때는', '한 파일, 하루만', 'aws s3 presign … --expires-in 86400'],
    ['데이터에는', '넣을 때', '나갈 날까지 정하기', '30일 뒤 싼 등급, 365일 뒤 삭제'],
  ],
  turn: 'sign',
  poster: (q) => q.del + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'sign', () => {
      place(ctx, { x: 120, y: 450, w: 520, h: 370 }, '버킷', { size: 44 })
      ;[0, 1, 2, 3, 4, 5].forEach((i) =>
        box(
          ctx,
          { x: 165 + (i % 3) * 145, y: 570 + Math.floor(i / 3) * 115, w: 125, h: 95, r: 12 },
          { fill: t > 1.6 ? color.warnSoft : color.skySoft, stroke: t > 1.6 ? color.warn : color.sky, width: 4 },
        ),
      )
      ;[0, 1, 2].forEach((i) =>
        arrow(ctx, [820, 520 + i * 115], [660, 560 + i * 75], on(1.6 + i * 0.2), { stroke: color.warn, width: 9 }),
      )
      layer(ctx, { alpha: arrive(t, 1.8) }, () => chip(ctx, '누구나', 960, 635, { size: 56, fill: color.warn }))
    })
    S('sign', 'least', () => {
      const b = t > q._block
      place(ctx, { x: 190, y: 220, w: 620, h: 520 }, '버킷', { size: 46 })
      ;[0, 1, 2, 3, 4, 5].forEach((i) => {
        const hot = i === 4 && t > q.one && !b
        box(
          ctx,
          { x: 250 + (i % 3) * 170, y: 380 + Math.floor(i / 3) * 160, w: 150, h: 130, r: 14 },
          { fill: hot ? color.sky : color.skySoft, stroke: color.sky, width: 4 },
        )
      })
      if (!b) {
        const shut = t > q.close
        layer(ctx, { alpha: arrive(t, q.one) }, () => {
          arrow(ctx, [1160, 605], [600, 605], shut ? 0 : 1, { width: 11 })
          card(
            ctx,
            { x: 1180, y: 490, w: 560, h: 230 },
            '서명된 주소',
            shut ? '하루 지남: 닫힘' : '이 파일만 · 하루만',
            { size: 58, tone: shut ? color.gray : color.sky },
          )
        })
      } else {
        layer(ctx, { alpha: arrive(t, q.wall) }, () => {
          box(ctx, { x: 890, y: 200, w: 40, h: 560, r: 20 }, { fill: color.ink })
          chip(ctx, '공개 차단: 켜짐', 910, 830, { size: 46 })
        })
        arrow(ctx, [1500, 480], [955, 480], on(q.stop - 0.4), { stroke: color.warn, width: 11 })
        layer(ctx, { alpha: arrive(t, q.stop - 0.4) }, () =>
          chip(ctx, '실수로 연 정책', 1610, 480, { size: 44, fill: color.warn }),
        )
      }
    })
    S('least', 'cost', () => {
      const d = t > q._deny
      if (!d) {
        card(ctx, { x: 160, y: 370, w: 460, h: 220 }, '분석가', '', { size: 66, tone: color.ink })
        ;[
          ['mart/', '정리된 표: 읽기', 1],
          ['raw/', '원본', 0],
          ['personal/', '개인정보', 0],
        ].forEach(([h, s, ok], i) => {
          const at = ok ? q.mart : q.rest + (i - 1) * 0.2
          card(ctx, { x: 1040, y: 180 + i * 215, w: 700, h: 180 }, h, s, {
            size: 56,
            tone: t > at ? (ok ? color.sky : color.gray) : color.faint,
            fill: ok && t > at ? color.skySoft : color.white,
          })
          if (ok) curve(ctx, [640, 480], [1020, 270], on(at), { stroke: color.sky, width: 11 })
          else
            layer(ctx, { alpha: arrive(t, at) }, () =>
              chip(ctx, '안 됨', 910, 270 + i * 215, { size: 42, fill: color.gray }),
            )
        })
      } else {
        card(ctx, { x: 200, y: 290, w: 660, h: 250 }, 'Allow', '팀 정책에서 허락', {
          size: 84,
          tone: t > q.win ? color.gray : color.sky,
        })
        card(ctx, { x: 1060, y: 290, w: 660, h: 250 }, 'Deny', '개인정보는 거절', {
          size: 84,
          tone: color.warn,
          fill: color.warnSoft,
        })
        layer(ctx, { alpha: arrive(t, q.win) }, () => chip(ctx, '결과: 거절', 960, 690, { size: 66, fill: color.warn }))
      }
    })
    S('cost', 'end', () => {
      const l = t > q._life
      const cost = [0.2, 0.3, 0.38, 0.47, 0.55, 0.64, 0.72, 0.82, 0.9, 1]
      if (!l) {
        cost.forEach((v, i) =>
          box(
            ctx,
            {
              x: 260 + i * 142,
              y: 760 - v * 520 * on(q._cost + 0.3 + i * 0.12),
              w: 118,
              h: v * 520 * on(q._cost + 0.3 + i * 0.12),
              r: 14,
            },
            { fill: color.warn },
          ),
        )
        text(ctx, '쌓인 데이터의 요금', 260, 230, { size: 48, weight: 700, fill: color.gray })
      } else {
        ;[
          ['바로 쓰는 창고', '오늘', q._life, color.sky],
          ['싼 창고', '30일 뒤', q.ia, color.ink],
          ['삭제', '365일 뒤', q.del, color.gray],
        ].forEach(([h, s, at, c], i) => {
          layer(ctx, { alpha: arrive(t, at) }, () =>
            card(ctx, { x: 130 + i * 580, y: 330, w: 500, h: 250 }, h, s, { size: 62, tone: c }),
          )
          if (i) arrow(ctx, [60 + i * 580, 455], [122 + i * 580, 455], on(at), { width: 10 })
        })
        chip(ctx, '수명 주기 규칙', 960, 200, { size: 48, fill: color.sky })
      }
    })
    note(ctx, t, '아무도 안 읽는데 매달', q.pay, q._life, { y: 840, fill: color.warn, size: 48 })
  },
  sounds: (q) => [
    { kind: 'thud', at: 1.6 },
    { kind: 'chime', at: q.one },
    { kind: 'low', at: q.close },
    { kind: 'thud', at: q.stop },
    { kind: 'chime', at: q.mart },
    { kind: 'low', at: q.rest },
    { kind: 'thud', at: q.win },
    { kind: 'low', at: q.pay },
    { kind: 'slide', at: q.ia },
    { kind: 'slide', at: q.del },
  ],
})
