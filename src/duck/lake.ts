import { perDeal } from '../missions/dealt'
import type { Disk } from '../terminal/fs'

/**
 * The company's small data lake: plain files a data team would query with DuckDB.
 * Written the first time analysis SQL is used, the same every time (a fixed random seed).
 * The click events are skewed on purpose: one user makes about a third of them, the kind of
 * hot key that makes one partition of a batch job much slower than the rest.
 */

export const LAKE = '/srv/lake'
export const LAKE_DAYS = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']
/** The user with a third of the clicks (another one in each game, missions/black/deal.ts). */
export const hotUser = () => perDeal(7, 42, 118, 203)

function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

const REGIONS = ['seoul', 'busan', 'incheon', 'daegu', 'gwangju']
const PLANS = ['free', 'free', 'free', 'pro', 'team']
const CATEGORIES = ['book', 'food', 'beauty', 'digital', 'home']
const STATUSES = ['paid', 'paid', 'paid', 'paid', 'refunded', 'cancelled']
const EVENTS = ['view', 'view', 'view', 'click', 'click', 'purchase']

const pick = <T>(rnd: () => number, xs: T[]) => xs[Math.floor(rnd() * xs.length)]!
const pad = (n: number, w = 2) => String(n).padStart(w, '0')

export function usersCsv(): string {
  const rnd = random(11)
  const rows = ['user_id,region,plan,signup_date']
  for (let id = 1; id <= 300; id++) {
    const month = 1 + Math.floor(rnd() * 12)
    rows.push(`${id},${pick(rnd, REGIONS)},${pick(rnd, PLANS)},2025-${pad(month)}-${pad(1 + Math.floor(rnd() * 28))}`)
  }
  return rows.join('\n') + '\n'
}

export function ordersCsv(): string {
  const rnd = random(23)
  const rows = ['order_id,user_id,ordered_at,category,amount,status']
  for (let id = 1; id <= 3000; id++) {
    const day = LAKE_DAYS[Math.floor(rnd() * LAKE_DAYS.length)]!
    const time = `${pad(8 + Math.floor(rnd() * 14))}:${pad(Math.floor(rnd() * 60))}:${pad(Math.floor(rnd() * 60))}`
    const amount = (1 + Math.floor(rnd() * 120)) * 500
    rows.push(
      `${id},${1 + Math.floor(rnd() * 300)},${day} ${time},${pick(rnd, CATEGORIES)},${amount},${pick(rnd, STATUSES)}`,
    )
  }
  return rows.join('\n') + '\n'
}

export function eventsCsv(day: number): string {
  const rnd = random(101 + day)
  const rows = ['event_id,user_id,event,ms']
  for (let i = 1; i <= 2000; i++) {
    const user = rnd() < 0.32 ? hotUser() : 1 + Math.floor(rnd() * 300)
    rows.push(`${day * 10000 + i},${user},${pick(rnd, EVENTS)},${20 + Math.floor(rnd() * rnd() * 900)}`)
  }
  return rows.join('\n') + '\n'
}

const README = `# 데이터 레이크 (/srv/lake)

DuckDB 로 바로 읽을 수 있는 파일들이에요. 서버에 올리지 않고 파일째 SQL 을 써요.

- users.csv            회원 300명 (user_id, region, plan, signup_date)
- orders.csv           주문 3,000건 (2026-03-02 ~ 03-06)
- events/dt=YYYY-MM-DD/part-0.csv   클릭 이벤트, 날짜별 파티션 (하이브 방식)

예)
  SELECT * FROM '/srv/lake/orders.csv' LIMIT 5;
  SELECT dt, count(*) FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY dt;
  COPY (SELECT * FROM '/srv/lake/orders.csv') TO '/srv/lake/orders.parquet' (FORMAT parquet);
`

/** Lay out the lake if it is not there yet. */
export async function ensureLake(disk: Disk): Promise<void> {
  if (await disk.exists(`${LAKE}/orders.csv`)) return
  await disk.mkdirp(LAKE)
  await disk.writeText(`${LAKE}/README.md`, README)
  await disk.writeText(`${LAKE}/users.csv`, usersCsv())
  await disk.writeText(`${LAKE}/orders.csv`, ordersCsv())
  for (const [i, day] of LAKE_DAYS.entries()) {
    await disk.mkdirp(`${LAKE}/events/dt=${day}`)
    await disk.writeText(`${LAKE}/events/dt=${day}/part-0.csv`, eventsCsv(i + 1))
  }
}
