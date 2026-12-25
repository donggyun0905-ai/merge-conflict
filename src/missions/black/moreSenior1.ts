import type { Dealt } from './deal'
import { ANSWERS, csv, fixCode, job, lookUp, range, repo, saveWork, sh, sql, sum, two, values, writeDoc } from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 시니어 첫 묶음: 여럿이 함께 만지는 데이터. 반쯤 된 것, 뒤바뀐 것, 서로 기다리는 것. */

// ── 1. 반만 된 주문 ──

export const halfOrder = job((pick) => {
  const STEPS = ['stock', 'pay', 'point', 'ship']
  const plan = pick('4414243414', '4342441443', '1444344241', '4434142434')
  /** How many of the four steps each order got through; the ones that stopped were left as they were. */
  const orders = range(20).map((i) => ({
    id: 6101 + i,
    got: i % 2 ? 4 : Number(plan[i / 2]),
    amount: 1000 * (4 + ((i * pick(7, 3, 9, 11)) % 13)),
  }))
  const half = orders.filter((o) => o.got < 4)
  const paid = half.filter((o) => o.got >= 2)
  const rows = orders.flatMap((o, n) => STEPS.slice(0, o.got).map((s, k) => [n * 4 + k + 1, o.id, s, 'done']))
  const SETUP = `DROP TABLE IF EXISTS black_half_orders, black_half_steps;
CREATE TABLE black_half_orders (id int PRIMARY KEY, amount int NOT NULL, status text NOT NULL);
INSERT INTO black_half_orders VALUES ${values(orders.map((o) => [o.id, o.amount, o.got === 4 ? 'done' : 'working']))};
CREATE TABLE black_half_steps (n serial PRIMARY KEY, order_id int NOT NULL, step text NOT NULL, state text NOT NULL);
INSERT INTO black_half_steps VALUES ${values(rows)};
SELECT setval('black_half_steps_n_seq', 1000);`
  const HALF = `SELECT order_id FROM black_half_steps GROUP BY order_id HAVING count(*) < 4`
  const BUG = `    for name, do, undo in steps:
        do()
    return 'done'
`
  const FIX = `    did = []
    for name, do, undo in steps:
        try:
            do()
        except Exception as e:
            log.append(('failed', name))
            stuck = False
            for back, un in reversed(did):
                for left in range(tries, 0, -1):
                    try:
                        un()
                        log.append(('undone', back))
                        break
                    except Exception:
                        if left == 1:
                            log.append(('stuck', back))
                            stuck = True
            return 'stuck' if stuck else 'undone'
        did.append((name, undo))
        log.append(('done', name))
    return 'done'
`
  return {
    id: 'black-half-order',
    title: '반만 된 주문',
    summary:
      '재고 · 결제 · 포인트 · 배송, 서비스 넷을 차례로 부르다 중간에 멈춘 주문이 "진행 중" 으로 남아 있다. ⟦어디까지 갔는지 찾아 거꾸로 되돌리고, 실패하면 스스로 되돌리는 흐름을 만든다.¦남은 주문을 정리하고, 다음부터는 반만 된 주문이 안 생기게 한다.⟧',
    rank: 'senior',
    skill: 'Python · SQL · 분산 트랜잭션',
    chapter: 'exactly-once',
    culture: '앞으로 가는 길과 되돌아오는 길을 함께 만든다',
    names: ['saga.py', 'black_half_orders', 'black_half_steps'],
    order: '"진행 중" 에서 안 움직이는 주문들, 보기 흉하니까 전부 "완료" 로 바꿔 놔. 손님이 물어보면 그때 봐.',
    advice:
      '그중엔 돈만 나가고 물건이 안 간 주문도 있어요. 서비스가 넷이면 하나의 트랜잭션으로 묶을 수 없어요. 대신 단계마다 되돌리는 일을 만들고, 실패하면 한 것만 거꾸로 되돌려요. 되돌리기도 실패할 수 있다는 것까지요.',
    done: [
      '완료로 바꿨으면… 돈 받고 안 보낸 걸 우리가 "완료" 라고 적은 거네. 그건 좀 무섭다.',
      '되돌리지 못한 것은 "stuck" 으로 남아 사람을 불러요. 조용히 사라지는 주문은 이제 없어요.',
    ],
    files: {
      ...ANSWERS,
      'test_saga.py': `"""saga.py 테스트. 실행: python3 test_saga.py (테스트는 고치지 마세요)"""
from saga import run


def make(fail=None, undo_fails=None):
    did = []
    left = dict(undo_fails or {})

    def step(name):
        def do():
            if name == fail:
                raise RuntimeError(name)
            did.append('+' + name)

        def undo():
            if left.get(name, 0) > 0:
                left[name] -= 1
                raise RuntimeError('undo ' + name)
            did.append('-' + name)

        return name, do, undo

    return [step(n) for n in ('stock', 'pay', 'point', 'ship')], did


steps, did = make()
log = []
assert run(steps, log) == 'done' and did == ['+stock', '+pay', '+point', '+ship']
steps, did = make('point')
log = []
assert run(steps, log) == 'undone'
assert did == ['+stock', '+pay', '-pay', '-stock'], ('한 것만, 거꾸로', did)
assert log == [('done', 'stock'), ('done', 'pay'), ('failed', 'point'), ('undone', 'pay'), ('undone', 'stock')], log
steps, did = make('stock')
assert run(steps, []) == 'undone' and did == [], '한 것이 없으면 되돌릴 것도 없어요'
steps, did = make('ship', {'pay': 2})
assert run(steps, []) == 'undone' and did[-3:] == ['-point', '-pay', '-stock'], '되돌리기도 세 번까지 다시 해요'
steps, did = make('ship', {'pay': 99})
log = []
assert run(steps, log) == 'stuck', '끝내 못 되돌리면 사람을 불러요'
assert ('stuck', 'pay') in log and did[-1] == '-stock', '하나가 막혀도 나머지는 되돌려요'
print('OK — saga')
`,
    },
    setup: [
      repo('feat: 주문 흐름', {
        'saga.py': `"""여러 서비스를 차례로 부르는 흐름."""


def run(steps, log, tries=3):
    """steps: [(이름, 하기, 되돌리기)]. 'done' · 'undone' · 'stuck' 을 돌려줘요.

    - 하나가 실패하면 그때까지 한 것만 거꾸로 되돌려요 (실패한 것 자신은 안 되돌려요).
    - 되돌리기가 실패하면 모두 합쳐 tries 번까지. 그래도 안 되면 ('stuck', 이름) 을 남기고 나머지는 계속 되돌려요.
    - log 에 일어난 순서대로 ('done' · 'failed' · 'undone' · 'stuck', 이름).
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '네 단계를 다 못 가고 멈춘 주문 번호',
        'half.txt',
        half.map((o) => o.id),
        { sql: `${HALF} ORDER BY 1` },
        '화면에는 모두 똑같이 "진행 중" 이에요. 어디까지 갔는지는 단계 표만 알아요.',
      ),
      lookUp(
        '그중 돈까지 나간 주문들의 금액 합',
        'money.txt',
        [sum(paid.map((o) => o.amount))],
        {
          sql: `SELECT sum(amount) FROM black_half_orders WHERE id IN (${HALF}) AND id IN (SELECT order_id FROM black_half_steps WHERE step = 'pay')`,
        },
        '"완료" 로 바꿨다면 이만큼을 받고 아무것도 안 보낸 회사가 됐어요.',
      ),
      fixCode(
        '⟦실패하면 한 것만 거꾸로 되돌리기¦중간에 실패하면 앞에 한 일이 그대로 남는다⟧',
        'saga.py',
        'test_saga.py',
        BUG,
        FIX,
        '한 단계가 끝날 때마다 `(이름, 되돌리기)` 를 목록에 쌓아요. 예외가 나면 `reversed(목록)` 을 돌며 되돌려요. 되돌리기는 안에서 다시 `for` 와 `try` 로 tries 번까지, 끝내 안 되면 stuck 을 남기고 다음 것으로 가요.',
        '되돌리기가 실패했다고 멈추면 나머지까지 반쯤 된 채로 남아요.',
      ),
      {
        label: "멈춘 주문이 한 단계마다 되돌린 줄 넣기: 같은 order_id · step 에 state 'undone' (뒤 단계부터)",
        hint: `\`INSERT INTO black_half_steps (order_id, step, state) SELECT order_id, step, 'undone' FROM black_half_steps WHERE order_id IN (${HALF}) ORDER BY order_id, n DESC\``,
        check: [
          {
            sql: "SELECT order_id, string_agg(step, ',' ORDER BY n) FROM black_half_steps WHERE state = 'undone' GROUP BY order_id ORDER BY 1",
            rows: half.map((o) => [String(o.id), STEPS.slice(0, o.got).reverse().join(',')]),
          },
        ],
        solve: [
          sql(
            `INSERT INTO black_half_steps (order_id, step, state) SELECT order_id, step, 'undone' FROM black_half_steps WHERE order_id IN (${HALF}) ORDER BY order_id, n DESC`,
          ),
        ],
        note: '있던 줄을 지우지 않고 되돌린 줄을 더했어요. 돈이 오간 기록은 지우는 게 아니에요.',
      },
      {
        label: "그 주문들의 status 를 'cancelled' 로 (다 된 주문은 그대로)",
        hint: "`UPDATE black_half_orders SET status = 'cancelled' WHERE id IN (SELECT order_id FROM black_half_steps WHERE state = 'undone')`",
        check: [
          {
            sql: 'SELECT status, count(*)::text FROM black_half_orders GROUP BY status ORDER BY 1',
            rows: [
              ['cancelled', String(half.length)],
              ['done', String(orders.length - half.length)],
            ],
          },
          {
            sql: "SELECT id FROM black_half_orders WHERE status = 'cancelled' ORDER BY 1",
            rows: half.map((o) => [String(o.id)]),
          },
        ],
        solve: [
          sql(
            "UPDATE black_half_orders SET status = 'cancelled' WHERE id IN (SELECT order_id FROM black_half_steps WHERE state = 'undone')",
          ),
        ],
        note: '이제 화면의 말과 실제로 일어난 일이 같아요.',
      },
      writeDoc(
        'UNDO.md: 단계마다 되돌리는 일을 "stock: ", "pay: ", "point: ", "ship: " 네 줄로 (pay 는 환불)',
        'UNDO.md',
        [
          'stock: 뺀 만큼 재고를 다시 더해요',
          'pay: 같은 결제 번호로 환불해요',
          'point: 쌓은 만큼 포인트를 빼요',
          'ship: 송장을 취소해요. 이미 떠났으면 사람을 불러요',
        ],
        ['stock: ', 'pay: ', '환불', 'point: ', 'ship: '],
        '저마다 "한 일의 반대" 가 무엇인지 적어요.',
        '되돌릴 수 없는 일 (떠난 택배) 은 맨 뒤에 둬요. 그래서 배송이 마지막이에요.',
      ),
      saveWork(
        ['saga.py', 'test_saga.py', 'UNDO.md'],
        'feat: 되돌리는 주문 흐름',
        '새 단계를 넣는 사람은 되돌리기도 함께 써야 해요.',
      ),
    ],
  }
})

// ── 2. 순서가 뒤집힌 이벤트 ──

export const shuffled = job((pick) => {
  const ids = pick(
    [21, 22, 23, 24, 25, 26],
    [41, 42, 43, 44, 45, 46],
    [61, 62, 63, 64, 65, 66],
    [81, 82, 83, 84, 85, 86],
  )
  const flow = ['주문', '결제', '포장', '배송', '도착']
  const last = pick([5, 3, 4, 5, 2, 4], [4, 5, 3, 2, 5, 4], [5, 4, 5, 3, 4, 2], [3, 5, 4, 4, 5, 2])
  /** These came with the last two the other way round; that one twice. */
  const swapped = pick([1, 3], [0, 4], [2, 3], [1, 4])
  const again = pick(2, 3, 1, 0)
  const events: { id: number; ver: number }[] = []
  range(5).forEach((v) => ids.forEach((id, i) => v < last[i]! && events.push({ id, ver: v + 1 })))
  for (const i of swapped) {
    const a = events.findIndex((e) => e.id === ids[i] && e.ver === last[i]! - 1)
    const b = events.findIndex((e) => e.id === ids[i] && e.ver === last[i]!)
    ;[events[a], events[b]] = [events[b]!, events[a]!]
  }
  events.push({ id: ids[again]!, ver: 2 })
  const now = new Map<number, number>()
  events.forEach((e) => now.set(e.id, e.ver))
  const wrong = ids.filter((id, i) => now.get(id) !== last[i])
  const SETUP = `DROP TABLE IF EXISTS black_shuf_events, black_shuf_state;
CREATE TABLE black_shuf_events (arrived int PRIMARY KEY, order_id int NOT NULL, ver int NOT NULL, state text NOT NULL);
INSERT INTO black_shuf_events VALUES ${values(events.map((e, i) => [i + 1, e.id, e.ver, flow[e.ver - 1]!]))};
CREATE TABLE black_shuf_state (order_id int PRIMARY KEY, state text NOT NULL);
INSERT INTO black_shuf_state VALUES ${values(ids.map((id) => [id, flow[now.get(id)! - 1]!]))};`
  const NEWEST = 'SELECT DISTINCT ON (order_id) order_id, ver, state FROM black_shuf_events ORDER BY order_id, ver DESC'
  const BUG = `    view[event['id']] = {'ver': event['ver'], 'state': event['state']}
    return []
`
  const FIX = `    have = view.get(event['id'], {'ver': 0})
    waiting = view.setdefault('_waiting', {}).setdefault(event['id'], {})
    if event['ver'] <= have['ver'] or event['ver'] in waiting:
        return []
    waiting[event['ver']] = event['state']
    said = []
    at = have['ver']
    while at + 1 in waiting:
        at += 1
        view[event['id']] = {'ver': at, 'state': waiting.pop(at)}
        said.append(view[event['id']]['state'])
    return said
`
  return {
    id: 'black-shuffled-events',
    title: '도착했다가 다시 배송 중',
    summary:
      '주문 상태가 거꾸로 간다. ⟦이벤트가 늦게, 두 번, 순서를 바꿔 오는데 온 대로 덮어쓰고 있었다. 틀어진 주문을 바로잡고, 순서가 뒤집혀도 같은 끝에 닿는 처리기로 바꾼다.¦틀어진 주문을 찾아 바로잡고, 다시는 거꾸로 가지 않게 한다.⟧',
    rank: 'senior',
    skill: 'CDC · SQL · Python',
    chapter: 'cdc',
    culture: '온 순서가 아니라 일어난 순서를 믿는다',
    names: ['view.py', 'black_shuf_state'],
    order: '물건 받았다는 손님 화면에 "배송 중" 이 떠. 이벤트를 하나씩 천천히 처리하면 되잖아. 일꾼을 한 명으로 줄여.',
    advice:
      '한 명으로 줄여도 다시 보내기가 있으면 늦게 온 것이 또 덮어써요. 이벤트마다 번호 (ver) 가 있어요. 내가 아는 것보다 작은 번호는 버리고, 하나를 건너뛰었으면 그 하나가 올 때까지 기다려요.',
    done: [
      '일꾼은 그대로 여섯인데 안 틀리네? 한 명으로 줄였으면 나보고 하라고 했겠지.',
      '어떤 순서로 와도 끝이 같아요. 이러면 다시 보내기가 무섭지 않아요.',
    ],
    files: {
      ...ANSWERS,
      'test_view.py': `"""view.py 테스트. 실행: python3 test_view.py (테스트는 고치지 마세요)"""
from itertools import permutations
from view import apply

flow = ['주문', '결제', '포장', '배송']
events = [{'id': 7, 'ver': i + 1, 'state': s} for i, s in enumerate(flow)]
view = {}
assert [apply(view, e) for e in events] == [['주문'], ['결제'], ['포장'], ['배송']]
assert apply(view, events[1]) == [] and view[7]['state'] == '배송', '늦게 온 옛것은 버려요'
for order in permutations(events):
    view, said = {}, []
    for e in order:
        said += apply(view, e)
        said += apply(view, e)  # 두 번씩 와요
    assert view[7] == {'ver': 4, 'state': '배송'}, order
    assert said == flow, ('손님께 알리는 순서는 언제나 같아요', order, said)
view = {}
assert apply(view, events[2]) == [] and 7 not in view, '1, 2 가 오기 전에 3 을 보여 주지 않아요'
assert apply(view, events[0]) == ['주문']
assert apply(view, events[1]) == ['결제', '포장'], '빈 곳이 채워지면 기다리던 것까지 한 번에'
view = {}
apply(view, events[0])
assert apply(view, {'id': 8, 'ver': 1, 'state': '주문'}) == ['주문'], '다른 주문은 서로 안 기다려요'
print('OK — view')
`,
    },
    setup: [
      repo('feat: 주문 상태', {
        'view.py': `"""이벤트로 만드는 주문 상태."""


def apply(view, event):
    """event: {'id', 'ver' (1부터 하나씩), 'state'}. view[id] = {'ver', 'state'}.

    - 이미 지나간 ver 나 두 번 온 것은 무시해요.
    - 건너뛴 ver 가 있으면 보여 주지 않고 기다렸다가, 빈 곳이 채워지면 차례로 이어서 써요.
    - 이번에 새로 보이게 된 상태들을 순서대로 목록으로 돌려줘요 (손님께 알릴 것).
    기다리는 것은 view['_waiting'] 에 두면 돼요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '번호 (ver) 가 앞의 것보다 작거나 같은데 나중에 도착한 (arrived) 줄은 몇 개',
        'late.txt',
        [events.filter((e, i) => events.some((x, j) => j < i && x.id === e.id && x.ver >= e.ver)).length],
        {
          sql: 'SELECT count(*) FROM black_shuf_events e WHERE EXISTS (SELECT 1 FROM black_shuf_events x WHERE x.order_id = e.order_id AND x.arrived < e.arrived AND x.ver >= e.ver)',
        },
        '순서가 바뀐 것과 두 번 온 것이 섞여 있어요. 둘 다 흔한 일이에요.',
      ),
      lookUp(
        '화면의 상태 (black_shuf_state) 가 가장 큰 ver 의 상태와 다른 주문 번호',
        'wrong.txt',
        wrong,
        {
          sql: `SELECT s.order_id FROM black_shuf_state s JOIN (${NEWEST}) n USING (order_id) WHERE s.state <> n.state ORDER BY 1`,
        },
        '`DISTINCT ON (order_id) … ORDER BY order_id, ver DESC` 가 주문마다 가장 새로운 한 줄이에요.',
      ),
      {
        label: 'black_shuf_state 에 ver 칸을 더하고, 상태와 ver 를 가장 새로운 이벤트로 바로잡기',
        hint: `\`ALTER TABLE black_shuf_state ADD COLUMN ver int NOT NULL DEFAULT 0\` 다음 \`UPDATE black_shuf_state s SET state = n.state, ver = n.ver FROM (${NEWEST}) n WHERE n.order_id = s.order_id\``,
        check: [
          {
            sql: 'SELECT order_id, state, ver FROM black_shuf_state ORDER BY 1',
            rows: ids.map((id, i) => [String(id), flow[last[i]! - 1]!, String(last[i])]),
          },
        ],
        solve: [
          sql('ALTER TABLE black_shuf_state ADD COLUMN ver int NOT NULL DEFAULT 0'),
          sql(
            `UPDATE black_shuf_state s SET state = n.state, ver = n.ver FROM (${NEWEST}) n WHERE n.order_id = s.order_id`,
          ),
        ],
        note: '상태 옆에 "몇 번째 것인지" 가 있어야 다음에 온 것이 새것인지 알 수 있어요.',
      },
      {
        label: `옛 이벤트가 또 와도 안 덮이는지: ⟦주문 ${ids[0]}¦번호가 가장 작은 주문⟧에 (ver 1, '주문') 을 "ver 가 더 클 때만" 넣는 문장으로 넣어 보기 → 바뀐 줄 수를 answers/changed.txt`,
        hint: `\`INSERT INTO black_shuf_state (order_id, state, ver) VALUES (${ids[0]}, '주문', 1) ON CONFLICT (order_id) DO UPDATE SET state = excluded.state, ver = excluded.ver WHERE excluded.ver > black_shuf_state.ver RETURNING order_id\` 의 결과 줄 수예요.`,
        check: [
          { answer: '0', file: 'answers/changed.txt' },
          { sql: `SELECT ver FROM black_shuf_state WHERE order_id = ${ids[0]}`, rows: [[String(last[0])]] },
        ],
        solve: [
          sql(
            `INSERT INTO black_shuf_state (order_id, state, ver) VALUES (${ids[0]}, '주문', 1) ON CONFLICT (order_id) DO UPDATE SET state = excluded.state, ver = excluded.ver WHERE excluded.ver > black_shuf_state.ver RETURNING order_id`,
          ),
          sh('echo 0 > answers/changed.txt'),
        ],
        note: '조건이 문장 안에 있어서, 일꾼 여섯이 함께 넣어도 큰 번호가 이겨요.',
      },
      fixCode(
        '⟦늦게 · 두 번 · 뒤바뀌어 와도 같은 끝, 같은 알림¦도착한 주문이 다시 배송 중이 된다⟧',
        'view.py',
        'test_view.py',
        BUG,
        FIX,
        '주문마다 "기다리는 ver → 상태" dict 를 둬요. 온 것을 거기 넣고, `지금 ver + 1` 이 있는 동안 하나씩 꺼내 view 에 쓰면서 알릴 목록에 더해요. 이미 지난 ver 나 이미 기다리는 ver 면 빈 목록.',
        '"가장 큰 것만 남기기" 는 끝은 맞지만 중간 알림이 빠져요. 무엇이 필요한지에 따라 골라요.',
      ),
      writeDoc(
        'ORDER.md: "큰 ver 만: " 과 "차례로: " 두 방법을 저마다 언제 쓰는지 한 줄씩',
        'ORDER.md',
        [
          '큰 ver 만: 지금 상태만 필요한 화면. 빠르고 기다리지 않아요',
          '차례로: 손님께 단계마다 알리거나 금액을 더하는 곳. 하나라도 빠지면 안 될 때',
        ],
        ['큰 ver 만: ', '차례로: '],
        '둘째 단계의 표와 view.py 가 서로 다른 방법이에요.',
        '기다리는 쪽은 "영영 안 오면?" 도 정해야 해요. 5분 뒤에는 처음부터 다시 읽어 와요.',
      ),
      saveWork(
        ['view.py', 'test_view.py', 'ORDER.md'],
        'fix: 순서가 뒤집혀도 맞는 상태',
        '일꾼을 줄이지 않고 고쳤어요.',
      ),
    ],
  }
})

// ── 3. 서로 기다리는 두 결제 ──

export const deadlock = job((pick) => {
  const acc = pick(
    ['A12', 'A35', 'A48', 'A77', 'A90'],
    ['B11', 'B26', 'B43', 'B68', 'B95'],
    ['C14', 'C39', 'C52', 'C71', 'C88'],
    ['D10', 'D27', 'D46', 'D63', 'D99'],
  )
  const tx = pick(
    ['t1', 't2', 't3', 't4', 't5', 't6'],
    ['t7', 't3', 't9', 't2', 't8', 't5'],
    ['t4', 't9', 't1', 't6', 't2', 't3'],
    ['t8', 't5', 't2', 't7', 't3', 't1'],
  )
  /** tx[i] holds hold[i] and waits for want[i]: 0 → 1 → 2 → 0 is the ring, 3 and 4 only wait behind it. */
  const hold = [0, 1, 2, 3, 4]
  const want = [1, 2, 0, 0, 3]
  const LOCKS = csv(
    'tx,account,state',
    [
      ...range(5).flatMap((i) => [
        [tx[i]!, acc[hold[i]!]!, 'holds'],
        [tx[i]!, acc[want[i]!]!, 'waits'],
      ]),
      [tx[5]!, 'Z01', 'holds'],
    ].sort((a, b) => a[0]!.localeCompare(b[0]!)),
  )
  const RING = [0, 1, 2].map((i) => tx[i]!)
  const BUG = `    bank.lock(a)
    bank.lock(b)
    try:
        if bank.money[a] < won:
            return False
        bank.money[a] -= won
        bank.money[b] += won
        return True
    finally:
        bank.unlock(a)
        bank.unlock(b)
`
  const FIX = `    if a == b or won <= 0:
        return False
    first, second = sorted((a, b))
    bank.lock(first)
    try:
        bank.lock(second)
        try:
            left, more = bank.money[a] - won, bank.money[b] + won
            if left < 0:
                return False
            bank.money[a], bank.money[b] = left, more
            return True
        finally:
            bank.unlock(second)
    finally:
        bank.unlock(first)
`
  const RING_BUG = `    return []
`
  const RING_FIX = `    holder = {account: tx for tx, account, state in locks if state == 'holds'}
    waits = {tx: holder.get(account) for tx, account, state in locks if state == 'waits'}
    for start in sorted(waits):
        seen, at = [], start
        while at in waits and at not in seen:
            seen.append(at)
            at = waits[at]
        if at in seen:
            return sorted(seen[seen.index(at):])
    return []
`
  return {
    id: 'black-deadlock',
    title: '서로 기다리는 결제들',
    summary:
      '송금이 모두 멈췄다. ⟦저마다 하나씩 쥐고 남이 쥔 것을 기다린다. 누가 고리를 이루는지 찾아 하나만 놓게 하고, 자물쇠를 언제나 같은 순서로 잡게 바꾼다.¦오류도 없이 모두 기다리기만 한다. 누구를 멈춰야 하는지 찾고, 다시는 이러지 않게 한다.⟧',
    rank: 'senior',
    skill: '락 · Python · 그래프',
    chapter: 'redis-lock',
    culture: '자물쇠는 모두가 같은 순서로 잡는다',
    names: ['ring.py', 'transfer.py'],
    order: '송금이 다 멈췄어! 기다리는 거 전부 죽여. 아니다, 서버를 껐다 켜. 그게 제일 빨라.',
    advice:
      '고리는 셋이고, 나머지는 그 뒤에 줄을 선 것뿐이에요. 고리에서 하나만 놓으면 모두 저절로 흘러요. 다 죽이면 멀쩡한 송금까지 실패해요. 그다음엔 왜 고리가 생기는지 봐요: A→B 와 B→A 가 함께 오면요.',
    done: [
      '다섯 개 죽일 걸 하나만 죽였네. 요즘 내가 너무 많이 죽이나?',
      '순서 하나 정했을 뿐인데 이 코드에서는 고리가 생길 수가 없어요.',
    ],
    files: {
      ...ANSWERS,
      'locks.csv': LOCKS,
      'test_ring.py': `"""ring.py 테스트. 실행: python3 test_ring.py (테스트는 고치지 마세요)"""
from ring import ring

assert ring([('a', '1', 'holds'), ('a', '2', 'waits'), ('b', '2', 'holds'), ('b', '1', 'waits')]) == ['a', 'b']
line = [('a', '1', 'holds'), ('b', '2', 'holds'), ('b', '1', 'waits'), ('c', '2', 'waits')]
assert ring(line) == [], '줄을 선 것은 고리가 아니에요'
loop = [('x', '1', 'holds'), ('x', '2', 'waits'), ('y', '2', 'holds'), ('y', '3', 'waits'), ('z', '3', 'holds'), ('z', '1', 'waits')]
assert ring([('a', '1', 'waits')] + loop) == ['x', 'y', 'z'], '뒤에서 기다리는 a 는 고리에 없어요'
assert ring([]) == []
assert ring([('a', '9', 'waits')]) == [], '아무도 안 쥔 것을 기다릴 수도 있어요 (막 놓았을 때)'
print('OK — ring')
`,
      'test_transfer.py': `"""transfer.py 테스트. 실행: python3 test_transfer.py (테스트는 고치지 마세요)"""
from transfer import transfer


class Bank:
    def __init__(self, **money):
        self.money, self.held, self.order = money, [], []

    def lock(self, a):
        assert a not in self.held, f'{a} 를 쥔 채로 또 잡으려고 해요 (영영 멈춰요)'
        self.held.append(a)
        self.order.append(a)

    def unlock(self, a):
        assert a in self.held, f'안 쥔 {a} 를 놓으려고 해요'
        self.held.remove(a)


orders = set()
for a, b in [('x', 'y'), ('y', 'x')]:
    bank = Bank(x=100, y=100)
    assert transfer(bank, a, b, 30) is True
    assert bank.money[a] == 70 and bank.money[b] == 130 and bank.held == []
    orders.add(tuple(bank.order))
assert len(orders) == 1, 'A→B 와 B→A 가 같은 순서로 잡아야 고리가 안 생겨요'
bank = Bank(x=10, y=0)
assert transfer(bank, 'x', 'y', 30) is False and bank.money == {'x': 10, 'y': 0} and bank.held == []
bank = Bank(x=100)
assert transfer(bank, 'x', 'x', 30) is False and bank.money == {'x': 100}, '자기에게 보내기'
assert transfer(Bank(x=100, y=0), 'x', 'y', -5) is False, '음수를 보내면 거꾸로 빼 와요'
bank = Bank(x=100)
try:
    transfer(bank, 'x', 'nobody', 30)
except KeyError:
    pass
assert bank.held == [], '예외가 나도 둘 다 놓아야 해요'
assert bank.money['x'] == 100, '받을 곳이 없으면 돈이 빠지면 안 돼요'
print('OK — transfer')
`,
    },
    setup: [
      repo('feat: 송금', {
        'ring.py': `"""누가 서로를 기다리는지. 실행: python3 ring.py (고리의 tx 를 한 줄에 하나씩)"""
import csv


def ring(locks):
    """locks: [(tx, 계좌, 'holds' · 'waits')]. 고리를 이루는 tx 를 이름순으로. 없으면 [].

    tx 는 하나만 기다려요. 고리 뒤에서 기다리기만 하는 것은 빼요.
    """
${RING_BUG}

if __name__ == '__main__':
    with open('locks.csv', encoding='utf-8') as f:
        rows = [(r['tx'], r['account'], r['state']) for r in csv.DictReader(f)]
    print('\\n'.join(ring(rows)))
`,
        'transfer.py': `"""송금."""


def transfer(bank, a, b, won):
    """a 에서 b 로. 됐으면 True. 모자라거나, 자기에게거나, won 이 0보다 크지 않으면 False.

    bank.lock(계좌) · bank.unlock(계좌), bank.money[계좌]. 끝나면 (예외가 나도) 쥔 것을 모두 놓아요.
    """
${BUG}`,
      }),
    ],
    steps: [
      lookUp(
        '지금 무엇이든 기다리고 있는 tx 의 수',
        'waiting.txt',
        [5],
        { sh: ['cat locks.csv', 'grep -c waits locks.csv > answers/waiting.txt'] },
        '실장은 이걸 다 죽이라고 했어요.',
      ),
      fixCode(
        '⟦기다림을 따라가 고리만 찾기¦서로 기다리는 tx 를 하나도 못 찾는다⟧',
        'ring.py',
        'test_ring.py',
        RING_BUG,
        RING_FIX,
        '"계좌 → 쥔 tx" 와 "tx → 그가 기다리는 것을 쥔 tx" 두 dict 를 만들어요. 아무 tx 에서나 따라가다 이미 지나온 tx 를 만나면 거기부터가 고리예요 (`seen[seen.index(at):]`).',
        '출발한 곳이 고리 밖일 수 있어요. 그래서 처음부터가 아니라 다시 만난 곳부터 잘라요.',
      ),
      lookUp(
        '고리를 이루는 tx',
        'ring.txt',
        RING,
        { sh: ['python3 ring.py > answers/ring.txt', 'cat answers/ring.txt'] },
        '이 셋 중 하나만 놓으면 나머지 넷은 저절로 끝나요.',
      ),
      lookUp(
        `고리에서 이름이 가장 뒤인 tx 를 멈추면, 그가 쥐고 있던 계좌는`,
        'freed.txt',
        [acc[hold[tx.indexOf([...RING].sort().at(-1)!)]!]!],
        { sh: ['tail -1 answers/ring.txt', `grep "^${[...RING].sort().at(-1)}," locks.csv`] },
        '이 계좌를 기다리던 것이 바로 이어서 움직여요. 멈춘 송금은 다시 하면 돼요.',
      ),
      fixCode(
        '⟦언제나 같은 순서로 잡고, 무슨 일이 있어도 놓기¦엇갈려 보내면 둘 다 멈추고, 잡다가 실패하면 쥔 것을 안 놓는다⟧',
        'transfer.py',
        'test_transfer.py',
        BUG,
        FIX,
        '`first, second = sorted((a, b))` 순서로 잡아요. 자기에게 보내기와 0 이하는 잡기 전에 False. `lock` 바로 다음에 `try … finally: unlock` 을 겹쳐 쓰면 어디서 터져도 놓여요. 받을 계좌가 없으면 돈을 빼기 전에 터지게, `bank.money[b]` 를 먼저 읽는 것도 방법이에요.',
        '모두가 작은 것부터 잡으면, 큰 것을 쥐고 작은 것을 기다리는 사람이 없어요. 그래서 고리가 못 생겨요.',
      ),
      writeDoc(
        'LOCKS.md: "순서: " (이름이 작은 계좌부터), "시간: " (못 잡으면 얼마 뒤 포기), "멈출 때: " (고리에서 하나만) 세 줄',
        'LOCKS.md',
        [
          '순서: 이름이 작은 계좌부터 잡아요',
          '시간: 3초 안에 못 잡으면 포기하고 다시 시도해요',
          '멈출 때: ring.py 로 고리를 찾아 하나만 멈춰요',
        ],
        ['순서: ', '시간: ', '멈출 때: ', '하나'],
        '세 줄이면 돼요.',
        '새로 자물쇠를 쓰는 코드가 이 순서를 안 지키면 고리는 돌아와요. 그래서 적어 둬요.',
      ),
      saveWork(
        ['ring.py', 'test_ring.py', 'transfer.py', 'test_transfer.py', 'LOCKS.md'],
        'fix: 같은 순서로 잡는 송금',
        '껐다 켜기는 오늘 안 했어요.',
      ),
    ],
  }
})

// ── 4. 두 번 팔린 마지막 좌석 ──

export const lastSeat = job((pick) => {
  const SHOW = pick('악마의 밤', '뿔피리 연주회', '지옥 불꽃놀이', '검은 고양이')
  const seat = (i: number) => `${'ABCD'[Math.floor(i / 5)]}${(i % 5) + 1}`
  const NOW = '2026-03-20 14:00'
  const dup = pick([3, 11, 17], [2, 9, 16], [5, 12, 18], [4, 10, 19])
  const old = pick([6, 13], [8, 12], [1, 15], [9, 16])
  const rows: (string | number | null)[][] = []
  range(20).forEach((i) => {
    if (i % 7 === 0) return
    const expired = old.includes(i)
    rows.push([rows.length + 1, seat(i), 500 + i, expired ? 'held' : 'paid', expired ? '2026-03-20 13:40' : null])
  })
  // Both buyers read "비어 있음" and both paid.
  for (const i of dup) if (i % 7) rows.push([rows.length + 1, seat(i), 600 + i, 'paid', null])
  const DUP = dup.filter((i) => i % 7 && !old.includes(i))
  const SECOND = DUP.map((i) => 600 + i)
  const fresh = pick(12, 6, 13, 1)
  const SETUP = `DROP TABLE IF EXISTS black_seat;
CREATE TABLE black_seat (id serial PRIMARY KEY, seat text NOT NULL, buyer int NOT NULL, state text NOT NULL, held_until timestamp);
INSERT INTO black_seat VALUES ${values(rows)};
SELECT setval('black_seat_id_seq', 100);`
  const TWICE = "SELECT seat FROM black_seat WHERE state = 'paid' GROUP BY seat HAVING count(*) > 1"
  const LATER = `SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY seat ORDER BY id) AS n FROM black_seat WHERE state = 'paid') t WHERE n > 1`
  const BUG = `    row = seats.get(seat)
    if row is None or row['state'] == 'held':
        seats[seat] = {'state': 'held', 'buyer': buyer, 'until': now + HOLD}
        return True
    return False


def pay(seats, seat, buyer, now):
    seats[seat] = {'state': 'paid', 'buyer': buyer, 'until': None}
    return True
`
  const FIX = `    row = seats.get(seat)
    if row is not None:
        if row['state'] == 'paid':
            return False
        if row['until'] > now and row['buyer'] != buyer:
            return False
    if sum(r['state'] == 'held' and r['buyer'] == buyer and r['until'] > now and s != seat for s, r in seats.items()) >= MOST:
        return False
    seats[seat] = {'state': 'held', 'buyer': buyer, 'until': now + HOLD}
    return True


def pay(seats, seat, buyer, now):
    row = seats.get(seat)
    if row is None or row['buyer'] != buyer:
        return False
    if row['state'] == 'paid':
        return True
    if row['until'] <= now:
        return False
    seats[seat] = {'state': 'paid', 'buyer': buyer, 'until': None}
    return True
`
  return {
    id: 'black-last-seat',
    title: '두 번 팔린 좌석',
    summary: `공연 "${SHOW}" 의 같은 자리를 두 사람이 샀다. 겹친 자리를 풀고, 한 자리에 주인이 하나만 있게 DB 가 막게 하고, 잠깐 잡아 두는 자리가 제때 풀리게 한다.`,
    rank: 'senior',
    skill: 'SQL · 유일 조건 · Python',
    chapter: 'sql-index',
    culture: '하나뿐인 것은 표가 지키게 한다',
    names: ['seats.py', 'black_seat'],
    order:
      '같은 자리를 둘이 샀대? 둘 중에 비싸게 산 사람… 아 값이 같구나. 일찍 온 사람이 앉으라고 해. 현장에서 알아서.',
    advice:
      '현장에서 다투게 하면 안 돼요. 먼저 산 사람이 그대로 앉고, 나중 사람은 오늘 연락해요. "비었는지 보고 → 산다" 사이에는 언제나 틈이 있어요. 그 틈은 코드가 아니라 유일 인덱스가 막아요.',
    done: [
      '공연장에서 싸움 날 뻔한 걸 막았네. 싸움 구경도 재밌긴 한데.',
      '두 번째로 산 분께는 더 좋은 자리를 드렸어요. 먼저 말하면 화가 고마움이 되기도 해요.',
    ],
    files: {
      ...ANSWERS,
      'test_seats.py': `"""seats.py 테스트. 실행: python3 test_seats.py (테스트는 고치지 마세요)"""
from seats import HOLD, MOST, hold, pay

s = {}
assert hold(s, 'A1', 'u', 0) is True
assert hold(s, 'A1', 'v', HOLD - 1) is False, '남이 잡아 둔 동안은 못 잡아요'
assert hold(s, 'A1', 'u', 10) is True and s['A1']['until'] == 10 + HOLD, '내가 다시 누르면 늘어나요'
assert hold(s, 'A1', 'v', 10 + HOLD) is True, '시간이 지나면 풀려요 (딱 그 시각부터)'
assert pay(s, 'A1', 'u', 11 + HOLD) is False, '내 시간이 지나 남이 잡았으면 못 사요'
assert pay(s, 'A1', 'v', 11 + HOLD) is True and s['A1']['state'] == 'paid'
assert pay(s, 'A1', 'v', 9999) is True, '결제 알림이 두 번 와도 그대로 True'
assert hold(s, 'A1', 'u', 99999) is False, '팔린 자리는 영영'
s = {}
hold(s, 'B1', 'u', 0)
assert pay(s, 'B1', 'u', HOLD) is False, '늦은 결제는 받지 않아요 (돈을 돌려줘요)'
assert pay(s, 'B2', 'u', 0) is False, '안 잡은 자리'
s = {}
for i in range(MOST):
    assert hold(s, f'C{i}', 'u', 0) is True
assert hold(s, 'C9', 'u', 0) is False, '한 사람이 자리를 다 잡아 두면 안 돼요'
assert hold(s, 'C0', 'u', 1) is True, '이미 잡은 자리는 다시 눌러도 돼요'
assert hold(s, 'C9', 'u', HOLD + 1) is True, '풀린 것은 세지 않아요'
print('OK — seats')
`,
    },
    setup: [
      repo('feat: 좌석', {
        'seats.py': `"""좌석 잡기와 사기. seats 는 {자리: {'state', 'buyer', 'until'}}. 시각은 초."""

HOLD = 600
MOST = 4


def hold(seats, seat, buyer, now):
    """자리를 HOLD 초 동안 잡아요. 잡았으면 True.

    팔린 자리와 남이 잡고 있는 (until > now) 자리는 False. 내가 잡은 자리는 다시 잡으면 시간이 늘어요.
    한 사람이 함께 잡을 수 있는 것은 MOST 자리까지 (풀린 것과 지금 이 자리는 세지 않아요).
    pay 는 내가 잡고 있는 동안만 True. 이미 내가 산 자리면 또 불려도 True.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '두 사람이 돈을 낸 자리',
        'twice.txt',
        DUP.map(seat),
        { sql: `${TWICE} ORDER BY 1` },
        '저마다 "비었어요" 를 보고 산 거예요. 거짓말을 한 화면은 우리 것이에요.',
      ),
      lookUp(
        '그 자리들을 나중에 (id 가 더 큰) 산 사람 (buyer)',
        'second.txt',
        SECOND,
        { sql: `SELECT buyer FROM black_seat WHERE id IN (${LATER}) ORDER BY 1` },
        '오늘 연락드릴 분들이에요.',
      ),
      {
        label: "나중에 산 줄의 state 를 'refund' 로 (지우지 않아요)",
        hint: `\`UPDATE black_seat SET state = 'refund' WHERE id IN (${LATER})\``,
        check: [
          {
            sql: "SELECT buyer FROM black_seat WHERE state = 'refund' ORDER BY 1",
            rows: SECOND.map((b) => [String(b)]),
          },
          { sql: `SELECT count(*)::text FROM (${TWICE}) t`, rows: [['0']] },
        ],
        solve: [sql(`UPDATE black_seat SET state = 'refund' WHERE id IN (${LATER})`)],
        note: '돈을 받은 기록은 남겨요. 돌려드린 다음에도요.',
      },
      {
        label: `시간이 지난 (held_until 이 ${NOW} 보다 이른) 잡아 둔 자리를 'expired' 로`,
        hint: `\`UPDATE black_seat SET state = 'expired' WHERE state = 'held' AND held_until < '${NOW}'\``,
        check: [
          { sql: "SELECT count(*)::text FROM black_seat WHERE state = 'held'", rows: [['0']] },
          {
            sql: "SELECT seat FROM black_seat WHERE state = 'expired' ORDER BY 1",
            rows: old.map((i) => [seat(i)]).sort((a, b) => a[0]!.localeCompare(b[0]!)),
          },
        ],
        solve: [sql(`UPDATE black_seat SET state = 'expired' WHERE state = 'held' AND held_until < '${NOW}'`)],
        note: '결제 화면을 띄워 놓고 떠난 사람의 자리예요. 풀어 주지 않으면 빈 채로 공연이 끝나요.',
      },
      {
        label:
          '한 자리에 살아 있는 (held · paid) 줄은 ⟦하나만: 조건이 붙은 유일 인덱스¦하나만 있게, DB 가 스스로 막게⟧',
        hint: "`CREATE UNIQUE INDEX black_seat_one ON black_seat (seat) WHERE state IN ('held', 'paid')`",
        check: [
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_seat' AND indexdef LIKE 'CREATE UNIQUE INDEX%(seat) WHERE%held%paid%'",
            rows: [['true']],
          },
        ],
        solve: [sql("CREATE UNIQUE INDEX black_seat_one ON black_seat (seat) WHERE state IN ('held', 'paid')")],
        note: '환불하고 만료된 줄은 여럿이어도 되고, 살아 있는 것은 하나뿐이에요. 조건 없는 UNIQUE 였다면 한 번 환불한 자리는 다시 못 팔아요.',
      },
      fixCode(
        '⟦잡기 · 사기의 규칙을 시각까지¦시간이 지난 자리도 못 잡고, 안 잡은 자리도 팔린다⟧',
        'seats.py',
        'test_seats.py',
        BUG,
        FIX,
        '팔린 자리면 False. `until > now` 이고 남의 것이면 False. 잡은 수를 셀 때는 풀린 것과 지금 자리를 빼요. pay 는 주인이 나인지, 이미 샀는지, 시간이 남았는지를 차례로 봐요.',
        '돈을 낸 순간에 이미 남의 자리일 수 있어요. 그래서 pay 도 다시 확인해요.',
      ),
      {
        label: `인덱스가 정말 막는지: 팔린 자리 ${seat(fresh)} 를 buyer 999 가 또 'paid' 로. 겹치면 넣지 않게 (ON CONFLICT DO NOTHING) 넣어 보고, 들어간 줄 수 → answers/blocked.txt`,
        hint: `\`INSERT INTO black_seat (seat, buyer, state) VALUES ('${seat(fresh)}', 999, 'paid') ON CONFLICT DO NOTHING RETURNING seat\` 의 결과 줄 수예요. 뒤의 \`ON CONFLICT\` 를 빼면 에러로 막히는 것도 볼 수 있어요.`,
        check: [
          { answer: '0', file: 'answers/blocked.txt' },
          { sql: 'SELECT count(*)::text FROM black_seat WHERE buyer = 999', rows: [['0']] },
        ],
        solve: [
          sql(
            `INSERT INTO black_seat (seat, buyer, state) VALUES ('${seat(fresh)}', 999, 'paid') ON CONFLICT DO NOTHING RETURNING seat`,
          ),
          sh('echo 0 > answers/blocked.txt'),
        ],
        note: '막는 장치는 한 번 당해 봐야 믿을 수 있어요.',
      },
      saveWork(
        ['seats.py', 'test_seats.py'],
        'fix: 한 자리에 한 사람',
        '이제 백 명이 함께 눌러도 한 사람만 "됐어요" 를 봐요.',
      ),
    ],
  }
})

// ── 5. 3년 치 로그 표 나누기 ──

export const splitTable = job((pick) => {
  const months = pick(
    ['2026-01', '2026-02', '2026-03'],
    ['2025-12', '2026-01', '2026-02'],
    ['2025-11', '2025-12', '2026-01'],
    ['2026-02', '2026-03', '2026-04'],
  )
  const next = (m: string) => {
    const [y, n] = m.split('-').map(Number) as [number, number]
    return n === 12 ? `${y + 1}-01` : `${y}-${two(n + 1)}`
  }
  const NEXT = next(months[2]!)
  const counts = pick([320, 410, 270], [350, 290, 430], [410, 330, 280], [280, 360, 450])
  const stray = pick(3, 5, 4, 6)
  const part = (m: string) => `black_split_${m.replace('-', '_')}`
  const SETUP = `DROP TABLE IF EXISTS black_split_new, black_split_old, black_split_log CASCADE;
CREATE TABLE black_split_log (id int NOT NULL, at timestamp NOT NULL, note text NOT NULL);
${months.map((m, k) => `INSERT INTO black_split_log SELECT ${(k + 1) * 1000} + g, timestamp '${m}-01' + (g % 28) * interval '1 day' + (g % 24) * interval '1 hour', 'log' FROM generate_series(1, ${counts[k]}) g;`).join('\n')}
INSERT INTO black_split_log SELECT 9000 + g, timestamp '${NEXT}-01' + g * interval '1 second' - interval '1 second', 'edge' FROM generate_series(1, ${stray}) g;`
  const MAKE = `CREATE TABLE black_split_new (id int NOT NULL, at timestamp NOT NULL, note text NOT NULL, PRIMARY KEY (at, id)) PARTITION BY RANGE (at)`
  const PARTS = [...months, NEXT].map(
    (m) => `CREATE TABLE ${part(m)} PARTITION OF black_split_new FOR VALUES FROM ('${m}-01') TO ('${next(m)}-01')`,
  )
  return {
    id: 'black-split-table',
    title: '서랍이 하나뿐인 표',
    summary:
      '몇 년 치 로그가 한 표에 있어 한 달만 봐도 전부 뒤지고, 옛것을 지우는 데 몇 시간이 걸린다. 달마다 나눈 표로 옮기고, 이름을 바꿔치기하고, 가장 오래된 달을 통째로 떼어 낸다.',
    rank: 'senior',
    skill: 'PostgreSQL · 파티션',
    chapter: 'partitioning',
    culture: '지울 때를 생각하고 담는다',
    names: ['black_split_log', 'black_split_new', 'migrate.sql'],
    order: '로그 표가 너무 커서 느리대. 표를 새로 하나 더 만들어서 오늘부터는 거기에 써. 옛날 건… 잊어.',
    advice:
      '표를 둘로 가르면 조회하는 코드도 다 둘로 갈라져요. 달마다 나눈 (PARTITION) 표는 겉으로는 하나예요. 다만 담을 서랍이 없는 달의 줄은 못 들어가니, 다음 달 서랍까지 미리 만들어요. 경계의 1초도 조심하고요.',
    done: [
      '세 시간 걸리던 삭제가 눈 깜짝할 새? 진작 하지. …누구한테 하는 말이냐면, 나한테.',
      '코드는 한 줄도 안 바꿨어요. 이름이 같으니까요.',
    ],
    files: { ...ANSWERS, 'migrate.sql': '-- 여기에 만든 표와 옮긴 문장을 적어요\n' },
    setup: [repo('docs: 로그 표', { 'README.md': '# 로그 표\n지난 석 달만 남겨요.\n' }), { sql: SETUP }],
    steps: [
      lookUp(
        '지금 표에 든 모든 줄 수',
        'all.txt',
        [sum(counts) + stray],
        { sql: 'SELECT count(*) FROM black_split_log' },
        '옮긴 뒤에 이 숫자와 견줘요.',
      ),
      {
        label: `black_split_new 를 at 의 범위로 나눈 표로 만들기 (칸은 같게, 기본 키는 (at, id))`,
        hint: `\`${MAKE}\`. 나눈 표의 기본 키에는 나누는 칸이 꼭 들어가야 해요.`,
        check: [
          {
            sql: "SELECT partstrat::text FROM pg_partitioned_table WHERE partrelid = coalesce(to_regclass('black_split_new'), to_regclass('black_split_log'))",
            rows: [['r']],
          },
          {
            sql: "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = coalesce(to_regclass('black_split_new'), to_regclass('black_split_log')) AND contype = 'p'",
            rows: [['PRIMARY KEY (at, id)']],
          },
        ],
        solve: [sql(MAKE)],
        note: '이 표 자체는 비어 있는 껍데기예요. 담는 것은 서랍들이에요.',
      },
      {
        label: `서랍 넷 만들기: ${[...months, NEXT].map(part).join(', ')} (저마다 그 달 1일부터 다음 달 1일 전까지)`,
        hint: `\`${PARTS[0]}\` 처럼 네 번. TO 의 날은 들어가지 않아요.`,
        check: [
          {
            sql: `SELECT inhrelid::regclass::text FROM pg_inherits WHERE inhparent = coalesce(to_regclass('black_split_new'), to_regclass('black_split_log')) AND inhrelid::regclass::text <> '${part(months[0]!)}' ORDER BY 1`,
            rows: [months[1]!, months[2]!, NEXT].map((m) => [part(m)]),
          },
        ],
        solve: PARTS.map(sql),
        note: `${NEXT} 서랍을 안 만들면 자정이 지나는 순간 모든 로그가 "담을 곳이 없다" 며 실패해요.`,
      },
      {
        label:
          '모두 새 표로 옮기고 이름 바꿔치기: black_split_log → black_split_old, black_split_new → black_split_log',
        hint: '`INSERT INTO black_split_new SELECT * FROM black_split_log` 로 옮기고, 줄 수가 같은지 본 다음 한 트랜잭션으로 바꿔요: `BEGIN; ALTER TABLE black_split_log RENAME TO black_split_old; ALTER TABLE black_split_new RENAME TO black_split_log; COMMIT;`',
        check: [
          {
            sql: "SELECT relkind::text FROM pg_class WHERE relname IN ('black_split_log', 'black_split_old') ORDER BY relname",
            rows: [['p'], ['r']],
          },
          {
            sql: `SELECT count(*)::text FROM black_split_log WHERE at >= '${months[1]}-01'`,
            rows: [[String(counts[1]! + counts[2]! + stray)]],
          },
        ],
        solve: [
          sql('INSERT INTO black_split_new SELECT * FROM black_split_log'),
          sql('SELECT count(*) FROM black_split_new'),
          sql(
            'BEGIN; ALTER TABLE black_split_log RENAME TO black_split_old; ALTER TABLE black_split_new RENAME TO black_split_log; COMMIT;',
          ),
        ],
        note: '줄마다 at 을 보고 알맞은 서랍으로 저절로 가요. 바꿔치기는 한 트랜잭션이라 "표가 없는 순간" 이 없고, 잘못되면 거꾸로 바꾸면 돼요.',
      },
      lookUp(
        `다음 달 (${NEXT}) 서랍에 들어간 줄 수`,
        'edge.txt',
        [stray],
        { sql: `SELECT count(*) FROM ${part(NEXT)}` },
        '1일 0시 0분 0초의 줄도 여기예요. 앞 달이 아니라요. 경계는 한쪽에만 들어가야 겹치지도 빠지지도 않아요.',
      ),
      {
        label: `가장 오래된 달 (${months[0]}) 을 ⟦떼어 내기: DETACH 한 다음 DROP¦없애기 (한 줄씩 지우지 않고, 다른 달은 그대로)⟧`,
        hint: `\`ALTER TABLE black_split_log DETACH PARTITION ${part(months[0]!)}\` 다음 \`DROP TABLE ${part(months[0]!)}\``,
        check: [
          {
            sql: `SELECT count(*)::text FROM pg_class WHERE relname = '${part(months[0]!)}'`,
            rows: [['0']],
          },
          { sql: 'SELECT count(*)::text FROM black_split_log', rows: [[String(counts[1]! + counts[2]! + stray)]] },
        ],
        solve: [
          sql(`ALTER TABLE black_split_log DETACH PARTITION ${part(months[0]!)}`),
          sql(`DROP TABLE ${part(months[0]!)}`),
        ],
        note: 'DELETE 는 줄마다 표시를 남기고, DROP 은 서랍째 버려요. 떼어 낸 다음 바로 안 버리고 하루 두기도 해요.',
      },
      {
        label: 'migrate.sql 에 "PARTITION BY RANGE" 와 다음 달 서랍을 만드는 문장을 적어 main 에 커밋',
        hint: `\`echo "…PARTITION BY RANGE (at);" >> migrate.sql\`, 다음 달 서랍은 \`${part(NEXT)}\` 를 만들 때 쓴 문장이에요. \`git add migrate.sql\`, \`git commit -m "feat: 달마다 나눈 로그"\``,
        check: [{ gitFile: { ref: 'main', file: 'migrate.sql', contains: ['PARTITION BY RANGE', part(NEXT)] } }],
        solve: [
          sh(`echo "${MAKE};" >> migrate.sql`),
          sh(`echo "${PARTS[3]};" >> migrate.sql`),
          sh('git add migrate.sql'),
          sh('git commit -m "feat: 달마다 나눈 로그"'),
        ],
        note: '매달 25일에 다음 달 서랍을 만드는 일을 크론에 넣어 둬요. 잊으면 1일 0시에 터져요.',
      },
    ],
  }
})

export const moreSenior1: Dealt[] = [halfOrder, shuffled, deadlock, lastSeat, splitTable]
