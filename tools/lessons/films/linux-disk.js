// 교육 영상 "디스크가 꽉 찼을 때" 의 그림: df → du 로 내려가기 → 옛 로그 지우기 → 다시 켜고 확인 → logrotate.
import script from './linux-disk.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, terminal, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const COLS = [
  [
    ['/var', '41G'],
    ['/usr', '6.2G'],
    ['/home', '1.1G'],
  ],
  [
    ['/var/log', '38G'],
    ['/var/lib', '2.4G'],
    ['/var/cache', '310M'],
  ],
  [
    ['app.log.*', '36G'],
    ['syslog', '1.2G'],
    ['auth.log', '40M'],
  ],
]
const LOGS = [
  ['app.log', '2G'],
  ['app.log.1', '12G'],
  ['app.log.2', '12G'],
  ['app.log.3', '12G'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['서버는 켜져 있는데', '저장이 안 돼요'],
  cues: (w) => ({
    full: w('df', '어느'),
    big: w('du', '가장'),
    down: w('du', '한 칸씩'),
    log: w('found', '로그였어요'),
    use: w('old', '지금'),
    rm: w('old', '옛 로그부터'),
    up: w('restart', '다시'),
    see: w('restart', '상태를'),
    zip: w('rotate', '줄이고'),
    del: w('rotate', '지워요'),
  }),
  rules: [
    ['디에프로', '찾을 때는', 'df 로 디스크, du 로 폴더', 'df -h   →   du -sh /var/log/*'],
    ['그리고', '치운 다음에는', '다시 안 차게', 'logrotate 에 맡기기'],
  ],
  turn: 'df',
  hard: 'ask',
  poster: (q) => q.rm + 1,
  body(ctx, t, q, { on, S }) {
    const disk = (x, y, w, name, p, warn) => {
      text(ctx, name, x, y - 24, { size: 44, weight: 700, font: MONO })
      box(ctx, { x, y, w, h: 100, r: 20 }, { fill: color.white, stroke: color.ink, width: 6 })
      box(ctx, { x: x + 10, y: y + 10, w: (w - 20) * p, h: 80, r: 14 }, { fill: warn ? color.warn : color.sky })
      text(ctx, `${Math.round(p * 100)}%`, x + w + 30, y + 70, {
        size: 58,
        weight: 800,
        fill: warn ? color.warn : color.ink,
      })
    }
    S('ask', 'df', () => disk(140, 560, 860, '/', 0.6 + on(2, 1.4) * 0.4, t > 3.2))
    S('df', 'du', () => {
      chip(ctx, 'df -h', 960, 190, { size: 54, font: MONO })
      ;[
        ['/', 1],
        ['/data', 0.42],
        ['/boot', 0.18],
      ].forEach(([n, p], i) => {
        const hot = i === 0 && t > q.full
        layer(ctx, { alpha: arrive(t, q._df + 0.3 + i * 0.2) * (t > q.full && i ? 0.3 : 1) }, () =>
          disk(330, 340 + i * 190, 1050, n, p, hot),
        )
      })
    })
    S('du', 'old', () => {
      chip(ctx, t > q.down + 1 ? 'du -sh /var/log/*' : t > q.down ? 'du -sh /var/*' : 'du -sh /*', 960, 190, {
        size: 50,
        font: MONO,
      })
      COLS.forEach((rows, c) =>
        layer(ctx, { alpha: arrive(t, [q._du + 0.3, q.down, q.down + 1][c]) }, () => {
          rows.forEach(([n, s], i) => {
            const hot = i === 0 && t > (c === 0 ? q.big : [0, q.down + 0.6, q.log][c])
            box(
              ctx,
              { x: 90 + c * 600, y: 290 + i * 140, w: 540, h: 118, r: 18 },
              {
                fill: hot ? (c === 2 ? color.warnSoft : color.skySoft) : color.white,
                stroke: hot ? (c === 2 ? color.warn : color.sky) : color.faint,
                width: 5,
              },
            )
            text(ctx, n, 120 + c * 600, 365 + i * 140, { size: 42, weight: 700, font: MONO })
            text(ctx, s, 600 + c * 600, 365 + i * 140, {
              size: 44,
              weight: 800,
              align: 'right',
              fill: hot && c === 2 ? color.warn : color.ink,
            })
          })
          if (c) arrow(ctx, [42 + c * 600, 349], [86 + c * 600, 349], 1, { width: 8 })
        }),
      )
    })
    note(ctx, t, '날마다 쌓였는데 아무도 안 치웠어요', q.log + 0.6, q._old, { y: 790, fill: color.warn, size: 46 })
    S('old', 'rotate', () => {
      const p = on(q.rm + 0.4, 1)
      LOGS.forEach(([n, s], i) =>
        layer(ctx, { alpha: i ? 1 - on(q.rm + 0.2 + i * 0.2) * 0.88 : 1 }, () =>
          card(ctx, { x: 110 + i * 435, y: 220, w: 395, h: 190 }, n, s, {
            size: 46,
            tone: i ? color.gray : color.sky,
            fill: !i && t > q.use ? color.skySoft : color.white,
          }),
        ),
      )
      layer(ctx, { alpha: on(q.use) }, () => chip(ctx, '쓰는 중: 그대로', 307, 470, { size: 38, fill: color.sky }))
      if (t < q._restart) disk(330, 620, 1050, '/', 1 - p * 0.59, p < 0.3)
      else
        terminal(ctx, t, {
          x: 460,
          y: 540,
          w: 1000,
          size: 44,
          rows: [
            { cmd: 'systemctl restart app', at: q.up },
            { cmd: 'systemctl status app', at: q.see },
            { out: '활성: active (running)', at: q.see + 0.8 },
          ],
        })
    })
    S('rotate', 'end', () => {
      chip(ctx, 'logrotate', 960, 190, { size: 54, font: MONO, fill: color.sky })
      ;[
        ['app.log', 1, '오늘'],
        ['app.log.1', 1, '어제'],
        ['app.log.2.gz', 0.35, '그제'],
        ['app.log.7.gz', 0.35, '지난주'],
      ].forEach(([n, h, s], i) => {
        const k = i > 1 ? 1 - on(q.zip) * (1 - h) : 1
        const gone = i === 3 ? on(q.del) : 0
        layer(ctx, { alpha: arrive(t, q._rotate + 0.4 + i * 0.25) * (1 - gone * 0.85) }, () => {
          box(
            ctx,
            { x: 170 + i * 410, y: 700 - 380 * k, w: 330, h: 380 * k, r: 18 },
            { fill: i > 1 && t > q.zip ? color.sky : color.skyMid },
          )
          text(ctx, i > 1 && t < q.zip ? n.replace('.gz', '') : n, 335 + i * 410, 765, {
            size: 38,
            font: MONO,
            weight: 700,
            align: 'center',
          })
          text(ctx, s, 335 + i * 410, 820, { size: 38, align: 'center', fill: color.gray })
        })
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 3.3 },
    { kind: 'low', at: q.full },
    { kind: 'tick', at: q.big },
    { kind: 'tick', at: q.down, up: 1 },
    { kind: 'tick', at: q.down + 1, up: 2 },
    { kind: 'thud', at: q.log },
    { kind: 'pop', at: q.use },
    { kind: 'slide', at: q.rm + 0.3 },
    { kind: 'chime', at: q.see + 0.8 },
    { kind: 'slide', at: q.zip },
    { kind: 'low', at: q.del },
  ],
})
