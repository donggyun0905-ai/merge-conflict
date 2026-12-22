// 교육 영상 "비밀 정보는 저장소에 넣지 않기" 의 그림: 지워도 남는 옛 커밋 → 주워 가는 프로그램 → 폐기 → 빼기 → 무시 목록 → 환경 변수.
import script from './collab-secret.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, place } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '강보라 · 보안 담당',
  title: ['키를 올렸다가', '바로 지웠어요'],
  cues: (w) => ({
    open: w('history', '예전 커밋을'),
    there: w('history', '그대로'),
    bot: w('bot', '키를 찾아다니는'),
    grab: w('bot', '금방'),
    kill: w('revoke', '폐기하고'),
    junk: w('revoke', '고철이'),
    mine: w('cached', '내 컴퓨터의'),
    line: w('ignore', '무시 목록에'),
    skip: w('ignore', '이 파일은'),
    name: w('env', '이름만'),
    val: w('env', '진짜 값은'),
  }),
  rules: [
    ['올라간', '올라간 키는', '폐기하고 새로 받기', '지워도 옛 커밋에 남아요'],
    ['폐기부터', '다시 안 올라가게', '.gitignore 에 적기', '*.env'],
  ],
  turn: 'revoke',
  hard: 'history',
  poster: (q) => q.there + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'history', () => {
      card(ctx, { x: 120, y: 480, w: 470, h: 220 }, 'push.env', 'API_KEY=…', { size: 54, tone: color.warn })
      arrow(ctx, [610, 590], [700, 590], on(2.2), { width: 10, stroke: color.gray })
      layer(ctx, { alpha: arrive(t, 2.4) }, () =>
        card(ctx, { x: 720, y: 480, w: 470, h: 220 }, '파일 삭제', '다시 push', { size: 54, tone: color.gray }),
      )
    })
    S('history', 'revoke', () => {
      const bot = t > q._bot
      ;[
        ['키 추가', 0],
        ['기능 수정', 1],
        ['키 파일 삭제', 2],
      ].forEach(([s, i]) => {
        const hot = i === 0 && t > q.open
        card(ctx, { x: 130 + i * 580, y: 230, w: 500, h: 180 }, s, i === 2 ? '새 커밋' : '예전 커밋', {
          size: 52,
          tone: hot ? color.warn : color.faint,
        })
        if (i < 2) arrow(ctx, [640 + i * 580, 320], [700 + i * 580, 320], 1, { width: 8, stroke: color.gray })
      })
      layer(ctx, { alpha: arrive(t, q.there - 0.2) }, () => {
        arrow(ctx, [380, 425], [380, 530], 1, { stroke: color.warn })
        chip(ctx, 'API_KEY=sk-7f3a…', 130, 590, { size: 48, font: MONO, fill: color.warn, align: 'left' })
      })
      if (bot) {
        const p = on(q.grab, 0.8)
        layer(ctx, { alpha: arrive(t, q.bot) }, () =>
          card(
            ctx,
            { x: 1160 - p * 330, y: 520, w: 480, h: 200 },
            '키 찾는 프로그램',
            p > 0.9 ? '하나 주웠어요' : '저장소를 뒤지는 중',
            { size: 48, tone: color.ink },
          ),
        )
      }
    })
    S('revoke', 'cached', () => {
      const dead = t > q.kill + 0.2
      layer(ctx, { alpha: dead ? 0.45 : 1 }, () =>
        card(ctx, { x: 170, y: 330, w: 700, h: 250 }, 'sk-7f3a…', dead ? '폐기됨' : '새어 나간 키', {
          size: 72,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
      if (dead) box(ctx, { x: 220, y: 425, w: 600 * on(q.kill + 0.2), h: 12, r: 6 }, { fill: color.warn })
      layer(ctx, { alpha: arrive(t, q.kill + 0.7) }, () =>
        card(ctx, { x: 1050, y: 330, w: 700, h: 250 }, 'sk-c91e…', '새 키', { size: 72 }),
      )
      note(ctx, t, '주워 가도 못 써요', q.junk, q._cached, { x: 520, y: 740, fill: color.ink, size: 50 })
    })
    S('cached', 'env', () => {
      const ig = t > q._ignore
      code(ctx, ig ? ['echo "*.env" >> .gitignore', 'git add .'] : ['git rm --cached push.env'], 310, 170, 1300, {
        size: 50,
        hot: [0],
      })
      place(ctx, { x: 210, y: 420, w: 660, h: 370 }, '내 컴퓨터', { size: 44 })
      place(ctx, { x: 1050, y: 420, w: 660, h: 370 }, '저장소', { size: 44 })
      card(ctx, { x: 300, y: 560, w: 480, h: 150 }, 'push.env', '', {
        size: 50,
        tone: t > q.mine ? color.sky : color.faint,
      })
      layer(ctx, { alpha: 1 - on(q._cached + 1.4) }, () =>
        card(ctx, { x: 1140, y: 560, w: 480, h: 150 }, 'push.env', '', { size: 50, tone: color.warn }),
      )
      if (ig) {
        arrow(ctx, [800, 635], [1030, 635], on(q.skip, 0.4) * 0.55, { width: 10, stroke: color.gray })
        layer(ctx, { alpha: on(q.skip + 0.2) }, () =>
          chip(ctx, '안 들어가요', 1380, 640, { size: 48, fill: color.ink }),
        )
      }
    })
    S('env', 'end', () => {
      layer(ctx, { alpha: arrive(t, q._env) }, () => {
        chip(ctx, '코드 (저장소)', 960, 190, { size: 42, fill: color.sky })
        code(ctx, ['const key = process.env.API_KEY'], 310, 250, 1300, { size: 52, hot: t > q.name ? [0] : [] })
      })
      layer(ctx, { alpha: arrive(t, q.val) }, () => {
        arrow(ctx, [960, 590], [960, 400], on(q.val), { width: 10 })
        chip(ctx, '서버의 환경 변수', 960, 640, { size: 42 })
        code(ctx, ['API_KEY=sk-c91e…'], 610, 700, 700, { size: 52 })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.8 },
    { kind: 'thud', at: q.there },
    { kind: 'low', at: q.bot },
    { kind: 'thud', at: q.grab + 0.6 },
    { kind: 'slide', at: q.kill },
    { kind: 'chime', at: q.kill + 0.7 },
    { kind: 'tick', at: q.mine },
    { kind: 'pop', at: q.line },
    { kind: 'thud', at: q.skip },
    { kind: 'chime', at: q.val, soft: true },
  ],
})
