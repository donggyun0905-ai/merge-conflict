import { DAGS_DIR, runsOf } from '../airflow/state'
import type { Workspace } from '../terminal/workspace'
import { blackMission } from './black/kit'
import type { KitPlace } from './black/kit'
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
} from './black/parts'
import { BS, TODO, heredoc } from './leadBuild1'

/**
 * 시니어 뒤쪽의 다리 업무 여섯 (docs/GAPS_PLAN.md G-16): 시니어's jobs were as small as 주니어's and a 리드's twice
 * as large at once. These grow from one to the other: two tools joined, a function or two from empty, and a
 * result someone else has to rely on. In the shape of the black kit, handed out at 본사.
 */
export const SENIOR_PLACE: KitPlace = { folder: 'senior', service: '맑은 출근길', black: false }
export const seniorDir = (id: string) => `/home/intern/senior/${id}`

// ── 1. DuckDB: 결제 대사 ──

const reconcile = job((pick) => {
  const from = pick(4101, 5201, 6301, 7401)
  const unit = pick(1200, 1500, 900, 1800)
  const [turn, day] = pick([7, '08-11'], [5, '09-08'], [4, '10-13'], [3, '11-10'])
  const [unsent, stray, kept, wrong] = pick(
    [[6, 21], [31], [11, 26], [16]],
    [[3], [31, 32], [8, 23], [15, 27]],
    [[9, 17, 24], [31], [5], [20, 28]],
    [[12], [31, 32, 33], [18, 2], [7]],
  )
  const orders = range(30).map((i) => ({
    id: from + i,
    amount: unit * (2 + ((i * turn) % 6)),
    canceled: i % 10 === 4 || kept!.includes(i),
  }))
  const pg: (string | number)[][] = []
  const put = (id: number, type: string, amount: number) => pg.push([`tx-${pg.length + 1}`, id, type, amount])
  orders.forEach((o, i) => {
    if (unsent!.includes(i)) return
    put(o.id, 'approve', wrong!.includes(i) ? o.amount + 3000 : o.amount)
    if (o.canceled && !kept!.includes(i)) put(o.id, 'cancel', o.amount)
  })
  for (const k of stray!) put(from + k + 60, 'approve', unit * k)
  const diff = [
    ...unsent!.map((i) => [orders[i]!.id, orders[i]!.canceled ? 0 : orders[i]!.amount, 0, 'only_ours'] as const),
    ...stray!.map((k) => [from + k + 60, 0, unit * k, 'only_pg'] as const),
    ...kept!.map((i) => [orders[i]!.id, 0, orders[i]!.amount, 'cancel_missed'] as const),
    ...wrong!.map((i) => [orders[i]!.id, orders[i]!.amount, orders[i]!.amount + 3000, 'amount'] as const),
  ]
    .filter((r) => r[1] !== r[2])
    .sort((a, b) => a[0] - b[0])
  const gap = sum(diff.map((r) => r[1] - r[2]))
  const whys = ['only_ours', 'only_pg', 'cancel_missed', 'amount']
  const count = (w: string) => diff.filter((r) => r[3] === w).length
  const SQL_TODO = `-- ours.csv 와 pg.csv 를 주문 번호로 맞춰 다른 것만 diff.csv (order_id,ours,pg,why) 로, 주문 번호 순
-- ours: 우리 매출 (paid 는 amount, canceled 는 0, 주문이 없으면 0) · pg: 승인의 합 - 취소의 합 (없으면 0)
-- why: only_pg (우리에 없는 주문) · only_ours (PG 에 없는 주문) · cancel_missed (우리는 취소인데 PG 에 돈이 남음) · amount (금액이 다름)
`
  return {
    id: 'senior-reconcile',
    title: '카드사 돈과 우리 매출이 안 맞는다',
    summary:
      '우리 주문 표의 매출과 결제 대행사 (PG) 가 보낸 정산 파일의 합이 다르다. 주문마다 맞춰 보고, 차이를 까닭별로 남김없이 설명한다.',
    rank: 'senior',
    skill: 'DuckDB · SQL · Python',
    chapter: 'data-quality',
    culture: '',
    names: ['match.sql', 'diff.csv', 'explain.py', 'REPORT.md'],
    order: `회계팀이 ${day} 정산을 못 닫고 있다. 우리 숫자와 PG 숫자가 다르다. "얼추 맞다" 는 말은 회계에 없다. 1원까지 까닭을 붙여 와라.`,
    advice:
      '합계만 봐서는 못 찾아요. 주문 번호로 양쪽을 맞춰요. 한쪽에만 있는 주문도 남아야 하니 FULL JOIN 이에요. 마지막에는 까닭별 금액을 더해서 처음 차이와 같은지 꼭 확인하고요.',
    done: [
      '1원까지 맞았다. 회계팀이 오늘 닫는다. 다음 달부터 이걸 매일 돌려라.',
      '이 일을 대사 (reconciliation) 라고 해요. 돈을 다루는 회사의 데이터 팀은 어디나 하고 있어요.',
    ],
    files: {
      ...ANSWERS,
      'ours.csv': csv(
        'order_id,status,amount',
        orders.map((o) => [o.id, o.canceled ? 'canceled' : 'paid', o.amount]),
      ),
      'pg.csv': csv('tx,order_id,type,amount', pg),
      'test_explain.py': `"""explain.py 테스트. 실행: python3 test_explain.py (테스트는 고치지 마세요)"""
from explain import explain


def row(why, ours, pg):
    return {'order_id': '1', 'ours': str(ours), 'pg': str(pg), 'why': why}


assert explain([], 0) == []
rows = [row('amount', 100, 130), row('only_pg', 0, 500), row('amount', 200, 210), row('only_ours', 90, 0)]
assert explain(rows, -450) == [('only_pg', 1, -500), ('only_ours', 1, 90), ('amount', 2, -40)], '금액이 큰 까닭부터 (부호는 빼고)'
try:
    explain(rows, -451)
except ValueError as e:
    assert '-1' in str(e), f'설명 안 된 금액을 말해 줘요: {e}'
else:
    raise AssertionError('까닭의 합이 전체 차이와 다르면 ValueError')
print('OK — explain')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': '*.csv\nanswers/\n__pycache__/\n',
        'match.sql': SQL_TODO,
        'explain.py': `"""diff.csv 를 까닭별로 모은다. 실행: python3 explain.py <전체 차이>"""
import csv
import sys


def explain(rows, gap):
    """[(까닭, 건수, ours - pg 의 합)], 금액 (절댓값) 이 큰 것부터. 합이 gap 과 다르면 설명 안 된 금액으로 ValueError."""
${TODO}

if __name__ == '__main__':
    for why, n, amount in explain(list(csv.DictReader(open('diff.csv', encoding='utf-8'))), int(sys.argv[1])):
        print(why, n, amount)
`,
      }),
    ],
    steps: [
      lookUp(
        '전체 차이: 우리 매출 (paid 만) - PG 금액 (승인 - 취소)',
        'gap.txt',
        [gap],
        {
          sh: [
            `duckdb -c "SELECT (SELECT sum(amount) FROM read_csv('ours.csv') WHERE status = 'paid') - (SELECT sum(CASE WHEN type = 'cancel' THEN -amount ELSE amount END) FROM read_csv('pg.csv')) AS gap"`,
          ],
        },
        '더하고 빼서 서로 지워진 차이도 있다. 이 숫자 하나로는 몇 건이 틀렸는지 알 수 없다.',
      ),
      {
        label: 'match.sql 을 써서 주문마다 맞추고, 다른 것만 까닭과 함께 diff.csv 로',
        hint: "⟦pg 는 주문마다 먼저 더하고 (`GROUP BY order_id`), `FROM o FULL JOIN p USING (order_id) WHERE coalesce(ours, 0) <> coalesce(pg, 0)`. 까닭은 `CASE WHEN o.order_id IS NULL THEN 'only_pg' …`¦PG 는 주문마다 먼저 더한 다음, 한쪽에만 있어도 남는 JOIN 으로 붙여요. 까닭은 `CASE` 로⟧. `COPY (…) TO 'diff.csv' (HEADER);` 로 감싸고 `cat match.sql | duckdb`",
        check: [
          {
            file: 'diff.csv',
            equals: csv(
              'order_id,ours,pg,why',
              diff.map((r) => [...r]),
            ),
          },
        ],
        solve: [
          edit(
            'match.sql',
            SQL_TODO,
            `COPY (
  WITH o AS (
    SELECT order_id, status, CASE WHEN status = 'paid' THEN amount ELSE 0 END AS ours FROM read_csv('ours.csv')
  ), p AS (
    SELECT order_id, sum(CASE WHEN type = 'cancel' THEN -amount ELSE amount END) AS pg FROM read_csv('pg.csv') GROUP BY order_id
  )
  SELECT order_id, coalesce(ours, 0) AS ours, coalesce(pg, 0) AS pg,
         CASE WHEN o.order_id IS NULL THEN 'only_pg' WHEN p.order_id IS NULL THEN 'only_ours'
              WHEN o.status = 'canceled' THEN 'cancel_missed' ELSE 'amount' END AS why
  FROM o FULL JOIN p USING (order_id)
  WHERE coalesce(ours, 0) <> coalesce(pg, 0)
  ORDER BY order_id
) TO 'diff.csv' (HEADER);
`,
          ),
          sh('cat match.sql | duckdb'),
          sh('cat diff.csv'),
        ],
        note: '취소까지 끝난 주문은 양쪽 다 0 이라 나오지 않는다. PG 파일은 한 주문이 두 줄이라, 먼저 더하지 않고 붙이면 우리 매출이 두 번 세어진다.',
      },
      fixCode(
        '⟦까닭별로 모으고, 합이 전체 차이와 다르면 멈추기¦차이를 얼마나 설명했는지 모른다⟧',
        'explain.py',
        'test_explain.py',
        TODO,
        `    out = {}
    for r in rows:
        n, amount = out.get(r['why'], (0, 0))
        out[r['why']] = (n + 1, amount + int(r['ours']) - int(r['pg']))
    left = gap - sum(amount for _, amount in out.values())
    if left:
        raise ValueError(f'설명 안 된 금액: {left}')
    return sorted(((why, *v) for why, v in out.items()), key=lambda x: -abs(x[2]))
`,
        '까닭을 키로 하는 dict 에 (건수, 금액) 을 더해요. gap 에서 합을 뺀 나머지가 0 이 아니면 `raise ValueError`. 정렬은 `abs`.',
        '"설명 안 된 금액 0원" 이 이 일의 끝이다. 그 줄이 없으면 어디까지 봤는지 아무도 모른다.',
      ),
      writeDoc(
        'REPORT.md 에 회계팀에 보낼 말: 차이 · 까닭 (네 까닭의 건수) · 설명 안 된 금액 · 할 일',
        'REPORT.md',
        [
          `차이: ${gap}원`,
          `까닭: ${whys.map((w) => `${w} ${count(w)}건`).join(', ')}`,
          '설명 안 된 금액: 0원',
          '할 일: 취소가 안 된 주문은 PG 에 취소를 다시 보내고, 우리에 없는 결제는 고객에게 확인',
        ],
        [`차이: ${gap}`, '까닭:', ...whys.map((w) => `${w} ${count(w)}건`), '설명 안 된 금액: 0', '할 일:'],
        `건수는 \`python3 explain.py ${gap}\` 이 말해 줘요. \`only_ours 2건\` 처럼 이름과 건수를 붙여 써요.`,
        '취소가 안 된 주문은 고객 돈이 아직 묶여 있다는 뜻이다. 숫자를 맞추는 일보다 이 돈을 돌려주는 일이 먼저다.',
      ),
      saveWork(
        ['match.sql', 'explain.py', 'REPORT.md'],
        'feat: PG 정산 대사',
        '거래 파일은 넣지 않는다. 내일은 새 파일로 같은 코드를 돌린다.',
      ),
    ],
  }
})

// ── 2. Python · SQL: 바뀐 것만 가져오기 ──

const incremental = job((pick) => {
  const T = 'senior_products'
  const B = 'senior_sync'
  const d = pick('2026-08-', '2026-09-', '2026-10-', '2026-11-')
  const unit = pick(900, 1100, 1300, 700)
  const shift = pick(0, 1, 2, 3)
  const names = ['우산', '물병', '모자', '장갑', '양말', '가방', '수건', '안경', '시계', '지갑', '신발', '목도리']
  type Item = { id: number; name: string; price: number; deleted: boolean; updated_at: string }
  const item = (i: number, price: number, at: string, deleted = false): Item => ({
    id: i + 1,
    name: names[i]!,
    price,
    deleted,
    updated_at: `${d}${at}`,
  })
  const first = range(10).map((i) =>
    item(i, unit * (2 + ((i * 7) % 5)), `${two(3 + Math.min(i, 8))}T0${i === 9 ? 8 : i}:00:00`),
  )
  const last = first.at(-1)!.updated_at
  // The server saved one more in the same second, after the first sync had passed.
  const tied = item(10, unit * 4, last.slice(8))
  const changed = [
    tied,
    item(1 + shift, unit * 9, '14T10:00:00'),
    item(4 + shift, first[4 + shift]!.price, '14T11:30:00', true),
    item(11, unit * 3, '15T09:00:00'),
    item(1 + shift, unit * 8, '15T10:20:00'),
  ]
  const server = [...first, ...changed]
  const now = new Map(server.map((x) => [x.id, x]))
  const until = changed.at(-1)!.updated_at
  const TABLE = `SELECT id, name, price, active::text AS active FROM ${T} ORDER BY id`
  const tableOf = (items: Item[]) =>
    items.sort((a, b) => a.id - b.id).map((x) => [String(x.id), x.name, String(x.price), String(!x.deleted)])
  const json = (items: Item[]) => items.map((x) => JSON.stringify(x)).join('\n') + '\n'
  const same = async (ws: Workspace, want: string[][]) => {
    const rows = await ws.db.query<Record<string, unknown>>(TABLE).catch(() => [])
    return JSON.stringify(rows.map((r) => [r.id, r.name, r.price, r.active].map(String))) === JSON.stringify(want)
  }
  const RUN = (n: number) => `python3 sync.py server-${n}.jsonl > load.sql`
  const SINCE = `psql -At -c "SELECT until FROM ${B}" > since.txt`
  return {
    id: 'senior-incremental',
    title: '전체를 매일 받지 말고, 바뀐 것만',
    summary:
      '제휴사 상품 API 에서 매일 전체를 다시 받느라 두 시간이 걸린다. 어디까지 받았는지 적어 두고, 그 뒤로 바뀐 것만 받아 합친다. 중간에 죽어도 빠지는 것이 없어야 한다.',
    rank: 'senior',
    skill: 'Python · SQL · API',
    chapter: 'backfill',
    culture: '',
    names: ['sync.py', T, B, 'since.txt'],
    order:
      '제휴사가 화났다. 우리가 매일 상품 전체를 긁어 간다고. 바뀐 것만 가져와라. 그렇다고 하나라도 빠뜨리면 그 상품은 영영 옛날 가격이다.',
    advice:
      '"어디까지 받았나" 를 표에 한 줄로 둬요 (북마크). 두 가지만 조심해요. 같은 시각에 바뀐 것이 더 있을 수 있으니 그 시각도 다시 받고, 북마크는 자료와 한 트랜잭션에서 같이 옮겨요.',
    done: [
      '두 시간이 3초가 됐다. 제휴사에서 고맙다고 한다. 우리한테 그런 말 처음 한다.',
      '증분 적재 (incremental load) 는 데이터 엔지니어의 기본기예요. "같은 시각에 두 건이면요?" 라는 꼬리질문까지 오늘 답을 가졌어요.',
    ],
    files: {
      ...ANSWERS,
      'server-1.jsonl': json(first),
      'server-2.jsonl': json(server),
      'api.py': `"""제휴사 상품 API 흉내. fetch(since, cursor) 는 since 와 같거나 뒤에 바뀐 것을 바뀐 순서로 4개씩."""
import json


def connect(path):
    rows = [json.loads(line) for line in open(path, encoding='utf-8')]

    def fetch(since, cursor):
        found = [r for r in rows if r['updated_at'] >= since]
        at = int(cursor or 0)
        return {'items': found[at:at + 4], 'next': str(at + 4) if at + 4 < len(found) else None}

    return fetch
`,
      'test_sync.py': `"""sync.py 의 pull 테스트. 실행: python3 test_sync.py (테스트는 고치지 마세요)"""
from sync import pull

asked = []


def fetch(since, cursor):
    asked.append((since, cursor))
    return {None: {'items': [1, 2], 'next': 'b'}, 'b': {'items': [], 'next': 'c'}, 'c': {'items': [3], 'next': None}}[cursor]


assert pull(fetch, '2026-01-01') == [1, 2, 3], '빈 쪽이 끼어도 next 가 있으면 계속'
assert asked == [('2026-01-01', None), ('2026-01-01', 'b'), ('2026-01-01', 'c')], asked
print('OK — pull')
`,
      'test_load.py': `"""sync.py 의 load 테스트. 실행: python3 test_load.py (테스트는 고치지 마세요)"""
from sync import load


def item(id, at, price=100, deleted=False, name='우산'):
    return {'id': id, 'name': name, 'price': price, 'deleted': deleted, 'updated_at': at}


assert load([]) == [], '받은 것이 없으면 북마크도 그대로'
out = load([item(1, '2026-01-02'), item(2, '2026-01-05', deleted=True), item(3, '2026-01-03', name="아이's")])
assert out[0] == 'BEGIN;' and out[-1] == 'COMMIT;', '자료와 북마크를 한 트랜잭션으로'
assert len(out) == 6
assert out[1].startswith("INSERT INTO ${T} (id, name, price, active, updated_at) VALUES (1, '우산', 100, true, '2026-01-02')"), out[1]
assert ' false, ' in out[2], '지운 상품은 active 를 false 로'
assert "'아이''s'" in out[3], '이름 속 따옴표는 두 번'
for line in out[1:4]:
    assert 'ON CONFLICT (id) DO UPDATE' in line and 'EXCLUDED.price' in line and 'EXCLUDED.active' in line, line
assert out[4] == "UPDATE ${B} SET until = '2026-01-05';", '가장 늦은 updated_at 까지'
print('OK — load')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': '*.jsonl\n*.sql\nsince.txt\nanswers/\n__pycache__/\n',
        'sync.py': `"""since.txt 뒤로 바뀐 상품을 받아 DB 문장으로. 실행: python3 sync.py server-1.jsonl > load.sql"""
import sys

from api import connect


def pull(fetch, since):
    """fetch(since, cursor) 를 next 가 없을 때까지 불러 모든 items. 처음 cursor 는 None."""
${TODO}

def load(items):
    """SQL 문장 목록: BEGIN, 상품마다 넣거나 덮어쓰기, 북마크 (${B}.until) 옮기기, COMMIT. 없으면 []."""
${TODO}

if __name__ == '__main__':
    since = open('since.txt', encoding='utf-8').read().strip()
    print('\\n'.join(load(pull(connect(sys.argv[1]), since))))
`,
      }),
      { sql: `DROP TABLE IF EXISTS ${T}, ${B}` },
    ],
    steps: [
      fixCode(
        '⟦마지막 쪽까지 모두 받기¦상품이 여러 쪽에 나뉘어 온다⟧',
        'sync.py',
        'test_sync.py',
        `처음 cursor 는 None."""
${TODO}`,
        `처음 cursor 는 None."""
    items, cursor = [], None
    while True:
        page = fetch(since, cursor)
        items += page['items']
        cursor = page['next']
        if cursor is None:
            return items
`,
        '`pull` 은 `while True` 로 돌며 items 를 더하고, next 가 None 이면 끝. 쪽이 비었는지로 끝을 정하지 않아요.',
        '끝을 정하는 것은 next 뿐이다. "빈 쪽이면 끝" 으로 짜면 중간에 빈 쪽이 하나 왔을 때 나머지를 조용히 잃는다.',
      ),
      fixCode(
        '⟦덮어쓰기와 북마크를 한 트랜잭션으로¦받은 것을 DB 에 어떻게 넣을지 없다⟧',
        'sync.py',
        'test_load.py',
        `없으면 []."""
${TODO}`,
        `없으면 []."""
    if not items:
        return []
    out = ['BEGIN;']
    for x in items:
        name = x['name'].replace("'", "''")
        active = str(not x['deleted']).lower()
        out.append(
            "INSERT INTO ${T} (id, name, price, active, updated_at) "
            f"VALUES ({x['id']}, '{name}', {x['price']}, {active}, '{x['updated_at']}') "
            "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, price = EXCLUDED.price, "
            "active = EXCLUDED.active, updated_at = EXCLUDED.updated_at;"
        )
    until = max(x['updated_at'] for x in items)
    return out + [f"UPDATE ${B} SET until = '{until}';", 'COMMIT;']
`,
        `\`load\` 는 ⟦\`ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price, …\` 와 마지막에 \`UPDATE ${B} SET until = '가장 늦은 updated_at';\`¦이미 있는 상품은 새 값으로 덮고, 끝에 북마크를 옮겨요⟧. BEGIN 과 COMMIT 사이에 다 넣고요.`,
        '자료를 넣고 죽으면 북마크도 옛날 그대로다. 다시 돌리면 같은 것을 또 받지만, 덮어쓰기라 결과는 같다. 빠지는 것보다 두 번이 낫다.',
      ),
      {
        label: `표 ${T} (id 가 기본 키, name, price, active, updated_at) 와 ${B} (until 한 줄, 처음은 1970-01-01) 를 만들고 첫 번째로 받기 (server-1.jsonl)`,
        hint: `\`CREATE TABLE ${T} (id integer PRIMARY KEY, name text, price integer, active boolean, updated_at text)\`, \`CREATE TABLE ${B} (until text)\`, \`INSERT INTO ${B} VALUES ('1970-01-01')\`. 터미널에서 \`${SINCE}\`, \`${RUN(1)}\`, \`psql -f load.sql\``,
        check: [
          {
            state: async (ws) => (await same(ws, tableOf([...first]))) || (await same(ws, tableOf([...now.values()]))),
          },
          {
            state: async (ws) =>
              [last, until].includes(
                String(
                  (await ws.db.query<{ until: string }>(`SELECT until FROM ${B}`).catch(() => []))[0]?.until ?? '',
                ),
              ),
          },
        ],
        solve: [
          sql(
            `CREATE TABLE ${T} (id integer PRIMARY KEY, name text, price integer, active boolean, updated_at text); CREATE TABLE ${B} (until text); INSERT INTO ${B} VALUES ('1970-01-01')`,
          ),
          sh(SINCE),
          sh(RUN(1)),
          sh('psql -f load.sql'),
          sql(TABLE),
        ],
        note: '처음에는 전체를 받는 것과 같다. 북마크를 아주 옛날로 두면 첫 적재와 매일의 적재가 같은 코드가 된다.',
      },
      {
        label: '며칠 뒤 (server-2.jsonl): 북마크부터 다시 읽어 바뀐 것만 받아 합치기',
        hint: `앞과 같은 세 줄: \`${SINCE}\`, \`${RUN(2)}\`, \`psql -f load.sql\``,
        check: [
          { sql: TABLE, rows: tableOf([...now.values()]) },
          { sql: `SELECT until FROM ${B}`, rows: [[until]] },
          { file: 'since.txt', contains: last },
          { file: 'load.sql', contains: `(${tied.id}, '${tied.name}'` },
        ],
        solve: [sh(SINCE), sh(RUN(2)), sh('cat load.sql'), sh('psql -f load.sql'), sql(TABLE)],
        note: `${tied.name} 는 지난번 마지막 상품과 같은 초에 바뀌었다. "북마크보다 뒤" 만 받았다면 이 상품은 영영 오지 않았다.`,
      },
      lookUp(
        `두 번째에 받은 상품 문장 (INSERT) 의 수`,
        'second.txt',
        [changed.length + 1],
        { sh: ['grep -c INSERT load.sql'] },
        `전체는 ${server.length}건이 아니라 이만큼만 받았다. 지난번 마지막 한 건은 일부러 다시 받은 것이다.`,
      ),
      saveWork(
        ['sync.py'],
        'feat: 상품 증분 적재',
        'since.txt 와 load.sql 은 넣지 않는다. 어디까지 받았는지는 DB 만 안다. 두 곳에 두면 언젠가 다르다.',
      ),
    ],
  }
})

// ── 3. Kafka · Python: 못 읽는 메시지 격리함 ──

const deadLetter = job((pick) => {
  const TOPIC = 'senior-orders'
  const DLQ = 'senior-orders-dlq'
  const GROUP = 'senior-order-saver'
  const T = 'senior_orders'
  const from = pick(301, 501, 701, 901)
  const unit = pick(1200, 1500, 1700, 1100)
  const [comma, broken, minus] = pick([7, 15, 21], [5, 12, 23], [9, 18, 20], [4, 13, 19])
  const good = (i: number) => ({ order: `s-${from + i}`, amount: unit * (1 + ((i * 5) % 7)) })
  const wonText = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/g, ',')}원`
  const late = [comma, comma + 6].map((i) => ({ i, amount: unit * (10 + i) }))
  const lines = range(26).map((i) => {
    const l = late.find((x) => x.i === i)
    if (l) return JSON.stringify({ order: good(i).order, amount: wonText(l.amount) })
    if (i === broken) return `{"order": "${good(i).order}", "amount": 12`
    if (i === minus) return JSON.stringify({ order: good(i).order, amount: -unit })
    return JSON.stringify(good(i))
  })
  const okay = range(26).filter((i) => i !== broken && i !== minus && !late.some((l) => l.i === i))
  const rowsOf = (more: boolean) =>
    range(26)
      .flatMap((i) => {
        const l = late.find((x) => x.i === i)
        if (l) return more ? [[good(i).order, String(l.amount)]] : []
        return okay.includes(i) ? [[good(i).order, String(good(i).amount)]] : []
      })
      .sort((a, b) => (a[0]! < b[0]! ? -1 : 1))
  const READ = `kafka-console-consumer.sh ${BS} --topic ${TOPIC} --partition 0 --offset`
  const TABLE = `SELECT order_id, amount FROM ${T} ORDER BY order_id`
  const poison = lines[comma]!
  return {
    id: 'senior-dead-letter',
    title: '메시지 하나에 멈춘 줄',
    summary:
      '주문 저장이 새벽부터 멈췄다. 못 읽는 메시지 하나에서 죽고, 켜면 또 거기서 죽는다. 못 읽는 것은 까닭과 함께 옆으로 빼고 나머지는 흘려보낸 다음, 고칠 수 있는 것은 고쳐 되돌린다.',
    rank: 'senior',
    skill: 'Kafka · Python · SQL',
    chapter: 'event-consumer-lag',
    culture: '',
    names: [TOPIC, DLQ, T, 'worker.py', 'repair.py'],
    order: `새벽 4시부터 주문이 하나도 안 쌓인다. 재시작을 여섯 번 했는데 여섯 번 다 같은 자리에서 죽었다. 그 메시지를 버리지는 마라. 그것도 고객 주문이다.`,
    advice:
      '하나 때문에 모두가 기다리면 안 되고, 그렇다고 조용히 버려도 안 돼요. 못 읽는 것만 다른 토픽 (DLQ, 격리함) 에 원문 그대로 까닭을 붙여 옮겨요. 그다음에 천천히 하나씩 고치면 돼요.',
    done: [
      '줄이 다시 흐른다. 버린 주문은 없고, 못 고친 두 건은 까닭이 적혀 있다. 이러면 된다.',
      '"처리 못 하는 메시지가 오면요?" 는 Kafka 면접의 단골 질문이에요. DLQ 와 재처리까지 말하면 돼요.',
    ],
    files: {
      ...ANSWERS,
      'test_worker.py': `"""worker.py 테스트. 실행: python3 test_worker.py (테스트는 고치지 마세요)"""
from worker import sort_out

good, dead = sort_out(['{"order": "a", "amount": 100}', '{"order": "b"', '{"order": "c", "amount": "1,000원"}',
                       '{"order": "d", "amount": -5}', '{"amount": 5}', '[1]', '{"order": "e", "amount": 7}'])
assert good == [('a', 100), ('e', 7)], '못 읽는 것 뒤의 멀쩡한 주문도 처리해요'
assert [d['why'] for d in dead] == ['not_json', 'bad_amount', 'bad_amount', 'no_order', 'no_order'], [d['why'] for d in dead]
assert dead[0]['raw'] == '{"order": "b"', '원문은 한 글자도 바꾸지 않아요'
assert sort_out(['{"order": "a", "amount": true}'])[0] == [], 'true 는 금액이 아니에요'
print('OK — worker')
`,
      'test_repair.py': `"""repair.py 테스트. 실행: python3 test_repair.py (테스트는 고치지 마세요)"""
from repair import repair

assert repair({'why': 'bad_amount', 'raw': '{"order": "a", "amount": "12,000원"}'}) == ('a', 12000)
assert repair({'why': 'bad_amount', 'raw': '{"order": "a", "amount": "700"}'}) == ('a', 700)
assert repair({'why': 'bad_amount', 'raw': '{"order": "a", "amount": -5}'}) is None, '뜻을 모르는 것은 짐작해서 고치지 않아요'
assert repair({'why': 'bad_amount', 'raw': '{"order": "a", "amount": "모름"}'}) is None
assert repair({'why': 'not_json', 'raw': '{"order": "b"'}) is None
print('OK — repair')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': '*.jsonl\n*.sql\nanswers/\n__pycache__/\n',
        'worker.py': `"""in.jsonl 의 주문을 저장할 SQL (ok.sql) 과 못 읽은 것 (dead.jsonl) 으로 나눈다. 실행: python3 worker.py"""
import json


def sort_out(lines):
    """([(order, amount)], [{'why', 'raw'}]). 까닭은 차례대로 하나만:
    not_json (JSON 이 아님) · no_order (주문 번호가 없거나 {…} 가 아님) · bad_amount (0 보다 큰 정수가 아님)"""
${TODO}

def insert(order, amount):
    return f"INSERT INTO ${T} VALUES ('{order}', {amount}) ON CONFLICT (order_id) DO NOTHING;"


if __name__ == '__main__':
    good, dead = sort_out([x for x in open('in.jsonl', encoding='utf-8').read().splitlines() if x])
    with open('ok.sql', 'w', encoding='utf-8') as f:
        f.writelines(insert(*g) + '\\n' for g in good)
    with open('dead.jsonl', 'w', encoding='utf-8') as f:
        f.writelines(json.dumps(d, ensure_ascii=False) + '\\n' for d in dead)
    print('저장', len(good), '격리', len(dead))
`,
        'repair.py': `"""격리한 것 가운데 뜻이 분명한 것만 고친다. 실행: python3 repair.py > fixed.sql"""
import json

from worker import insert


def repair(dead):
    """(order, amount), 고칠 수 없으면 None. '12,000원' 처럼 쉼표와 '원' 이 붙은 글자 금액만 고쳐요."""
${TODO}

if __name__ == '__main__':
    for line in open('dead.jsonl', encoding='utf-8'):
        fixed = repair(json.loads(line))
        if fixed:
            print(insert(*fixed))
`,
      }),
      {
        kafka: {
          topic: TOPIC,
          partitions: 1,
          records: lines.map((value) => ({ key: null, value, partition: 0 })),
          groups: [{ id: GROUP, offsets: [comma] }],
        },
      },
      { sql: `DROP TABLE IF EXISTS ${T}; CREATE TABLE ${T} (order_id text PRIMARY KEY, amount integer NOT NULL)` },
    ],
    steps: [
      {
        label: `그룹 ${GROUP} 이 멈춘 자리의 메시지 (값 그대로) → answers/poison.txt`,
        hint: `\`kafka-consumer-groups.sh ${BS} --describe --group ${GROUP}\` 의 CURRENT-OFFSET 을 보고, 그 자리 한 건만: \`${READ} 자리 --max-messages 1\``,
        check: [{ file: 'answers/poison.txt', contains: poison }],
        solve: [
          sh(`kafka-consumer-groups.sh ${BS} --describe --group ${GROUP}`),
          sh(`${READ} ${comma} --max-messages 1 > answers/poison.txt`),
          sh('cat answers/poison.txt'),
        ],
        note: '금액이 글자로 왔다. 제휴사 하나가 형식을 바꿨다. 재시작은 같은 자리에서 다시 시작하는 것이라 백 번 해도 같다.',
      },
      fixCode(
        '⟦읽을 수 있는 것과 없는 것 나누기¦하나가 이상하면 모두 멈춘다⟧',
        'worker.py',
        'test_worker.py',
        TODO,
        `    good, dead = [], []
    for raw in lines:
        try:
            x = json.loads(raw)
        except ValueError:
            dead.append({'why': 'not_json', 'raw': raw})
            continue
        if not isinstance(x, dict) or not x.get('order'):
            dead.append({'why': 'no_order', 'raw': raw})
        elif type(x.get('amount')) is not int or x['amount'] <= 0:
            dead.append({'why': 'bad_amount', 'raw': raw})
        else:
            good.append((x['order'], x['amount']))
    return good, dead
`,
        '`json.loads` 를 `try` 로 감싸고, 못 읽으면 까닭과 원문을 dead 에 넣고 `continue`. `type(x) is int` 는 true 와 글자를 걸러요.',
        '예외를 넓게 잡고 넘어가면 우리 코드의 버그까지 격리함으로 들어간다. 까닭을 정해 놓고 그것만 옮긴다.',
      ),
      {
        label: `토픽 ${DLQ} 를 14일 보관 (retention.ms=1209600000) 으로 만들고, 멈춘 자리부터 끝까지 읽어 나눈 뒤 못 읽은 것은 ${DLQ} 로, 나머지는 표 ${T} 로`,
        hint: `앞의 주문도 표에 없으니 \`--from-beginning\` 으로 다 읽어도 돼요: \`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 > in.jsonl\`, \`python3 worker.py\`, \`kafka-topics.sh ${BS} --create --topic ${DLQ} --partitions 1 --config retention.ms=1209600000\`, \`cat dead.jsonl | kafka-console-producer.sh ${BS} --topic ${DLQ}\`, \`psql -f ok.sql\``,
        check: [
          { kafka: { topic: DLQ, config: 'retention.ms', value: '1209600000' } },
          { kafka: { topic: DLQ, contains: 'not_json' } },
          { kafka: { topic: DLQ, contains: 'bad_amount' } },
          {
            state: async (ws) => {
              const rows = await ws.db.query<{ order_id: string; amount: number }>(TABLE).catch(() => [])
              const got = JSON.stringify(rows.map((r) => [r.order_id, String(r.amount)]))
              return [false, true].some((more) => got === JSON.stringify(rowsOf(more)))
            },
          },
        ],
        solve: [
          sh(`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 > in.jsonl`),
          sh('python3 worker.py'),
          sh(`kafka-topics.sh ${BS} --create --topic ${DLQ} --partitions 1 --config retention.ms=1209600000`),
          sh(`cat dead.jsonl | kafka-console-producer.sh ${BS} --topic ${DLQ}`),
          sh('psql -f ok.sql'),
        ],
        note: '격리함은 본 토픽보다 오래 둔다. 금요일 밤에 들어간 것을 다음 주에 고칠 수 있어야 한다.',
      },
      fixCode(
        '⟦뜻이 분명한 금액만 되살리기¦격리함에 쌓이기만 한다⟧',
        'repair.py',
        'test_repair.py',
        TODO,
        `    if dead['why'] != 'bad_amount':
        return None
    x = json.loads(dead['raw'])
    text = str(x['amount']).replace(',', '').removesuffix('원')
    return (x['order'], int(text)) if text.isdigit() else None
`,
        "쉼표와 '원' 을 떼고 `isdigit()` 이면 숫자로. 나머지는 None.",
        '-1200 이 환불인지 오타인지 우리는 모른다. 짐작으로 고친 돈은 나중에 아무도 설명하지 못한다.',
      ),
      {
        label: `고친 주문을 표 ${T} 에 넣기 (python3 repair.py > fixed.sql)`,
        hint: '`python3 repair.py > fixed.sql` 다음 `psql -f fixed.sql`. 두 번 돌려도 괜찮은지 `insert` 를 봐요.',
        check: [{ sql: TABLE, rows: rowsOf(true) }],
        solve: [
          sh('python3 repair.py > fixed.sql'),
          sh('psql -f fixed.sql'),
          sql(`SELECT count(*), sum(amount) FROM ${T}`),
        ],
        note: 'ON CONFLICT DO NOTHING 이라 몇 번을 다시 넣어도 한 주문은 한 줄이다. 재처리는 늘 두 번 돌 수 있다고 보고 만든다.',
      },
      writeDoc(
        'RUNBOOK.md 에 다음 사람이 볼 것: 증상 · 확인 · 조치 · 남은 것 (못 고친 주문 번호 둘)',
        'RUNBOOK.md',
        [
          '증상: 랙이 늘고, 재시작해도 같은 자리에서 죽는다',
          `확인: kafka-consumer-groups.sh 로 멈춘 자리를 보고 그 메시지를 읽는다`,
          `조치: worker.py 로 나눠 ${DLQ} 로 옮기고, repair.py 로 고칠 수 있는 것만 되돌린다`,
          `남은 것: ${good(broken).order} (깨진 JSON), ${good(minus).order} (금액이 음수)`,
        ],
        ['증상:', '확인:', '조치:', '남은 것:', good(broken).order, good(minus).order],
        '네 줄. 못 고친 것은 dead.jsonl 에서 repair 가 None 을 준 둘이에요.',
        '격리함을 만들고 아무도 안 보면 조용히 버리는 것과 같다. 남은 것의 이름을 적어 둔다.',
      ),
      saveWork(
        ['worker.py', 'repair.py', 'RUNBOOK.md'],
        'feat: 못 읽는 주문 격리와 재처리',
        '이제 이상한 메시지 하나는 사고가 아니라 할 일 목록의 한 줄이다.',
      ),
    ],
  }
})

// ── 4. SQL 윈도: 클릭을 방문으로 ──

const sessions = job((pick) => {
  const T = 'senior_clicks'
  const DAY = pick('2026-08-19', '2026-09-16', '2026-10-21', '2026-11-18')
  const shift = pick(0, 1, 2, 3)
  // One visit: the minute it starts, and what was opened. [minutes since the click before, page]
  const visit = (n: number): [number, string][] => {
    const full: [number, string][] = [
      [0, 'home'],
      [2 + (n % 4), 'item'],
      [6 + (n % 9), 'item'],
      [n % 5 === 0 ? 30 : 4, 'cart'],
      [3, 'pay'],
    ]
    return full.slice(0, 2 + ((n * 3 + shift) % 4))
  }
  const clicks: { user: string; at: number; page: string }[] = []
  range(9).forEach((u) =>
    range(1 + ((u + shift) % 3)).forEach((k) => {
      let at = 540 + u * 7 + k * (95 + u) + shift * 11
      for (const [gap, page] of visit(u * 3 + k)) {
        at += gap
        clicks.push({ user: `u${u + 1}`, at, page })
      }
    }),
  )
  const stamp = (m: number) => `${DAY} ${two(Math.floor(m / 60))}:${two(m % 60)}:00`
  type Visit = { user: string; n: number; from: number; to: number; pages: string[] }
  const all: Visit[] = []
  for (const user of [...new Set(clicks.map((c) => c.user))]) {
    let n = 0
    let last = -Infinity
    for (const c of clicks.filter((x) => x.user === user).sort((a, b) => a.at - b.at)) {
      if (c.at - last > 30) all.push({ user, n: ++n, from: c.at, to: c.at, pages: [] })
      const v = all.at(-1)!
      v.to = last = c.at
      v.pages.push(c.page)
    }
  }
  const shuffled = [...clicks].map((c, i) => ({ c, k: (i * 17 + shift * 5) % 101 })).sort((a, b) => a.k - b.k)
  const reached = (p: string) => all.filter((v) => v.pages.includes(p)).length
  const FUNNEL = ['item', 'cart', 'pay']
  const drop = [
    ['item → cart', reached('cart') / reached('item')],
    ['cart → pay', reached('pay') / reached('cart')],
  ] as [string, number][]
  const worst = [...drop].sort((a, b) => a[1] - b[1])[0]!
  const STEP1 = `-- 1. senior_visit_clicks (user_id, at, page, visit): 30분 넘게 쉬면 새 방문. visit 은 사람마다 1부터
`
  const STEP2 = `-- 2. senior_visits (user_id, visit, started, minutes, clicks, paid): 방문 하나가 한 줄
`
  const STEP3 = `-- 3. senior_funnel (page, visits): item · cart · pay 를 한 번이라도 연 방문의 수
`
  return {
    id: 'senior-sessions',
    title: '클릭 더미에서 방문을 찾아라',
    summary:
      '클릭 기록은 있는데 "사람들이 어디서 나가는가" 에 답하지 못한다. 클릭을 방문 (세션) 으로 묶고, 방문이 상품에서 결제까지 얼마나 이어지는지 단계별로 센다.',
    rank: 'senior',
    skill: 'SQL · 윈도 함수 · 데이터 모델링',
    chapter: 'dw-modeling',
    culture: '',
    names: ['visits.sql', 'senior_visit_clicks', 'senior_visits', 'senior_funnel'],
    order:
      '기획팀이 결제 화면을 새로 만들겠다고 한다. 정말 거기서 나가는지부터 봐라. 클릭 수 말고 방문으로 세라. 한 사람이 백 번 누른 것은 백 명이 아니다.',
    advice:
      '30분 넘게 쉬었다가 온 클릭은 새 방문으로 봐요. `lag` 로 바로 앞 클릭의 시각을 보고, 새 방문이면 1, 아니면 0 을 매겨 차례로 더하면 방문 번호가 돼요. 한 번에 다 쓰지 말고 뷰를 세 겹으로 쌓아요.',
    done: [
      '결제 화면을 고칠지 말지, 이제 숫자를 놓고 이야기한다. 석 달짜리 일을 하루가 정했다.',
      '세션 묶기는 SQL 면접에서 가장 자주 나오는 윈도 함수 문제예요. "1과 0을 매겨 더한다" 만 기억하면 돼요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('chore: 뼈대', { '.gitignore': 'answers/\n', 'visits.sql': [STEP1, STEP2, STEP3].join('\n') }),
      {
        sql: `DROP VIEW IF EXISTS senior_funnel, senior_visits, senior_visit_clicks; DROP TABLE IF EXISTS ${T};
CREATE TABLE ${T} (user_id text, at timestamp, page text);
INSERT INTO ${T} VALUES ${values(shuffled.map(({ c }) => [c.user, stamp(c.at), c.page]))}`,
      },
    ],
    steps: [
      lookUp(
        '같은 사람의 앞 클릭에서 30분이 넘게 지나 온 클릭의 수 (딱 30분은 아니에요)',
        'gaps.txt',
        [all.length - new Set(clicks.map((c) => c.user)).size],
        {
          sql: `SELECT count(*) AS n FROM (SELECT at - lag(at) OVER (PARTITION BY user_id ORDER BY at) AS rest FROM ${T}) t WHERE rest > interval '30 minutes'`,
        },
        '이 수에 사람 수를 더하면 방문의 수다. 뷰를 만든 뒤 맞는지 견줄 숫자를 먼저 손에 쥔다.',
      ),
      {
        label:
          'visits.sql 의 1번: 클릭마다 방문 번호를 붙인 뷰 senior_visit_clicks (user_id, at, page, visit) → psql -f visits.sql',
        hint: "안쪽에서 ⟦`CASE WHEN at - lag(at) OVER (PARTITION BY user_id ORDER BY at) <= interval '30 minutes' THEN 0 ELSE 1 END AS fresh`¦앞 클릭과의 사이를 `lag` 로 보고 새 방문이면 1, 아니면 0⟧, 바깥에서 `sum(fresh) OVER (PARTITION BY user_id ORDER BY at) AS visit`. `CREATE OR REPLACE VIEW`",
        check: [
          {
            sql: 'SELECT user_id, max(visit)::text AS visits, count(*)::text AS clicks FROM senior_visit_clicks GROUP BY user_id ORDER BY user_id',
            rows: [...new Set(clicks.map((c) => c.user))]
              .sort()
              .map((u) => [
                u,
                String(all.filter((v) => v.user === u).length),
                String(clicks.filter((c) => c.user === u).length),
              ]),
          },
        ],
        solve: [
          edit(
            'visits.sql',
            STEP1,
            `${STEP1}CREATE OR REPLACE VIEW senior_visit_clicks AS
SELECT user_id, at, page, sum(fresh) OVER (PARTITION BY user_id ORDER BY at) AS visit
FROM (
  SELECT user_id, at, page,
         CASE WHEN at - lag(at) OVER (PARTITION BY user_id ORDER BY at) <= interval '30 minutes' THEN 0 ELSE 1 END AS fresh
  FROM ${T}
) t;
`,
          ),
          sh('psql -f visits.sql'),
          sql("SELECT * FROM senior_visit_clicks WHERE user_id IN ('u1', 'u2') ORDER BY user_id, at"),
        ],
        note: '사람의 첫 클릭은 lag 가 비어서 (NULL) ELSE 로 간다. 그래서 따로 챙기지 않아도 1번 방문이 된다.',
      },
      {
        label:
          'visits.sql 의 2번: 방문 하나가 한 줄인 뷰 senior_visits (user_id, visit, started, minutes 정수, clicks, paid 참거짓)',
        hint: "`GROUP BY user_id, visit`. ⟦`min(at) AS started`, `(extract(epoch FROM max(at) - min(at)) / 60)::int AS minutes`, `count(*) AS clicks`, `bool_or(page = 'pay') AS paid`¦시작은 가장 이른 시각, 길이는 마지막과 처음의 차이 (`extract(epoch FROM …)` 는 초), 결제는 `bool_or`⟧",
        check: [
          {
            sql: `SELECT user_id, visit::text AS v, to_char(started, 'HH24:MI') AS s, minutes::text AS m, clicks::text AS c, paid::text AS p FROM senior_visits ORDER BY user_id, visit`,
            rows: [...all]
              .sort((a, b) => (a.user === b.user ? a.n - b.n : a.user < b.user ? -1 : 1))
              .map((v) => [
                v.user,
                String(v.n),
                stamp(v.from).slice(11, 16),
                String(v.to - v.from),
                String(v.pages.length),
                String(v.pages.includes('pay')),
              ]),
          },
        ],
        solve: [
          edit(
            'visits.sql',
            STEP2,
            `${STEP2}CREATE OR REPLACE VIEW senior_visits AS
SELECT user_id, visit, min(at) AS started,
       (extract(epoch FROM max(at) - min(at)) / 60)::int AS minutes,
       count(*) AS clicks, bool_or(page = 'pay') AS paid
FROM senior_visit_clicks
GROUP BY user_id, visit;
`,
          ),
          sh('psql -f visits.sql'),
          sql('SELECT * FROM senior_visits ORDER BY user_id, visit'),
        ],
        note: `클릭 ${clicks.length}개가 방문 ${all.length}개가 됐다. 이제부터 묻는 것은 모두 방문을 센다.`,
      },
      {
        label: 'visits.sql 의 3번: 뷰 senior_funnel (page, visits), item · cart · pay 마다 그 화면을 연 방문의 수',
        hint: "`count(DISTINCT (user_id, visit))` 를 `WHERE page IN ('item', 'cart', 'pay') GROUP BY page`. 한 방문에서 상품을 두 번 봐도 한 번이에요.",
        check: [
          {
            sql: 'SELECT page, visits::text AS n FROM senior_funnel ORDER BY page',
            rows: [...FUNNEL].sort().map((p) => [p, String(reached(p))]),
          },
        ],
        solve: [
          edit(
            'visits.sql',
            STEP3,
            `${STEP3}CREATE OR REPLACE VIEW senior_funnel AS
SELECT page, count(DISTINCT (user_id, visit)) AS visits
FROM senior_visit_clicks
WHERE page IN ('item', 'cart', 'pay')
GROUP BY page;
`,
          ),
          sh('psql -f visits.sql'),
          sql('SELECT * FROM senior_funnel ORDER BY visits DESC'),
        ],
        note: '방문 번호는 사람마다 1부터라서 visit 만 세면 틀린다. 사람과 방문 번호를 묶어야 방문 하나다.',
      },
      writeDoc(
        'REPORT.md 에 기획팀에 줄 답: 방문 수 · 단계 (item · cart · pay 의 방문 수) · 가장 많이 나가는 곳 (item → cart 또는 cart → pay) · 정의',
        'REPORT.md',
        [
          `방문: ${all.length}개 (클릭 ${clicks.length}개)`,
          `단계: ${FUNNEL.map((p) => `${p} ${reached(p)}`).join(', ')}`,
          `가장 많이 나가는 곳: ${worst[0]}`,
          '정의: 30분 넘게 쉬면 새 방문, 한 방문은 화면마다 한 번만 셈',
        ],
        [
          `방문: ${all.length}`,
          '단계:',
          ...FUNNEL.map((p) => `${p} ${reached(p)}`),
          `가장 많이 나가는 곳: ${worst[0]}`,
          '정의:',
        ],
        '이어지는 비율이 더 낮은 쪽이 많이 나가는 곳이에요. `cart ÷ item` 과 `pay ÷ cart` 를 견줘요.',
        '정의를 함께 적는다. 누가 "30분이 아니라 10분이면요?" 라고 물으면 숫자 하나만 바꿔 다시 보여 주면 된다.',
      ),
      saveWork(
        ['visits.sql', 'REPORT.md'],
        'feat: 방문과 단계별 이탈',
        '뷰 세 겹이 파일 하나에 있다. 새 DB 에도 한 번에 만든다.',
      ),
    ],
  }
})

// ── 5. dbt: 초록인데 틀린 매출 ──

const fanOut = job((pick) => {
  const unit = pick(2000, 2500, 1800, 3000)
  const from = pick(201, 401, 601, 801)
  const turn = pick(5, 4, 3, 6)
  const cities = pick(['서울', '부산'], ['대구', '인천'], ['광주', '대전'], ['울산', '수원'])
  const pays = range(24).map((i) => ({
    id: from + i,
    city: cities[(i * turn) % 7 > 3 ? 1 : 0]!,
    amount: unit * (2 + ((i * turn) % 6)),
    day: `2026-10-${two(1 + (i % 6))}`,
  }))
  const twice = pick([2, 9, 17], [5, 11, 20], [3, 8, 14, 21], [6, 13])
  const coupons = pays.flatMap((p, i) =>
    twice.includes(i)
      ? [
          [p.id, 'welcome', 500],
          [p.id, 'rain', 300],
        ]
      : i % 4 === 1
        ? [[p.id, 'welcome', 500]]
        : [],
  ) as [number, string, number][]
  const off = (id: number) => sum(coupons.filter((c) => c[0] === id).map((c) => c[2]))
  const inflated = sum(twice.map((i) => pays[i]!.amount))
  const mart = [...cities].sort().map((c) => {
    const mine = pays.filter((p) => p.city === c)
    return [c, String(mine.length), String(sum(mine.map((p) => p.amount))), String(sum(mine.map((p) => off(p.id))))]
  })
  const FCT = 'models/marts/fct_payments.sql'
  const BAD = `select p.payment_id, p.city, p.paid_on, p.amount, coalesce(c.discount, 0) as discount
from {{ source('shop', 'senior_raw_payments') }} p
left join {{ source('shop', 'senior_raw_coupons') }} c on c.payment_id = p.payment_id
`
  const GOOD = `with coupons as (
    select payment_id, sum(discount) as discount
    from {{ source('shop', 'senior_raw_coupons') }}
    group by payment_id
)
select p.payment_id, p.city, p.paid_on, p.amount, coalesce(c.discount, 0) as discount
from {{ source('shop', 'senior_raw_payments') }} p
left join coupons c on c.payment_id = p.payment_id
`
  const run = (want: RegExp) => ({
    state: async (ws: Workspace, dir: string) => {
      const file = `${dir}/target/run_results.json`
      return (await ws.disk.exists(file)) && want.test(await ws.disk.readText(file))
    },
  })
  return {
    id: 'senior-fan-out',
    title: '테스트는 초록인데 매출이 부풀었다',
    summary:
      '쿠폰 할인을 붙인 다음부터 매출이 조금씩 크게 나온다. 에러도 없고 테스트도 통과한다. 어디서 줄이 불어났는지 찾고, 다시는 조용히 지나가지 못하게 테스트로 막는다.',
    rank: 'senior',
    skill: 'dbt · SQL · 데이터 품질',
    chapter: 'dbt',
    culture: '',
    names: ['fct_payments', 'mart_city_sales', 'models/marts/schema.yml'],
    order:
      '지난주부터 매출이 실제보다 많다. 많이 나온 매출은 아무도 신고하지 않는다. 그래서 더 나쁘다. 찾아서 고치고, 왜 아무 테스트도 안 울렸는지까지 가져와라.',
    advice:
      '한 줄이어야 할 결제가 JOIN 뒤에 두 줄이 된 거예요 (fan-out). 쿠폰을 두 장 쓴 결제가 있으니까요. 고치기 전에 테스트부터 붙여서 빨간불을 보세요. 빨간 적이 없는 테스트는 믿을 수 없어요.',
    done: [
      '매출이 줄었는데 마음은 편하다. 틀린 숫자로 칭찬받는 것보다 낫다.',
      'JOIN 이 줄을 불리는 문제는 현업에서도 정말 흔해요. "붙이기 전에 한 줄로 모은다" 를 몸에 익혀 둬요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 쿠폰 할인 더하기', {
        '.gitignore': 'target/\nanswers/\n',
        'dbt_project.yml': `name: senior_shop
version: '1.0.0'
profile: dativus

models:
  senior_shop:
    marts:
      +materialized: table
`,
        'models/sources.yml': `version: 2

sources:
  - name: shop
    schema: public
    tables:
      - name: senior_raw_payments
      - name: senior_raw_coupons
`,
        [FCT]: BAD,
        'models/marts/schema.yml': `version: 2

models:
  - name: fct_payments
    columns:
      - name: payment_id
        data_tests: [not_null]
`,
      }),
      {
        sql: `DROP TABLE IF EXISTS analytics.mart_city_sales; DROP TABLE IF EXISTS analytics.fct_payments; DROP TABLE IF EXISTS senior_raw_payments, senior_raw_coupons;
CREATE TABLE senior_raw_payments (payment_id integer, city text, amount integer, paid_on date);
INSERT INTO senior_raw_payments VALUES ${values(pays.map((p) => [p.id, p.city, p.amount, p.day]))};
CREATE TABLE senior_raw_coupons (payment_id integer, code text, discount integer);
INSERT INTO senior_raw_coupons VALUES ${values(coupons)}`,
      },
    ],
    steps: [
      lookUp(
        '`dbt run` 으로 만든 analytics.fct_payments 의 매출이 원본 senior_raw_payments 보다 얼마나 큰가',
        'gap.txt',
        [inflated],
        {
          sh: [
            'dbt run',
            'psql -c "SELECT (SELECT sum(amount) FROM analytics.fct_payments) - (SELECT sum(amount) FROM senior_raw_payments) AS gap"',
          ],
        },
        '원본의 합은 언제나 가장 쉬운 기준이다. 모델을 고칠 때마다 이것과 견준다.',
      ),
      {
        label: 'schema.yml 의 payment_id 에 unique 도 붙여 dbt test 가 실패하는 것 보기',
        hint: '`data_tests: [not_null, unique]` 로 바꾸고 `dbt test`. 이번에는 빨간불이 맞아요.',
        check: [
          { file: 'models/marts/schema.yml', contains: 'unique' },
          {
            state: async (ws, dir) => {
              const file = `${dir}/target/run_results.json`
              const text = (await ws.disk.exists(file)) ? await ws.disk.readText(file) : ''
              if (!text.includes('unique_fct_payments_payment_id')) return false
              // Seen red with the old model, or already put right.
              return /"status":\s*"(fail|error)"/.test(text) || !(await ws.disk.readText(`${dir}/${FCT}`)).includes(BAD)
            },
          },
        ],
        solve: [
          edit('models/marts/schema.yml', 'data_tests: [not_null]', 'data_tests: [not_null, unique]'),
          sh('dbt test'),
        ],
        note: 'not_null 은 줄이 두 배가 되어도 초록이다. "결제 하나가 한 줄" 이라는 약속은 unique 만 지킨다.',
      },
      {
        label: `${FCT} 고치기: 쿠폰을 결제마다 한 줄로 모은 다음 붙이기 → dbt build 통과`,
        hint: "⟦`with coupons as (select payment_id, sum(discount) as discount from {{ source('shop', 'senior_raw_coupons') }} group by payment_id)` 를 앞에 두고 그것과 left join¦쿠폰 표를 바로 붙이지 말고, `with` 로 결제마다 할인을 더한 한 줄을 먼저 만들어요⟧. `dbt build`",
        check: [
          {
            sql: 'SELECT count(*) AS n, sum(amount) AS total, sum(discount) AS off FROM analytics.fct_payments',
            rows: [
              [String(pays.length), String(sum(pays.map((p) => p.amount))), String(sum(coupons.map((c) => c[2])))],
            ],
          },
        ],
        solve: [edit(FCT, BAD, GOOD), sh('dbt build')],
        note: 'select distinct 로 지우면 이번에는 맞아 보여도, 할인이 다른 두 줄은 남는다. 불어난 뒤에 지우지 말고 불어나지 않게 붙인다.',
      },
      {
        label:
          'models/marts/mart_city_sales.sql 만들기: city 마다 payments (건수) · amount · discount. schema.yml 에 city 는 not_null · unique, 값은 알려진 도시만 (accepted_values) → dbt build 통과',
        hint: `\`select city, count(*) as payments, sum(amount) as amount, sum(discount) as discount from {{ ref('fct_payments') }} group by city\`. 테스트는 \`- accepted_values:\` 아래 \`values: [${cities.join(', ')}]\``,
        check: [
          {
            sql: 'SELECT city, payments, amount, discount FROM analytics.mart_city_sales ORDER BY city COLLATE "C"',
            rows: mart,
          },
          run(/accepted_values_mart_city_sales_city/),
          run(/unique_mart_city_sales_city/),
          run(/^(?![\s\S]*"status":\s*"(fail|error)")/),
        ],
        solve: [
          ...heredoc(
            'models/marts/mart_city_sales.sql',
            `select city, count(*) as payments, sum(amount) as amount, sum(discount) as discount
from {{ ref('fct_payments') }}
group by city
`,
          ),
          edit(
            'models/marts/schema.yml',
            `        data_tests: [not_null, unique]
`,
            `        data_tests: [not_null, unique]
  - name: mart_city_sales
    columns:
      - name: city
        data_tests:
          - not_null
          - unique
          - accepted_values:
              values: [${cities.join(', ')}]
`,
          ),
          sh('dbt build'),
          sql('SELECT * FROM analytics.mart_city_sales ORDER BY city'),
        ],
        note: '새 도시가 열리면 이 테스트가 울린다. 귀찮은 일이 아니라, 새 도시를 리포트에 어떻게 넣을지 정하라는 알림이다.',
      },
      writeDoc(
        'POSTMORTEM.md 에 정리: 증상 (얼마나 컸나) · 원인 · 왜 안 울렸나 · 재발 방지',
        'POSTMORTEM.md',
        [
          `증상: 매출이 실제보다 ${inflated}원 크게 나왔다. 쿠폰을 두 장 쓴 결제 ${twice.length}건이 두 번 더해졌다`,
          '원인: 쿠폰 표를 결제마다 모으지 않고 JOIN 해서 줄이 불어났다',
          '왜 안 울렸나: 테스트가 not_null 뿐이었다. 줄이 늘어도 빈 값은 없다',
          '재발 방지: 사실 표의 기본 키에는 늘 unique. JOIN 을 더하는 PR 은 앞뒤 줄 수를 적는다',
        ],
        [`증상:`, String(inflated), '원인:', '왜 안 울렸나:', '재발 방지:'],
        '네 줄. 누가 했는지가 아니라 무엇이 없었는지를 써요.',
        '고친 줄보다 "왜 안 울렸나" 가 값지다. 다음 사람도 같은 JOIN 을 쓸 테니까.',
      ),
      saveWork(
        [FCT, 'models/marts/mart_city_sales.sql', 'models/marts/schema.yml', 'POSTMORTEM.md'],
        'fix: 쿠폰 두 장이면 매출이 두 배로 세어지던 것',
        '모델과 테스트가 한 커밋에 있다. 고침을 되돌리면 테스트가 바로 빨개진다.',
      ),
    ],
  }
})

// ── 6. Airflow · Python: 매주 나오는 잔존율 ──

const retention = job((pick) => {
  const ID = 'senior-weekly-retention'
  const DAG = 'senior_retention'
  const DIR = seniorDir(ID)
  const START = pick('2026-08-03', '2026-08-31', '2026-10-05', '2026-11-02')
  const step = pick(3, 5, 7, 4)
  const day = (n: number) => new Date(Date.parse(`${START}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  const mondays = range(4).map((w) => day(w * 7))
  const users = range(36).map((i) => ({ id: `u${i + 1}`, week: i % 3, on: day((i % 3) * 7 + ((i * step) % 7)) }))
  // Each comes back in a later week or not, by a rule that thins out.
  const visits = users.flatMap((u, i) =>
    range(4 - u.week).flatMap((k) => {
      if (k && (i * step + k * 3) % 10 < 2 + k * 2) return []
      const at = day((u.week + k) * 7 + ((i + k) % 7))
      // More than once in the same week now and then; the first week also counts the day they joined.
      return [
        [u.id, k ? at : u.on] as [string, string],
        ...((i + k) % 4 === 0 ? [[u.id, k ? at : u.on] as [string, string]] : []),
      ]
    }),
  )
  const inWeek = (d: string, w: number) => d >= day(w * 7) && d < day((w + 1) * 7)
  /** The report of the run for Monday number `w` (the week that has just begun is not over yet). */
  const report = (w: number) =>
    csv(
      'cohort,week,members,active,rate',
      range(Math.min(w, 3)).flatMap((c) => {
        const mine = users.filter((u) => u.week === c)
        return range(w - c).map((k) => {
          const active = new Set(
            visits.filter(([id, d]) => mine.some((u) => u.id === id) && inWeek(d, c + k)).map(([id]) => id),
          ).size
          return [mondays[c]!, k, mine.length, active, Math.floor((active * 100) / mine.length)]
        })
      }),
    )
  const lastRate = report(3)
    .trim()
    .split('\n')
    .find((l) => l.startsWith(`${mondays[0]},2,`))!
    .split(',')[4]!
  const DAG_TODO = `# 여기에 DAG 를 만들어요: ${DAG}, 매주 월요일 05:00, catchup 없이, 재시도 2번. check 다음 build
`
  return {
    id: ID,
    title: '지난달에 온 사람들, 아직 있나요?',
    summary:
      '가입자 수는 느는데 쓰는 사람은 그대로다. 가입한 주마다 묶어 (코호트) 몇 주 뒤까지 남는지 잔존율 표를 만들고, 매주 월요일 새벽에 저절로 나오게 한다.',
    rank: 'senior',
    skill: 'Airflow · Python · 분석',
    chapter: 'airflow-dags',
    culture: '',
    names: [DAG, 'dags/senior_weekly.py', 'dags/senior_retention.py', 'reports/'],
    order:
      '대표님이 "가입자가 늘었는데 왜 매출은 그대로냐" 고 물으셨다. 가입자 수로는 답이 안 나온다. 가입한 주마다 묶어서 몇 주 뒤에 남아 있는지 보여 드려라. 매주 월요일 출근 전에 새 표가 있어야 한다.',
    advice:
      '아직 끝나지 않은 주는 넣지 않아요. 월요일에 이번 주 잔존율을 내면 0% 라서 모두 놀라요. 그리고 함수는 ds 하나만 보게 만들어요. 그러면 지난주 표를 다시 만들 때도 같은 값이 나와요.',
    done: [
      '대표님이 가입 행사를 줄이고 첫 주 경험을 고치기로 하셨다. 표 하나가 예산을 바꿨다.',
      '계산, 검사, 스케줄까지 혼자 이었어요. 리드가 맡는 일이 딱 이런 모양이에요. 이제 크기만 커져요.',
    ],
    files: {
      ...ANSWERS,
      'data/users.csv': csv(
        'user_id,joined_on',
        users.map((u) => [u.id, u.on]),
      ),
      'data/visits.csv': csv('user_id,visited_on', visits),
      'test_weekly.py': `"""senior_weekly.py 의 cohorts 테스트. 실행: python3 test_weekly.py (테스트는 고치지 마세요)"""
import sys

sys.path.insert(0, 'dags')
from senior_weekly import cohorts

users = [('a', '2026-06-01'), ('b', '2026-06-07'), ('c', '2026-06-01'), ('d', '2026-06-08')]
visits = [('a', '2026-06-01'), ('b', '2026-06-07'), ('c', '2026-06-02'), ('a', '2026-06-09'), ('a', '2026-06-10'),
          ('d', '2026-06-08'), ('b', '2026-06-15'), ('zz', '2026-06-09')]
assert cohorts(users, visits, '2026-06-08') == [('2026-06-01', 0, 3, 3, 100)], '일요일에 가입한 b 도 1일 월요일 주'
assert cohorts(users, visits, '2026-06-15') == [
    ('2026-06-01', 0, 3, 3, 100), ('2026-06-01', 1, 3, 1, 33), ('2026-06-08', 0, 1, 1, 100)], \\
    '두 번 와도 한 사람, 비율은 소수점 버림, 끝나지 않은 주는 빼기'
assert cohorts(users, visits, '2026-06-22')[2] == ('2026-06-01', 2, 3, 1, 33)
assert cohorts([('a', '2026-06-01')], [], '2026-06-15') == [('2026-06-01', 0, 1, 0, 0), ('2026-06-01', 1, 1, 0, 0)], \\
    '아무도 안 온 주도 0 으로 한 줄'
print('OK — weekly')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'data/\nreports/\nanswers/\n__pycache__/\n',
        'dags/senior_weekly.py': `"""주마다 나오는 잔존율. 함수마다 ds (그 주 월요일, YYYY-MM-DD) 하나만 본다."""
import csv
import os
from datetime import date, timedelta

BASE = "${DIR}"


def monday(day):
    """그날이 든 주의 월요일."""
    d = date.fromisoformat(day)
    return d - timedelta(days=d.weekday())


def cohorts(users, visits, ds):
    """[(가입한 주의 월요일, 몇 주 뒤, 가입자 수, 온 사람 수, 비율 %)]. ds 가 든 주부터는 아직 안 끝난 주라 뺀다."""
${TODO}

def rows(name):
    with open(f"{BASE}/data/{name}.csv", encoding="utf-8") as f:
        return [tuple(r) for r in csv.reader(f)][1:]


def check(ds):
    """바로 앞 주에 온 기록이 하나도 없으면 멈춘다 (자료가 안 들어온 것)."""
    last = date.fromisoformat(ds) - timedelta(days=7)
    if not any(monday(d) == last for _, d in rows("visits")):
        raise ValueError(f"{last} 주의 방문 기록이 없어요")


def build(ds):
    """cohorts 를 reports/<ds>.csv 로 (cohort,week,members,active,rate). 다시 돌리면 덮어쓰기."""
${TODO}`,
        'dags/senior_retention.py': `"""잔존율: 검사 → 만들기."""
from datetime import datetime, timedelta  # noqa: F401

from airflow import DAG  # noqa: F401
from airflow.operators.python import PythonOperator  # noqa: F401

import senior_weekly  # noqa: F401

${DAG_TODO}`,
      }),
      { prepare: (disk) => disk.mkdirp(DAGS_DIR) },
    ],
    steps: [
      fixCode(
        '⟦가입한 주마다 몇 주 뒤에 몇 명이 왔는지 (cohorts)¦가입한 주마다 얼마나 남는지 셀 수 없다⟧',
        'dags/senior_weekly.py',
        'test_weekly.py',
        `안 끝난 주라 뺀다."""
${TODO}`,
        `안 끝난 주라 뺀다."""
    end = monday(ds)
    members, active = {}, {}
    joined = {user: monday(day) for user, day in users}
    for user, week in joined.items():
        members.setdefault(week, set()).add(user)
    for user, day in visits:
        if user in joined:
            k = (monday(day) - joined[user]).days // 7
            active.setdefault((joined[user], k), set()).add(user)
    out = []
    for week in sorted(w for w in members if w < end):
        size = len(members[week])
        for k in range((end - week).days // 7):
            came = len(active.get((week, k), ()))
            out.append((str(week), k, size, came, came * 100 // size))
    return out
`,
        '가입한 주를 사람마다 dict 로 두고, 방문마다 (가입한 주, 몇 주 뒤) 를 키로 하는 set 에 사람을 넣어요. set 이라 두 번 와도 한 명이에요. 주는 `monday(ds)` 앞까지만.',
        '가입자 전체로 나누지 않고 그 주 가입자로 나눈다. 새로 온 사람이 많은 달에 옛 사람이 떠나는 것이 가려지지 않는다.',
      ),
      {
        label: `build 를 만들고 (reports/<ds>.csv), dags/senior_retention.py 에 DAG ${DAG} 를 써서 (매주 월요일 05:00, 재시도 2번, check 다음 build) ~/airflow/dags 에 놓은 뒤 ${mondays[1]} 돌리기`,
        hint: `build: \`os.makedirs\` 다음 \`csv.writer(f, lineterminator="\\n")\`. DAG: ⟦\`schedule="0 5 * * 1"\`, \`default_args={"retries": 2, "retry_delay": timedelta(minutes=10)}\`, \`check >> build\`¦시각은 cron 다섯 칸 (마지막 칸이 요일), 재시도는 \`default_args\`, 차례는 \`>>\`⟧. \`cp dags/*.py ~/airflow/dags/\` 다음 \`airflow dags test ${DAG} ${mondays[1]}\``,
        check: [
          {
            state: async (ws) => {
              const run = (await runsOf(ws.disk, DAG))[mondays[1]!]
              return (
                run?.state === 'success' &&
                !!run.graph?.build?.upstream.includes('check') &&
                (run.graph.build.retries ?? 0) >= 2
              )
            },
          },
          { file: 'dags/senior_retention.py', contains: '0 5 * * 1' },
          { file: `reports/${mondays[1]}.csv`, equals: report(1) },
        ],
        solve: [
          edit(
            'dags/senior_weekly.py',
            `덮어쓰기."""
${TODO}`,
            `덮어쓰기."""
    os.makedirs(f"{BASE}/reports", exist_ok=True)
    with open(f"{BASE}/reports/{ds}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\\n")
        w.writerow(["cohort", "week", "members", "active", "rate"])
        w.writerows(cohorts(rows("users"), rows("visits"), ds))
`,
          ),
          edit(
            'dags/senior_retention.py',
            DAG_TODO,
            `with DAG("${DAG}", start_date=datetime(2026, 8, 3), schedule="0 5 * * 1", catchup=False,
         default_args={"owner": "data", "retries": 2, "retry_delay": timedelta(minutes=10)}) as dag:
    check = PythonOperator(task_id="check", python_callable=senior_weekly.check)
    build = PythonOperator(task_id="build", python_callable=senior_weekly.build)
    check >> build
`,
          ),
          sh('cp dags/senior_weekly.py dags/senior_retention.py ~/airflow/dags/'),
          sh(`airflow dags test ${DAG} ${mondays[1]}`),
          sh(`cat reports/${mondays[1]}.csv`),
        ],
        note: '검사가 앞에 있어서, 방문 자료가 안 들어온 월요일에는 "잔존율 0%" 대신 빨간 작업이 남는다.',
      },
      {
        label: `다음 두 주 (${mondays[2]} · ${mondays[3]}) 도 만들기`,
        hint: `\`airflow dags test ${DAG} ${mondays[2]}\`, \`airflow dags test ${DAG} ${mondays[3]}\``,
        check: [2, 3].map((w) => ({ file: `reports/${mondays[w]}.csv`, equals: report(w) })),
        solve: [
          sh(`airflow dags test ${DAG} ${mondays[2]}`),
          sh(`airflow dags test ${DAG} ${mondays[3]}`),
          sh(`cat reports/${mondays[3]}.csv`),
        ],
        note: '같은 코드로 지난 주도 다음 주도 만든다. ds 만 보고 오늘 날짜를 보지 않기 때문이다.',
      },
      lookUp(
        `${mondays[3]} 표에서, 첫 코호트 (${mondays[0]} 주) 의 2주 뒤 잔존율 (숫자만)`,
        'rate.txt',
        [lastRate],
        { sh: [`grep '${mondays[0]},2,' reports/${mondays[3]}.csv`] },
        '이 숫자 하나가 "가입자는 느는데 왜 그대로냐" 의 답이다. 들어오는 만큼 나간다.',
      ),
      writeDoc(
        'README.md 에 정리: 문제 · 정의 (잔존율을 어떻게 셌나) · 결과 (첫 코호트의 2주 뒤 %) · 아쉬운 점',
        'README.md',
        [
          '문제: 가입자 수만 봐서 떠나는 사람이 보이지 않았다',
          '정의: 가입한 주로 묶고, 그 주 가입자 가운데 k주 뒤에 한 번이라도 온 사람의 비율. 끝나지 않은 주는 뺀다',
          `결과: ${mondays[0]} 주 가입자는 2주 뒤 ${lastRate}% 가 남았다. 매주 월요일 05시에 새로 나온다`,
          '아쉬운 점: 앱을 켠 것만 봤다. 무엇을 했는지까지 보면 남는 사람의 까닭을 알 수 있다',
        ],
        ['문제:', '정의:', '결과:', `${lastRate}%`, '아쉬운 점:'],
        '네 줄. 정의에는 무엇으로 무엇을 나눴는지 써요.',
        '잔존율은 회사마다 세는 법이 다르다. 정의가 없는 비율은 견줄 수 없다.',
      ),
      saveWork(
        ['dags/senior_weekly.py', 'dags/senior_retention.py', 'README.md'],
        'feat: 주간 잔존율',
        '리포트는 저장소에 없다. 날짜 하나만 주면 언제든 똑같이 다시 만든다.',
      ),
    ],
  }
})

/** From the smallest to the largest. */
export const seniorBuildSpecs = [reconcile, incremental, deadLetter, sessions, fanOut, retention]

export const seniorBuilds = seniorBuildSpecs.map((s) => blackMission(s, SENIOR_PLACE))
