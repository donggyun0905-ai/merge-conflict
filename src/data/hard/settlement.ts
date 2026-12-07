import { rand } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Junior · SQL: the settlement report does not add up. Duplicated orders, refund states that
 * disagree with the refund table, orders from members who do not exist. Clean it, lock it down
 * with constraints, and rebuild the report as views.
 */
const r = rand(7070)
const GRADES = ['basic', 'silver', 'gold']
const MEMBERS = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `회원${i + 1}`, grade: GRADES[i % 3]! }))
const DAYS = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13']

interface Order {
  id: number
  no: string
  member: number
  amount: number
  status: 'paid' | 'refunded'
  day: string
}
const orders: Order[] = []
for (let i = 0; i < 36; i++)
  orders.push({
    id: i + 1,
    no: `A${1001 + i}`,
    // Two orders from members that were deleted (ids 41, 42).
    member: i === 7 ? 41 : i === 22 ? 42 : r.pick(MEMBERS).id,
    amount: r.int(8, 90) * 1000,
    status: i % 7 === 3 ? 'refunded' : 'paid',
    day: DAYS[Math.floor(i / 8)] ?? DAYS[4]!,
  })
const refunds = orders.filter((o) => o.status === 'refunded').map((o) => ({ no: o.no, amount: o.amount }))
// The refund table is right; the order states are not: two say refunded without a refund …
const fakeRefunded = [orders[5]!, orders[29]!]
// … and one was refunded but still says paid.
const missedRefund = orders[13]!
refunds.push({ no: missedRefund.no, amount: missedRefund.amount })
// Three orders went in twice (a retry after a timeout), with later ids.
const dupes = [orders[2]!, orders[17]!, orders[30]!].map((o, k) => ({ ...o, id: 37 + k }))

const q = (v: string | number) => (typeof v === 'number' ? String(v) : `'${v}'`)
const SETUP = `CREATE TABLE hard_members (id INTEGER PRIMARY KEY, name TEXT NOT NULL, grade TEXT NOT NULL);
INSERT INTO hard_members VALUES ${MEMBERS.map((m) => `(${m.id}, ${q(m.name)}, ${q(m.grade)})`).join(', ')};
CREATE TABLE hard_orders (id INTEGER PRIMARY KEY, order_no TEXT NOT NULL, member_id INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, ordered_at DATE NOT NULL);
INSERT INTO hard_orders VALUES ${[...orders, ...dupes]
  .map((o) => {
    const status = fakeRefunded.includes(o) ? 'refunded' : o === missedRefund ? 'paid' : o.status
    return `(${o.id}, ${q(o.no)}, ${o.member}, ${o.amount}, ${q(status)}, ${q(o.day)})`
  })
  .join(', ')};
CREATE TABLE hard_refunds (order_no TEXT PRIMARY KEY, amount INTEGER NOT NULL);
INSERT INTO hard_refunds VALUES ${refunds.map((x) => `(${q(x.no)}, ${x.amount})`).join(', ')};`

const refundedNos = refunds.map((x) => x.no).sort()
const orphans = orders.filter((o) => o.member > 8).length

const SETTLE = `SELECT ordered_at AS day, count(*) AS orders,
  sum(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS paid,
  sum(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS refunded
  FROM hard_orders GROUP BY ordered_at`
const GRADE = `SELECT m.grade, sum(o.amount) AS revenue FROM hard_orders o JOIN hard_members m ON m.id = o.member_id
  WHERE o.status = 'paid' GROUP BY m.grade`

export const settlement: HardMission = {
  id: 'settlement-mismatch',
  title: '정산 리포트 숫자가 안 맞는다',
  rank: 'junior',
  stack: 'sql',
  minMastery: 20,
  from: 'sungho',
  brief:
    '에휴… 재무팀이 3월 둘째 주 정산이 안 맞는대요. hard_orders(주문) · hard_refunds(실제 환불) · hard_members(회원)를 보고, 데이터를 바로잡고, 다시 안 틀리게 제약을 걸고, 정산 뷰를 새로 만들어 주세요. 환불 여부는 hard_refunds 가 맞아요.',
  setup: [{ sql: SETUP }],
  steps: [
    {
      label: '같은 order_no 로 두 번 들어간 주문은 id 가 작은 것만 남기기',
      check: [
        {
          sql: "SELECT string_agg(id::text, ',' ORDER BY id) FROM hard_orders",
          rows: [[orders.map((o) => o.id).join(',')]],
        },
      ],
      solve: [{ sql: 'DELETE FROM hard_orders a USING hard_orders b WHERE a.order_no = b.order_no AND a.id > b.id' }],
    },
    {
      label: '환불 기록이 없는데 refunded 인 주문을 paid 로',
      check: [
        {
          sql: "SELECT count(*) FROM hard_orders WHERE status = 'refunded' AND order_no NOT IN (SELECT order_no FROM hard_refunds)",
          rows: [['0']],
        },
        { sql: 'SELECT count(*) FROM hard_orders', rows: [[String(orders.length)]] },
      ],
      solve: [
        {
          sql: "UPDATE hard_orders SET status = 'paid' WHERE status = 'refunded' AND order_no NOT IN (SELECT order_no FROM hard_refunds)",
        },
      ],
    },
    {
      label: '환불됐는데 paid 로 남은 주문을 refunded 로',
      check: [
        {
          sql: "SELECT string_agg(order_no, ',' ORDER BY order_no) FROM hard_orders WHERE status = 'refunded'",
          rows: [[refundedNos.join(',')]],
        },
      ],
      solve: [
        { sql: "UPDATE hard_orders SET status = 'refunded' WHERE order_no IN (SELECT order_no FROM hard_refunds)" },
      ],
    },
    {
      label: 'order_no 가 다시는 겹치지 않게 UNIQUE 제약',
      check: [
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_orders' AND indexdef LIKE 'CREATE UNIQUE INDEX%(order_no)'",
          rows: [['1']],
        },
      ],
      solve: [{ sql: 'ALTER TABLE hard_orders ADD CONSTRAINT hard_orders_order_no_key UNIQUE (order_no)' }],
    },
    {
      label: "없는 회원의 주문은 비회원(id 0, 이름 '비회원', 등급 guest)으로 옮기기",
      check: [
        {
          sql: 'SELECT count(*) FROM hard_orders WHERE member_id NOT IN (SELECT id FROM hard_members)',
          rows: [['0']],
        },
        {
          sql: "SELECT count(*) FROM hard_orders o JOIN hard_members m ON m.id = o.member_id WHERE m.id = 0 AND m.grade = 'guest'",
          rows: [[String(orphans)]],
        },
      ],
      solve: [
        { sql: "INSERT INTO hard_members VALUES (0, '비회원', 'guest')" },
        { sql: 'UPDATE hard_orders SET member_id = 0 WHERE member_id NOT IN (SELECT id FROM hard_members)' },
      ],
    },
    {
      label: 'hard_orders.member_id 에 hard_members(id) 외래 키',
      check: [
        {
          sql: "SELECT count(*) FROM information_schema.table_constraints WHERE table_name = 'hard_orders' AND constraint_type = 'FOREIGN KEY'",
          rows: [['1']],
        },
      ],
      solve: [{ sql: 'ALTER TABLE hard_orders ADD FOREIGN KEY (member_id) REFERENCES hard_members(id)' }],
    },
    {
      label: '날짜별 정산 뷰 hard_settlement(day, orders, paid, refunded): 주문 수, paid 금액 합, refunded 금액 합',
      check: [{ sqlSame: { sql: 'SELECT * FROM hard_settlement ORDER BY day', expected: `${SETTLE} ORDER BY day` } }],
      solve: [{ sql: `CREATE VIEW hard_settlement AS ${SETTLE}` }],
    },
    {
      label: '등급별 매출 뷰 hard_grade_sales(grade, revenue): paid 만, 매출 큰 순',
      check: [
        {
          sqlSame: {
            sql: 'SELECT * FROM hard_grade_sales',
            expected: `${GRADE} ORDER BY revenue DESC`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_grade_sales AS ${GRADE} ORDER BY revenue DESC` }],
    },
  ],
  prize: 800_000,
  mastery: 9,
  badge: '정산 해결사',
  done: '데이터를 고치고 끝낸 게 아니라 제약까지 걸었네요. 다음 달엔 이 문제로 재무팀 전화 안 받겠어요.',
}
