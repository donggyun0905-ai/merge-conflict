// 교육 영상 "자주 쓰는 명령어" 의 그림: 세 곳을 지나가는 파일 → diff → log → status.
import script from './git-commands.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, place, terminal, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const SPOTS = [
  ['작업 폴더', '고치는 곳'],
  ['스테이징', '담아 둔 곳'],
  ['내 저장소', '기록이 남는 곳'],
  ['회사 저장소', '함께 보는 곳'],
]
const DIFF = [
  ['  function grade(pm10) {', 0],
  ['-   if (pm10 > 100) return "나쁨"', -1],
  ['+   if (pm10 > 80) return "나쁨"', 1],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '최유나 · Git 담당',
  title: ['매일 쓰는 Git,', '일곱 개면 돼요'],
  cues: (w) => ({
    work: w('where', '작업 폴더'),
    stage: w('where', '스테이징'),
    repo: w('where', '저장소'),
    add: w('add', '애드'),
    commit: w('add', '커밋'),
    push: w('push', '푸시'),
    mine: w('push', '내 컴퓨터'),
    minus: w('diff', '빠진'),
    plus: w('diff', '더한'),
    line: w('log', '한 줄씩'),
    now: w('status', '지금'),
    next: w('status', '다음에'),
  }),
  rules: [
    ['담고', '매일의 순서', 'add → commit → push', '담고, 남기고, 올리기'],
    ['막히면', '막히면', 'git status', '다음에 칠 명령까지 알려 줘요'],
  ],
  turn: 'add',
  poster: (q) => q.commit + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'where', () =>
      ['status', 'diff', 'add', 'commit', 'log', 'switch', 'push'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 3 + i * 0.18) }, () =>
          chip(ctx, s, 270 + (i % 3) * 320, 510 + Math.floor(i / 3) * 130, { size: 46, font: MONO, fill: color.sky }),
        ),
      ),
    )
    S('where', 'diff', () => {
      const at = [q.work, q.stage, q.repo, q._push]
      SPOTS.forEach(([name, sub], i) =>
        layer(ctx, { alpha: arrive(t, at[i]) }, () =>
          place(ctx, { x: 80 + i * 450, y: 230, w: 410, h: 430 }, name, {
            size: 42,
            under: sub,
            tone: i === 3 ? color.sky : color.ink,
          }),
        ),
      )
      const p = on(q.add, 0.7) + on(q.commit, 0.7) + on(q.push, 0.7)
      if (t > q.work) card(ctx, { x: 135 + p * 450, y: 430, w: 300, h: 140 }, 'app.ts', '', { size: 46 })
      ;['add', 'commit', 'push'].forEach((s, i) =>
        layer(ctx, { alpha: on(q[s]) }, () => {
          arrow(ctx, [330 + i * 450, 745], [680 + i * 450, 745], on(q[s], 0.7), { width: 10 })
          text(ctx, `git ${s}`, 505 + i * 450, 825, { size: 44, font: MONO, weight: 700, align: 'center' })
        }),
      )
    })
    S('diff', 'log', () => {
      chip(ctx, 'git diff', 960, 210, { size: 52, font: MONO })
      DIFF.forEach(([s, kind], i) => {
        const at = kind < 0 ? q.minus : kind > 0 ? q.plus : q._diff
        const tone = kind < 0 ? color.warnSoft : kind > 0 ? color.skySoft : color.white
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x: 310, y: 320 + i * 110, w: 1300, h: 96, r: 14 }, { fill: tone })
          text(ctx, s, 360, 384 + i * 110, {
            size: 48,
            font: MONO,
            weight: 700,
            fill: kind < 0 ? color.warn : kind > 0 ? color.sky : color.gray,
          })
        })
      })
    })
    S('log', 'end', () => {
      const st = t > q._status
      terminal(ctx, t, {
        x: 260,
        y: 220,
        w: 1400,
        size: 46,
        rows: st
          ? [
              { cmd: 'git status', at: q._status + 0.3 },
              { out: '현재 브랜치 fix/dust-grade', at: q.now },
              { out: '스테이징하지 않은 변경: app.ts', at: q.now + 0.2, warn: true },
              { out: '  ("git add <파일>" 로 담으세요)', at: q.next },
            ]
          : [
              { cmd: 'git log --oneline', at: q._log + 0.3 },
              { out: 'a1f9c02 fix: 미세먼지 등급 기준 수정', at: q.line },
              { out: '77be310 feat: 버스 도착 알림', at: q.line + 0.2 },
              { out: '3cd8812 docs: 배포 순서 정리', at: q.line + 0.4 },
            ],
      })
      if (st)
        layer(ctx, { alpha: on(q.next) }, () => chip(ctx, '다음에 칠 명령', 1130, 700, { size: 50, fill: color.sky }))
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.work },
    { kind: 'pop', at: q.stage, up: 1 },
    { kind: 'pop', at: q.repo, up: 2 },
    { kind: 'slide', at: q.add },
    { kind: 'slide', at: q.commit },
    { kind: 'slide', at: q.push },
    { kind: 'low', at: q.minus },
    { kind: 'pop', at: q.plus },
    { kind: 'tick', at: q.line },
    { kind: 'chime', at: q.next },
  ],
})
