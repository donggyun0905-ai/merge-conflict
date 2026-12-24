import type { Dealt } from './deal'
import {
  ANSWERS,
  csv,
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
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 시니어 둘째 묶음: 조금씩 쌓이는 틀림, 함께 쓰는 서버, 지나간 날의 사실. */

// ── 1. 조금씩 더하는 집계 ──

export const deltaSum = job((pick) => {
  const shops = pick(
    ['강남', '홍대', '잠실', '판교', '부산'],
    ['대전', '광주', '수원', '일산', '대구'],
    ['종로', '성수', '여의도', '분당', '울산'],
    ['신촌', '목동', '송도', '천안', '제주'],
  )
  const step = pick(7, 9, 11, 8)
  const events = range(60).map((i) => ({
    id: i + 1,
    shop: shops[(i * 3 + (i % 4)) % 5]!,
    kind: (i + step) % 6 === 0 ? 'cancel' : 'sale',
    won: 1000 * (2 + ((i * step) % 17)),
  }))
  const CUT = pick(48, 46, 50, 47)
  const signed = (e: (typeof events)[number]) => (e.kind === 'cancel' ? -e.won : e.won)
  const total = (shop: string, upto: number) => sum(events.filter((e) => e.shop === shop && e.id <= upto).map(signed))
  /** The batch over the last ten was run twice for two shops; one more has a cancel added instead of taken off. */
  const [twiceA, twiceB, plus] = pick([0, 3, 1], [1, 4, 2], [2, 0, 4], [3, 1, 0])
  const err = shops.map((shop, i) => {
    const mine = events.filter((e) => e.shop === shop && e.id <= CUT)
    if (i === twiceA || i === twiceB)
      return sum(mine.filter((e) => e.id > CUT - 12 && e.kind === 'sale').map((e) => e.won))
    if (i === plus) return 2 * sum(mine.filter((e) => e.kind === 'cancel').map((e) => e.won))
    return 0
  })
  const SETUP = `DROP TABLE IF EXISTS black_delta_events, black_delta_total;
CREATE TABLE black_delta_events (id int PRIMARY KEY, shop text NOT NULL, kind text NOT NULL, won int NOT NULL);
INSERT INTO black_delta_events VALUES ${values(events.map((e) => [e.id, e.shop, e.kind, e.won]))};
CREATE TABLE black_delta_total (shop text PRIMARY KEY, won int NOT NULL);
INSERT INTO black_delta_total VALUES ${values(shops.map((s, i) => [s, total(s, CUT) + err[i]!]))};`
  const TRUE = `SELECT shop, sum(CASE kind WHEN 'cancel' THEN -won ELSE won END) AS won FROM black_delta_events WHERE id <= ${CUT} GROUP BY shop`
  const ADD = `UPDATE black_delta_total t SET won = t.won + n.won, upto = n.upto FROM (SELECT e.shop, sum(CASE e.kind WHEN 'cancel' THEN -e.won ELSE e.won END) AS won, max(e.id) AS upto FROM black_delta_events e JOIN black_delta_total x USING (shop) WHERE e.id > x.upto GROUP BY e.shop) n WHERE n.shop = t.shop`
  const BUG = `    for e in events:
        total['won'] += e['won']
        total['upto'] = e['id']
    return total
`
  const FIX = `    wall = min(running) if running else float('inf')
    won, upto = total['won'], total['upto']
    seen = set()
    for e in sorted(events, key=lambda e: e['id']):
        if e['id'] <= total['upto'] or e['id'] >= wall or e['id'] in seen:
            continue
        seen.add(e['id'])
        won += -e['won'] if e['kind'] == 'cancel' else e['won']
        upto = e['id']
    return {'won': won, 'upto': upto}
`
  return {
    id: 'black-delta-sum',
    title: '조금씩 더하는 집계',
    summary:
      '새로 생긴 것만 더해 빠르던 매장 합계가 진짜와 멀어졌다. ⟦두 번 더한 매장과 취소까지 더한 매장이 섞여 있다. 바로잡고, 어디까지 더했는지를 합계 옆에 두어 몇 번을 돌려도 같게 만든다.¦어느 매장이 왜 틀렸는지 찾고, 몇 번을 돌려도 같게 만든다.⟧',
    rank: 'senior',
    skill: 'SQL · 증분 집계 · Python',
    chapter: 'backfill',
    culture: '합계 옆에 "어디까지 더했는지" 를 함께 둔다',
    names: ['delta.py', 'black_delta_total', 'upto'],
    order: '합계가 좀 안 맞는다는데, 틀린 매장만 손으로 맞춰 놔. 매일 아침 네가 맞추면 되잖아.',
    advice:
      '손으로 맞추면 내일 또 틀려요. 합계와 "몇 번까지 더했는지" 를 한 문장에서 함께 바꾸면, 두 번 돌려도 둘째는 더할 게 없어요. 그리고 번호가 늦게 보이는 줄도 있어요. 아직 저장 중인 앞 번호가 있으면 거기서 멈춰야 해요.',
    done: [
      '매일 아침 맞추는 사람이 필요 없어졌네. 그 사람 시키려고 한 명 뽑으려 했는데.',
      '두 번 돌려 봐도 숫자가 그대로예요. 이제 실패하면 그냥 다시 돌리면 돼요.',
    ],
    files: {
      ...ANSWERS,
      'test_delta.py': `"""delta.py 테스트. 실행: python3 test_delta.py (테스트는 고치지 마세요)"""
from delta import add


def e(i, won, kind='sale'):
    return {'id': i, 'won': won, 'kind': kind}


zero = {'won': 0, 'upto': 0}
one = add(zero, [e(1, 100), e(2, 30, 'cancel')], [])
assert one == {'won': 70, 'upto': 2}, one
assert zero == {'won': 0, 'upto': 0}, '받은 합계를 고치지 말고 새로 돌려줘요 (실패하면 옛것을 써야 해요)'
assert add(one, [e(1, 100), e(2, 30, 'cancel')], []) == one, '같은 묶음을 또 돌려도 그대로'
assert add(one, [e(4, 5), e(3, 7)], []) == {'won': 82, 'upto': 4}, '순서가 섞여 올 수 있어요'
assert add(one, [e(3, 7), e(3, 7)], []) == {'won': 77, 'upto': 3}, '한 묶음 안에서 두 번'
held = add(one, [e(3, 7), e(5, 9)], [4, 8])
assert held == {'won': 77, 'upto': 3}, '4 가 아직 저장 중이면 5 는 다음에 더해요'
assert add(held, [e(4, 1), e(5, 9)], []) == {'won': 87, 'upto': 5}, '그래야 4 를 안 잃어요'
assert add(one, [], []) == one
print('OK — delta')
`,
    },
    setup: [
      repo('feat: 매장 합계', {
        'delta.py': `"""새로 생긴 것만 더하는 합계."""


def add(total, events, running):
    """total: {'won', 'upto'}. events: [{'id', 'kind' ('sale' · 'cancel'), 'won'}]. 새 합계를 돌려줘요.

    - upto 까지는 이미 더했어요. 취소는 빼요.
    - running: 번호는 받았지만 아직 저장이 안 끝난 id 들. 그중 가장 작은 것부터는 이번에 더하지 않아요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `합계 (black_delta_total) 는 id ${CUT} 까지 더한 것이다. 이벤트를 처음부터 더한 것 (취소는 빼기) 과 다른 매장`,
        'wrong.txt',
        shops.filter((_, i) => err[i]),
        { sql: `SELECT t.shop FROM black_delta_total t JOIN (${TRUE}) e USING (shop) WHERE t.won <> e.won ORDER BY 1` },
        '틀린 까닭은 둘이에요. 두 매장은 마지막 묶음의 판매가 두 번, 한 매장은 취소를 빼지 않고 더했어요.',
      ),
      lookUp(
        '모든 매장을 합치면 얼마나 부풀었나 (원)',
        'gap.txt',
        [sum(err)],
        { sql: `SELECT sum(t.won - e.won) FROM black_delta_total t JOIN (${TRUE}) e USING (shop)` },
        '이 숫자로 상여금이 나갈 뻔했어요.',
      ),
      {
        label: `합계에 upto (int) 칸을 더하고, 이벤트로 다시 만든 합계와 "그 매장이 어디까지 더했는지" (${CUT} 까지 중 가장 큰 id) 를 넣기`,
        hint: `\`ALTER TABLE black_delta_total ADD COLUMN upto int NOT NULL DEFAULT 0\` 다음 \`UPDATE black_delta_total t SET won = e.won, upto = e.upto FROM (SELECT shop, sum(CASE kind WHEN 'cancel' THEN -won ELSE won END) AS won, max(id) AS upto FROM black_delta_events WHERE id <= ${CUT} GROUP BY shop) e WHERE e.shop = t.shop\``,
        check: [
          {
            sql: "SELECT count(*)::text FROM black_delta_total t WHERE t.upto > 0 AND t.won = (SELECT sum(CASE kind WHEN 'cancel' THEN -won ELSE won END) FROM black_delta_events e WHERE e.shop = t.shop AND e.id <= t.upto)",
            rows: [['5']],
          },
        ],
        solve: [
          sql('ALTER TABLE black_delta_total ADD COLUMN upto int NOT NULL DEFAULT 0'),
          sql(
            `UPDATE black_delta_total t SET won = e.won, upto = e.upto FROM (SELECT shop, sum(CASE kind WHEN 'cancel' THEN -won ELSE won END) AS won, max(id) AS upto FROM black_delta_events WHERE id <= ${CUT} GROUP BY shop) e WHERE e.shop = t.shop`,
          ),
        ],
        note: '원본이 남아 있어서 다시 만들 수 있었어요. 합계만 두고 원본을 지우면 이 길이 없어요.',
      },
      {
        label: `남은 이벤트 (${CUT} 뒤) 를 upto 다음 것만 더하는 한 문장으로 더하기. 두 번 돌려도 같아야 해요`,
        hint: `\`${ADD}\`. won 과 upto 를 같은 UPDATE 에서 바꾸는 것이 핵심이에요.`,
        check: [
          {
            sql: 'SELECT shop, won::text, upto::text FROM black_delta_total ORDER BY upto',
            rows: shops
              .map((s) => [
                s,
                String(total(s, 60)),
                String(Math.max(...events.filter((e) => e.shop === s).map((e) => e.id))),
              ])
              .sort((a, b) => Number(a[2]) - Number(b[2])),
          },
        ],
        solve: [sql(ADD), sql(ADD)],
        note: '둘째로 돌렸을 때는 바뀐 줄이 0 이에요. 다시 돌려도 되는 배치는 밤에 사람을 안 깨워요.',
      },
      fixCode(
        '⟦두 번 · 취소 · 아직 저장 중인 번호¦다시 돌리면 또 더하고, 취소도 더하고, 어떤 이벤트는 영영 빠진다⟧',
        'delta.py',
        'test_delta.py',
        BUG,
        FIX,
        '`running` 의 가장 작은 번호가 벽이에요. id 순으로 보면서 upto 이하 · 벽 이상 · 이미 본 것은 건너뛰고, 취소는 빼요. 받은 dict 대신 새 dict 를 돌려줘요.',
        '번호표를 먼저 받은 줄이 나중에 저장될 수 있어요. 벽이 없으면 그 줄은 영영 빠져요.',
      ),
      writeDoc(
        'DELTA.md: "다시 돌리기: ", "처음부터: ", "견주기: " 세 줄 (견주기는 얼마나 자주 원본과 맞춰 보는지)',
        'DELTA.md',
        [
          '다시 돌리기: 실패하면 그냥 또 돌려요. upto 뒤만 더해요',
          '처음부터: 규칙이 바뀌면 원본으로 모두 다시 만들어요',
          '견주기: 하루 한 번 원본 합과 견줘 다르면 알려요',
        ],
        ['다시 돌리기: ', '처음부터: ', '견주기: '],
        '세 상황에 저마다 무엇을 하는지 적어요.',
        '조금씩 더하는 집계는 틀려도 티가 안 나요. 그래서 견주는 일이 따로 있어야 해요.',
      ),
      saveWork(
        ['delta.py', 'test_delta.py', 'DELTA.md'],
        'fix: 다시 돌려도 같은 합계',
        '아침마다 손으로 맞추던 일이 끝났어요.',
      ),
    ],
  }
})

// ── 2. 한 고객이 다 쓰는 API ──

export const noisyTenant = job((pick) => {
  const names = pick(
    ['ant', 'bee', 'cat', 'dog', 'elk'],
    ['fox', 'gnu', 'hen', 'ibis', 'jay'],
    ['kiwi', 'lynx', 'mole', 'newt', 'owl'],
    ['pug', 'quail', 'ram', 'seal', 'toad'],
  )
  const [heavy, many] = pick([2, 0], [4, 1], [1, 3], [0, 4])
  const step = pick(3, 7, 9, 13)
  const reqs = range(120).map((i) => {
    const t = i % 3 === 0 ? many : i % 8 === 1 ? heavy : (i * step + (i >> 2)) % 5
    return {
      id: i + 1,
      tenant: names[t]!,
      ms: t === heavy ? 2000 + ((i * step) % 9) * 100 : 20 + ((i * step) % 23),
      status: t !== heavy && (i * step) % 7 < 2 && i > 30 ? 503 : 200,
    }
  })
  const ms = (n: string) => sum(reqs.filter((r) => r.tenant === n).map((r) => r.ms))
  const all = sum(reqs.map((r) => r.ms))
  const big = names[heavy]!
  const busy = names[many]!
  const SETUP = `DROP TABLE IF EXISTS black_noisy_req, black_noisy_limit;
CREATE TABLE black_noisy_req (id int PRIMARY KEY, tenant text NOT NULL, ms int NOT NULL, status int NOT NULL);
INSERT INTO black_noisy_req VALUES ${values(reqs.map((r) => [r.id, r.tenant, r.ms, r.status]))};
CREATE TABLE black_noisy_limit (tenant text PRIMARY KEY, ms_per_min int NOT NULL CHECK (ms_per_min > 0));`
  const share = Math.floor((ms(big) * 100) / all)
  const CAP = pick(3000, 4000, 5000, 6000)
  const LIMIT = `INSERT INTO black_noisy_limit SELECT tenant, CASE WHEN sum(ms) * 2 > all_ms THEN ${CAP} ELSE sum(ms) * 2 END FROM black_noisy_req, (SELECT sum(ms) AS all_ms FROM black_noisy_req) a GROUP BY tenant, all_ms`
  const BUG = `    room['left'] = room.get('left', rate) - 1
    return room['left'] >= 0
`
  const FIX = `    left, at = room.get('left', rate), room.get('at', now)
    left = min(rate, left + max(0, now - at) * rate / 60)
    room['left'], room['at'] = left, max(now, at)
    if cost > left and not (cost > rate and left == rate):
        return False
    room['left'] = left - cost
    return True
`
  const FAIR_BUG = `    return waiting[:n]
`
  const FAIR_FIX = `    lines, turn = {}, []
    for tenant, job in waiting:
        lines.setdefault(tenant, []).append((tenant, job))
    while len(turn) < n and any(lines.values()):
        for line in lines.values():
            if line and len(turn) < n:
                turn.append(line.pop(0))
    return turn
`
  return {
    id: 'black-noisy-tenant',
    title: '옆집이 시끄러운 API',
    summary:
      '고객사 다섯이 함께 쓰는 API 가 느려져 멀쩡한 고객들이 503 을 받는다. ⟦요청 수가 아니라 쓴 시간으로 범인을 찾고, 비용으로 세는 한도와 차례를 나누는 대기줄을 만든다.¦누가 서버를 쓰는지 찾고, 한 고객 때문에 남이 다치지 않게 한다.⟧',
    rank: 'senior',
    skill: 'SQL · 한도 · Python',
    chapter: 'python-rate-limit',
    culture: '한 고객의 욕심이 다른 고객의 장애가 되지 않게 한다',
    names: ['limit.py', 'fair.py', 'black_noisy_limit'],
    order: `요청 제일 많이 보내는 데가 범인이지. ${busy} 네, 막아 버려. 돈도 제일 적게 내는 데야.`,
    advice: `${josa(busy, '은', '는')} 많이 보내지만 하나가 몇십 ms 예요. 서버의 시간을 누가 썼는지로 봐야 해요. 막는 것도 "몇 번" 이 아니라 "얼마나" 로 세고, 줄은 고객마다 따로 세워서 돌아가며 받아요.`,
    done: [
      `${busy} 한테 막는다고 전화할 뻔했네. 거기 사장님 무섭거든.`,
      '한 고객이 만 개를 넣어도 다른 고객은 바로 다음 차례예요.',
    ],
    files: {
      ...ANSWERS,
      'test_limit.py': `"""limit.py 테스트. 실행: python3 test_limit.py (테스트는 고치지 마세요)"""
from limit import allow

room = {}
assert allow(room, 600, 500, 0) is True and room['left'] == 100
assert allow(room, 600, 200, 0) is False and room['left'] == 100, '거절한 것은 빼지 않아요'
assert allow(room, 600, 200, 10) is True, '10초에 100ms 씩 다시 차요'
assert room['left'] == 0
assert allow(room, 600, 1, 5) is False, '시계가 뒤로 가도 차지 않아요'
assert allow(room, 600, 100, 20) is True, '뒤로 간 시계 때문에 두 번 차면 안 돼요'
assert allow(room, 600, 1, 20) is False
assert allow(room, 600, 600, 99999) is True and room['left'] == 0, '오래 쉬어도 한도보다 더 쌓이지 않아요'
big = {}
assert allow(big, 600, 900, 0) is True, '한도보다 큰 하나는 가득 찼을 때만 받아요 (안 그러면 영영 못 해요)'
assert big['left'] == -300 and allow(big, 600, 1, 30) is False, '대신 빚을 다 갚을 때까지 기다려요'
assert allow(big, 600, 1, 31) is True
print('OK — limit')
`,
      'test_fair.py': `"""fair.py 테스트. 실행: python3 test_fair.py (테스트는 고치지 마세요)"""
from fair import take

w = [('a', 1), ('a', 2), ('a', 3), ('b', 4), ('a', 5), ('c', 6)]
assert take(w, 3) == [('a', 1), ('b', 4), ('c', 6)], '고객마다 하나씩 돌아가며'
assert take(w, 5) == [('a', 1), ('b', 4), ('c', 6), ('a', 2), ('a', 3)], '남은 자리는 기다리는 사람이 써요'
assert take(w, 99) == [('a', 1), ('b', 4), ('c', 6), ('a', 2), ('a', 3), ('a', 5)]
assert take(w, 0) == [] and take([], 3) == []
assert len(w) == 6, '받은 목록은 건드리지 않아요'
print('OK — fair')
`,
    },
    setup: [
      repo('feat: 한도', {
        'limit.py': `"""고객마다 1분에 쓸 수 있는 서버 시간 (ms)."""


def allow(room, rate, cost, now):
    """room: 이 고객의 {'left', 'at'} (처음엔 빈 dict, 가득 찬 것으로). 받으면 True.

    - rate: 1분에 쓸 수 있는 ms. 시간이 지난 만큼 고르게 다시 차고, rate 를 넘게 쌓이지 않아요.
    - cost: 이 요청이 쓸 ms. 모자라면 False (빼지 않아요).
    - rate 보다 큰 요청은 가득 찼을 때만 받고, 남은 것이 음수 (빚) 가 돼요.
    - now: 초. 뒤로 갈 수도 있어요.
    """
${BUG}`,
        'fair.py': `"""대기줄에서 다음에 할 것 고르기."""


def take(waiting, n):
    """waiting: [(고객, 일)] 온 순서. 고객마다 하나씩 돌아가며 n 개까지. 고객의 순서는 줄에 처음 나온 순서."""
${FAIR_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '서버 시간 (ms 의 합) 을 가장 많이 쓴 고객',
        'heavy.txt',
        [big],
        { sql: 'SELECT tenant, count(*), sum(ms) FROM black_noisy_req GROUP BY tenant ORDER BY 3 DESC' },
        `요청 수로 줄을 세우면 ${josa(busy, '이', '가')} 맨 위예요. 시간으로 세우면 ${big} 예요.`,
      ),
      lookUp(
        '그 고객이 쓴 시간은 모두의 몇 % 인가 (소수점 버림)',
        'share.txt',
        [share],
        {
          sql: `SELECT sum(ms) FILTER (WHERE tenant = '${big}') * 100 / sum(ms) FROM black_noisy_req`,
        },
        '다섯이 나눠 쓰는 서버를 하나가 거의 다 써요.',
      ),
      lookUp(
        '그 고객이 아닌데 503 을 받은 요청 수',
        'hurt.txt',
        [reqs.filter((r) => r.status === 503 && r.tenant !== big).length],
        { sql: `SELECT count(*) FROM black_noisy_req WHERE status = 503 AND tenant <> '${big}'` },
        '아무 잘못 없는 고객들이에요. 이 사람들이 먼저 떠나요.',
      ),
      fixCode(
        '⟦몇 번이 아니라 얼마나 (ms) 로 세는 한도¦무거운 요청도 가벼운 요청도 똑같이 한 번이다⟧',
        'limit.py',
        'test_limit.py',
        BUG,
        FIX,
        '먼저 지난 시간만큼 채워요: `min(rate, left + (now - at) * rate / 60)`. `at` 은 뒤로 가지 않게 `max`. 그다음 cost 가 left 보다 크면 거절하는데, `cost > rate` 이고 가득 찼을 때 하나만 예외로 받아요.',
        '한 번에 큰 요청 하나와 작은 요청 백 개를 같은 자로 잴 수 있어요.',
      ),
      fixCode(
        '⟦고객마다 돌아가며 하나씩¦한 고객이 줄을 다 차지한다⟧',
        'fair.py',
        'test_fair.py',
        FAIR_BUG,
        FAIR_FIX,
        '고객 → 그 고객의 줄 (list) dict 를 만들고, n 개가 될 때까지 모든 줄을 돌며 맨 앞 하나씩 꺼내요. 모든 줄이 비면 멈춰요.',
        '한도는 총량을 막고, 이 줄은 순서를 지켜요. 둘 다 있어야 해요.',
      ),
      {
        label: `black_noisy_limit 에 고객마다 한도 넣기: 지금 쓰는 ms 의 두 배. 다만 전체의 절반을 넘게 쓰는 고객은 ${CAP}`,
        hint: `\`${LIMIT}\``,
        check: [
          {
            sql: 'SELECT tenant, ms_per_min::text FROM black_noisy_limit ORDER BY tenant',
            rows: [...names].sort().map((n) => [n, String(n === big ? CAP : ms(n) * 2)]),
          },
        ],
        solve: [sql(LIMIT)],
        note: '평소의 두 배까지는 아무도 몰라요. 한도는 장난을 막으려는 것이지 손님을 혼내려는 게 아니에요.',
      },
      writeDoc(
        `CUSTOMER.md: ⟦${big}¦그⟧ 고객께 보낼 글. "무엇: ", "언제부터: ", "대신: " 세 줄, 한도 ${CAP} 도 적기`,
        'CUSTOMER.md',
        [
          `무엇: 1분에 쓰는 서버 시간에 ${CAP}ms 한도가 생겨요`,
          '언제부터: 2주 뒤부터. 그동안은 넘으면 메일로만 알려 드려요',
          '대신: 큰 조회를 나눠 받는 방법과 밤에 도는 전용 줄을 드려요',
        ],
        ['무엇: ', '언제부터: ', '대신: ', String(CAP)],
        '막기 전에 미리 말하고, 다른 길을 함께 드려요.',
        '갑자기 막힌 고객은 떠나고, 미리 들은 고객은 코드를 고쳐요.',
      ),
      saveWork(
        ['limit.py', 'fair.py', 'test_limit.py', 'test_fair.py', 'CUSTOMER.md'],
        'feat: 고객마다 나눠 쓰는 서버',
        '막은 고객은 하나도 없어요.',
      ),
    ],
  }
})

// ── 3. 남 때문에 죽는 서버 ──

export const badNeighbour = job((pick) => {
  const svc = pick(
    ['pay', 'image', 'search', 'mail'],
    ['order', 'report', 'login', 'chat'],
    ['cart', 'thumb', 'stock', 'push'],
    ['coupon', 'export', 'review', 'sms'],
  )
  const [victim, leak] = svc as [string, string, string, string]
  const HOST = pick(4096, 6144, 5120, 8192)
  const flat = pick([500, 0, 300, 180], [620, 0, 410, 150], [450, 0, 520, 220], [700, 0, 380, 260])
  const from = pick(400, 500, 350, 600)
  const grow = pick(260, 410, 330, 590)
  const rows = range(12).flatMap((h) =>
    svc.map((s, i) => [`${two(h)}:00`, s, i === 1 ? from + grow * (h % 10) : flat[i]! + ((h * 37 + i * 11) % 60)]),
  )
  const kills = pick([3, 0, 1, 0], [4, 1, 0, 1], [3, 0, 0, 2], [5, 0, 2, 1])
  const log = range(40).map((i) => `09:${two(i)} kernel: eth0 link ok`)
  let k = 0
  kills.forEach((n, i) =>
    range(n).forEach(() => {
      const at = (3 + k * pick(7, 5, 11, 9)) % 40
      k++
      log.push(
        `10:${two(at)} kernel: Out of memory: Killed process ${3000 + k * 13} (${svc[i]}) total-vm:${HOST * 900}kB`,
      )
    }),
  )
  log.sort()
  const peak = (i: number) => Math.max(...rows.filter((r) => r[1] === svc[i]).map((r) => r[2] as number))
  const last = Math.max(...range(10).map((h) => from + grow * h))
  const round = (n: number) => Math.ceil(n / 64) * 64
  const BUG = `        store[key] = make(key)
    return store[key]
`
  const FIX = `        store[key] = make(key)
        while len(store) > MOST:
            store.pop(next(iter(store)))
        return store[key]
    store[key] = store.pop(key)
    return store[key]
`
  const PLAN_BUG = `    return {name: host for name in peaks}
`
  const PLAN_FIX = `    def up(mb):
        return -(-mb // 64) * 64

    plan = {n: up(p * 3 // 2) for n, p in peaks.items() if n not in leaky}
    left = host - KEEP - sum(plan.values())
    if not leaky:
        if left < 0:
            raise ValueError('메모리가 모자라요')
        return plan
    share = left // len(leaky) // 64 * 64
    if share < 64:
        raise ValueError('메모리가 모자라요')
    plan.update({n: share for n in leaky})
    return plan
`
  const KEEP = 512
  const share = Math.floor((HOST - KEEP - sum([0, 2, 3].map((i) => round(Math.floor((peak(i) * 3) / 2))))) / 64) * 64
  const planned = svc.map((s, i) => [s, i === 1 ? share : round(Math.floor((peak(i) * 3) / 2))] as const)
  return {
    id: 'black-bad-neighbour',
    title: '죽은 건 내가 아닌데',
    summary: `${victim} 서버가 자꾸 죽는데 ${victim} 의 코드에는 아무 문제가 없다. ⟦같은 기계에서 메모리를 끝없이 먹는 이웃을 찾아 고치고, 저마다 쓸 수 있는 만큼을 나눈다.¦정말 죽게 만든 것을 찾아 고치고, 다시는 이렇게 죽지 않게 한다.⟧`,
    rank: 'senior',
    skill: 'Linux · 메모리 · Python',
    chapter: 'k8s-pods',
    culture: '함께 쓰는 기계에는 저마다의 한도를 둔다',
    names: ['cache.py', 'plan.py', 'limits.csv'],
    order: `${josa(victim, '이', '가')} 하루에도 몇 번씩 죽어! ${victim} 만든 사람 불러서 밤새 고치라고 해. 그 코드가 문제야.`,
    advice: `커널은 메모리가 모자라면 "큰 것" 을 죽이지, 잘못한 것을 죽이지 않아요. ${victim} 의 메모리는 하루 종일 비슷해요. 누가 계속 자라는지 보세요. 고친 뒤에도 한도를 둬야 다음엔 잘못한 쪽이 혼자 죽어요.`,
    done: [
      `${victim} 담당자한테 소리 지를 뻔했네. …이미 질렀어. 사과해야 하나?`,
      '이제 새는 서버는 자기만 다시 켜져요. 옆집은 몰라요.',
    ],
    files: {
      ...ANSWERS,
      'kern.log': log.join('\n') + '\n',
      'memory.csv': csv('time,service,mb', rows),
      'test_cache.py': `"""cache.py 테스트. 실행: python3 test_cache.py (테스트는 고치지 마세요)"""
import cache

made = []


def make(key):
    made.append(key)
    return key * 2


cache.MOST = 3
for k in 'abc':
    assert cache.get(k, make) == k * 2
assert cache.get('a', make) == 'aa' and made == ['a', 'b', 'c'], '있는 것은 다시 만들지 않아요'
cache.get('d', make)
assert len(cache.store) == 3, ('MOST 보다 많이 쌓이면 안 돼요', len(cache.store))
assert 'a' in cache.store and 'b' not in cache.store, '방금 쓴 a 말고, 가장 오래 안 쓴 b 를 버려요'
for i in range(5000):
    cache.get(str(i), make)
assert len(cache.store) == 3
print('OK — cache')
`,
      'test_plan.py': `"""plan.py 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import KEEP, limits

assert limits({'a': 100, 'b': 128}, 4096, set()) == {'a': 192, 'b': 192}, '가장 많이 쓴 때의 1.5배, 64 단위로 올림'
got = limits({'a': 100, 'z': 9000}, 2048, {'z'})
assert got == {'a': 192, 'z': (2048 - KEEP - 192) // 64 * 64}, ('새는 것은 남는 만큼만', got)
got = limits({'a': 100, 'y': 9000, 'z': 9000}, 2048, {'y', 'z'})
assert got['y'] == got['z'] == (2048 - KEEP - 192) // 2 // 64 * 64, '둘이 새면 반씩'
for peaks, host, leaky in [({'a': 3000}, 4096, set()), ({'a': 1000, 'z': 1}, 2048, {'z'})]:
    try:
        limits(peaks, host, leaky)
    except ValueError:
        continue
    raise AssertionError('다 합쳐 기계를 넘으면 ValueError')
print('OK — plan')
`,
    },
    setup: [
      repo('feat: 그림 줄이기 캐시', {
        'cache.py': `"""${leak} 서버가 만든 결과를 기억해 두는 곳."""

MOST = 1000
store = {}


def get(key, make):
    """있으면 그것을, 없으면 make(key) 로 만들어 기억해요. MOST 개까지만, 넘으면 가장 오래 안 쓴 것부터 버려요."""
    if key not in store:
${BUG}`,
        'plan.py': `"""한 기계를 나눠 쓰는 서버마다의 메모리 한도 (MB). 실행: python3 plan.py <기계 MB> <새는 서버>"""
import csv
import sys

KEEP = ${KEEP}  # 운영체제 몫


def limits(peaks, host, leaky):
    """peaks: {서버: 가장 많이 쓴 MB}. {서버: 한도} 를 돌려줘요.

    - 멀쩡한 서버: 가장 많이 쓴 때의 1.5배 (소수점 버림) 를 64 단위로 올림.
    - 새는 서버 (leaky): 기계에서 KEEP 과 멀쩡한 서버 몫을 뺀 나머지를 똑같이 나눠 64 단위로 내림.
    - 다 더해 기계를 넘거나 새는 서버 몫이 64 보다 작으면 ValueError.
    """
${PLAN_BUG}

if __name__ == '__main__':
    peaks = {}
    with open('memory.csv', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            peaks[r['service']] = max(peaks.get(r['service'], 0), int(r['mb']))
    for name, mb in limits(peaks, int(sys.argv[1]), set(sys.argv[2:])).items():
        print(f'{name},{mb}')
`,
      }),
    ],
    steps: [
      {
        label:
          '커널이 메모리 때문에 죽인 (Killed process) 서버들 가운데 가장 많이 죽은 것의 이름과 횟수 → answers/killed.txt (예: api 7)',
        hint: "`grep Killed kern.log | cut -d'(' -f2 | cut -d')' -f1 | sort | uniq -c`",
        check: [{ answer: `${victim} ${kills[0]}`, file: 'answers/killed.txt' }],
        solve: [
          sh("grep Killed kern.log | cut -d'(' -f2 | cut -d')' -f1 | sort | uniq -c"),
          sh(`echo "${victim} ${kills[0]}" > answers/killed.txt`),
        ],
        note: '스스로 죽은 게 아니라 죽임을 당했어요. 앱 로그에 아무것도 없던 까닭이에요.',
      },
      {
        label: `메모리가 계속 자란 서버의 이름과, 가장 많이 쓴 때의 MB (memory.csv) → answers/leak.txt (예: api 900)`,
        hint: `\`sort -t, -k3 -n -r memory.csv | head -3\` 의 맨 위예요. \`grep ${leak} memory.csv\` 로 자라는 모양을 봐요.`,
        check: [{ answer: `${leak} ${last}`, file: 'answers/leak.txt' }],
        solve: [
          sh('sort -t, -k3 -n -r memory.csv | head -3'),
          sh(`grep ${leak} memory.csv`),
          sh(`echo "${leak} ${last}" > answers/leak.txt`),
        ],
        note: `${two(10)}시에 뚝 떨어진 건 고쳐져서가 아니라 한 번 다시 켜졌기 때문이에요.`,
      },
      fixCode(
        '⟦끝없이 쌓이지 않는 캐시¦며칠 돌면 메모리를 다 먹는다⟧',
        'cache.py',
        'test_cache.py',
        BUG,
        FIX,
        'dict 는 넣은 순서를 기억해요. 쓸 때마다 `store[key] = store.pop(key)` 로 맨 뒤로 옮기면 맨 앞이 가장 오래 안 쓴 것이에요. 새로 만든 뒤 MOST 를 넘으면 `store.pop(next(iter(store)))`.',
        '"기억해 두기" 에는 언제나 "언제 잊나" 가 함께 있어야 해요.',
      ),
      fixCode(
        '⟦서버마다의 메모리 한도 나누기¦모두에게 기계 전체를 쓰라고 한다⟧',
        'plan.py',
        'test_plan.py',
        PLAN_BUG,
        PLAN_FIX,
        '64 단위 올림은 `-(-mb // 64) * 64`. 멀쩡한 서버부터 정하고, `host - KEEP - 그 합` 을 새는 서버 수로 나눠요. 모자라면 ValueError.',
        '한도를 다 더한 값이 기계보다 작아야, 하나가 폭주해도 이웃이 안 죽어요.',
      ),
      {
        label: `이 기계 (${HOST}MB) 의 한도를 limits.csv 로 (새는 서버는 둘째 단계에서 찾은 것)`,
        hint: `\`python3 plan.py ${HOST} ${leak} > limits.csv\``,
        check: [{ lines: { file: 'limits.csv', equals: planned.map((p) => p.join(',')) } }],
        solve: [sh(`python3 plan.py ${HOST} ${leak} > limits.csv`), sh('cat limits.csv')],
        note: '고친 뒤에도 당분간은 새는 서버로 봐요. 정말 고쳐졌는지는 며칠 지나야 알아요.',
      },
      writeDoc(
        `SORRY.md: ${victim} 담당자에게. "까닭: " (⟦${josa(leak, '이라고', '라고')}¦앞에서 찾은 앱의 이름⟧), "고친 것: ", "다음에는: " 세 줄`,
        'SORRY.md',
        [
          `까닭: ${leak} 의 캐시가 끝없이 자라 기계의 메모리를 다 썼어요. ${victim} 잘못이 아니었어요`,
          '고친 것: 캐시의 개수를 막고 서버마다 한도를 뒀어요',
          '다음에는: 죽은 서버를 탓하기 전에 기계 전체의 메모리부터 볼게요',
        ],
        [`까닭: ${leak}`, '고친 것: ', '다음에는: '],
        '잘못 불려 와서 밤을 샐 뻔한 사람이 읽을 글이에요.',
        '억울하게 불려 온 사람에게는 까닭을 글로 돌려줘야 해요.',
      ),
      saveWork(
        ['cache.py', 'plan.py', 'test_cache.py', 'test_plan.py', 'limits.csv', 'SORRY.md'],
        'fix: 이웃을 죽이던 캐시',
        '다음에 새는 서버는 혼자 다시 켜져요.',
      ),
    ],
  }
})

// ── 4. 그때의 등급 ──

export const thenGrade = job((pick) => {
  const base = pick(100, 300, 500, 700)
  const ids = range(9).map((i) => base + 1 + i)
  const G = ['일반', '골드', 'VIP']
  const step = pick(1, 2, 4, 5)
  /** When each grade began, for each member: the day and the grade. */
  const hist = ids.map((id, i) => {
    const n = 1 + ((i + step) % 3)
    return range(n).map((k) => ({
      id,
      grade: G[(i * step + k * 2 + (i >> 1)) % 3]!,
      from: 1 + k * (20 + ((i * step) % 7)),
    }))
  })
  const many = hist.filter((h) => h.length > 1)
  /** These were never closed: two grades at once. */
  const open = many.filter((_, i) => i % 2 === pick(0, 1, 0, 1)).map((h) => h[0]!.id)
  const rows = hist.flatMap((h) =>
    h.map((x, k) => {
      const next = h[k + 1]?.from ?? null
      return [x.id, x.grade, x.from, k === 0 && open.includes(x.id) ? null : next] as [
        number,
        string,
        number,
        number | null,
      ]
    }),
  )
  const orders = range(54).map((i) => ({
    n: i + 1,
    id: ids[(i * 5 + (i >> 3)) % 9]!,
    day: 1 + ((i * (step + 6)) % 70),
    won: 1000 * (3 + ((i * 7 * step) % 19)),
  }))
  const gradeAt = (id: number, day: number) => hist[ids.indexOf(id)]!.filter((x) => x.from <= day).at(-1)!.grade
  const nowOf = (id: number) => hist[ids.indexOf(id)]!.at(-1)!.grade
  const by = (f: (o: (typeof orders)[number]) => string, g: string) =>
    sum(orders.filter((o) => f(o) === g).map((o) => o.won))
  const SETUP = `DROP VIEW IF EXISTS black_grade_sales; DROP TABLE IF EXISTS black_grade_hist, black_grade_orders;
CREATE TABLE black_grade_hist (member int NOT NULL, grade text NOT NULL, from_day int NOT NULL, to_day int);
INSERT INTO black_grade_hist VALUES ${values(rows)};
CREATE TABLE black_grade_orders (id int PRIMARY KEY, member int NOT NULL, day int NOT NULL, won int NOT NULL);
INSERT INTO black_grade_orders VALUES ${values(orders.map((o) => [o.n, o.id, o.day, o.won]))};`
  const CURRENT = 'SELECT DISTINCT ON (member) member, grade FROM black_grade_hist ORDER BY member, from_day DESC'
  const OVERLAP =
    'SELECT DISTINCT a.member FROM black_grade_hist a JOIN black_grade_hist b ON b.member = a.member AND b.from_day > a.from_day AND (a.to_day IS NULL OR a.to_day > b.from_day)'
  const CLOSE =
    'UPDATE black_grade_hist h SET to_day = n.next FROM (SELECT member, from_day, lead(from_day) OVER (PARTITION BY member ORDER BY from_day) AS next FROM black_grade_hist) n WHERE n.member = h.member AND n.from_day = h.from_day AND h.to_day IS DISTINCT FROM n.next'
  const VIEW =
    'CREATE VIEW black_grade_sales AS SELECT h.grade, sum(o.won) AS won FROM black_grade_orders o JOIN black_grade_hist h ON h.member = o.member AND o.day >= h.from_day AND (h.to_day IS NULL OR o.day < h.to_day) GROUP BY h.grade'
  const BUG = `    hist.append({'grade': grade, 'from': day, 'to': None})
    return hist
`
  const FIX = `    rows = {h['from']: h['grade'] for h in hist}
    rows[day] = grade
    out = []
    for start in sorted(rows):
        if out and out[-1]['grade'] == rows[start]:
            continue
        if out:
            out[-1]['to'] = start
        out.append({'grade': rows[start], 'from': start, 'to': None})
    return out
`
  return {
    id: 'black-then-grade',
    title: '그때는 VIP 가 아니었어요',
    summary:
      '등급별 매출이 볼 때마다 바뀐다. ⟦지난달 주문까지 "지금 등급" 으로 묶고 있었다. 등급이 바뀐 역사로 그때의 등급을 찾고, 두 등급이 겹친 기간을 정리해 다시는 겹치지 않게 한다.¦이미 끝난 지난달 매출도 그렇다. 까닭을 찾아, 언제 봐도 같은 숫자가 나오게 한다.⟧',
    rank: 'senior',
    skill: 'SQL · 이력 (SCD) · Python',
    chapter: 'dw-modeling',
    culture: '지난 일은 그때의 사실로 센다',
    names: ['grade.py', 'black_grade_hist', 'black_grade_sales'],
    order: 'VIP 매출이 어제랑 오늘 또 달라? 어제 숫자로 그냥 고정해. 보고서에 어제 날짜 적고.',
    advice:
      '회원이 VIP 가 되면 옛날에 산 것까지 VIP 매출로 옮겨 가요. 그래서 매일 바뀌어요. 이력 표에 "언제부터 언제까지 어떤 등급" 이 있으니, 주문한 날이 들어 있는 기간의 등급을 써요. 먼저 겹친 기간부터 없애고요. 겹치면 주문이 두 번 세져요.',
    done: [
      '어제 숫자가 오늘도 그대로야. 이상한데… 아, 이게 정상이구나.',
      '작년 숫자를 내년에 다시 뽑아도 같아요. 그게 보고서예요.',
    ],
    files: {
      ...ANSWERS,
      'test_grade.py': `"""grade.py 테스트. 실행: python3 test_grade.py (테스트는 고치지 마세요)"""
from grade import change


def h(*rows):
    return [{'grade': g, 'from': a, 'to': b} for g, a, b in rows]


one = change([], '일반', 1)
assert one == h(('일반', 1, None))
two = change(one, '골드', 10)
assert two == h(('일반', 1, 10), ('골드', 10, None)), '앞의 것을 닫아요'
assert one == h(('일반', 1, None)), '받은 목록은 그대로 둬요'
assert change(two, '골드', 20) == two, '같은 등급이면 새 줄이 없어요'
assert change(two, 'VIP', 10) == h(('일반', 1, 10), ('VIP', 10, None)), '같은 날 또 바뀌면 나중 것만'
assert change(two, 'VIP', 5) == h(('일반', 1, 5), ('VIP', 5, 10), ('골드', 10, None)), '늦게 알게 된 지난 일은 사이에 끼워요'
assert change(two, '일반', 10) == h(('일반', 1, None)), '바뀐 걸 되돌리면 이어 붙여요'
assert change(two, '골드', 5) == h(('일반', 1, 5), ('골드', 5, None)), '더 일찍부터였다면 앞당겨져요'
print('OK — grade')
`,
    },
    setup: [
      repo('feat: 등급 이력', {
        'grade.py': `"""회원 한 명의 등급 이력."""


def change(hist, grade, day):
    """hist: [{'grade', 'from', 'to'}] (to 는 그날부터 아님, None 이면 지금). day 부터 grade 인 새 이력을 돌려줘요.

    - 기간은 겹치지도 비지도 않아요. 이어진 두 줄의 등급이 같으면 한 줄로.
    - day 는 지난 날일 수도 있어요 (그 뒤에 이미 적힌 변경은 그대로 살아 있어요).
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '지금 보고서의 VIP 매출: 회원마다 가장 나중 (from_day 가 가장 큰) 등급으로 묶은 VIP 의 합',
        'now.txt',
        [by((o) => nowOf(o.id), 'VIP')],
        {
          sql: `SELECT g.grade, sum(o.won) FROM black_grade_orders o JOIN (${CURRENT}) g USING (member) GROUP BY g.grade ORDER BY 1`,
        },
        '누군가 등급이 바뀌는 순간, 지난 매출까지 자리를 옮겨요.',
      ),
      lookUp(
        '두 등급이 함께 살아 있는 (기간이 겹치는) 회원',
        'overlap.txt',
        open.sort((a, b) => a - b),
        { sql: `${OVERLAP} ORDER BY 1` },
        '등급을 올리면서 옛 등급을 닫지 않은 거예요.',
      ),
      {
        label: '겹친 기간 고치기: 옛 줄의 to_day 를 다음 등급이 시작한 날로 (줄 수는 그대로)',
        hint: `\`${CLOSE}\``,
        check: [
          {
            sql: 'SELECT member::text, from_day::text, to_day::text FROM black_grade_hist ORDER BY black_grade_hist.member, black_grade_hist.from_day',
            rows: hist.flatMap((h) =>
              h.map((x, k) => [String(x.id), String(x.from), h[k + 1] ? String(h[k + 1]!.from) : null]),
            ),
          },
        ],
        solve: [sql(CLOSE)],
        note: '`lead(from_day) OVER (PARTITION BY member ORDER BY from_day)` 가 "내 다음 줄의 시작" 이에요.',
      },
      {
        label:
          '또 겹치지 않게: 회원마다 ⟦열린 줄 (to_day 가 NULL) 은 하나뿐이라는 유일 인덱스¦열린 줄 (to_day 가 NULL) 이 둘일 수 없게, DB 가 스스로 막게⟧',
        hint: '`CREATE UNIQUE INDEX black_grade_open ON black_grade_hist (member) WHERE to_day IS NULL`',
        check: [
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_grade_hist' AND indexdef LIKE 'CREATE UNIQUE INDEX%(member) WHERE (to_day IS NULL)%'",
            rows: [['true']],
          },
        ],
        solve: [sql('CREATE UNIQUE INDEX black_grade_open ON black_grade_hist (member) WHERE to_day IS NULL')],
        note: '이제 옛 등급을 안 닫고 새 등급을 넣으면 그 자리에서 에러가 나요.',
      },
      {
        label: 'black_grade_sales 뷰 (grade, won): 주문한 날에 그 회원의 등급이던 것으로 묶은 매출',
        hint: `\`${VIEW}\`. 끝나는 날은 새 등급의 것이라 \`<\` 예요.`,
        check: [
          {
            sql: 'SELECT grade, won::text FROM black_grade_sales ORDER BY won DESC',
            rows: G.map((g) => [g, by((o) => gradeAt(o.id, o.day), g)] as const)
              .filter((x) => x[1])
              .sort((a, b) => b[1] - a[1])
              .map((x) => [x[0], String(x[1])]),
          },
        ],
        solve: [sql(VIEW), sql('SELECT * FROM black_grade_sales')],
        note: '세 등급을 더하면 전체 매출과 딱 같아요. 겹침이 남아 있었다면 더 컸을 거예요.',
      },
      fixCode(
        '⟦닫고 열기 · 같은 날 · 늦게 알게 된 지난 일¦새 등급이 와도 옛 등급이 안 끝난다⟧',
        'grade.py',
        'test_grade.py',
        BUG,
        FIX,
        '이력을 `{시작한 날: 등급}` dict 로 바꾸고 새 것을 넣은 다음, 날짜순으로 다시 만들어요. 앞 줄과 등급이 같으면 건너뛰고, 다르면 앞 줄의 to 를 닫고 새 줄을 열어요.',
        '끼워 넣기 경우를 하나하나 따지는 것보다, 시작한 날만 두고 다시 만드는 쪽이 덜 틀려요.',
      ),
      saveWork(['grade.py', 'test_grade.py'], 'fix: 그때의 등급으로', '등급이 바뀌어도 지난달 보고서는 안 바뀌어요.'),
    ],
  }
})

export const moreSenior2: Dealt[] = [deltaSum, noisyTenant, badNeighbour, thenGrade]
