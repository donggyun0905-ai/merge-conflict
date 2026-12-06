import type { Db } from '../../sql/db'
import type { DailyCtx, DailyTemplate } from './types'

/**
 * SQL problems work on their own daily_* tables in the company database (made fresh each
 * morning, dropped the next), so a mistake there is never an accident on real data.
 */
const NAMES = [
  '김민준',
  '이서연',
  '박도윤',
  '최하은',
  '정시우',
  '강지아',
  '조예준',
  '윤수아',
  '장주원',
  '임채원',
  '한지호',
  '오다인',
]
const PRODUCTS = ['정기권', '보조배터리', '우산', '텀블러', '이어폰', '마스크', '충전기', '물티슈', '손난로', '키링']

const q = (s: string) => `'${s.replace(/'/g, "''")}'`

async function rows<T>(c: DailyCtx, sql: string): Promise<T[] | null> {
  try {
    return await c.ws.db.query<T>(sql)
  } catch {
    return null
  }
}

/** Drop every daily_* table and view (each morning, before the new problems). */
/** Drop every table and view named `<prefix>_…` (daily problems; `hard` for hard work). */
export async function dropDailyTables(db: Db, prefix = 'daily') {
  const views = await db.query<{ n: string }>(
    `SELECT table_name AS n FROM information_schema.views WHERE table_schema = 'public' AND table_name LIKE '${prefix}\\_%'`,
  )
  for (const v of views) await db.exec(`DROP VIEW IF EXISTS public.${v.n} CASCADE`)
  const tables = await db.query<{ n: string }>(
    `SELECT tablename AS n FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE '${prefix}\\_%'`,
  )
  for (const t of tables) await db.exec(`DROP TABLE IF EXISTS public.${t.n} CASCADE`)
}

const fixPrice: DailyTemplate = {
  id: 'sql-fix-price',
  stack: 'sql',
  level: 1,
  title: '잘못 들어간 가격 고치기',
  dir: 'fix-price',
  make(r) {
    const items = r.sample(PRODUCTS, r.int(5, 8)).map((name, i) => ({ id: i + 1, name, price: r.int(5, 60) * 100 }))
    const wrong = r.pick(items)
    const right = wrong.price
    const typo = right * 100
    return {
      text: `daily_products 의 ${wrong.name}(id ${wrong.id}) 가격이 ${typo}원으로 잘못 들어갔어요. ${right}원으로 고쳐 주세요. 다른 상품은 건드리지 않아요.`,
      hint: 'UPDATE 표 SET 열 = 값 WHERE 조건. WHERE 가 빠지면 모든 줄이 바뀌어요. 먼저 SELECT 로 그 줄만 나오는지 확인해요.',
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_products (id int PRIMARY KEY, name text NOT NULL, price int NOT NULL);
           INSERT INTO daily_products VALUES ${items.map((x) => `(${x.id}, ${q(x.name)}, ${x === wrong ? typo : x.price})`).join(', ')};`,
        )
      },
      async check(c) {
        const got = await rows<{ id: number; price: number }>(c, 'SELECT id, price FROM daily_products ORDER BY id')
        return (
          !!got &&
          got.length === items.length &&
          got.every((g, i) => g.id === items[i]!.id && g.price === items[i]!.price)
        )
      },
      solve: [{ sql: `UPDATE daily_products SET price = ${right} WHERE id = ${wrong.id};` }],
    }
  },
}

const deleteTest: DailyTemplate = {
  id: 'sql-delete-test',
  stack: 'sql',
  level: 1,
  title: '테스트 계정 지우기',
  dir: 'delete-test',
  make(r) {
    const real = r.sample(NAMES, r.int(5, 9)).map((name, i) => ({ name, email: `user${i + 1}@commute.app` }))
    const fake = Array.from({ length: r.int(2, 5) }, (_, i) => ({
      name: `테스트${i + 1}`,
      email: `qa${i + 1}@test.local`,
    }))
    const all = r.shuffle([...real, ...fake]).map((u, i) => ({ id: i + 1, ...u }))
    return {
      text: `daily_users 에 이메일이 @test.local 로 끝나는 테스트 계정 ${fake.length}개가 섞여 있어요. 그것만 지워 주세요.`,
      hint: "LIKE '%@test.local' 로 끝나는 글자를 찾아요. DELETE 전에 같은 WHERE 로 SELECT 해서 몇 줄인지 봐요.",
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_users (id int PRIMARY KEY, name text NOT NULL, email text NOT NULL);
           INSERT INTO daily_users VALUES ${all.map((u) => `(${u.id}, ${q(u.name)}, ${q(u.email)})`).join(', ')};`,
        )
      },
      async check(c) {
        const got = await rows<{ email: string }>(c, 'SELECT email FROM daily_users')
        if (!got) return false
        const left = new Set(got.map((g) => g.email))
        return got.length === real.length && real.every((u) => left.has(u.email))
      },
      solve: [{ sql: "DELETE FROM daily_users WHERE email LIKE '%@test.local';" }],
    }
  },
}

const nullGrade: DailyTemplate = {
  id: 'sql-null-grade',
  stack: 'sql',
  level: 1,
  title: '빈 등급 채우기',
  dir: 'null-grade',
  make(r) {
    const members = r.sample(NAMES, r.int(7, 11)).map((name, i) => ({
      id: i + 1,
      name,
      grade: r.pick(['basic', 'gold', 'vip', null, null] as const),
    }))
    if (!members.some((m) => m.grade === null)) members[0]!.grade = null
    const nulls = members.filter((m) => m.grade === null).length
    return {
      text: `daily_members 의 grade 가 비어 있는(NULL) 회원 ${nulls}명을 'basic' 으로 채워 주세요. 등급이 있는 회원은 그대로예요.`,
      hint: 'NULL 은 = 로 비교되지 않아요. WHERE grade IS NULL 로 찾아요.',
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_members (id int PRIMARY KEY, name text NOT NULL, grade text);
           INSERT INTO daily_members VALUES ${members.map((m) => `(${m.id}, ${q(m.name)}, ${m.grade ? q(m.grade) : 'NULL'})`).join(', ')};`,
        )
      },
      async check(c) {
        const got = await rows<{ id: number; grade: string | null }>(
          c,
          'SELECT id, grade FROM daily_members ORDER BY id',
        )
        return !!got && got.length === members.length && got.every((g, i) => g.grade === (members[i]!.grade ?? 'basic'))
      },
      solve: [{ sql: "UPDATE daily_members SET grade = 'basic' WHERE grade IS NULL;" }],
    }
  },
}

const topSales: DailyTemplate = {
  id: 'sql-top-sales',
  stack: 'sql',
  level: 2,
  title: '많이 팔린 상품 TOP 3 뷰',
  dir: 'top-sales',
  make(r) {
    const products = r.sample(PRODUCTS, r.int(5, 7))
    // Different totals, so the order is never a tie.
    const totals = r.sample(
      Array.from({ length: 40 }, (_, i) => 5 + i * 2),
      products.length,
    )
    const orders: { product: string; qty: number }[] = []
    products.forEach((p, i) => {
      let left = totals[i]!
      while (left > 0) {
        const qty = Math.min(left, r.int(1, 6))
        orders.push({ product: p, qty })
        left -= qty
      }
    })
    const mixed = r.shuffle(orders)
    const top = products
      .map((p, i) => ({ product: p, total: totals[i]! }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3)
    return {
      text: 'daily_orders 로 상품별 판매 수량 합계 TOP 3 를 보여 주는 뷰 daily_answer 를 만들어 주세요. 열은 product, total 이고 많이 팔린 순이에요.',
      hint: 'CREATE VIEW daily_answer AS SELECT … GROUP BY product ORDER BY total DESC LIMIT 3. 합계는 sum(qty) AS total.',
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_orders (id int PRIMARY KEY, product text NOT NULL, qty int NOT NULL);
           INSERT INTO daily_orders VALUES ${mixed.map((o, i) => `(${i + 1}, ${q(o.product)}, ${o.qty})`).join(', ')};`,
        )
      },
      async check(c) {
        const got = await rows<{ product: string; total: number | string }>(
          c,
          'SELECT product, total FROM daily_answer',
        )
        return (
          !!got &&
          got.length === 3 &&
          got.every((g, i) => g.product === top[i]!.product && Number(g.total) === top[i]!.total)
        )
      },
      solve: [
        {
          sql: 'CREATE VIEW daily_answer AS SELECT product, sum(qty) AS total FROM daily_orders GROUP BY product ORDER BY total DESC LIMIT 3;',
        },
      ],
    }
  },
}

const addIndex: DailyTemplate = {
  id: 'sql-add-index',
  stack: 'sql',
  level: 2,
  title: '느린 조회에 인덱스',
  dir: 'add-index',
  make(r) {
    const col = r.pick(['user_id', 'station_id'] as const)
    const n = r.int(60, 120)
    return {
      text: `daily_logs 를 ${col} 로 찾는 조회가 느려요. ${col} 에 인덱스를 만들어 주세요.`,
      hint: 'EXPLAIN SELECT … WHERE 열 = 값 으로 Seq Scan 인지 보고, CREATE INDEX 이름 ON 표 (열) 로 만들어요.',
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_logs (id int PRIMARY KEY, user_id int NOT NULL, station_id int NOT NULL, path text NOT NULL);
           INSERT INTO daily_logs SELECT g, 1000 + g % ${r.int(7, 23)}, 100 + g % ${r.int(5, 13)}, '/api/bus' FROM generate_series(1, ${n}) g;`,
        )
      },
      async check(c) {
        const got = await rows<{ d: string }>(
          c,
          `SELECT indexdef AS d FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'daily_logs'`,
        )
        return !!got && got.some((g) => new RegExp(`\\(${col}\\b`).test(g.d))
      },
      solve: [{ sql: `CREATE INDEX daily_logs_${col}_idx ON daily_logs (${col});` }],
    }
  },
}

const dedupe: DailyTemplate = {
  id: 'sql-dedupe',
  stack: 'sql',
  level: 3,
  title: '중복 가입 정리',
  dir: 'dedupe',
  make(r) {
    const emails = Array.from({ length: r.int(5, 8) }, (_, i) => `member${i + 1}@commute.app`)
    const list = r.shuffle([...emails, ...r.sample(emails, r.int(2, 4)), ...r.sample(emails, r.int(1, 3))])
    const keep = new Map<string, number>()
    list.forEach((e, i) => {
      if (!keep.has(e)) keep.set(e, i + 1)
    })
    const dupes = list.length - keep.size
    return {
      text: `daily_signups 에 같은 이메일이 두 번 이상 가입된 줄이 ${dupes}개 있어요. 이메일마다 가장 먼저 가입한(id 가 가장 작은) 줄만 남기고 지워 주세요.`,
      hint: '남길 줄은 이메일별 min(id) 예요. DELETE … WHERE id NOT IN (SELECT min(id) FROM … GROUP BY email).',
      async setup(c) {
        await c.ws.db.exec(
          `CREATE TABLE daily_signups (id int PRIMARY KEY, email text NOT NULL);
           INSERT INTO daily_signups VALUES ${list.map((e, i) => `(${i + 1}, ${q(e)})`).join(', ')};`,
        )
      },
      async check(c) {
        const got = await rows<{ id: number; email: string }>(c, 'SELECT id, email FROM daily_signups ORDER BY id')
        if (!got || got.length !== keep.size) return false
        return got.every((g) => keep.get(g.email) === g.id)
      },
      solve: [{ sql: 'DELETE FROM daily_signups WHERE id NOT IN (SELECT min(id) FROM daily_signups GROUP BY email);' }],
    }
  },
}

export const sqlTemplates = [fixPrice, deleteTest, nullGrade, topSales, addIndex, dedupe]
