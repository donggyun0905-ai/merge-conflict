// 교육 영상 "실수 되돌리기 (커밋 전)" 의 그림: 두 자리 → 담은 것만 빼기 → 내용 버리기 → stash → status.
import script from './collab-restore.script.js'
import { chip, color, layer, MONO, note, place, terminal } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '최유나 · Git 담당',
  title: ['로그 파일까지', '다 담겼어요'],
  cues: (w) => ({
    stage: w('two', '스테이징이냐'),
    work: w('two', '작업 폴더냐'),
    out: w('staged', '담은 것만'),
    same: w('staged', '파일 내용은'),
    drop: w('plain', '버리고'),
    never: w('lost', '못'),
    put: w('save', '치워'),
    back: w('save', '다시'),
    only: w('status', '내가'),
  }),
  rules: [
    ['스테이지드는', '담은 것만 빼기', 'git restore --staged', '파일 내용은 그대로'],
    ['없으면', '고친 내용 버리기', 'git restore', '못 되찾아요'],
  ],
  turn: 'save',
  hard: 'plain',
  poster: (q) => q.out + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'two', () => {
      terminal(ctx, t, {
        x: 120,
        y: 430,
        w: 1000,
        size: 46,
        rows: [
          { cmd: 'git add .', at: 0.7 },
          { out: 'app.ts', at: 2 },
          { out: 'debug.log', at: 2.3, warn: true },
        ],
      })
    })
    S('two', 'save', () => {
      const plain = t > q._plain
      const lit = (a, b) => (t > a && t < b ? 1 : 0)
      place(ctx, { x: 110, y: 260, w: 780, h: 420 }, '작업 폴더', { size: 46, lit: plain ? 1 : lit(q.work, q._staged) })
      place(ctx, { x: 1030, y: 260, w: 780, h: 420 }, '스테이징', {
        size: 46,
        lit: plain ? 0 : lit(q.stage, q.work) || (t > q._staged ? 1 : 0),
      })
      const lost = plain && t > q.drop
      card(
        ctx,
        { x: 180, y: 400, w: 640, h: 200 },
        lost ? '마지막 커밋 내용' : '고치던 내용',
        plain ? 'app.ts' : 'debug.log',
        { size: 56, tone: lost ? color.warn : color.sky, fill: lost ? color.warnSoft : color.white },
      )
      if (!plain) {
        const p = on(q.out, 0.6)
        layer(ctx, { alpha: 1 - p }, () =>
          card(ctx, { x: 1100 - p * 160, y: 400, w: 640, h: 200 }, 'debug.log', '담겨 있음', {
            size: 56,
            tone: color.warn,
          }),
        )
      }
      if (t > q._staged)
        chip(ctx, plain ? 'git restore app.ts' : 'git restore --staged debug.log', 960, 165, {
          size: 48,
          font: MONO,
          fill: plain ? color.warn : color.ink,
        })
    })
    note(ctx, t, '파일 내용은 그대로', q.same, q._plain, { x: 500, y: 800, fill: color.sky, size: 48 })
    note(ctx, t, 'Git 도 기억하지 못해요', q.never, q._save, { y: 800, fill: color.warn, size: 52 })
    S('save', 'status', () => {
      const p = on(q.put, 0.7) - on(q.back, 0.7)
      place(ctx, { x: 110, y: 260, w: 780, h: 420 }, '작업 폴더', { size: 46 })
      place(ctx, { x: 1030, y: 260, w: 780, h: 420 }, 'stash', { size: 46, lit: p, tone: color.sky })
      card(ctx, { x: 180 + p * 920, y: 400, w: 640, h: 200 }, '고치던 내용', 'app.ts', { size: 56 })
      chip(ctx, t > q.back ? 'git stash pop' : 'git stash', 960, 165, { size: 48, font: MONO })
    })
    S('status', 'end', () =>
      terminal(ctx, t, {
        x: 310,
        y: 260,
        w: 1300,
        size: 48,
        rows: [
          { cmd: 'git status', at: q._status + 0.3 },
          { out: '커밋할 변경 사항:', at: q.only - 0.3 },
          { out: '    수정함: app.ts', at: q.only },
          { out: '추적하지 않는 파일:', at: q.only + 0.3 },
          { out: '    debug.log', at: q.only + 0.4, warn: true },
        ],
      }),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: 2.3 },
    { kind: 'pop', at: q.stage },
    { kind: 'pop', at: q.work, up: 1 },
    { kind: 'slide', at: q.out },
    { kind: 'chime', at: q.same, soft: true },
    { kind: 'thud', at: q.drop },
    { kind: 'low', at: q.never },
    { kind: 'slide', at: q.put },
    { kind: 'slide', at: q.back },
    { kind: 'tick', at: q.only },
  ],
})
