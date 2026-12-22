import { rand } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Senior · Python: the payment company is slow and everything stops (wiki: 고장을 견디는 설계).
 * Four modules, each with a test that plays its part of the outage on a pretend clock, then the
 * customers who were charged twice while it lasted.
 */
const r = rand(1203)
const CALLS = Array.from({ length: 72 }, (_, i) => {
  const to = ['paygate', 'map', 'sms', 'weather', 'map', 'sms'][i % 6]!
  const ms = to === 'paygate' ? 30_000 : to === 'weather' ? 900 + r.int(0, 700) : 40 + r.int(0, 120)
  return `12:${String(Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 9).padStart(2, '0')} ${to} ${ms} ${to === 'paygate' ? 504 : 200}`
})

const CLIENT = `"""결제 회사에 요청 보내기. net.post(url, body, timeout) 은 timeout 초가 지나면 TimeoutError 를 내요."""

URL = 'https://paygate.example/charge'


def charge(net, order, amount):
    return net.post(URL, {'order': order, 'amount': amount}, timeout=None)
`
const TEST_CLIENT = `"""client.py 테스트. 실행: python3 test_client.py (테스트는 고치지 마세요)"""
from client import charge


class Net:
    """답이 오는 데 slow 초가 걸리는 가짜 네트워크."""

    def __init__(self, slow):
        self.slow, self.waited, self.sent = slow, 0, []

    def post(self, url, body, timeout, headers=None):
        self.sent.append((body, dict(headers or {})))
        if timeout is None or timeout >= self.slow:
            self.waited += self.slow
            return {'ok': True}
        self.waited += timeout
        raise TimeoutError


fast = Net(0.4)
assert charge(fast, 'A1', 5000) == {'ok': True}, '평소 0.4초인 답은 받아야 해요'
slow = Net(30)
try:
    charge(slow, 'A1', 5000)
except TimeoutError:
    pass
assert slow.waited <= 3, f'{slow.waited}초나 기다렸어요. 3초 안에 끊어 주세요'
key = fast.sent[0][1].get('Idempotency-Key')
assert key, '다시 보내도 한 번만 결제되게 Idempotency-Key 헤더를 붙여 주세요'
charge(fast, 'A1', 5000)
charge(fast, 'A2', 5000)
keys = [h.get('Idempotency-Key') for _, h in fast.sent]
assert keys[0] == keys[1] != keys[2], '같은 주문은 같은 번호, 다른 주문은 다른 번호여야 해요'
print('OK — client')
`
const CLIENT_BUG = "    return net.post(URL, {'order': order, 'amount': amount}, timeout=None)\n"
const CLIENT_FIX =
  "    headers = {'Idempotency-Key': f'charge-{order}'}\n    return net.post(URL, {'order': order, 'amount': amount}, timeout=3, headers=headers)\n"

const RETRY = `"""잠깐의 고장은 다시 해 보기. clock.sleep(초) 로 기다려요."""


def retry(fn, clock, rnd, tries=3):
    """fn 을 tries 번까지 불러요. 끝내 안 되면 마지막 오류를 그대로 내요."""
    while True:
        try:
            return fn()
        except TimeoutError:
            pass
`
const RETRY_BUG = `    while True:
        try:
            return fn()
        except TimeoutError:
            pass
`
const RETRY_FIX = `    for n in range(tries):
        try:
            return fn()
        except TimeoutError:
            if n == tries - 1:
                raise
            clock.sleep(rnd.uniform(0, 2**n))
`
const TEST_RETRY = `"""retry.py 테스트. 실행: python3 test_retry.py (테스트는 고치지 마세요)"""
import random

from retry import retry


class Clock:
    def __init__(self):
        self.naps = []

    def sleep(self, s):
        self.naps.append(s)


class Shop:
    def __init__(self, fails, error=TimeoutError):
        self.fails, self.calls, self.error = fails, 0, error

    def __call__(self):
        self.calls += 1
        if self.calls > 50:
            raise SystemExit('50번을 넘게 불렀어요. 횟수를 정해 주세요')
        if self.calls <= self.fails:
            raise self.error
        return '결제됨'


rnd = random.Random(3)
assert retry(Shop(2), Clock(), rnd) == '결제됨'
dead = Shop(99)
clock = Clock()
try:
    retry(dead, clock, rnd)
    raise SystemExit('끝내 실패했으면 오류를 내야 해요')
except TimeoutError:
    pass
assert dead.calls == 3, f'3번만 불러야 하는데 {dead.calls}번 불렀어요'
assert len(clock.naps) == 2, '재시도 사이에만 쉬어요 (마지막 실패 뒤에는 쉬지 않아요)'
naps = []
for _ in range(300):
    c = Clock()
    try:
        retry(Shop(99), c, rnd)
    except TimeoutError:
        naps.append(c.naps)
assert max(a for a, b in naps) <= 1 and 1.5 < max(b for a, b in naps) <= 2, '첫 쉼은 0~1초, 다음은 0~2초예요'
assert len({round(b, 3) for a, b in naps}) > 100, '모두 같은 때 두드리지 않게 흩어 주세요'
bug = Shop(99, ValueError)
try:
    retry(bug, Clock(), rnd)
except ValueError:
    pass
assert bug.calls == 1, '우리 코드의 버그(ValueError)는 다시 해도 똑같아요. 바로 내보내세요'
print('OK — retry')
`

const BREAKER = `"""계속 안 되면 잠시 부르지 않기."""


class Open(Exception):
    """끊겨 있어서 부르지 않았어요."""


class Breaker:
    def __init__(self, limit=5, rest=30):
        self.limit = limit  # 연속 몇 번 실패하면 끊을지
        self.rest = rest  # 끊은 뒤 몇 초 쉴지
        self.fails = 0
        self.since = None  # 끊은 시각

    def call(self, fn, now):
        return fn()
`
const BREAKER_BUG = '        return fn()\n'
const BREAKER_FIX = `        if self.since is not None and now - self.since < self.rest:
            raise Open
        try:
            answer = fn()
        except TimeoutError:
            self.fails += 1
            if self.fails >= self.limit:
                self.since = now
            raise
        self.fails = 0
        self.since = None
        return answer
`
const TEST_BREAKER = `"""breaker.py 테스트. 실행: python3 test_breaker.py (테스트는 고치지 마세요)"""
from breaker import Breaker, Open

calls = 0


def dead():
    global calls
    calls += 1
    raise TimeoutError


def fine():
    global calls
    calls += 1
    return 'ok'


def ask(b, fn, now):
    try:
        return b.call(fn, now)
    except (TimeoutError, Open) as e:
        return type(e).__name__


b = Breaker(limit=3, rest=30)
assert [ask(b, dead, t) for t in range(3)] == ['TimeoutError'] * 3
assert [ask(b, dead, t) for t in range(3, 32)] == ['Open'] * 29, '세 번 실패했으면 30초 동안 바로 Open 을 내요'
assert calls == 3, f'쉬는 동안에는 부르지 않아요 (부른 횟수 {calls})'
assert ask(b, dead, 32) == 'TimeoutError' and ask(b, fine, 33) == 'Open', '쉬고 한 번 불러 보고, 안 되면 또 쉬어요'
assert ask(b, fine, 62) == 'ok' and ask(b, dead, 63) == 'TimeoutError' and ask(b, fine, 64) == 'ok', '되면 처음부터 다시 세요'
print('OK — breaker')
`

const CHECKOUT = `"""주문하기. 결제가 안 돼도 주문은 받아 두고 나중에 결제해요."""


def checkout(order, pay, queue):
    """pay(order) 로 결제해요.

    돌려주는 상태: 결제되면 'paid', 결제 회사가 아프면 'pending' (queue 에 넣어 나중에 결제).
    카드 거절(ValueError) 은 손님이 고칠 일이라 'declined' 이고 큐에 넣지 않아요.
    """
    pay(order)
    return 'paid'
`
const CHECKOUT_BUG = "    pay(order)\n    return 'paid'\n"
const CHECKOUT_FIX = `    try:
        pay(order)
    except ValueError:
        return 'declined'
    except Exception:
        queue.append(order)
        return 'pending'
    return 'paid'
`
const TEST_CHECKOUT = `"""checkout.py 테스트. 실행: python3 test_checkout.py (테스트는 고치지 마세요)"""
from breaker import Open
from checkout import checkout


def raises(error):
    def pay(order):
        raise error

    return pay


queue = []
assert checkout('A1', lambda order: None, queue) == 'paid' and queue == []
assert checkout('A2', raises(TimeoutError()), queue) == 'pending', '결제 회사가 아프면 주문은 받아 둬요'
assert checkout('A3', raises(Open()), queue) == 'pending', '서킷이 끊겨 있을 때도 마찬가지예요'
assert queue == ['A2', 'A3'], '나중에 결제할 주문을 큐에 넣어 주세요'
assert checkout('A4', raises(ValueError('한도 초과')), queue) == 'declined'
assert queue == ['A2', 'A3'], '거절된 카드는 다시 해도 거절돼요. 큐에 넣지 않아요'
print('OK — checkout')
`

/** order → amount, and how many times the card was really charged during the outage. */
const CHARGED = [
  ['B201', 15000, 1],
  ['B202', 8000, 3],
  ['B203', 23000, 1],
  ['B204', 4500, 2],
  ['B205', 61000, 1],
  ['B206', 12000, 2],
] as const
const LEDGER = [0, 1, 2]
  .flatMap((k) => CHARGED.filter((c) => c[2] > k).map((c) => `P${k + 1}${c[0].slice(1)},${c[0]},${c[1]}`))
  .join('\n')
const REFUND = CHARGED.filter((c) => c[2] > 1).map((c) => `${c[0]},${c[1] * (c[2] - 1)}`)

const module = (file: string, test: string, find: string, replace: string) => ({
  check: [{ pythonPass: test }],
  solve: [{ edit: { file, find, replace } }, { sh: `python3 ${test}` }],
})

export const paymentOutage: HardMission = {
  id: 'payment-outage',
  title: '결제가 느린데 왜 로그인이 멈추죠',
  rank: 'senior',
  stack: 'python',
  minMastery: 45,
  from: 'jiyoon',
  brief:
    '큰일은 아니고요, 아니 큰일이었어요. 점심에 서비스가 통째로 멈췄어요. 죽은 서버는 없었고, 바깥 서비스 하나가 느렸을 뿐이에요. calls.log 에서 스레드를 붙잡은 곳을 찾고, client · retry · breaker · checkout 네 모듈을 고쳐 주세요. 모듈마다 테스트가 있어요 (테스트는 고치지 마세요). 그동안 두 번 결제된 손님도 charges.csv 에서 찾아 돌려줄 돈을 정리해 주세요.',
  files: {
    'calls.log': `${CALLS.join('\n')}\n`,
    'client.py': CLIENT,
    'test_client.py': TEST_CLIENT,
    'retry.py': RETRY,
    'test_retry.py': TEST_RETRY,
    'breaker.py': BREAKER,
    'test_breaker.py': TEST_BREAKER,
    'checkout.py': CHECKOUT,
    'test_checkout.py': TEST_CHECKOUT,
    'charges.csv': `payment,order,amount\n${LEDGER}\n`,
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: '스레드를 가장 오래 붙잡은 바깥 서비스 이름 → answers/cause.txt (calls.log: 시각 이름 ms 상태)',
      check: [{ answer: 'paygate', file: 'answers/cause.txt' }],
      solve: [
        {
          sh: "awk '{s[$2] += $3} END {for (k in s) print s[k], k}' calls.log | sort -rn | head -1 | awk '{print $2}' > answers/cause.txt",
        },
      ],
    },
    {
      label: 'client.py: 3초 안에 끊고, 두 번 보내도 한 번만 결제되게 (test_client.py)',
      ...module('client.py', 'test_client.py', CLIENT_BUG, CLIENT_FIX),
    },
    {
      label: 'retry.py: 세 번까지만, 쉬는 시간을 늘리고 흩어서 (test_retry.py)',
      ...module('retry.py', 'test_retry.py', RETRY_BUG, RETRY_FIX),
    },
    {
      label: 'breaker.py: 계속 실패하면 쉬는 동안 부르지 않기 (test_breaker.py)',
      ...module('breaker.py', 'test_breaker.py', BREAKER_BUG, BREAKER_FIX),
    },
    {
      label: 'checkout.py: 결제가 안 돼도 주문은 받아 두기 (test_checkout.py)',
      ...module('checkout.py', 'test_checkout.py', CHECKOUT_BUG, CHECKOUT_FIX),
    },
    {
      label: '두 번 이상 결제된 주문과 돌려줄 돈 → answers/refunds.csv (주문,금액 한 줄씩, 머리줄 없이)',
      check: [{ lines: { file: 'answers/refunds.csv', equals: REFUND } }],
      solve: [
        {
          sh: `awk -F, 'NR > 1 && seen[$2]++ {back[$2] += $3} END {for (o in back) print o "," back[o]}' charges.csv > answers/refunds.csv`,
        },
      ],
    },
  ],
  prize: 2_000_000,
  mastery: 11,
  badge: '기다림을 끊는 사람',
  done: '멱등하게요, 멱등하게! 이제 남이 느려도 우리는 안 멈추겠네요. 다음에 결제 회사가 또 아프면, 손님은 "처리 중" 만 보고 지나갈 거예요.',
}
