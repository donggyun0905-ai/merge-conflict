import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The analytics mart keeps member grades as a type 2 slowly changing dimension (one row per
 * grade a member had, with valid_from · valid_to · is_current). Today's snapshot from the member
 * service has three upgrades and one new member. Find the changes, close the old rows and add the
 * new ones (history kept), then report revenue by the grade each member had when they ordered
 * (a point-in-time join), which overwriting the grade would have rewritten.
 */
export const DW_DIR = `${HOME}/dw-member`
export const README = `${DW_DIR}/README.md`
export const DIM = `${DW_DIR}/dim_member.csv`
export const SNAPSHOT = `${DW_DIR}/members_0310.csv`
export const ORDERS = `${DW_DIR}/orders.csv`
export const CHANGED = `${DW_DIR}/changed.csv`
export const DIM_V2 = `${DW_DIR}/dim_member_v2.csv`
export const REPORT = `${DW_DIR}/grade_revenue.csv`

export const TODAY = '2026-03-10'
export const YESTERDAY = '2026-03-09'
const OPEN = '9999-12-31'
const START = '2025-01-01'

export interface DimRow {
  member_id: number
  grade: string
  valid_from: string
  valid_to: string
  is_current: boolean
}

const BASE: Record<number, string> = {
  1: 'basic',
  2: 'basic',
  3: 'gold',
  4: 'silver',
  5: 'silver',
  6: 'basic',
  7: 'gold',
  8: 'silver',
  9: 'basic',
  10: 'vip',
  11: 'basic',
  12: 'silver',
}

/** The dimension as it is this morning: members 3 and 8 already changed grade once. */
export function dimRows(): DimRow[] {
  const rows: DimRow[] = []
  for (const [id, grade] of Object.entries(BASE)) {
    const member_id = Number(id)
    if (member_id === 3) {
      rows.push({ member_id, grade: 'silver', valid_from: START, valid_to: '2026-01-31', is_current: false })
      rows.push({ member_id, grade, valid_from: '2026-02-01', valid_to: OPEN, is_current: true })
    } else if (member_id === 8) {
      rows.push({ member_id, grade: 'basic', valid_from: START, valid_to: '2026-02-14', is_current: false })
      rows.push({ member_id, grade, valid_from: '2026-02-15', valid_to: OPEN, is_current: true })
    } else rows.push({ member_id, grade, valid_from: START, valid_to: OPEN, is_current: true })
  }
  return rows
}

/** Whose grade changed today. Member 3, who changed once before, is always one of them. */
const moved = () =>
  perDeal<Record<number, string>>(
    { 2: 'gold', 3: 'vip', 5: 'vip' },
    { 3: 'vip', 4: 'gold', 9: 'silver', 11: 'gold' },
    { 1: 'silver', 3: 'vip' },
    { 3: 'silver', 6: 'silver', 7: 'vip', 8: 'gold', 12: 'gold' },
  )
const COUNT = ['', '한', '두', '세', '네', '다섯']

/** Today's snapshot: the grades that changed (3 → vip, 5 → vip …), and member 13 joined. */
export function snapshot(): Record<number, string> {
  return { ...BASE, ...moved(), 13: 'basic' }
}

/** member → [old, new] for members whose grade changed today. */
export function changes(): Map<number, [string, string]> {
  const snap = snapshot()
  const out = new Map<number, [string, string]>()
  for (const r of dimRows())
    if (r.is_current && snap[r.member_id] !== r.grade) out.set(r.member_id, [r.grade, snap[r.member_id]!])
  return out
}

/** The dimension after today's load (type 2). */
export function dimAfter(): DimRow[] {
  const ch = changes()
  const known = new Set(dimRows().map((r) => r.member_id))
  const rows = dimRows().map((r) =>
    r.is_current && ch.has(r.member_id) ? { ...r, valid_to: YESTERDAY, is_current: false } : r,
  )
  for (const [id, grade] of Object.entries(snapshot()))
    if (ch.has(Number(id)) || !known.has(Number(id)))
      rows.push({ member_id: Number(id), grade, valid_from: TODAY, valid_to: OPEN, is_current: true })
  return rows
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 90 orders from 2026-01-05 to 2026-03-12; member 13 only orders from today. */
export function orderRows() {
  return Array.from({ length: 90 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 0, 5) + Math.floor((i * 67) / 90) * 86400000)
    const date = `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`
    const member = date >= TODAY && i % 4 === 0 ? 13 : 1 + ((i * 5) % 12)
    return {
      order_id: 9001 + i,
      member_id: member,
      ordered_at: `${date} ${pad(10 + (i % 9))}:${pad((i * 11) % 60)}:00`,
      amount: 1000 * (5 + ((i * perDeal(7, 11, 13, 17)) % 30)),
    }
  })
}

/** Revenue by the grade the member had on the order's day. */
export function gradeRevenue(dim = dimAfter()): Map<string, number> {
  const out = new Map<string, number>()
  for (const o of orderRows()) {
    const day = o.ordered_at.slice(0, 10)
    const row = dim.find((r) => r.member_id === o.member_id && r.valid_from <= day && day <= r.valid_to)!
    out.set(row.grade, (out.get(row.grade) ?? 0) + o.amount)
  }
  return out
}

const csv = (cols: string[], rows: Record<string, unknown>[]) =>
  cols.join(',') + '\n' + rows.map((r) => cols.map((c) => String(r[c])).join(',')).join('\n') + '\n'

const DOC = `# 회원 등급 차원 (dim_member, SCD 2형)

등급이 바뀌면 예전 줄을 지우지 않고 닫아요. 그래서 "그때 등급" 으로 분석할 수 있어요.

  member_id, grade, valid_from, valid_to, is_current
  지금 줄: valid_to = 9999-12-31, is_current = true
  닫힌 줄: valid_to = 바뀌기 전날, is_current = false

오늘 (${TODAY}) 회원 서비스에서 받은 스냅샷: members_0310.csv (member_id, grade)

할 일
1. 오늘 등급이 바뀐 회원: changed.csv (member_id, old_grade, new_grade). 새로 가입한 회원은 빼요
2. 이력을 남기며 반영: dim_member_v2.csv (열은 dim_member.csv 와 같게)
   - 바뀐 회원의 지금 줄은 valid_to = ${YESTERDAY}, is_current = false 로 닫고
   - 새 등급 줄을 valid_from = ${TODAY}, valid_to = ${OPEN}, is_current = true 로 더해요
   - 새 회원도 같은 모양으로 한 줄
3. 주문 당시 등급별 매출: grade_revenue.csv (grade, revenue)
   orders.csv 의 주문 날짜가 valid_from ~ valid_to 안에 드는 줄과 조인해요
`

async function prepare(disk: Disk) {
  if (await disk.exists(README)) return
  await disk.mkdirp(DW_DIR)
  await disk.writeText(README, DOC)
  await disk.writeText(DIM, csv(['member_id', 'grade', 'valid_from', 'valid_to', 'is_current'], dimRows() as never))
  await disk.writeText(
    SNAPSHOT,
    csv(
      ['member_id', 'grade'],
      Object.entries(snapshot()).map(([member_id, grade]) => ({ member_id, grade })),
    ),
  )
  await disk.writeText(ORDERS, csv(['order_id', 'member_id', 'ordered_at', 'amount'], orderRows()))
}

const rowsOf = async (ws: Workspace, path: string) => {
  const text = await ws.disk.readText(path).catch(() => null)
  return text ? readCsv(text) : null
}

async function changedOk(ws: Workspace) {
  const rows = await rowsOf(ws, CHANGED)
  const want = changes()
  if (!rows || rows.length !== want.size) return false
  return rows.every((r) => {
    const w = want.get(Number(r.member_id))
    return !!w && r.old_grade === w[0] && r.new_grade === w[1]
  })
}

const key = (r: Record<string, unknown>) =>
  [
    Number(r.member_id),
    r.grade,
    String(r.valid_from).slice(0, 10),
    String(r.valid_to).slice(0, 10),
    String(r.is_current).toLowerCase(),
  ].join('|')

async function dimV2(ws: Workspace) {
  const rows = await rowsOf(ws, DIM_V2)
  if (!rows) return null
  const have = rows.map(key).sort()
  const want = dimAfter()
    .map((r) => key({ ...r }))
    .sort()
  return { rows, ok: have.length === want.length && have.every((k, i) => k === want[i]) }
}

async function reportOk(ws: Workspace) {
  const rows = await rowsOf(ws, REPORT)
  const want = gradeRevenue()
  if (!rows || rows.length !== want.size) return false
  return rows.every((r) => want.get(r.grade ?? '') === Number(r.revenue))
}

const Q = (sql: string) => `duckdb -c "${sql}"`
const CHANGED_SQL =
  "COPY (SELECT d.member_id, d.grade AS old_grade, s.grade AS new_grade FROM 'dim_member.csv' d JOIN 'members_0310.csv' s USING (member_id) WHERE d.is_current AND d.grade <> s.grade ORDER BY member_id) TO 'changed.csv'"
const SCD2_SQL = `COPY (SELECT d.member_id, d.grade, d.valid_from, CASE WHEN d.is_current AND s.grade <> d.grade THEN DATE '${YESTERDAY}' ELSE d.valid_to END AS valid_to, CASE WHEN d.is_current AND s.grade <> d.grade THEN false ELSE d.is_current END AS is_current FROM 'dim_member.csv' d LEFT JOIN 'members_0310.csv' s USING (member_id) UNION ALL SELECT s.member_id, s.grade, DATE '${TODAY}', DATE '${OPEN}', true FROM 'members_0310.csv' s LEFT JOIN (SELECT * FROM 'dim_member.csv' WHERE is_current) d USING (member_id) WHERE d.member_id IS NULL OR d.grade <> s.grade ORDER BY member_id, valid_from) TO 'dim_member_v2.csv'`
const REPORT_SQL =
  "COPY (SELECT d.grade, sum(o.amount) AS revenue FROM 'orders.csv' o JOIN 'dim_member_v2.csv' d ON o.member_id = d.member_id AND CAST(o.ordered_at AS DATE) BETWEEN d.valid_from AND d.valid_to GROUP BY d.grade ORDER BY revenue DESC) TO 'grade_revenue.csv'"

export const dwGradeHistory: MissionDef = dealtMission(() => ({
  id: 'dw-grade-history',
  title: '등급이 바뀌어도 지난달 매출은 그대로',
  summary:
    '분석 마트의 회원 등급 차원은 이력을 남기는 SCD 2형이다. 오늘 받은 회원 스냅샷에서 바뀐 등급을 찾아 예전 줄을 닫고 새 줄을 더한 뒤, 주문 당시 등급으로 매출을 낸다 (덮어쓰면 지난 보고서 숫자가 바뀐다).',
  rank: '시니어',
  skill: 'DuckDB · 데이터 모델링',
  service: 'Dativus',
  from: 'devil',
  chapter: 'dw-modeling',
  names: ['~/dw-member/changed.csv', '~/dw-member/dim_member_v2.csv', '~/dw-member/grade_revenue.csv'],
  parSeconds: 900,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'changed',
      label: '오늘 등급이 바뀐 회원을 ~/dw-member/changed.csv 로 (member_id, old_grade, new_grade)',
      hint: `\`cd ~/dw-member\` → \`cat README.md\`. 지금 줄 (is_current) 과 스냅샷을 member_id 로 조인해 등급이 다른 회원만: \`${Q(CHANGED_SQL)}\``,
      check: changedOk,
    },
    {
      id: 'scd2',
      label: '이력을 남기며 반영한 ~/dw-member/dim_member_v2.csv',
      hint: `예전 줄은 그대로 두고 바뀐 회원의 지금 줄만 닫은 것 + 새 줄 (바뀐 회원 · 새 회원) 을 UNION ALL 해요: \`${Q(SCD2_SQL)}\``,
      check: async (ws) => !!(await dimV2(ws))?.ok,
      async stuck(ws) {
        const v2 = await dimV2(ws)
        if (!v2 || v2.ok) return null
        const want = dimAfter().length
        if (v2.rows.length < want)
          return `dim_member_v2.csv 가 ${v2.rows.length}줄인데 ${want}줄이어야 해요. 등급을 덮어쓰면 예전 줄이 사라져요. 닫은 줄과 새 줄을 둘 다 남겨요 (새 회원 13 도).`
        if (v2.rows.length > want)
          return `줄이 ${v2.rows.length}개로 많아요. 바뀌지 않은 회원에게 새 줄을 더하지 않았는지 봐요.`
        return `닫는 줄은 valid_to = ${YESTERDAY} · is_current = false, 새 줄은 valid_from = ${TODAY} · valid_to = ${OPEN} · is_current = true 예요.`
      },
    },
    {
      id: 'report',
      label: '주문 당시 등급별 매출 ~/dw-member/grade_revenue.csv (grade, revenue)',
      hint: `주문 날짜가 그 줄의 기간 안에 드는 것과 조인해요 (point-in-time): \`${Q(REPORT_SQL)}\`. is_current 줄만 조인하면 지난 주문도 오늘 등급으로 세져요.`,
      check: reportOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, REPORT)
        if (!rows?.length) return null
        const total = [...gradeRevenue().values()].reduce((a, b) => a + b, 0)
        const sum = rows.reduce((a, r) => a + Number(r.revenue), 0)
        if (sum > total)
          return '같은 주문이 두 번 세졌어요. 회원마다 줄이 여러 개라 기간 조건 (BETWEEN valid_from AND valid_to) 없이 조인하면 줄이 늘어나요.'
        return '지금 등급으로 센 것 같아요. 주문 날짜가 valid_from ~ valid_to 안인 줄과 조인해요.'
      },
    },
  ],

  solution: [
    {
      title: '바뀐 등급 찾기',
      commands: [
        'cd ~/dw-member',
        'cat README.md',
        Q("SELECT * FROM 'dim_member.csv' WHERE member_id IN (3, 8)"),
        Q(CHANGED_SQL),
        'cat changed.csv',
      ],
      text: `회원 ${Object.keys(moved()).join(' · ')} 의 등급이 바뀌었다. 3 은 2월에 이미 한 번 바뀐 회원이라 줄이 세 개가 된다.`,
    },
    {
      title: 'SCD 2형으로 반영',
      commands: [Q(SCD2_SQL), Q("SELECT * FROM 'dim_member_v2.csv' WHERE member_id IN (3, 13)")],
      text: '지우지 않고 닫는다. 지금 줄은 is_current 로, 그때 줄은 기간으로 찾는다.',
    },
    {
      title: '그때 등급으로 매출',
      commands: [Q(REPORT_SQL), 'cat grade_revenue.csv'],
      text: '주문 날짜로 그 날의 등급 줄을 고른다. 3월 10일 전 주문은 예전 등급, 뒤 주문은 새 등급으로 세져서 지난달 보고서 숫자가 그대로다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '지난번에 등급표를 덮어썼더니 2월 VIP 매출이 다시 뽑을 때마다 달라졌다. 이력 테이블로 바꿨으니 오늘 스냅샷부터 제대로 반영해. ~/dw-member/README.md',
        prompt: 'd-dw-scd',
      },
      {
        from: 'jiyoon',
        text: '덮어쓰면 1형, 줄을 닫고 새로 더하면 2형이에요. 먼저 오늘 바뀐 회원부터 찾아요!',
      },
    ],
    steps: {
      changed: [
        {
          from: 'jiyoon',
          text: `${COUNT[changes().size]} 명이네요. 이제 지우지 말고 닫기! 지금 줄의 valid_to 를 어제로, 새 줄을 오늘부터.`,
        },
      ],
      scd2: [{ from: 'devil', text: '줄이 늘었군. 그럼 보고서는 어느 줄로 세는 거지? 주문한 날의 등급으로 내.' }],
    },
    complete: [
      { from: 'devil', text: '2월 숫자가 이제 안 움직인다. 보고서는 다시 뽑아도 같아야 보고서다.' },
      { from: 'jiyoon', text: '이력이 필요한 속성은 2형, 오타 고치기 같은 건 1형. 차원마다 정해 두면 돼요.' },
    ],
    prompts: {
      'd-dw-scd': [
        {
          text: '바뀐 회원의 예전 줄은 닫아 두고 새 줄을 더하겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 지난 숫자를 건드리지 마.' }],
        },
        {
          text: '스냅샷으로 등급표를 통째로 바꾸면 빠르지 않을까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '그게 지난번에 한 짓이다. 그래서 2월 숫자가 바뀌었고.' }],
        },
      ],
    },
  },
}))
