import { LAKE_DAYS, ordersCsv } from '../duck/lake'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The daily sales mart is one CSV the backfill script appends to. It was rerun for two days after
 * a failure, so those days are counted twice and the dashboard shows double sales. Find the doubled
 * days, then rebuild the mart as one file per day that every run overwrites: running it again
 * changes nothing (idempotent).
 */
export const MART_DIR = `${HOME}/mart`
export const OLD_MART = `${MART_DIR}/daily_sales.csv`
export const NOTE = `${MART_DIR}/README.md`
export const DUP_DAYS_FILE = `${MART_DIR}/dup-days.txt`
export const PART_DIR = `${MART_DIR}/daily_sales`
export const partFile = (dt: string) => `${PART_DIR}/dt=${dt}/part-0.csv`
/** The two days that were run again. */
export const doubled = () =>
  perDeal(
    ['2026-03-04', '2026-03-05'],
    ['2026-03-03', '2026-03-05'],
    ['2026-03-02', '2026-03-04'],
    ['2026-03-05', '2026-03-06'],
  )
const short = (dt: string) => dt.slice(5)
const said = (dt: string) => Number(dt.slice(8))

/** dt → category → { orders, revenue } from the lake's paid orders. */
export function expectedMart(): Map<string, Map<string, { orders: number; revenue: number }>> {
  const out = new Map<string, Map<string, { orders: number; revenue: number }>>()
  for (const line of ordersCsv().trim().split('\n').slice(1)) {
    const [, , at, category, amount, status] = line.split(',')
    if (status !== 'paid') continue
    const dt = at!.slice(0, 10)
    const day = out.get(dt) ?? new Map()
    const cell = day.get(category!) ?? { orders: 0, revenue: 0 }
    cell.orders += 1
    cell.revenue += Number(amount)
    day.set(category!, cell)
    out.set(dt, day)
  }
  return out
}

function oldMartCsv(): string {
  const mart = expectedMart()
  const rows: string[] = ['dt,category,orders,revenue']
  for (const dt of LAKE_DAYS) {
    const runs = doubled().includes(dt) ? 2 : 1
    for (let i = 0; i < runs; i++)
      for (const [cat, c] of [...mart.get(dt)!].sort()) rows.push(`${dt},${cat},${c.orders},${c.revenue}`)
  }
  return rows.join('\n') + '\n'
}

const README = `# 일별 매출 마트 (daily_sales)

원천: /srv/lake/orders.csv 의 status = 'paid' 주문
열: dt, category, orders (주문 수), revenue (금액 합)

지금 방식: backfill 스크립트가 날짜 하나를 계산해서 daily_sales.csv 끝에 덧붙인다 (append).
→ 실패한 날을 다시 돌리면 그날이 두 번 들어간다.

바꿀 방식 (데이터팀 표준): 날짜마다 파일 하나
  daily_sales/dt=YYYY-MM-DD/part-0.csv   (열: category, orders, revenue)
다시 돌리면 그 날짜 파일을 덮어쓴다. 몇 번을 돌려도 결과가 같다.

할 일
1. 두 번 들어간 날짜를 dup-days.txt 에 (한 줄에 하나)
2. 2026-03-02 ~ 03-06 다섯 날을 새 방식으로 다시 만들기 (백필)
`

async function prepare(disk: Disk) {
  if (await disk.exists(OLD_MART)) return
  await disk.mkdirp(MART_DIR)
  await disk.writeText(OLD_MART, oldMartCsv())
  await disk.writeText(NOTE, README)
}

async function dupDaysFound(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(DUP_DAYS_FILE).catch(() => null)
  if (!text) return false
  const days = new Set(text.match(/\d{4}-\d{2}-\d{2}/g) ?? [])
  return days.size === doubled().length && doubled().every((d) => days.has(d))
}

async function rebuilt(ws: Workspace): Promise<boolean> {
  const mart = expectedMart()
  for (const dt of LAKE_DAYS) {
    const text = await ws.disk.readText(partFile(dt)).catch(() => null)
    if (!text) return false
    const want = mart.get(dt)!
    const rows = readCsv(text)
    if (rows.length !== want.size) return false
    for (const r of rows) {
      const w = want.get(r.category ?? '')
      if (!w || Number(r.orders) !== w.orders || Number(r.revenue) !== w.revenue) return false
    }
  }
  return true
}

const Q = (sql: string) => `duckdb -c "${sql}"`
const dayCopy = (dt: string) =>
  Q(
    `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '${dt}' GROUP BY category ORDER BY category) TO 'daily_sales/dt=${dt}/part-0.csv'`,
  )

export const martBackfill: MissionDef = dealtMission(() => ({
  id: 'mart-backfill-idempotent',
  title: '이틀 치 매출이 두 배로 보인다',
  summary:
    '실패한 날을 다시 돌린 백필이 마트 파일 끝에 덧붙이는 바람에 이틀 매출이 두 번 들어갔다. 겹친 날짜를 찾고, 날짜마다 파일 하나를 덮어쓰는 방식으로 다섯 날을 다시 만든다. 몇 번을 다시 돌려도 결과가 같아야 한다(멱등).',
  rank: '미들',
  skill: 'DuckDB · 백필 · 멱등성',
  service: 'Dativus',
  from: 'angel',
  chapter: 'backfill',
  names: ['~/mart/dup-days.txt', '~/mart/daily_sales/'],
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'dups',
      label: '두 번 들어간 날짜를 ~/mart/dup-days.txt 에',
      hint: '`cd ~/mart` → `cat README.md`. 같은 (dt, category) 가 두 줄 이상인 날짜: `duckdb -csv -c "SELECT DISTINCT dt FROM \'daily_sales.csv\' GROUP BY dt, category HAVING count(*) > 1 ORDER BY dt" > dup-days.txt`',
      check: dupDaysFound,
    },
    {
      id: 'rebuild',
      label: '다섯 날을 daily_sales/dt=…/part-0.csv 로 다시 만들기',
      hint: "폴더 먼저: `mkdir -p daily_sales/dt=2026-03-02 daily_sales/dt=2026-03-03 …`. 날짜마다 `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-02' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-02/part-0.csv'`. 같은 명령을 다시 돌려도 파일이 덮어써져 결과가 같아요.",
      check: rebuilt,
    },
  ],

  solution: [
    {
      title: '어디가 두 번 들어갔나',
      commands: [
        'cd ~/mart',
        'cat README.md',
        Q("SELECT dt, count(*) AS rows, sum(revenue) AS revenue FROM 'daily_sales.csv' GROUP BY dt ORDER BY dt"),
        `duckdb -csv -c "SELECT DISTINCT dt FROM 'daily_sales.csv' GROUP BY dt, category HAVING count(*) > 1 ORDER BY dt" > dup-days.txt`,
        'cat dup-days.txt',
      ],
      text: `${doubled().map(short).join(' · ')} 만 줄 수가 두 배다. 실패한 이틀을 다시 돌렸는데, 덧붙이기(append)라 예전 결과가 지워지지 않았다.`,
    },
    {
      title: '날짜마다 덮어쓰는 파일로 백필',
      commands: [
        'mkdir -p daily_sales/dt=2026-03-02 daily_sales/dt=2026-03-03 daily_sales/dt=2026-03-04 daily_sales/dt=2026-03-05 daily_sales/dt=2026-03-06',
        ...LAKE_DAYS.map(dayCopy),
      ],
      text: '날짜 하나 = 파일 하나. 다시 돌리면 그 파일만 통째로 바뀐다. 실패한 날만 다시 돌려도, 다섯 날 전부 다시 돌려도 결과는 같다.',
    },
    {
      title: '확인 (한 번 더 돌려 봐도 같다)',
      commands: [
        dayCopy(doubled()[0]!),
        Q(
          "SELECT dt, sum(revenue) AS revenue FROM read_csv('daily_sales/*/*.csv', hive_partitioning = true) GROUP BY dt ORDER BY dt",
        ),
      ],
      text: `${short(doubled()[0]!)} 치를 한 번 더 돌려도 합계가 그대로다. 이게 멱등이다. 예전 daily_sales.csv 는 대시보드가 새 폴더를 읽게 바꾼 뒤 지운다.`,
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: `매출 대시보드에서 3월 ${said(doubled()[0]!)}일, ${said(doubled()[1]!)}일 매출이 갑자기 두 배예요. 그날 배치가 실패해서 다시 돌렸대요. ~/mart/README.md 에 마트 설명을 뒀어요.`,
        prompt: 'a-backfill',
      },
    ],
    steps: {
      dups: [{ from: 'angel', text: '역시 다시 돌린 이틀이네요. 이번엔 몇 번을 다시 돌려도 안전하게 만들어요!' }],
    },
    complete: [
      { from: 'angel', text: '다섯 날 다 맞아요! 이제 배치가 실패해도 그냥 다시 돌리면 돼요.' },
      { from: 'devil', text: '다시 돌려도 되는 배치만 배치다. 덧붙이는 스크립트는 오늘 다 찾아서 바꿔.' },
    ],
    prompts: {
      'a-backfill': [
        {
          text: '두 번 들어간 날을 찾고, 다시 돌려도 안전한 방식으로 다시 만들겠습니다.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '좋아요. 고치는 김에 다음 사고까지 막는 거예요.' }],
        },
        {
          text: '두 번 들어간 줄만 지우면 되지 않을까요?',
          effects: { angel: 1 },
          reactions: [
            {
              from: 'angel',
              text: '오늘은 그걸로 숫자가 맞아요. 그런데 다음에 또 다시 돌리면 또 두 번 들어가요. 방식부터 바꿔요.',
            },
          ],
        },
      ],
    },
  },
}))
