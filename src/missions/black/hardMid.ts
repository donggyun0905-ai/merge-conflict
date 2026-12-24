import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 미들 하드 업무 (2026-12-23 사용자 요청: 일반의 심화보다 어렵고, 실제처럼): the order says only the
 * symptom, the first evidence points the wrong way, and one job runs through several tools. Same
 * rules as the other black work (index.ts): checks look at the end result and stay true.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })
const two = (n: number) => String(n).padStart(2, '0')

// ── 토요일 밤의 핫픽스: 결제가 여러 번 나갔는데 우리 로그에는 없다 ──

export const weekendHotfix = dealt((pick): BlackSpec => {
  const COUNT = pick(24, 27, 30, 26)
  /** Where in the pattern of troubles this game starts. */
  const SHIFT = pick(0, 1, 2, 3)
  const FIRST_ID = pick(301, 512, 740, 126)
  const STEP = pick(3_500, 2_700, 4_300, 3_100)
  /** The innocent-looking commit that did it. */
  const TIDY = pick('변수 이름 정리', '주석 정리', '함수 순서 정리', '빈 줄 정리')
  /** How many times each order was really charged, what we wrote down, and whether CS already paid some back. */
  const ORDERS = Array.from({ length: COUNT }, (_, n) => {
    const i = n + SHIFT
    const failed = [4, 7, 12, 15, 20].includes(i)
    const charges = [7, 15].includes(i) ? 0 : i === 12 ? 1 : failed ? 3 : i % 8 === 3 ? 3 : i % 5 === 1 ? 2 : 1
    return {
      id: `O${FIRST_ID + n}`,
      amount: 9_000 + ((i * 7) % 11) * STEP,
      status: failed ? 'failed' : 'paid',
      charges,
      back: i === 6 || i === 19 ? charges - 1 : 0,
      at: 8 * 60 + 2 + n * 3,
    }
  })
  const hm = (m: number) => `${two(Math.floor(m / 60))}:${two(m % 60)}`
  const GATE_ROWS = ORDERS.flatMap((o) => [
    ...Array.from({ length: o.charges }, (_, k) => ({
      at: o.at + k,
      text: `C${o.id.slice(1)}${k},${o.id},${o.id}-${k},${o.amount}`,
    })),
    ...Array.from({ length: o.back }, (_, k) => ({
      at: 600 + k,
      text: `R${o.id.slice(1)}${k},${o.id},${o.id}-${k + 1},-${o.amount}`,
    })),
  ]).sort((a, b) => a.at - b.at)
  const GATE_CSV = `time,id,order,key,amount\n${GATE_ROWS.map((r) => `${hm(r.at)},${r.text}`).join('\n')}\n`
  const PAY_LOG = ORDERS.flatMap((o) => {
    const tries = o.status === 'failed' ? 3 : Math.max(1, o.charges)
    return Array.from({ length: tries }, (_, k) => ({
      at: o.at + k,
      text: `${o.id} 시도 ${k + 1} ${k === tries - 1 && o.status === 'paid' ? 'paid' : 'timeout'}`,
    }))
  })
    .sort((a, b) => a.at - b.at)
    .map((l) => `${hm(l.at)} ${l.text}`)
  const MANY = ORDERS.filter((o) => o.charges > 1)
  const REFUNDS = MANY.filter((o) => o.charges - 1 > o.back).map(
    (o) => `${o.id},${(o.charges - 1 - o.back) * o.amount}`,
  )
  const REVIVE = ORDERS.filter((o) => o.status === 'failed' && o.charges > 0).map((o) => o.id)

  const payPy = (
    key: string,
    charge: string,
    extra = '',
  ) => `"""결제하기. 결제 회사의 규칙은 docs/paygate.md 에 있어요."""

TRIES = 3


def pay(gate, order, amount${extra}):
    """돌려주는 상태: 'paid' (결제됨), 'failed' (돈이 안 나갔음), 'unknown' (아직 모름)."""
    for n in range(TRIES):
        key = ${key}
        try:
            gate.charge(key, order, ${charge})
            return 'paid'
        except TimeoutError:
            pass
    return 'failed'
`
  const PAY_GOOD_KEY = payPy("f'{order}'", 'amount')
  const PAY_BAD_KEY = payPy("f'{order}-{n}'", 'amount')
  const PAY_NOW = payPy("f'{order}-{n}'", 'amount - coupon', ', coupon=0')
  const PAY_BUG = PAY_NOW.slice(PAY_NOW.indexOf('    for n in range'))
  const PAY_FIX = `    key = f'{order}'
    for _ in range(TRIES):
        try:
            gate.charge(key, order, amount - coupon)
            return 'paid'
        except TimeoutError:
            pass
    try:
        return 'paid' if gate.status(key) == 'charged' else 'failed'
    except TimeoutError:
        return 'unknown'
`
  const PAYGATE_MD = `# 결제 회사 연동 규칙

- charge(key, order, amount): 5초 안에 답이 없으면 TimeoutError. **답이 늦은 것이지, 결제가 안 된 것이 아니다.**
- key 가 같은 요청은 몇 번을 보내도 한 번만 결제된다.
- status(key): 'charged' 또는 'none'. 이것도 늦으면 TimeoutError.
`
  const TEST_PAY = `"""pay.py 테스트. 실행: python3 test_pay.py (테스트는 고치지 마세요)"""
from pay import pay


class Gate:
    """돈은 나갔는데 답이 slow 번 늦는 결제 회사."""

    def __init__(self, slow=0, dead=False, status_dead=False):
        self.slow, self.dead, self.status_dead = slow, dead, status_dead
        self.charged, self.calls = {}, 0

    def charge(self, key, order, amount):
        self.calls += 1
        if self.dead:
            raise TimeoutError
        self.charged.setdefault(key, amount)
        if self.calls <= self.slow:
            raise TimeoutError
        return {'ok': True}

    def status(self, key):
        if self.status_dead:
            raise TimeoutError
        return 'charged' if key in self.charged else 'none'


g = Gate()
assert pay(g, 'A1', 5000) == 'paid' and g.charged and g.calls == 1
g = Gate(slow=2)
assert pay(g, 'A1', 5000) == 'paid'
assert sum(g.charged.values()) == 5000, f'5,000원짜리 주문에서 {sum(g.charged.values()):,}원이 나갔어요'
g = Gate(slow=99)
assert pay(g, 'A1', 5000) == 'paid', '답은 끝내 안 왔지만 돈은 나갔어요. 결제 회사에 물어보면 알 수 있어요'
assert g.calls == 3, f'charge 는 세 번까지만 불러요 (지금 {g.calls}번)'
assert pay(Gate(dead=True), 'A1', 5000) == 'failed', '정말 결제가 안 됐으면 failed 예요'
assert pay(Gate(slow=99, status_dead=True), 'A1', 5000) == 'unknown', '물어봐도 답이 없으면 failed 라고 단정하지 말아요'
g = Gate()
pay(g, 'A1', 5000)
pay(g, 'A2', 5000)
assert len(g.charged) == 2, '다른 주문은 따로 결제돼야 해요'
g = Gate()
pay(g, 'A3', 5000, coupon=1000)
assert sum(g.charged.values()) == 4000, '쿠폰 할인은 그대로 남아 있어야 해요'
print('OK — pay')
`
  const POST_HEADS = ['원인:', '영향:', '재발 방지:']

  return {
    id: 'black-weekend-hotfix',
    title: '토요일 밤의 핫픽스',
    summary:
      '주말 배포 뒤로 카드가 여러 번 결제됐는데 우리 로그에는 흔적이 없다. 결제 회사의 기록과 맞춰 피해를 세고, 원인 커밋을 찾아 고치고, 환불할 돈과 되살릴 주문을 정리한다.',
    rank: 'mid',
    skill: 'Python',
    chapter: 'exactly-once',
    culture: '리뷰 없는 주말 배포를 하지 않는다',
    names: ['pay.py', 'test_pay.py', 'postmortem.md'],
    order:
      '카드가 여러 번 긁혔다는 전화가 아침부터 와. 근데 우리 로그엔 주문마다 paid 가 한 번뿐이거든? 손님이 착각한 거지. 토요일에 내가 핫픽스 하나 넣긴 했는데 그건 설정 숫자 하나라 상관없어. 조용히, 빨리 끝내.',
    advice:
      '우리 로그에 없다고 없던 일이 되지는 않아요. 결제 회사가 보내 준 `paygate.csv` 와 `docs/paygate.md` 를 먼저 봐요. 그리고 커밋은 제목이 아니라 바뀐 줄을 믿어요.',
    done: [
      `…내 핫픽스는 무죄네. 그 옆에 같이 넣은 "${TIDY}" 가 문제였지만. 환불 목록 재무팀에 넘겼어.`,
      'timeout 은 "안 됐다" 가 아니라 "모른다" 예요. 그걸 코드가 말하게 만들었어요. 주말 배포 금지도 이제 규칙이에요.',
    ],
    files: {
      ...ANSWERS,
      'logs/pay.log': PAY_LOG.join('\n') + '\n',
      'paygate.csv': GATE_CSV,
      'orders.csv': `order,amount,status\n${ORDERS.map((o) => `${o.id},${o.amount},${o.status}`).join('\n')}\n`,
      'test_pay.py': TEST_PAY,
    },
    setup: [
      {
        git: {
          commits: [
            {
              message: 'feat: 결제 재시도',
              files: { 'pay.py': PAY_GOOD_KEY, 'docs/paygate.md': PAYGATE_MD, 'conf/order.conf': 'pool = 10\n' },
            },
            { message: 'feat: 주문 알림', files: { 'notify.py': 'def notify(order):\n    return True\n' } },
            { message: `chore: ${TIDY}`, files: { 'pay.py': PAY_BAD_KEY } },
            { message: 'hotfix: 주말 긴급 수정', files: { 'conf/order.conf': 'pool = 30\n' } },
            { message: 'feat: 쿠폰 할인', files: { 'pay.py': PAY_NOW } },
          ],
        },
      },
    ],
    steps: [
      {
        label: '결제 회사 기록에서 두 번 이상 결제된 주문은 몇 개인가 → answers/many.txt',
        hint: "`paygate.csv` 의 셋째 열이 주문, 음수 금액은 이미 돌려준 돈이에요: `awk -F, 'NR > 1 && $5 > 0 {print $3}' paygate.csv | sort | uniq -d | wc -l > answers/many.txt`",
        check: [{ answer: String(MANY.length), file: 'answers/many.txt' }],
        solve: [
          sh('head -5 logs/pay.log'),
          sh("awk -F, 'NR > 1 && $5 > 0 {print $3}' paygate.csv | sort | uniq -d | wc -l > answers/many.txt"),
        ],
        note: `${MANY.length}개. 우리 로그의 timeout 이 사실은 결제된 것들이었어요. 로그 하나만 보면 절대 안 보여요.`,
      },
      {
        label: '이 일을 만든 커밋의 제목 → answers/commit.txt',
        hint: '한 주문의 key 가 시도마다 다른 게 이상해요. `git log --oneline -- pay.py` 로 pay.py 를 바꾼 커밋만 보고, `git show <해시>` 로 key 줄이 바뀐 커밋을 찾아요. 제목을 `echo` 로 적어요.',
        check: [{ file: 'answers/commit.txt', contains: `chore: ${TIDY}` }],
        solve: [
          sh('git log --oneline -- pay.py'),
          sh('git blame pay.py'),
          sh('git show HEAD~2'),
          sh(`echo "chore: ${TIDY}" > answers/commit.txt`),
        ],
        note: `"hotfix" 는 설정 숫자 하나였고, "${TIDY}" 가 멱등 키에 시도 번호를 붙였어요. 그래서 결제 회사는 매번 새 결제로 봤어요.`,
      },
      {
        label: 'pay.py 고치기: 몇 번을 다시 보내도 한 번만 결제되고, 모르는 것을 실패라고 하지 않게 (test_pay.py)',
        hint: "key 를 반복문 밖에서 `key = f'{order}'` 로 한 번만 만들어요. 세 번 다 늦으면 `gate.status(key)` 로 물어서 'charged' 면 'paid', 'none' 이면 'failed', 그것도 TimeoutError 면 'unknown'. 쿠폰 커밋이 살아 있어야 하니 revert 만으로는 안 돼요. `python3 test_pay.py`",
        check: [{ pythonPass: 'test_pay.py' }],
        solve: [edit('pay.py', PAY_BUG, PAY_FIX), sh('python3 test_pay.py')],
        note: '커밋을 되돌리기만 하면 세 번 다 늦은 주문이 여전히 failed 로 남아요. 버그는 두 개였어요.',
      },
      {
        label: '고친 pay.py 와 test_pay.py 를 main 에 커밋',
        hint: '`git add pay.py test_pay.py` 다음 `git commit -m "fix: 재시도에도 같은 멱등 키"`',
        check: [
          { gitSame: { ref: 'main', file: 'pay.py' } },
          { gitFile: { ref: 'main', file: 'test_pay.py', contains: ['status_dead'] } },
        ],
        solve: [sh('git add pay.py test_pay.py'), sh('git commit -m "fix: 재시도에도 같은 멱등 키"')],
        note: `테스트가 같이 들어가야 다음 "${TIDY}" 가 CI 에서 걸려요.`,
      },
      {
        label: '아직 돌려줘야 할 돈 → answers/refunds.csv (주문,금액 한 줄씩, 머리줄 없이. 이미 돌려준 돈은 빼고)',
        hint: '주문마다 결제와 환불(음수)을 다 더한 값에서 한 번 값을 빼요: `awk -F, \'NR > 1 {s[$3] += $5; if ($5 > 0) a[$3] = $5} END {for (o in s) if (s[o] > a[o]) print o "," s[o] - a[o]}\' paygate.csv > answers/refunds.csv`',
        check: [{ lines: { file: 'answers/refunds.csv', equals: REFUNDS } }],
        solve: [
          sh(
            `awk -F, 'NR > 1 {s[$3] += $5; if ($5 > 0) a[$3] = $5} END {for (o in s) if (s[o] > a[o]) print o "," s[o] - a[o]}' paygate.csv > answers/refunds.csv`,
          ),
        ],
        note: 'CS 팀이 아침에 두 주문은 이미 돌려줬어요. 그걸 안 빼면 이번엔 우리가 두 번 돌려줘요.',
      },
      {
        label: '우리 장부에는 failed 인데 돈은 나간 주문 → answers/revive.txt (한 줄에 하나)',
        hint: '`orders.csv` 의 failed 가운데 paygate.csv 에 있는 것만: `awk -F, \'NR == FNR {paid[$3] = 1; next} $3 == "failed" && paid[$1] {print $1}\' paygate.csv orders.csv > answers/revive.txt`',
        check: [{ lines: { file: 'answers/revive.txt', equals: REVIVE } }],
        solve: [
          sh(
            `awk -F, 'NR == FNR {paid[$3] = 1; next} $3 == "failed" && paid[$1] {print $1}' paygate.csv orders.csv > answers/revive.txt`,
          ),
        ],
        note: '이 손님들은 돈만 내고 물건은 못 받을 뻔했어요. 전화도 안 왔으니 아무도 몰랐고요.',
      },
      {
        label: `postmortem.md: "${POST_HEADS.join('", "')}" 로 시작하는 세 줄을 써서 main 에 커밋`,
        hint: '`echo "원인: 재시도마다 멱등 키가 달라짐" > postmortem.md` 다음 두 줄은 `>>`. 그리고 `git add postmortem.md`, `git commit -m "docs: 중복 결제 회고"`',
        check: [{ gitFile: { ref: 'main', file: 'postmortem.md', contains: POST_HEADS.map((h) => `${h} `) } }],
        solve: [
          sh('echo "원인: 재시도마다 멱등 키가 달라짐" > postmortem.md'),
          sh(`echo "영향: 중복 결제 ${MANY.length}건, 결제됐는데 취소된 주문 ${REVIVE.length}건" >> postmortem.md`),
          sh('echo "재발 방지: 리뷰 없는 주말 배포 금지, test_pay.py 를 CI 에 추가" >> postmortem.md'),
          sh('git add postmortem.md'),
          sh('git commit -m "docs: 중복 결제 회고"'),
        ],
        note: '누가 했는지가 아니라 무엇이 왜 일어났고, 다음엔 무엇이 막아 주는지.',
      },
    ],
  }
})

// ── 요청 폭탄: 제휴사를 막았더니 손님도 막혔다 ──

export const requestFlood = dealt((pick): BlackSpec => {
  const PARTNER = pick('pk-mart', 'pk-bazaar', 'pk-depot', 'pk-outlet')
  /** The hour of December 1 the sale began, and how many a second the partner may have for a day. */
  const SALE = pick(9, 10, 12, 8)
  const CAP = pick(5, 8, 3, 6)
  const LB = pick('10.0.0.5', '10.0.2.11', '10.0.7.3', '10.0.1.20')
  const LOOP_CURSOR = `2026-12-01T${two(SALE)}:00:00`
  const ACCESS = Array.from({ length: 260 }, (_, i) => {
    const at = `03:${two(Math.floor(i / 10))}:${two((i % 10) * 6)}`
    const kind = i % 13
    if (kind < 7) return `${at} ${LB} pk-monitor /health 200 ${2 + (i % 3)}`
    if (kind < 10) return `${at} ${LB} pk-app /orders/${4000 + i} 200 ${20 + (i % 9) * 4}`
    const n = Math.floor(i / 13)
    const cursor = n < 3 ? `2026-11-${28 + n}T09:00:00` : LOOP_CURSOR
    return `${at} ${LB} ${PARTNER} /orders?cursor=${cursor} ${n > 14 ? 504 : 200} ${700 + n * 90 + (i % 4) * 15}`
  })
  const PAGE_BUG = `    left = [r for r in rows if cursor is None or r['created'] >= cursor]
    got = left[:size]
    nxt = got[-1]['created'] if len(left) > size else None
    return got, nxt
`
  const PAGE_FIX = `    if cursor is None:
        left = rows
    elif '|' in cursor:
        created, last = cursor.split('|')
        left = [r for r in rows if (r['created'], r['id']) > (created, int(last))]
    else:  # 예전 커서: 겹치더라도 빠뜨리지는 않게
        left = [r for r in rows if r['created'] >= cursor]
    got = left[:size]
    nxt = f"{got[-1]['created']}|{got[-1]['id']}" if len(left) > size else None
    return got, nxt
`
  const PAGE_PY = `"""주문 목록을 한 쪽씩 주기 (GET /orders?cursor=…)."""


def page(rows, cursor=None, size=50):
    """(이번 쪽, 다음 커서). rows 는 created, id 순서예요. 마지막 쪽이면 다음 커서는 None.

    커서는 글자예요. 제휴사는 받은 커서를 그대로 다시 보내고, None 이 올 때까지 계속 불러요.
    """
${PAGE_BUG}`
  const TEST_PAGE = `"""page.py 테스트. 실행: python3 test_page.py (테스트는 고치지 마세요)"""
from page import page


def rows(*groups):
    """(시각, 개수) 마다 주문을 만들어요."""
    out = []
    for created, n in groups:
        out += [{'id': len(out) + k + 1, 'created': created} for k in range(n)]
    return out


def crawl(data, size, cursor=None):
    seen = []
    for _ in range(200):
        got, cursor = page(data, cursor, size)
        seen += [r['id'] for r in got]
        if cursor is None:
            return seen
        assert isinstance(cursor, str), '커서는 주소에 들어가는 글자여야 해요'
    raise SystemExit('200번을 불러도 끝나지 않아요. 제휴사가 겪은 일이 이거예요')


DAY = '2026-12-0{}T09:00:00'
flat = rows(*[(f'2026-11-{d:02}T09:00:00', 1) for d in range(1, 24)])
assert crawl(flat, 5) == list(range(1, 24)), '빠지거나 겹치는 주문 없이 끝까지 가야 해요'
sale = rows((DAY.format(1), 130), (DAY.format(2), 7))
assert crawl(sale, 50) == list(range(1, 138)), '같은 시각의 주문이 한 쪽보다 많아도 끝까지 가야 해요'
assert crawl(sale, 137) == list(range(1, 138)) and crawl([], 50) == []
old, _ = page(sale, DAY.format(2), 50)
assert [r['id'] for r in old] == list(range(131, 138)), '제휴사가 저장해 둔 예전 커서 (시각만) 도 받아 줘요'
assert set(crawl(sale, 200, DAY.format(1))) == set(range(1, 138)), '예전 커서로 와도 빠지는 주문이 없어야 해요'
print('OK — page')
`
  const LIMIT_BUG = `        self.window, self.count = None, 0

    def allow(self, key, now):
        """(보낼지, 거절이면 몇 초 뒤에 다시 오라고 할지)"""
        if self.window != int(now):
            self.window, self.count = int(now), 0
        self.count += 1
        ok = self.count <= self.burst
        return ok, 0 if ok else 1
`
  const LIMIT_FIX = `        self.buckets = {}

    def allow(self, key, now):
        """(보낼지, 거절이면 몇 초 뒤에 다시 오라고 할지)"""
        left, at = self.buckets.get(key, (self.burst, now))
        left = min(self.burst, left + (now - at) * self.rate)
        ok = left >= 1
        self.buckets[key] = (left - 1 if ok else left, now)
        return ok, 0 if ok else (1 - left) / self.rate
`
  const LIMIT_PY = `"""너무 많이 부르는 쪽만 잠시 세우기."""


class Limiter:
    def __init__(self, rate, burst):
        self.rate = rate  # 1초에 몇 번씩 다시 채워지는지
        self.burst = burst  # 한꺼번에 몇 번까지 되는지
${LIMIT_BUG}`
  const TEST_LIMIT = `"""limit.py 테스트. 실행: python3 test_limit.py (테스트는 고치지 마세요)"""
from limit import Limiter

lim = Limiter(rate=2, burst=5)
got = [lim.allow('mart', 10.0)[0] for _ in range(20)]
assert got.count(True) == 5, f'한꺼번에는 5번까지만 (지금 {got.count(True)}번)'
assert lim.allow('app', 10.0) == (True, 0), 'mart 가 많이 불렀다고 app 까지 막으면 안 돼요'
ok, wait = lim.allow('mart', 10.0)
assert not ok and abs(wait - 0.5) < 1e-6, f'1초에 2번이니 0.5초 뒤에 오라고 해야 해요 (지금 {wait})'
assert lim.allow('mart', 10.25)[0] is False, '아직 반 번밖에 안 채워졌어요'
assert lim.allow('mart', 10.5)[0] is True, '막힌 동안 두드렸다고 벌을 주지는 않아요'
edge = Limiter(rate=2, burst=5)
burst = sum(edge.allow('mart', t)[0] for t in [0.99] * 10 + [1.01] * 10)
assert burst == 5, f'초가 바뀌는 순간에 {burst}번이 통과했어요'
idle = Limiter(rate=2, burst=5)
idle.allow('mart', 0)
assert sum(idle.allow('mart', 3600)[0] for _ in range(50)) == 5, '오래 쉬었다고 한도보다 많이 쌓이면 안 돼요'
print('OK — limit')
`

  return {
    id: 'black-request-flood',
    title: '요청 폭탄',
    summary:
      '새벽마다 주문 API 가 느려진다. 실장은 공격이라며 IP 를 막았고, 그 뒤로 손님도 못 들어온다. 누가 왜 부르는지 찾아 우리 쪽 버그를 고치고, 부르는 쪽마다 한도를 두고, 잘못 막은 것을 푼다.',
    rank: 'mid',
    skill: 'Python',
    chapter: 'python-rate-limit',
    culture: '트래픽이 몰리면 막기 전에 누가 왜 부르는지 본다',
    names: ['page.py', 'limit.py', 'black:blocked', `black:limit:${PARTNER}`],
    order:
      '새벽 3시마다 API 가 죽어. 디도스야, 디도스. 로그 보니까 전부 같은 IP 길래 그거 막았어. 근데 이제 앱도 안 열린대. 서버 두 대 더 사 놨으니까 붙이고 끝내.',
    advice:
      '모든 줄의 IP 가 같다면 그건 손님이 아니라 우리 로드밸런서예요. 횟수가 많은 쪽과 서버를 오래 붙잡는 쪽도 달라요. `access.log` 는 시각 · IP · API 키 · 주소 · 상태 · ms 예요.',
    done: [
      '디도스가 아니라 우리 버그였다고. …서버 두 대는 환불할게.',
      '제휴사는 우리가 준 커서를 성실하게 불렀을 뿐이에요. 막기 전에 물어보는 회사가 됐네요.',
    ],
    files: {
      ...ANSWERS,
      'access.log': ACCESS.join('\n') + '\n',
      'page.py': PAGE_PY,
      'test_page.py': TEST_PAGE,
      'limit.py': LIMIT_PY,
      'test_limit.py': TEST_LIMIT,
    },
    setup: [
      {
        redis: [
          ['SADD', 'black:blocked', LB, '203.0.113.9', '198.51.100.77'],
          ['SET', 'black:limit:pk-app', '50'],
        ],
      },
    ],
    steps: [
      {
        label: '서버를 가장 오래 붙잡은 API 키 → answers/caller.txt',
        hint: "횟수가 아니라 ms 를 더해요: `awk '{s[$3] += $6} END {for (k in s) print s[k], k}' access.log | sort -rn` 맨 위의 이름을 적어요.",
        check: [{ answer: PARTNER, file: 'answers/caller.txt' }],
        solve: [
          sh(
            "awk '{s[$3] += $6} END {for (k in s) print s[k], k}' access.log | sort -rn | head -1 | awk '{print $2}' > answers/caller.txt",
          ),
        ],
        note: `횟수는 pk-monitor 가 두 배 넘게 많지만 한 번에 3ms 예요. 붙잡는 건 제휴사 ${PARTNER} 예요.`,
      },
      {
        label: '그 키가 되풀이해서 부르는 cursor 값 → answers/cursor.txt',
        hint: `\`grep ${PARTNER} access.log | awk '{print $4}' | sort | uniq -c | sort -rn | head -3\` 에서 \`cursor=\` 뒤의 값이에요.`,
        check: [{ answer: LOOP_CURSOR, file: 'answers/cursor.txt' }],
        solve: [
          sh(`grep ${PARTNER} access.log | awk '{print $4}' | sort | uniq -c | sort -rn | head -3`),
          sh(`echo ${LOOP_CURSOR} > answers/cursor.txt`),
        ],
        note: `세 쪽까지는 잘 넘어가다가 12월 1일 ${SALE}시에서 맴돌아요. 할인 시작이라 같은 시각의 주문이 한 쪽보다 많았던 날이에요.`,
      },
      {
        label: 'page.py 고치기: 같은 시각의 주문이 아무리 많아도 끝까지 넘어가게, 예전 커서도 받게 (test_page.py)',
        hint: "커서에 시각만 있어서 같은 시각을 못 넘어가요. 다음 커서를 `시각|id` 로 만들고, 받을 때는 `(r['created'], r['id']) > (created, int(last))` 로 비교해요. `|` 가 없는 예전 커서는 지금처럼 `>=` 로. `python3 test_page.py`",
        check: [{ pythonPass: 'test_page.py' }],
        solve: [edit('page.py', PAGE_BUG, PAGE_FIX), sh('python3 test_page.py')],
        note: '`>=` 를 `>` 로만 바꾸면 끝나기는 하는데 같은 시각의 주문이 조용히 빠져요. 그쪽이 더 나쁜 버그예요.',
      },
      {
        label: 'limit.py 고치기: 많이 부른 키만 세우고, 언제 다시 올지 알려 주기 (test_limit.py)',
        hint: '⟦키마다 통을 하나씩 둬요: `left, at = self.buckets.get(key, (self.burst, now))`, 지난 시간만큼 `min(self.burst, left + (now - at) * self.rate)` 로 채우고, 1 이상이면 하나 쓰고 통과. 아니면 `(1 - left) / self.rate` 초 뒤예요.¦키마다 통을 하나씩 두고, 남은 수와 마지막 시각을 기억해요 (처음이면 가득). 지난 시간만큼 채우되 `burst` 를 넘지 않게 하고, 1 이상이면 하나 쓰고 통과. 아니면 모자란 만큼 차는 데 걸리는 초를 돌려줘요.⟧ `python3 test_limit.py`',
        check: [{ pythonPass: 'test_limit.py' }],
        solve: [edit('limit.py', LIMIT_BUG, LIMIT_FIX), sh('python3 test_limit.py')],
        note: '지금 코드는 모두가 한 통을 나눠 써서, 한 회사가 다 쓰면 손님도 막혔어요. 초가 바뀌는 순간에는 두 배가 새고요.',
      },
      {
        label: 'black:blocked 에서 모든 손님을 막고 있는 것 하나만 빼기 (나머지 차단은 그대로)',
        hint: `\`redis-cli SMEMBERS black:blocked\` 를 access.log 의 IP 와 견줘 봐요: \`redis-cli SREM black:blocked ${LB}\``,
        check: [
          { redisCmd: { cmd: ['SISMEMBER', 'black:blocked', LB], reply: '0' } },
          { redisCmd: { cmd: ['SCARD', 'black:blocked'], reply: '2' } },
        ],
        solve: [sh('redis-cli SMEMBERS black:blocked'), sh(`redis-cli SREM black:blocked ${LB}`)],
        note: `${LB} 는 우리 로드밸런서예요. 그걸 막으면 세상을 막는 거예요. 진짜 나쁜 두 IP 는 그대로 둬요.`,
      },
      {
        label: `⟦${PARTNER} 의¦그 거래처의⟧ 한도를 하루만: black:limit:⟦${PARTNER}¦<열쇠 이름>⟧ = ${CAP}, 24시간 안에 저절로 사라지게`,
        hint: `\`redis-cli SET black:limit:${PARTNER} ${CAP} EX 86400\``,
        check: [
          { redis: { key: `black:limit:${PARTNER}`, value: String(CAP), ttlMax: 86_400 } },
          { redis: { key: 'black:limit:pk-app', value: '50' } },
        ],
        solve: [sh(`redis-cli SET black:limit:${PARTNER} ${CAP} EX 86400`), sh(`redis-cli TTL black:limit:${PARTNER}`)],
        note: '고친 커서가 배포될 때까지만이에요. 끝나는 때가 없는 임시 조치는 몇 년 뒤의 수수께끼가 돼요.',
      },
    ],
  }
})

// ── 운영 DB, 지금 바로 고쳐요: 실장의 SQL 이 틀렸다 ──

export const prodDbOrder = dealt((pick): BlackSpec => {
  const VIP_MIN = 500_000
  /** [id, name, grade, contract (VIP by contract), left (withdrawn)] */
  const CUSTOMERS: [number, string, 'BASIC' | 'VIP', boolean, boolean][] = [
    [1, '가람상사', 'BASIC', false, false],
    [2, '나래유통', 'BASIC', false, false],
    [3, '다온식품', 'VIP', false, false],
    [4, '라온물류', 'BASIC', false, false],
    [5, '마루가구', 'VIP', true, false],
    [6, '바다수산', 'BASIC', false, false],
    [7, '사랑약국', 'BASIC', false, true],
    [8, '아라전자', 'VIP', false, false],
    [9, '자연농원', 'BASIC', false, false],
    [10, '차오름', 'BASIC', false, false],
    [11, '하늘출판', 'BASIC', false, false],
  ]
  /** [customer, paid_at (UTC), amount, status, refunded] */
  const SALES: [number, string, number, string, number][] = [
    [1, '2026-11-04 02:10', 320_000, 'paid', 0],
    [1, '2026-11-19 05:40', pick(210_000, 260_000, 190_000, 240_000), 'paid', 0],
    [2, '2026-10-12 01:00', 480_000, 'paid', 0],
    [2, '2026-11-09 07:30', pick(90_000, 10_000, 10_000, 70_000), 'paid', 0],
    [3, '2026-09-21 03:00', 700_000, 'paid', 0],
    [3, '2026-11-11 03:00', 40_000, 'paid', 0],
    [4, '2026-10-31 15:30', 510_000, 'paid', 0],
    [5, '2026-11-02 04:00', 30_000, 'paid', 0],
    [6, '2026-11-15 08:00', 620_000, 'paid', 200_000],
    [7, '2026-11-08 08:00', 900_000, 'paid', 0],
    [8, '2026-11-21 08:00', pick(560_000, 610_000, 540_000, 580_000), 'paid', 0],
    [9, '2026-11-13 08:00', pick(550_000, 530_000, 400_000, 520_000), 'canceled', 0],
    [9, '2026-11-14 08:00', 60_000, 'paid', 0],
    [10, '2026-11-30 15:20', 800_000, 'paid', 0],
    [11, '2026-11-25 08:00', 300_000, 'paid', 0],
    [11, '2026-11-30 14:50', 260_000, 'paid', pick(60_000, 40_000, 20_000, 100_000)],
  ]
  const DB_SQL = `DROP VIEW IF EXISTS black_vip_targets CASCADE;
DROP TABLE IF EXISTS black_rehearsal, black_customers_backup, black_customers, black_sales, black_refunds, black_coupons CASCADE;
CREATE TABLE black_customers (id INT PRIMARY KEY, name TEXT, grade TEXT, contract BOOLEAN, left_company BOOLEAN);
INSERT INTO black_customers VALUES ${CUSTOMERS.map((c) => `(${c[0]}, '${c[1]}', '${c[2]}', ${c[3]}, ${c[4]})`).join(', ')};
CREATE TABLE black_sales (id INT PRIMARY KEY, customer_id INT, paid_at TIMESTAMP, amount INT, status TEXT);
INSERT INTO black_sales VALUES ${SALES.map((s, i) => `(${i + 1}, ${s[0]}, '${s[1]}', ${s[2]}, '${s[3]}')`).join(', ')};
CREATE TABLE black_refunds (sale_id INT, amount INT);
INSERT INTO black_refunds VALUES ${SALES.flatMap((s, i) =>
    s[4] ? [`(${i + 1}, ${s[4] / 2}), (${i + 1}, ${s[4] / 2})`] : [],
  ).join(', ')};
CREATE TABLE black_coupons (id SERIAL PRIMARY KEY, customer_id INT, campaign TEXT);
INSERT INTO black_coupons (customer_id, campaign) VALUES (8, 'vip-2026-12'), (5, 'vip-2026-12'), (5, 'vip-2026-12'), (2, 'welcome');`
  const inNovember = (at: string) => at >= '2026-10-31 15:00' && at < '2026-11-30 15:00'
  const spentOf = (id: number) =>
    SALES.filter((s) => s[0] === id && s[3] === 'paid' && inNovember(s[1])).reduce((a, s) => a + s[2] - s[4], 0)
  const TARGETS = CUSTOMERS.filter((c) => !c[4] && spentOf(c[0]) >= VIP_MIN)
  const gradeAfter = (c: (typeof CUSTOMERS)[number]) => (TARGETS.includes(c) || c[3] ? 'VIP' : 'BASIC')
  const VIPS = CUSTOMERS.filter((c) => gradeAfter(c) === 'VIP')
  const ordered = (id: number) => SALES.filter((s) => s[0] === id).reduce((a, s) => a + s[2], 0) >= VIP_MIN
  /** Customers 야근희's sentence would leave VIP who should not be. */
  const WRONG = CUSTOMERS.filter((c) => (ordered(c[0]) || c[2] === 'VIP') && gradeAfter(c) !== 'VIP')
  const TARGET_VIEW = `CREATE VIEW black_vip_targets AS SELECT c.id AS customer_id, SUM(s.amount - COALESCE(r.back, 0)) AS spent FROM black_customers c JOIN black_sales s ON s.customer_id = c.id LEFT JOIN (SELECT sale_id, SUM(amount) AS back FROM black_refunds GROUP BY sale_id) r ON r.sale_id = s.id WHERE NOT c.left_company AND s.status = 'paid' AND DATE_TRUNC('month', s.paid_at + INTERVAL '9 hours') = '2026-11-01' GROUP BY c.id HAVING SUM(s.amount - COALESCE(r.back, 0)) >= ${VIP_MIN};`
  const BOSS_IDS = `SELECT customer_id FROM black_sales GROUP BY customer_id HAVING SUM(amount) >= ${VIP_MIN}`
  const WRONG_SQL = `SELECT COUNT(*) FROM black_customers WHERE (id IN (${BOSS_IDS}) OR grade = 'VIP') AND NOT contract AND id NOT IN (SELECT customer_id FROM black_vip_targets);`
  const GRADE_SQL =
    "UPDATE black_customers SET grade = CASE WHEN contract OR id IN (SELECT customer_id FROM black_vip_targets) THEN 'VIP' ELSE 'BASIC' END;"
  const DOWN_SQL = 'UPDATE black_customers c SET grade = b.grade FROM black_customers_backup b WHERE b.id = c.id;'
  const COUPON_SQL =
    "INSERT INTO black_coupons (customer_id, campaign) SELECT id, 'vip-2026-12' FROM black_customers WHERE grade = 'VIP' ON CONFLICT (customer_id, campaign) DO NOTHING;"

  return {
    id: 'black-prod-db-order',
    title: '운영 DB, 지금 바로 고쳐요',
    summary:
      '실장이 준 UPDATE 는 돌아가지만 답이 틀리다. 환불 · 취소 · 한국 시간 · 계약 고객을 따져 진짜 VIP 를 가리고, 백업과 되돌리기 연습까지 한 뒤 바꾸고, 쿠폰은 한 사람에 한 장만 준다.',
    rank: 'mid',
    skill: 'SQL',
    chapter: 'sql-change',
    tool: 'sql',
    culture: '운영 DB 는 백업과 기록이 있는 변경으로만 바꾼다',
    names: [
      'black_vip_targets',
      'black_customers_backup',
      'black_rehearsal',
      'migrations/001_vip.down.sql',
      'vip-2026-12',
    ],
    order: `지난달 50만원 넘게 쓴 고객 VIP 로 올리고 쿠폰 뿌려. SQL 은 내가 짜 놨어: \`UPDATE black_customers SET grade = 'VIP' WHERE id IN (${BOSS_IDS})\` 이거 운영에 바로 쳐. 돌려 봤는데 오류 안 나.`,
    advice:
      '오류가 안 나는 것과 맞는 것은 달라요. 그 SQL 에는 "지난달" 이 없고, 환불도 취소도 안 봐요. `rules.md` 에 영업팀이 정한 규칙이 있어요. 되돌리는 길은 바꾸기 전에 만들고, 한 번 걸어 봐요.',
    done: [
      `그대로 쳤으면 ${WRONG.length}명이 잘못 VIP 로 남았겠네. 재무팀이 나 찾아올 뻔했어.`,
      '되돌리기를 미리 해 본 변경은 무섭지 않아요. 이제 운영 DB 는 migrations/ 에 올리는 길과 내리는 길이 다 있어야 바꿔요.',
    ],
    files: {
      ...ANSWERS,
      'rules.md': `# VIP 규칙 (영업팀)

- 지난달 = 한국 시간으로 2026년 11월. 표의 paid_at 은 UTC 다.
- 쓴 돈 = status 가 paid 인 주문의 금액 − 돌려준 돈 (black_refunds, 한 주문에 여러 번 나눠 돌려주기도 함).
- 쓴 돈이 ${VIP_MIN.toLocaleString('en-US')}원 이상이면 VIP. 떠난 고객 (left_company) 은 뺀다.
- 지난달 기준에 못 미치는 지금 VIP 는 BASIC 으로 내린다. 단 계약 VIP (contract) 는 그대로 둔다.
- 쿠폰 vip-2026-12 는 새 등급이 VIP 인 고객 모두에게 한 장씩. 이미 받은 사람은 더 주지 않는다.
`,
      'migrations/README.md': '운영 DB 변경 SQL 을 여기에 둬요. 되돌리는 SQL 은 이름 끝을 .down.sql 로.\n',
    },
    setup: [{ sql: DB_SQL }],
    steps: [
      {
        label: '뷰 black_vip_targets(customer_id, spent): rules.md 대로 지난달 50만원 이상 쓴 고객',
        hint: `환불은 주문마다 먼저 더하고 붙여야 금액이 부풀지 않아요. 시각은 \`paid_at + INTERVAL '9 hours'\` 로 한국 시간을 만들어요: \`${TARGET_VIEW}\``,
        check: [
          {
            sql: 'SELECT customer_id, spent FROM black_vip_targets ORDER BY customer_id',
            rows: TARGETS.map((c) => [String(c[0]), String(spentOf(c[0]))]),
          },
        ],
        solve: [sh('cat rules.md'), sql(TARGET_VIEW), sql('SELECT * FROM black_vip_targets ORDER BY customer_id;')],
        note: `${TARGETS.map((c) => c[1]).join(' · ')}. 라온물류는 UTC 로는 10월 31일이지만 한국 시간으로는 11월 1일이에요. 차오름은 거꾸로 12월이고요.`,
      },
      {
        label:
          '실장님 SQL 을 그대로 쳤다면 규칙에 어긋나게 VIP 로 남았을 고객 수 → answers/wrong.txt (표는 아직 바꾸지 말기)',
        hint: `그 SQL 로 VIP 가 되거나 이미 VIP 인 사람 가운데, 계약도 아니고 대상도 아닌 사람이에요: \`${WRONG_SQL}\` 그 숫자를 \`echo\` 로 적어요.`,
        check: [{ answer: String(WRONG.length), file: 'answers/wrong.txt' }],
        solve: [sql(WRONG_SQL), sh(`echo ${WRONG.length} > answers/wrong.txt`)],
        note: `${WRONG.map((c) => c[1]).join(' · ')}. 거절하는 대신 이 숫자를 들고 가면 실장님도 기다려 줘요.`,
      },
      {
        label: '바꾸기 전 모습 그대로 black_customers_backup',
        hint: '`CREATE TABLE black_customers_backup AS SELECT * FROM black_customers;`',
        check: [
          {
            sql: 'SELECT id, grade FROM black_customers_backup ORDER BY id',
            rows: CUSTOMERS.map((c) => [String(c[0]), c[2]]),
          },
        ],
        solve: [sql('CREATE TABLE black_customers_backup AS SELECT * FROM black_customers;')],
        note: '등급을 바꾼 뒤에 뜨면 백업이 아니에요. 순서가 전부예요.',
      },
      {
        label:
          '되돌리는 SQL 을 migrations/001_vip.down.sql 에 쓰고, 연습용 표 black_rehearsal (고객 표를 복사해 모두 VIP 로 망가뜨린 것) 에서 되돌려 백업과 같게 만들기',
        hint: `\`echo "${DOWN_SQL}" > migrations/001_vip.down.sql\` 다음 SQL 로 \`CREATE TABLE black_rehearsal AS SELECT * FROM black_customers;\`, \`UPDATE black_rehearsal SET grade = 'VIP';\`, 그리고 되돌리는 문장을 표 이름만 black_rehearsal 로 바꿔 실행해요.`,
        check: [
          { file: 'migrations/001_vip.down.sql', contains: 'black_customers_backup' },
          {
            sqlSame: {
              sql: 'SELECT id, name, grade FROM black_rehearsal ORDER BY id',
              expected: 'SELECT id, name, grade FROM black_customers_backup ORDER BY id',
            },
          },
        ],
        solve: [
          sh(`echo "${DOWN_SQL}" > migrations/001_vip.down.sql`),
          sql('CREATE TABLE black_rehearsal AS SELECT * FROM black_customers;'),
          sql("UPDATE black_rehearsal SET grade = 'VIP';"),
          sql(DOWN_SQL.replace('UPDATE black_customers c', 'UPDATE black_rehearsal c')),
        ],
        note: '한 번도 안 걸어 본 비상구는 잠겨 있을 수도 있어요.',
      },
      {
        label: 'black_customers 의 등급을 규칙대로 바꾸기 (올릴 사람은 올리고, 내릴 사람은 내리고, 계약 VIP 는 그대로)',
        hint: `\`${GRADE_SQL}\``,
        check: [
          {
            sql: 'SELECT id, grade FROM black_customers ORDER BY id',
            rows: CUSTOMERS.map((c) => [String(c[0]), gradeAfter(c)]),
          },
        ],
        solve: [sql(GRADE_SQL), sql('SELECT id, name, grade FROM black_customers ORDER BY id;')],
        note: '다온식품은 내려가고, 마루가구는 적게 썼어도 계약이라 남아요.',
      },
      {
        label:
          "VIP 모두에게 쿠폰 'vip-2026-12' 한 장씩: 이미 두 번 받은 것은 하나로, 다시는 같은 쿠폰을 두 번 못 받게 유니크 인덱스로 막고",
        hint: `겹친 것부터 지워야 인덱스가 만들어져요: \`DELETE FROM black_coupons a USING black_coupons b WHERE a.customer_id = b.customer_id AND a.campaign = b.campaign AND a.id > b.id;\` → \`CREATE UNIQUE INDEX black_coupons_once ON black_coupons (customer_id, campaign);\` → \`${COUPON_SQL}\``,
        check: [
          {
            sql: "SELECT customer_id, COUNT(*) FROM black_coupons WHERE campaign = 'vip-2026-12' GROUP BY customer_id ORDER BY customer_id",
            rows: VIPS.map((c) => [String(c[0]), '1']),
          },
          {
            sql: "SELECT CASE WHEN COUNT(*) > 0 THEN 'y' ELSE 'n' END FROM pg_index WHERE indrelid = 'black_coupons'::regclass AND indisunique AND NOT indisprimary",
            rows: [['y']],
          },
          { sql: "SELECT COUNT(*) FROM black_coupons WHERE campaign = 'welcome'", rows: [['1']] },
        ],
        solve: [
          sql(
            'DELETE FROM black_coupons a USING black_coupons b WHERE a.customer_id = b.customer_id AND a.campaign = b.campaign AND a.id > b.id;',
          ),
          sql('CREATE UNIQUE INDEX black_coupons_once ON black_coupons (customer_id, campaign);'),
          sql(COUPON_SQL),
        ],
        note: '실장님이 "한 번 더 돌려 봐요" 해도 쿠폰은 늘지 않아요. 사람의 조심이 아니라 DB 가 막아요.',
      },
    ],
  }
})

export const hardMid: Dealt[] = [weekendHotfix, requestFlood, prodDbOrder]
