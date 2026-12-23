// 교육 영상 "파일 고치고 만들고 지우기" 의 그림: 꺾쇠 하나와 둘을 나란히 → cat 으로 확인 → 지우기 전에 ls.
import script from './term-files.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, terminal, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const OLD = ['*.log', 'node_modules/']
const NEW = '*.env'
/** A file as a sheet with its lines; the new line is blue. */
const sheetOf = (ctx, x, y, lines, tone) => {
  box(
    ctx,
    { x, y, w: 500, h: 380, r: 22 },
    { fill: color.white, stroke: tone ? color.faint : color.warn, width: 6, shadow: true },
  )
  chip(ctx, '.gitignore', x + 250, y + 55, { size: 34, fill: color.ink, font: MONO })
  lines.forEach((s, i) =>
    text(ctx, s, x + 50, y + 160 + i * 75, {
      size: 46,
      font: MONO,
      weight: 700,
      fill: s === NEW ? color.sky : color.ink,
    }),
  )
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['꺾쇠 하나 차이로', '파일을 날렸어요'],
  cues: (w) => ({
    wipe: w('make', '지우고'),
    tail: w('add', '끝에'),
    keep: w('add', '있던 줄은'),
    left: w('same', '왼쪽은'),
    right: w('same', '오른쪽은'),
    cat: w('check', '캣으로'),
    bin: w('rm', '휴지통이'),
    gone: w('rm', '지우면'),
    list: w('ls', '목록을'),
    ok: w('ls', '맞으면'),
  }),
  rules: [
    ['하나는', '글을 파일로', '> 덮어쓰기   >> 덧붙이기'],
    ['지우기', '지우기 전에', '먼저 보기', 'ls *.log  →  rm *.log'],
  ],
  turn: 'check',
  hard: 'make',
  poster: (q) => q.right + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'make', () => {
      sheetOf(ctx, 120, 480, OLD, 1)
      layer(ctx, { alpha: arrive(t, 2.4) }, () => sheetOf(ctx, 720, 480, [NEW], 0))
      arrow(ctx, [580, 640], [700, 640], on(2.2), { stroke: color.warn, width: 10 })
    })
    S('make', 'check', () => {
      const two = t > q._add
      const both = t > q._same
      layer(ctx, { alpha: both ? 1 : 1 - on(q._add) * 0.6 }, () => {
        code(ctx, ['echo "*.env" > .gitignore'], 100, 170, 830, { size: 44 })
        sheetOf(ctx, 260, 360, t > q.wipe ? [NEW] : OLD, t > q.wipe ? 0 : 9)
      })
      layer(ctx, { alpha: on(q._add) }, () => {
        code(ctx, ['echo "*.env" >> .gitignore'], 990, 170, 830, { size: 44 })
        sheetOf(ctx, 1150, 360, t > q.tail ? [...OLD, NEW] : OLD, 2)
      })
      if (!two) note(ctx, t, '있던 두 줄이 사라졌어요', q.wipe + 0.3, q._add, { x: 520, y: 830, fill: color.warn })
      if (!both) note(ctx, t, '있던 줄은 그대로', q.keep, q._same, { x: 1405, y: 830, fill: color.sky })
      note(ctx, t, '한 줄', q.left, q._check, { x: 520, y: 830, fill: color.warn, size: 54 })
      note(ctx, t, '세 줄', q.right, q._check, { x: 1405, y: 830, fill: color.sky, size: 54 })
    })
    S('check', 'rm', () =>
      terminal(ctx, t, {
        x: 310,
        y: 250,
        w: 1300,
        size: 50,
        rows: [
          { cmd: 'echo "*.env" >> .gitignore', at: q._check + 0.2 },
          { cmd: 'cat .gitignore', at: q.cat },
          { out: '*.log', at: q.cat + 0.9 },
          { out: 'node_modules/', at: q.cat + 1 },
          { out: '*.env', at: q.cat + 1.1 },
        ],
      }),
    )
    S('rm', 'end', () => {
      const ls = t > q._ls
      const dead = t > q.ok + 0.6
      ;['app.log', 'old.log', 'notes.txt'].forEach((s, i) => {
        const log = i < 2
        const gone = !ls ? i === 1 && t > q.gone : dead && log
        layer(ctx, { alpha: gone ? 0.12 : 1 }, () =>
          card(ctx, { x: 240 + i * 500, y: 200, w: 440, h: 190 }, s, '', {
            size: 54,
            tone: ls && log && t > q.list ? color.warn : color.sky,
          }),
        )
      })
      if (!ls) {
        chip(ctx, 'rm old.log', 960, 520, { size: 54, font: MONO })
        note(ctx, t, '휴지통 없음', q.bin, q._ls, { y: 700, fill: color.warn, size: 60 })
      } else
        terminal(ctx, t, {
          x: 460,
          y: 480,
          w: 1000,
          size: 50,
          rows: [
            { cmd: 'ls *.log', at: q._ls + 0.3 },
            { out: 'app.log  old.log', at: q.list },
            { cmd: 'rm *.log', at: q.ok },
          ],
        })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.4 },
    { kind: 'thud', at: q.wipe },
    { kind: 'pop', at: q.tail },
    { kind: 'chime', at: q.right },
    { kind: 'tick', at: q.cat },
    { kind: 'thud', at: q.gone },
    { kind: 'tick', at: q.list },
    { kind: 'chime', at: q.ok, soft: true },
  ],
})
