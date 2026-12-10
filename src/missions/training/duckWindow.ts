import { readCsv } from '../dataQuality'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · DuckDB 윈도 함수 (미들, before `batch-skew-salting`): count events per user
 * and see one user hold most of them (a skewed key), the share of the whole next to each row with
 * `sum(…) OVER ()`, and the latest event per user with `row_number() OVER (PARTITION BY … ORDER
 * BY …)`. Files are judged by what is in them; the share (it writes nothing) from the command log,
 * which the terminal (`duckdb -c`), the notebook and the duckdb tab all fill.
 */
export const EDU_WINDOW_DIR = `${HOME}/edu-window`
export const EVENTS = `${EDU_WINDOW_DIR}/events.csv`
export const COUNTS = `${EDU_WINDOW_DIR}/counts.csv`
export const LATEST = `${EDU_WINDOW_DIR}/latest.csv`
/** The user most events belong to. */
export const HOT_USER = 7

export interface EduEvent {
  event_id: number
  user_id: number
  ts: string
  amount: number
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * 64 events: user 7 has 40, users 1–6 have 4 each. event_ids are shuffled (37 · i mod 64), so the
 * biggest event_id of a user is not always the latest one: ordering must be by ts.
 */
export function eventRows(): EduEvent[] {
  const users = [...Array.from({ length: 40 }, () => HOT_USER), ...[1, 2, 3, 4, 5, 6].flatMap((u) => [u, u, u, u])]
  return users.map((user_id, i) => {
    const day = user_id === HOT_USER ? 2 + (i % 5) : 6 - (i % 4)
    const minute = (i * 7) % 60
    return {
      event_id: 1 + ((i * 37) % 64),
      user_id,
      ts: `2026-03-${pad(day)} ${pad(9 + (i % 9))}:${pad(minute)}:00`,
      amount: 1000 * (1 + ((i * 5) % 9)),
    }
  })
}

export function userCounts(): Map<number, number> {
  const m = new Map<number, number>()
  for (const e of eventRows()) m.set(e.user_id, (m.get(e.user_id) ?? 0) + 1)
  return m
}

/** user → event_id of that user's latest event. */
export function latestEvents(): Map<number, number> {
  const best = new Map<number, EduEvent>()
  for (const e of eventRows()) {
    const b = best.get(e.user_id)
    if (!b || e.ts > b.ts) best.set(e.user_id, e)
  }
  return new Map([...best].map(([u, e]) => [u, e.event_id]))
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_WINDOW_DIR)
  await disk.writeText(
    EVENTS,
    'event_id,user_id,ts,amount\n' +
      eventRows()
        .map((e) => `${e.event_id},${e.user_id},${e.ts},${e.amount}`)
        .join('\n') +
      '\n',
  )
  for (const f of [COUNTS, LATEST]) if (await disk.exists(f)) await disk.pfs.unlink(f)
}

const rowsOf = async (ws: Workspace, path: string) => {
  const text = await ws.disk.readText(path).catch(() => null)
  return text ? readCsv(text) : null
}

/** One row per user with the right count, the hot user first. */
async function countsOk(ws: Workspace) {
  const rows = await rowsOf(ws, COUNTS)
  const want = userCounts()
  if (!rows || rows.length !== want.size) return false
  const nCol = Object.keys(rows[0]!).find((c) => c !== 'user_id')
  if (!nCol || Number(rows[0]!.user_id) !== HOT_USER) return false
  return rows.every((r) => want.get(Number(r.user_id)) === Number(r[nCol]))
}

/** One row per user, each the user's latest event. */
async function latestOk(ws: Workspace) {
  const rows = await rowsOf(ws, LATEST)
  const want = latestEvents()
  if (!rows || rows.length !== want.size) return false
  return rows.every((r) => want.get(Number(r.user_id)) === Number(r.event_id))
}

/** A query from the terminal (`duckdb -c "…"`), or the notebook / duckdb tab of the 분석 SQL app. */
const ranDuck = (ws: Workspace, re: RegExp) => ranCommand(ws, ['duck', 'shell'], re)
const sharedOver = (ws: Workspace) => ranDuck(ws, /\b(?:sum|count)\s*\([^)]*\)\s*(?:\)\s*)?over\s*\(\s*\)/i)

const Q = (sql: string) => `duckdb -c "${sql}"`
const COUNT = "SELECT user_id, count(*) AS n FROM 'events.csv' GROUP BY user_id ORDER BY n DESC"
const COPY_COUNT = `COPY (${COUNT}) TO 'counts.csv'`
const SHARE =
  "SELECT user_id, count(*) AS n, round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct FROM 'events.csv' GROUP BY user_id ORDER BY n DESC"
const RANKED =
  "SELECT user_id, event_id, ts, row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) AS rn FROM 'events.csv' ORDER BY user_id, rn LIMIT 8"
const COPY_LATEST =
  "COPY (SELECT user_id, event_id, ts FROM (SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) AS rn FROM 'events.csv') WHERE rn = 1 ORDER BY user_id) TO 'latest.csv'"

export const duckWindowTraining: MissionDef = {
  id: 'edu-duckdb-window',
  title: '기초 교육: DuckDB 윈도 함수와 몰린 키',
  summary:
    '연습 파일 ~/edu-window/events.csv 에서 사용자별 이벤트 수를 세어 한 사람에게 몰린 것을 찾고, 윈도 함수로 비율과 사용자별 최근 이벤트를 구한다.',
  rank: '미들',
  skill: 'DuckDB',
  service: '기초 교육',
  from: 'angel',
  chapter: 'columnar-storage',
  names: ['~/edu-window/events.csv', '~/edu-window/counts.csv', '~/edu-window/latest.csv'],
  parSeconds: 300,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'counts',
      label: '사용자별 이벤트 수를 많은 순으로 ~/edu-window/counts.csv 에 (몰린 키 찾기)',
      hint: `\`cd ~/edu-window\` 다음 \`${Q(COPY_COUNT)}\`, \`cat counts.csv\`. 맨 위 사용자가 나머지를 다 합친 것보다 많으면 몰린(skew) 키예요.`,
      gui: `바탕화면 **분석 SQL** 앱 노트북 셀에 위 COPY 를 쓰되 파일은 \`'~/edu-window/events.csv'\`, \`'~/edu-window/counts.csv'\` 처럼 전체 경로로 → \`실행\`.`,
      check: countsOk,
    },
    {
      id: 'share',
      label: '줄마다 전체 중 비율 붙이기 (sum(…) OVER ())',
      hint: `\`${Q(SHARE)}\`. OVER () 는 "모든 줄을 한 창으로" 라서 GROUP BY 를 한 뒤에도 전체 합을 볼 수 있어요.`,
      gui: `분석 SQL 노트북 셀에 따옴표 안의 SQL 을 쓰고 파일만 \`'~/edu-window/events.csv'\` 로 → \`실행\`. pct 칸이 생겨요.`,
      check: async (ws) => (await countsOk(ws)) && sharedOver(ws),
    },
    {
      id: 'latest',
      label: '사용자마다 가장 최근 이벤트 하나를 ~/edu-window/latest.csv 에 (row_number() OVER)',
      hint: `먼저 번호를 봐요: \`${Q(RANKED)}\`. 그다음 rn = 1 만: \`${Q(COPY_LATEST)}\`. DuckDB 에서는 \`QUALIFY rn = 1\` 로 써도 돼요.`,
      gui: `분석 SQL 노트북 셀에서 먼저 번호 붙인 SELECT 로 rn 을 보고, COPY … TO \`'~/edu-window/latest.csv'\` 를 전체 경로로 → \`실행\`.`,
      check: latestOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, LATEST)
        if (!rows) return null
        const users = new Set(rows.map((r) => r.user_id)).size
        if (rows.length > users)
          return `latest.csv 에 한 사용자가 여러 줄이에요 (${rows.length}줄). row_number() 는 번호만 붙여요. 바깥에서 \`WHERE rn = 1\` (또는 \`QUALIFY rn = 1\`) 로 첫 줄만 남겨요.`
        if (!('event_id' in (rows[0] ?? {}))) return 'latest.csv 에 event_id 열이 있어야 어떤 이벤트인지 알 수 있어요.'
        return '사용자마다 한 줄인데 가장 최근 것이 아니에요. OVER 안을 `ORDER BY ts DESC` 로 (늦은 시각이 1번) 하고, event_id 순서가 아니라 ts 로 정렬해요.'
      },
    },
  ],

  solution: [
    {
      title: '몰린 키 찾기',
      commands: ['cd ~/edu-window', Q(COUNT), Q(COPY_COUNT), 'cat counts.csv'],
      text: `사용자 ${HOT_USER} 이 64개 중 40개. 사용자별로 나눠 처리하는 배치에서는 이 한 묶음만 오래 걸려요 (데이터 쏠림).`,
    },
    {
      title: '전체 중 비율 (OVER ())',
      commands: [Q(SHARE)],
      text: '집계 함수에 OVER 를 붙이면 줄을 묶지 않고 각 줄 옆에 값을 붙여요. GROUP BY 의 결과 위에서 한 번 더 계산하는 셈이에요. 62.5% 가 한 사람이에요.',
    },
    {
      title: '사용자별 최근 1건 (row_number)',
      commands: [Q(RANKED), Q(COPY_LATEST), 'cat latest.csv'],
      text: 'PARTITION BY 로 사용자마다 창을 나누고, 그 안에서 ORDER BY ts DESC 로 번호를 매겨요. rn = 1 이 사용자마다 가장 최근이에요. 중복 지우기 · 최신 상태 고르기에 늘 쓰여요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '배치가 느린 일이 오기 전에 DuckDB 2부 교육, {{jiyoon}} 님이 해 줄 거예요.' },
      {
        from: 'jiyoon',
        text: `바로 시작해요! 연습 파일은 \`~/edu-window/events.csv\`. \`cd ~/edu-window\` 하고 사용자별로 세서 저장: \`${Q(COPY_COUNT)}\``,
      },
    ],
    steps: {
      counts: [
        {
          from: 'jiyoon',
          text: `보이죠? 한 사람이 거의 다예요. 아 그리고! 얼마나 몰렸는지 비율로: \`${Q(SHARE)}\``,
        },
      ],
      share: [
        {
          from: 'jiyoon',
          text: `이제 윈도 함수 본편! 번호부터 봐요: \`${Q(RANKED)}\`. 그다음 1번만 저장: \`${Q(COPY_LATEST)}\``,
        },
      ],
    },
    complete: [
      {
        from: 'jiyoon',
        text: 'DuckDB 2부 끝! OVER () 는 전체, PARTITION BY 는 무리마다. 몰린 키는 세어 보면 바로 보여요. 소금 치기는 업무에서 바로바로 해 봐요.',
      },
    ],
  },
}
