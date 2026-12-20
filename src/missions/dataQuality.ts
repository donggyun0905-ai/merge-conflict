import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * A partner mall sends one day of orders as a CSV. Before it goes into the lake, the data team
 * checks it: duplicates, negative amounts, missing members, unknown statuses. Count each problem
 * with DuckDB, then write a clean file with only the rows that pass.
 */
export const DQ_DIR = `${HOME}/dq`
export const RAW = `${DQ_DIR}/orders_0307.csv`
export const RULES_MD = `${DQ_DIR}/rules.md`
export const REPORT = `${DQ_DIR}/report.csv`
export const CLEAN = `${DQ_DIR}/orders_0307_clean.csv`

export const STATUSES = ['paid', 'refunded', 'cancelled']
const CATEGORIES = ['book', 'food', 'beauty', 'digital', 'home']

interface Row {
  order_id: number
  user_id: number | null
  ordered_at: string
  category: string
  amount: number
  status: string
}

/** The partner's file: 120 orders, with copies and broken rows mixed in. */
export function rawRows(): Row[] {
  const rows: Row[] = []
  for (let i = 0; i < 120; i++) {
    const id = 7001 + i
    rows.push({
      order_id: id,
      user_id: i % 31 === 7 ? null : 1 + ((i * 37) % 300),
      ordered_at: `2026-03-07 ${String(8 + (i % 14)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:00`,
      category: CATEGORIES[i % 5]!,
      amount: i % 40 === 13 ? -((1 + (i % 9)) * 500) : (1 + ((i * 11) % 120)) * 500,
      status: i % 47 === 20 ? 'pending?' : STATUSES[i % 4 === 3 ? 1 + (i % 2) : 0]!,
    })
  }
  // The partner's retry sent some lines twice.
  for (const i of [3, 18, 44, 59, 101])
    rows.splice(rows.findIndex((r) => r.order_id === 7001 + i) + 1, 0, {
      ...rows.find((r) => r.order_id === 7001 + i)!,
    })
  return rows
}

const toCsv = (rows: Row[]) =>
  'order_id,user_id,ordered_at,category,amount,status\n' +
  rows.map((r) => [r.order_id, r.user_id ?? '', r.ordered_at, r.category, r.amount, r.status].join(',')).join('\n') +
  '\n'

const bad = {
  negative_amount: (r: Row) => r.amount <= 0,
  missing_user: (r: Row) => r.user_id === null,
  unknown_status: (r: Row) => !STATUSES.includes(r.status),
}

/** What the report should say: rule → rows that break it. */
export function expectedReport(): Record<string, number> {
  const rows = rawRows()
  return {
    duplicate_id: rows.length - new Set(rows.map((r) => r.order_id)).size,
    negative_amount: rows.filter(bad.negative_amount).length,
    missing_user: rows.filter(bad.missing_user).length,
    unknown_status: rows.filter(bad.unknown_status).length,
  }
}

/** Orders that pass every rule (once each). */
export function goodIds(): number[] {
  const ids = rawRows()
    .filter((r) => !Object.values(bad).some((f) => f(r)))
    .map((r) => r.order_id)
  return [...new Set(ids)]
}

const RULES = `# 제휴몰 주문 파일 품질 검사

받은 파일: orders_0307.csv  (레이크에 넣기 전에 검사해요)

## 규칙 (report.csv 의 rule 이름 그대로)
- duplicate_id     같은 order_id 가 두 번 이상: 두 번째부터 센다 (전체 줄 수 - 서로 다른 order_id 수)
- negative_amount  amount 가 0 이하
- missing_user     user_id 가 비어 있음
- unknown_status   status 가 paid · refunded · cancelled 가 아님

## 내야 할 것
1. report.csv: 열은 rule, bad_rows (규칙 4개 모두, 0 이어도 한 줄)
2. orders_0307_clean.csv: 규칙을 모두 통과한 줄만, 같은 주문은 한 번만
`

/** Columns of a CSV the way DuckDB writes it (header line first). */
export function readCsv(text: string): Record<string, string>[] {
  const [head, ...lines] = text.trim().split('\n')
  if (!head) return []
  const cols = head.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
  return lines
    .filter((l) => l.trim())
    .map((l) => {
      const cells = l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
      return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? '']))
    })
}

async function prepare(disk: Disk) {
  if (await disk.exists(RAW)) return
  await disk.mkdirp(DQ_DIR)
  await disk.writeText(RAW, toCsv(rawRows()))
  await disk.writeText(RULES_MD, RULES)
}

async function reportOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(REPORT).catch(() => null)
  if (!text) return false
  const got = Object.fromEntries(readCsv(text).map((r) => [r.rule, Number(r.bad_rows)]))
  return Object.entries(expectedReport()).every(([rule, n]) => got[rule] === n)
}

async function cleanOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(CLEAN).catch(() => null)
  if (!text) return false
  const ids = readCsv(text).map((r) => Number(r.order_id))
  const want = new Set(goodIds())
  return ids.length === want.size && ids.every((id) => want.has(id))
}

const Q = (sql: string) => `duckdb -c "${sql}"`

export const dataQuality: MissionDef = {
  id: 'orders-quality-check',
  title: '제휴몰 주문 파일을 그대로 넣으면 안 된다',
  summary:
    '제휴몰이 보낸 하루치 주문 CSV 를 레이크에 넣기 전에 검사한다. 중복 · 음수 금액 · 회원 없음 · 모르는 상태를 DuckDB 로 세어 보고서를 만들고, 통과한 줄만 깨끗한 파일로 낸다.',
  rank: '주니어',
  skill: 'DuckDB · 데이터 품질',
  service: 'Dativus',
  from: 'angel',
  chapter: 'data-quality',
  names: ['~/dq/report.csv', '~/dq/orders_0307_clean.csv'],
  parSeconds: 480,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'report',
      label: '규칙 4개의 위반 줄 수를 ~/dq/report.csv 로 (rule, bad_rows)',
      hint: "`cd ~/dq` → `cat rules.md`. SQL 은 터미널에서 `duckdb -c \"…\"` 로 돌려요. 규칙마다 `SELECT 'negative_amount' AS rule, count(*) AS bad_rows FROM 'orders_0307.csv' WHERE amount <= 0` 같은 줄을 만들고 UNION ALL 로 붙여 `COPY (…) TO 'report.csv'` 해요. 중복은 `count(*) - count(DISTINCT order_id)`.",
      check: reportOk,
    },
    {
      id: 'clean',
      label: '통과한 줄만 ~/dq/orders_0307_clean.csv 로 (같은 주문은 한 번)',
      hint: "`COPY (SELECT DISTINCT * FROM 'orders_0307.csv' WHERE amount > 0 AND user_id IS NOT NULL AND status IN ('paid', 'refunded', 'cancelled')) TO 'orders_0307_clean.csv'`. DISTINCT 가 똑같은 줄 두 개를 하나로 만들어요.",
      check: cleanOk,
    },
  ],

  solution: [
    {
      title: '파일 훑어보기',
      commands: [
        'cd ~/dq',
        'cat rules.md',
        Q("SELECT count(*) AS rows, count(DISTINCT order_id) AS ids FROM 'orders_0307.csv'"),
        Q("SUMMARIZE SELECT * FROM 'orders_0307.csv'"),
      ],
      text: '줄 수와 서로 다른 order_id 수가 다르다: 중복이 있다. SUMMARIZE 로 열마다 최솟값 · NULL 비율을 보면 음수 금액과 빈 user_id 가 보인다.',
    },
    {
      title: '규칙별로 세기',
      commands: [
        Q(
          "COPY (SELECT 'duplicate_id' AS rule, count(*) - count(DISTINCT order_id) AS bad_rows FROM 'orders_0307.csv' UNION ALL SELECT 'negative_amount', count(*) FROM 'orders_0307.csv' WHERE amount <= 0 UNION ALL SELECT 'missing_user', count(*) FROM 'orders_0307.csv' WHERE user_id IS NULL UNION ALL SELECT 'unknown_status', count(*) FROM 'orders_0307.csv' WHERE status NOT IN ('paid', 'refunded', 'cancelled')) TO 'report.csv'",
        ),
        'cat report.csv',
      ],
      text: '규칙 하나가 SELECT 하나. 0 인 규칙도 한 줄로 남겨야 "검사했는데 문제없음" 과 "검사 안 함" 이 구분된다.',
    },
    {
      title: '통과한 줄만',
      commands: [
        Q(
          "COPY (SELECT DISTINCT * FROM 'orders_0307.csv' WHERE amount > 0 AND user_id IS NOT NULL AND status IN ('paid', 'refunded', 'cancelled') ORDER BY order_id) TO 'orders_0307_clean.csv'",
        ),
        Q("SELECT count(*) FROM 'orders_0307_clean.csv'"),
      ],
      text: '걸러진 줄은 버리지 않고 보고서와 함께 제휴몰에 돌려보낸다. 원본 파일은 그대로 둔다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '제휴몰이 어제 주문 파일을 보냈어요. 지난번엔 그대로 넣었다가 매출 대시보드에 음수 매출이 찍혔대요. 이번엔 넣기 전에 검사해요! ~/dq/rules.md',
        prompt: 'a-dq',
      },
      {
        from: 'angel',
        text: '서지윤 선임님 말로는 분석 SQL(DuckDB)로 파일째 바로 셀 수 있대요. 터미널에서 `duckdb -c "…"` 도 돼요.',
      },
    ],
    steps: {
      report: [{ from: 'angel', text: '보고서 좋아요! 이제 통과한 줄만 골라 주세요.' }],
    },
    complete: [
      { from: 'angel', text: '이제 대시보드에 음수 매출은 없어요. 검사 규칙은 다음 파일에도 그대로 써요!' },
      { from: 'devil', text: '쓰레기가 들어가면 쓰레기가 나온다. 입구에서 막는 게 제일 싸다.' },
    ],
    prompts: {
      'a-dq': [
        {
          text: '규칙마다 몇 줄이 걸리는지 먼저 세 보겠습니다.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '좋아요. 고치기 전에 세는 게 먼저예요.' }],
        },
        {
          text: '이상한 줄은 그냥 지우고 넣으면 되지 않을까요?',
          effects: { angel: -1 },
          reactions: [{ from: 'angel', text: '몇 줄을 왜 뺐는지 남겨야 제휴몰도 고칠 수 있어요. 보고서부터요!' }],
        },
      ],
    },
  },
}
