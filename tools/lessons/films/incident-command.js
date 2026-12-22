// 교육 영상 "장애 지휘" 의 그림: 셋이 같은 서버 → 고치지 않는 한 명 → 역할 하나에 한 명 → 멈출 일 → 다음 시각 → 터미널을 잡은 지휘자.
import script from './incident-command.script.js'
import { arrive, chip, color, curve, layer } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['다섯 명이 붙었는데', '왜 더 오래 걸릴까요?'],
  cues: (w) => ({
    three: w('mess', '세 명이'),
    none: w('mess', '원인을'),
    only: w('lead', '흐름만'),
    r1: w('role', '원인은'),
    r2: w('role', '복구는'),
    r3: w('role', '소통은'),
    halt: w('stop', '각자'),
    clock: w('time', '열 시'),
    term: w('hand', '터미널을'),
    lost: w('hand', '아무도'),
  }),
  rules: [
    ['하나에', '역할은', '하나에 한 명', '원인 · 복구 · 소통, 그리고 지휘'],
    ['다음', '말할 것은', '멈출 일과 다음 시각', '"각자 재시작 중지. 10:30 에 다시."'],
  ],
  turn: 'lead',
  hard: 'mess',
  poster: (q) => q.r3 + 0.9,
  body(ctx, t, q, { on, S }) {
    const who = (x, y, n, s, tone, fill = color.white, w = 380) =>
      card(ctx, { x, y, w, h: 180 }, n, s, { size: 54, tone, fill })
    S('ask', 'mess', () =>
      ['태식', '유나', '지훈', '하늘', '은비'].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.15) }, () =>
          who(120 + (i % 3) * 360, 460 + Math.floor(i / 3) * 210, n, '달려옴', color.ink, color.white, 330),
        ),
      ),
    )
    S('mess', 'lead', () => {
      const b = Math.floor(t * 1.6) % 2
      card(
        ctx,
        { x: 1240, y: 350, w: 480, h: 240 },
        'API 서버',
        t > q.three ? (b ? '꺼지는 중' : '켜지는 중') : '느림',
        { size: 66, tone: color.warn, fill: color.warnSoft },
      )
      ;['태식', '유나', '지훈'].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, q.three + i * 0.25) }, () => {
          who(150, 180 + i * 215, n, '재시작', color.warn)
          curve(ctx, [540, 270 + i * 215], [1225, 470], 1, { stroke: color.warn, width: 9 })
        }),
      )
      layer(ctx, { alpha: arrive(t, q.none) }, () =>
        chip(ctx, '원인 보는 사람: 없음', 1480, 700, { size: 48, fill: color.ink }),
      )
    })
    S('lead', 'hand', () => {
      layer(ctx, { alpha: arrive(t, q._lead + 0.2) }, () =>
        who(760, 170, '한결', t > q.only ? '지휘: 흐름만' : '지휘자', color.ink, color.white, 400),
      )
      ;[
        ['태식', '원인', q.r1],
        ['유나', '복구', q.r2],
        ['은비', '소통', q.r3],
      ].forEach(([n, r, at], i) => {
        curve(ctx, [960, 360], [370 + i * 590, 475], on(at), { stroke: color.sky, width: 9 })
        layer(ctx, { alpha: arrive(t, at) }, () => who(170 + i * 590, 490, n, r, color.sky, color.white, 400))
      })
      const y = 790
      layer(ctx, { alpha: arrive(t, q.halt) }, () =>
        chip(ctx, '각자 재시작 중지', 560, y, { size: 52, fill: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.clock) }, () =>
        chip(ctx, '다음 소식 10:30', 1340, y, { size: 52, fill: color.sky }),
      )
    })
    S('hand', 'end', () => {
      layer(ctx, { alpha: 1 }, () =>
        who(
          760,
          200,
          '한결',
          t > q.term ? '터미널을 보는 중' : '지휘자',
          color.warn,
          t > q.term ? color.warnSoft : color.white,
          400,
        ),
      )
      ;['태식', '유나', '은비'].forEach((n, i) => {
        const lost = t > q.lost
        if (!lost) curve(ctx, [960, 390], [370 + i * 590, 545], 1, { stroke: color.skyMid, width: 9 })
        who(
          170 + i * 590,
          560,
          n,
          lost ? '이제 뭘 하죠?' : ['원인', '복구', '소통'][i],
          lost ? color.gray : color.sky,
          color.white,
          400,
        )
      })
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.5 },
    { kind: 'thud', at: q.three },
    { kind: 'low', at: q.none },
    { kind: 'chime', at: q.only, soft: true },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 1 },
    { kind: 'pop', at: q.r3, up: 2 },
    { kind: 'thud', at: q.halt },
    { kind: 'tick', at: q.clock },
    { kind: 'low', at: q.lost },
  ],
})
