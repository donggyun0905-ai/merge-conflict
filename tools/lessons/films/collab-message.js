// 교육 영상 "커밋 메시지 규칙" 의 그림: 알 수 없는 기록 → 모양 → 종류 셋 → 티켓 → 찾기 → 나누기.
import script from './collab-message.script.js'
import { arrive, arrow, box, chip, color, dot, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const KINDS = [
  ['fix', '버그를 고침', 'fix'],
  ['feat', '기능을 더함', 'feat'],
  ['docs', '문서를 고침', 'docs'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '최유나 · Git 담당',
  title: ['수정함, 진짜 최종,', '다시 수정…'],
  cues: (w) => ({
    kind: w('form', '종류를'),
    colon: w('form', '쌍점'),
    did: w('form', '무엇을'),
    fix: w('kind', '픽스'),
    feat: w('kind', '피트'),
    docs: w('kind', '독스'),
    good: w('what', '캐시를'),
    num: w('what', '숫자가'),
    link: w('ticket', '왜 고쳤는지'),
    pick: w('search', '캐시를'),
    and: w('small', '그리고'),
    cut: w('small', '두 개로'),
  }),
  rules: [
    ['종류', '모양은', '종류: 무엇을', 'fix: 버스 캐시를 10초로 단축'],
    ['석 달', '한 커밋에는', '한 가지만', '"그리고" 가 들어가면 나누기'],
  ],
  turn: 'form',
  poster: (q) => q.did + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'form', () =>
      ['수정함', '진짜 최종', '다시 수정', 'ㅁㄴㅇㄹ'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.9 + i * 0.35) }, () => {
          dot(ctx, 170, 490 + i * 105, 18, color.gray)
          text(ctx, s, 230, 508 + i * 105, { size: 54, weight: 700, fill: color.gray })
        }),
      ),
    )
    S('form', 'ticket', () => {
      const f = { size: 84, weight: 800 }
      const what = t > q.good ? '버스 캐시를 10초로 단축' : t > q._what ? '캐시 수정' : '무엇을 했는지'
      layer(ctx, { alpha: arrive(t, q.kind) }, () =>
        text(ctx, t > q._what ? 'fix' : '종류', 280, 330, { ...f, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q.colon) }, () => text(ctx, ':', t > q._what ? 400 : 460, 330, f))
      layer(ctx, { alpha: arrive(t, q.did) }, () =>
        text(ctx, what, t > q._what ? 460 : 540, 330, {
          ...f,
          fill: t > q._what && t < q.good ? color.gray : color.ink,
        }),
      )
      box(ctx, { x: 280, y: 375, w: 1360 * on(q.did), h: 10, r: 5 }, { fill: color.skyMid })
      if (t < q._what + 0.3)
        KINDS.forEach(([k, s, id], i) =>
          layer(ctx, { alpha: arrive(t, q[id]) }, () =>
            card(ctx, { x: 250 + i * 490, y: 520, w: 440, h: 230 }, k, s, { size: 64 }),
          ),
        )
      else {
        layer(ctx, { alpha: arrive(t, q._what + 0.4) }, () =>
          chip(ctx, '캐시 수정: 뭘 어떻게?', 560, 600, { size: 46, fill: color.gray }),
        )
        layer(ctx, { alpha: arrive(t, q.num) }, () =>
          chip(ctx, '10초: 결과가 보여요', 1330, 600, { size: 50, fill: color.sky }),
        )
      }
    })
    S('ticket', 'search', () => {
      card(ctx, { x: 130, y: 300, w: 860, h: 230 }, 'fix: DTV-104 캐시 10초로', '커밋', { size: 58 })
      arrow(ctx, [1010, 415], [1190, 415], on(q.link), { width: 12 })
      layer(ctx, { alpha: arrive(t, q.link + 0.2) }, () => {
        box(
          ctx,
          { x: 1210, y: 230, w: 580, h: 400, r: 26 },
          { fill: color.white, stroke: color.ink, width: 6, shadow: true },
        )
        chip(ctx, '티켓 DTV-104', 1500, 300, { size: 42 })
        ;['버스가 이미 떠났는데', '3분 뒤라고 나와요', '캐시가 60초였음'].forEach((s, i) =>
          text(ctx, s, 1260, 420 + i * 72, { size: 42, weight: 700 }),
        )
      })
    })
    S('search', 'small', () => {
      const hit = t > q.pick + 0.4
      ;[
        ['a1f9c02', 'fix: 버스 캐시를 10초로 단축', 1],
        ['77be310', 'feat: 미세먼지 등급 표시', 0],
        ['3cd8812', 'docs: 배포 순서 정리', 0],
        ['9e01ab4', 'fix: 날씨 캐시 키에 지역 넣기', 1],
        ['0b7c5d1', 'fix: 로그인 버튼 두 번 눌림', 0],
      ].forEach(([h, s, c], i) =>
        layer(ctx, { alpha: hit && !c ? 0.25 : 1 }, () => {
          box(
            ctx,
            { x: 310, y: 200 + i * 122, w: 1300, h: 104, r: 16 },
            { fill: hit && c ? color.skySoft : color.white, stroke: hit && c ? color.sky : color.faint, width: 5 },
          )
          text(ctx, h, 350, 268 + i * 122, { size: 40, font: MONO, fill: color.gray })
          text(ctx, s, 590, 268 + i * 122, { size: 46, weight: 700 })
        }),
      )
    })
    S('small', 'end', () => {
      const cut = on(q.cut, 0.7)
      layer(ctx, { alpha: 1 - cut }, () => {
        card(ctx, { x: 360, y: 330, w: 1200, h: 220 }, '캐시 단축 그리고 버튼 색 변경', '', {
          size: 62,
          tone: t > q.and ? color.warn : color.sky,
        })
      })
      layer(ctx, { alpha: cut }, () => {
        card(ctx, { x: 960 - 60 - 660 * 1, y: 330, w: 660, h: 220 }, 'fix: 캐시 단축', '', { size: 58 })
        card(ctx, { x: 1020, y: 330, w: 660, h: 220 }, 'style: 버튼 색', '', { size: 58 })
      })
    })
    note(ctx, t, '따로 되돌릴 수 있어요', q.cut + 0.8, q._end, { y: 720, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.9 },
    { kind: 'pop', at: q.kind },
    { kind: 'pop', at: q.did, up: 1 },
    { kind: 'tick', at: q.fix },
    { kind: 'tick', at: q.feat, up: 1 },
    { kind: 'tick', at: q.docs, up: 2 },
    { kind: 'chime', at: q.good },
    { kind: 'slide', at: q.link },
    { kind: 'chime', at: q.pick + 0.4, soft: true },
    { kind: 'low', at: q.and },
    { kind: 'pop', at: q.cut },
  ],
})
