// 교육 영상 "묶고, 줄이고, 정해진 시각에" 의 그림: tar 와 gzip → 별 다섯 칸 → 월요일 → 전체 경로 → 결과 남기기.
import script from './linux-cron.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['매일 새벽 세 시,', '누가 일어날까요?'],
  cues: (w) => ({
    tar: w('tar', '타르는'),
    zip: w('tar', '지집은'),
    star: w('cron', '별'),
    f1: w('five', '분'),
    f2: w('five', '시'),
    f3: w('five', '일'),
    f4: w('five', '월'),
    f5: w('five', '요일'),
    three: w('five', '영과'),
    mon: w('week', '월요일에만'),
    any: w('week', '아무'),
    path: w('path', '경로예요'),
    whole: w('path', '처음부터'),
    dumb: w('log', '실패해도'),
    file: w('log', '파일에'),
  }),
  rules: [
    ['분', '별 다섯 칸', '분 시 일 월 요일', '0 3 * * *   매일 새벽 3시'],
    ['경로는', '안 돌 때는', '전체 경로, 그리고 로그', '>> /var/log/backup.log 2>&1'],
  ],
  turn: 'cron',
  poster: (q) => q.three + 1.2,
  body(ctx, t, q, { on, S }) {
    const cells5 = (vals, at, y = 250) =>
      ['분', '시', '일', '월', '요일'].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, at(i)) }, () => {
          const hot = vals[i] !== '*'
          box(
            ctx,
            { x: 235 + i * 295, y, w: 260, h: 230, r: 26 },
            { fill: hot ? color.skySoft : color.white, stroke: hot ? color.sky : color.ink, width: 7, shadow: true },
          )
          text(ctx, vals[i], 365 + i * 295, y + 155, {
            size: 120,
            weight: 800,
            font: MONO,
            align: 'center',
            fill: hot ? color.sky : color.ink,
          })
          text(ctx, n, 365 + i * 295, y + 300, { size: 50, weight: 700, align: 'center' })
        }),
      )
    S('ask', 'tar', () => {
      layer(ctx, { alpha: arrive(t, 0.8) }, () =>
        text(ctx, '03:00', 130, 640, { size: 210, weight: 800, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, 2.2) }, () =>
        text(ctx, '로그 묶어서 치우기', 140, 740, { size: 52, weight: 700, fill: color.gray }),
      )
    })
    S('tar', 'cron', () => {
      const p = on(q.tar, 0.8)
      const z = on(q.zip, 0.8)
      ;['app.log', 'web.log', 'db.log'].forEach((s, i) =>
        layer(ctx, { alpha: 1 - p }, () =>
          card(ctx, { x: 150 + p * 560, y: 230 + i * 175 + p * (1 - i) * 175, w: 460, h: 150 }, s, '', { size: 50 }),
        ),
      )
      layer(ctx, { alpha: p }, () => {
        const h = 480 * (1 - z * 0.72)
        box(
          ctx,
          { x: 710, y: 700 - h, w: 500, h, r: 26 },
          { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
        )
        text(ctx, z > 0.5 ? 'logs.tar.gz' : 'logs.tar', 960, 712 - h / 2, {
          size: 58,
          weight: 800,
          font: MONO,
          align: 'center',
        })
        text(ctx, `${Math.round(300 - z * 262)}MB`, 960, 770, {
          size: 48,
          weight: 700,
          align: 'center',
          fill: color.sky,
        })
      })
      layer(ctx, { alpha: z }, () => chip(ctx, 'tar -czf logs.tar.gz logs/', 960, 850, { size: 40, font: MONO }))
    })
    S('cron', 'path', () => {
      const wk = t > q._week
      const v = wk
        ? ['0', '3', '*', '*', t > q.mon - 0.8 ? '1' : '*']
        : t > q.three
          ? ['0', '3', '*', '*', '*']
          : ['*', '*', '*', '*', '*']
      const names = [q.f1, q.f2, q.f3, q.f4, q.f5]
      cells5(v, (i) => q.star + i * 0.15)
      if (t > q._five && t < q.three)
        names.forEach((at, i) =>
          layer(ctx, { alpha: t > at && t < (names[i + 1] ?? q.three) ? 1 : 0 }, () =>
            box(ctx, { x: 235 + i * 295, y: 250, w: 260, h: 230, r: 26 }, { stroke: color.sky, width: 12 }),
          ),
        )
    })
    note(ctx, t, '매일 새벽 3시 정각', q.three + 0.4, q._week, { y: 740, fill: color.sky, size: 56 })
    note(ctx, t, '월요일 새벽 3시', q.mon, q.any - 0.1, { y: 740, fill: color.sky, size: 56 })
    note(ctx, t, '*  =  아무 때나', q.any + 0.2, q._path, { y: 740, fill: color.ink, size: 56 })
    S('path', 'log', () => {
      code(ctx, ['0 3 * * * backup.sh'], 260, 220, 1400, { size: 56 })
      layer(ctx, { alpha: arrive(t, q.path - 0.3) }, () =>
        chip(ctx, 'backup.sh: 명령어를 찾을 수 없음', 960, 420, { size: 46, fill: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.whole) }, () => {
        arrow(ctx, [960, 480], [960, 570], 1, { width: 10 })
        code(ctx, ['0 3 * * * /home/dev/bin/backup.sh'], 260, 600, 1400, { size: 56, hot: [0] })
      })
    })
    S('log', 'end', () => {
      layer(ctx, { alpha: arrive(t, q._log + 0.2) }, () =>
        card(ctx, { x: 200, y: 230, w: 660, h: 230 }, '새벽 3시', t > q.dumb ? '실패, 아무도 모름' : '혼자 도는 중', {
          size: 64,
          tone: t > q.dumb ? color.warn : color.sky,
        }),
      )
      layer(ctx, { alpha: arrive(t, q.file) }, () => {
        arrow(ctx, [880, 345], [1040, 345], on(q.file), { width: 11 })
        card(ctx, { x: 1060, y: 230, w: 660, h: 230 }, 'backup.log', '아침에 열어 봐요', { size: 64 })
        code(ctx, ['… backup.sh >> /var/log/backup.log 2>&1'], 260, 620, 1400, { size: 52, hot: [0] })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.8 },
    { kind: 'slide', at: q.tar },
    { kind: 'thud', at: q.zip + 0.4 },
    { kind: 'pop', at: q.star },
    { kind: 'chime', at: q.three },
    { kind: 'tick', at: q.mon },
    { kind: 'low', at: q.path },
    { kind: 'pop', at: q.whole },
    { kind: 'thud', at: q.dumb },
    { kind: 'chime', at: q.file, soft: true },
  ],
})
