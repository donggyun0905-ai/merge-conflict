import { withRedis } from '../redis/cli'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The 걸어서 출근 challenge keeps one sorted set per day. The weekly ranking used to be built
 * by the app with KEYS and a sort over every user, which froze Redis on Monday mornings. Build it
 * in Redis with ZUNIONSTORE, give it a lifetime, and send the top 3 to marketing.
 */
export const DAYS = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']
export const dayKey = (d: string) => `walk:day:${d}`
export const WEEK_KEY = 'walk:week:2026-W10'
export const TOP3 = `${HOME}/walk-top3.txt`
const BRIEF = `${HOME}/walk-ranking.md`

/** The same walkers under other ids in each game: 1–40 shuffled (multiplied, modulo the prime 41). */
const walker = (u: number) => (u * perDeal(1, 3, 7, 12)) % 41
/** The user who only catches up in the last days of the week. */
const late = () => Array.from({ length: 40 }, (_, i) => i + 1).find((u) => walker(u) === 8)!

/** Steps per user per day: deterministic, no ties in the weekly sum at the top. */
export function daySteps(): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>()
  DAYS.forEach((d, di) => {
    const m = new Map<string, number>()
    for (let u = 1; u <= 40; u++) {
      const w = walker(u)
      // Not everyone walks every day.
      if ((w * 7 + di * 3) % 11 === 0) continue
      m.set(
        `user:${u}`,
        perDeal(2000, 1700, 2400, 2100) +
          ((w * 37 + di * 101) % 90) * 97 +
          (w === 23 ? 1500 : 0) +
          (w === 8 && di > 2 ? 4000 : 0),
      )
    }
    out.set(d, m)
  })
  return out
}

export function weekly(): [string, number][] {
  const sum = new Map<string, number>()
  for (const m of daySteps().values()) for (const [u, s] of m) sum.set(u, (sum.get(u) ?? 0) + s)
  return [...sum].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
}

const BRIEF_TXT = `# 걸어서 출근 챌린지 — 주간 랭킹 (마케팅팀 요청)

- 날짜별 랭킹: Redis Sorted Set ${DAYS.map(dayKey).join(', ')}
- 주간 랭킹 키 이름: ${WEEK_KEY}   (앱이 이 이름으로 읽어요)
- 상위 3명(아이디와 걸음 수)을 ~/walk-top3.txt 로 보내 주세요. 경품 발송용이에요.

지난주까지는 앱이 월요일마다 KEYS walk:* 로 키를 다 읽고 직접 더해서 정렬했어요.
그때마다 Redis 가 몇 초씩 멈췄어요.
`

async function prepare(disk: Disk) {
  if (await disk.exists(BRIEF)) return
  await disk.mkdirp(HOME)
  await disk.writeText(BRIEF, BRIEF_TXT)
  await withRedis(disk, (r) => {
    for (const [d, m] of daySteps()) {
      r.run(['DEL', dayKey(d)])
      r.run(['ZADD', dayKey(d), ...[...m].flatMap(([u, s]) => [String(s), u])])
    }
  })
}

async function weekBuilt(ws: Workspace): Promise<boolean> {
  const want = weekly()
  return withRedis(ws.disk, (r) => {
    const reply = r.run(['ZRANGE', WEEK_KEY, '0', '-1', 'WITHSCORES'])
    if (reply.t !== 'array') return false
    const got = new Map<string, number>()
    for (let i = 0; i < reply.v.length; i += 2) {
      const m = reply.v[i]!
      const s = reply.v[i + 1]!
      if (m.t !== 'bulk' || s.t !== 'bulk') return false
      got.set(m.v, Number(s.v))
    }
    return got.size === want.length && want.every(([u, s]) => got.get(u) === s)
  })
}

async function weekExpires(ws: Workspace): Promise<boolean> {
  return withRedis(ws.disk, (r) => {
    const t = r.run(['TTL', WEEK_KEY])
    return t.t === 'int' && t.v > 0
  })
}

async function top3Sent(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(TOP3).catch(() => null)
  if (!text) return false
  const members = text.match(/user:\d+/g) ?? []
  return weekly()
    .slice(0, 3)
    .every(([u], i) => members[i] === u)
}

export const walkRanking: MissionDef = dealtMission(() => ({
  id: 'walk-weekly-ranking',
  title: '월요일마다 Redis 가 멈춘다',
  summary:
    '걸어서 출근 챌린지의 주간 랭킹을 앱이 KEYS 로 모아 직접 정렬하다 Redis 가 멈췄다. 날짜별 Sorted Set 을 ZUNIONSTORE 로 합쳐 주간 랭킹을 만들고, 수명을 정하고, 상위 3명을 뽑는다.',
  rank: '미들',
  skill: 'Redis · 자료구조',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'redis-zset',
  names: [WEEK_KEY, '~/walk-top3.txt'],
  parSeconds: 480,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'week',
      label: `날짜별 랭킹 5개를 합쳐 ${WEEK_KEY} 만들기`,
      hint: '`cat ~/walk-ranking.md` → `redis-cli ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 walk:day:2026-03-03 walk:day:2026-03-04 walk:day:2026-03-05 walk:day:2026-03-06`. 같은 사람의 점수는 더해져요(AGGREGATE SUM).',
      check: weekBuilt,
    },
    {
      id: 'ttl',
      label: '주간 랭킹 키에 수명(만료) 정하기',
      hint: '다음 주가 되면 필요 없는 키예요. `redis-cli EXPIRE walk:week:2026-W10 2592000` (30일)처럼 만료를 걸어요.',
      check: weekExpires,
    },
    {
      id: 'top3',
      label: '상위 3명을 ~/walk-top3.txt 로 저장',
      hint: '`redis-cli ZREVRANGE walk:week:2026-W10 0 2 WITHSCORES > ~/walk-top3.txt` 후 `cat ~/walk-top3.txt`. ZREVRANGE 는 점수 높은 순이에요.',
      check: top3Sent,
    },
  ],

  solution: [
    {
      title: '날짜별 랭킹 보기',
      commands: [
        'cat ~/walk-ranking.md',
        'redis-cli --scan --pattern "walk:*"',
        'redis-cli ZREVRANGE walk:day:2026-03-02 0 2 WITHSCORES',
        'redis-cli ZCARD walk:day:2026-03-02',
      ],
      text: '날짜마다 Sorted Set 이 이미 있다. 앱이 이걸 하나하나 읽어 더할 필요가 없다.',
    },
    {
      title: '주간 랭킹 = 날짜별 랭킹의 합',
      commands: [
        'redis-cli ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 walk:day:2026-03-03 walk:day:2026-03-04 walk:day:2026-03-05 walk:day:2026-03-06',
        'redis-cli EXPIRE walk:week:2026-W10 2592000',
      ],
      text: 'Redis 안에서 한 번에 합친다. 하루라도 빠진 사람은 있는 날만 더해진다. 30일 뒤 저절로 지워진다.',
    },
    {
      title: '상위 3명',
      commands: ['redis-cli ZREVRANGE walk:week:2026-W10 0 2 WITHSCORES > ~/walk-top3.txt', 'cat ~/walk-top3.txt'],
      text: `user:${late()} 은 날짜별로는 1등이 아닌 날이 많지만, 주 후반에 많이 걸어 주간으로는 상위다.`,
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '월요일 아침마다 Redis 가 몇 초씩 멈춘다. 걸어서 출근 챌린지 주간 랭킹을 앱이 KEYS 로 다 긁어서 만든다더군. 마케팅은 오늘 경품 보낼 상위 3명을 달란다. ~/walk-ranking.md',
        prompt: 'd-walk-rank',
      },
      {
        from: 'angel',
        text: '날짜별 랭킹이 이미 Sorted Set 으로 있어요. Redis 안에서 합칠 수 있는 명령이 있어요. 위키 "Sorted Set 으로 랭킹" 을 보세요!',
      },
    ],
    steps: {
      week: [{ from: 'angel', text: '한 줄로 끝났죠? 이 키가 영원히 남지 않게도 해 주세요.' }],
    },
    complete: [
      { from: 'devil', text: '앱은 이제 이 키를 읽기만 하면 된다. KEYS 쓰는 코드는 리뷰에서 다 막아.' },
      { from: 'angel', text: '데이터가 있는 곳에서 계산하는 게 제일 빨라요!' },
    ],
    prompts: {
      'd-walk-rank': [
        {
          text: 'Redis 안에서 날짜별 랭킹을 합쳐서 주간 랭킹을 만들겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 데이터를 들고 나오지 마.' }],
        },
        {
          text: 'KEYS 를 새벽에 돌리면 괜찮지 않을까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '사용자가 늘면 새벽에도 멈춘다. 근본을 고쳐.' }],
        },
      ],
    },
  },
}))
