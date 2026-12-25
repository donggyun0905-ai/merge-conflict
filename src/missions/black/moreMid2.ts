import type { Dealt } from './deal'
import {
  ANSWERS,
  csv,
  edit,
  fixCode,
  job,
  josa,
  lookUp,
  range,
  repo,
  saveWork,
  sh,
  sql,
  sum,
  two,
  values,
  write,
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 미들: 조인과 NULL 의 함정, 몰리는 요청, 겹치는 배치, 큰 표 지우기. */

// ── 1. 부풀려진 매출 ──

export const fanOut = job((pick) => {
  const orders = range(12).map((i) => {
    const items = 1 + ((i * pick(2, 1, 5, 4) + Math.floor(i / 4)) % 3)
    const pays = i % 5 === 4 ? 0 : 1 + ((i * pick(3, 2, 4, 5)) % 2)
    const amount = 1000 * (3 + ((i * pick(7, 5, 3, 11)) % 9))
    return { id: pick(801, 401, 1201, 601) + i, day: `2026-03-${two(1 + (i % 3))}`, items, pays, amount }
  })
  const paid = orders.filter((o) => o.pays)
  /** What the order's items come to; the payments split it in `pays` parts. */
  const TRUE = sum(paid.map((o) => o.amount))
  const SHOWN = sum(paid.map((o) => o.amount * o.items))
  const BLOWN = paid.filter((o) => o.items > 1).map((o) => o.id)
  const NONE = orders.filter((o) => !o.pays).map((o) => o.id)
  const itemRows = orders.flatMap((o) => range(o.items).map((k) => [o.id, k + 1, `상품${k + 1}`, 1 + ((o.id + k) % 3)]))
  const payRows = orders.flatMap((o) =>
    range(o.pays).map((k) => [o.id, k ? '포인트' : '카드', o.pays === 1 ? o.amount : k ? 1000 : o.amount - 1000]),
  )
  const VIEW = (body: string) => `CREATE OR REPLACE VIEW black_fan_daily AS\n${body}`
  const BAD = `SELECT o.day, count(*)::int AS orders, sum(i.qty)::int AS items, sum(p.amount)::int AS paid
FROM black_fan_orders o
JOIN black_fan_items i ON i.order_id = o.id
JOIN black_fan_pays p ON p.order_id = o.id
GROUP BY o.day`
  const GOOD = `SELECT o.day, count(*)::int AS orders, sum(i.qty)::int AS items, sum(coalesce(p.amount, 0))::int AS paid
FROM black_fan_orders o
LEFT JOIN (SELECT order_id, sum(qty) AS qty FROM black_fan_items GROUP BY order_id) i ON i.order_id = o.id
LEFT JOIN (SELECT order_id, sum(amount) AS amount FROM black_fan_pays GROUP BY order_id) p ON p.order_id = o.id
GROUP BY o.day`
  const SETUP = `DROP VIEW IF EXISTS black_fan_daily;
DROP TABLE IF EXISTS black_fan_orders, black_fan_items, black_fan_pays;
CREATE TABLE black_fan_orders (id int PRIMARY KEY, day date NOT NULL);
INSERT INTO black_fan_orders VALUES ${values(orders.map((o) => [o.id, o.day]))};
CREATE TABLE black_fan_items (order_id int NOT NULL, line int NOT NULL, name text NOT NULL, qty int NOT NULL);
INSERT INTO black_fan_items VALUES ${values(itemRows)};
CREATE TABLE black_fan_pays (order_id int NOT NULL, how text NOT NULL, amount int NOT NULL);
INSERT INTO black_fan_pays VALUES ${values(payRows)};
${VIEW(BAD)};`
  return {
    id: 'black-fan-out',
    title: '부풀려진 매출',
    summary:
      '보고서의 매출이 통장보다 많다. 주문 하나에 상품도 여럿, 결제도 여럿이라 이어 붙이는 순간 줄이 곱해졌다. 얼마나 부풀었는지 재고, 먼저 합치고 잇는 뷰로 바꾼다.',
    rank: 'mid',
    skill: 'SQL · 조인',
    chapter: 'sql-join',
    culture: '숫자가 좋을수록 한 번 더 세어 본다',
    names: ['black_fan_daily', 'daily.sql'],
    order: `이번 달 매출 ${SHOWN.toLocaleString('en-US')}원! 통장이랑 안 맞는다고? 은행이 늦게 넣어 주는 거겠지. DISTINCT 붙이면 된다던데 그거나 붙여서 내.`,
    advice:
      'DISTINCT 는 같은 금액으로 두 번 낸 진짜 결제까지 지워요. 줄이 왜 늘었는지 봐요: 상품이 셋이면 결제 한 줄이 세 번 나와요. 주문마다 먼저 합쳐서 한 줄로 만든 다음에 이어요.',
    done: [
      '매출이 줄었는데 왜 통장이랑 맞지? …원래 이거였구나.',
      '작아졌지만 맞는 숫자예요. 이 숫자로는 약속을 해도 돼요.',
    ],
    files: { ...ANSWERS },
    setup: [repo('feat: 하루 매출 뷰', { 'daily.sql': `${VIEW(BAD)};\n` }), { sql: SETUP }],
    steps: [
      lookUp(
        '보고서 (black_fan_daily) 의 paid 를 모두 더한 값',
        'shown.txt',
        [SHOWN],
        { sql: 'SELECT sum(paid) FROM black_fan_daily' },
        '실장이 본 매출이에요.',
      ),
      lookUp(
        '결제 표에 정말 들어온 돈',
        'true.txt',
        [TRUE],
        { sql: 'SELECT sum(amount) FROM black_fan_pays' },
        '잇지 않고 결제 표만 더하면 통장과 같아요.',
      ),
      lookUp(
        '결제가 있고, 이어 붙이면 결제 금액이 부풀려지는 주문 번호',
        'blown.txt',
        BLOWN,
        {
          sql: 'SELECT order_id FROM black_fan_items GROUP BY order_id HAVING count(*) > 1 AND order_id IN (SELECT order_id FROM black_fan_pays) ORDER BY 1',
          hint: '상품이 두 줄 이상이고 결제가 있는 주문이에요. `SELECT order_id FROM black_fan_items GROUP BY order_id HAVING count(*) > 1 …`, 결제가 있는지는 `order_id IN (SELECT order_id FROM black_fan_pays)`',
        },
        '결제 줄이 상품 수만큼 복사돼요. 결제가 둘이면 상품 수도 두 배로 세요.',
      ),
      lookUp(
        '보고서에서 아예 사라진 주문 번호 (결제가 없는 주문)',
        'gone.txt',
        NONE,
        { sql: 'SELECT id FROM black_fan_orders WHERE id NOT IN (SELECT order_id FROM black_fan_pays) ORDER BY 1' },
        'JOIN 은 짝이 없으면 줄을 버려요. 부풀린 것만 고치면 이쪽은 계속 모르고 지나가요.',
      ),
      {
        label:
          'black_fan_daily 를 다시 만들기: 날마다 주문 수 (결제가 없어도), 상품 수, 받은 돈 (없으면 0). 칸 이름은 그대로',
        hint: '상품과 결제를 저마다 `SELECT order_id, sum(…) … GROUP BY order_id` 로 먼저 합쳐 주문마다 한 줄로 만들고, `black_fan_orders o LEFT JOIN (…) i … LEFT JOIN (…) p …` 로 이어요. 없는 돈은 `coalesce(p.amount, 0)`. 칸의 형은 `::int`, `CREATE OR REPLACE VIEW black_fan_daily AS …`',
        check: [
          {
            sqlSame: {
              sql: 'SELECT day, orders, items, paid FROM black_fan_daily ORDER BY day',
              expected: `${GOOD} ORDER BY day`,
            },
          },
        ],
        solve: [sql(VIEW(GOOD)), sql('SELECT * FROM black_fan_daily ORDER BY day')],
        note: '"많은 쪽을 먼저 합치고 나서 잇기". 줄이 늘지 않으니 DISTINCT 가 필요 없어요.',
      },
      {
        label: 'daily.sql 도 지금 뷰와 같게 고치고 main 에 커밋',
        hint: '에디터로 `daily.sql` 을 열어 새 `CREATE OR REPLACE VIEW` 문으로 바꿔요. 다음 `git add daily.sql`, `git commit -m "fix: 먼저 합치고 잇기"`',
        check: [
          { gitSame: { ref: 'main', file: 'daily.sql' } },
          { gitFile: { ref: 'main', file: 'daily.sql', contains: ['LEFT JOIN', 'coalesce'] } },
        ],
        solve: [edit('daily.sql', BAD, GOOD), sh('git add daily.sql'), sh('git commit -m "fix: 먼저 합치고 잇기"')],
        note: 'DB 에만 고치면 다음 배포 때 옛 뷰가 되살아나요.',
      },
    ],
  }
})

// ── 2. 사라진 회원 (NULL) ──

export const nullTrap = job((pick) => {
  const CITY = pick('부산', '대구', '광주', '대전')
  const members = range(16).map((i) => ({
    id: 301 + i,
    email: `user${two(i + 1)}@example.com`,
    city: i % 7 === pick(2, 3, 4, 5) ? null : [CITY, '서울', '인천', '수원'][(i * 3) % 4]!,
  }))
  /** Said no to mail. Two of them did it from the mail's own link, which wrote the address instead of the number. */
  const byId = pick([1, 6, 9], [0, 7, 12], [3, 8, 14], [2, 5, 13])
  const byMail = pick([4, 11], [5, 10], [6, 13], [8, 15])
  const mess = (e: string, k: number) => (k ? ` ${e.toUpperCase()}` : e.replace('user', 'User'))
  const outs = [
    ...byId.map((i) => [members[i]!.id, null]),
    ...byMail.map((i, k) => [null, mess(members[i]!.email, k)]),
  ] as (string | number | null)[][]
  const NO = [...byId, ...byMail].map((i) => members[i]!.id)
  const TARGET = members.filter((m) => !NO.includes(m.id) && m.city !== CITY)
  const SETUP = `DROP TABLE IF EXISTS black_null_members, black_null_optout, black_null_targets;
CREATE TABLE black_null_members (id int PRIMARY KEY, email text NOT NULL, city text);
INSERT INTO black_null_members VALUES ${values(members.map((m) => [m.id, m.email, m.city]))};
CREATE TABLE black_null_optout (member_id int, email text);
INSERT INTO black_null_optout VALUES ${values(outs)};
CREATE TABLE black_null_targets (member_id int PRIMARY KEY);`
  const NOW = `SELECT count(*) FROM black_null_members WHERE id NOT IN (SELECT member_id FROM black_null_optout) AND city <> '${CITY}'`
  const MATCH = `SELECT m.id FROM black_null_optout o JOIN black_null_members m ON m.email = lower(trim(o.email)) WHERE o.member_id IS NULL`
  const RIGHT = `SELECT m.id FROM black_null_members m WHERE NOT EXISTS (SELECT 1 FROM black_null_optout o WHERE o.member_id = m.id) AND m.city IS DISTINCT FROM '${CITY}'`
  return {
    id: 'black-null-trap',
    title: '아무에게도 안 간 메일',
    summary:
      '안내 메일을 보냈는데 받은 사람이 0명이다. 비어 있는 값 하나가 NOT IN 을 통째로 멈췄다. 받지 않겠다고 한 사람을 끝까지 찾아 지키면서, 받을 사람만 정확히 고른다.',
    rank: 'mid',
    skill: 'SQL · NULL',
    chapter: 'sql-select',
    culture: '빈 값은 "아니오" 가 아니라 "모름" 이다',
    names: ['black_null_targets', 'black_null_optout'],
    order: `메일이 한 통도 안 나갔어! NOT IN 인가 뭔가가 문제라며? 그 줄 빼고 전부한테 보내. ${CITY}만 빼고. ${josa(CITY, '은', '는')} 지점이 따로 있으니까.`,
    advice:
      '그 줄을 빼면 "보내지 마세요" 라고 한 사람에게도 가요. 그건 법을 어기는 일이에요. NOT IN 의 목록에 모름 (NULL) 이 하나라도 있으면 답이 모두 "모름" 이 돼요. 도시가 빈 사람도 같은 함정에 빠져 있어요.',
    done: [
      '그냥 다 보냈으면 과태료가 메일 한 통에 얼마라고? …안 보내길 잘했다.',
      '받을 사람은 다 받고, 싫다던 사람은 한 명도 안 받았어요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('docs: 안내 메일', { 'README.md': `# 안내 메일\n받지 않겠다고 한 사람과 ${CITY} 회원은 빼요.\n` }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `지금 조회가 고르는 사람 수: id NOT IN (받지 않겠다는 member_id) 이고 city <> '${CITY}'`,
        'now.txt',
        [0],
        { sql: NOW },
        '"목록에 없나?" 를 물었는데 목록에 모르는 값이 있으니, 누구에게도 "없다" 고 말하지 못해요.',
      ),
      lookUp(
        '번호 없이 이메일로만 받지 않겠다고 한 사람의 회원 번호',
        'hidden.txt',
        byMail.map((i) => members[i]!.id),
        {
          sql: `${MATCH} ORDER BY 1`,
          hint: '`member_id` 가 빈 줄의 이메일을 회원과 맞춰요. 대문자와 빈칸이 섞여 있으니 `lower(trim(o.email))` 로 다듬어서 비교해요.',
        },
        '`WHERE member_id IS NOT NULL` 만 붙이고 끝냈다면 이 두 사람에게는 메일이 갔어요.',
      ),
      {
        label: 'black_null_optout 의 빈 member_id 를 채우기',
        hint: '`UPDATE black_null_optout o SET member_id = m.id FROM black_null_members m WHERE o.member_id IS NULL AND m.email = lower(trim(o.email))`',
        check: [
          {
            sql: 'SELECT member_id FROM black_null_optout ORDER BY 1',
            rows: [...NO].sort((a, b) => a - b).map((id) => [String(id)]),
          },
        ],
        solve: [
          sql(
            'UPDATE black_null_optout o SET member_id = m.id FROM black_null_members m WHERE o.member_id IS NULL AND m.email = lower(trim(o.email))',
          ),
        ],
        note: '모르던 것을 아는 것으로 바꿨어요. 건너뛰는 것보다 채우는 게 먼저예요.',
      },
      lookUp(
        `도시가 비어서 city <> '${CITY}' 에 걸러진 회원 번호 (받지 않겠다고 한 사람은 빼고)`,
        'nocity.txt',
        members.filter((m) => m.city === null && !NO.includes(m.id)).map((m) => m.id),
        {
          sql: 'SELECT id FROM black_null_members m WHERE city IS NULL AND NOT EXISTS (SELECT 1 FROM black_null_optout o WHERE o.member_id = m.id) ORDER BY 1',
        },
        `"${josa(CITY, '이', '가')} 아니다" 도 모르면 참이 아니에요. NOT IN 만 고치면 이 사람들은 계속 빠져요.`,
      ),
      {
        label: `black_null_targets 에 받을 사람 넣기: 받지 않겠다고 하지 않았고 ${josa(CITY, '이', '가')} 아닌 사람 (도시를 모르는 사람은 받아요)`,
        hint: `\`NOT EXISTS (SELECT 1 FROM black_null_optout o WHERE o.member_id = m.id)\` 와 \`m.city IS DISTINCT FROM '${CITY}'\` 로 골라 \`INSERT INTO black_null_targets SELECT …\``,
        check: [
          {
            sql: 'SELECT member_id FROM black_null_targets ORDER BY 1',
            rows: TARGET.map((m) => [String(m.id)]),
          },
        ],
        solve: [sql(`INSERT INTO black_null_targets ${RIGHT}`), sql('SELECT count(*) FROM black_null_targets')],
        note: '`NOT EXISTS` 와 `IS DISTINCT FROM` 은 빈 값이 있어도 참 · 거짓으로 답해요.',
      },
      {
        label: '다시는 빈 번호가 못 들어오게 black_null_optout.member_id 에 NOT NULL',
        hint: '`ALTER TABLE black_null_optout ALTER COLUMN member_id SET NOT NULL`',
        check: [
          {
            sql: "SELECT is_nullable FROM information_schema.columns WHERE table_name = 'black_null_optout' AND column_name = 'member_id'",
            rows: [['NO']],
          },
        ],
        solve: [sql('ALTER TABLE black_null_optout ALTER COLUMN member_id SET NOT NULL')],
        note: '메일 속 링크가 번호를 안 넣으면 이제 바로 에러가 나요. 조용히 틀리는 것보다 나아요.',
      },
      (() => {
        const lines = [
          `보낼 사람: ${TARGET.length}명`,
          `안 보낼 사람: 받지 않겠다고 한 ${NO.length}명, ${CITY} 지점 회원`,
          'NOT IN 대신 NOT EXISTS 를 써요. 목록에 빈 값이 하나만 있어도 NOT IN 은 아무도 못 골라요.',
        ]
        return {
          label: 'SEND.md: "보낼 사람: n명" 과 "NOT EXISTS" 를 쓰는 까닭 한 줄, 그리고 main 에 커밋',
          hint: '사람 수는 `SELECT count(*) FROM black_null_targets`. 쓴 다음 `git add SEND.md`, `git commit -m "docs: 메일 대상"`',
          check: [
            { gitFile: { ref: 'main', file: 'SEND.md', contains: [`보낼 사람: ${TARGET.length}명`, 'NOT EXISTS'] } },
          ],
          solve: [...write('SEND.md', lines), sh('git add SEND.md'), sh('git commit -m "docs: 메일 대상"')],
          note: '보내기 전에 사람 수를 적어 두면, 0명이거나 전부일 때 누구나 멈출 수 있어요.',
        }
      })(),
    ],
  }
})

// ── 3. 재시도 폭풍 ──

export const retryStorm = job((pick) => {
  const V = pick(
    ['app-3.2', 'app-3.1', 'web'],
    ['app-5.0', 'app-4.9', 'web'],
    ['ios-7', 'ios-6', 'web'],
    ['pos-2.4', 'pos-2.3', 'web'],
  )
  const PEAK = pick(24, 31, 18, 27)
  const rows: [number, string, string, number][] = []
  for (const s of range(40)) {
    const down = s >= PEAK - 10 && s <= PEAK + 4
    const first = 3 + ((s * pick(3, 5, 2, 7)) % 3)
    for (const k of range(first)) rows.push([s, V[k % 3]!, 'first', down ? 503 : 200])
    if (down) {
      const n = s === PEAK ? 46 : 6 + (s - PEAK + 10) * 2
      for (const k of range(n)) rows.push([s, k % 9 === 8 ? V[1]! : V[0]!, 'retry', 503])
    }
  }
  const FIRST = rows.filter((r) => r[2] === 'first').length
  const at = (s: number) => rows.filter((r) => r[0] === s).length
  const MOST = Math.max(...range(40).map(at))
  const TOP = range(40).filter((s) => at(s) === MOST)[0]!
  const TIMES = (rows.length / FIRST).toFixed(1)
  const BUG = `    while True:
        status, body = send()
        if status == 200:
            return body
        wait(1)
`
  const FIX = `    for n in range(tries):
        status, body = send()
        if status == 200:
            return body
        if status not in (429, 502, 503, 504) or n == tries - 1:
            break
        most = min(cap, base * 2 ** n)
        wait(max(rand() * most, body if status == 429 else 0))
    raise GaveUp(status)
`
  return {
    id: 'black-retry-storm',
    title: '재시도 폭풍',
    summary:
      '잠깐 아팠던 서버가 15분이나 못 일어났다. 다 같이 1초마다 다시 부르는 앱이 서버를 계속 눌렀다. 누가 얼마나 불렀는지 세고, 물러서고 흩어지고 포기할 줄 아는 재시도로 바꾼다.',
    rank: 'mid',
    skill: 'Python · 로그 · 재시도',
    chapter: 'python-rate-limit',
    culture: '아픈 서버를 다 같이 두드리지 않는다',
    names: ['retry.py', 'LIMITS.md'],
    order: '서버가 죽으면 앱이 더 빨리 다시 불러야지. 1초는 느려. 0.1초로 줄이고 될 때까지 계속!',
    advice:
      '서버가 못 일어난 까닭이 바로 그 재시도예요. 기다리는 시간을 두 배씩 늘리고, 모두가 같은 때에 몰리지 않게 무작위로 흩고, 몇 번 안에 안 되면 손님께 말해요. 그리고 400 같은 답은 백 번 물어도 같아요.',
    done: [
      '서버가 30초 만에 일어났다고? 우리가 안 괴롭혀서?',
      '손님 화면에는 "잠시 뒤 다시 해 주세요" 가 떠요. 돌아가는 동그라미보다 정직해요.',
    ],
    files: {
      ...ANSWERS,
      'requests.csv': csv('second,client,kind,status', rows),
      'test_retry.py': `"""retry.py 테스트. 실행: python3 test_retry.py (테스트는 고치지 마세요)"""
from retry import GaveUp, call


def run(answers, rand=lambda: 1.0, **kw):
    left, waits = list(answers), []

    def send():
        assert left, '너무 많이 불렀어요'
        return left.pop(0)

    try:
        got = call(send, waits.append, rand, **kw)
    except GaveUp as e:
        got = f'포기 {e}'
    return got, waits


assert run([(200, 'ok')]) == ('ok', [])
assert run([(503, None), (503, None), (200, 'ok')]) == ('ok', [1.0, 2.0]), '1초, 2초로 늘려요'
assert run([(503, None)] * 5) == ('포기 503', [1.0, 2.0, 4.0, 8.0]), '다섯 번이면 포기, 마지막 뒤에는 기다리지 않아요'
assert run([(504, None)] * 7, tries=7, cap=10)[1] == [1.0, 2.0, 4.0, 8.0, 10.0, 10.0], '10초보다 길게는 안 기다려요'
assert run([(503, None), (200, 'ok')], rand=lambda: 0.25) == ('ok', [0.25]), '0 과 그 시간 사이에서 무작위로'
assert run([(400, None)]) == ('포기 400', []), '잘못 보낸 것은 다시 보내도 같아요'
assert run([(404, None)]) == ('포기 404', [])
assert run([(429, 7), (200, 'ok')]) == ('ok', [7]), '서버가 7초 뒤에 오라면 적어도 7초'
assert run([(429, 0), (200, 'ok')], rand=lambda: 0.5) == ('ok', [0.5])
print('OK — retry')
`,
    },
    setup: [
      repo('feat: 다시 부르기', {
        'retry.py': `"""서버를 부르고, 안 되면 다시 불러요."""


class GaveUp(Exception):
    pass


def call(send, wait, rand, tries=5, base=1.0, cap=30.0):
    """send() 는 (상태, 내용). 200 이면 내용을 돌려줘요.

    - 429, 502, 503, 504 만 다시 불러요. 모두 합쳐 tries 번까지.
    - n 번째 (0부터) 실패 뒤에는 rand() * min(cap, base * 2**n) 초를 wait 해요. rand() 는 0~1.
    - 429 의 내용은 "이만큼 (초) 뒤에 오세요" 예요. 적어도 그만큼 기다려요.
    - 끝내 안 되면 GaveUp(상태). 더 안 부를 거면 기다리지도 않아요.
    """
${BUG}`,
      }),
    ],
    steps: [
      lookUp(
        '요청이 가장 많이 몰린 초 (second)',
        'peak.txt',
        [TOP],
        {
          sh: ["awk -F, 'NR > 1 {n[$1]++} END {for (s in n) print n[s], s}' requests.csv | sort -rn | head -3"],
        },
        `그 1초에 ${MOST}개가 왔어요. 보통은 서너 개예요.`,
      ),
      lookUp(
        '모든 요청 ÷ 처음 부른 (first) 요청, 소수 한 자리 (몇 배로 불어났나)',
        'times.txt',
        [TIMES],
        {
          sh: [
            `awk -F, 'NR > 1 {all++} $3 == "first" {one++} END {printf "%.1f\\n", all / one}' requests.csv > answers/times.txt`,
            'cat answers/times.txt',
          ],
        },
        '손님은 그대로인데 서버가 받은 요청만 늘었어요. 우리가 만든 폭풍이에요.',
      ),
      lookUp(
        '다시 부르기를 가장 많이 한 client',
        'who.txt',
        [V[0]!],
        { sh: [`grep retry requests.csv | cut -d, -f2 | sort | uniq -c | sort -rn`] },
        '지난주에 나온 버전이에요. 그 전 버전은 훨씬 얌전했어요.',
      ),
      fixCode(
        '물러서고, 흩어지고, 포기할 줄 아는 재시도',
        'retry.py',
        'test_retry.py',
        BUG,
        FIX,
        '⟦`for n in range(tries)` 로 돌면서: 200 이면 return, 다시 부를 상태가 아니거나 마지막이면 `break`, 아니면 `rand() * min(cap, base * 2 ** n)` 를 기다려요 (429 는 body 와 비교해 큰 쪽). 끝에 `raise GaveUp(status)`.¦`tries` 번까지 돌면서: 200 이면 return, 다시 부를 상태가 아니거나 마지막이면 `break`. 아니면 갈수록 두 배로 늘되 `cap` 을 넘지 않는 시간에 `rand()` 를 곱해 기다려요 (429 는 body 와 비교해 큰 쪽). 끝까지 안 되면 `GaveUp`.⟧',
        '두 배씩만 늘리면 모두가 같은 때에 또 몰려요. 무작위로 흩어야 봉우리가 눌려요.',
      ),
      lookUp(
        '새 규칙이면 손님 한 명이 최악의 경우 기다리는 시간의 합 (초, 다섯 번 · 무작위가 늘 1 일 때)',
        'worst.txt',
        [15],
        {
          sh: [
            'python3 -c "print(sum(min(30, 2 ** n) for n in range(4)))" > answers/worst.txt',
            'cat answers/worst.txt',
          ],
          hint: '다섯 번 부르면 기다리는 것은 네 번: 1 + 2 + 4 + 8. `python3 -c "print(sum(min(30, 2 ** n) for n in range(4)))" > answers/worst.txt`',
        },
        '이보다 길면 손님은 이미 앱을 껐어요. 그래서 다섯 번에서 멈춰요.',
      ),
      writeDoc(
        'LIMITS.md: "다시 부르는 상태: " (429, 502, 503, 504), "횟수: 5", "안 되면: " 세 줄',
        'LIMITS.md',
        [
          '다시 부르는 상태: 429, 502, 503, 504',
          '횟수: 5, 기다림은 두 배씩 (30초까지) 무작위로',
          '안 되면: 손님께 잠시 뒤 다시 해 달라고 보여 주고 멈춰요',
        ],
        ['다시 부르는 상태: ', '503', '횟수: 5', '안 되면: '],
        '앱 팀 · 웹 팀이 같은 규칙을 쓰게요.',
        '재시도는 팀마다 따로 정하면 겹쳐서 곱해져요. 3번씩 세 층이면 27번이에요.',
      ),
      saveWork(
        ['retry.py', 'test_retry.py', 'LIMITS.md'],
        'fix: 물러서는 재시도',
        '다음에 서버가 아프면 우리가 먼저 비켜 줘요.',
      ),
    ],
  }
})

// ── 4. 겹쳐 도는 배치 ──

export const lapped = job((pick) => {
  const EVERY = 10
  const minutes = pick(
    [4, 6, 25, 5, 7, 4, 13, 6, 5, 8, 4, 6],
    [5, 14, 6, 4, 32, 5, 6, 7, 4, 5, 8, 6],
    [6, 5, 4, 22, 7, 5, 6, 12, 6, 4, 5, 7],
    [4, 35, 5, 6, 4, 7, 5, 6, 15, 4, 6, 5],
  )
  const clock = (m: number) => `${two(1 + Math.floor(m / 60))}:${two(m % 60)}`
  const runs = minutes.map((d, i) => ({ id: i + 1, from: i * EVERY, to: i * EVERY + d }))
  /** Began while any earlier run was still going, not only the one right before. */
  const LAP = runs.filter((r) => runs.some((e) => e.id < r.id && e.to > r.from)).map((r) => r.id)
  const NAIVE = runs.filter((r, i) => i && runs[i - 1]!.to > r.from).length
  const LONG = Math.max(...minutes)
  const people = range(9).map((i) => ({ member: 61 + i, points: 100 * (1 + ((i * pick(3, 7, 5, 4)) % 6)) }))
  const twice = pick([0, 3, 7], [1, 4, 8], [2, 5, 6], [0, 5, 8]).map((i) => people[i]!)
  const EXTRA = sum(twice.map((p) => p.points))
  const SETUP = `DROP TABLE IF EXISTS black_lap_points;
CREATE TABLE black_lap_points (id serial PRIMARY KEY, member int NOT NULL, order_no int NOT NULL, points int NOT NULL, run int NOT NULL);
INSERT INTO black_lap_points (member, order_no, points, run) VALUES ${values([
    ...people.map((p, i) => [p.member, 4000 + i, p.points, LAP[0]! - 1]),
    ...twice.map((p) => [p.member, 4000 + people.indexOf(p), p.points, LAP[0]!]),
  ])};`
  const BUG = `    if store.get(KEY) is None:
        store.set(KEY, me)
        return True
    return False


def unlock(store, me):
    store.delete(KEY)
`
  const FIX = `    held = store.get(KEY)
    if held is not None and held[1] > now:
        return False
    return store.swap(KEY, held, (me, now + LEASE))


def unlock(store, me):
    held = store.get(KEY)
    if held is not None and held[0] == me:
        store.swap(KEY, held, None)
`
  return {
    id: 'black-lapped-batch',
    title: '겹쳐 도는 배치',
    summary:
      '10분마다 도는 적립 배치가 가끔 앞의 것이 끝나기 전에 또 시작한다. 두 번 쌓인 포인트를 찾아 되돌리고, 하나만 돌게 하는 자물쇠를 죽어도 풀리게 만든다.',
    rank: 'mid',
    skill: '크론 · Python · SQL',
    chapter: 'linux-cron',
    culture: '한 번 할 일은 한 번만 한다',
    names: ['lock.py', 'crontab.txt', 'black_lap_points'],
    order: '포인트가 늦게 쌓인다는 민원이야. 배치를 1분마다 돌려. 자주 돌면 빨라지잖아.',
    advice:
      '한 번이 아주 오래 걸리는 날도 있는데 1분마다 켜면 수십 개가 함께 돌아요. 앞의 것이 아직이면 이번에는 쉬게 해요. 자물쇠는 잡은 채로 죽는 날도 생각해야 해요. 그리고 바로 앞 하나만 보지 말고, 더 전에 시작한 것도 봐요.',
    done: [
      '두 번 받은 손님이 양심적으로 연락 줬대. 우리보다 낫네.',
      '이제 배치가 중간에 죽어도 다음 것이 이어받아요. 자물쇠에 끝나는 시각이 있으니까요.',
    ],
    files: {
      ...ANSWERS,
      'runs.csv': csv(
        'run,start,end,minutes',
        runs.map((r) => [r.id, clock(r.from), clock(r.to), r.to - r.from]),
      ),
      'test_lock.py': `"""lock.py 테스트. 실행: python3 test_lock.py (테스트는 고치지 마세요)"""
from lock import KEY, LEASE, lock, unlock


class Store:
    def __init__(self):
        self.d, self.sneak = {}, None

    def get(self, k):
        seen = self.d.get(k)
        if self.sneak:
            self.d[k], self.sneak = self.sneak, None  # 본 바로 뒤에 남이 먼저 잡아요
        return seen

    def swap(self, k, old, new):
        """지금 값이 old 일 때만 new 로 (None 이면 지움). 바꿨으면 True."""
        if self.d.get(k) != old:
            return False
        if new is None:
            self.d.pop(k, None)
        else:
            self.d[k] = new
        return True


s = Store()
assert lock(s, 'a', 0) is True
assert lock(s, 'b', 60) is False, '앞의 것이 도는 중이면 쉬어요'
unlock(s, 'a')
assert lock(s, 'b', 61) is True, '끝나면 바로 다음이 잡아요'
assert lock(s, 'c', 61 + LEASE - 1) is False
assert lock(s, 'c', 61 + LEASE) is True, 'b 가 잡은 채로 죽었어요. 시간이 지나면 풀려요'
unlock(s, 'b')
assert lock(s, 'd', 61 + LEASE + 1) is False, '늦게 돌아온 b 가 c 의 자물쇠를 풀면 안 돼요'
s = Store()
s.sneak = ('x', 9999)
assert lock(s, 'y', 0) is False and s.d[KEY] == ('x', 9999), '둘이 함께 봤으면 하나만 잡아요'
unlock(Store(), 'z')
print('OK — lock')
`,
    },
    setup: [
      repo('feat: 적립 배치', {
        'lock.py': `"""한 번에 하나만 돌게 하는 자물쇠. 값은 (잡은 이름, 풀리는 시각 초)."""

KEY = 'points-batch'
LEASE = 3600


def lock(store, me, now):
    """잡았으면 True. 남이 잡고 있어도 풀리는 시각이 됐으면 내가 잡아요. 바꿀 때는 store.swap 으로."""
${BUG}`,
        'crontab.txt': '*/10 * * * * python3 points.py\n',
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '가장 오래 걸린 실행은 몇 분',
        'long.txt',
        [LONG],
        {
          sh: ["awk -F, 'NR > 1 && $4 > m {m = $4} END {print m}' runs.csv > answers/long.txt", 'cat answers/long.txt'],
        },
        '보통은 5분인데, 월말처럼 주문이 많으면 10분을 훌쩍 넘어요.',
      ),
      lookUp(
        '앞의 실행이 하나라도 아직 도는데 시작한 실행 번호 (run)',
        'lapped.txt',
        LAP,
        {
          sh: [
            `awk -F, 'NR > 1 {s = NR * ${EVERY}; if (s < last) print $1; if (s + $4 > last) last = s + $4}' runs.csv > answers/lapped.txt`,
            'cat answers/lapped.txt',
          ],
          hint: `시작은 ${EVERY}분마다예요. 지금까지의 끝 시각 중 가장 늦은 것을 기억하며 비교해요: \`awk -F, 'NR > 1 {s = NR * ${EVERY}; if (s < last) print $1; if (s + $4 > last) last = s + $4}' runs.csv > answers/lapped.txt\``,
        },
        `바로 앞 것하고만 비교하면 ${NAIVE}개로 보여요. 길게 도는 하나가 여러 개와 겹쳐요.`,
      ),
      lookUp(
        '두 번 쌓인 포인트를 모두 더하면 (한 번은 맞는 것이니 빼고)',
        'extra.txt',
        [EXTRA],
        {
          sql: 'SELECT sum(points) FROM (SELECT points, row_number() OVER (PARTITION BY order_no ORDER BY id) AS n FROM black_lap_points) t WHERE n > 1',
        },
        '같은 주문 번호가 두 실행 (run) 에서 한 번씩 들어갔어요.',
      ),
      {
        label: '두 번째로 쌓인 줄을 지우고, 주문 번호 (order_no) 가 다시는 두 번 못 들어가게',
        hint: '`DELETE FROM black_lap_points a USING black_lap_points b WHERE a.order_no = b.order_no AND a.id > b.id` 다음 `ALTER TABLE black_lap_points ADD UNIQUE (order_no)`',
        check: [
          {
            sql: 'SELECT member, points FROM black_lap_points ORDER BY 1',
            rows: people.map((p) => [String(p.member), String(p.points)]),
          },
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_lap_points' AND indexdef LIKE 'CREATE UNIQUE%(order_no)'",
            rows: [['true']],
          },
        ],
        solve: [
          sql('DELETE FROM black_lap_points a USING black_lap_points b WHERE a.order_no = b.order_no AND a.id > b.id'),
          sql('ALTER TABLE black_lap_points ADD UNIQUE (order_no)'),
        ],
        note: '자물쇠가 고장 나도 표가 막아요. 막는 곳이 둘이면 밤에 잘 수 있어요.',
      },
      fixCode(
        '죽어도 풀리고, 남의 것은 안 푸는 자물쇠',
        'lock.py',
        'test_lock.py',
        BUG,
        FIX,
        '⟦값을 `(me, now + LEASE)` 로 넣어요. 잡혀 있고 아직 시각 전이면 False, 아니면 `store.swap(KEY, 본 값, 새 값)` 의 답을 그대로 돌려줘요. unlock 은 이름이 나일 때만 `swap(KEY, 본 값, None)`.¦값에는 누가, 언제까지인지를 함께 넣어요. 잡혀 있고 아직 시각 전이면 False, 아니면 본 값 그대로일 때만 바꾸는 `store.swap` 의 답을 돌려줘요. unlock 은 이름이 나일 때만 같은 방법으로 비워요.⟧',
        '끝나는 시각이 없는 자물쇠는 언젠가 배치를 영영 멈춰요. 그것도 아무도 모르게요.',
      ),
      {
        label:
          'crontab.txt: 10분마다 그대로 두되, 앞의 것이 돌면 쉬게 flock 으로 감싸기 (자물쇠 파일 /tmp/points.lock)',
        hint: '`echo "*/10 * * * * flock -n /tmp/points.lock python3 points.py" > crontab.txt`. `-n` 은 "못 잡으면 기다리지 말고 그만" 이에요.',
        check: [
          { lines: { file: 'crontab.txt', equals: ['*/10 * * * * flock -n /tmp/points.lock python3 points.py'] } },
        ],
        solve: [
          sh('echo "*/10 * * * * flock -n /tmp/points.lock python3 points.py" > crontab.txt'),
          sh('cat crontab.txt'),
        ],
        note: '`-n` 이 없으면 줄을 서서 기다려요. 밀린 배치가 새벽 내내 줄줄이 돌아요.',
      },
      saveWork(
        ['lock.py', 'test_lock.py', 'crontab.txt'],
        'fix: 한 번에 하나만 도는 배치',
        '서버가 둘이면 flock 은 서버마다 따로예요. 그때는 lock.py 가 일해요.',
      ),
    ],
  }
})

// ── 5. 큰 표 지우기 ──

export const bigDelete = job((pick) => {
  const OLD = pick(1370, 1240, 1430, 1180)
  const KEEP = 260
  const HOLD = pick(23, 31, 17, 28)
  const BATCH = 200
  const SETUP = `DROP TABLE IF EXISTS black_big_log, black_big_hold;
CREATE TABLE black_big_log (id int PRIMARY KEY, day date NOT NULL, member int NOT NULL, note text NOT NULL);
INSERT INTO black_big_log SELECT g, CASE WHEN g <= ${OLD} THEN date '2024-01-01' + (g % 300) ELSE date '2026-01-01' + (g % 70) END, g % 97, 'log' FROM generate_series(1, ${OLD + KEEP}) g;
CREATE TABLE black_big_hold (member int PRIMARY KEY, why text NOT NULL);
INSERT INTO black_big_hold VALUES (${HOLD}, '분쟁 중: 끝날 때까지 지우지 않기');`
  const held = range(OLD).filter((i) => (i + 1) % 97 === HOLD).length
  const GONE = OLD - held
  const ROUNDS = Math.ceil(GONE / BATCH)
  const WHERE = `day < date '2025-03-01' AND member NOT IN (SELECT member FROM black_big_hold)`
  const BUG = `    return db.delete(where_old, None)
`
  const FIX = `    total = 0
    while True:
        if db.lag() > MAX_LAG:
            db.sleep(5)
            continue
        n = db.delete(where_old, BATCH)
        total += n
        if n < BATCH:
            return total
        db.sleep(1)
`
  const ONE = `DELETE FROM black_big_log WHERE id IN (SELECT id FROM black_big_log WHERE ${WHERE} ORDER BY id LIMIT ${BATCH})`
  return {
    id: 'black-big-delete',
    title: '한 번에 지우면 멈춰요',
    summary:
      '1년 지난 기록을 지우라는데, 한 문장으로 지우면 표가 잠기고 복제본이 밀린다. 지우면 안 되는 줄을 가려내고, 조금씩 쉬어 가며 지우는 코드로 치운다.',
    rank: 'mid',
    skill: 'SQL · Python · 운영',
    chapter: 'sql-change',
    culture: '큰 일은 멈출 수 있게 잘라서 한다',
    names: ['purge.py', 'black_big_log', 'black_big_hold'],
    order: '디스크 비용이 아까워. 오래된 로그 DELETE 한 줄로 싹 지워. 낮에 해도 되지? 10초면 되잖아.',
    advice:
      '한 문장이 끝날 때까지 다른 일이 다 기다려요. 중간에 멈추면 처음부터 되돌리느라 또 그만큼 걸리고요. 200줄씩 지우고 쉬어요. 그리고 지우기 전에 black_big_hold 를 꼭 봐요. 분쟁 중인 기록은 법으로 남겨야 해요.',
    done: [
      '낮에 지웠는데 아무도 몰랐어? 그럼 더 지울까? 아, 농담이야. 농담.',
      '아무도 모르게 끝난 게 제일 잘된 거예요. 남길 것도 남겼고요.',
    ],
    files: {
      ...ANSWERS,
      'test_purge.py': `"""purge.py 테스트. 실행: python3 test_purge.py (테스트는 고치지 마세요)"""
from purge import BATCH, MAX_LAG, purge


class Db:
    def __init__(self, rows, lags=()):
        self.rows, self.lags, self.did = rows, list(lags), []

    def lag(self):
        return self.lags.pop(0) if self.lags else 0

    def sleep(self, s):
        assert s > 0
        self.did.append('쉼')
        assert len(self.did) < 500, '끝나지 않아요'

    def delete(self, where, limit):
        assert limit is not None and limit <= BATCH, '한 번에 다 지우면 표가 잠겨요'
        n = min(limit, self.rows)
        self.rows -= n
        self.did.append(n)
        return n


db = Db(BATCH * 2 + 30)
assert purge(db, 'old') == BATCH * 2 + 30
assert db.did == [BATCH, '쉼', BATCH, '쉼', 30], db.did
db = Db(BATCH)
assert purge(db, 'old') == BATCH and db.rows == 0, '딱 맞아떨어져도 끝나요'
assert purge(Db(0), 'old') == 0
db = Db(10, lags=[MAX_LAG + 1, MAX_LAG + 9, MAX_LAG])
assert purge(db, 'old') == 10
assert db.did == ['쉼', '쉼', 10], '복제본이 밀리면 지우지 말고 쉬어요'
print('OK — purge')
`,
    },
    setup: [
      repo('feat: 오래된 기록 지우기', {
        'purge.py': `"""오래된 기록을 지워요."""

BATCH = ${BATCH}
MAX_LAG = 10


def purge(db, where_old):
    """지운 줄 수를 돌려줘요.

    - 한 번에 BATCH 줄까지만: db.delete(where_old, BATCH) 는 지운 줄 수를 돌려줘요.
    - 한 묶음을 꽉 채워 지웠으면 db.sleep(1) 하고 계속. 덜 지웠으면 끝이에요.
    - 지우기 전마다 db.lag() (복제본이 밀린 초) 를 봐요. MAX_LAG 보다 크면 db.sleep(5) 하고 다시 봐요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '2025-03-01 보다 오래된 줄 수',
        'old.txt',
        [OLD],
        { sql: "SELECT count(*) FROM black_big_log WHERE day < date '2025-03-01'" },
        '진짜 표라면 천만 줄이에요. 여기서는 작게 연습해요.',
      ),
      lookUp(
        '그중 지우면 안 되는 줄 수 (black_big_hold 의 회원)',
        'hold.txt',
        [held],
        {
          sql: "SELECT count(*) FROM black_big_log WHERE day < date '2025-03-01' AND member IN (SELECT member FROM black_big_hold)",
        },
        '시킨 대로 한 줄로 지웠다면 다음 달 재판에서 낼 기록이 없었어요.',
      ),
      lookUp(
        `남길 것을 빼고 ${BATCH}줄씩 지우면 몇 번 (마지막 덜 찬 묶음까지)`,
        'rounds.txt',
        [ROUNDS],
        {
          sh: [
            `python3 -c "import math; print(math.ceil((${OLD} - ${held}) / ${BATCH}))" > answers/rounds.txt`,
            'cat answers/rounds.txt',
          ],
          hint: `(오래된 줄 − 남길 줄) ÷ ${BATCH} 을 올림해요. \`python3 -c "import math; print(math.ceil((오래된 줄 - 남길 줄) / ${BATCH}))" > answers/rounds.txt\``,
        },
        '한 번이 0.1초면 사이사이 다른 손님이 지나갈 수 있어요.',
      ),
      fixCode(
        '조금씩, 쉬어 가며, 밀리면 기다리며',
        'purge.py',
        'test_purge.py',
        BUG,
        FIX,
        '`while True` 안에서: 밀렸으면 `db.sleep(5)` 하고 `continue`. `n = db.delete(where_old, BATCH)` 를 더하고, `n < BATCH` 면 return, 아니면 `db.sleep(1)`.',
        '언제 멈춰도 괜찮은 코드예요. 멈춘 데서 다시 부르면 이어져요.',
      ),
      {
        label: `첫 묶음만 지워 보기: 남길 회원을 빼고 id 가 작은 것부터 ${BATCH}줄 (남은 오래된 줄 수가 맞아야 해요)`,
        hint: `PostgreSQL 의 DELETE 에는 LIMIT 가 없어서 안쪽에서 골라요: \`${ONE}\``,
        check: [
          {
            sql: `SELECT (count(*) <= ${OLD - BATCH})::text, (count(*) FILTER (WHERE member IN (SELECT member FROM black_big_hold)))::text FROM black_big_log WHERE day < date '2025-03-01'`,
            rows: [['true', String(held)]],
          },
          { sql: "SELECT count(*)::text FROM black_big_log WHERE day >= date '2025-03-01'", rows: [[String(KEEP)]] },
        ],
        solve: [sql(ONE)],
        note: '한 묶음 지우고 화면이 멀쩡한지 봐요. 그다음에 나머지를 돌려요.',
      },
      {
        label: '나머지도 끝까지 지우기 (남길 회원의 줄은 그대로)',
        hint: `같은 문장을 0줄이 지워질 때까지 되풀이해요. 여기서는 묶어서 해도 돼요: \`DELETE FROM black_big_log WHERE ${WHERE}\``,
        check: [
          { sql: "SELECT count(*)::text FROM black_big_log WHERE day < date '2025-03-01'", rows: [[String(held)]] },
          { sql: 'SELECT count(*)::text FROM black_big_log', rows: [[String(KEEP + held)]] },
        ],
        solve: [...range(ROUNDS - 1).map(() => sql(ONE)), sql('SELECT count(*) FROM black_big_log')],
        note: '지운 자리는 바로 디스크로 돌아오지 않아요. 새 줄이 그 자리를 다시 써요.',
      },
      writeDoc(
        'PURGE.md: "남긴 것: " (몇 줄, 왜) 와 "멈추는 법: " 두 줄',
        'PURGE.md',
        [
          `남긴 것: ${held}줄, 분쟁 중인 회원 ${HOLD}의 기록`,
          '멈추는 법: 언제든 끄면 돼요. 다시 켜면 남은 것부터 이어져요',
        ],
        ['남긴 것: ', String(held), '멈추는 법: '],
        '남긴 줄 수는 `cat answers/hold.txt`.',
        '다음 달에 다른 사람이 "왜 이건 안 지웠지" 하고 지워 버리지 않게요.',
      ),
      saveWork(['purge.py', 'test_purge.py', 'PURGE.md'], 'feat: 조금씩 지우기', '이제 매달 밤에 스스로 돌아요.'),
    ],
  }
})

export const moreMid2: Dealt[] = [fanOut, nullTrap, retryStorm, lapped, bigDelete]
