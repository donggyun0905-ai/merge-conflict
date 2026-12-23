// 교육 영상 "YARN" 의 그림: 나눠 쓰는 자리 → 꽉 찬 우리 큐 → 켜 둔 노트북 → 남의 잡 → 힙 밖에서 넘친 메모리.
import script from './yarn-resources.script.js'
import { arrive, box, chip, color, layer, MONO, note, terminal, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['10분째 대기 중,', '고장 난 걸까요?'],
  cues: (w) => ({
    yarn: w('share', '얀이'),
    full: w('queue', '자리가'),
    wait: w('queue', '접수만'),
    mine: w('who', '금요일에'),
    off: w('who', '이건'),
    no: w('kill', '남의'),
    name: w('kill', '이름부터'),
    lim: w('mem', '메모리'),
    heap: w('over', '힙을'),
    out: w('over', '힙 밖'),
    more: w('over', '겉 메모리를'),
  }),
  rules: [
    ['기다리면', '기다리기만 하면', '큐를 보기', 'yarn queue -status dataplatform'],
    ['죽었으면', '메모리로 죽었으면', '겉 메모리 늘리기', 'spark.executor.memoryOverhead=2g'],
  ],
  turn: 'share',
  poster: (q) => q.wait + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'share', () =>
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        terminal(ctx, t, {
          x: 110,
          y: 450,
          w: 1080,
          size: 46,
          rows: [
            { cmd: 'yarn application -list', at: 0.6 },
            { out: 'daily-sales   ACCEPTED', at: 1.8, warn: true },
          ],
        }),
      ),
    )
    S('share', 'mem', () => {
      const qk = t > q._queue
      const kill = t > q._kill
      const free = on(q.off + 0.4, 0.6)
      ;[
        ['데이터팀', 8],
        ['추천팀', 5],
        ['정산팀', 3],
      ].forEach(([n, c], r) => {
        const y = 230 + r * 205
        layer(ctx, { alpha: arrive(t, q._share + 0.2 + r * 0.2) * (qk && !kill && r ? 0.3 : 1) }, () => {
          text(ctx, n, 150, y + 100, { size: 52, weight: 800 })
          Array.from({ length: c }, (_, i) => {
            const nb = r === 0 && i > 2
            const used = r === 0 ? qk && (i < 3 || !free) : kill && r === 2
            const hot = nb && t > q.mine && !free
            const mine = nb && free > 0.5
            const other = kill && r === 2
            box(
              ctx,
              { x: 440 + i * 165, y: y + 10, w: 150, h: 140, r: 18 },
              {
                fill: hot
                  ? color.warnSoft
                  : mine
                    ? color.sky
                    : used
                      ? other && t > q.no
                        ? color.ink
                        : color.skyMid
                      : color.white,
                stroke: hot ? color.warn : color.sky,
                width: 5,
              },
            )
            if (hot || (other && t > q.no))
              text(ctx, hot ? '노트북' : '정산', 515 + i * 165, y + 95, {
                size: 36,
                weight: 700,
                align: 'center',
                fill: hot ? color.ink : color.white,
              })
            if (mine)
              text(ctx, '내 잡', 515 + i * 165, y + 95, { size: 38, weight: 700, align: 'center', fill: color.white })
          })
        })
      })
      if (t > q.wait && !free)
        layer(ctx, { alpha: arrive(t, q.wait) }, () =>
          chip(ctx, '접수만, 기다리는 중', 1520, 165, { size: 44, fill: color.warn }),
        )
      if (kill)
        layer(ctx, { alpha: arrive(t, q.name) }, () => {
          card(ctx, { x: 1010, y: 610, w: 800, h: 230 }, 'User: settle-bot', '내 이름이 아니면, 먼저 물어보기', {
            size: 58,
            tone: color.warn,
          })
        })
    })
    note(ctx, t, 'YARN: 자리를 나눠 주는 사람', q.yarn, q._queue, { x: 1330, y: 850, fill: color.ink, size: 44 })
    S('mem', 'end', () => {
      const o = t > q._over
      const hp = on(q.heap, 0.7) * (1 - on(q.out, 0.5))
      const lim = 1160 + hp * 200 + on(q.more, 0.8) * 420
      text(ctx, '컨테이너', 230, 240, { size: 46, weight: 700, fill: color.gray })
      const heapW = 700 + hp * 200
      const py = 260 + 320 * on(q._mem + 0.3, 1.6)
      box(ctx, { x: 230, y: 290, w: heapW, h: 240, r: 20 }, { fill: color.skySoft, stroke: color.sky, width: 6 })
      text(ctx, '힙 (자바)', 230 + heapW / 2, 430, { size: 54, weight: 800, align: 'center' })
      const bad = 230 + heapW + 20 + py > lim + 10
      layer(ctx, { alpha: 1 }, () => {
        box(
          ctx,
          { x: 250 + heapW, y: 290, w: py, h: 240, r: 20 },
          { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.sky, width: 6 },
        )
        text(ctx, '힙 밖 (파이썬)', 250 + heapW + py / 2, 430, {
          size: py > 420 ? 50 : 34,
          weight: 800,
          align: 'center',
        })
      })
      box(ctx, { x: lim, y: 250, w: 12, h: 320, r: 6 }, { fill: color.ink })
      text(ctx, '한도', lim + 6, 625, { size: 46, weight: 800, align: 'center' })
      if (!o)
        layer(ctx, { alpha: arrive(t, q.lim + 0.4) }, () =>
          chip(ctx, 'Container killed: 메모리 한도 초과', 960, 760, { size: 48, fill: color.warn }),
        )
      if (o && t < q.more)
        layer(ctx, { alpha: arrive(t, q.heap + 0.6) }, () =>
          chip(ctx, '힙만 커지고, 넘치는 건 그대로', 960, 760, { size: 48, fill: color.warn }),
        )
      layer(ctx, { alpha: arrive(t, q.more + 0.5) }, () =>
        chip(ctx, 'spark.executor.memoryOverhead=2g', 960, 760, { size: 48, font: MONO, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.8 },
    { kind: 'pop', at: q.yarn },
    { kind: 'thud', at: q.full },
    { kind: 'low', at: q.mine },
    { kind: 'chime', at: q.off + 0.4 },
    { kind: 'low', at: q.no },
    { kind: 'pop', at: q.name },
    { kind: 'thud', at: q.lim + 0.4 },
    { kind: 'slide', at: q.heap },
    { kind: 'chime', at: q.more + 0.5 },
  ],
})
