import type { BankStep } from '../bank/types'
import type { HardMission } from './types'

/**
 * Senior · Redis + Kafka + SQL: a first-come coupon, from the estimate to the reconciliation
 * (wiki: 설계 3 선착순 쿠폰). The Redis gate said yes to a few people whose message never reached the
 * table, which only comparing the two stores can show.
 */
const KT = 'kafka-topics.sh --bootstrap-server localhost:9092'
const KC = 'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics'

const TAPS = 500_000
const WINDOW = 10
const PEAK = TAPS / WINDOW

const GATE = `"""쿠폰 문지기. store 는 Redis 처럼 한 명령씩만 끼어들 틈 없이 실행돼요.

쓸 수 있는 명령:
  yield ('SISMEMBER', user)      들어 있으면 1
  yield ('SCARD',)               지금 몇 명인지
  yield ('SADD', user)           새로 넣었으면 1, 이미 있으면 0
  yield ('SREM', user)           빼기
  yield ('TAKE', user, limit)    아래 셋을 한 번에 (Lua): 이미 있으면 'ALREADY',
                                 limit 명이 찼으면 'SOLD_OUT', 아니면 넣고 'OK'
"""


def issue(user, limit):
    """'OK' · 'ALREADY' · 'SOLD_OUT' 가운데 하나를 돌려줘요."""
    if (yield ('SISMEMBER', user)):
        return 'ALREADY'
    if (yield ('SCARD',)) >= limit:
        return 'SOLD_OUT'
    yield ('SADD', user)
    return 'OK'
`
const GATE_BUG = `    if (yield ('SISMEMBER', user)):
        return 'ALREADY'
    if (yield ('SCARD',)) >= limit:
        return 'SOLD_OUT'
    yield ('SADD', user)
    return 'OK'
`
const GATE_FIX = `    return (yield ('TAKE', user, limit))
`
const TEST_GATE = `"""gate.py 테스트. 실행: python3 test_gate.py (테스트는 고치지 마세요)"""
import random

from gate import issue


class Store:
    def __init__(self):
        self.users = set()

    def run(self, cmd, *args):
        if cmd == 'SISMEMBER':
            return int(args[0] in self.users)
        if cmd == 'SCARD':
            return len(self.users)
        if cmd == 'SADD':
            new = args[0] not in self.users
            self.users.add(args[0])
            return int(new)
        if cmd == 'SREM':
            self.users.discard(args[0])
            return 1
        if cmd == 'TAKE':
            user, limit = args
            if user in self.users:
                return 'ALREADY'
            if len(self.users) >= limit:
                return 'SOLD_OUT'
            self.users.add(user)
            return 'OK'
        raise ValueError(cmd)


def rush(taps, limit, seed):
    """모두가 한꺼번에 눌러요. 명령 하나마다 다른 사람이 끼어들 수 있어요."""
    rnd = random.Random(seed)
    store = Store()
    alive = [[user, issue(user, limit), None] for user in taps]
    answers = []
    most = 0
    while alive:
        job = rnd.choice(alive)
        try:
            job[2] = store.run(*job[1].send(job[2]))
        except StopIteration as done:
            answers.append((job[0], done.value))
            alive.remove(job)
        most = max(most, len(store.users))
    return answers, most


for seed in range(30):
    taps = [n % 60 for n in range(90)]
    answers, most = rush(taps, 20, seed)
    ok = [user for user, answer in answers if answer == 'OK']
    assert most <= 20, f'20장인데 한때 {most}명이 받았어요. 확인과 넣기 사이에 누가 끼어들었어요'
    assert len(ok) == 20, f'20장인데 {len(ok)}명에게 OK 라고 했어요'
    assert len(set(ok)) == len(ok), '한 사람이 두 번 OK 를 받았어요'
print('OK — gate')
`

const GOT = [1007, 1012, 1019, 1023, 1031, 1044, 1058, 1060, 1077, 1081, 1093, 1099]
/** Redis said yes, the message was lost before the table. */
const LOST = [1031, 1077, 1099]
/** Delivered twice by the queue. */
const TWICE = [1012, 1060]
const ROWS = [...GOT.filter((u) => !LOST.includes(u)), ...TWICE]

const sh = (s: string): BankStep => ({ sh: s })

export const couponOpen: HardMission = {
  id: 'coupon-open',
  title: '정오의 쿠폰 1만 장',
  rank: 'senior',
  stack: 'redis',
  minMastery: 30,
  from: 'jaehyun',
  brief: `음… 정오에 쿠폰 1만 장을 풀어요. 마케팅은 ${WINDOW}초 안에 ${TAPS.toLocaleString('ko-KR')}번 눌린다고 봐요. 문지기 코드(gate.py)는 지난번에 더 나갔고, 저장하는 표(hard_coupons)는 두 번 온 메시지를 못 막았어요. 숫자부터 어림하고, 문지기 · 큐 · 표를 고친 다음, 어제 시험 운영에서 Redis(hard:coupon:users)와 표가 안 맞는 것까지 채워 주세요. 답 파일은 answers/ 에 둬요.`,
  files: { 'gate.py': GATE, 'test_gate.py': TEST_GATE, 'answers/README.md': '여기에 답 파일을 둬요.\n' },
  setup: [
    { redis: [['SADD', 'hard:coupon:users', ...GOT.map(String)]] },
    { kafka: { topic: 'hard-coupon-issued', partitions: 2, records: [{ key: '1007', value: '{"user":1007}' }] } },
    {
      sql: `CREATE TABLE hard_coupons (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, event text NOT NULL, user_id int NOT NULL);
INSERT INTO hard_coupons (event, user_id) VALUES ${ROWS.map((u) => `('noon', ${u})`).join(', ')};`,
    },
  ],
  steps: [
    {
      label: '몰릴 때 초당 요청 수 → answers/peak.txt (숫자만)',
      check: [{ answer: String(PEAK), file: 'answers/peak.txt' }],
      solve: [sh(`echo ${PEAK} > answers/peak.txt`)],
    },
    {
      label: 'gate.py 의 issue 를 고쳐 test_gate.py 통과 (장수를 넘지 않고, 한 사람 한 장)',
      check: [{ pythonPass: 'test_gate.py' }],
      solve: [{ edit: { file: 'gate.py', find: GATE_BUG, replace: GATE_FIX } }, sh('python3 test_gate.py')],
    },
    {
      label: 'hard-coupon-issued 토픽을 파티션 6개로 (컨슈머 6대가 나눠 저장)',
      check: [{ kafka: { topic: 'hard-coupon-issued', partitions: 6 } }],
      solve: [sh(`${KT} --alter --topic hard-coupon-issued --partitions 6`)],
    },
    {
      label: '저장하지 못한 메시지를 둘 hard-coupon-dlq 토픽 (파티션 1, 보관 7일 = 604800000ms)',
      check: [
        { kafka: { topic: 'hard-coupon-dlq', partitions: 1 } },
        { kafka: { topic: 'hard-coupon-dlq', config: 'retention.ms', value: '604800000' } },
      ],
      solve: [
        sh(`${KT} --create --topic hard-coupon-dlq --partitions 1 --replication-factor 3`),
        sh(`${KC} --entity-name hard-coupon-dlq --alter --add-config retention.ms=604800000`),
      ],
    },
    {
      label: 'hard_coupons 에서 두 번 저장된 줄은 id 가 작은 것만 남기기',
      check: [
        {
          sql:
            'SELECT count(*) AS rows, count(DISTINCT user_id) AS users, max(id) FILTER (WHERE id > 9) AS late FROM hard_coupons WHERE user_id NOT IN (' +
            `${LOST.join(', ')})`,
          rows: [[String(GOT.length - LOST.length), String(GOT.length - LOST.length), null]],
        },
      ],
      solve: [
        {
          sql: 'DELETE FROM hard_coupons a USING hard_coupons b WHERE a.event = b.event AND a.user_id = b.user_id AND a.id > b.id',
        },
      ],
    },
    {
      label: '같은 행사에서 한 사람이 두 줄이 될 수 없게 (event, user_id) 에 UNIQUE',
      check: [
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_coupons' AND indexdef LIKE 'CREATE UNIQUE INDEX%(event, user_id)'",
          rows: [['1']],
        },
      ],
      solve: [{ sql: 'ALTER TABLE hard_coupons ADD UNIQUE (event, user_id)' }],
    },
    {
      label: 'Redis 는 받았다는데 표에는 없는 사람 → answers/missing.txt 에 한 줄에 하나씩',
      check: [{ lines: { file: 'answers/missing.txt', equals: LOST.map(String) } }],
      solve: [
        sh(`redis-cli SMEMBERS hard:coupon:users > answers/users.txt`),
        sh(`echo ${LOST[0]} > answers/missing.txt`),
        ...LOST.slice(1).map((u) => sh(`echo ${u} >> answers/missing.txt`)),
      ],
    },
    {
      label: "그 사람들의 쿠폰을 표에 채우기 (event 는 'noon')",
      check: [
        {
          sql: "SELECT string_agg(user_id::text, ',' ORDER BY user_id) FROM hard_coupons WHERE event = 'noon'",
          rows: [[GOT.join(',')]],
        },
      ],
      solve: [
        { sql: `INSERT INTO hard_coupons (event, user_id) VALUES ${LOST.map((u) => `('noon', ${u})`).join(', ')}` },
      ],
    },
  ],
  prize: 2_000_000,
  mastery: 11,
  badge: '정오의 문지기',
  done: '음… 좋아요. 앞에서 거르고, 뒤로 미루고, 마지막에 맞춰 보기까지. 셋 중 하나만 빠져도 내일 고객센터가 불나거든요.',
}
