import type { Dealt } from './deal'
import {
  ANSWERS,
  csv,
  edit,
  fixCode,
  job,
  lookUp,
  range,
  repo,
  saveWork,
  sh,
  sql,
  sum,
  two,
  values,
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 시니어 넷째 묶음: 몰리는 곳, 쌓이는 것, 어디서 왔는지 모르는 것. */

// ── 1. 한 대만 뜨거운 샤드 ──

export const hotShard = job((pick) => {
  const base = pick(100, 220, 340, 460)
  const shops = range(8).map((i) => base + i + 1)
  const star = shops[pick(2, 5, 0, 7)]!
  const step = pick(3, 5, 7, 11)
  const orders = range(160).map((i) => ({
    id: 1001 + i,
    shop: i % 5 < 3 ? star : shops[(i * step + (i >> 3)) % 8]!,
  }))
  const count = (f: (o: (typeof orders)[number]) => number) =>
    range(4).map((k) => orders.filter((o) => f(o) === k).length)
  const before = count((o) => o.shop % 4)
  const hot = before.indexOf(Math.max(...before))
  const mine = orders.filter((o) => o.shop === star).length
  const after = count((o) => (o.shop === star ? (o.shop + o.id) % 4 : o.shop % 4))
  const SETUP = `DROP VIEW IF EXISTS black_shard_after; DROP TABLE IF EXISTS black_shard_orders, black_shard_big;
CREATE TABLE black_shard_orders (id int PRIMARY KEY, shop int NOT NULL);
INSERT INTO black_shard_orders VALUES ${values(orders.map((o) => [o.id, o.shop]))};
CREATE TABLE black_shard_big (shop int PRIMARY KEY);`
  const BUG = `    return shop % SHARDS
`
  const FIX = `    if shop in big:
        return (shop + order) % SHARDS
    return shop % SHARDS
`
  const READ_BUG = `    return ask(shop % SHARDS, shop)[:limit]
`
  const READ_FIX = `    where = range(SHARDS) if shop in big or shop in was_big else [shop % SHARDS]
    found = set()
    for k in where:
        found.update(ask(k, shop))
    return sorted(found, reverse=True)[:limit]
`
  const VIEW =
    'CREATE VIEW black_shard_after AS SELECT CASE WHEN shop IN (SELECT shop FROM black_shard_big) THEN (shop + id) % 4 ELSE shop % 4 END AS shard, count(*) AS n FROM black_shard_orders GROUP BY 1'
  return {
    id: 'black-hot-shard',
    title: '넷 중 하나만 불타는 DB',
    summary:
      'DB 를 넷으로 나눴는데 하나만 100% 고 셋은 논다. ⟦큰 매장 하나의 주문이 한 대로 몰린다. 큰 매장만 흩어 놓고, 읽을 때는 흩어진 것을 다시 모으게 한다.¦왜 하나만 바쁜지 찾아 고치되, 화면에 보이는 것은 그대로여야 한다.⟧',
    rank: 'senior',
    skill: '샤딩 · SQL · Python',
    chapter: 'partitioning',
    culture: '대부분을 위한 규칙과 큰 하나를 위한 규칙을 나눈다',
    names: ['route.py', 'black_shard_big', 'black_shard_after'],
    order: 'DB 네 대가 모자라? 여덟 대로 늘려. 돈으로 되는 문제는 돈으로 하자고. 내 돈도 아닌데.',
    advice: `여덟 대로 늘려도 ${star} 매장의 주문은 여전히 한 대로 가요. 매장 번호로 나눴으니까요. 그 매장만 주문 번호까지 섞어 흩어 놓아요. 대신 그 매장의 목록을 볼 때는 네 대에 모두 물어야 해요.`,
    done: [
      '한 대도 안 샀는데 해결됐어? 결재 올려 놨는데. 취소하는 법 아는 사람?',
      '쓰기를 흩으면 읽기가 비싸져요. 그래서 큰 매장에만 해요.',
    ],
    files: {
      ...ANSWERS,
      'test_shard.py': `"""route.py 의 shard 테스트. 실행: python3 test_shard.py (테스트는 고치지 마세요)"""
from route import SHARDS, shard

assert shard(9, 1, set()) == shard(9, 2, set()) == 9 % SHARDS, '작은 매장은 한 곳에 모여 있어야 읽기가 싸요'
assert {shard(9, o, {9}) for o in range(8)} == set(range(SHARDS)), '큰 매장은 네 곳에 고르게'
assert shard(9, 5, {9}) == shard(9, 5, {9}), '같은 주문은 언제나 같은 곳'
print('OK — shard')
`,
      'test_route.py': `"""route.py 의 latest 테스트. 실행: python3 test_route.py (테스트는 고치지 마세요)"""
from route import SHARDS, latest, shard


def world(orders, big):
    dbs = [[] for _ in range(SHARDS)]
    for shop, order in orders:
        dbs[shard(shop, order, big)].append((shop, order))
    asked = []

    def ask(k, shop):
        asked.append(k)
        return sorted((o for s, o in dbs[k] if s == shop), reverse=True)

    return dbs, ask, asked


orders = [(9, i) for i in range(20)] + [(6, 100)]
dbs, ask, asked = world(orders, {9})
assert latest(9, 5, {9}, set(), ask) == [19, 18, 17, 16, 15], '흩어진 것을 모아 다시 줄을 세워요'
del asked[:]
assert latest(6, 5, {9}, set(), ask) == [100] and asked == [6 % SHARDS], '작은 매장은 한 곳에만 물어요'
dbs, ask, asked = world(orders, {9})
dbs[9 % SHARDS].append((9, 77))
dbs[(9 + 1) % SHARDS].append((9, 77))
assert latest(9, 2, {9}, set(), ask) == [77, 19], '옮기는 동안 같은 주문이 두 곳에 있을 수 있어요'
dbs, ask, asked = world(orders, {9})
assert latest(9, 3, set(), {9}, ask) == [19, 18, 17], '이제 안 큰 매장도, 흩어 놓은 옛 주문은 남아 있어요'
print('OK — route')
`,
    },
    setup: [
      repo('feat: DB 넷', {
        'route.py': `"""어느 DB 에 있나."""

SHARDS = 4


def shard(shop, order, big):
    """주문을 둘 DB. big: 큰 매장들. 작은 매장은 shop % SHARDS, 큰 매장은 (shop + order) % SHARDS."""
${BUG}

def latest(shop, limit, big, was_big, ask):
    """이 매장의 최근 주문 번호를 큰 것부터 limit 개. ask(DB 번호, shop) 는 그 DB 에 있는 주문 번호 목록.

    - 큰 매장 (big) 과 예전에 컸던 매장 (was_big) 은 모든 DB 에 묻고, 나머지는 한 곳에만.
    - 옮기는 동안 같은 주문이 두 곳에 있을 수 있어요. 한 번만.
    """
${READ_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        'DB 는 shop % 4 로 정해진다. 주문이 가장 많은 DB 의 번호와 주문 수 (예: 0 25)',
        'hot.txt',
        [`${hot} ${before[hot]}`],
        { sql: 'SELECT shop % 4 AS shard, count(*) FROM black_shard_orders GROUP BY 1 ORDER BY 2 DESC' },
        '평균은 40 인데 한 대가 그 몇 배를 받아요. 평균 그래프만 보면 안 보여요.',
      ),
      lookUp(
        '전체 주문의 10% 를 훌쩍 넘는 큰 매장과 그 매장의 주문 수 (예: 7 25)',
        'star.txt',
        [`${star} ${mine}`],
        { sql: 'SELECT shop, count(*) FROM black_shard_orders GROUP BY shop ORDER BY 2 DESC LIMIT 3' },
        'DB 를 백 대로 늘려도 이만큼은 한 대로 가요.',
      ),
      {
        label: 'black_shard_big 에 전체 주문의 20% 를 넘는 매장 넣기',
        hint: '`INSERT INTO black_shard_big SELECT shop FROM black_shard_orders GROUP BY shop HAVING count(*) * 5 > (SELECT count(*) FROM black_shard_orders)`',
        check: [{ sql: 'SELECT shop::text FROM black_shard_big', rows: [[String(star)]] }],
        solve: [
          sql(
            'INSERT INTO black_shard_big SELECT shop FROM black_shard_orders GROUP BY shop HAVING count(*) * 5 > (SELECT count(*) FROM black_shard_orders)',
          ),
        ],
        note: '코드에 매장 번호를 적지 않고 표에 둬요. 다음 달엔 다른 매장이 클 수 있어요.',
      },
      {
        label:
          'black_shard_after 뷰 (shard, n): 큰 매장은 (shop + id) % 4, 나머지는 shop % 4 로 나눴을 때 DB 마다 주문 수',
        hint: `\`${VIEW}\``,
        check: [
          {
            sql: 'SELECT shard::text, n::text FROM black_shard_after ORDER BY black_shard_after.shard',
            rows: after.map((n, k) => [String(k), String(n)]).filter((r) => r[1] !== '0'),
          },
        ],
        solve: [sql(VIEW), sql('SELECT * FROM black_shard_after ORDER BY shard')],
        note: '옮기기 전에 셈으로 먼저 봤어요. 실제로 옮기고 나서 "어, 그대로네" 하면 늦어요.',
      },
      {
        label: 'route.py 의 shard 고치기: ⟦큰 매장만 흩어 놓기¦큰 매장의 주문이 모두 한 DB 로 간다⟧ (test_shard.py)',
        hint: 'big 에 있으면 `(shop + order) % SHARDS`, 아니면 그대로예요. 읽는 쪽은 다음 단계에서 고쳐요. 고친 뒤 `python3 test_shard.py`',
        check: [{ pythonPass: 'test_shard.py' }],
        solve: [edit('route.py', BUG, FIX), sh('python3 test_shard.py')],
        note: '여기서 멈추고 배포하면 큰 매장의 주문 목록이 넷 중 하나만 보여요.',
      },
      fixCode(
        '⟦흩어진 것을 모아 읽기¦큰 매장의 최근 주문이 일부만 보인다⟧',
        'route.py',
        'test_route.py',
        READ_BUG,
        READ_FIX,
        '물을 DB 목록을 정하고 (큰 · 컸던 매장은 전부), 나온 번호를 set 에 모은 다음 거꾸로 줄 세워 limit 개만 잘라요.',
        '자르기는 모은 뒤에 해요. DB 마다 먼저 자르고 붙이기만 하면 순서가 틀려요.',
      ),
      saveWork(['route.py', 'test_shard.py', 'test_route.py'], 'fix: 큰 매장은 흩어 두기', 'DB 는 여전히 네 대예요.'),
    ],
  }
})

// ── 2. 쿼리 천 번 ──

export const thousandQueries = job((pick) => {
  const step = pick(3, 5, 7, 9)
  const pages = pick(
    ['/orders', '/my', '/cart'],
    ['/list', '/home', '/pay'],
    ['/history', '/point', '/wish'],
    ['/mypage', '/rank', '/gift'],
  )
  const N = pick(41, 53, 37, 47)
  const worst = pick(204, 317, 128, 451)
  const log: string[] = []
  const push = (req: number, page: string, q: string, ms: number) => log.push(`req=${req} page=${page} ms=${ms} ${q}`)
  range(6).forEach((k) => {
    const req = worst - 3 + k
    const page = pages[k === 3 ? 0 : 1 + (k % 2)]!
    push(req, page, 'SELECT * FROM orders WHERE buyer = $1', 4 + k)
    range(k === 3 ? N : 2 + (k % 3)).forEach((i) =>
      push(req, page, 'SELECT * FROM items WHERE order_id = $1', 1 + ((i * step) % 3)),
    )
  })
  push(worst + 5, pages[2]!, 'SELECT * FROM coupons WHERE code = $1', 900)
  const orders = range(12).map((i) => ({
    id: 301 + i,
    buyer: ['b1', 'b2', 'b3'][(i * step) % 3 === 0 ? 0 : 1 + (i % 2)]!,
  }))
  const items = range(30).map((i) => ({
    id: i + 1,
    order: 301 + ((i * step + (i >> 2)) % 11),
    won: 1000 * (1 + ((i * step) % 8)),
    n: 1 + (i % 3),
  }))
  const pays = orders.flatMap((o, i) =>
    range(1 + (i % 2)).map((k) => [o.id, k ? 'card' : 'point', 500 * (i + 1 + k)] as const),
  )
  const SETUP = `DROP VIEW IF EXISTS black_nq_page; DROP TABLE IF EXISTS black_nq_orders, black_nq_items, black_nq_pays;
CREATE TABLE black_nq_orders (id int PRIMARY KEY, buyer text NOT NULL);
INSERT INTO black_nq_orders VALUES ${values(orders.map((o) => [o.id, o.buyer]))};
CREATE TABLE black_nq_items (id int PRIMARY KEY, order_id int NOT NULL, won int NOT NULL, n int NOT NULL);
INSERT INTO black_nq_items VALUES ${values(items.map((i) => [i.id, i.order, i.won, i.n]))};
CREATE TABLE black_nq_pays (order_id int NOT NULL, kind text NOT NULL, won int NOT NULL);
INSERT INTO black_nq_pays VALUES ${values(pays.map((p) => [...p]))};`
  const VIEW =
    'CREATE VIEW black_nq_page AS SELECT o.id, coalesce(i.total, 0) AS total, coalesce(p.paid, 0) AS paid FROM black_nq_orders o LEFT JOIN (SELECT order_id, sum(won * n) AS total FROM black_nq_items GROUP BY order_id) i ON i.order_id = o.id LEFT JOIN (SELECT order_id, sum(won) AS paid FROM black_nq_pays GROUP BY order_id) p ON p.order_id = o.id'
  const BUG = `    out = []
    for order in db.orders(buyer):
        items = db.items([order['id']])
        names = [db.goods([i['goods']]).get(i['goods'], '?') for i in items]
        out.append({'id': order['id'], 'goods': names})
    return out
`
  const FIX = `    orders = db.orders(buyer)
    items, names = [], {}
    ids = [o['id'] for o in orders]
    for at in range(0, len(ids), MOST):
        items += db.items(ids[at:at + MOST])
    want = list(dict.fromkeys(i['goods'] for i in items))
    for at in range(0, len(want), MOST):
        names.update(db.goods(want[at:at + MOST]))
    mine = {}
    for i in items:
        mine.setdefault(i['order'], []).append(names.get(i['goods'], '?'))
    return [{'id': o['id'], 'goods': mine.get(o['id'], [])} for o in orders]
`
  return {
    id: 'black-thousand-queries',
    title: '화면 하나에 쿼리 천 번',
    summary:
      '주문이 많은 단골일수록 화면이 느리다. 느린 쿼리 목록에는 아무것도 없다. ⟦1ms 짜리가 주문 수만큼 나가고 있어서다. 한 번에 모아 묻고, 합칠 때 부풀지 않게 하고, 다시 늘면 테스트가 막게 한다.¦까닭을 찾아 고치고, 다시 느려지면 테스트가 막게 한다.⟧',
    rank: 'senior',
    skill: 'N+1 · SQL · Python',
    chapter: 'sql-join',
    culture: '빠른 것도 천 번이면 느리다. 개수를 센다',
    names: ['page.py', 'black_nq_page'],
    order: '느린 쿼리 하나 있네, 900ms 짜리. 그거 고치면 되지? 주문 화면은 단골들이 욕심이 많아서 느린 거야.',
    advice: `그 900ms 는 다른 화면의 것이에요. 주문 화면의 쿼리는 하나하나 1 ~ 3ms 라 느린 목록에 안 나와요. 요청 하나가 쿼리를 몇 번 부르는지 세어 보세요. 주문이 ${N}개면 ${N + 1}번이에요.`,
    done: [
      '단골이 욕심이 많은 게 아니라 우리가 질문이 많았던 거네.',
      '이제 주문이 천 개여도 묻는 횟수는 몇 번이에요. 테스트가 세고 있고요.',
    ],
    files: {
      ...ANSWERS,
      'queries.log': log.join('\n') + '\n',
      'test_page.py': `"""page.py 테스트. 실행: python3 test_page.py (테스트는 고치지 마세요)"""
from page import MOST, page


class Db:
    def __init__(self, n):
        self.asked = 0
        self.n = n

    def orders(self, buyer):
        self.asked += 1
        return [{'id': i} for i in range(self.n, 0, -1)]

    def items(self, ids):
        self.asked += 1
        assert 0 < len(ids) <= MOST, ('한 번에 MOST 개까지, 빈 목록으로 묻지 않아요', len(ids))
        rows = [{'order': i, 'goods': g} for i in ids if i != 2 for g in (i % 5, 7)]
        return sorted(rows, key=lambda r: r['goods'])

    def goods(self, ids):
        self.asked += 1
        assert 0 < len(ids) <= MOST and len(set(ids)) == len(ids), '같은 상품을 두 번 묻지 않아요'
        return {g: f'상품{g}' for g in ids if g != 7}


db = Db(3)
got = page(db, 'u')
assert [o['id'] for o in got] == [3, 2, 1], '주문의 순서는 그대로'
assert got[0]['goods'] == ['상품3', '?'], ('없어진 상품은 ?', got[0])
assert got[1]['goods'] == [], '담은 것이 없는 주문도 보여요'
assert db.asked <= 3, ('쿼리 수', db.asked)
db = Db(MOST * 2 + 1)
assert len(page(db, 'u')) == MOST * 2 + 1 and db.asked <= 5, ('주문이 많아도 몇 번이면 돼요', db.asked)
db = Db(0)
assert page(db, 'u') == [] and db.asked == 1
print('OK — page')
`,
    },
    setup: [
      repo('feat: 주문 화면', {
        'page.py': `"""주문 화면."""

MOST = 100


def page(db, buyer):
    """[{'id', 'goods': [상품 이름, …]}] 를 주문 순서대로. 없어진 상품은 '?', 담은 것이 없으면 [].

    - db.orders(buyer) → [{'id'}], db.items(주문 번호들) → [{'order', 'goods'}], db.goods(상품 번호들) → {번호: 이름}
    - 번호는 한 번에 MOST 개까지. 빈 목록이나 겹친 번호로 묻지 않아요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      {
        label: '쿼리를 가장 많이 부른 요청과 그 횟수 → answers/most.txt (예: req=7 12)',
        hint: "`cut -d' ' -f1 queries.log | sort | uniq -c | sort -n -r | head -2`. `req=… 횟수` 순서로 적어요.",
        check: [{ answer: `req=${worst} ${N + 1}`, file: 'answers/most.txt' }],
        solve: [
          sh("cut -d' ' -f1 queries.log | sort | uniq -c | sort -n -r | head -2"),
          sh(`echo "req=${worst} ${N + 1}" > answers/most.txt`),
        ],
        note: '주문을 한 번 묻고, 주문마다 또 한 번씩. 그래서 이름이 "N+1" 이에요.',
      },
      {
        label: '그 요청의 화면 (page) → answers/page.txt',
        hint: `\`grep req=${worst} queries.log | head -1\``,
        check: [{ answer: pages[0]!, file: 'answers/page.txt' }],
        solve: [sh(`grep "req=${worst} " queries.log | head -1`), sh(`echo ${pages[0]} > answers/page.txt`)],
        note: '한 번에 900ms 걸리는 쿼리도 고쳐야 하지만, 그건 다른 화면의 다른 일이에요.',
      },
      fixCode(
        '⟦모아서 묻기¦주문이 많을수록 쿼리도 는다⟧',
        'page.py',
        'test_page.py',
        BUG,
        FIX,
        '주문 번호를 다 모아 `range(0, 개수, MOST)` 로 잘라 묻고, 나온 상품 번호도 겹치지 않게 (`dict.fromkeys`) 모아 한 번 더 물어요. 그다음 주문 번호 → 이름 목록 dict 로 다시 나눠 담아요.',
        '쿼리 수를 세는 테스트가 있으니, 누가 반복문 안에 다시 넣으면 바로 빨간불이에요.',
      ),
      {
        label: 'black_nq_page 뷰 (id, total, paid): 주문마다 물건 값 (won * n) 의 합과 낸 돈의 합. 없으면 0',
        hint: `둘 다 바로 JOIN 하면 물건 수 × 결제 수만큼 부풀어요. 저마다 먼저 묶은 다음 붙여요: \`${VIEW}\``,
        check: [
          {
            sql: 'SELECT id::text, total::text, paid::text FROM black_nq_page ORDER BY black_nq_page.id',
            rows: orders.map((o) => [
              String(o.id),
              String(sum(items.filter((i) => i.order === o.id).map((i) => i.won * i.n))),
              String(sum(pays.filter((p) => p[0] === o.id).map((p) => p[2]))),
            ]),
          },
        ],
        solve: [sql(VIEW), sql('SELECT * FROM black_nq_page ORDER BY id')],
        note: '물건이 없는 주문도 0 으로 나와야 해요. 그래서 LEFT JOIN 과 coalesce 예요.',
      },
      {
        label:
          '⟦모아 묻는 쿼리도 빠르게: black_nq_items 의 order_id 에 인덱스¦주문 번호 (order_id) 로 물건 (black_nq_items) 을 찾을 때 표 전체를 읽지 않게⟧',
        hint: '`CREATE INDEX black_nq_items_order ON black_nq_items (order_id)`',
        check: [
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_nq_items' AND indexdef LIKE '%(order_id%'",
            rows: [['true']],
          },
        ],
        solve: [sql('CREATE INDEX black_nq_items_order ON black_nq_items (order_id)')],
        note: '기본 키는 저절로 인덱스가 생기지만, 남을 가리키는 칸은 안 생겨요.',
      },
      writeDoc(
        'BUDGET.md: "주문 화면: " 줄에 쿼리 몇 번까지인지, "재는 법: " 줄에 어떻게 세는지',
        'BUDGET.md',
        ['주문 화면: 쿼리 5번까지 (주문이 몇 개든)', '재는 법: queries.log 를 req 로 묶어 세요. test_page.py 도 세요'],
        ['주문 화면: ', '재는 법: '],
        '시간 말고 횟수로 정해요.',
        '시간은 컴퓨터마다 다르지만 횟수는 언제나 같아요.',
      ),
      saveWork(['page.py', 'test_page.py', 'BUDGET.md'], 'fix: 한 번에 모아 묻기', '단골의 화면이 가장 빨라졌어요.'),
    ],
  }
})

// ── 3. 이 숫자 어디서 왔어 ──

export const whereFrom = job((pick) => {
  const [r1, r2, r3, r4] = pick(
    ['orders', 'refunds', 'rates', 'visits'],
    ['sales', 'cancels', 'prices', 'clicks'],
    ['pays', 'returns', 'taxes', 'views'],
    ['carts', 'coupons', 'costs', 'logins'],
  )
  const report = pick('report.board', 'report.ceo', 'report.weekly', 'report.month')
  const other = pick('report.ads', 'report.web', 'report.app', 'report.event')
  const bad = pick(0, 2, 1, 2)
  const raws = [`raw.${r1}`, `raw.${r2}`, `raw.${r3}`, `raw.${r4}`]
  const edges = [
    [raws[0]!, 'clean.sales'],
    [raws[1]!, 'clean.sales'],
    [raws[2]!, 'clean.rates'],
    ['clean.sales', 'mart.net'],
    ['clean.rates', 'mart.net'],
    ['mart.net', report],
    ['clean.sales', 'mart.member'],
    ['mart.member', report],
    [raws[3]!, 'mart.traffic'],
    ['mart.traffic', other],
  ]
  const shift = pick(3, 5, 7, 2)
  const mixed = edges.map((_, i) => edges[(i * 3 + shift) % edges.length]!)
  const up = (n: string): string[] => edges.filter((e) => e[1] === n).flatMap((e) => [e[0]!, ...up(e[0]!)])
  const down = (n: string): string[] => edges.filter((e) => e[0] === n).flatMap((e) => [e[1]!, ...down(e[1]!)])
  const DAY = pick(11, 17, 23, 26)
  const all = [...new Set(edges.flat())].sort()
  /** The broken source stopped two days ago; what is built on it ran every night all the same. */
  const runs = all.map((n) => [n, `2026-06-${two(n === raws[bad] ? DAY - 2 : DAY)}`, n === raws[bad] ? 'failed' : 'ok'])
  runs.find((r) => r[0] === raws[3])![2] = 'late'
  const hit = [...new Set(down(raws[bad]!))]
  const sources = [...new Set(up(report))].filter((n) => n.startsWith('raw.')).sort()
  const BUG = `    return [a for a, b in edges if b == name]
`
  const FIX = `    found, todo = set(), [name]
    while todo:
        at = todo.pop()
        for a, b in edges:
            if b == at and a not in found and a != name:
                found.add(a)
                todo.append(a)
    return sorted(found)
`
  const ORDER_BUG = `    return sorted(names)
`
  const ORDER_FIX = `    names, out = set(names), []
    while len(out) < len(names):
        ready = sorted(n for n in names if n not in out and all(a not in names or a in out for a, b in edges if b == n))
        if not ready:
            raise ValueError('고리가 있어요')
        out.append(ready[0])
    return out
`
  /** What the fixed order() gives, worked out the same way. */
  const again: string[] = []
  const need = new Set([raws[bad]!, ...hit])
  while (again.length < need.size)
    again.push(
      [...need]
        .filter((n) => !again.includes(n) && edges.every(([a, b]) => b !== n || !need.has(a!) || again.includes(a!)))
        .sort()[0]!,
    )
  return {
    id: 'black-where-from',
    title: '이 숫자 어디서 왔어',
    summary:
      '보고서 숫자가 이상한데 아무도 그 숫자가 어디서 왔는지 모른다. 보고서도, 그 앞 표도 모두 "성공" 이다. ⟦표들의 이어짐을 거슬러 올라가 멈춘 원본을 찾고, 물든 것만 알맞은 순서로 다시 만든다.¦어디서부터 틀렸는지 찾고, 틀린 것만 다시 만든다.⟧',
    rank: 'senior',
    skill: '데이터 계보 · Python · Linux',
    chapter: 'airflow-dags',
    culture: '숫자마다 어디서 왔는지 따라갈 수 있게 한다',
    names: ['lineage.py', 'runs.csv', 'rerun.txt'],
    order: '보고서 숫자가 이상하다고? 돌린 게 다 초록색인데 뭐가 이상해. 정 이상하면 전부 처음부터 다시 돌려.',
    advice:
      '초록색은 "에러 없이 끝났다" 는 뜻이지 "새 데이터로 만들었다" 는 뜻이 아니에요. 원본 하나가 이틀 전에 멈췄으면 그 뒤는 옛것으로 성공해요. 보고서에서 거꾸로 올라가 보세요. 고친 뒤에는 그 원본에 물든 것만 순서대로 돌리면 돼요.',
    done: [
      `전부 다시 돌렸으면 내일 저녁이었겠네. ${again.length}개만 돌리고 끝?`,
      '이제 누가 "이 숫자 어디서 왔어요" 하면 명령 한 줄로 답해요.',
    ],
    files: {
      ...ANSWERS,
      'edges.csv': csv('from,to', mixed),
      'runs.csv': csv('name,data_day,state', runs),
      'test_up.py': `"""lineage.py 의 upstream 테스트. 실행: python3 test_up.py (테스트는 고치지 마세요)"""
from lineage import upstream

e = [('a', 'b'), ('b', 'c'), ('x', 'c'), ('c', 'd'), ('b', 'd'), ('q', 'z')]
assert upstream('d', e) == ['a', 'b', 'c', 'x'], '건너 건너까지, 한 번씩, 이름순'
assert upstream('a', e) == []
assert upstream('p', [('p', 'q'), ('q', 'p')]) == ['q'], '고리가 있어도 멈춰야 해요'
print('OK — upstream')
`,
      'test_order.py': `"""lineage.py 의 order 테스트. 실행: python3 test_order.py (테스트는 고치지 마세요)"""
from lineage import order

e = [('a', 'b'), ('b', 'c'), ('x', 'c'), ('c', 'd'), ('b', 'd'), ('q', 'z')]
assert order(['d', 'c', 'b', 'a'], e) == ['a', 'b', 'c', 'd']
assert order(['d', 'b'], e) == ['b', 'd'], '돌리지 않는 것은 기다리지 않아요'
assert order(['z', 'm', 'q'], e) == ['m', 'q', 'z'], '함께 할 수 있으면 이름순'
assert order(['b', 'a', 'm'], [('m', 'a')]) == ['b', 'm', 'a'], '하나 할 때마다 다시 골라요'
try:
    order(['p', 'q'], [('p', 'q'), ('q', 'p')])
except ValueError:
    pass
else:
    raise AssertionError('고리가 있으면 ValueError')
print('OK — order')
`,
    },
    setup: [
      repo('feat: 이어짐', {
        'lineage.py': `"""표들의 이어짐. 실행: python3 lineage.py up <이름> · python3 lineage.py down <이름> · python3 lineage.py order <이름> …"""
import csv
import sys


def upstream(name, edges):
    """edges: [(앞, 뒤)]. name 을 만드는 데 쓰인 모든 것 (건너 건너까지), 이름순. name 은 빼요."""
${BUG}

def order(names, edges):
    """names 를 다시 만들 순서. 앞의 것이 names 에 있으면 그것 다음에. 지금 할 수 있는 것 가운데 이름순 첫째를 하나씩."""
${ORDER_BUG}

if __name__ == '__main__':
    with open('edges.csv', encoding='utf-8') as f:
        pairs = [(r['from'], r['to']) for r in csv.DictReader(f)]
    what, names = sys.argv[1], sys.argv[2:]
    if what == 'down':
        print('\\n'.join(upstream(names[0], [(b, a) for a, b in pairs])))
    else:
        print('\\n'.join(upstream(names[0], pairs) if what == 'up' else order(names, pairs)))
`,
      }),
    ],
    steps: [
      {
        label: `lineage.py 의 upstream 고치기: ⟦건너 건너 모두¦바로 앞의 표만 나온다⟧ (test_up.py, 그다음 ${report} 로 써 봐요)`,
        hint:
          '아직 안 본 것의 목록 (todo) 에서 하나씩 꺼내며, 그 앞의 것을 set 에 넣고 todo 에도 넣어요. 이미 set 에 있으면 넘어가요. 고친 뒤 `python3 test_up.py`, 그다음 `python3 lineage.py up ' +
          report +
          '`',
        check: [{ pythonPass: 'test_up.py' }],
        solve: [edit('lineage.py', BUG, FIX), sh('python3 test_up.py'), sh(`python3 lineage.py up ${report}`)],
        note: '한 칸 앞만 보면 "그 앞도 초록색이네요" 에서 끝나요.',
      },
      {
        label: `${report} 가 쓰는 원본 (raw. 으로 시작) 들 → answers/raw.txt (한 줄에 하나)`,
        hint: `\`python3 lineage.py up ${report} | grep raw > answers/raw.txt\``,
        check: [{ lines: { file: 'answers/raw.txt', equals: sources } }],
        solve: [sh(`python3 lineage.py up ${report} | grep raw > answers/raw.txt`)],
        note: `${raws[3]} 는 늦었지만 (late) 이 보고서와는 상관없어요.`,
      },
      {
        label: '그 원본 가운데 데이터가 옛날 것 (data_day) 에서 멈춘 것 → answers/broken.txt',
        hint: '`grep raw runs.csv` 로 날짜와 상태를 봐요.',
        check: [{ answer: raws[bad]!, file: 'answers/broken.txt' }],
        solve: [sh('grep raw runs.csv'), sh(`echo ${raws[bad]} > answers/broken.txt`)],
        note: '뒤의 표들은 이틀 동안 같은 옛 데이터로 "성공" 했어요.',
      },
      {
        label: '그 원본에 물든 (그것으로 만든) 모든 표 → answers/hit.txt (한 줄에 하나)',
        hint: `\`python3 lineage.py down ${raws[bad]} > answers/hit.txt\``,
        check: [{ lines: { file: 'answers/hit.txt', equals: hit } }],
        solve: [sh(`python3 lineage.py down ${raws[bad]} > answers/hit.txt`)],
        note: '같은 함수를 화살표만 뒤집어 썼어요. 여기 있는 숫자를 본 사람 모두에게 알려야 해요.',
      },
      fixCode(
        '⟦다시 만들 순서¦가나다순이라, 아직 안 고친 표로 다음 표를 만든다⟧',
        'lineage.py',
        'test_order.py',
        ORDER_BUG,
        ORDER_FIX,
        '아직 안 한 것 가운데, 앞의 것이 (names 안에 있다면) 모두 끝난 것들을 이름순으로 모아 첫째를 넣어요. 하나 넣을 때마다 다시 골라요. 고를 게 없는데 남아 있으면 고리예요.',
        '이름순으로 돌리면 clean 이 raw 보다 먼저 돌아서 또 옛것으로 "성공" 해요.',
      ),
      {
        label: '멈췄던 원본과 물든 표들을 다시 돌릴 순서 → rerun.txt (한 줄에 하나)',
        hint: `\`python3 lineage.py order ${raws[bad]} ${hit.join(' ')} > rerun.txt\``,
        check: [{ file: 'rerun.txt', equals: again.join('\n') + '\n' }],
        solve: [sh(`python3 lineage.py order ${raws[bad]} ${hit.join(' ')} > rerun.txt`), sh('cat rerun.txt')],
        note: `모두 ${all.length}개 가운데 ${again.length}개만 돌리면 돼요.`,
      },
      saveWork(
        ['lineage.py', 'test_up.py', 'test_order.py', 'rerun.txt'],
        'feat: 숫자가 온 길',
        '다음엔 데이터의 날짜가 옛것이면 빨간색이 뜨게 해요.',
      ),
    ],
  }
})

// ── 4. 밀린 줄 ──

export const backlog = job((pick) => {
  const step = pick(3, 5, 7, 11)
  const kinds = ['login_code', 'pay', 'coupon_ad', 'arrive']
  const ttl: Record<string, number | null> = { login_code: 3, pay: null, coupon_ad: 120, arrive: null }
  const secs: Record<string, number> = { login_code: 6, pay: 20, coupon_ad: 30, arrive: 12 }
  const NOW = pick(200, 240, 180, 260)
  const jobs = range(72).map((i) => {
    const kind = kinds[(i * step + (i >> 3)) % 4]!
    return { id: i + 1, kind, who: 'u' + (1 + ((i * 7) % 13)), made: NOW - 170 + i * 2 + ((i * step) % 25) }
  })
  const dead = jobs.filter((j) => ttl[j.kind] !== null && j.made + ttl[j.kind]! < NOW)
  const alive = jobs.filter((j) => !dead.includes(j))
  /** Of the same 도착 알림 for the same person, only the newest is worth sending. */
  const old = alive.filter(
    (j) =>
      j.kind === 'arrive' &&
      alive.some(
        (x) => x.kind === 'arrive' && x.who === j.who && (x.made > j.made || (x.made === j.made && x.id > j.id)),
      ),
  )
  const left = alive.filter((j) => !old.includes(j))
  const WORKERS = pick(2, 3, 2, 3)
  const mins = (xs: typeof jobs) => Math.ceil(sum(xs.map((j) => secs[j.kind]!)) / WORKERS / 60)
  const SETUP = `DROP TABLE IF EXISTS black_back_jobs, black_back_kind;
CREATE TABLE black_back_kind (kind text PRIMARY KEY, ttl_min int, secs int NOT NULL);
INSERT INTO black_back_kind VALUES ${values(kinds.map((k) => [k, ttl[k]!, secs[k]!]))};
CREATE TABLE black_back_jobs (id int PRIMARY KEY, kind text NOT NULL, who text NOT NULL, made_min int NOT NULL, state text NOT NULL DEFAULT 'wait');
INSERT INTO black_back_jobs (id, kind, who, made_min) VALUES ${values(jobs.map((j) => [j.id, j.kind, j.who, j.made]))};`
  const DRAIN = `SELECT ceil(sum(k.secs) / ${WORKERS}.0 / 60) FROM black_back_jobs j JOIN black_back_kind k USING (kind) WHERE j.state = 'wait'`
  const SKIP = `UPDATE black_back_jobs j SET state = 'expired' FROM black_back_kind k WHERE k.kind = j.kind AND j.state = 'wait' AND j.made_min + k.ttl_min < ${NOW}`
  const MERGE =
    "UPDATE black_back_jobs j SET state = 'merged' WHERE j.state = 'wait' AND j.kind = 'arrive' AND EXISTS (SELECT 1 FROM black_back_jobs x WHERE x.state = 'wait' AND x.kind = 'arrive' AND x.who = j.who AND (x.made_min, x.id) > (j.made_min, j.id))"
  const byState = (s: string, xs: typeof jobs) => [s, String(xs.length)]
  const BUG = `    return min(waiting, key=lambda j: j['made'], default=None)
`
  const FIX = `    live = [j for j in waiting if j.get('ttl') is None or j['made'] + j['ttl'] >= now]
    return min(live, key=lambda j: (j['level'] - (now - j['made']) // STEP, j['made'], j['id']), default=None)
`
  return {
    id: 'black-backlog',
    title: '세 시간 밀린 줄',
    summary:
      '알림 서버가 멎었다 켜졌다. 온 순서대로 보내면 세 시간 전의 로그인 번호부터 나간다. ⟦이미 쓸모없는 것을 빼고, 겹친 것을 합치고, 급한 것부터 하되 덜 급한 것도 언젠가는 가게 한다.¦무엇을 보내고 무엇을 안 보낼지 정하고, 다음에는 스스로 그렇게 하게 한다.⟧',
    rank: 'senior',
    skill: '큐 · SQL · Python',
    chapter: 'event-consumer-lag',
    culture: '늦은 일은 다시 물어본다: 아직도 해야 하나',
    names: ['next.py', 'black_back_jobs'],
    order: '밀린 거 순서대로 다 보내. 하나도 빠짐없이. 손님이 알림 많이 받으면 좋지 뭐.',
    advice:
      '3분짜리 로그인 번호를 세 시간 뒤에 보내면 손님은 해킹인 줄 알아요. 유효 시간이 지난 건 안 보내는 게 맞아요. 다만 결제 알림은 늦어도 모두 가야 해요. 그리고 급한 것만 먼저 하면 덜 급한 건 영영 안 가요.',
    done: [
      '다 보냈으면 "내 번호 해킹됐냐" 는 전화로 불났겠네.',
      '안 보낸 것도 까닭과 함께 남겼어요. "왜 안 왔어요" 하면 답할 수 있어요.',
    ],
    files: {
      ...ANSWERS,
      'test_next.py': `"""next.py 테스트. 실행: python3 test_next.py (테스트는 고치지 마세요)"""
from next import STEP, pick


def j(i, level, made, ttl=None):
    return {'id': i, 'level': level, 'made': made, 'ttl': ttl}


assert pick([j(1, 2, 0), j(2, 0, 5)], 5)['id'] == 2, '급한 것 (level 이 작은 것) 부터'
assert pick([j(1, 1, 3), j(2, 1, 2)], 5)['id'] == 2, '같은 급이면 먼저 온 것'
assert pick([j(9, 1, 2), j(2, 1, 2)], 5)['id'] == 2, '그것도 같으면 번호'
assert pick([j(1, 0, 0, 3), j(2, 2, 0)], 4)['id'] == 2, '유효 시간이 지난 것은 건너뛰어요'
assert pick([j(1, 0, 0, 3)], 3)['id'] == 1, '딱 그 시각까지는 살아 있어요'
assert pick([j(1, 0, 0, 3)], 4) is None and pick([], 0) is None
now = STEP * 2
assert pick([j(1, 2, 0), j(2, 1, now)], now)['id'] == 1, 'STEP 분을 기다릴 때마다 한 급씩 올라가요'
assert pick([j(1, 2, 1), j(2, 0, now)], now)['id'] == 2, '아직 한 급만 올랐어요'
# 급한 일이 끝없이 와도 덜 급한 일이 굶지 않아요
waiting, now, done = [j(0, 2, 0)], 0, []
while 0 not in done and now < 1000:
    now += 1
    waiting.append(j(now, 0, now))
    one = pick(waiting, now)
    waiting.remove(one)
    done.append(one['id'])
assert 0 in done, '덜 급한 일이 영영 안 가요'
print('OK — next')
`,
    },
    setup: [
      repo('feat: 알림 줄', {
        'next.py': `"""다음에 보낼 알림 고르기."""

STEP = 30


def pick(waiting, now):
    """waiting: [{'id', 'level' (0 이 가장 급함), 'made' (분), 'ttl' (분, 없으면 None)}]. 하나를 고르고, 없으면 None.

    - made + ttl 이 now 보다 이르면 고르지 않아요 (치우는 것은 다른 곳에서 해요).
    - STEP 분을 기다릴 때마다 level 이 1씩 작아진 것으로 쳐요 (0 아래로도).
    - 작은 level, 먼저 온 것, 작은 id 순서.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `일꾼 ${WORKERS}명이 지금 밀린 것 (wait) 을 다 보내는 데 걸리는 분 (올림)`,
        'before.txt',
        [mins(jobs)],
        { sql: DRAIN },
        '그동안에도 새 알림은 계속 와요. 실제로는 더 걸려요.',
      ),
      lookUp(
        `지금 시각은 ${NOW} (분). 유효 시간 (made_min + ttl_min) 이 이미 지난 알림 수`,
        'dead.txt',
        [dead.length],
        {
          sql: `SELECT count(*) FROM black_back_jobs j JOIN black_back_kind k USING (kind) WHERE j.made_min + k.ttl_min < ${NOW}`,
        },
        'ttl_min 이 NULL 인 결제와 도착은 셈에 안 들어와요. NULL 과 견주면 참이 아니니까요.',
      ),
      {
        label: "그것들을 state 'expired' 로 (지우지 않아요)",
        hint: `\`${SKIP}\``,
        check: [
          {
            sql: "SELECT id::text FROM black_back_jobs WHERE state = 'expired' ORDER BY black_back_jobs.id",
            rows: dead.map((j) => [String(j.id)]),
          },
        ],
        solve: [sql(SKIP)],
        note: '세 시간 전의 로그인 번호는 도움이 아니라 겁이에요.',
      },
      {
        label: "같은 사람에게 가는 도착 알림 (arrive) 은 가장 새것 하나만 남기고 'merged' 로. 결제 (pay) 는 그대로",
        hint: `\`${MERGE}\`. 줄끼리 \`(a, b) > (c, d)\` 로 견주면 a 가 같을 때만 b 를 봐요.`,
        check: [
          {
            sql: 'SELECT state, count(*)::text FROM black_back_jobs GROUP BY state ORDER BY state',
            rows: [byState('expired', dead), byState('merged', old), byState('wait', left)].filter((r) => r[1] !== '0'),
          },
          {
            sql: "SELECT id::text FROM black_back_jobs WHERE state = 'merged' ORDER BY black_back_jobs.id",
            rows: old.map((j) => [String(j.id)]),
          },
        ],
        solve: [sql(MERGE)],
        note: '"도착했어요" 를 네 번 받을 까닭은 없지만, 결제 두 건은 정말 두 건이에요.',
      },
      lookUp(
        '이제 다 보내는 데 걸리는 분 (올림)',
        'after.txt',
        [mins(left)],
        { sql: DRAIN },
        '일꾼을 한 명도 안 늘리고 줄었어요.',
      ),
      fixCode(
        '⟦급한 것부터, 하지만 굶지 않게¦온 순서대로만 보낸다⟧',
        'next.py',
        'test_next.py',
        BUG,
        FIX,
        '살아 있는 것만 추리고, `min(…, key=lambda j: (급, made, id), default=None)`. 급은 `level - (now - made) // STEP` 이에요.',
        '기다린 만큼 급이 오르는 것을 "나이 먹이기" 라고 해요. 급한 일이 끝없이 와도 차례가 와요.',
      ),
      writeDoc(
        'TTL.md: 알림 넷 (login_code · pay · coupon_ad · arrive) 마다 "이름: 언제까지 보내나" 한 줄',
        'TTL.md',
        [
          'login_code: 3분. 지나면 안 보내고 화면에서 다시 받게 해요',
          'pay: 끝없이. 늦어도 꼭 보내요',
          'coupon_ad: 2시간. 밤 9시 뒤에는 안 보내요',
          'arrive: 끝없이, 하지만 사람마다 가장 새것 하나',
        ],
        ['login_code: ', 'pay: ', 'coupon_ad: ', 'arrive: '],
        '알림을 만들 때 함께 정했어야 하는 거예요.',
        '줄이 밀리기 전에 정해 두면, 밀린 밤에 고민하지 않아요.',
      ),
      saveWork(
        ['next.py', 'test_next.py', 'TTL.md'],
        'fix: 밀린 줄은 급한 것부터',
        '다음에 멎었다 켜져도 옛 번호는 안 나가요.',
      ),
    ],
  }
})

// ── 5. 쌓인 권한 ──

export const piledRights = job((pick) => {
  const P = pick(
    ['ara', 'bom', 'chan', 'dan', 'eun', 'gyu', 'hana'],
    ['jin', 'kang', 'lia', 'min', 'noa', 'oh', 'pyo'],
    ['rin', 'sol', 'tae', 'un', 'wook', 'yul', 'zia'],
    ['bin', 'cho', 'doh', 'eon', 'gaon', 'haru', 'ian'],
  )
  /** Who is in which group; a group can be in a group. */
  const members: [string, string][] = [
    ['ops', P[0]!],
    ['ops', 'money'],
    ['money', P[1]!],
    ['money', P[2]!],
    ['old-team', P[3]!],
    ['admin', 'old-team'],
    ['admin', P[4]!],
    ['cs', P[5]!],
    ['cs', P[6]!],
    ['cs', P[pick(1, 2, 3, 0)]!],
  ]
  const grants: [string, string][] = [
    ['ops', 'refund'],
    ['admin', 'refund'],
    ['admin', 'approve'],
    ['money', 'approve'],
    ['cs', 'read'],
    ['ops', 'read'],
  ]
  const above = (who: string): string[] => members.filter((m) => m[1] === who).flatMap((m) => [m[0], ...above(m[0])])
  const can = (who: string) => new Set(grants.filter((g) => above(who).includes(g[0])).map((g) => g[1]))
  const refunders = P.filter((p) => can(p).has('refund'))
  const both = P.filter((p) => can(p).has('refund') && can(p).has('approve'))
  const used = pick([0, 1], [1, 3], [2, 4], [0, 2]).map((i) => P[i]!)
  const step = pick(3, 5, 7, 11)
  const uses = range(24).map((i) => {
    const old = i % 6 === 5
    const refund = i % 3 === 0 || old
    const who = old ? refunders.find((r) => !used.includes(r))! : refund ? used[(i / 3) % 2]! : P[(i * step) % 7]!
    return [i + 1, who, refund ? 'refund' : 'read', old ? 5 + i : 100 + i * 3] as [number, string, string, number]
  })
  const SETUP = `DROP TABLE IF EXISTS black_perm_member, black_perm_grant, black_perm_use;
CREATE TABLE black_perm_member (team text NOT NULL, who text NOT NULL, PRIMARY KEY (team, who));
INSERT INTO black_perm_member VALUES ${values(members)};
CREATE TABLE black_perm_grant (team text NOT NULL, action text NOT NULL, PRIMARY KEY (team, action));
INSERT INTO black_perm_grant VALUES ${values(grants)};
CREATE TABLE black_perm_use (id int PRIMARY KEY, who text NOT NULL, action text NOT NULL, day int NOT NULL);
INSERT INTO black_perm_use VALUES ${values(uses)};`
  const WALK =
    'WITH RECURSIVE walk AS (SELECT team, who FROM black_perm_member UNION SELECT w.team, m.who FROM walk w JOIN black_perm_member m ON m.team = w.who)'
  const CAN = `${WALK} SELECT DISTINCT w.who, g.action FROM walk w JOIN black_perm_grant g ON g.team = w.team WHERE w.who NOT IN (SELECT team FROM black_perm_member)`
  const USED = "SELECT DISTINCT who FROM black_perm_use WHERE action = 'refund' AND day >= 90"
  const BUG = `    return {a for team, a in grants if (team, who) in members}
`
  const FIX = `    mine, todo = set(), [who]
    while todo:
        at = todo.pop()
        for team, inside in members:
            if inside == at and team not in mine:
                mine.add(team)
                todo.append(team)
    return {a for team, a in grants if team in mine}
`
  const RISK_BUG = `    return []
`
  const RISK_FIX = `    teams = {team for team, _ in members}
    out = []
    for who in sorted({w for _, w in members} - teams):
        has = can(who, members, grants)
        out += [(who, a, b) for a, b in apart if a in has and b in has]
    return out
`
  return {
    id: 'black-piled-rights',
    title: '아무도 안 뺀 권한',
    summary:
      '환불할 수 있는 사람이 셋인 줄 알았는데 더 있다. ⟦모임 속의 모임으로 권한이 새고 있었다. 정말 쓴 사람만 남기고,¦어디로 새는지 찾아 정말 쓴 사람만 남기고,⟧ 혼자서 환불하고 승인까지 할 수 있는 사람이 없게 한다.',
    rank: 'senior',
    skill: '권한 · SQL · Python',
    chapter: 'security-login',
    culture: '권한은 줄 때만큼 뺄 때도 챙긴다',
    names: ['rights.py', 'refund-desk', 'black_perm_grant', 'black_perm_member'],
    order: '권한 때문에 일이 막히면 짜증 나잖아. 그냥 다 admin 에 넣어. 우리 가족 같은 회사인데 뭘 의심해.',
    advice:
      '의심이 아니라 보호예요. 계정 하나가 털렸을 때 잃는 것의 크기가 그 사람의 권한이에요. 모임 안에 모임이 있어서 표만 보면 안 보여요. 따라 내려가서 진짜 할 수 있는 사람을 뽑고, 석 달 동안 쓴 사람만 남겨요.',
    done: [
      '나도 뺐어? …하긴 한 번도 안 눌러 봤어. 무서워서.',
      '필요하면 다시 달라고 하면 돼요. 5분이면 돼요. 그게 뺄 수 있는 까닭이에요.',
    ],
    files: {
      ...ANSWERS,
      'test_can.py': `"""rights.py 의 can 테스트. 실행: python3 test_can.py (테스트는 고치지 마세요)"""
from rights import can

members = [('a', 'x'), ('b', 'a'), ('c', 'b'), ('a', 'y'), ('d', 'y'), ('c', 'z')]
grants = [('a', 'read'), ('c', 'refund'), ('d', 'approve')]
assert can('x', members, grants) == {'read', 'refund'}, 'x 는 a 안에, a 는 b 안에, b 는 c 안에'
assert can('z', members, grants) == {'refund'}
assert can('nobody', members, grants) == set()
assert can('x', [('p', 'x'), ('q', 'p'), ('p', 'q')], [('q', 'read')]) == {'read'}, '모임이 서로 들어 있어도 멈춰요'
print('OK — can')
`,
      'test_risky.py': `"""rights.py 의 risky 테스트. 실행: python3 test_risky.py (테스트는 고치지 마세요)"""
from rights import risky

members = [('a', 'x'), ('b', 'a'), ('c', 'b'), ('a', 'y'), ('d', 'y'), ('c', 'z')]
grants = [('a', 'read'), ('c', 'refund'), ('d', 'approve')]
apart = [('refund', 'approve')]
assert risky(members, grants, apart) == [('y', 'refund', 'approve')], '혼자서 둘 다 되는 사람만 (모임 이름은 빼고)'
assert risky(members, grants, [('approve', 'refund'), ('read', 'approve')]) == [('y', 'approve', 'refund'), ('y', 'read', 'approve')]
assert risky([], [], apart) == []
print('OK — risky')
`,
    },
    setup: [
      repo('feat: 권한', {
        'rights.py': `"""누가 무엇을 할 수 있나."""


def can(who, members, grants):
    """who 가 할 수 있는 일의 set. members: [(모임, 사람 또는 모임)], grants: [(모임, 일)].

    모임이 다른 모임 안에 있으면 바깥 모임의 권한도 받아요 (건너 건너까지).
    """
${BUG}

def risky(members, grants, apart):
    """혼자 둘 다 하면 안 되는 일 (apart: [(일, 일)]) 을 다 할 수 있는 사람: [(사람, 일, 일)]. 사람 이름순, 그 안에서 apart 순."""
${RISK_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '모임 속 모임까지 따라가서, 환불 (refund) 할 수 있는 사람 모두 (모임 이름은 빼고)',
        'refunders.txt',
        [...refunders].sort(),
        {
          sql: `${WALK} SELECT DISTINCT w.who FROM walk w JOIN black_perm_grant g ON g.team = w.team WHERE g.action = 'refund' AND w.who NOT IN (SELECT team FROM black_perm_member) ORDER BY 1`,
        },
        'black_perm_member 에서 ops 만 보면 한 사람이에요. money 모임이 통째로 그 안에 있었어요.',
      ),
      lookUp(
        '그중 90일째부터 지금까지 (day >= 90) 한 번도 환불하지 않은 사람',
        'unused.txt',
        refunders.filter((r) => !used.includes(r)).sort(),
        {
          sql: `SELECT who FROM (${CAN}) c WHERE action = 'refund' AND who NOT IN (${USED}) ORDER BY 1`,
        },
        '예전에 쓴 적은 있어도 석 달 동안 안 썼으면 지금 일은 아니에요.',
      ),
      {
        label:
          'rights.py 의 can 고치기: ⟦모임 속 모임까지 (test_can.py)¦할 수 있는 사람인데 못 한다고 나온다 (test_can.py)⟧',
        hint: '사람에서 시작해, 그 사람이 든 모임, 그 모임이 든 모임을 `todo` 로 따라가며 set 에 모아요. 이미 본 모임은 넘어가요. 고친 뒤 `python3 test_can.py`',
        check: [{ pythonPass: 'test_can.py' }],
        solve: [edit('rights.py', BUG, FIX), sh('python3 test_can.py')],
        note: 'DB 의 재귀와 같은 일을 코드로 한 거예요.',
      },
      fixCode(
        '⟦혼자 둘 다 되는 사람 찾기¦위험한 사람이 아무도 없다고 한다⟧',
        'rights.py',
        'test_risky.py',
        RISK_BUG,
        RISK_FIX,
        '모임 이름이 아닌 사람만 이름순으로 돌며 `can` 을 부르고, apart 의 두 일이 다 들어 있으면 넣어요.',
        '돈을 내보내는 일과 "그래도 된다" 는 한 사람이 하면 안 돼요.',
      ),
      {
        label: "환불만 하는 모임 'refund-desk' 를 만들어 정말 쓴 사람만 넣고, 다른 모임에서는 refund 를 빼기",
        hint: `\`INSERT INTO black_perm_member SELECT 'refund-desk', who FROM (${USED}) u\`, \`INSERT INTO black_perm_grant VALUES ('refund-desk', 'refund')\`, \`DELETE FROM black_perm_grant WHERE action = 'refund' AND team <> 'refund-desk'\` 를 차례로.`,
        check: [
          {
            sql: `SELECT who FROM (${CAN}) c WHERE action = 'refund' ORDER BY who`,
            rows: [...used].sort().map((u) => [u]),
          },
          { sql: "SELECT team FROM black_perm_grant WHERE action = 'refund'", rows: [['refund-desk']] },
        ],
        solve: [
          sql(`INSERT INTO black_perm_member SELECT 'refund-desk', who FROM (${USED}) u`),
          sql("INSERT INTO black_perm_grant VALUES ('refund-desk', 'refund')"),
          sql("DELETE FROM black_perm_grant WHERE action = 'refund' AND team <> 'refund-desk'"),
        ],
        note: '새 길을 먼저 만들고 옛 길을 없앴어요. 거꾸로 하면 그 사이 환불이 멈춰요.',
      },
      {
        label:
          '환불하는 사람은 승인 (approve) 을 못 하게: 승인만 하는 모임 approve-desk 에 환불하지 않는, 지금 승인할 수 있는 사람들을 넣고 다른 모임에서는 approve 를 빼기',
        hint: `\`INSERT INTO black_perm_member SELECT 'approve-desk', who FROM (${CAN}) c WHERE action = 'approve' AND who NOT IN (SELECT who FROM black_perm_member WHERE team = 'refund-desk')\`, 그다음 grant 를 넣고, 다른 모임의 approve 를 지워요.`,
        check: [
          {
            sql: `SELECT who FROM (${CAN}) c WHERE action = 'approve' ORDER BY who`,
            rows: P.filter((p) => can(p).has('approve') && !used.includes(p))
              .sort()
              .map((u) => [u]),
          },
        ],
        solve: [
          sql(
            `INSERT INTO black_perm_member SELECT 'approve-desk', who FROM (${CAN}) c WHERE action = 'approve' AND who NOT IN (SELECT who FROM black_perm_member WHERE team = 'refund-desk')`,
          ),
          sql("INSERT INTO black_perm_grant VALUES ('approve-desk', 'approve')"),
          sql("DELETE FROM black_perm_grant WHERE action = 'approve' AND team <> 'approve-desk'"),
        ],
        note: `혼자서 환불하고 승인까지 되던 사람이 ${both.length}명이었어요. 이제 0명이에요.`,
      },
      writeDoc(
        'RIGHTS.md: "주기: ", "급할 때: ", "나갈 때: " 세 줄 (빼는 주기 · 급히 필요할 때 · 옮기거나 떠날 때)',
        'RIGHTS.md',
        [
          '주기: 석 달마다 안 쓴 권한을 빼요',
          '급할 때: 두 사람이 승인하면 하루짜리 권한을 줘요. 저절로 없어져요',
          '나갈 때: 팀을 옮긴 날 옛 모임에서 빼요. 새 모임에 넣는 것과 한 묶음으로',
        ],
        ['주기: ', '급할 때: ', '나갈 때: '],
        '빼기만 하면 사람들이 권한을 숨겨요. 빨리 다시 받는 길을 함께 적어요.',
        '다시 받기가 쉬워야 순순히 내놓아요.',
      ),
      saveWork(
        ['rights.py', 'test_can.py', 'test_risky.py', 'RIGHTS.md'],
        'fix: 쓴 사람만 남긴 권한',
        '계정 하나가 털려도 잃을 것이 작아졌어요.',
      ),
    ],
  }
})
export const moreSenior4: Dealt[] = [hotShard, thousandQueries, whereFrom, backlog, piledRights]
