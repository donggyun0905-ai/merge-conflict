import type { Dealt } from './deal'
import { ANSWERS, fixCode, job, lookUp, range, repo, saveWork, sh, sql, sum, two, values, writeDoc } from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 미들 첫 묶음: 겉으로는 멀쩡한데 숫자가 조금씩 틀린 일들. */

// ── 1. 페이지를 넘기면 사라지는 주문 ──

export const pagingHoles = job((pick) => {
  const SIZE = 10
  const CUT = '2026-03-18 09:00'
  const at = (m: number) => `2026-03-18 ${two(8 + Math.floor(m / 60))}:${two(m % 60)}`
  /** Two orders share every minute: `at` alone does not put them in order. */
  const old = range(40).map((i) => ({ id: 501 + i, at: at(10 + Math.floor(i / 2)) }))
  const late = [541, 542, 543].slice(0, pick(2, 3, 1, 2)).map((id, i) => ({ id, at: at(61 + i) }))
  const newest = (xs: typeof old) => [...xs].sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)
  /** Cancelled by their buyers after the first two pages had been read. */
  const GONE = pick([538, 531, 526], [539, 533], [536, 529, 524], [540, 530, 527])
  const seen: [number, number][] = []
  const read = (page: number, list: typeof old) =>
    list.slice((page - 1) * SIZE, page * SIZE).forEach((o) => seen.push([page, o.id]))
  read(1, newest(old))
  read(2, newest([...old, ...late]))
  const left = newest([...old, ...late].filter((o) => !GONE.includes(o.id)))
  read(3, left)
  read(4, left)
  read(5, left)
  const truth = old.filter((o) => !GONE.includes(o.id)).map((o) => o.id)
  const got = seen.map(([, id]) => id)
  const MISSING = truth.filter((id) => !got.includes(id))
  const TWICE = [...new Set(got.filter((id, i) => got.indexOf(id) !== i))]
  const EXTRA = [...new Set(got.filter((id) => !truth.includes(id)))]
  const SETUP = `DROP TABLE IF EXISTS black_page_orders, black_page_export;
CREATE TABLE black_page_orders (id int PRIMARY KEY, at timestamp NOT NULL, status text NOT NULL);
INSERT INTO black_page_orders VALUES ${values([...old, ...late].map((o) => [o.id, o.at, GONE.includes(o.id) ? 'cancelled' : 'open']))};
CREATE TABLE black_page_export (n serial PRIMARY KEY, page int NOT NULL, order_id int NOT NULL);
INSERT INTO black_page_export (page, order_id) VALUES ${values(seen)};`
  const TRUTH = `SELECT id FROM black_page_orders WHERE status = 'open' AND at < '${CUT}'`
  const BUG = `    start = int(cursor or 0)
    rows = sorted(orders, key=lambda o: o['at'], reverse=True)[start:start + size]
    more = str(start + size) if len(rows) == size else None
    return rows, more
`
  const FIX = `    rows = sorted(orders, key=lambda o: (o['at'], o['id']), reverse=True)
    if cursor is not None:
        rows = [o for o in rows if (o['at'], o['id']) < cursor]
    page = rows[:size]
    more = (page[-1]['at'], page[-1]['id']) if len(rows) > size else None
    return page, more
`
  return {
    id: 'black-paging-holes',
    title: '페이지를 넘기면 사라지는 주문',
    summary:
      '거래처에 보낸 주문 목록에 빠진 주문과 두 번 들어간 주문이 있다. 읽는 동안 목록이 움직여서 생긴 구멍을 찾아 메우고, 움직여도 안 밀리는 페이지로 바꾼다.',
    rank: 'mid',
    skill: 'SQL · Python · 페이지 나누기',
    chapter: 'sql-index',
    culture: '목록은 몇 번째가 아니라 어디까지 읽었는지로 넘긴다',
    names: ['pager.py', 'black_page_export'],
    order: `거래처가 주문이 빠졌대. 다시 뽑아서 보내. 또 빠지면 될 때까지 뽑아. 아, 기준은 오늘 ${CUT.slice(11)} 전에 들어온 살아 있는 주문이야.`,
    advice:
      '다시 뽑아도 뽑는 동안 주문이 들어오거나 취소되면 또 밀려요. "몇 번째부터" 로 넘기는 한 계속 그래요. 빠진 것, 겹친 것, 있으면 안 되는 것을 따로 세어 봐요.',
    done: [
      '한 번에 맞았네? 나는 열 번쯤 뽑을 줄 알고 커피 열 잔 시켰는데.',
      '이제 읽는 동안 주문이 백 개 들어와도 안 밀려요. 커피는 같이 마셔요.',
    ],
    files: {
      ...ANSWERS,
      'test_pager.py': `"""pager.py 테스트. 실행: python3 test_pager.py (테스트는 고치지 마세요)"""
from pager import page_of


def walk(orders, size, between=None):
    out, cursor, n = [], None, 0
    while True:
        rows, cursor = page_of(orders, size, cursor)
        out += [o['id'] for o in rows]
        n += 1
        assert n < 50, '끝나지 않아요'
        if between:
            between(orders, n)
        if cursor is None:
            return out


base = [{'id': i, 'at': i // 3} for i in range(20)]
assert walk(list(base), 4) == list(range(19, -1, -1)), '같은 시각이면 id 가 큰 것부터'
assert walk(list(base), 5) == list(range(19, -1, -1)), '딱 나누어떨어져도 빈 페이지를 더 부르지 않아요'


def push(orders, n):
    orders.insert(0, {'id': 100 + n, 'at': 99})


def drop(orders, n):
    if n == 1:
        orders[:] = [o for o in orders if o['id'] not in (19, 18)]


assert walk(list(base), 4, push) == list(range(19, -1, -1)), '읽는 동안 새 주문이 와도 겹치지 않아요'
assert walk(list(base), 4, drop) == list(range(19, -1, -1)), '읽은 주문이 취소돼도 뒤가 안 빠져요'
rows, more = page_of(list(base), 20, None)
assert len(rows) == 20 and more is None, '마지막 페이지면 None'
assert page_of([], 5, None) == ([], None)
print('OK — pager')
`,
    },
    setup: [
      repo('feat: 주문 목록', {
        'pager.py': `"""주문 목록을 새것부터 size 개씩."""


def page_of(orders, size, cursor=None):
    """(이번 페이지, 다음 cursor) 를 돌려줘요. 더 없으면 다음 cursor 는 None.

    새것부터, 같은 시각이면 id 가 큰 것부터. cursor 는 "여기까지 읽었다" 는 표시예요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `기준 (${CUT} 전, open) 에 맞는데 내보낸 목록에 없는 주문 번호`,
        'missing.txt',
        MISSING,
        { sql: `${TRUTH} EXCEPT SELECT order_id FROM black_page_export ORDER BY 1` },
        '셋째 페이지를 부르기 전에 앞쪽 주문이 취소돼서, 뒤의 것들이 이미 지나간 자리로 당겨졌어요.',
      ),
      lookUp(
        '두 번 들어간 주문 번호',
        'twice.txt',
        TWICE,
        { sql: 'SELECT order_id FROM black_page_export GROUP BY order_id HAVING count(*) > 1 ORDER BY 1' },
        '이번에는 반대예요. 새 주문이 맨 앞에 끼어들어 첫 페이지의 끝이 둘째 페이지로 밀렸어요.',
      ),
      lookUp(
        '내보냈지만 기준에 안 맞는 주문 번호',
        'extra.txt',
        EXTRA,
        { sql: `SELECT DISTINCT order_id FROM black_page_export WHERE order_id NOT IN (${TRUTH}) ORDER BY 1` },
        '빠진 것만 채워 보냈다면 이미 취소된 주문이 그대로 나갔어요.',
      ),
      fixCode(
        '읽는 동안 목록이 움직여도 빠지거나 겹치지 않게',
        'pager.py',
        'test_pager.py',
        BUG,
        FIX,
        'cursor 를 "몇 번째" 가 아니라 마지막에 준 주문의 `(at, id)` 로 바꿔요. 정렬도 `(at, id)` 의 거꾸로, 다음 페이지는 그 값보다 작은 것만. size 개보다 더 남았을 때만 다음 cursor 를 줘요.',
        '`at` 하나로는 같은 시각의 둘을 가를 수 없어요. id 까지 넣어야 "여기까지" 가 한 곳이 돼요.',
      ),
      {
        label: 'black_page_export 를 기준에 맞는 주문이 정확히 한 번씩만 있게 고치기',
        hint: `세 번에 나눠요: 겹친 것 \`DELETE FROM black_page_export a USING black_page_export b WHERE a.order_id = b.order_id AND a.n > b.n\`, 안 맞는 것 \`DELETE FROM black_page_export WHERE order_id NOT IN (${TRUTH})\`, 빠진 것 \`INSERT INTO black_page_export (page, order_id) SELECT 9, id FROM (${TRUTH}) t WHERE id NOT IN (SELECT order_id FROM black_page_export)\``,
        check: [
          { sqlSame: { sql: 'SELECT order_id FROM black_page_export ORDER BY 1', expected: `${TRUTH} ORDER BY 1` } },
        ],
        solve: [
          sql('DELETE FROM black_page_export a USING black_page_export b WHERE a.order_id = b.order_id AND a.n > b.n'),
          sql(`DELETE FROM black_page_export WHERE order_id NOT IN (${TRUTH})`),
          sql(
            `INSERT INTO black_page_export (page, order_id) SELECT 9, id FROM (${TRUTH}) t WHERE id NOT IN (SELECT order_id FROM black_page_export)`,
          ),
        ],
        note: '다시 뽑지 않고도 맞췄어요. 무엇이 왜 틀렸는지 아니까 할 수 있는 일이에요.',
      },
      {
        label: '새 페이지 방식이 표를 처음부터 훑지 않게 black_page_orders 의 (at, id) 에 인덱스',
        hint: '`CREATE INDEX black_page_orders_at_id ON black_page_orders (at DESC, id DESC)`',
        check: [
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_page_orders' AND indexdef ~ '\\(at( DESC)?, id( DESC)?\\)'",
            rows: [['true']],
          },
        ],
        solve: [sql('CREATE INDEX black_page_orders_at_id ON black_page_orders (at DESC, id DESC)')],
        note: '"몇 번째부터" 는 뒤로 갈수록 느려지지만, "여기까지" 는 몇 페이지든 똑같이 빨라요.',
      },
      saveWork(
        ['pager.py', 'test_pager.py'],
        'fix: 밀리지 않는 페이지',
        '거래처 화면도 같은 함수를 써요. 한 곳만 고치면 돼요.',
      ),
    ],
  }
})

// ── 2. 1원이 안 맞는 정산 ──

export const oneWon = job((pick) => {
  const orders = range(14).map((i) => {
    const prices = range(2 + (i % 3)).map(
      (k) => 1000 * (1 + ((i * pick(3, 5, 7, 11) + k * 4) % 9)) + pick(300, 700, 100, 900) * k,
    )
    return { id: 7001 + i, discount: 1000 + ((i * pick(37, 53, 71, 29)) % 11) * 100, prices }
  })
  const shareOf = (o: (typeof orders)[number]) => o.prices.map((p) => Math.round((o.discount * p) / sum(o.prices)))
  /** One order whose three lines are the same: a third each never adds up. */
  orders.push({ id: 7015, discount: pick(1000, 2000, 1600, 2500), prices: [3000, 3000, 3000] })
  orders.push({ id: 7016, discount: pick(500, 700, 1100, 1300), prices: [2000, 2000, 2000, 2000, 2000, 2000] })
  const off = orders.map((o) => ({ id: o.id, d: sum(shareOf(o)) - o.discount })).filter((x) => x.d)
  const NET = sum(off.map((x) => x.d))
  const GROSS = sum(off.map((x) => Math.abs(x.d)))
  const SETUP = `DROP VIEW IF EXISTS black_won_wrong;
DROP TABLE IF EXISTS black_won_items, black_won_orders;
CREATE TABLE black_won_orders (id int PRIMARY KEY, discount int NOT NULL);
INSERT INTO black_won_orders VALUES ${values(orders.map((o) => [o.id, o.discount]))};
CREATE TABLE black_won_items (order_id int NOT NULL, line int NOT NULL, price int NOT NULL, share int NOT NULL, PRIMARY KEY (order_id, line));
INSERT INTO black_won_items VALUES ${values(orders.flatMap((o) => o.prices.map((p, i) => [o.id, i + 1, p, shareOf(o)[i]!])))};`
  const WRONG = `SELECT o.id, sum(i.share) - o.discount AS off FROM black_won_orders o JOIN black_won_items i ON i.order_id = o.id GROUP BY o.id, o.discount HAVING sum(i.share) <> o.discount`
  const RIGHT = `WITH part AS (
  SELECT i.order_id, i.line, o.discount, o.discount::bigint * i.price AS top, sum(i.price) OVER (PARTITION BY i.order_id) AS total
  FROM black_won_items i JOIN black_won_orders o ON o.id = i.order_id
), cut AS (
  SELECT order_id, line, (top / total)::int AS low, discount - sum((top / total)::int) OVER (PARTITION BY order_id) AS left_over,
         row_number() OVER (PARTITION BY order_id ORDER BY top % total DESC, line) AS place
  FROM part
)
SELECT order_id, line, low + CASE WHEN place <= left_over THEN 1 ELSE 0 END AS share FROM cut`
  const BUG = `    total = sum(prices)
    return [round(discount * p / total) for p in prices]
`
  const FIX = `    total = sum(prices)
    if total == 0:
        return [0] * len(prices)
    shares = [discount * p // total for p in prices]
    left = discount - sum(shares)
    order = sorted(range(len(prices)), key=lambda i: (-(discount * prices[i] % total), i))
    for i in order[:left]:
        shares[i] += 1
    return shares
`
  return {
    id: 'black-one-won',
    title: '1원이 안 맞는 정산',
    summary:
      '쿠폰 할인을 상품마다 나눠 적을 때 저마다 반올림해서, 다 더하면 할인과 1원씩 다르다. 서로 지워져 안 보이던 차이를 찾고, 남는 1원의 자리를 정하는 규칙으로 다시 나눈다.',
    rank: 'mid',
    skill: 'SQL · Python · 돈 계산',
    chapter: 'data-quality',
    culture: '돈은 1원까지 맞춘다',
    names: ['split.py', 'black_won_items', 'black_won_wrong'],
    order: '회계팀이 1원 안 맞는다고 난리야. 합쳐 보면 거의 0원인데 뭘. 정산표 맨 밑에 "조정 1원" 한 줄 넣고 끝내.',
    advice:
      '모자란 주문과 남는 주문이 서로 지워서 작아 보이는 거예요. 차이는 부호를 떼고 더해 봐요. 그리고 돈은 나누고 반올림하는 순간 합이 깨져요. 먼저 버림으로 나누고, 남은 몇 원을 누구에게 줄지 정해요.',
    done: [
      '회계팀이 고맙대. 회계팀이 고맙다고 한 거 처음 들어 봐.',
      '1원이 틀리면 1억도 못 믿어요. 이제 둘 다 믿을 수 있어요.',
    ],
    files: {
      ...ANSWERS,
      'test_split.py': `"""split.py 테스트. 실행: python3 test_split.py (테스트는 고치지 마세요)"""
from split import split

assert split(1000, [3000, 3000, 3000]) == [334, 333, 333], '남은 1원은 앞 줄부터'
assert split(100, [1, 1, 1, 1, 1, 1]) == [17, 17, 17, 17, 16, 16]
assert split(10, [5, 3, 1]) == [6, 3, 1], '많이 잘린 (나머지가 큰) 줄부터 1원씩'
assert split(0, [500, 700]) == [0, 0]
assert split(900, [900]) == [900]
assert split(500, [0, 0]) == [0, 0], '값이 모두 0 이면 나눌 곳이 없어요'
big = split(9007199254740993, [1, 1])
assert sum(big) == 9007199254740993, '큰 돈도 소수를 거치지 않고'
for d in range(0, 400, 7):
    parts = split(d, [1900, 700, 2300, 100])
    assert sum(parts) == d and min(parts) >= 0, (d, parts)
print('OK — split')
`,
    },
    setup: [
      repo('feat: 할인 나누기', {
        'split.py': `"""할인을 상품마다 나눠요."""


def split(discount, prices):
    """discount 원을 prices 의 비율로 나눈 정수 목록. 합은 언제나 discount 와 같아요.

    먼저 모두 버림으로 나누고, 남은 돈은 나머지가 큰 줄부터 1원씩 (같으면 앞 줄부터).
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '상품마다 나눈 할인의 합이 주문의 할인과 다른 주문 번호',
        'wrong.txt',
        off.map((x) => x.id),
        { sql: `${WRONG} ORDER BY 1` },
        '`off` 가 +1 인 것도 −1 인 것도 있어요.',
      ),
      lookUp(
        '그 차이를 그냥 더하면 몇 원 (실장이 본 숫자, 부호까지)',
        'net.txt',
        [NET],
        { sql: `SELECT coalesce(sum(off), 0) FROM (${WRONG}) t` },
        '거의 0 이라서 괜찮아 보였어요.',
      ),
      lookUp(
        '부호를 떼고 더하면 몇 원',
        'gross.txt',
        [GROSS],
        { sql: `SELECT sum(abs(off)) FROM (${WRONG}) t` },
        '이게 진짜 틀린 크기예요. 주문이 열여섯 개라 이만큼이고, 하루 주문은 만 개예요.',
      ),
      fixCode(
        '합이 언제나 할인과 같게',
        'split.py',
        'test_split.py',
        BUG,
        FIX,
        '소수를 쓰지 말고 `//` 와 `%` 로만 해요. 먼저 `discount * p // total` 로 버림하고, 모자란 만큼을 나머지 (`discount * p % total`) 가 큰 줄부터 1원씩 더해요. 나머지가 같으면 앞 줄부터. total 이 0 이면 모두 0.',
        '남는 돈을 어디에 둘지는 정하기 나름이지만, 정해 두지 않으면 매번 달라져요.',
      ),
      {
        label: 'black_won_items 의 share 를 같은 규칙으로 다시 채우기 (상품 값은 그대로)',
        hint: `같은 규칙을 SQL 로 써요: \`UPDATE black_won_items i SET share = r.share FROM (${RIGHT.replace(/\s+/g, ' ')}) r WHERE r.order_id = i.order_id AND r.line = i.line\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT order_id, line, share FROM black_won_items ORDER BY 1, 2',
              expected: `SELECT * FROM (${RIGHT}) r ORDER BY 1, 2`,
            },
          },
        ],
        solve: [
          sql(
            `UPDATE black_won_items i SET share = r.share FROM (${RIGHT}) r WHERE r.order_id = i.order_id AND r.line = i.line`,
          ),
        ],
        note: '맨 밑에 "조정 1원" 을 넣었다면 어느 상품을 환불할 때 1원을 더 돌려줄지 아무도 몰랐을 거예요.',
      },
      {
        label: '틀린 주문만 보여 주는 뷰 black_won_wrong 만들기 (지금은 0줄이어야 해요)',
        hint: `\`CREATE VIEW black_won_wrong AS ${WRONG}\``,
        check: [
          { sql: "SELECT count(*)::text FROM pg_views WHERE viewname = 'black_won_wrong'", rows: [['1']] },
          { sql: 'SELECT count(*)::text FROM black_won_wrong', rows: [['0']] },
        ],
        solve: [sql(`CREATE VIEW black_won_wrong AS ${WRONG}`)],
        note: '매일 아침 이 뷰가 비었는지만 보면 돼요. 회계팀보다 먼저 알아요.',
      },
      saveWork(['split.py', 'test_split.py'], 'fix: 1원까지 맞는 할인 나누기', '환불도 이 함수가 나눈 값을 써요.'),
    ],
  }
})

// ── 3. 거래처가 보낸 이상한 CSV ──

export const oddCsv = job((pick) => {
  const NAMES = pick(
    ['"의자, 접이식"', '책상', '"선반 ""대형"""', '조명'],
    ['"노트, 줄"', '연필', '"파일 ""A4"""', '가위'],
    ['"컵, 2개입"', '접시', '"냄비 ""특대"""', '수저'],
    ['"이불, 겨울"', '베개', '"담요 ""소형"""', '커튼'],
  )
  type Row = { no: string; name: string; qty: string; won: string; day: string; ok: boolean; worth: number }
  const rows: Row[] = range(18).map((i) => {
    const qty = 1 + ((i * 3) % 5)
    const won = 1200 * (1 + ((i * pick(5, 7, 3, 11)) % 8))
    const d = 1 + ((i * 2) % 27)
    return {
      no: `P-${pick(310, 420, 530, 640) + i}`,
      name: NAMES[i % 4]!,
      qty: String(qty),
      won: i % 3 === 0 ? `"${won.toLocaleString('en-US')}"` : String(won),
      day: i % 2 ? `2026.${3}.${d}` : `2026-03-${two(d)}`,
      ok: true,
      worth: qty * won,
    }
  })
  const bad = pick([4, 9, 15], [2, 11, 16], [6, 8, 13], [3, 10, 17])
  rows[bad[0]!] = { ...rows[bad[0]!]!, qty: '-', ok: false }
  rows[bad[1]!] = { ...rows[bad[1]!]!, day: '2026.2.30', ok: false }
  rows[bad[2]!] = { ...rows[bad[2]!]!, won: '문의', ok: false }
  const again = pick([1, 5], [0, 7], [2, 10], [5, 12]).map((i) => rows[i]!)
  const sent = [...rows, ...again]
  const TEXT =
    '\ufeff' +
    ['번호,상품,수량,단가,날짜', ...sent.map((r) => [r.no, r.name, r.qty, r.won, r.day].join(','))].join('\r\n') +
    '\r\n'
  const good = rows.filter((r) => r.ok)
  const TOTAL = sum(good.map((r) => r.worth))
  const ODD = 1 + sent.filter((r) => [r.no, r.name, r.qty, r.won, r.day].join(',').split(',').length !== 5).length - 1
  const BUG = `    good, bad = [], []
    for line in text.split('\\n')[1:]:
        if not line:
            continue
        no, name, qty, won, day = line.split(',')
        good.append({'no': no, 'name': name, 'qty': int(qty), 'won': int(won), 'day': day})
    return good, bad
`
  const FIX = `    good, bad, seen = [], [], set()
    for row in csv.DictReader(io.StringIO(text.lstrip('\\ufeff'), newline='')):
        no = row['번호'].strip()
        if no in seen:
            continue
        seen.add(no)
        try:
            y, m, d = (int(x) for x in row['날짜'].strip().replace('.', '-').split('-'))
            good.append({
                'no': no,
                'name': row['상품'],
                'qty': int(row['수량']),
                'won': int(row['단가'].replace(',', '')),
                'day': date(y, m, d).isoformat(),
            })
        except ValueError:
            bad.append(no)
    return good, bad
`
  return {
    id: 'black-odd-csv',
    title: '거래처가 보낸 이상한 CSV',
    summary:
      '쉼표가 든 상품 이름, 두 가지 날짜, 보이지 않는 글자, 두 번 온 줄. 쉼표로 자르던 코드를 제대로 읽는 코드로 바꾸고, 못 읽는 줄은 버리지 않고 거래처에 물어본다.',
    rank: 'mid',
    skill: 'Python · CSV · 리눅스',
    chapter: 'python-text',
    culture: '못 읽은 것은 버리지 않고 물어본다',
    names: ['load.py', 'REPLY.md'],
    order: '거래처 파일이 자꾸 에러 난대. 에러 나는 줄은 그냥 건너뛰게 해. 몇 줄 빠져도 티 안 나.',
    advice:
      '건너뛴 줄이 얼마짜리인지 아무도 모르게 돼요. 읽을 수 있는데 우리가 못 읽은 줄과, 정말 잘못 온 줄은 달라요. 앞의 것은 코드를 고치고, 뒤의 것은 번호를 적어 물어봐요.',
    done: [
      '세 줄 빼고 다 읽혔다고? 어제는 절반이 에러라고 했는데. 절반은 우리 잘못이었네.',
      '거래처가 바로 답을 줬어요. "세 줄 고쳐서 보냅니다" 래요. 번호를 적어 줘서 쉬웠대요.',
    ],
    files: {
      ...ANSWERS,
      'inbox/orders.csv': TEXT,
      'test_load.py': `"""load.py 테스트. 실행: python3 test_load.py (테스트는 고치지 마세요)"""
from load import load

HEAD = '\\ufeff번호,상품,수량,단가,날짜\\r\\n'
good, bad = load(HEAD + 'A,"못, 나사",2,"1,200",2026.3.5\\r\\nB,"자 ""30cm""",1,900,2026-03-31\\r\\n')
assert good == [
    {'no': 'A', 'name': '못, 나사', 'qty': 2, 'won': 1200, 'day': '2026-03-05'},
    {'no': 'B', 'name': '자 "30cm"', 'qty': 1, 'won': 900, 'day': '2026-03-31'},
], good
assert bad == []
good, bad = load(HEAD + 'A,x,-,100,2026-03-01\\r\\nB,x,1,문의,2026-03-01\\r\\nC,x,1,100,2026.2.30\\r\\nD,x,1,100,2026-03-01\\r\\n')
assert [g['no'] for g in good] == ['D'] and bad == ['A', 'B', 'C'], '못 읽는 줄은 번호를 bad 에'
good, bad = load(HEAD + 'A,x,1,100,2026-03-01\\r\\nA,x,1,100,2026-03-01\\r\\n')
assert len(good) == 1, '같은 번호가 또 오면 처음 것만'
assert load(HEAD) == ([], [])
print('OK — load')
`,
    },
    setup: [
      repo('feat: 거래처 주문 읽기', {
        'load.py': `"""거래처 주문 파일 읽기. 실행: python3 load.py (합계를 찍어요), python3 load.py bad (못 읽은 번호)"""
import csv
import io
import sys
from datetime import date


def load(text):
    """(읽은 주문들, 못 읽은 번호들). 같은 번호가 또 오면 처음 것만 써요. 날짜는 2026-03-05 꼴로."""
${BUG}

if __name__ == '__main__':
    with open('inbox/orders.csv', encoding='utf-8', newline='') as f:
        good, bad = load(f.read())
    if sys.argv[1:] == ['bad']:
        print('\\n'.join(bad))
    else:
        print(sum(g['qty'] * g['won'] for g in good))
`,
      }),
    ],
    steps: [
      lookUp(
        '쉼표로 자르면 다섯 칸이 안 되는 줄이 몇 개',
        'odd.txt',
        [ODD],
        {
          sh: ["awk -F, 'NF != 5 {n++} END {print n}' inbox/orders.csv > answers/odd.txt"],
          hint: "`head -5 inbox/orders.csv` 로 모양을 보고, `awk -F, 'NF != 5 {n++} END {print n}' inbox/orders.csv > answers/odd.txt`",
        },
        '따옴표 안의 쉼표는 칸을 나누는 쉼표가 아니에요. 파일이 틀린 게 아니라 읽는 법이 틀렸어요.',
      ),
      lookUp(
        '두 번 온 주문 번호',
        'again.txt',
        again.map((r) => r.no),
        { sh: ['cut -d, -f1 inbox/orders.csv | sort | uniq -d > answers/again.txt', 'cat answers/again.txt'] },
        '거래처가 끊긴 줄 알고 다시 보낸 줄이에요. 그대로 넣으면 물건이 두 번 나가요.',
      ),
      fixCode(
        '따옴표 · 보이지 않는 첫 글자 · 천 단위 쉼표 · 두 가지 날짜 · 두 번 온 줄',
        'load.py',
        'test_load.py',
        BUG,
        FIX,
        '`csv.DictReader(io.StringIO(text.lstrip("\\ufeff"), newline=""))` 가 따옴표와 줄 끝을 알아서 읽어요. 단가는 쉼표를 지우고, 날짜는 `.` 을 `-` 로 바꿔 `date(y, m, d).isoformat()`. 숫자나 날짜가 안 되면 `ValueError` 가 나니 그때 번호를 bad 에 넣어요. 본 번호는 set 에 기억해요.',
        '2월 30일은 글자 모양으로는 멀쩡해요. 진짜 날짜로 만들어 봐야 틀린 줄 알아요.',
      ),
      lookUp(
        '읽은 주문의 합계 (수량 × 단가)',
        'total.txt',
        [TOTAL],
        { sh: ['python3 load.py > answers/total.txt', 'cat answers/total.txt'] },
        '두 번 온 줄은 한 번만, 못 읽은 줄은 빠진 금액이에요.',
      ),
      lookUp(
        '못 읽은 주문 번호',
        'bad.txt',
        rows.filter((r) => !r.ok).map((r) => r.no),
        { sh: ['python3 load.py bad > answers/bad.txt', 'cat answers/bad.txt'] },
        '수량이 빈 줄, 없는 날짜, 값이 "문의" 인 줄. 셋 다 우리가 짐작해서 채우면 안 되는 것들이에요.',
      ),
      writeDoc(
        'REPLY.md: 거래처에 보낼 답. 못 읽은 번호 셋과 "다시" 라는 말이 들어가게',
        'REPLY.md',
        [
          '안녕하세요, 보내 주신 주문을 잘 받았습니다.',
          `다만 아래 세 줄은 값을 읽을 수 없어 확인 부탁드립니다: ${rows
            .filter((r) => !r.ok)
            .map((r) => r.no)
            .join(', ')}`,
          '이 세 줄만 고쳐서 다시 보내 주시면 오늘 안에 넣겠습니다.',
        ],
        [...rows.filter((r) => !r.ok).map((r) => r.no), '다시'],
        '`cat answers/bad.txt` 의 번호를 모두 적고, 무엇을 해 달라는지 한 줄로 써요.',
        '"파일이 이상해요" 보다 "이 세 줄" 이 빨라요.',
      ),
      saveWork(
        ['load.py', 'test_load.py', 'REPLY.md'],
        'fix: 거래처 CSV 제대로 읽기',
        '다음 달 파일도 이 코드로 읽어요.',
      ),
    ],
  }
})

// ── 4. 재고가 마이너스 ──

export const lostStock = job((pick) => {
  const SKUS = pick(
    ['mug', 'pen', 'bag', 'cap', 'lamp'],
    ['desk', 'fan', 'rug', 'cup', 'box'],
    ['ring', 'sock', 'belt', 'hat', 'tie'],
    ['nut', 'jam', 'tea', 'rice', 'salt'],
  )
  const START = pick([40, 6, 30, 9, 25], [35, 8, 28, 5, 22], [50, 7, 33, 6, 27], [45, 5, 31, 8, 24])
  /** [sku, qty, whether it read the stock before the one before it had written] */
  const buys: [number, number, boolean][] = [
    [0, 3, false],
    [1, 2, false],
    [1, pick(3, 4, 3, 2), true],
    [2, 5, false],
    [0, 2, true],
    [3, 4, false],
    [1, 2, false],
    [3, pick(5, 2, 3, 4), true],
    [4, 6, false],
    [2, 1, false],
    [0, 4, false],
    [1, 1, true],
    [4, 2, false],
    [3, 1, false],
  ]
  const now = [...START]
  const before = [...START]
  const LOG = buys.map(([s, q, late], i) => {
    const read = late ? before[s]! : now[s]!
    before[s] = read
    now[s] = read - q
    return { id: i + 1, sku: SKUS[s]!, order: pick(9101, 4301, 7501, 2801) + i, qty: q, read, wrote: read - q, s, late }
  })
  const real = START.map((n, s) => n - sum(buys.filter((b) => b[0] === s).map((b) => b[1])))
  const WRONG = SKUS.filter((_, s) => now[s] !== real[s])
  const LATE = LOG.filter((l) => l.late).map((l) => l.order)
  const OVER = SKUS.map((sku, s) => [sku, -real[s]!] as const).filter((x) => x[1] > 0)
  const SETUP = `DROP TABLE IF EXISTS black_stock, black_stock_log, black_stock_owed;
CREATE TABLE black_stock (sku text PRIMARY KEY, started int NOT NULL, on_hand int NOT NULL);
INSERT INTO black_stock VALUES ${values(SKUS.map((k, s) => [k, START[s]!, now[s]!]))};
CREATE TABLE black_stock_log (id int PRIMARY KEY, sku text NOT NULL, order_id int NOT NULL, qty int NOT NULL, read_value int NOT NULL, wrote_value int NOT NULL);
INSERT INTO black_stock_log VALUES ${values(LOG.map((l) => [l.id, l.sku, l.order, l.qty, l.read, l.wrote]))};
CREATE TABLE black_stock_owed (sku text PRIMARY KEY, qty int NOT NULL);`
  const REAL = `SELECT s.sku, s.started - sum(l.qty) AS real FROM black_stock s JOIN black_stock_log l USING (sku) GROUP BY s.sku, s.started`
  const BUG = `    have = store.read(sku)
    if have < qty:
        return False
    store.write(sku, have - qty)
    return True
`
  const FIX = `    while True:
        have = store.read(sku)
        if qty <= 0 or have < qty:
            return False
        if store.swap(sku, have, have - qty):
            return True
`
  return {
    id: 'black-lost-stock',
    title: '재고가 마이너스',
    summary:
      '창고에는 없는데 화면에는 있다는 재고. 두 주문이 같은 숫자를 읽고 서로 덮어쓴 자리를 기록에서 찾고, 이미 더 판 만큼을 밝히고, 동시에 와도 안 틀리게 바꾼다.',
    rank: 'mid',
    skill: 'SQL · Python · 동시성',
    chapter: 'sql-change',
    culture: '읽고 나서 쓰는 사이를 믿지 않는다',
    names: ['take.py', 'black_stock', 'black_stock_owed'],
    order: '창고에서 재고가 안 맞는대. 화면 숫자가 맞는 거니까 창고 숫자를 화면에 맞추라고 해.',
    advice:
      '두 사람이 같이 "10" 을 읽고 하나는 7, 하나는 8 을 쓰면 마지막 숫자만 남아요. 팔린 기록은 둘 다 남아 있으니, 처음 재고에서 기록을 다시 빼 보면 진짜 숫자가 나와요.',
    done: [
      '창고가 맞았네. 창고 아저씨한테 사과하러 가야겠다. 같이 갈래? 무서워.',
      '더 판 만큼 손님께 먼저 연락했어요. 물건이 안 와서 아는 것보다 훨씬 나아요.',
    ],
    files: {
      ...ANSWERS,
      'test_take.py': `"""take.py 테스트. 실행: python3 test_take.py (테스트는 고치지 마세요)"""
from take import take


class Store:
    """창고 숫자. swap 은 지금 값이 old 일 때만 new 로 바꾸고 True 를 돌려줘요."""

    def __init__(self, have, sneak=()):
        self.have, self.sneak, self.tries = have, list(sneak), 0

    def read(self, sku):
        seen = self.have
        if self.sneak:
            self.have -= self.sneak.pop(0)  # 읽은 바로 뒤에 다른 주문이 먼저 가져가요
        return seen

    def write(self, sku, n):
        self.have = n

    def swap(self, sku, old, new):
        self.tries += 1
        assert self.tries < 20, '끝없이 다시 해요'
        if self.have != old:
            return False
        self.have = new
        return True


s = Store(10)
assert take(s, 'a', 3) is True and s.have == 7
s = Store(10, [4])
assert take(s, 'a', 3) is True and s.have == 3, '4개와 3개가 함께 나갔으니 3개가 남아요'
s = Store(5, [4])
assert take(s, 'a', 3) is False and s.have == 1, '다시 읽어 보니 모자라면 안 팔아요'
s = Store(9, [1, 1, 1])
assert take(s, 'a', 5) is True and s.have == 1
s = Store(3)
assert take(s, 'a', 3) is True and s.have == 0
assert take(Store(3), 'a', 0) is False and take(Store(3), 'a', -2) is False, '0개나 음수는 주문이 아니에요'
print('OK — take')
`,
    },
    setup: [
      repo('feat: 재고 빼기', {
        'take.py': `"""주문이 들어오면 재고를 빼요."""


def take(store, sku, qty):
    """qty 개를 빼면 True, 모자라거나 qty 가 1보다 작으면 아무것도 안 하고 False.

    store.read(sku) 는 지금 재고, store.swap(sku, old, new) 는 아직 old 일 때만 new 로 바꾸고 True.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '처음 재고 − 팔린 수와 on_hand 가 다른 상품',
        'wrong.txt',
        WRONG,
        { sql: `SELECT r.sku FROM (${REAL}) r JOIN black_stock s USING (sku) WHERE r.real <> s.on_hand ORDER BY 1` },
        '나머지 상품은 주문이 겹치지 않아서 맞아요. 바쁠 때만 틀리는 버그예요.',
      ),
      lookUp(
        '앞 주문이 쓰기 전에 읽어 버린 주문 번호',
        'late.txt',
        LATE,
        {
          sql: 'SELECT order_id FROM (SELECT order_id, read_value, lag(wrote_value) OVER (PARTITION BY sku ORDER BY id) AS left_by_last FROM black_stock_log) t WHERE read_value <> left_by_last ORDER BY 1',
        },
        '읽은 값이 바로 앞 주문이 쓴 값과 다르면, 그 사이에 누가 끼어든 거예요.',
      ),
      {
        label: 'black_stock_owed 에 가진 것보다 더 판 상품과 그 수 넣기',
        hint: `\`INSERT INTO black_stock_owed SELECT sku, -real FROM (${REAL}) r WHERE real < 0\``,
        check: [
          {
            sql: 'SELECT sku, qty FROM black_stock_owed ORDER BY sku',
            rows: [...OVER].sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => [k, String(n)]),
          },
        ],
        solve: [sql(`INSERT INTO black_stock_owed SELECT sku, -real FROM (${REAL}) r WHERE real < 0`)],
        note: '이미 받은 주문이니 지우면 안 돼요. 빚으로 적어 두고 손님께 먼저 알려요.',
      },
      {
        label: 'black_stock 의 on_hand 를 진짜 재고로 (더 판 상품은 0), 그리고 0보다 작아질 수 없게 CHECK',
        hint: `\`UPDATE black_stock s SET on_hand = greatest(r.real, 0) FROM (${REAL}) r WHERE r.sku = s.sku\` 다음 \`ALTER TABLE black_stock ADD CHECK (on_hand >= 0)\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT sku, on_hand FROM black_stock ORDER BY 1',
              expected: `SELECT sku, greatest(real, 0) FROM (${REAL}) r ORDER BY 1`,
            },
          },
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_constraint WHERE conrelid = 'black_stock'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ~ 'on_hand (>= 0|> .?-1)'",
            rows: [['true']],
          },
        ],
        solve: [
          sql(`UPDATE black_stock s SET on_hand = greatest(r.real, 0) FROM (${REAL}) r WHERE r.sku = s.sku`),
          sql('ALTER TABLE black_stock ADD CHECK (on_hand >= 0)'),
        ],
        note: '코드에 또 버그가 생겨도 표가 마지막에 막아 줘요.',
      },
      fixCode(
        '둘이 함께 와도 안 덮어쓰게',
        'take.py',
        'test_take.py',
        BUG,
        FIX,
        '`write` 대신 `swap(sku, 읽은 값, 새 값)`. False 면 그 사이 누가 바꾼 것이니 `while True` 로 다시 읽는 것부터 해요. 모자라면 False 로 끝나요.',
        'DB 라면 `UPDATE … SET on_hand = on_hand - 3 WHERE sku = … AND on_hand >= 3` 한 줄이 같은 일을 해요.',
      ),
      writeDoc(
        'NOTICE.md: 더 판 상품마다 "상품: n개" 를 적고, 손님께 할 일을 "연락" 이 들어간 한 줄로',
        'NOTICE.md',
        [
          ...OVER.map(([k, n]) => `${k}: ${n}개 더 팔렸어요`),
          '오늘 안에 늦게 주문한 손님부터 연락해서 기다릴지 환불할지 여쭤봐요',
        ],
        [...OVER.map(([k, n]) => `${k}: ${n}개`), '연락'],
        '`SELECT * FROM black_stock_owed` 의 상품과 수예요.',
        '숫자를 맞추는 것으로 끝나지 않아요. 약속한 물건이 없는 사람이 있어요.',
        { heads: false },
      ),
      saveWork(['take.py', 'test_take.py', 'NOTICE.md'], 'fix: 겹친 주문의 재고', '창고 숫자가 이제 화면과 같아요.'),
    ],
  }
})

// ── 5. 로그에 찍힌 번호 ──

export const maskLogs = job((pick) => {
  /** Made-up numbers: 2월 30일생, and the card number every payment service hands out for tests. */
  const CARDS = pick(
    ['4242424242424242', '5555555555554444'],
    ['4000056655665556', '5105105105105100'],
    ['4012888888881881', '5200828282828210'],
    ['4111111111111111', '2223003122003222'],
  )
  const RRN = pick(
    ['990230-1234567', '850230-2345678'],
    ['920230-1112223', '880230-2223334'],
    ['010230-3334445', '790230-1231231'],
    ['950230-2123123', '030230-4321432'],
  )
  const ORDER = pick('2026031800004711', '2026030900001235', '2026032100009877', '2026031500005555')
  const PHONE = pick('010-0000-1234', '010-0000-5678', '010-0000-2468', '010-0000-1357')
  const spaced = (n: string) => n.replace(/(\d{4})(?=\d)/g, '$1-')
  const LOGS = {
    'logs/pay.log': `09:01 INFO 결제 시작 order=${ORDER} card=${CARDS[0]}
09:01 INFO 결제 끝 order=${ORDER}
09:07 WARN 카드 거절 card=${spaced(CARDS[1]!)}
09:12 INFO 결제 시작 order=${Number(BigInt(ORDER) % 10000n) + 1} card=${spaced(CARDS[0]!)}
`,
    'logs/join.log': `08:50 INFO 가입 이름=곽두식 주민번호=${RRN[0]}
08:58 INFO 가입 이름=나미래 주민번호=${RRN[1]} 전화=${PHONE}
09:20 INFO 문의 "제 번호 ${RRN[0]} 이 맞나요"
`,
    'logs/ship.log': `10:00 INFO 배송 order=${ORDER} 송장=${pick('5512-3344-1180', '5512-3344-2290', '5512-3344-3370', '5512-3344-4460')}
10:04 INFO 배송 전화=${PHONE}
`,
  }
  const RRN_LINES = Object.values(LOGS)
    .join('')
    .split('\n')
    .filter((l) => /\d{6}-\d{7}/.test(l)).length
  const BUG = `    return re.sub(r'\\d{16}', '[카드]', line)
`
  const FIX = `    line = re.sub(r'(?<!\\d)(\\d{6})-\\d{7}(?!\\d)', r'\\1-*******', line)
    line = re.sub(r'(?<!\\d)(01\\d)-\\d{3,4}-(\\d{4})(?!\\d)', r'\\1-****-\\2', line)

    def card(m):
        digits = re.sub(r'\\D', '', m.group())
        return f'[카드 {digits[-4:]}]' if luhn(digits) else m.group()

    return re.sub(r'(?<!\\d)\\d{4}([- ]?)\\d{4}\\1\\d{4}\\1\\d{4}(?!\\d)', card, line)
`
  const LUHN_BUG = `    return len(digits) == 16
`
  const LUHN_FIX = `    total = 0
    for i, d in enumerate(reversed(digits)):
        n = int(d) * (2 if i % 2 else 1)
        total += n - 9 if n > 9 else n
    return total % 10 == 0
`
  const PAY_BUG = `    log(f'결제 시작 order={order} card={card}')
`
  const PAY_FIX = `    log(f'결제 시작 order={order} card=[카드 {card[-4:]}]')
`
  return {
    id: 'black-mask-logs',
    title: '로그에 찍힌 번호',
    summary:
      '아무나 보는 로그에 주민번호와 카드 번호가 그대로 찍혀 있다. 주문번호는 살리고 개인 정보만 가리는 코드를 만들고, 이미 쌓인 로그를 지우고, 처음부터 안 찍게 막는다.',
    rank: 'mid',
    skill: '정규식 · Python · 개인정보',
    chapter: 'security-pii',
    culture: '가릴 것은 찍기 전에 가린다',
    names: ['mask.py', 'pay.py', 'clean.py'],
    order: '보안팀이 로그에 번호가 보인대. 숫자를 전부 별표로 바꿔 버려. 숫자 없는 로그, 깔끔하잖아?',
    advice:
      '주문번호까지 가리면 내일 장애 때 아무것도 못 찾아요. 카드 번호는 마지막 자리가 앞 열다섯 자리로 정해져 있어서 (룬 검사), 열여섯 자리라도 카드인지 아닌지 가를 수 있어요.',
    done: [
      '주문번호는 보이고 카드는 안 보이네? 별표 공장 차릴 뻔했다.',
      '이미 찍힌 것을 지우는 일, 앞으로 안 찍는 일. 둘 다 해야 끝이에요.',
    ],
    files: {
      ...ANSWERS,
      ...LOGS,
      'test_mask.py': `"""mask.py 테스트. 실행: python3 test_mask.py (테스트는 고치지 마세요)"""
from mask import luhn, mask

assert luhn('4242424242424242') and not luhn('4242424242424241'), '룬 검사'
assert not luhn('${ORDER}'), '주문번호는 카드가 아니에요'
assert mask('card=4242424242424242 끝') == 'card=[카드 4242] 끝'
assert mask('card=5555-5555-5555-4444') == 'card=[카드 4444]', '줄표가 있어도'
assert mask('5555 5555 5555 4444') == '[카드 4444]', '빈칸이 있어도'
assert mask('order=${ORDER}') == 'order=${ORDER}', '주문번호는 그대로'
assert mask('id=14242424242424242') == 'id=14242424242424242', '열일곱 자리의 일부를 카드로 보지 않아요'
assert mask('주민번호=990230-1234567.') == '주민번호=990230-*******.'
assert mask('010-0000-1234, 010-000-9999') == '010-****-1234, 010-****-9999'
assert mask('송장=5512-3344-1180') == '송장=5512-3344-1180', '송장은 전화번호가 아니에요'
twice = mask('990230-1234567 4242424242424242')
assert mask(twice) == twice, '두 번 가려도 같아요'
print('OK — mask')
`,
      'test_clean.py': `"""쌓인 로그 확인. 실행: python3 test_clean.py"""
import os
from mask import mask

for name in sorted(os.listdir('logs')):
    text = open(f'logs/{name}', encoding='utf-8').read()
    for n, line in enumerate(text.splitlines(), 1):
        assert mask(line) == line, f'logs/{name} {n}번째 줄에 아직 보여요'
assert '${ORDER}' in open('logs/pay.log', encoding='utf-8').read(), '주문번호는 남아 있어야 해요'
print('OK — clean')
`,
      'test_pay.py': `"""pay.py 테스트. 실행: python3 test_pay.py"""
from pay import start

said = []
start('77', '4242424242424242', said.append)
assert len(said) == 1 and 'order=77' in said[0], said
assert '42424242' not in said[0] and '4242' in said[0], '뒤 네 자리만 남겨요'
print('OK — pay')
`,
    },
    setup: [
      repo('feat: 로그 가리기', {
        'mask.py': `"""로그 한 줄에서 개인 정보를 가려요."""
import re


def luhn(digits):
    """카드 번호면 True. 뒤에서부터 하나 걸러 두 배로 하고 (9보다 크면 9를 빼고) 다 더해 10으로 나누어떨어져요."""
${LUHN_BUG}

def mask(line):
    """카드 → [카드 뒤네자리] (붙여 쓰거나 - 나 빈칸으로 끊은 열여섯 자리, luhn 이 맞을 때만),
    주민번호 → 앞 여섯 자리-*******, 휴대전화 → 010-****-뒤네자리."""
${BUG}`,
        'clean.py': `"""logs 의 모든 줄을 mask 로 가려 다시 써요. 실행: python3 clean.py"""
import os
from mask import mask

for name in sorted(os.listdir('logs')):
    path = f'logs/{name}'
    with open(path, encoding='utf-8') as f:
        lines = f.read().splitlines()
    with open(path, 'w', encoding='utf-8') as f:
        f.write(''.join(mask(line) + '\\n' for line in lines))
`,
        'pay.py': `"""결제 시작."""


def start(order, card, log):
${PAY_BUG}    return True
`,
      }),
    ],
    steps: [
      lookUp(
        '주민번호가 보이는 줄이 모두 몇 줄',
        'rrn.txt',
        [RRN_LINES],
        {
          sh: ['cat logs/*.log | grep -cE "[0-9]{6}-[0-9]{7}" > answers/rrn.txt', 'cat answers/rrn.txt'],
          hint: '여섯 자리, 줄표, 일곱 자리예요: `cat logs/*.log | grep -cE "[0-9]{6}-[0-9]{7}" > answers/rrn.txt`',
        },
        '손님이 문의 글에 직접 쓴 번호도 있어요. 우리가 찍지 않아도 들어와요.',
      ),
      {
        label:
          'mask.py 의 luhn 고치기: 주문번호와 카드 번호 가르기. luhn("4242424242424242") 와 luhn("4242424242424241") 의 답 → answers/luhn.txt 에 True False',
        hint: "`enumerate(reversed(digits))` 로 뒤에서부터 보면서 홀수 번째 (i % 2) 는 두 배, 9보다 크면 9를 빼요. 다 더해 `% 10 == 0`. 확인: `python3 -c \"from mask import luhn; print(luhn('4242424242424242'), luhn('4242424242424241'))\"` 가 `True False` 면 그대로 `> answers/luhn.txt`",
        check: [
          { file: 'answers/luhn.txt', contains: 'True False' },
          { file: 'mask.py', contains: '% 10' },
        ],
        solve: [
          { edit: { file: 'mask.py', find: LUHN_BUG, replace: LUHN_FIX } },
          sh(
            `python3 -c "from mask import luhn; print(luhn('4242424242424242'), luhn('4242424242424241'))" > answers/luhn.txt`,
          ),
        ],
        note: '한 자리만 잘못 눌러도 걸리게 만든 셈이에요. 덕분에 우리도 카드만 골라낼 수 있어요.',
      },
      fixCode(
        '카드 · 주민번호 · 휴대전화만, 다른 숫자는 그대로',
        'mask.py',
        'test_mask.py',
        BUG,
        FIX,
        '앞뒤에 숫자가 더 붙어 있으면 안 되니 `(?<!\\d)` 와 `(?!\\d)` 로 감싸요. 카드는 `\\d{4}([- ]?)\\d{4}\\1\\d{4}\\1\\d{4}` 로 찾아, 바꿀 때 함수로 숫자만 모아 luhn 을 봐요. 전화는 `01\\d` 로 시작하는 것만.',
        '정규식은 모양을 찾고, 룬 검사는 진짜인지를 봐요.',
      ),
      {
        label: 'logs 에 이미 쌓인 번호 가리기 (test_clean.py)',
        hint: '`python3 clean.py` 다음 `python3 test_clean.py`. 눈으로도 봐요: `cat logs/pay.log`',
        check: [{ pythonPass: 'test_clean.py' }],
        solve: [sh('python3 clean.py'), sh('cat logs/pay.log'), sh('python3 test_clean.py')],
        note: '주문번호는 그대로예요. 내일 장애가 나도 찾을 수 있어요.',
      },
      fixCode(
        '처음부터 카드 번호를 통째로 안 찍게',
        'pay.py',
        'test_pay.py',
        PAY_BUG,
        PAY_FIX,
        '`grep -n card pay.py`. `card` 를 그대로 넣지 말고 `card[-4:]` 만 넣어요.',
        '가리는 코드는 마지막 그물이에요. 찍는 자리에서 안 찍는 게 먼저예요.',
      ),
      writeDoc(
        'RULES.md: 로그에 찍어도 되는 것 "찍기: " (주문번호) 와 안 되는 것 "안 찍기: " (카드, 주민번호)',
        'RULES.md',
        ['찍기: 주문번호, 시각, 결과, 카드 뒤 네 자리', '안 찍기: 카드 번호, 주민번호, 비밀번호, 전화번호 가운데'],
        ['찍기: ', '주문번호', '안 찍기: ', '주민번호'],
        '두 줄이면 돼요.',
        '다음에 로그를 쓰는 사람이 보고 따라 해요.',
      ),
      saveWork(
        ['mask.py', 'pay.py', 'test_mask.py', 'test_pay.py', 'RULES.md'],
        'fix: 로그의 개인 정보 가리기',
        'logs 는 커밋하지 않아요. 로그는 저장소에 둘 것이 아니에요.',
      ),
    ],
  }
})

export const moreMid1: Dealt[] = [pagingHoles, oneWon, oddCsv, lostStock, maskLogs]
