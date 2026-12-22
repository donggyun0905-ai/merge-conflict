// 교육 영상 "클라우드 비용" 의 그림: 팀별 요금 → 노는 서버 → 재해 대기는 두기 → 멈추기 → 2주 → 이름표.
import script from './cto-finops.script.js'
import { arrive, arrow, chip, color, layer, note } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['이번 달 3,000만 원,', '어디서 줄이죠?'],
  cues: (w) => ({
    team: w('where', '팀별로'),
    half: w('where', '절반이'),
    five: w('idle', '오 퍼센트'),
    forgot: w('idle', '잊은'),
    keep: w('dr', '대기'),
    halt: w('stop', '멈추기만'),
    back: w('stop', '다시'),
    gone: w('wait', '지워요'),
    lab: w('tag', '이름표'),
    noone: w('tag', '주인'),
  }),
  rules: [
    ['어디로', '먼저', '어디로 나가는지 보기', '팀 · 서비스별로 묶어서'],
    ['멈추고', '노는 것은', '멈추고 2주, 그다음 지우기', '대기 서버는 빼고, 주인 이름표 붙이기'],
  ],
  turn: 'where',
  hard: 'dr',
  poster: (q) => q.forgot + 0.9,
  body(ctx, t, q, { on, S }) {
    S('ask', 'where', () => {
      layer(ctx, { alpha: arrive(t, 0.4) }, () =>
        card(ctx, { x: 120, y: 470, w: 700, h: 230 }, '3,000만 원', '이번 달 클라우드 요금', {
          size: 84,
          tone: color.warn,
        }),
      )
    })
    S('where', 'idle', () =>
      [
        ['데이터팀', 1500, color.warn],
        ['서비스팀', 800, color.sky],
        ['추천팀', 450, color.sky],
        ['그 외', 250, color.sky],
      ].forEach(([name, n, c], i) =>
        bar(ctx, {
          x: 180,
          y: 220 + i * 135,
          w: 1350,
          h: 90,
          left: 260,
          name,
          p: (n / 1500) * arrive(t, q.team + i * 0.15, 0.8),
          value: `${n}만`,
          tone: c === color.warn && t < q.half ? color.sky : c,
        }),
      ),
    )
    const servers = [
      ['주문 API', 62],
      ['옛 테스트', 2],
      ['정산 배치', 48],
      ['지난 행사', 1],
      ['재해 대기', 3],
      ['분석 실험', 4],
    ]
    S('idle', 'tag', () => {
      const seen = t > q.five
      servers.forEach(([s, n], i) => {
        const x = 230 + (i % 3) * 500
        const y = 180 + Math.floor(i / 3) * 290
        const idle = n < 5
        const dr = i === 4 && t > q._dr
        const halted = idle && i !== 4 && t > q.halt
        const del = halted ? on(q.gone, 0.6) : 0
        const tone = dr ? color.sky : idle && seen ? color.warn : color.ink
        layer(ctx, { alpha: arrive(t, q._idle + 0.2 + i * 0.08) * (1 - 0.85 * del) }, () => {
          card(ctx, { x, y, w: 450, h: 240 }, s, halted ? '멈춤' : `CPU ${n}%`, {
            size: 58,
            tone: halted ? color.gray : tone,
            fill: dr ? color.skySoft : idle && seen && !halted ? color.warnSoft : color.white,
          })
        })
      })
      note(ctx, t, '켜 두고 잊은 것들', q.forgot, q._dr, { y: 830, fill: color.warn, size: 50 })
      note(ctx, t, '재해 대기: 평소에 노는 게 맞아요', q.keep, q._stop, { y: 830, fill: color.sky, size: 50 })
      note(ctx, t, '"그거 쓰는데요" → 다시 켜기', q.back, q._wait, { y: 830, fill: color.ink, size: 50 })
      note(ctx, t, '2주 동안 아무도 안 찾으면', q._wait + 0.2, q._tag, { y: 830, fill: color.ink, size: 50 })
    })
    S('tag', 'end', () => {
      card(ctx, { x: 310, y: 280, w: 560, h: 260 }, '새 서버', '만들 때', { size: 66, tone: color.ink })
      ;[
        ['주인: 추천팀', q.lab],
        ['쓰임: 실험', q.lab + 0.3],
        ['끝: 4월 30일', q.lab + 0.6],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          arrow(ctx, [880, 410], [1040, 300 + i * 115], arrive(t, at), { width: 6 })
          chip(ctx, s, 1290, 300 + i * 115, { size: 52, fill: color.sky })
        }),
      )
      note(ctx, t, '주인 없는 서버가 제일 비싸요', q.noone, q._end, { y: 740, fill: color.warn, size: 52 })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.4 },
    { kind: 'slide', at: q.team },
    { kind: 'thud', at: q.half },
    { kind: 'tick', at: q.five },
    { kind: 'chime', at: q.keep },
    { kind: 'thud', at: q.halt },
    { kind: 'slide', at: q.gone },
    { kind: 'pop', at: q.lab },
    { kind: 'pop', at: q.lab + 0.3, up: 1 },
    { kind: 'pop', at: q.lab + 0.6, up: 2 },
  ],
})
