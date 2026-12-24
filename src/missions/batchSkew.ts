import { LAKE_DAYS, eventsCsv, hotUser } from '../duck/lake'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { dealtMission } from './dealt'
import type { MissionDef } from './types'

/**
 * The nightly "events per user per day" job splits the click events into 8 tasks by user.
 * Seven finish in two minutes, one takes forty: one user makes a third of all clicks.
 * Find the hot key, spread it with a salt, and aggregate in two stages (the same answer).
 */
export const SKEW_DIR = `${HOME}/skew`
export const JOB_MD = `${SKEW_DIR}/job.md`
export const HOT = `${SKEW_DIR}/hot.csv`
export const SIZES = `${SKEW_DIR}/salted-sizes.csv`
export const RESULT = `${SKEW_DIR}/user_daily.csv`
export const TASKS = 8

interface Event {
  dt: string
  user: number
  id: number
}

export function events(): Event[] {
  return LAKE_DAYS.flatMap((dt, i) =>
    eventsCsv(i + 1)
      .trim()
      .split('\n')
      .slice(1)
      .map((l) => {
        const [id, user] = l.split(',')
        return { dt, user: Number(user), id: Number(id) }
      }),
  )
}

/** (dt, user) → events. */
export function userDaily(): Map<string, number> {
  const out = new Map<string, number>()
  for (const e of events()) out.set(`${e.dt}|${e.user}`, (out.get(`${e.dt}|${e.user}`) ?? 0) + 1)
  return out
}

const JOB = `# 일별 사용자 이벤트 집계 (매일 02:00)

입력: /srv/lake/events/dt=*/part-0.csv  (event_id, user_id, event, ms)
출력: 날짜 · 사용자별 이벤트 수 (dt, user_id, events)

Spark 가 user_id 로 나눠 태스크 8개에서 집계해요 (hash(user_id) % 8).
어젯밤 태스크 시간: 2분 · 2분 · 1분 · 2분 · 41분 · 2분 · 2분 · 1분  ← 하나만 오래 걸려요

할 일
1. 어느 사용자가 몰렸는지: hot.csv (user_id, n 많은 순, 상위 5명)
2. 소금(salt) 치기: 몰린 사용자만 event_id % 8 로 8조각에 나눠 태스크 크기를 고르게
   salted-sizes.csv (part 0~7, n)  — 가장 큰 태스크가 평균의 1.5배를 넘지 않게
3. 두 단계 집계로 결과 내기: user_daily.csv (dt, user_id, events)
   1단계 (dt, user_id, 조각)별로 세고 → 2단계 (dt, user_id)별로 더하기. 소금을 쳐도 답은 같아야 해요.

이 PC 에선 Spark 대신 DuckDB 로 같은 계산을 해 봐요. 태스크 나누기는 hash(user_id) % 8 그대로.
`

async function prepare(disk: Disk) {
  if (await disk.exists(JOB_MD)) return
  await disk.mkdirp(SKEW_DIR)
  await disk.writeText(JOB_MD, JOB)
}

async function hotFound(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(HOT).catch(() => null)
  if (!text) return false
  const rows = readCsv(text)
  return rows.length > 0 && Number(rows[0]!.user_id) === hotUser()
}

async function balanced(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(SIZES).catch(() => null)
  if (!text) return false
  const rows = readCsv(text).map((r) => ({ part: Number(r.part), n: Number(r.n) }))
  const total = events().length
  if (rows.length !== TASKS || new Set(rows.map((r) => r.part)).size !== TASKS) return false
  if (rows.some((r) => r.part < 0 || r.part >= TASKS)) return false
  const sum = rows.reduce((a, r) => a + r.n, 0)
  return sum === total && Math.max(...rows.map((r) => r.n)) <= (total / TASKS) * 1.5
}

async function resultOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(RESULT).catch(() => null)
  if (!text) return false
  const want = userDaily()
  const rows = readCsv(text)
  if (rows.length !== want.size) return false
  return rows.every((r) => want.get(`${r.dt?.slice(0, 10)}|${Number(r.user_id)}`) === Number(r.events))
}

const Q = (sql: string) => `duckdb -c "${sql}"`
const EVENTS = "read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true)"

export const batchSkew: MissionDef = dealtMission(() => ({
  id: 'batch-skew-salting',
  title: '태스크 여덟 개 중 하나만 41분',
  summary:
    '매일 밤 사용자별 이벤트 집계 배치에서 태스크 하나만 오래 걸린다. 한 사용자에게 이벤트가 몰린 데이터 쏠림(skew)이다. 몰린 키를 찾고, 소금(salt)을 쳐 태스크를 고르게 나누고, 두 단계 집계로 같은 답을 낸다.',
  rank: '미들',
  skill: 'DuckDB · 배치 · 데이터 쏠림',
  service: 'Dativus',
  from: 'devil',
  chapter: 'batch-skew',
  names: ['~/skew/hot.csv', '~/skew/salted-sizes.csv', '~/skew/user_daily.csv'],
  parSeconds: 720,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'hot',
      label: '이벤트가 몰린 사용자 상위 5명을 ~/skew/hot.csv 로',
      hint: `\`cd ~/skew\` → \`cat job.md\`. SQL 은 터미널에서 DuckDB 로 돌려요: \`${Q(`COPY (SELECT user_id, count(*) AS n FROM ${EVENTS} GROUP BY user_id ORDER BY n DESC LIMIT 5) TO 'hot.csv'`)}\``,
      check: hotFound,
    },
    {
      id: 'sizes',
      label: '몰린 사용자에게 소금을 쳐 태스크 8개 크기를 고르게 (~/skew/salted-sizes.csv)',
      hint: `먼저 지금 크기를 봐요: \`SELECT hash(user_id) % 8 AS part, count(*) AS n FROM ${EVENTS} GROUP BY part ORDER BY part\`. 몰린 사용자(${hotUser()})만 \`event_id % 8\` 로 나눠요: \`CASE WHEN user_id = ${hotUser()} THEN event_id % 8 ELSE hash(user_id) % 8 END AS part\`. 결과를 part, n 으로 COPY 해요.`,
      check: balanced,
    },
    {
      id: 'result',
      label: '두 단계 집계로 ~/skew/user_daily.csv (dt, user_id, events)',
      hint: `안쪽에서 (dt, user_id, event_id % 8) 별로 count(*) 하고, 바깥에서 (dt, user_id) 별로 sum 해요. \`SELECT dt, user_id, sum(n) AS events FROM (SELECT dt, user_id, event_id % 8 AS salt, count(*) AS n FROM ${EVENTS} GROUP BY ALL) GROUP BY dt, user_id\``,
      check: resultOk,
    },
  ],

  solution: [
    {
      title: '태스크가 왜 쏠렸나',
      commands: [
        'cd ~/skew',
        'cat job.md',
        Q(`SELECT hash(user_id) % 8 AS part, count(*) AS n FROM ${EVENTS} GROUP BY part ORDER BY part`),
        Q(`COPY (SELECT user_id, count(*) AS n FROM ${EVENTS} GROUP BY user_id ORDER BY n DESC LIMIT 5) TO 'hot.csv'`),
        'cat hot.csv',
      ],
      text: `태스크 하나에 이벤트의 40% 넘게 몰렸다. 사용자 ${hotUser()} 하나가 전체의 3분의 1이다. 같은 키는 같은 태스크로 가니, 태스크를 늘려도 이 한 태스크는 줄지 않는다.`,
    },
    {
      title: '소금 치기',
      commands: [
        Q(
          `COPY (SELECT CASE WHEN user_id = ${hotUser()} THEN event_id % 8 ELSE hash(user_id) % 8 END AS part, count(*) AS n FROM ${EVENTS} GROUP BY part ORDER BY part) TO 'salted-sizes.csv'`,
        ),
        'cat salted-sizes.csv',
      ],
      text: '몰린 키만 8조각으로 흩는다. 나머지 사용자는 그대로라 다른 태스크는 거의 안 바뀐다.',
    },
    {
      title: '두 단계 집계',
      commands: [
        Q(
          `COPY (SELECT dt, user_id, sum(n) AS events FROM (SELECT dt, user_id, event_id % 8 AS salt, count(*) AS n FROM ${EVENTS} GROUP BY ALL) GROUP BY dt, user_id ORDER BY dt, user_id) TO 'user_daily.csv'`,
        ),
        Q(`SELECT * FROM 'user_daily.csv' WHERE user_id = ${hotUser()}`),
      ],
      text: '조각별로 먼저 세고, 조각을 지운 채 다시 더한다. 소금은 일을 나누는 데만 쓰이고 답은 바꾸지 않는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '밤 배치가 아침 9시가 넘어서야 끝났다. 태스크 여덟 개 중 일곱은 2분, 하나가 41분이야. 서버 더 달라는 소리는 하지 마. ~/skew/job.md',
        prompt: 'd-skew',
      },
      {
        from: 'angel',
        text: '서지윤 선임님이 "태스크 하나만 느리면 거의 데이터 쏠림"이래요. 누가 몰렸는지부터 세 보세요!',
      },
    ],
    steps: {
      hot: [{ from: 'devil', text: '한 명이 3분의 1? 봇이든 뭐든 그건 나중이고, 배치부터 고쳐.' }],
      sizes: [{ from: 'angel', text: '태스크가 고르게 됐어요! 이제 답이 원래와 같은지 확인해요.' }],
    },
    complete: [
      { from: 'devil', text: '41분이 6분이 됐다. 서버 한 대도 안 늘리고. 이게 실력이다.' },
      { from: 'angel', text: '쏠림은 태스크 시간표에서 먼저 보여요. 하나만 길면 키부터 세기!' },
    ],
    prompts: {
      'd-skew': [
        {
          text: '느린 태스크에 어떤 키가 몰렸는지부터 보겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 숫자 들고 와.' }],
        },
        {
          text: '태스크를 8개에서 32개로 늘리면 되지 않을까요?',
          effects: { devil: -2 },
          reactions: [
            { from: 'devil', text: '같은 사용자는 같은 태스크로 간다. 서른두 개로 늘려도 그 한 개는 그대로 41분이야.' },
          ],
        },
      ],
    },
  },
}))
