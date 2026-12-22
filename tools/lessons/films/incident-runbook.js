// 교육 영상 "헬스체크와 런북" 의 그림: 기계가 묻기 → 종료 코드 → 대답 없음은 죽음 → 네 칸짜리 런북.
import script from './incident-runbook.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['새벽 세 시,', '첫 당번이 받은 알림'],
  cues: (w) => ({
    db: w('health', '디비'),
    api: w('health', '외부'),
    one: w('code', '종료'),
    man: w('code', '화면은'),
    bell: w('code', '알림은'),
    dead: w('none', '죽은'),
    guide: w('book', '런북은'),
    r1: w('four', '증상'),
    r2: w('four', '확인'),
    r3: w('four', '조치'),
    r4: w('four', '연락처'),
    copy: w('four', '복사해서'),
    who: w('name', '오태식'),
  }),
  rules: [
    ['기계가', '기계는', '종료 코드로 알리기', '0 은 정상, 1 은 문제 있음'],
    ['졸려도', '사람은', '런북대로 하기', '증상 · 확인 · 조치 · 연락처'],
  ],
  turn: 'health',
  poster: (q) => q.copy + 0.5,
  body(ctx, t, q, { S }) {
    S('ask', 'health', () => {
      layer(ctx, { alpha: arrive(t, 0.4) }, () =>
        text(ctx, '03:00', 130, 640, { size: 210, weight: 800, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, 2.4) }, () =>
        chip(ctx, '알림: 챗봇 응답 없음', 140, 750, { size: 46, fill: color.warn, align: 'left' }),
      )
    })
    S('health', 'book', () => {
      card(ctx, { x: 130, y: 390, w: 480, h: 200 }, '헬스체크', '살아 있니?', { size: 58, tone: color.ink })
      ;[
        ['DB', 'up', q.db, 0],
        ['외부 API', 'up', q.api, 0],
        ['검색 서버', t > q._none ? (t > q.dead ? 'down' : '…') : 'down', q.api + 0.5, 1],
      ].forEach(([s, r, at, bad], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          arrow(ctx, [630, 490], [790, 270 + i * 210], 1, { width: 8, stroke: bad ? color.warn : color.sky })
          card(ctx, { x: 810, y: 185 + i * 210, w: 440, h: 170 }, s, r, {
            size: 52,
            tone: bad ? color.warn : color.sky,
            fill: bad && r === 'down' ? color.warnSoft : color.white,
          })
        }),
      )
      layer(ctx, { alpha: arrive(t, q.one) }, () => {
        text(ctx, '종료 코드', 1570, 300, { size: 46, weight: 700, align: 'center', fill: color.gray })
        text(ctx, '1', 1570, 520, { size: 220, weight: 800, align: 'center', fill: color.warn })
      })
      layer(ctx, { alpha: arrive(t, q.bell) }, () =>
        chip(ctx, '알림은 이 숫자를 봐요', 1570, 640, { size: 40, fill: color.ink }),
      )
    })
    note(ctx, t, '대답 없음  =  죽음', q.dead, q._book, { x: 1030, y: 865, fill: color.warn, size: 48 })
    S('book', 'end', () => {
      box(
        ctx,
        { x: 260, y: 160, w: 1400, h: 670, r: 30 },
        { fill: color.white, stroke: color.ink, width: 6, shadow: true },
      )
      chip(ctx, '런북: 챗봇이 대답하지 않을 때', 960, 235, { size: 46 })
      ;[
        ['증상', '"잠시 뒤 다시" 만 나와요', q.r1],
        ['확인', 'python3 healthcheck.py', q.r2],
        ['조치', 'systemctl restart vectordb', q.r3],
        ['연락처', t > q.who ? '인프라팀 오태식 책임' : '인프라팀에 문의', q.r4],
      ].forEach(([h, s, at], i) => {
        const cmd = i === 1 || i === 2
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 310 + i * 125
          if ((cmd && t > q.copy && t < q._name) || (i === 3 && t > q.who))
            box(ctx, { x: 290, y: y - 6, w: 1340, h: 108, r: 18 }, { fill: color.skySoft })
          chip(ctx, h, 330, y + 48, { size: 42, fill: color.sky, align: 'left' })
          text(ctx, s, 610, y + 66, { size: 50, weight: 700, ...(cmd ? { font: MONO } : {}) })
        })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.4 },
    { kind: 'tick', at: q.db },
    { kind: 'tick', at: q.api, up: 1 },
    { kind: 'thud', at: q.one },
    { kind: 'low', at: q.dead },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 1 },
    { kind: 'pop', at: q.r3, up: 2 },
    { kind: 'pop', at: q.r4, up: 3 },
    { kind: 'chime', at: q.who },
  ],
})
