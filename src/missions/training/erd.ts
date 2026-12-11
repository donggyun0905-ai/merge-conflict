import { checkDbml } from '../../erd/check'
import { pkOf } from '../../erd/dbml'
import type { ErdModel } from '../../erd/dbml'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { Db } from '../../sql/db'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · ERD (주니어, before `erd-meeting-rooms`): the way a new developer meets a database at
 * a real company. First read what is there (erd import → company.dbml), then design on a small shop
 * model in DBML (dbdiagram.io's format): a missing PK, a 1:N line, a many-to-many turned into a
 * junction table, and finally the tables made in the DB from the ERD. Judged from the .dbml files
 * and the DB, so the ERD 편집기 app and the `erd` command pass the same way.
 */
export const EDU_ERD_DIR = `${HOME}/edu-erd`
export const COMPANY_DBML = `${EDU_ERD_DIR}/company.dbml`
export const SHOP_DBML = `${EDU_ERD_DIR}/shop.dbml`
export const SHOP_TABLES = ['customers', 'orders', 'products', 'order_items'] as const

export const SHOP_START = `// 작은 쇼핑몰 ERD (연습). 바탕화면 ERD 편집기로 열면 그림으로 보여요.
Table customers {
  id integer [pk, increment]
  email varchar [unique, not null]
  name varchar [not null]
}

Table orders {
  id integer [pk, increment]
  customer_id integer [not null]
  ordered_at timestamp [not null]
}

Table products {
  id integer
  name varchar [not null]
  price integer [not null]
}

// 주문 하나에 상품 여러 개, 상품 하나도 여러 주문에 → 다대다
Ref: orders.id <> products.id
`

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_ERD_DIR)
  await disk.writeText(SHOP_DBML, SHOP_START)
  if (await disk.exists(COMPANY_DBML)) await disk.pfs.unlink(COMPANY_DBML)
}

async function model(ws: Workspace, path: string): Promise<{ m: ErdModel; clean: boolean; errors: number } | null> {
  const text = await ws.disk.readText(path).catch(() => null)
  if (text === null) return null
  const { model: m, findings } = checkDbml(text)
  return { m, clean: !findings.length, errors: findings.filter((f) => f.level === 'error').length }
}

const table = (m: ErdModel, name: string) => m.tables.find((t) => t.name === name)
/** A many-to-one line from table.col to target.col (written either way round, or inline). */
export const linked = (m: ErdModel, from: string, col: string, to: string) =>
  m.refs.some((r) => r.kind === '>' && r.from.table === from && r.from.columns.join() === col && r.to.table === to)

async function importedOk(ws: Workspace) {
  const r = await model(ws, COMPANY_DBML)
  return !!r && r.errors === 0 && ['members', 'commute_reports', 'signup_log'].every((t) => table(r.m, t))
}

async function pkOk(ws: Workspace) {
  const r = await model(ws, SHOP_DBML)
  const p = r && table(r.m, 'products')
  return !!p && pkOf(p).length > 0 && r.errors === 0
}

async function oneToManyOk(ws: Workspace) {
  const r = await model(ws, SHOP_DBML)
  return !!r && r.errors === 0 && linked(r.m, 'orders', 'customer_id', 'customers')
}

async function junctionOk(ws: Workspace) {
  const r = await model(ws, SHOP_DBML)
  if (!r || !r.clean) return false
  const items = table(r.m, 'order_items')
  return (
    !!items &&
    !r.m.refs.some((x) => x.kind === '<>') &&
    linked(r.m, 'order_items', 'order_id', 'orders') &&
    linked(r.m, 'order_items', 'product_id', 'products')
  )
}

/** Foreign keys in the DB: child table → parent tables. */
export async function dbForeignKeys(db: Db, tables: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  try {
    const rows = await db.query<{ child: string; parent: string }>(
      `SELECT tc.table_name AS child, ccu.table_name AS parent
         FROM information_schema.table_constraints tc
         JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name = ANY($1)`,
      [tables as unknown as string[]],
    )
    for (const r of rows) out.set(r.child, [...(out.get(r.child) ?? []), r.parent])
  } catch {
    /* no tables yet */
  }
  return out
}

export async function tablesExist(db: Db, tables: readonly string[]): Promise<boolean> {
  try {
    const rows = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [tables as unknown as string[]],
    )
    return rows[0]?.n === tables.length
  } catch {
    return false
  }
}

async function appliedOk(ws: Workspace) {
  if (!(await tablesExist(ws.db, SHOP_TABLES))) return false
  const fks = await dbForeignKeys(ws.db, SHOP_TABLES)
  const items = fks.get('order_items') ?? []
  return items.includes('orders') && items.includes('products') && (fks.get('orders') ?? []).includes('customers')
}

const SHOP_DONE = `Table customers {
  id integer [pk, increment]
  email varchar [unique, not null]
  name varchar [not null]
}

Table orders {
  id integer [pk, increment]
  customer_id integer [not null]
  ordered_at timestamp [not null]
}

Table products {
  id integer [pk, increment]
  name varchar [not null]
  price integer [not null]
}

Table order_items {
  order_id integer [not null]
  product_id integer [not null]
  qty integer [not null]

  indexes {
    (order_id, product_id) [pk]
  }
}

Ref: orders.customer_id > customers.id
Ref: order_items.order_id > orders.id
Ref: order_items.product_id > products.id
`

export const erdTraining: MissionDef = {
  id: 'edu-erd-basics',
  title: '기초 교육: ERD 읽고 그리기 (표 · 키 · 관계)',
  summary:
    '회사 DB 를 ERD 로 가져와 읽고, 연습 쇼핑몰 ERD (~/edu-erd/shop.dbml) 에 PK · 1:N 관계 · 다대다를 푸는 중간 표를 그린 뒤, ERD 로 DB 에 표를 만든다.',
  rank: '주니어',
  skill: 'SQL · ERD',
  service: '기초 교육',
  from: 'angel',
  chapter: 'erd-basics',
  names: ['~/edu-erd/company.dbml', '~/edu-erd/shop.dbml', 'order_items'],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,
  async setupDb(db) {
    await db.exec(`DROP TABLE IF EXISTS ${[...SHOP_TABLES].reverse().join(', ')} CASCADE;`)
  },

  steps: [
    {
      id: 'import',
      label: '회사 DB 를 ERD 로 가져와 ~/edu-erd/company.dbml 로 저장',
      hint: '`erd import > ~/edu-erd/company.dbml` 다음 `erd check ~/edu-erd/company.dbml`. 회사 표 3개가 보이고, commute_reports.member_id 에 "관계가 없다" 는 경고가 나와요 (DB 에 FK 가 없어서).',
      gui: '바탕화면 **ERD 편집기** → 위 `DB 에서 가져오기` → 파일 칸에 `~/edu-erd/company.dbml` → `저장`. 오른쪽에 표 상자 3개가 그려져요.',
      check: importedOk,
    },
    {
      id: 'pk',
      label: 'shop.dbml 의 products.id 를 PK 로 (id integer [pk, increment])',
      hint: '`code ~/edu-erd/shop.dbml` 로 열고 products 의 `id integer` 를 `id integer [pk, increment]` 로. `erd check ~/edu-erd/shop.dbml` 에서 "PK 가 없어요" 가 사라져요.',
      gui: 'ERD 편집기 → `열기` 에 `~/edu-erd/shop.dbml` → 그림에서 `products` 상자를 누름 → 오른쪽 속성에서 `id` 줄의 PK · 자동 증가 체크 → `저장`.',
      check: pkOk,
    },
    {
      id: 'one-to-many',
      label: '주문 → 고객 1:N 관계: Ref: orders.customer_id > customers.id',
      hint: 'shop.dbml 끝에 `Ref: orders.customer_id > customers.id`. `>` 는 "여러 주문이 고객 하나를 가리킨다" (다대일) 예요. 그림에서 customers 쪽은 막대 (하나), orders 쪽은 까마귀발 (여럿).',
      gui: 'ERD 편집기 → 위 `관계 잇기` → `orders` 상자의 `customer_id` 를 누르고 → `customers` 상자의 `id` 를 누름 → `저장`.',
      check: oneToManyOk,
    },
    {
      id: 'junction',
      label: '다대다 (<>) 를 중간 표 order_items 로 풀기, 검사 문제 0개',
      hint: '`Ref: orders.id <> products.id` 줄을 지우고 `Table order_items { order_id integer [not null] · product_id integer [not null] · qty integer [not null] · indexes { (order_id, product_id) [pk] } }` 에 `Ref: order_items.order_id > orders.id`, `Ref: order_items.product_id > products.id`. `erd check` 가 "문제 없음" 이면 끝.',
      gui: 'ERD 편집기 → `<>` 선을 누르고 오른쪽 `관계 지우기` → `+ 표` 에 `order_items` → 속성에서 열 `order_id` · `product_id` (둘 다 PK, not null) · `qty` → `관계 잇기` 로 order_id → orders.id, product_id → products.id → 아래 검사가 "문제 없음" 이면 `저장`.',
      check: junctionOk,
      async stuck(ws) {
        const r = await model(ws, SHOP_DBML)
        if (!r) return null
        if (r.m.refs.some((x) => x.kind === '<>'))
          return '`<>` 선이 아직 있어요. 관계형 DB 는 다대다를 FK 하나로 못 담아서, 중간 표의 1:N 두 개로 바꾸고 `<>` 줄은 지워요.'
        if (table(r.m, 'order_items') && !r.clean)
          return '`erd check ~/edu-erd/shop.dbml` 에 아직 경고가 있어요. 중간 표에도 PK 가 필요해요: `(order_id, product_id)` 두 열을 합쳐 PK 로 (복합 키).'
        return null
      },
    },
    {
      id: 'apply',
      label: 'ERD 로 DB 에 표 만들기 (erd apply): 표 4개 · FK 3개',
      hint: '`erd sql ~/edu-erd/shop.dbml` 로 만들어질 CREATE TABLE 을 먼저 읽고, `erd apply ~/edu-erd/shop.dbml`. DB 클라이언트에서 `SELECT * FROM order_items;` 로 빈 표가 생겼는지 봐요.',
      gui: 'ERD 편집기 → 아래 `SQL` 탭에서 CREATE TABLE 을 읽고 → `DB 에 적용`. DB 클라이언트 표 목록에 order_items 가 생겨요.',
      check: appliedOk,
    },
  ],

  solution: [
    {
      title: '있는 DB 부터 읽기',
      commands: ['erd import > ~/edu-erd/company.dbml', 'erd check ~/edu-erd/company.dbml'],
      text: '회사에 들어오면 먼저 지금 DB 의 ERD 를 봐요. 이 회사 DB 에는 FK 가 없어서 commute_reports.member_id 가 members 를 가리킨다는 건 이름으로만 알 수 있어요. 그래서 경고가 나와요.',
    },
    {
      title: 'PK · 1:N · 다대다 풀기',
      edit: { file: SHOP_DBML, find: SHOP_START, replace: SHOP_DONE },
      text: 'PK 는 줄 하나를 가리키는 열. 1:N 은 N 쪽 표가 FK 를 가져요 (orders.customer_id). 다대다는 중간 표 (order_items) 가 양쪽 FK 를 가지고, 두 FK 를 합친 것이 PK 예요.',
    },
    {
      title: 'ERD 로 표 만들기',
      commands: ['erd check ~/edu-erd/shop.dbml', 'erd sql ~/edu-erd/shop.dbml', 'erd apply ~/edu-erd/shop.dbml'],
      text: 'ERD 가 설계도, CREATE TABLE 이 시공이에요. 표를 먼저 만들고 FK 는 ALTER TABLE 로 나중에 붙여서, 표 순서와 상관없이 만들어져요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '오늘은 ERD 교육이에요. 표를 설계하는 그림이에요! {{sungho}} 님이 해 줄 거예요.' },
      {
        from: 'sungho',
        text: '에휴, 새 기능 만들기 전에 표부터 그려야 나중에 안 울어요… 실무에선 dbdiagram 이나 ERDCloud 같은 도구를 써요. 우리 PC 에는 바탕화면 ERD 편집기랑 터미널 `erd` 가 있어요. 먼저 지금 회사 DB 부터 읽어 봐요: `erd import > ~/edu-erd/company.dbml`',
      },
    ],
    steps: {
      import: [
        {
          from: 'sungho',
          text: '보이죠? 우리 DB 엔 FK 가 없어서 제보가 어느 회원 건지 이름 (member_id) 으로만 알아요… 이제 연습 쇼핑몰 `~/edu-erd/shop.dbml` 을 열어요. products 는 id 열은 있는데 PK 가 아니에요. 그럼 같은 id 가 두 번 들어가도 DB 가 안 막아요.',
        },
      ],
      pk: [
        {
          from: 'sungho',
          text: '좋아요. 다음은 관계. 주문은 고객 한 명 것이고, 고객은 주문이 여러 개 → 1:N. FK 는 N 쪽 (orders) 이 가져요: `Ref: orders.customer_id > customers.id`',
        },
      ],
      'one-to-many': [
        {
          from: 'sungho',
          text: '까마귀발 보이죠? 발 쪽이 "여럿" 이에요. 이제 어려운 거… 주문 ↔ 상품은 다대다라서 FK 하나로 못 담아요. 가운데 order_items 표를 만들어 1:N 두 개로 풀어요.',
        },
      ],
      junction: [
        {
          from: 'sungho',
          text: '검사 깨끗하네요. 마지막으로 ERD 로 진짜 표를 만들어요. 만들기 전에 `erd sql` 로 무슨 SQL 이 나가는지 꼭 읽고요… 그다음 `erd apply`.',
        },
      ],
    },
    complete: [
      {
        from: 'sungho',
        text: '끝! 표 · PK · FK · 1:N · 다대다 · 복합 키까지요. 실무에선 이 ERD 를 기획서 옆에 두고 리뷰를 받은 뒤에 표를 만들어요. 곧 진짜 기능 설계가 올 거예요.',
      },
    ],
  },
}
