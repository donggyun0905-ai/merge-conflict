// 면접 9 "다시 돌려도 같은 결과" 의 그림: 절반 넣고 죽음 → 또 넣어 두 번 → 방법 셋 → 오늘 날짜 함정 → 날짜는 밖에서.
import script from './iv-rerun.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { code, interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '김하늘 · 데이터 엔지니어',
  question: ['배치가 중간에 죽었어요.', '그냥 다시 돌려도 되나요?'],
  rail: [
    ['twice', '무엇이 문제'],
    ['same', '방법 셋'],
    ['now', '날짜 함정'],
    ['arg', '밖에서 받기'],
  ],
  bones: [
    ['지우고', '지우고 넣기', '한 트랜잭션으로'],
    ['날짜는', '날짜는 밖에서', '지난달 것도 똑같이'],
    ['다시', '다시 돌려도 됩니다', '멱등'],
  ],
  turn: 'same',
  cues: (w) => ({
    half: w('twice', '절반이'),
    more: w('twice', '또 넣으면'),
    dup: w('twice', '그 절반이'),
    word: w('same', '멱등'),
    del: w('part', '지우고'),
    tx: w('part', '한 트랜잭션'),
    id: w('merge', '겹치지'),
    flip: w('swap', '바꿔치기'),
    safe: w('swap', '사람들은'),
    today: w('now', '오늘 날짜'),
    wrong: w('now', '오늘 것이'),
    out: w('arg', '밖에서'),
    month: w('arg', '지난달'),
  }),
  body(ctx, t, q, { on, S }) {
    S('twice', 'same', () => {
      const cell = (i, y, at, fill, label) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x: 420 + i * 180, y, w: 160, h: 100, r: 14 }, { fill })
          text(ctx, label, 500 + i * 180, y + 65, {
            size: 42,
            font: MONO,
            weight: 700,
            align: 'center',
            fill: color.white,
          })
        })
      text(ctx, '첫 번째', 380, 325, { size: 44, weight: 800, align: 'right' })
      for (let i = 0; i < 3; i++) cell(i, 260, q.half - 0.3 + i * 0.15, color.sky, `${i + 1}`)
      popIn(ctx, t, q.half + 0.5, 1050, 310, () => chip(ctx, '죽음', 1050, 310, { size: 46 }))
      layer(ctx, { alpha: on(q.more) }, () => text(ctx, '다시', 380, 505, { size: 44, weight: 800, align: 'right' }))
      for (let i = 0; i < 6; i++)
        cell(i, 440, q.more + i * 0.12, i < 3 && t > q.dup ? color.warn : color.sky, `${i + 1}`)
      popIn(ctx, t, q.dup, 680, 640, () => chip(ctx, '1 · 2 · 3 이 두 번', 680, 640, { size: 50, fill: color.warn }))
    })
    S('same', 'now', () => {
      const now = ['part', 'merge', 'swap'].findLastIndex((id) => t > q[`_${id}`])
      layer(ctx, { alpha: 1 - on(q._part) }, () =>
        popIn(ctx, t, q.word, 960, 450, () =>
          chip(ctx, '멱등: 몇 번을 해도 같은 결과', 960, 450, { size: 64, fill: color.sky }),
        ),
      )
      const row = (c, x, y, w, s, fill, ink = color.white) => {
        box(c, { x, y, w, h: 58, r: 12 }, { fill })
        text(c, s, x + w / 2, y + 41, { size: 32, font: MONO, weight: 700, align: 'center', fill: ink })
      }
      ways(ctx, t, [
        {
          at: q._part,
          head: '지우고 넣기',
          lit: now === 0 ? 1 : 0,
          plus: '하루 치를 통째로',
          plusAt: q.del + 0.5,
          minus: '한 트랜잭션으로 묶기',
          minusAt: q.tx,
          draw(c, x, y, w) {
            code(c, ["DELETE … '03-04'", "INSERT … '03-04'"], x + 40, y + 45, w - 80, { size: 40 })
          },
        },
        {
          at: q._merge,
          head: '있으면 고치기',
          lit: now === 1 ? 1 : 0,
          plus: '줄마다 고치거나 넣거나',
          minus: '겹치지 않는 번호가 필요',
          minusAt: q.id,
          draw(c, x, y, w) {
            row(c, x + 50, y + 25, w - 100, 'id 7  고침', color.sky)
            row(c, x + 50, y + 95, w - 100, 'id 8  고침', color.sky)
            row(c, x + 50, y + 165, w - 100, 'id 9  새로', color.ink)
          },
        },
        {
          at: q._swap,
          head: '바꿔치기',
          lit: now === 2 ? 1 : 0,
          plus: '읽는 사람은 늘 멀쩡',
          plusAt: q.safe,
          minus: '자리가 두 배 필요',
          minusAt: q.safe + 1.2,
          draw(c, x, y, w) {
            const p = on(q.flip, 0.7)
            row(c, x + 40 + p * (w / 2), y + 45, w / 2 - 80, '옛 표', color.gray)
            row(c, x + 40 + (1 - p) * (w / 2), y + 145, w / 2 - 80, '새 표', color.sky)
            text(c, p < 0.5 ? '지금 쓰는 표' : '', x + w / 4, y + 30, {
              size: 28,
              weight: 700,
              align: 'center',
              fill: color.gray,
            })
            if (p > 0.5)
              text(c, '지금 쓰는 표', x + w / 4, y + 130, { size: 28, weight: 700, align: 'center', fill: color.sky })
          },
        },
      ])
    })
    S('now', null, () => {
      const fixed = on(q.out)
      code(ctx, [t < q.out ? 'day = date.today()' : 'day = sys.argv[1]'], 420, 210, 1080, {
        size: 56,
        hot: t < q.out ? [] : [0],
      })
      const card = (x, head, val, tone, at) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x, y: 420, w: 560, h: 260, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
          text(ctx, head, x + 280, 500, { size: 42, weight: 700, align: 'center', fill: color.gray })
          text(ctx, val, x + 280, 610, { size: 68, font: MONO, weight: 700, align: 'center', fill: tone })
        })
      const past = t > q.month
      card(260, '다시 돌릴 날', past ? '02-04' : '03-04', color.sky, q._now + 0.6)
      arrow(ctx, [840, 550], [1080, 550], on(q.wrong - 0.3), { width: 9, stroke: fixed > 0.5 ? color.sky : color.warn })
      card(
        1100,
        '나온 결과',
        fixed < 0.5 ? '03-05' : past ? '02-04' : '03-04',
        fixed < 0.5 ? color.warn : color.sky,
        q.wrong,
      )
    })
    note(ctx, t, '어제 것을 돌렸는데 오늘 것이 나와요', q.wrong + 0.4, q._arg, { y: 790, fill: color.warn, size: 48 })
    note(ctx, t, '실행할 때 날짜를 넘겨요', q.out + 0.2, q._end - 0.25, { y: 790, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.half },
    { kind: 'thud', at: q.half + 0.5 },
    { kind: 'slide', at: q.more },
    { kind: 'low', at: q.dup },
    { kind: 'chime', at: q.word },
    { kind: 'pop', at: q._part },
    { kind: 'pop', at: q._merge, up: 1 },
    { kind: 'pop', at: q._swap, up: 2 },
    { kind: 'slide', at: q.flip },
    { kind: 'low', at: q.wrong },
    { kind: 'chime', at: q.out },
    { kind: 'tick', at: q.month },
  ],
})
