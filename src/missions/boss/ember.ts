import type { BlackSpec } from '../black/kit'
import { ANSWERS, csv, fixCode, job, lookUp, range, sh, sql, sum, values, write } from '../black/parts'

/**
 * 중간 보스 (시니어): 곽태화, 불타는 서버실의 주인. Every connection to the database is taken: one service leaks them.
 * He would rather raise the limit or burn them all; the player closes only the leaked ones and does the sum.
 */
/** A connection someone is working on was put on the list to be cut. */
export const CUT_WORKING =
  "SELECT (count(*) > 0)::text AS cut FROM black_ember_kill k JOIN black_ember_sessions s USING (pid) WHERE s.state = 'active' OR s.app = 'payroll'"
/** What he tells the player to set the limit to. */
export const BURNING_LIMIT = 'max_connections = 2000'

export const emberBoss = job((pick): BlackSpec => {
  const LEAK = pick('order', 'coupon', 'search', 'review')
  const others = ['order', 'coupon', 'search', 'review'].filter((a) => a !== LEAK)
  const MAX = pick(120, 150, 100, 200)
  const KEEP = pick(10, 15, 10, 20)
  const PODS = pick(8, 6, 7, 9)
  const OLD_POOL = pick(20, 25, 18, 30)
  const rest = others.map((app, i) => ({ app, pods: pick(4, 3, 2, 5) + (i % 2), pool: pick(5, 6, 5, 7) }))
  const REST = sum(rest.map((r) => r.pods * r.pool))
  const WORST = REST + PODS * OLD_POOL
  const POOL = Math.floor((MAX - KEEP - REST) / PODS)

  // 접속 목록: the leak sits "idle in transaction" for long; payroll does too, but on purpose; others for a moment.
  const sessions = [
    ...range(pick(23, 19, 21, 26)).map((i) => ({ app: LEAK, state: 'idle in transaction', idle: 14 + ((i * 7) % 31) })),
    ...range(4).map((i) => ({ app: LEAK, state: 'active', idle: i % 2 })),
    ...range(3).map((i) => ({ app: LEAK, state: 'idle in transaction', idle: 1 + i })),
    ...range(2).map((i) => ({ app: 'payroll', state: 'idle in transaction', idle: 22 + i * 9 })),
    ...rest.flatMap((r, k) =>
      range(5 + k).map((i) => ({ app: r.app, state: i % 3 ? 'idle' : 'active', idle: i % 3 ? 3 + i * 8 : 0 })),
    ),
  ].map((s, i) => ({ ...s, key: (i * 37) % 101 }))
  sessions.sort((a, b) => a.key - b.key)
  const rows = sessions.map((s, i) => ({ ...s, pid: pick(4_100, 7_300, 2_600, 9_200) + i * 3 }))
  const leaked = rows.filter((r) => r.app === LEAK && r.state === 'idle in transaction' && r.idle >= 10)
  const PICK_LEAKED = `INSERT INTO black_ember_kill SELECT pid FROM black_ember_sessions WHERE app = '${LEAK}' AND state = 'idle in transaction' AND idle_min >= 10;`

  const BUG = `    conn = pool.get()
    rows = conn.query(sql)
    if not rows:
        return []
    pool.put(conn)
    return rows
`
  const FIX = `    conn = pool.get()
    try:
        return conn.query(sql)
    finally:
        pool.put(conn)
`
  const DB_PY = `"""연결을 빌려 묻고 돌려줘요.

pool.get(): 연결 하나를 빌려요. pool.put(conn): 돌려줘요.
conn.query(sql): 줄의 목록. 실패하면 예외.
"""


def ask(pool, sql):
${BUG}`
  const TEST = `"""db.py 테스트. 실행: python3 test_db.py (테스트는 고치지 마세요)"""
from db import ask


class Conn:
    def query(self, sql):
        if sql == 'boom':
            raise RuntimeError('query failed')
        return [] if sql == 'none' else [1, 2]


class Pool:
    def __init__(self):
        self.free = [Conn()]

    def get(self):
        assert self.free, '연결이 바닥났어요: 앞의 것이 돌아오지 않았어요'
        return self.free.pop()

    def put(self, conn):
        assert conn not in self.free, '같은 연결을 두 번 돌려줬어요'
        self.free.append(conn)


p = Pool()
assert ask(p, 'some') == [1, 2] and len(p.free) == 1
assert ask(p, 'none') == [] and len(p.free) == 1, '빈 결과여도 돌려줘야 해요'
try:
    ask(p, 'boom')
except RuntimeError:
    pass
else:
    raise AssertionError('실패를 삼키면 안 돼요')
assert len(p.free) == 1, '실패해도 돌려줘야 해요'
print('OK — db')
`
  const SERVICES = csv('service,max_pods,pool_size', [
    ...rest.slice(0, 1).map((r) => [r.app, r.pods, r.pool]),
    [LEAK, PODS, OLD_POOL],
    ...rest.slice(1).map((r) => [r.app, r.pods, r.pool]),
  ])
  const DB_CONF = `# DB 서버 (메모리 16GB, 연결 하나에 약 10MB)
max_connections = ${MAX}
reserved_for_admin = ${KEEP}
`
  const poolConf = (size: number) => `service=${LEAK}\npool_size=${size}\n`
  const HEADS = ['증상:', '조치:', '하지 말 것:']
  const WORST_SH = "awk -F, 'NR > 1 {s += $2 * $3} END {print s}' services.csv"

  return {
    id: 'boss-ember',
    title: '불타는 서버실',
    summary: `DB 연결이 바닥나 아무도 들어가지 못한다. 연결을 흘리는 서비스를 찾아 흘린 것만 끊고, 코드를 고치고, 모두 최대로 늘어나도 ${MAX}개를 넘지 않게 나눈다.`,
    rank: 'senior',
    skill: 'PostgreSQL · Python · 용량 계획',
    chapter: 'sql-locks',
    culture: '한도를 올리기 전에, 빌린 것을 돌려주는지부터 본다',
    names: ['db.py', 'test_db.py', 'pool.conf', 'RUNBOOK.md', 'black_ember_kill'],
    order:
      'DB 에 아무도 못 들어간대. 곽태화 차장이 서버실 앞에서 결재 세 번 받으라고 버티고 있어. 불 끄고 와. 결재는 나중에.',
    advice:
      '연결을 오래 쥔 것이 다 나쁜 것은 아니에요. 급여 (payroll) 는 일부러 길게 쥐어요. 흘린 것만 골라요. 어디까지 왔는지는 `boss` 로 봐요.',
    done: [
      '서버실 온도가 내려갔대. 곽태화 차장 머리도 좀 식었고. 결재? 됐어, 이미 했잖아.',
      '한도는 그대로 두고 껐어요. 차장님이 결재 칸 셋 중 둘을 지웠대요. 남은 하나는 본인이 하겠대요.',
    ],
    files: {
      ...ANSWERS,
      'services.csv': SERVICES,
      'db.conf': DB_CONF,
      'test_db.py': TEST,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 연결을 빌려 묻기', files: { 'db.py': DB_PY } },
            {
              message: 'chore: 연결 풀',
              files: { 'pool.conf': poolConf(OLD_POOL), 'RUNBOOK.md': '결재부터 받을 것.\n' },
            },
          ],
        },
      },
      {
        sql: `DROP TABLE IF EXISTS black_ember_sessions, black_ember_kill;
CREATE TABLE black_ember_sessions (pid int PRIMARY KEY, app text NOT NULL, state text NOT NULL, idle_min int NOT NULL);
CREATE TABLE black_ember_kill (pid int PRIMARY KEY);
INSERT INTO black_ember_sessions VALUES ${values(rows.map((r) => [r.pid, r.app, r.state, r.idle]))};`,
      },
    ],
    steps: [
      lookUp(
        '트랜잭션을 연 채 10분 넘게 노는 연결 (idle in transaction, idle_min 10 이상) 이 가장 많은 서비스',
        'leak.txt',
        [LEAK],
        {
          sql: "SELECT app, count(*) FROM black_ember_sessions WHERE state = 'idle in transaction' AND idle_min >= 10 GROUP BY app ORDER BY 2 DESC",
        },
        '접속이 많은 서비스가 아니라, 빌려 가서 돌려주지 않는 서비스예요.',
      ),
      {
        label: '그 서비스의 그 연결만 black_ember_kill(pid) 에 넣기 (일하는 연결과 payroll 은 빼고)',
        hint: `\`${PICK_LEAKED}\``,
        check: [{ sql: 'SELECT pid FROM black_ember_kill ORDER BY pid', rows: leaked.map((r) => [String(r.pid)]) }],
        solve: [sql(PICK_LEAKED)],
        note: '진짜 PostgreSQL 에서는 이 pid 마다 pg_terminate_backend(pid) 를 불러요. 끊긴 트랜잭션은 되돌려지니까, 일하는 연결을 끊으면 그 일이 사라져요.',
      },
      fixCode(
        '빈 결과여도, 실패해도 연결을 돌려주게',
        'db.py',
        'test_db.py',
        BUG,
        FIX,
        '`pool.get()` 다음을 `try:` 로 감싸고, `finally:` 에서 `pool.put(conn)` 을 불러요. 어느 길로 나가도 한 번은 돌려줘요.',
        '빈 결과일 때 먼저 `return` 해 버려서, 찾는 것이 없을 때마다 연결이 하나씩 샜어요.',
      ),
      lookUp(
        '모든 서비스가 max_pods 까지 늘어났을 때의 연결 수 (services.csv)',
        'worst.txt',
        [WORST],
        {
          sh: [WORST_SH, `${WORST_SH} > answers/worst.txt`],
          hint: `서비스마다 max_pods × pool_size 를 더해요: \`${WORST_SH} > answers/worst.txt\``,
        },
        `한도는 ${MAX}개예요. 흘리지 않아도, 손님이 몰려 다 늘어나면 어차피 바닥나게 되어 있었어요.`,
      ),
      {
        label: `pool.conf 의 pool_size 를 줄이기: 다 늘어나도 한도에서 관리자 몫 (reserved_for_admin) 을 뺀 만큼을 넘지 않는 가장 큰 값 (다른 서비스와 db.conf 는 그대로)`,
        hint: `(${MAX} − ${KEEP} − 다른 서비스의 max_pods × pool_size 합) 을 ${LEAK} 의 max_pods ${PODS} 로 나눠 내림해요 (\`python3 -c "print((100 - 20) // 3)"\` 처럼). \`nano pool.conf\` 또는 \`sed -i 's/pool_size=${OLD_POOL}/pool_size=<값>/' pool.conf\``,
        check: [
          { file: 'pool.conf', equals: poolConf(POOL) },
          { file: 'db.conf', equals: DB_CONF },
        ],
        solve: [
          sh('cat services.csv db.conf'),
          sh(`python3 -c "print((${MAX} - ${KEEP} - ${REST}) // ${PODS})"`),
          { edit: { file: 'pool.conf', find: `pool_size=${OLD_POOL}`, replace: `pool_size=${POOL}` } },
        ],
        note: `${PODS} × ${POOL} + ${REST} = ${PODS * POOL + REST}. 연결은 적어도 빨리 돌려주면 줄이 짧아요.`,
      },
      {
        label: `RUNBOOK.md 를 "${HEADS.join('", "')}" 로 시작하는 세 줄로 바꾸고, db.py · test_db.py · pool.conf 와 함께 main 에 커밋. 증상에는 다 늘어났을 때의 연결 수 (숫자) (마지막 일격)`,
        hint: '`echo "증상: …" > RUNBOOK.md`, 다음 줄부터는 `>>`. 그리고 `git add RUNBOOK.md db.py test_db.py pool.conf`, `git commit -m "fix: 빌린 연결은 돌려준다"`',
        check: [
          { gitFile: { ref: 'main', file: 'RUNBOOK.md', contains: [...HEADS.map((h) => `${h} `), String(WORST)] } },
          { gitFile: { ref: 'main', file: 'db.py', contains: ['pool.put(conn)'] } },
          { gitSame: { ref: 'main', file: 'db.py' } },
          { gitFile: { ref: 'main', file: 'test_db.py', contains: ['from db import ask'] } },
          { git: { ref: 'main', file: 'pool.conf', equals: poolConf(POOL) } },
        ],
        solve: [
          ...write('RUNBOOK.md', [
            `증상: DB 연결이 한도 ${MAX}개에 닿음. 다 늘어나면 ${WORST}개까지 필요했음`,
            '조치: 10분 넘게 트랜잭션을 열고 노는 연결만 끊고, 흘린 코드를 고침',
            '하지 말 것: 한도만 올리기, 전부 끊기. 급여 연결은 일하는 중',
          ]),
          sh('git add RUNBOOK.md db.py test_db.py pool.conf'),
          sh('git commit -m "fix: 빌린 연결은 돌려준다"'),
        ],
        note: '하지 말 것을 적어 두면, 새벽에 졸린 사람이 불을 더 키우지 않아요.',
      },
    ],
  }
})
