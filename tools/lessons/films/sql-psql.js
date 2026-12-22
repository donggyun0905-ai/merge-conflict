// 교육 영상 "psql" 의 그림: 쌍반점을 기다리는 화면 → 역빗금 명령 → 세로로 펴기 → -c → -f.
import script from './sql-psql.script.js'
import { arrive, arrow, chip, color, layer, MONO, note, place, terminal } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['쿼리를 쳤는데', '조용하기만 해요'],
  cues: (w) => ({
    dash: w('semi', '빼기로'),
    semi: w('semi', '쌍반점을'),
    out: w('semi', '바로'),
    dt: w('slash', '디티는'),
    d: w('slash', '디와'),
    x: w('wide', '엑스를'),
    c: w('once', '씨'),
    f: w('file', '에프로'),
    dep: w('file', '배포'),
  }),
  rules: [
    ['쌍반점으로', '조용할 때는', '; 로 끝내기', '프롬프트가  shop-#  이면 기다리는 중'],
    ['역빗금으로', '둘러볼 때는', '\\dt   \\d 표이름', '나갈 때는 \\q'],
  ],
  turn: 'why',
  poster: (q) => q.out + 0.8,
  body(ctx, t, q, { on, S }) {
    const T = (rows, more = {}) =>
      terminal(ctx, t, { x: 260, y: 220, w: 1400, size: 46, prompt: 'shop=# ', rows, ...more })
    S('ask', 'semi', () =>
      T(
        [
          { cmd: 'SELECT count(*) FROM orders', at: 0.6 },
          { out: 'shop-#', at: 2 },
        ],
        { x: 110, y: 440, w: 1090 },
      ),
    )
    S('semi', 'why', () => {
      T([
        { cmd: 'SELECT count(*) FROM orders', at: -3 },
        { out: t > q.semi ? 'shop-# ;' : 'shop-#', at: -3, warn: t > q.dash && t < q.semi },
        { out: ' count', at: q.out },
        { out: '-------', at: q.out },
        { out: ' 18204', at: q.out + 0.1 },
      ])
      layer(ctx, { alpha: on(q.dash) * (1 - on(q.semi)) }, () => {
        arrow(ctx, [1000, 465], [760, 420], 1, { stroke: color.warn, width: 9 })
        chip(ctx, '=# 가 -# 로: 아직 안 끝났어요', 1010, 490, { size: 42, fill: color.warn, align: 'left' })
      })
    })
    S('why', 'slash', () => {
      place(ctx, { x: 1110, y: 270, w: 600, h: 420 }, '서버', { size: 46, under: '화면도 마우스도 없음' })
      card(ctx, { x: 210, y: 380, w: 560, h: 200 }, '내 터미널', 'ssh 로 접속', { size: 56 })
      arrow(ctx, [790, 480], [1090, 480], on(q._why + 0.5), { width: 12 })
      layer(ctx, { alpha: arrive(t, q._why + 1.2) }, () =>
        chip(ctx, 'psql', 1410, 480, { size: 72, font: MONO, fill: color.sky }),
      )
    })
    S('slash', 'wide', () =>
      t < q.d - 0.3
        ? T([
            { cmd: '\\dt', at: q.dt },
            { out: ' 이름        | 종류  | 주인', at: q.dt + 0.5 },
            { out: ' customers | 테이블 | app', at: q.dt + 0.6 },
            { out: ' orders    | 테이블 | app', at: q.dt + 0.7 },
          ])
        : T([
            { cmd: '\\d orders', at: q.d - 0.2 },
            { out: ' id          | integer  | not null', at: q.d + 0.6 },
            { out: ' customer_id | integer  | not null', at: q.d + 0.7 },
            { out: ' amount      | integer  |', at: q.d + 0.8 },
            { out: ' 인덱스: orders_pkey (id)', at: q.d + 0.9 },
          ]),
    )
    S('wide', 'once', () =>
      t < q.x
        ? T([
            { cmd: 'SELECT * FROM orders WHERE id = 7;', at: q._wide },
            { out: ' id | customer_id | amount | status | crea', at: q._wide + 0.6, warn: true },
            { out: 'ted_at | memo | coupon ', at: q._wide + 0.6, warn: true },
            { out: '  7 |        2001 |  32000 | paid   | 2026', at: q._wide + 0.7, warn: true },
          ])
        : T([
            { cmd: '\\x', at: q.x },
            { out: 'id          | 7', at: q.x + 0.6 },
            { out: 'customer_id | 2001', at: q.x + 0.7 },
            { out: 'amount      | 32000', at: q.x + 0.8 },
            { out: 'status      | paid', at: q.x + 0.9 },
          ]),
    )
    S('once', 'file', () =>
      T(
        [
          { cmd: 'psql shop -c "SELECT count(*) FROM orders;"', at: q.c - 0.4 },
          { out: ' 18204', at: q.c + 0.9 },
        ],
        { prompt: '$ ' },
      ),
    )
    S('file', 'end', () => {
      T(
        [
          { cmd: 'psql shop -f migrate.sql', at: q.f - 0.4 },
          { out: 'ALTER TABLE', at: q.f + 0.7 },
          { out: 'CREATE INDEX', at: q.f + 0.8 },
        ],
        { prompt: '$ ' },
      )
    })
    note(ctx, t, '배포 스크립트에도 그대로', q.dep, q._end, { y: 780, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'low', at: 2 },
    { kind: 'low', at: q.dash },
    { kind: 'tick', at: q.semi },
    { kind: 'chime', at: q.out },
    { kind: 'slide', at: q._why + 0.5 },
    { kind: 'tick', at: q.dt },
    { kind: 'tick', at: q.d },
    { kind: 'pop', at: q.x },
    { kind: 'chime', at: q.c + 0.9, soft: true },
    { kind: 'tick', at: q.f },
  ],
})
