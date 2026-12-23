// 면접 15 "실패와 갈등 말하기" 의 그림: 길이가 다른 네 칸 (상황 · 행동 · 결과 · 배운 것) → 두 사람의 걱정 → 겹치는 곳 → 왜 세 번.
import script from './iv-conflict.script.js'
import { arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { interview } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '나은비 · 인사 담당',
  question: ['팀에서 부딪힌 경험을', '말해 주세요.'],
  weak: { text: '갈등이 없었습니다', word: '갈등이' },
  rail: [
    ['state', '상황'],
    ['act', '행동'],
    ['result', '결과'],
    ['learn', '배운 것'],
    ['why', '왜? 세 번'],
  ],
  bones: [
    ['상황은', '상황은 짧게', '한두 문장'],
    ['행동은', '행동은 길게', '내가 한 일'],
    ['끝은', '끝은 배운 것으로', '바꾼 습관'],
  ],
  turn: 'did',
  cues: (w) => ({
    right: w('want', '누가'),
    move: w('want', '어떻게'),
    me: w('state', '저는'),
    peer: w('state', '동료는'),
    list: w('act', '둘이'),
    pay: w('act', '저는'),
    date: w('act', '동료는'),
    test: w('did', '결제만'),
    off: w('did', '나머지는'),
    kept: w('result', '날짜를'),
    clean: w('result', '결제 오류는'),
    habit: w('fail', '내가'),
    three: w('why', '세 번'),
    fake: w('why', '꾸민'),
  }),
  body(ctx, t, q, { on, S }) {
    S('want', 'state', () => {
      layer(ctx, { alpha: arrive(t, q.right) }, () => {
        text(ctx, '누가 옳았나', 960, 380, { size: 72, weight: 800, align: 'center', fill: color.gray })
        box(ctx, { x: 760, y: 352, w: 400 * on(q.right + 0.8), h: 9, r: 4 }, { fill: color.warn })
      })
      layer(ctx, { alpha: arrive(t, q.move) }, () =>
        text(ctx, '다를 때 어떻게 움직이나', 960, 560, { size: 84, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    S('state', 'result', () => {
      const met = on(q.test, 0.6)
      const person = (x, who, say, worry, at, wAt) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x, y: 220, w: 700, h: 300, r: 30 },
            { fill: color.white, stroke: color.ink, width: 5, shadow: true },
          )
          chip(ctx, who, x + 350, 220, { size: 42 })
          text(ctx, say, x + 350, 340, { size: 48, weight: 800, align: 'center' })
          layer(ctx, { alpha: on(wAt) }, () => {
            text(ctx, '걱정하는 것', x + 220, 450, { size: 36, weight: 700, align: 'center', fill: color.gray })
            chip(ctx, worry, x + 480, 440, { size: 44, fill: color.warn })
          })
        })
      person(170, '나', '테스트를 더 하자', '결제 오류', q.me, q.pay)
      person(1050, '동료', '먼저 내보내자', '약속한 날짜', q.peer, q.date)
      if (met > 0) {
        arrow(ctx, [520, 530], [760, 620], met, { width: 9 })
        arrow(ctx, [1400, 530], [1160, 620], met, { width: 9 })
        layer(ctx, { alpha: met }, () => {
          box(ctx, { x: 460, y: 630, w: 1000, h: 200, r: 28 }, { fill: '#e9f5fd', stroke: color.sky, width: 7 })
          text(ctx, '결제는 끝까지 테스트', 960, 710, { size: 48, weight: 800, align: 'center' })
          layer(ctx, { alpha: on(q.off) }, () =>
            text(ctx, '나머지는 꺼 둔 채로 제때 배포', 960, 785, {
              size: 48,
              weight: 800,
              align: 'center',
              fill: color.sky,
            }),
          )
        })
      }
    })
    S('result', 'why', () => {
      // The answer as one strip: how long each part should be.
      const parts = [
        ['상황', 0.15, q._result, color.gray],
        ['행동', 0.5, q._result + 0.2, color.sky],
        ['결과', 0.15, q.kept, color.ink],
        ['배운 것', 0.2, q._learn, color.sky],
      ]
      let x = 160
      parts.forEach(([s, w, at, tone]) => {
        const width = 1600 * w - 14
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x, y: 230, w: width, h: 130, r: 20 }, { fill: tone })
          text(ctx, s, x + width / 2, 312, { size: 46, weight: 800, align: 'center', fill: color.white })
        })
        x += 1600 * w
      })
      const line = (y, s, at, tone = color.ink) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          text(ctx, s, 960, y, { size: 54, weight: 800, align: 'center', fill: tone }),
        )
      line(480, '날짜를 지켰어요', q.kept)
      line(565, '결제 오류 0건', q.clean)
      line(670, '시작할 때, 꼭 지킬 것부터 같이 정해요', q._learn + 0.8, color.sky)
      popIn(ctx, t, q.habit, 960, 800, () =>
        chip(ctx, '실패도 똑같이: 남 탓 말고, 내가 바꾼 습관', 960, 800, { size: 46 }),
      )
    })
    S('why', null, () => {
      ;['왜 그렇게 생각했나요?', '왜 다른 방법은 아니었나요?', '왜 그게 최선이었나요?'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, q._why + 0.3 + i * 0.7) }, () => {
          const x = 250 + i * 130
          const y = 220 + i * 170
          box(
            ctx,
            { x, y, w: 1100, h: 140, r: 26 },
            { fill: color.white, stroke: i === 1 && t > q.fake ? color.warn : color.sky, width: 6, shadow: true },
          )
          text(ctx, `${i + 1}`, x + 70, y + 92, { size: 60, weight: 800, align: 'center', fill: color.sky })
          text(ctx, s, x + 140, y + 88, { size: 52, weight: 800 })
        }),
      )
      popIn(ctx, t, q.fake + 0.4, 1645, 460, () =>
        chip(ctx, '꾸미면 여기서', 1645, 460, { size: 40, fill: color.warn }),
      )
    })
    note(ctx, t, '둘 다 맞는 걱정이었어요', q.date + 0.8, q._did, { y: 700, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'low', at: q.right + 0.8 },
    { kind: 'chime', at: q.move, soft: true },
    { kind: 'pop', at: q.me },
    { kind: 'pop', at: q.peer, up: 2 },
    { kind: 'tick', at: q.pay },
    { kind: 'tick', at: q.date, up: 2 },
    { kind: 'chime', at: q.test + 0.4 },
    { kind: 'pop', at: q.kept },
    { kind: 'pop', at: q.clean, up: 2 },
    { kind: 'chime', at: q._learn + 0.8 },
    { kind: 'pop', at: q.habit },
    ...[0, 1, 2].map((i) => ({ kind: 'tick', at: q._why + 0.3 + i * 0.7, up: i * 2 })),
    { kind: 'low', at: q.fake + 0.4 },
  ],
})
