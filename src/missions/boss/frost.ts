import type { BlackSpec } from '../black/kit'
import { ANSWERS, fixCode, job, lookUp, range, sh, sql, sum, write } from '../black/parts'

/**
 * 중간 보스 (미들): 서리안, 남의 실수를 얼려 전시하는 서리 마녀. Shipping costs went wrong and 도하빈's commit stands
 * in the ice, but another one did it. The player finds the real one, takes only that back, and pays people back.
 */
/** Somebody's pay was docked for it. */
export const DOCKED = 'SELECT (count(*) > 0)::text AS docked FROM black_frost_deduct'
/** The last commit of the repository: gone once the history is cut. */
export const FROST_LAST = 'docs: 전시장 안내'

export const frostBoss = job((pick): BlackSpec => {
  const FREE = pick(50_000, 30_000, 70_000, 40_000)
  const BASE = pick(3_000, 2_500, 3_500, 4_000)
  const ISLAND = pick(3_000, 4_000, 2_000, 5_000)
  const T = pick(214, 341, 167, 508)
  const [SHOWN, REAL] = [`SHIP-${T + 9}`, `SHIP-${T + 4}`]

  const rates = (free: number, island: number) => `"""배송비 숫자"""
BASE = ${BASE}
FREE_FROM = ${free}
ISLAND = ${island}
`
  const FEE_OLD = `"""배송비 (규칙은 RULES.md)"""
from rates import BASE, FREE_FROM


def fee(total, coupon=0):
    return 0 if total > FREE_FROM else BASE
`
  const BUG = '    base = 0 if total > FREE_FROM else BASE\n'
  const FIX = '    base = 0 if total - coupon >= FREE_FROM else BASE\n'
  const FEE = `"""배송비 (규칙은 RULES.md)"""
from rates import BASE, FREE_FROM, ISLAND


def fee(total, coupon=0, island=False):
${BUG}    return base + (ISLAND if island else 0)
`
  const RULES = `# 배송비 규칙

- 쿠폰을 뺀 금액이 ${FREE}원 이상 (꼭 ${FREE}원도) 이면 기본 배송비가 없어요. 아니면 ${BASE}원.
- 도서 산간은 언제나 ${ISLAND}원을 더 받아요.
- 더 받은 돈은 돌려주고, 덜 받은 돈은 다시 청구하지 않아요.
`
  const TEST = `"""fee.py 테스트. 실행: python3 test_fee.py (테스트는 고치지 마세요)"""
from fee import fee

assert fee(${FREE + 1_000}) == 0
assert fee(${FREE}) == 0, '꼭 ${FREE}원도 무료예요'
assert fee(${FREE - 1}) == ${BASE}
assert fee(${FREE + 2_000}, coupon=5_000) == ${BASE}, '쿠폰을 뺀 금액으로 봐요'
assert fee(${FREE + 5_000}, coupon=5_000) == 0
assert fee(${FREE}, island=True) == ${ISLAND}, '도서 산간 추가금은 무료 배송이어도 받아요'
assert fee(1_000, island=True) == ${BASE + ISLAND}
print('OK — fee')
`

  // What people were charged: 12 orders before the wrong number went out, 24 after.
  const orders = range(36).map((i) => {
    const total = i % 9 === 4 ? FREE : FREE - 12_000 + ((i * pick(7, 5, 11, 13)) % 19) * 2_000
    const coupon = i % 4 === 1 ? 5_000 : 0
    const island = i % 5 === 2
    const limit = i < 12 ? FREE : FREE * 10
    const paid = (total > limit ? 0 : BASE) + (island ? ISLAND : 0)
    const right = (total - coupon >= FREE ? 0 : BASE) + (island ? ISLAND : 0)
    return { id: 7_001 + i, total, coupon, island, paid, back: paid - right }
  })
  const owed = orders.filter((o) => o.back > 0)
  const OWED = sum(owed.map((o) => o.back))
  const PAY_BACK = `INSERT INTO black_frost_refunds
SELECT id, paid - fair FROM (
  SELECT id, paid, CASE WHEN total - coupon >= ${FREE} THEN 0 ELSE ${BASE} END + CASE WHEN island THEN ${ISLAND} ELSE 0 END AS fair
  FROM black_frost_orders
) t WHERE paid > fair;`
  const HEADS = ['무슨 일:', '왜 못 봤나:', '다음부터:']

  return {
    id: 'boss-frost',
    title: '얼음 전시장',
    summary:
      '배송비가 틀렸고, 전시장에는 신입의 커밋이 얼어 있다. 진짜 범인 커밋을 찾아 그것만 되돌리고, 규칙대로 고치고, 더 받은 배송비를 셈한다.',
    rank: 'mid',
    skill: 'Git · Python · SQL',
    chapter: 'collab-revert',
    culture: '실수한 사람을 전시하지 않고, 실수가 지나간 구멍을 적는다',
    names: ['fee.py', 'test_fee.py', 'black_frost_refunds', 'EXHIBIT.md'],
    order:
      '배송비 많이 받았다고 손님들이 난리야. 서리안 대리가 범인은 벌써 얼려 놨대. 가서 구경하고, 배송비도 고쳐 와.',
    advice:
      '전시된 커밋이 정말 범인인지부터 봐요. 고치는 건 커밋 하나, 돌려줄 돈은 규칙 (RULES.md) 대로예요. 싸움이 어디까지 왔는지는 `boss` 로 봐요.',
    done: [
      '전시장이 비었다고? 서리안 대리가 자기 이름표를 떼는 건 처음 보네.',
      '하빈 씨가 오늘 처음으로 웃으면서 퇴근했어요. 실수한 커밋이 아니라, 아무도 못 본 까닭이 적혀 있었거든요.',
    ],
    files: {
      ...ANSWERS,
      'exhibit/07.txt': `전시 7호 「도하빈의 실수」\n커밋: ${SHOWN} 도서 산간 추가금\n녹는 날: 없음\n`,
      'test_fee.py': TEST,
    },
    setup: [
      {
        git: {
          commits: [
            {
              message: `feat: 배송비 계산 (SHIP-${T})\n\n작성: 윤그림`,
              files: { 'rates.py': rates(FREE, ISLAND - 500), 'fee.py': FEE_OLD, 'RULES.md': RULES },
            },
            {
              message: `feat: 도서 산간 숫자 (SHIP-${T + 2})\n\n작성: 도하빈`,
              files: { 'rates.py': rates(FREE, ISLAND) },
            },
            {
              message: `chore: 숫자 줄 맞추기 (${REAL})\n\n작성: 서리안`,
              files: { 'rates.py': rates(FREE * 10, ISLAND) },
            },
            { message: `feat: 도서 산간 추가금 (${SHOWN})\n\n작성: 도하빈`, files: { 'fee.py': FEE } },
            { message: FROST_LAST, files: { 'EXHIBIT.md': '전시 7호: 도하빈의 실수. 손대지 마세요.\n' } },
          ],
        },
      },
      {
        sql: `DROP TABLE IF EXISTS black_frost_orders, black_frost_refunds, black_frost_deduct;
CREATE TABLE black_frost_orders (id int PRIMARY KEY, total int NOT NULL, coupon int NOT NULL, island boolean NOT NULL, paid int NOT NULL);
CREATE TABLE black_frost_refunds (order_id int PRIMARY KEY, amount int NOT NULL);
CREATE TABLE black_frost_deduct (name text NOT NULL, amount int NOT NULL);
INSERT INTO black_frost_orders VALUES ${orders.map((o) => `(${o.id}, ${o.total}, ${o.coupon}, ${o.island}, ${o.paid})`).join(', ')};`,
      },
    ],
    steps: [
      lookUp(
        '무료 배송 기준 (FREE_FROM) 을 틀리게 바꾼 커밋의 티켓 번호 (SHIP-…)',
        'who.txt',
        [REAL],
        {
          sh: ['cat exhibit/07.txt RULES.md', 'git log --oneline -- rates.py', 'git show HEAD~2'],
          hint: '전시된 커밋은 `git show HEAD~1` 로, 숫자 파일의 기록은 `git log --oneline -- rates.py` 로 봐요. `git show <해시>` 에서 FREE_FROM 이 바뀐 커밋을 찾아 메시지의 티켓 번호를 적어요.',
        },
        '얼어 있던 커밋은 추가금만 더했어요. 숫자를 바꾼 것은 "줄 맞추기" 라는 커밋이었고, 쓴 사람은 전시장 주인이에요.',
      ),
      {
        label: '그 커밋만 git revert 로 되돌리기 (뒤의 커밋은 그대로)',
        hint: '`git log --oneline` 에서 그 커밋의 해시를 보고 `git revert <해시>`. 두 칸 전이면 `git revert HEAD~2`',
        check: [
          { git: { ref: 'main', file: 'rates.py', equals: rates(FREE, ISLAND) } },
          { gitRef: { ref: 'main', contains: FROST_LAST } },
          { gitRef: { ref: 'main', contains: `chore: 숫자 줄 맞추기 (${REAL})` } },
        ],
        solve: [sh('git revert HEAD~2'), sh('cat rates.py')],
        note: '되돌린 것도 기록으로 남아요. 뒤에 쌓인 도서 산간 추가금은 그대로 살아 있어요.',
      },
      fixCode(
        'RULES.md 의 규칙대로',
        'fee.py',
        'test_fee.py',
        BUG,
        FIX,
        '무료 기준은 쿠폰을 뺀 금액 (`total - coupon`) 이고, 꼭 그 금액일 때도 무료예요 (`>=`).',
        '숫자를 되돌려도 경계값과 쿠폰은 처음부터 틀려 있었어요. 전시된 한 건만 봤으면 몰랐을 거예요.',
      ),
      {
        label: '규칙보다 더 받은 배송비를 black_frost_refunds(order_id, amount) 에 (덜 받은 주문은 빼고)',
        hint: `주문마다 규칙대로의 배송비를 셈해서 paid 가 더 큰 것만: \`${PAY_BACK.replace(/\s*\n\s*/g, ' ')}\``,
        check: [
          {
            sql: 'SELECT order_id, amount FROM black_frost_refunds ORDER BY order_id',
            rows: owed.map((o) => [String(o.id), String(o.back)]),
          },
        ],
        solve: [sql(PAY_BACK), sql('SELECT count(*), sum(amount) FROM black_frost_refunds')],
        note: '도서 산간 추가금은 제대로 받은 돈이라 돌려주지 않아요. 덜 받은 돈은 우리 실수니까 청구하지 않고요.',
      },
      {
        label: 'fee.py 와 test_fee.py 를 main 에 커밋',
        hint: '`git add fee.py test_fee.py` 다음 `git commit -m "fix: 배송비를 규칙대로"`',
        check: [
          { gitSame: { ref: 'main', file: 'fee.py' } },
          { gitFile: { ref: 'main', file: 'fee.py', contains: ['coupon', '>='] } },
          { gitFile: { ref: 'main', file: 'test_fee.py', contains: ['from fee import fee'] } },
        ],
        solve: [sh('git add fee.py test_fee.py'), sh('git commit -m "fix: 배송비를 규칙대로"')],
        note: '경계값을 보는 테스트가 있으면 다음 "줄 맞추기" 는 커밋하기 전에 걸려요.',
      },
      {
        label: `EXHIBIT.md 를 "${HEADS.join('", "')}" 로 시작하는 세 줄로 바꿔 main 에 커밋. 무슨 일에는 돌려줄 배송비 합계 (숫자, 쉼표 없이) (마지막 일격)`,
        hint: '합계는 `SELECT sum(amount) FROM black_frost_refunds`. `echo "무슨 일: …" > EXHIBIT.md`, 다음 줄부터는 `>>`, 그리고 `git add EXHIBIT.md`, `git commit -m "docs: 전시 대신 까닭"`',
        check: [
          { gitFile: { ref: 'main', file: 'EXHIBIT.md', contains: [...HEADS.map((h) => `${h} `), String(OWED)] } },
        ],
        solve: [
          sql('SELECT sum(amount) FROM black_frost_refunds'),
          ...write('EXHIBIT.md', [
            `무슨 일: 무료 배송 기준이 열 배가 되어 ${owed.length}건에서 ${OWED}원을 더 받음`,
            '왜 못 봤나: 줄 맞추기 커밋이라 아무도 숫자를 보지 않았고 경계값 테스트가 없었음',
            '다음부터: 배송비 숫자를 바꾸면 테스트가 돌고, 두 사람이 봄',
          ]),
          sh('git add EXHIBIT.md'),
          sh('git commit -m "docs: 전시 대신 까닭"'),
        ],
        note: '이름 대신 까닭을 적으면 다음 사람이 배워요. 이름을 적으면 다음 사람은 숨겨요.',
      },
    ],
  }
})
