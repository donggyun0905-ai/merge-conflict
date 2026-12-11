import { readCsv } from '../dataQuality'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 데이터 모델링 (시니어, before `dw-grade-history`): split one wide sales export into a
 * star schema with DuckDB: two dimension tables (one row per customer / product), a fact table
 * that keeps only keys and measures, then a report that joins the fact back to its dimensions.
 * Files are judged by what is in them; the report also needs a query that joined fact_sales.
 */
export const EDU_DW_DIR = `${HOME}/edu-dw`
export const RAW = `${EDU_DW_DIR}/sales_raw.csv`
export const DIM_CUSTOMER = `${EDU_DW_DIR}/dim_customer.csv`
export const DIM_PRODUCT = `${EDU_DW_DIR}/dim_product.csv`
export const FACT = `${EDU_DW_DIR}/fact_sales.csv`
export const REPORT = `${EDU_DW_DIR}/by_category_city.csv`

export const CUSTOMERS = [
  { id: 101, name: '김민준', city: '서울' },
  { id: 102, name: '이서연', city: '부산' },
  { id: 103, name: '박도윤', city: '대전' },
  { id: 104, name: '최지우', city: '서울' },
  { id: 105, name: '정하은', city: '광주' },
  { id: 106, name: '강시우', city: '부산' },
]
export const PRODUCTS = [
  { id: 1, name: '키보드', category: 'digital', price: 45000 },
  { id: 2, name: '머그컵', category: 'home', price: 9000 },
  { id: 3, name: '소설책', category: 'book', price: 14000 },
  { id: 4, name: '헤드폰', category: 'digital', price: 89000 },
  { id: 5, name: '쿠션', category: 'home', price: 19000 },
  { id: 6, name: '만화책', category: 'book', price: 7000 },
]

const pad = (n: number) => String(n).padStart(2, '0')

/** 60 orders, each row repeating the customer's and product's details (a wide export). */
export function rawRows() {
  return Array.from({ length: 60 }, (_, i) => {
    const c = CUSTOMERS[(i * 5) % CUSTOMERS.length]!
    const p = PRODUCTS[(i * 7 + Math.floor(i / 6)) % PRODUCTS.length]!
    const qty = 1 + (i % 3)
    return {
      order_id: 5001 + i,
      ordered_at: `2026-03-${pad(1 + (i % 14))} ${pad(9 + (i % 10))}:${pad((i * 13) % 60)}:00`,
      customer_id: c.id,
      customer_name: c.name,
      city: c.city,
      product_id: p.id,
      product_name: p.name,
      category: p.category,
      price: p.price,
      qty,
    }
  })
}

/** (category, city) → revenue. */
export function revenueByCategoryCity(): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of rawRows()) {
    const k = `${r.category}|${r.city}`
    m.set(k, (m.get(k) ?? 0) + r.price * r.qty)
  }
  return m
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_DW_DIR)
  const cols = 'order_id,ordered_at,customer_id,customer_name,city,product_id,product_name,category,price,qty'
  await disk.writeText(
    RAW,
    cols +
      '\n' +
      rawRows()
        .map((r) => cols.split(',').map((c) => r[c as keyof typeof r]))
        .map((r) => r.join(','))
        .join('\n') +
      '\n',
  )
  for (const f of [DIM_CUSTOMER, DIM_PRODUCT, FACT, REPORT]) if (await disk.exists(f)) await disk.pfs.unlink(f)
}

const rowsOf = async (ws: Workspace, path: string) => {
  const text = await ws.disk.readText(path).catch(() => null)
  return text ? readCsv(text) : null
}

/** One row per customer with the right city, and one per product with the right category. */
async function dimsOk(ws: Workspace) {
  const cs = await rowsOf(ws, DIM_CUSTOMER)
  const ps = await rowsOf(ws, DIM_PRODUCT)
  if (!cs || !ps || cs.length !== CUSTOMERS.length || ps.length !== PRODUCTS.length) return false
  return (
    CUSTOMERS.every((c) => cs.some((r) => Number(r.customer_id) === c.id && r.city === c.city)) &&
    PRODUCTS.every((p) => ps.some((r) => Number(r.product_id) === p.id && r.category === p.category))
  )
}

export const FACT_COLS = ['order_id', 'date_key', 'customer_id', 'product_id', 'qty', 'amount']
const DESCRIPTIVE = ['customer_name', 'city', 'product_name', 'category']

/** Keys and measures only, one row per order, amounts right, date_key as yyyymmdd. */
async function factOk(ws: Workspace) {
  const rows = await rowsOf(ws, FACT)
  if (!rows || rows.length !== 60) return false
  const cols = Object.keys(rows[0]!)
  if (!FACT_COLS.every((c) => cols.includes(c)) || DESCRIPTIVE.some((c) => cols.includes(c))) return false
  const raw = new Map(rawRows().map((r) => [r.order_id, r]))
  return rows.every((f) => {
    const r = raw.get(Number(f.order_id))
    return (
      !!r &&
      Number(f.amount) === r.price * r.qty &&
      f.date_key === r.ordered_at.slice(0, 10).replaceAll('-', '') &&
      Number(f.customer_id) === r.customer_id &&
      Number(f.product_id) === r.product_id
    )
  })
}

/** A query from the terminal or the 분석 SQL app that joined the fact table. */
const joinedFact = (ws: Workspace) => ranCommand(ws, ['duck', 'shell'], /fact_sales\.csv'[\s\S]*\bjoin\b/i)

async function reportOk(ws: Workspace) {
  const rows = await rowsOf(ws, REPORT)
  const want = revenueByCategoryCity()
  if (!rows || rows.length !== want.size || !joinedFact(ws)) return false
  const valueCol = rows[0] && Object.keys(rows[0]).find((c) => c !== 'category' && c !== 'city')
  return !!valueCol && rows.every((r) => want.get(`${r.category}|${r.city}`) === Number(r[valueCol]))
}

const Q = (sql: string) => `duckdb -c "${sql}"`
const DIM_C =
  "COPY (SELECT DISTINCT customer_id, customer_name, city FROM 'sales_raw.csv' ORDER BY customer_id) TO 'dim_customer.csv'"
const DIM_P =
  "COPY (SELECT DISTINCT product_id, product_name, category, price FROM 'sales_raw.csv' ORDER BY product_id) TO 'dim_product.csv'"
const FACT_SQL =
  "COPY (SELECT order_id, strftime(ordered_at, '%Y%m%d') AS date_key, customer_id, product_id, qty, price * qty AS amount FROM 'sales_raw.csv' ORDER BY order_id) TO 'fact_sales.csv'"
const STAR =
  "COPY (SELECT p.category, c.city, sum(f.amount) AS revenue FROM 'fact_sales.csv' f JOIN 'dim_product.csv' p USING (product_id) JOIN 'dim_customer.csv' c USING (customer_id) GROUP BY ALL ORDER BY revenue DESC) TO 'by_category_city.csv'"

export const dwStarTraining: MissionDef = {
  id: 'edu-dw-star',
  title: '기초 교육: 스타 스키마 (사실 · 차원 테이블)',
  summary:
    '고객 · 상품 정보가 줄마다 반복되는 매출 파일 ~/edu-dw/sales_raw.csv 를 DuckDB 로 차원 테이블 두 개와 사실 테이블 하나로 나누고, 다시 조인해 분류 · 도시별 매출을 낸다.',
  rank: '시니어',
  skill: 'DuckDB · 데이터 모델링',
  service: '기초 교육',
  from: 'angel',
  chapter: 'dw-modeling',
  names: [
    '~/edu-dw/sales_raw.csv',
    '~/edu-dw/dim_customer.csv',
    '~/edu-dw/fact_sales.csv',
    '~/edu-dw/by_category_city.csv',
  ],
  parSeconds: 420,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'dims',
      label: '차원 테이블 두 개: ~/edu-dw/dim_customer.csv (고객마다 한 줄) · dim_product.csv (상품마다 한 줄)',
      hint: `\`cd ~/edu-dw\` → \`${Q("SELECT * FROM 'sales_raw.csv' LIMIT 3")}\` 로 같은 고객 정보가 반복되는 걸 보고, \`${Q(DIM_C)}\` · \`${Q(DIM_P)}\`.`,
      gui: `바탕화면 **분석 SQL** 앱 노트북 셀에 두 COPY 를 쓰되 파일은 \`'~/edu-dw/sales_raw.csv'\`, \`'~/edu-dw/dim_customer.csv'\` 처럼 전체 경로로 → \`실행\`.`,
      check: dimsOk,
      async stuck(ws) {
        const cs = await rowsOf(ws, DIM_CUSTOMER)
        if (cs && cs.length > CUSTOMERS.length)
          return `dim_customer.csv 가 ${cs.length}줄이에요. 주문마다 한 줄이 아니라 고객마다 한 줄이어야 해요: \`SELECT DISTINCT customer_id, customer_name, city\`.`
        return null
      },
    },
    {
      id: 'fact',
      label:
        '사실 테이블 ~/edu-dw/fact_sales.csv: 키와 숫자만 (order_id, date_key, customer_id, product_id, qty, amount)',
      hint: `\`${Q(FACT_SQL)}\`. 이름 · 도시 · 분류 같은 설명은 차원에 있으니 사실에는 키만 둬요. date_key 는 20260301 같은 날짜 키예요.`,
      gui: `분석 SQL 노트북 셀에 같은 COPY 를 전체 경로 (\`'~/edu-dw/sales_raw.csv'\` → \`'~/edu-dw/fact_sales.csv'\`) 로 → \`실행\`.`,
      check: factOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, FACT)
        if (!rows?.length) return null
        const cols = Object.keys(rows[0]!)
        const extra = DESCRIPTIVE.filter((c) => cols.includes(c))
        if (extra.length)
          return `fact_sales.csv 에 ${extra.join(', ')} 가 있어요. 설명 열은 차원 테이블에 두고 사실에는 키와 숫자만 남겨요.`
        const missing = FACT_COLS.filter((c) => !cols.includes(c))
        if (missing.length) return `fact_sales.csv 에 ${missing.join(', ')} 열이 필요해요 (AS 로 이름을 붙여요).`
        return "amount 는 price * qty, date_key 는 `strftime(ordered_at, '%Y%m%d')` 예요."
      },
    },
    {
      id: 'star',
      label: '사실을 차원과 조인해 분류 · 도시별 매출 ~/edu-dw/by_category_city.csv',
      hint: `\`${Q(STAR)}\`. 사실 테이블 가운데, 차원이 둘레에 붙는 모양이라 스타 스키마예요.`,
      gui: `분석 SQL 노트북 셀에 같은 COPY 를 네 파일 모두 전체 경로 (\`'~/edu-dw/fact_sales.csv'\` 등) 로 → \`실행\`.`,
      check: reportOk,
    },
  ],

  solution: [
    {
      title: '반복을 보고 차원 만들기',
      commands: ['cd ~/edu-dw', Q("SELECT * FROM 'sales_raw.csv' LIMIT 3"), Q(DIM_C), Q(DIM_P), 'cat dim_customer.csv'],
      text: '60줄에 고객은 6명, 상품은 6개. 이름 · 도시를 주문마다 적으면 고객이 이사할 때 60줄을 고쳐야 한다. 차원에 한 번만 적는다.',
    },
    {
      title: '사실 테이블',
      commands: [Q(FACT_SQL)],
      text: '사실 테이블의 한 줄은 "주문 한 건" (이 표의 단위, grain). 키와 더할 수 있는 숫자만 둔다.',
    },
    {
      title: '스타 조인',
      commands: [Q(STAR), 'cat by_category_city.csv'],
      text: '분석은 사실을 가운데 두고 필요한 차원만 조인한다. 차원 열로 묶고 사실의 숫자를 더한다.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '분석 마트 일이 오기 전에 데이터 모델링 교육이 있어요. {{jiyoon}} 님이 해 줄 거예요!' },
      {
        from: 'jiyoon',
        text: `\`cd ~/edu-dw\` 하고 sales_raw.csv 를 봐요. 고객 이름이 주문마다 반복되죠? 고객마다 한 줄로: \`${Q(DIM_C)}\`, 상품도 똑같이!`,
      },
    ],
    steps: {
      dims: [
        {
          from: 'jiyoon',
          text: `이제 가운데 들어갈 사실 테이블. 키랑 숫자만 남겨요: \`${Q(FACT_SQL)}\``,
        },
      ],
      fact: [{ from: 'jiyoon', text: '마지막으로 다시 붙여서 분류 · 도시별 매출! 사실 하나에 차원 둘을 조인해요.' }],
    },
    complete: [
      {
        from: 'jiyoon',
        text: '스타 스키마 끝! 사실은 "무슨 일이 몇 번 · 얼마", 차원은 "누가 · 무엇을 · 언제". 차원이 바뀔 때 이력을 어떻게 남기는지는 업무에서 바로 해 봐요.',
      },
    ],
  },
}
