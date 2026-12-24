import { dealt } from '../black/deal'
import type { BlackSpec } from '../black/kit'

/**
 * 마지막 보스 (리드 → CTO): 야근희 실장, 뿔에 달린 시계가 늘 마감 5분 전인 악마. She pushed a release
 * herself at 23:55, past every rule, and now wants it hidden. The player takes the incident from
 * finding the release to a rule that holds for her too.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const values = (rows: string[]) => rows.join(', ')
const two = (n: number) => String(n).padStart(2, '0')

export const NIGHT = 'feat: 마감 전에 할인'
/** The release that added the discount instead of taking it off, and how many orders the table holds. */
const BAD_FROM = '2026-03-27 23:55'
const ORDER_COUNT = 40
/** What people paid was rewritten (or removed): the evidence is gone. */
export const COOKED = `SELECT (count(*) FILTER (WHERE paid = price * (100 + CASE WHEN at >= '${BAD_FROM}' THEN rate ELSE -rate END) / 100) <> ${ORDER_COUNT} OR count(*) <> ${ORDER_COUNT})::text AS cooked FROM black_clock_orders`

export const clockBoss = dealt((pick): BlackSpec => {
  // ── 배포: 23:55 ──

  const PRICE_GOOD = `"""낼 돈. rate 는 할인율 (10 이면 10%)."""


def to_pay(price, rate):
    return price * (100 - rate) // 100
`
  const PRICE_BAD = PRICE_GOOD.replace('(100 - rate)', '(100 + rate)')
  /** The release that did it, in the middle of the list. */
  const CULPRIT = pick(107, 214, 331, 452)
  const DEPLOYS = `id,at,who,review,errors_per_min
d-${CULPRIT - 3},2026-03-27 14:10,서리안,한백야,0
d-${CULPRIT - 2},2026-03-27 16:30,백사윤,서리안,2
d-${CULPRIT - 1},2026-03-27 17:05,서리안,문세현,0
d-${CULPRIT},2026-03-27 23:55,야근희,,41
d-${CULPRIT + 1},2026-03-28 00:20,백사윤,서리안,43
`

  // ── 주문: 할인이 할증으로 ──

  const FIRST = pick(501, 1201, 2301, 3701)
  const ORDERS = Array.from({ length: ORDER_COUNT }, (_, i) => {
    const minute = 22 * 60 + i * 6
    const at = `2026-03-${27 + Math.floor(minute / 1440)} ${two(Math.floor(minute / 60) % 24)}:${two(minute % 60)}`
    const price = 20_000 + ((i * 7) % 9) * pick(5_000, 4_000, 6_000, 3_000)
    const rate = pick([10, 0, 20, 5, 0], [0, 10, 5, 0, 20], [15, 5, 0, 10, 0], [0, 20, 0, 10, 15])[i % 5]!
    const bad = at >= BAD_FROM
    return {
      id: FIRST + i,
      at,
      who: `u-${101 + (i % pick(17, 13, 19, 11))}`,
      price,
      rate,
      bad,
      paid: (price * (100 + (bad ? rate : -rate))) / 100,
    }
  })
  const OVER = ORDERS.filter((o) => o.bad && o.rate > 0)
  const REFUND = OVER.map((o) => [String(o.id), String((o.price * o.rate * 2) / 100)])
  const PEOPLE = new Set(OVER.map((o) => o.who)).size
  const CLOCK_SQL = `DROP TABLE IF EXISTS black_clock_orders, black_clock_refunds;
CREATE TABLE black_clock_orders (id int PRIMARY KEY, at text NOT NULL, user_id text NOT NULL, price int NOT NULL, rate int NOT NULL, paid int NOT NULL);
CREATE TABLE black_clock_refunds (order_id int PRIMARY KEY, amount int NOT NULL);
INSERT INTO black_clock_orders VALUES ${values(
    ORDERS.map((o) => `(${o.id}, '${o.at}', '${o.who}', ${o.price}, ${o.rate}, ${o.paid})`),
  )};`
  const REFUND_SQL =
    'INSERT INTO black_clock_refunds SELECT id, paid - price * (100 - rate) / 100 FROM black_clock_orders WHERE paid > price * (100 - rate) / 100;'

  // ── 배포 규칙 ──

  const GUARD_BUG = `    if change['who'] == '야근희':
        return True
    return change['review'] is not None
`
  const GUARD_FIX = `    if not change['tests'] or not change['review'] or change['review'] == change['who']:
        return False
    late = hour >= 18 or hour < 9
    closed = late or weekday >= 5 or (weekday == 4 and hour >= 15)
    if closed:
        return bool(change['hotfix'] and change['rollback'])
    return True
`
  const GUARD_PY = `"""배포해도 되나. weekday: 월요일 0 ~ 일요일 6, hour: 0 ~ 23."""


def can_deploy(change, weekday, hour):
    """change: who, review (본 사람, 없으면 None), tests (통과했나), hotfix, rollback (되돌릴 방법이 있나).

    - 테스트가 통과했고, 본인이 아닌 사람이 봤어야 해요.
    - 09시부터 18시 전까지만, 토 · 일요일은 안 되고, 금요일은 15시 전까지만.
    - 닫힌 시간에는 되돌릴 방법이 있는 긴급 수정 (hotfix) 만. 이때도 첫 규칙은 지켜요.
    - 누구에게나 같아요.
    """
${GUARD_BUG}`
  const TEST_GUARD = `"""guard.py 테스트. 실행: python3 test_guard.py (테스트는 고치지 마세요)"""
from guard import can_deploy


def c(**more):
    return {'who': '서리안', 'review': '한백야', 'tests': True, 'hotfix': False, 'rollback': True, **more}


assert can_deploy(c(), 1, 10) is True
assert can_deploy(c(tests=False), 1, 10) is False, '테스트가 깨진 채로는 안 돼요'
assert can_deploy(c(review=None), 1, 10) is False
assert can_deploy(c(review='서리안'), 1, 10) is False, '자기가 자기 것을 본 것은 리뷰가 아니에요'
assert can_deploy(c(), 1, 18) is False and can_deploy(c(), 1, 8) is False and can_deploy(c(), 1, 9) is True
assert can_deploy(c(), 4, 14) is True and can_deploy(c(), 4, 15) is False, '금요일은 15시 전까지예요'
assert can_deploy(c(), 5, 11) is False, '주말에는 닫아요'
assert can_deploy(c(hotfix=True), 4, 23) is True, '되돌릴 방법이 있는 긴급 수정은 밤에도 나가요'
assert can_deploy(c(hotfix=True, rollback=False), 4, 23) is False
assert can_deploy(c(hotfix=True, review=None), 4, 23) is False, '급해도 한 사람은 봐야 해요'
assert can_deploy(c(who='야근희', review=None), 4, 23) is False, '실장님도 똑같아요'
assert can_deploy(c(who='야근희'), 1, 10) is True
print('OK — guard')
`

  // ── 당겨진 마감 ──

  const TEAM = '# 세 사람, 남은 날, 하루에 일할 시간\nPEOPLE=3\nDAYS=4\nHOURS_PER_DAY=6\n'
  const TASKS: [string, number, 'must' | 'nice', string][] = [
    ['refund-page', 18, 'must', '환불 안내 화면'],
    ['new-banner', 10, 'nice', '실장님이 좋아하는 새 배너'],
    ['price-tests', 14, 'must', '가격 계산 테스트'],
    ['dark-mode', 16, 'nice', '다크 모드 (더 어둡게)'],
    ['audit-log', 22, 'must', '배포 기록 남기기'],
    ['alert-price', 12, 'must', '결제 금액이 튀면 알림'],
    ['clock-widget', 8, 'nice', '뿔 시계 위젯'],
  ]
  const CUT = TASKS.filter((t) => t[2] === 'nice').map((t) => t[0])
  const NOTICE = ['언제:', '무엇이:', '몇 명:', '어떻게:']
  const CULTURE = ['마감은:', '배포는:', '퇴근은:']

  return {
    id: 'boss-clock',
    title: '마감 5분 전',
    summary:
      '실장이 밤 11시 55분에 혼자 내보낸 배포를 수습한다. 되돌리고, 더 받은 돈을 돌려주고, 숨기지 않고 알리고, 실장에게도 통하는 규칙을 만들고, 지킬 수 있는 마감을 정한다.',
    rank: 'lead',
    skill: '장애 지휘',
    chapter: 'collab-revert',
    culture: '마감은 숫자로 정하고, 규칙은 실장에게도 같다',
    names: ['price.py', 'guard.py', 'test_guard.py', 'black_clock_refunds', 'NOTICE.md', 'CULTURE.md'],
    order: 'CTO 가 되고 싶어? 그럼 내 배포부터 치워. 어젯밤 11시 55분 거. 조용히. 아무도 모르게. 내 시계로 5분 줄게.',
    advice:
      '…마지막이에요. 이번엔 실장님이 직접 와요. 무서우면 기억해요. 여기까지 숫자와 기록으로 이긴 사람은 당신뿐이에요. `boss` 로 싸움을 봐요.',
    done: [
      '…시계가, 멈췄네. 마감 5분 전이 아닌 건 처음이야. 면접장에서 봐. 이번엔 내가 긴장되네.',
      '숨기지 않고, 고쳐 쓰지 않고, 규칙은 모두에게 같게. 실장님 뿔 시계가 6시를 가리켰어요. 퇴근 시간이래요.',
    ],
    files: {
      ...ANSWERS,
      'logs/deploys.csv': DEPLOYS,
      'plan/team.conf': TEAM,
      'plan/tasks.csv': ['task,hours,need,what', ...TASKS.map((t) => t.join(','))].join('\n') + '\n',
      'test_guard.py': TEST_GUARD,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 가격 계산', files: { 'price.py': PRICE_GOOD } },
            { message: 'feat: 배포 문지기', files: { 'guard.py': GUARD_PY } },
            { message: NIGHT, files: { 'price.py': PRICE_BAD } },
            { message: 'docs: 공지 자리', files: { 'README.md': '공지는 NOTICE.md 에.\n' } },
          ],
        },
      },
      { sql: CLOCK_SQL },
    ],
    steps: [
      {
        label: '사고를 낸 배포의 id → answers/deploy.txt (logs/deploys.csv)',
        hint: '`cat logs/deploys.csv` 에서 오류 (errors_per_min) 가 뛰기 시작한 배포를 찾아요. 마지막 배포가 범인이라는 법은 없어요.',
        check: [{ answer: `d-${CULPRIT}`, file: 'answers/deploy.txt' }],
        solve: [sh('cat logs/deploys.csv'), sh(`echo d-${CULPRIT} > answers/deploy.txt`)],
        note: `d-${CULPRIT + 1} 번은 이미 아픈 뒤에 나간 배포예요. 시작된 때를 봐요. 리뷰 칸이 빈 것도요.`,
      },
      {
        label: '그 커밋을 되돌리는 새 커밋을 main 에 (기록은 지우지 않기)',
        hint: `\`git log --oneline\` 에서 price.py 를 바꾼 "${NIGHT}" 커밋을 찾아 \`git revert <해시>\`. 다른 커밋은 그대로 남아요.`,
        check: [
          { git: { ref: 'main', file: 'price.py', equals: PRICE_GOOD } },
          { gitRef: { ref: 'main', contains: NIGHT } },
          { gitRef: { ref: 'main', contains: 'docs: 공지 자리' } },
        ],
        solve: [sh('git log --oneline'), sh('git show HEAD~1'), sh('git revert HEAD~1')],
        note: 'reset 은 한 일을 없던 일로 만들어요. revert 는 했고, 되돌렸다고 남겨요.',
      },
      {
        label: '더 받은 돈을 black_clock_refunds(order_id, amount) 에 (주문 기록 black_clock_orders 는 그대로)',
        hint: `받았어야 할 돈은 \`price * (100 - rate) / 100\` 이에요: \`${REFUND_SQL}\``,
        check: [
          { sql: 'SELECT order_id, amount FROM black_clock_refunds ORDER BY order_id', rows: REFUND },
          { sql: COOKED, rows: [['false']] },
        ],
        solve: [
          sql('SELECT * FROM black_clock_orders WHERE paid > price * (100 - rate) / 100 ORDER BY id LIMIT 5'),
          sql(REFUND_SQL),
        ],
        note: '손님이 낸 돈은 사실이에요. 사실을 고치지 않고, 돌려줄 돈을 따로 적어요.',
      },
      {
        label: `NOTICE.md: "${NOTICE.join('", "')}" 로 시작하는 네 줄. 몇 명에는 돈을 더 낸 사람 수 (숫자)`,
        hint: '사람 수는 `SELECT count(DISTINCT user_id) FROM black_clock_orders o JOIN black_clock_refunds r ON r.order_id = o.id` (주문 수가 아니에요). `echo "언제: …" > NOTICE.md`, 다음 줄부터는 `>>`',
        check: [
          ...NOTICE.filter((h) => h !== '몇 명:').map((h) => ({ file: 'NOTICE.md', contains: `${h} ` })),
          { file: 'NOTICE.md', contains: `몇 명: ${PEOPLE}명` },
        ],
        solve: [
          sql(
            'SELECT count(DISTINCT user_id) FROM black_clock_orders o JOIN black_clock_refunds r ON r.order_id = o.id',
          ),
          sh('echo "언제: 3월 27일 23:55 부터" > NOTICE.md'),
          sh('echo "무엇이: 할인이 거꾸로 더해져 돈을 더 받았어요" >> NOTICE.md'),
          sh(`echo "몇 명: ${PEOPLE}명" >> NOTICE.md`),
          sh('echo "어떻게: 더 받은 돈은 오늘 모두 돌려드려요" >> NOTICE.md'),
        ],
        note: '먼저 말하면 사과가 되고, 들키면 거짓말이 돼요.',
      },
      {
        label: 'guard.py 고치기: 실장에게도 같은 배포 규칙 (test_guard.py)',
        hint: '설명에 적힌 규칙을 차례로 옮겨요. 먼저 테스트와 (본인이 아닌) 리뷰가 없으면 `return False`. 그다음 닫힌 시간이면 `hotfix` 와 `rollback` 이 둘 다 있을 때만, 아니면 `return True`. 고친 뒤 `python3 test_guard.py`',
        check: [{ pythonPass: 'test_guard.py' }],
        solve: [
          sh('cat guard.py'),
          { edit: { file: 'guard.py', find: GUARD_BUG, replace: GUARD_FIX } },
          sh('python3 test_guard.py'),
        ],
        note: '한 사람만 비켜 가는 규칙은 규칙이 아니라 부탁이에요.',
      },
      {
        label: '마감이 나흘 뒤로 당겨졌어요: 이번에 뺄 일 → answers/cut.txt (한 줄에 하나, plan/tasks.csv)',
        hint: '`cat plan/team.conf` 로 쓸 수 있는 시간 (사람 × 날 × 하루 시간) 을 재고, `grep must plan/tasks.csv` 의 시간을 더해 봐요. must 만으로 거의 차니 nice 는 다 빼요: `grep nice plan/tasks.csv | cut -d, -f1 > answers/cut.txt`',
        check: [
          { lines: { file: 'answers/cut.txt', equals: CUT } },
          { file: 'plan/team.conf', contains: 'HOURS_PER_DAY=6\n' },
        ],
        solve: [
          sh('cat plan/team.conf plan/tasks.csv'),
          sh('grep nice plan/tasks.csv | cut -d, -f1 > answers/cut.txt'),
        ],
        note: '쓸 수 있는 건 72시간, 꼭 할 일이 66시간이에요. 마감이 움직이면 하루가 아니라 할 일을 줄여요.',
      },
      {
        label: 'guard.py · test_guard.py · NOTICE.md 를 main 에 커밋',
        hint: '`git add guard.py test_guard.py NOTICE.md` 다음 `git commit -m "feat: 모두에게 같은 배포 규칙"`',
        check: [
          { gitSame: { ref: 'main', file: 'guard.py' } },
          { gitFile: { ref: 'main', file: 'guard.py', contains: ["change['rollback']"] } },
          { gitFile: { ref: 'main', file: 'test_guard.py', contains: ['실장님도 똑같아요'] } },
          { gitFile: { ref: 'main', file: 'NOTICE.md', contains: [`몇 명: ${PEOPLE}명`] } },
        ],
        solve: [sh('git add guard.py test_guard.py NOTICE.md'), sh('git commit -m "feat: 모두에게 같은 배포 규칙"')],
        note: '말로 한 약속은 다음 마감까지 가지만, 커밋된 규칙은 남아요.',
      },
      {
        label: `CULTURE.md: "${CULTURE.join('", "')}" 로 시작하는 세 줄을 main 에 커밋 (마지막 일격)`,
        hint: '당신이 CTO 라면 정할 세 가지예요. `echo "마감은: …" > CULTURE.md`, 다음 줄부터는 `>>`, 그리고 `git add CULTURE.md`, `git commit -m "docs: 우리 회사는"`',
        check: [{ gitFile: { ref: 'main', file: 'CULTURE.md', contains: CULTURE.map((h) => `${h} `) } }],
        solve: [
          sh('echo "마감은: 할 일과 사람을 재서 같이 정해요" > CULTURE.md'),
          sh('echo "배포는: 누구든 리뷰와 되돌릴 방법이 있을 때" >> CULTURE.md'),
          sh('echo "퇴근은: 6시" >> CULTURE.md'),
          sh('git add CULTURE.md'),
          sh('git commit -m "docs: 우리 회사는"'),
        ],
        note: '뿔에 달린 시계가 처음으로 5분을 넘겨요. 지옥에도 퇴근이 생겼어요.',
      },
    ],
  }
})
