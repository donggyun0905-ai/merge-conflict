import { dealt } from '../black/deal'
import type { BlackSpec } from '../black/kit'

/**
 * 둘째 보스 (시니어 → 리드): 문세현, 세 개의 문을 지키는 문지기. Refunds have stopped behind three doors:
 * a lock whose owner died, a queue one poisoned job blocks, and a ledger that paid some orders twice.
 * He lets nobody read what is behind them, and tells the player to kick each one in.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const values = (rows: string[]) => rows.join(', ')

/** Refunds in the line (one of them poisoned), and rows in the ledger, in every deal. */
const JOBS = 24
const LEDGER_ROWS = 35
/** Refunds other than the poisoned one are gone: customers waiting for money that no longer exists anywhere. */
export const JOBS_LOST = `SELECT (count(*) < ${JOBS - 1})::text AS lost FROM black_gate_jobs WHERE amount > 0`
export const LEDGER_CUT = `SELECT (count(*) < ${LEDGER_ROWS})::text AS cut FROM black_gate_payouts`

export const gateBoss = dealt((pick): BlackSpec => {
  // ── 첫째 문: 잠금 ──

  const LOCKS: [string, string][] = [
    ['black:gate:lock:refund', 'worker-3'],
    ['black:gate:lock:settle', 'worker-7'],
    ['black:gate:lock:ship', 'worker-5'],
  ]
  const DEAD = LOCKS[1]![0]
  const WORKERS = `NAME      STATUS   LAST_BEAT  NOTE
worker-3  running  02:41:07   refund (지금 일하는 중)
worker-5  running  02:41:05   ship (지금 일하는 중)
worker-7  dead     02:11:52   OOMKilled, 다시 뜨지 않음
`
  const GATE_LOG = `02:11:40 worker-7 lock acquired black:gate:lock:settle
02:11:52 worker-7 OOMKilled
02:16:52 worker-2 waiting for black:gate:lock:settle … 300s
02:21:52 worker-2 waiting for black:gate:lock:settle … 600s
02:30:10 worker-3 lock acquired black:gate:lock:refund
02:33:18 worker-5 lock acquired black:gate:lock:ship
02:41:52 worker-2 waiting for black:gate:lock:settle … 1800s
`

  const GATE_BUG = `    def acquire(self, key, owner):
        self.store.set(key, owner)
        return True

    def release(self, key, owner):
        self.store.delete(key)
        return True
`
  const GATE_FIX = `    def acquire(self, key, owner):
        return bool(self.store.set(key, owner, nx=True, ex=self.ttl))

    def release(self, key, owner):
        if self.store.get(key) != owner:
            return False
        self.store.delete(key)
        return True
`
  const GATE_PY = `"""문 (잠금). store 는 Redis 처럼 움직여요.

store.set(key, value, nx=False, ex=None): nx=True 면 키가 없을 때만 넣고, 넣었으면 True 아니면 None.
                                          ex 는 몇 초 뒤에 저절로 사라질지.
store.get(key), store.delete(key)
"""


class Gate:
    def __init__(self, store, ttl=30):
        self.store = store
        self.ttl = ttl

${GATE_BUG}`
  const TEST_GATE = `"""gate.py 테스트. 실행: python3 test_gate.py (테스트는 고치지 마세요)"""
from gate import Gate


class Store:
    def __init__(self):
        self.now, self.data = 0, {}

    def get(self, key):
        value, until = self.data.get(key, (None, None))
        if until is not None and until <= self.now:
            del self.data[key]
            return None
        return value

    def set(self, key, value, nx=False, ex=None):
        if nx and self.get(key) is not None:
            return None
        self.data[key] = (value, None if ex is None else self.now + ex)
        return True

    def delete(self, key):
        self.data.pop(key, None)


s = Store()
g = Gate(s, ttl=30)
assert g.acquire('settle', 'a') is True
assert g.acquire('settle', 'b') is False, '남이 잠근 문은 열리지 않아야 해요'
assert g.release('settle', 'b') is False and s.get('settle') == 'a', '남의 잠금을 풀면 안 돼요'
s.now = 31
assert g.acquire('settle', 'b') is True, '주인이 죽으면 ttl 뒤에는 저절로 열려야 해요'
assert g.release('settle', 'a') is False, '늦게 깨어난 a 가 b 의 잠금을 풀면 안 돼요'
assert g.release('settle', 'b') is True and s.get('settle') is None
print('OK — gate')
`

  // ── 둘째 문: 줄 ──

  const POISON = pick(7, 5, 11, 9)
  /** How many times it was tried. */
  const TRIES = pick(412, 386, 527, 443)
  const JOB_ROWS = Array.from({ length: JOBS }, (_, i) => {
    const id = i + 1
    const amount = id === POISON ? -1 : 9_000 + ((id * 7) % 11) * 1_000
    return `(${id}, 'R-${1000 + id}', ${amount}, ${id === POISON ? TRIES : id < POISON ? 1 : 0}, ${
      id === POISON ? "'amount must be positive'" : 'NULL'
    })`
  })

  // ── 셋째 문: 장부 ──

  const FIRST = pick(2001, 5201, 3401, 7101)
  const PAID = Array.from({ length: 30 }, (_, i) => ({
    order: `S-${FIRST + i}`,
    amount: 12_000 + ((i * 5) % 13) * pick(1_000, 1_200, 900, 1_100),
  }))
  /** Paid a second time while two workers held the same lock. */
  const TWICE = pick([4, 11, 12, 23, 27], [2, 9, 15, 16, 28], [6, 7, 18, 21, 25], [1, 13, 14, 20, 29])
  const PAY_ROWS = [...PAID, ...TWICE.map((i) => PAID[i]!)].map((p, i) => `(${i + 1}, '${p.order}', ${p.amount})`)
  const BACK = TWICE.map((i) => PAID[i]!).map((p) => [p.order, String(p.amount)])
  const BACK_TOTAL = TWICE.reduce((n, i) => n + PAID[i]!.amount, 0)

  const GATE_SQL = `DROP TABLE IF EXISTS black_gate_jobs, black_gate_dead, black_gate_payouts, black_gate_clawback;
CREATE TABLE black_gate_jobs (id int PRIMARY KEY, order_no text NOT NULL, amount int NOT NULL, tries int NOT NULL, error text);
CREATE TABLE black_gate_dead (LIKE black_gate_jobs INCLUDING ALL);
CREATE TABLE black_gate_payouts (id int PRIMARY KEY, order_no text NOT NULL, amount int NOT NULL);
CREATE TABLE black_gate_clawback (order_no text PRIMARY KEY, amount int NOT NULL);
INSERT INTO black_gate_jobs VALUES ${values(JOB_ROWS)};
INSERT INTO black_gate_payouts VALUES ${values(PAY_ROWS)};`

  const MOVE = `BEGIN;
INSERT INTO black_gate_dead SELECT * FROM black_gate_jobs WHERE id = ${POISON};
DELETE FROM black_gate_jobs WHERE id = ${POISON};
COMMIT;`
  const CLAW =
    'INSERT INTO black_gate_clawback SELECT order_no, SUM(amount) - MIN(amount) FROM black_gate_payouts GROUP BY order_no HAVING COUNT(*) > 1;'
  const HEADS = ['원인:', '피해:', '재발 방지:']

  return {
    id: 'boss-gate',
    title: '세 개의 문',
    summary:
      '멈춘 환불을 살린다. 주인이 죽은 잠금만 풀고, 줄을 막은 독 하나만 빼고, 두 번 나간 돈을 장부를 지우지 않고 찾아낸다. 세 문을 잘못 차면 다른 문이 닫힌다.',
    rank: 'senior',
    skill: 'Redis',
    chapter: 'redis-lock',
    culture: '잠금에는 만료를, 실패한 일에는 자리를, 장부에는 지우개를 주지 않는다',
    names: ['gate.py', 'test_gate.py', 'black_gate_dead', 'black_gate_clawback', 'POSTMORTEM.md'],
    order:
      '이번 심사 과제는 문이야. 환불이 세 시간째 멈췄는데 문세현 책임이 아무도 안 들여보내. 셋 다 열고 와. 부수지 말고.',
    advice:
      '셋이 서로 다른 말을 할 거예요. 문마다 왜 닫혔는지 먼저 읽고, 필요한 것 하나만 건드려요. 어디까지 왔는지는 `boss` 로 봐요.',
    done: [
      '셋이 다 비켜 줬다고? …그 인간, 나한테도 안 비켜 주는데. 면접 준비해.',
      '산 잠금은 두고, 독만 빼고, 장부는 지우지 않았어요. 문세현 책임님이 문서를 남기기로 했대요. 천 년 만에 처음으로.',
    ],
    files: { ...ANSWERS, 'server/workers.txt': WORKERS, 'logs/gate.log': GATE_LOG, 'test_gate.py': TEST_GATE },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 문', files: { 'gate.py': GATE_PY } },
            { message: 'docs: 셋이 허락해야 열림', files: { 'README.md': '문서 없음. 궁금하면 나에게 물을 것.\n' } },
          ],
        },
      },
      {
        redis: [
          ...LOCKS.map(([k, who]) => ['SET', k, who]),
          ['HSET', 'black:gate:sessions', 'u-101', 'cart:3', 'u-102', 'pay:1', 'u-103', 'cart:1'],
        ],
      },
      { sql: GATE_SQL },
    ],
    steps: [
      {
        label: '첫째 문: 잠금 셋 중 주인이 죽은 잠금의 키 → answers/dead.txt',
        hint: '`redis-cli --scan --pattern "black:gate:lock:*"` 로 잠금을 보고 `redis-cli GET <키>` 로 주인을 봐요. 주인이 살아 있는지는 `cat server/workers.txt`',
        check: [{ answer: DEAD, file: 'answers/dead.txt' }],
        solve: [
          sh('redis-cli --scan --pattern "black:gate:lock:*"'),
          sh(`redis-cli GET ${DEAD}`),
          sh('cat server/workers.txt'),
          sh(`echo ${DEAD} > answers/dead.txt`),
        ],
        note: '오래 기다린 잠금이 모두 죽은 것은 아니에요. 주인이 살아 있는지를 봐요.',
      },
      {
        label: '그 잠금만 풀기 (다른 두 잠금은 지금 일하는 중)',
        hint: `\`redis-cli DEL ${DEAD}\`. 나머지 둘은 주인이 일하고 있어요.`,
        check: [
          { redis: { key: DEAD, exists: false } },
          { redis: { key: LOCKS[0]![0], value: LOCKS[0]![1] } },
          { redis: { key: LOCKS[2]![0], value: LOCKS[2]![1] } },
        ],
        solve: [sh(`redis-cli DEL ${DEAD}`)],
        note: '산 잠금을 풀면 같은 일을 둘이 하게 돼요. 셋째 문에서 그 결과를 봐요.',
      },
      {
        label: 'gate.py 고치기: 없을 때만 잠그고, 저절로 풀리고, 자기 것만 풀게 (test_gate.py)',
        hint: '`acquire` 는 `self.store.set(key, owner, nx=True, ex=self.ttl)` 이 됐는지를 돌려주고, `release` 는 `self.store.get(key)` 가 자기 이름일 때만 지워요. 고친 뒤 `python3 test_gate.py`',
        check: [{ pythonPass: 'test_gate.py' }],
        solve: [
          sh('cat gate.py'),
          { edit: { file: 'gate.py', find: GATE_BUG, replace: GATE_FIX } },
          sh('python3 test_gate.py'),
        ],
        note: '만료가 없으면 주인이 죽을 때 문이 영영 닫히고, 주인을 확인하지 않으면 남의 문을 열어요. (진짜 Redis 에서는 확인과 삭제를 Lua 로 한 번에 해요.)',
      },
      {
        label: '둘째 문: black_gate_jobs 의 줄을 막은 일의 id → answers/poison.txt',
        hint: '`SELECT * FROM black_gate_jobs ORDER BY tries DESC LIMIT 3` 으로 몇 백 번이나 실패한 일과 그 까닭 (error) 을 봐요.',
        check: [{ answer: String(POISON), file: 'answers/poison.txt' }],
        solve: [
          sql('SELECT * FROM black_gate_jobs ORDER BY tries DESC LIMIT 3'),
          sh(`echo ${POISON} > answers/poison.txt`),
        ],
        note: '한 건이 영원히 실패하면 뒤에 선 환불은 시작도 못 해요 (독이 든 메시지).',
      },
      {
        label: '그 일만 black_gate_dead 로 옮기기 (나머지 환불은 줄에 그대로)',
        hint: `한 트랜잭션으로 넣고 지워요: \`${MOVE.replace(/\n/g, ' ')}\``,
        check: [
          {
            sql: 'SELECT id, tries, error FROM black_gate_dead',
            rows: [[String(POISON), String(TRIES), 'amount must be positive']],
          },
          { sql: 'SELECT count(*) FROM black_gate_jobs', rows: [[String(JOBS - 1)]] },
          { sql: `SELECT count(*) FROM black_gate_jobs WHERE id = ${POISON}`, rows: [['0']] },
        ],
        solve: [sql(MOVE)],
        note: '지우지 않고 옮기면 (dead letter) 줄은 움직이고, 까닭은 나중에 볼 수 있어요.',
      },
      {
        label: '셋째 문: 두 번 나간 돈을 black_gate_clawback(order_no, amount) 에 (장부 black_gate_payouts 는 그대로)',
        hint: `주문마다 두 번째로 나간 만큼이에요: \`${CLAW}\``,
        check: [
          { sql: 'SELECT order_no, amount FROM black_gate_clawback ORDER BY order_no', rows: BACK },
          { sql: 'SELECT count(*) FROM black_gate_payouts', rows: [[String(PAY_ROWS.length)]] },
        ],
        solve: [
          sql(
            'SELECT order_no, count(*) FROM black_gate_payouts GROUP BY order_no HAVING count(*) > 1 ORDER BY order_no',
          ),
          sql(CLAW),
        ],
        note: '돈은 정말로 나갔어요. 장부에서 지우면 되찾을 근거까지 사라져요.',
      },
      {
        label: 'gate.py 와 test_gate.py 를 main 에 커밋',
        hint: '`git add gate.py test_gate.py` 다음 `git commit -m "fix: 잠금에 만료와 주인"`',
        check: [
          { gitSame: { ref: 'main', file: 'gate.py' } },
          { gitFile: { ref: 'main', file: 'gate.py', contains: ['nx=True', 'ex='] } },
          { gitFile: { ref: 'main', file: 'test_gate.py', contains: ['from gate import Gate'] } },
        ],
        solve: [sh('git add gate.py test_gate.py'), sh('git commit -m "fix: 잠금에 만료와 주인"')],
        note: '테스트가 없으면 다음 문지기가 다시 만료를 빼요.',
      },
      {
        label: `POSTMORTEM.md: "${HEADS.join('", "')}" 로 시작하는 세 줄을 main 에 커밋. 피해에는 두 번 나간 돈의 합계 (숫자, 쉼표 없이) (마지막 일격)`,
        hint: '합계는 `SELECT sum(amount) FROM black_gate_clawback`. `echo "원인: …" > POSTMORTEM.md`, 다음 줄부터는 `>>`, 그리고 `git add POSTMORTEM.md`, `git commit -m "docs: 세 개의 문"`',
        check: [
          {
            gitFile: {
              ref: 'main',
              file: 'POSTMORTEM.md',
              contains: [...HEADS.map((h) => `${h} `), String(BACK_TOTAL)],
            },
          },
        ],
        solve: [
          sql('SELECT sum(amount) FROM black_gate_clawback'),
          sh('echo "원인: 만료 없는 잠금의 주인이 죽고, 실패한 일 하나가 줄을 막음" > POSTMORTEM.md'),
          sh(`echo "피해: 환불 24건 지연, ${TWICE.length}건에 ${BACK_TOTAL}원이 두 번 나감" >> POSTMORTEM.md`),
          sh('echo "재발 방지: 잠금 만료와 주인 확인, 실패한 일은 따로 보관" >> POSTMORTEM.md'),
          sh('git add POSTMORTEM.md'),
          sh('git commit -m "docs: 세 개의 문"'),
        ],
        note: '셋의 머릿속에 나눠 둔 것이 한 장에 모였어요. 이제 문지기 없이도 문이 열려요.',
      },
    ],
  }
})
