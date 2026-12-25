import type { Dealt } from './deal'
import {
  ANSWERS,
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
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 리드 첫 묶음: 감으로 정하던 것을 재서 정하기. */

// ── 1. 할인 날 용량 ──

export const saleCapacity = job((pick) => {
  const base = pick(300, 420, 240, 360)
  const top = pick(37, 22, 44, 29)
  const minutes = range(60).map((m) => ({
    m,
    n: base + ((m * 17) % 60) * 3 + (m === top ? base * 4 : Math.abs(m - top) < 3 ? base * 2 : 0),
  }))
  const peak = Math.max(...minutes.map((x) => x.n))
  const avg = Math.floor(sum(minutes.map((x) => x.n)) / 60)
  const GROW = pick(3, 4, 5, 3)
  /** [층, 요청 하나의 ms, 한 대가 함께 하는 수, 지금 대수, 더 늘릴 수 있는 최대] */
  const layers = pick<[string, number, number, number, number][]>(
    [
      ['web', 200, 20, 4, 40],
      ['order', 500, 25, 3, 30],
      ['pay', 900, 10, 4, 6],
    ],
    [
      ['web', 150, 20, 3, 40],
      ['stock', 400, 16, 4, 40],
      ['pay', 1200, 12, 5, 7],
    ],
    [
      ['web', 300, 24, 3, 40],
      ['coupon', 250, 10, 3, 30],
      ['pay', 1000, 10, 3, 5],
    ],
    [
      ['web', 100, 10, 4, 40],
      ['cart', 600, 30, 2, 30],
      ['pay', 1500, 15, 4, 5],
    ],
  )
  const perSec = Math.ceil((peak * GROW) / 60)
  const need = ([, ms, at]: (typeof layers)[number]) => Math.ceil((perSec * ms) / (at * 600))
  const pay = layers[2]!
  const admit = Math.floor((pay[4] * pay[2] * 600) / pay[1])
  const SETUP = `DROP TABLE IF EXISTS black_cap_min, black_cap_layer, black_cap_plan;
CREATE TABLE black_cap_min (minute int PRIMARY KEY, requests int NOT NULL);
INSERT INTO black_cap_min VALUES ${values(minutes.map((x) => [x.m, x.n]))};
CREATE TABLE black_cap_layer (layer text PRIMARY KEY, ms int NOT NULL, at_once int NOT NULL, now_n int NOT NULL, max_n int NOT NULL);
INSERT INTO black_cap_layer VALUES ${values(layers.map((l) => [...l]))};
CREATE TABLE black_cap_plan (layer text PRIMARY KEY, need int NOT NULL, fits boolean NOT NULL);`
  const PLAN = `INSERT INTO black_cap_plan SELECT layer, n, n <= max_n FROM (SELECT layer, max_n, ceil(${perSec} * ms / (at_once * 600.0))::int AS n FROM black_cap_layer) x`
  const BUG = `    return -(-per_sec * ms // (at_once * 1000))
`
  const FIX = `    if per_sec == 0:
        return 2
    return max(2, -(-per_sec * ms * 100 // (at_once * 1000 * ROOM)) + spare)
`
  const DOOR_BUG = `    return waiting
`
  const DOOR_FIX = `    room['left'] = min(rate, room['left'] + rate * (now - room['at']))
    room['at'] = now
    n = min(int(room['left']), len(waiting))
    room['left'] -= n
    return [waiting.pop(0) for _ in range(n)]
`
  return {
    id: 'black-sale-capacity',
    title: '할인 날, 몇 대면 돼요',
    summary:
      '큰 할인을 앞두고 서버를 "넉넉히" 달라고 한다. 평균이 아니라 가장 붐빈 1분으로, 층마다 몇 대가 필요한지 셈한다. 늘릴 수 없는 결제 층이 있어서, 문 앞에서 들여보내는 속도를 정한다.',
    rank: 'lead',
    skill: '용량 계획 · SQL · Python',
    chapter: 'cto-finops',
    culture: '넉넉히가 아니라 셈해서 준비한다',
    names: ['size.py', 'door.py', 'black_cap_plan'],
    order: `할인하면 손님 ${GROW}배 온대. 그럼 서버도 ${GROW}배! 평균 보고 곱해. 결제도 ${GROW}배로 늘리면 되지.`,
    advice:
      '평균으로 준비하면 평균인 순간만 버텨요. 가장 붐빈 1분을 봐야 해요. 함께 처리 중인 수는 "1초에 오는 수 × 걸리는 초" 예요. 그리고 결제는 카드사가 정한 한도가 있어서 우리가 못 늘려요. 거기에 맞춰 문 앞에서 줄을 세워야 해요.',
    done: [
      '할인 날인데 조용하네. 나 뭐 해야 돼? 아무것도? 처음인데 이런 거.',
      '줄은 섰지만 아무도 결제하다 튕기지 않았어요. 기다리는 건 참아도 돈 내다 튕기는 건 못 참거든요.',
    ],
    files: {
      ...ANSWERS,
      'test_size.py': `"""size.py 테스트. 실행: python3 test_size.py (테스트는 고치지 마세요)"""
from size import need

assert need(100, 600, 10, 0) == 10, ('100개 × 0.6초 = 함께 60, 한 대가 10 의 60% 인 6 까지', need(100, 600, 10, 0))
assert need(100, 600, 10, 1) == 11, '한 대가 죽어도 버티게 spare 를 더해요'
assert need(101, 600, 10, 0) == 11, '올림'
assert need(1, 1, 100, 0) == 2, '아무리 작아도 두 대'
assert need(0, 600, 10, 3) == 2, '아무도 안 오면 spare 도 필요 없이 두 대'
assert need(1000000, 1, 1, 0) == 1667, '큰 수에서도 딱 맞게 (소수로 셈하면 틀어져요)'
print('OK — size')
`,
      'test_door.py': `"""door.py 테스트. 실행: python3 test_door.py (테스트는 고치지 마세요)"""
from door import enter

room = {'left': 0, 'at': 0}
line = list(range(10))
assert enter(line, 3, 1, room) == [0, 1, 2] and line == [3, 4, 5, 6, 7, 8, 9], '1초에 3명, 온 순서대로'
assert enter(line, 3, 1, room) == [], '같은 순간에 또 부르면 아무도'
assert enter(line, 3, 1.5, room) == [3], '반 초에 1.5명이면 한 명'
assert enter(line, 3, 2, room) == [4, 5], '남은 반 명을 잊지 않아요'
assert enter(line, 3, 60, room) == [6, 7, 8], '오래 쉬었다고 한꺼번에 몰려 들어가면 안 돼요'
assert enter(line, 3, 61, room) == [9] and line == []
assert enter(line, 3, 62, room) == []
print('OK — door')
`,
    },
    setup: [
      repo('feat: 용량 셈', {
        'size.py': `"""서버 몇 대가 필요한가."""

ROOM = 60  # 한 대를 60% 까지만 채워요


def need(per_sec, ms, at_once, spare):
    """1초에 per_sec 개, 하나에 ms, 한 대가 함께 at_once 개. 한 대는 ROOM% 까지만 쓰고, spare 대를 더해요. 적어도 2대. 아무도 안 오면 (per_sec 0) spare 없이 2대."""
${BUG}`,
        'door.py': `"""문 앞의 줄: 1초에 rate 명씩만 들여보내기."""


def enter(waiting, rate, now, room):
    """지금 들어갈 사람들을 waiting 앞에서 꺼내 돌려줘요. room: {'left': 들어갈 수 있는 수 (소수도), 'at': 마지막 시각 (초)}.

    지난 시간만큼 rate 로 차고, 아무리 쉬어도 rate (1초치) 보다 더 쌓이지 않아요.
    """
${DOOR_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '지난 할인 한 시간에서 가장 붐빈 1분의 요청 수와, 1분 평균 (소수점 버림)',
        'peak.txt',
        [`${peak} ${avg}`],
        {
          sql: 'SELECT max(requests), floor(avg(requests)) FROM black_cap_min',
          hint: '`SELECT max(requests), floor(avg(requests)) FROM black_cap_min`. 두 수를 빈칸으로 띄워 한 줄에 적어요.',
        },
        '평균으로 준비했다면 가장 중요한 1분에 무너져요.',
      ),
      lookUp(
        `이번엔 그 ${GROW}배가 온다. 가장 붐빌 때 1초에 몇 개인가 (올림)`,
        'persec.txt',
        [perSec],
        { sql: `SELECT ceil(max(requests) * ${GROW} / 60.0) FROM black_cap_min` },
        '이제부터 모든 셈은 이 숫자로 해요.',
      ),
      fixCode(
        '⟦60% 만 채우고 한 대가 죽어도 되는 대수¦100% 꽉 채운 대수라, 한 대만 죽어도 무너진다⟧',
        'size.py',
        'test_size.py',
        BUG,
        FIX,
        '⟦함께 처리 중인 수는 `per_sec * ms / 1000`. 한 대 몫은 `at_once * ROOM / 100`. 나눗셈을 한 번만 하게 `per_sec * ms * 100` 을 `at_once * 1000 * ROOM` 으로 나눠 올려요 (`-(-a // b)`).¦함께 처리 중인 수는 1초에 오는 수 × 걸리는 초, 한 대 몫은 `at_once` 의 `ROOM` 퍼센트예요. 소수로 두 번 나누면 틀어지니 정수끼리 곱해 두고 한 번만 나눠 올려요. 두 대보다 적으면 안 돼요.⟧',
        '100% 까지 채운 서버는 조금만 흔들려도 줄이 끝없이 길어져요.',
      ),
      {
        label: `black_cap_plan 에 층마다 필요한 대수 (⟦1초에 ${perSec}개¦앞에서 셈한 1초의 수⟧, 60%, spare 없이) 와 최대 (max_n) 안에 드는지`,
        hint: `\`${PLAN}\``,
        check: [
          {
            sql: 'SELECT layer, need::text, fits::text FROM black_cap_plan ORDER BY layer',
            rows: [...layers]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map((l) => [l[0], String(need(l)), String(need(l) <= l[4])]),
          },
        ],
        solve: [sql(PLAN), sql('SELECT * FROM black_cap_plan')],
        note: 'pay 만 안 들어요. 앞의 층을 아무리 늘려도 여기서 다시 막혀요.',
      },
      lookUp(
        `pay 를 최대 (${pay[4]}대) 로 늘려도 받을 수 있는 1초의 수 (60% 기준, 소수점 버림)`,
        'admit.txt',
        [admit],
        { sql: "SELECT floor(max_n * at_once * 600.0 / ms) FROM black_cap_layer WHERE layer = 'pay'" },
        '이것이 문 앞에서 들여보낼 속도예요. 나머지는 줄에서 기다려요.',
      ),
      fixCode(
        '⟦문 앞에서 고르게 들여보내기¦기다리는 사람을 한꺼번에 다 들여보낸다⟧',
        'door.py',
        'test_door.py',
        DOOR_BUG,
        DOOR_FIX,
        '지난 시간 × rate 를 left 에 더하되 rate 를 넘지 않게 해요. 정수만큼만 앞에서 꺼내고, 남은 소수는 left 에 그대로 둬요.',
        '아무도 못 들어오는 것보다, 몇 번째인지 보여 주며 기다리게 하는 게 나아요.',
      ),
      writeDoc(
        `SALE.md: "가장 약한 곳: pay", "들여보내기: 1초에 ⟦${admit}¦N⟧", "그만두기: " (언제 할인을 멈추나) 세 줄`,
        'SALE.md',
        [
          `가장 약한 곳: pay. 카드사 한도라 ${pay[4]}대가 끝이에요`,
          `들여보내기: 1초에 ${admit}명. 나머지는 순서를 보며 기다려요`,
          '그만두기: 결제 실패가 5% 를 5분 넘으면 문을 닫고 안내를 띄워요',
        ],
        ['가장 약한 곳: pay', `들여보내기: 1초에 ${admit}`, '그만두기: '],
        '할인 날 아침에 모두가 볼 한 장이에요.',
        '그만두는 기준을 미리 정해 두면, 그 순간에 다투지 않아요.',
      ),
      saveWork(
        ['size.py', 'door.py', 'test_size.py', 'test_door.py', 'SALE.md'],
        'feat: 할인 날 준비',
        `서버를 ${GROW}배로 안 늘리고도 버텨요.`,
      ),
    ],
  }
})

// ── 2. 일찍 열어 본 실험 ──

export const peeked = job((pick) => {
  const DAYS = 14
  const a = range(DAYS).map((d) => ({ n: 500 + ((d * 37) % 60), hit: pick(50, 45, 60, 40) + ((d * 7) % 9) }))
  const luck = pick([18, 15, 12], [20, 14, 11], [17, 16, 13], [16, 13, 12])
  const b = range(DAYS).map((d) => ({
    n: 500 + ((d * 41) % 60),
    hit: pick(50, 45, 60, 40) + ((d * 5) % 9) + (luck[d] ?? pick(-2, -1, -2, -1)),
  }))
  const upto = (xs: typeof a, d: number) => ({
    n: sum(xs.slice(0, d).map((x) => x.n)),
    hit: sum(xs.slice(0, d).map((x) => x.hit)),
  })
  const rate = (x: { n: number; hit: number }) => (Math.round((x.hit * 10000) / x.n) / 100).toFixed(2)
  const z = (x: { n: number; hit: number }, y: { n: number; hit: number }) => {
    const p = (x.hit + y.hit) / (x.n + y.n)
    return (y.hit / y.n - x.hit / x.n) / Math.sqrt(p * (1 - p) * (1 / x.n + 1 / y.n))
  }
  const end = z(upto(a, DAYS), upto(b, DAYS))
  const RETURN = pick([30, 52], [28, 47], [33, 58], [25, 44])
  const SETUP = `DROP TABLE IF EXISTS black_peek_day, black_peek_return;
CREATE TABLE black_peek_day (day int NOT NULL, side text NOT NULL, people int NOT NULL, bought int NOT NULL, PRIMARY KEY (day, side));
INSERT INTO black_peek_day VALUES ${values(
    range(DAYS).flatMap((d) => [
      [d + 1, 'A', a[d]!.n, a[d]!.hit],
      [d + 1, 'B', b[d]!.n, b[d]!.hit],
    ]),
  )};
CREATE TABLE black_peek_return (side text PRIMARY KEY, refunds int NOT NULL);
INSERT INTO black_peek_return VALUES ('A', ${RETURN[0]}), ('B', ${RETURN[1]});`
  const RATE = (w: string) =>
    `SELECT side, round(sum(bought) * 100.0 / sum(people), 2) FROM black_peek_day ${w}GROUP BY side ORDER BY side`
  const BUG = `    return b['hit'] / b['n'] - a['hit'] / a['n']
`
  const FIX = `    if not a['n'] or not b['n']:
        return 0.0
    p = (a['hit'] + b['hit']) / (a['n'] + b['n'])
    wide = math.sqrt(p * (1 - p) * (1 / a['n'] + 1 / b['n']))
    return (b['hit'] / b['n'] - a['hit'] / a['n']) / wide if wide else 0.0
`
  const SAY_BUG = `    return 'B' if z(a, b) > 0 else 'A'
`
  const SAY_FIX = `    share = a['n'] / (a['n'] + b['n']) if a['n'] + b['n'] else 0
    if not 0.48 <= share <= 0.52:
        return 'broken'
    if day < planned:
        return 'wait'
    if guard:
        return 'stop'
    score = z(a, b)
    return 'B' if score >= 1.96 else 'A' if score <= -1.96 else 'same'
`
  const verdict = end >= 1.96 ? 'B' : end <= -1.96 ? 'A' : 'same'
  return {
    id: 'black-peeked-test',
    title: '사흘 만에 이겼대요',
    summary:
      '2주로 정한 실험을 사흘째에 열어 보고 "이겼다" 며 모두에게 켜려고 한다. 끝까지의 숫자로 다시 보고, 우연인지 재는 코드를 고치고, 사게만 만들고 환불을 늘린 것은 아닌지도 본다.',
    rank: 'lead',
    skill: '실험 · 통계 · SQL',
    chapter: 'spc-stats',
    culture: '언제 볼지 먼저 정하고, 그때 본다',
    names: ['peek.py', 'black_peek_day'],
    order: '사흘 봤는데 새 버튼이 이겼어! 바로 전체에 켜. 2주나 왜 기다려. 이긴 건 이긴 거지.',
    advice:
      '날마다 열어 보면 언젠가 한 번은 이긴 것처럼 보여요. 동전도 사흘은 앞면만 나올 수 있어요. 그래서 며칠 볼지 먼저 정하고 그날 봐요. 그리고 많이 사게 만든 것이 많이 환불하게 만든 것일 수도 있어요.',
    done: [
      '2주 지나니까 별 차이가 없네. 전체에 켰으면 "내가 매출 올렸다" 고 발표할 뻔했다.',
      '"차이가 없다" 도 결과예요. 이제 그 버튼 이야기로 회의를 안 해도 되니까요.',
    ],
    files: {
      ...ANSWERS,
      'test_z.py': `"""peek.py 의 z 테스트. 실행: python3 test_z.py (테스트는 고치지 마세요)"""
from peek import z


def n(all_, hit):
    return {'n': all_, 'hit': hit}


assert abs(z(n(1000, 100), n(1000, 130)) - 2.1028) < 0.001, z(n(1000, 100), n(1000, 130))
assert abs(z(n(1000, 130), n(1000, 100)) + 2.1028) < 0.001, 'B 가 나쁘면 음수'
assert abs(z(n(100, 10), n(100, 13)) - 0.6649) < 0.001, '비율이 같아도 사람이 적으면 덜 믿어요'
assert z(n(0, 0), n(10, 1)) == 0 and z(n(10, 0), n(10, 0)) == 0 and z(n(10, 10), n(10, 10)) == 0
print('OK — z')
`,
      'test_say.py': `"""peek.py 의 say 테스트. 실행: python3 test_say.py (테스트는 고치지 마세요)"""
from peek import say


def n(all_, hit):
    return {'n': all_, 'hit': hit}


win = (n(5000, 500), n(5000, 600))
assert say(*win, 3, 14, False) == 'wait', '아무리 좋아 보여도 정한 날까지'
assert say(*win, 14, 14, False) == 'B'
assert say(*win, 14, 14, True) == 'stop', '지켜야 할 숫자가 나빠졌으면 이겨도 켜지 않아요'
assert say(win[1], win[0], 14, 14, False) == 'A'
assert say(n(5000, 500), n(5000, 510), 14, 14, False) == 'same'
assert say(n(5000, 500), n(4000, 480), 14, 14, False) == 'broken', '반반이어야 하는데 5:4 면 나누는 코드가 고장'
assert say(n(5000, 500), n(4000, 480), 3, 14, False) == 'broken', '고장은 기다리지 말고 바로'
assert say(n(0, 0), n(0, 0), 1, 14, False) == 'broken'
print('OK — say')
`,
    },
    setup: [
      repo('feat: 실험', {
        'peek.py': `"""A/B 실험의 결과."""
import math


def z(a, b):
    """a · b: {'n': 사람, 'hit': 산 사람}. (B 비율 - A 비율) / 우연히 흔들리는 폭. 못 재면 0.

    p = 둘을 합친 비율, 폭 = √(p (1 - p) (1/n_a + 1/n_b))
    """
${BUG}

def say(a, b, day, planned, guard):
    """'broken' · 'wait' · 'stop' · 'A' · 'B' · 'same' 가운데 하나. 이 순서로 따져요.

    - broken: A 가 받은 사람이 전체의 48 ~ 52% 를 벗어남 (반반으로 나누는 실험이에요)
    - wait: 정한 날 (planned) 이 안 됨 · stop: 지켜야 할 숫자가 나빠짐 (guard 가 True)
    - z 가 1.96 이상이면 B, -1.96 이하면 A, 그 사이면 same
    """
${SAY_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '사흘째까지 (day <= 3) A 와 B 의 산 비율 %, 소수 둘째 자리 (예: A 10.25)',
        'day3.txt',
        [`A ${rate(upto(a, 3))}`, `B ${rate(upto(b, 3))}`],
        { sql: RATE('WHERE day <= 3 ') },
        '정말 이긴 것처럼 보여요. 실장이 거짓말한 건 아니에요.',
      ),
      lookUp(
        '14일 모두로 다시',
        'day14.txt',
        [`A ${rate(upto(a, DAYS))}`, `B ${rate(upto(b, DAYS))}`],
        { sql: RATE('') },
        '차이가 거의 사라졌어요. 새것이 신기해서 눌러 본 며칠이었어요.',
      ),
      fixCode(
        '⟦우연인지 재는 점수 z¦사람 수가 적어도 많아도 차이만 본다⟧',
        'peek.py',
        'test_z.py',
        BUG,
        FIX,
        '설명에 적힌 식 그대로예요. 사람이 0 이거나 폭이 0 이면 0 을 돌려줘요.',
        '같은 차이라도 사람이 많을수록 더 믿을 수 있어요. z 가 그걸 한 숫자로 말해요.',
      ),
      fixCode(
        '⟦언제, 무엇이라고 말하나¦며칠째든, 조금만 앞서도 이겼다고 한다⟧',
        'peek.py',
        'test_say.py',
        SAY_BUG,
        SAY_FIX,
        '`broken` 부터 차례로 `if` 를 내려가며 `return` 해요. 사람이 하나도 없을 때 0 으로 나누지 않게요.',
        '사흘째에 물어보면 답은 언제나 "wait" 예요. 사람이 참는 대신 코드가 참아요.',
      ),
      {
        label: '14일의 z 를 소수 둘째 자리까지, 그리고 결과 (A · B · same) → answers/verdict.txt (예: 0.50 same)',
        hint: "위에서 센 숫자로 `python3 -c \"from peek import z; print(round(z({'n': A사람, 'hit': A산}, {'n': B사람, 'hit': B산}), 2))\"`. 숫자는 `SELECT side, sum(people), sum(bought) FROM black_peek_day GROUP BY side`",
        check: [{ answer: `${end.toFixed(2)} ${verdict}`, file: 'answers/verdict.txt' }],
        solve: [
          sql('SELECT side, sum(people), sum(bought) FROM black_peek_day GROUP BY side ORDER BY side'),
          sh(
            `python3 -c "from peek import z; print(round(z({'n': ${upto(a, DAYS).n}, 'hit': ${upto(a, DAYS).hit}}, {'n': ${upto(b, DAYS).n}, 'hit': ${upto(b, DAYS).hit}}), 2))"`,
          ),
          sh(`echo "${end.toFixed(2)} ${verdict}" > answers/verdict.txt`),
        ],
        note: '1.96 을 넘지 못하면 "우연이어도 이만큼은 난다" 는 뜻이에요.',
      },
      lookUp(
        'B 에서 환불한 것이 A 보다 몇 건 많은가 (지켜야 할 숫자)',
        'refund.txt',
        [RETURN[1]! - RETURN[0]!],
        {
          sql: "SELECT max(refunds) FILTER (WHERE side = 'B') - max(refunds) FILTER (WHERE side = 'A') FROM black_peek_return",
        },
        '더 사게 만든 게 아니라 잘못 누르게 만들었을지도 몰라요.',
      ),
      writeDoc(
        'RESULT.md: "정한 것: " (며칠을 "n일" 로, 무엇을 볼지), "결과: ", "할 일: " 세 줄. 할 일에는 켜지 않는다는 것',
        'RESULT.md',
        [
          '정한 것: 14일, 산 비율. 지킬 숫자는 환불',
          `결과: z ${end.toFixed(2)}, 차이가 있다고 할 수 없어요. 환불은 B 가 ${RETURN[1]! - RETURN[0]!}건 많아요`,
          '할 일: 새 버튼은 켜지 않는다. 다음엔 버튼 말고 결제 단계 수를 실험해요',
        ],
        ['정한 것: ', '14일', '결과: ', '할 일: ', '켜지 않'],
        '이긴 실험만 적으면 같은 실험을 내년에 또 해요.',
        '안 된 것도 적어야 회사가 배워요.',
      ),
      saveWork(
        ['peek.py', 'test_z.py', 'test_say.py', 'RESULT.md'],
        'feat: 정한 날에만 말하는 실험',
        '사흘째의 환호가 없어졌어요.',
      ),
    ],
  }
})

// ── 3. 오류 예산 ──

export const errorBudget = job((pick) => {
  const teams = pick(
    ['주문', '결제', '검색', '알림'],
    ['배송', '쿠폰', '정산', '추천'],
    ['재고', '환불', '리뷰', '채팅'],
    ['예약', '회원', '광고', '지도'],
  )
  /** Per service: requests a day, the promise in 1/10000, bad ones of the month. */
  const svc = teams.map((t, i) => {
    const perDay = [40000, 9000, 60000, 20000][i]! + pick(0, 1000, 2000, 3000)
    const slo = [9990, 9995, 9900, 9950][i]!
    const budget = Math.floor((perDay * 30 * (10000 - slo)) / 10000)
    const used = pick([60, 140, 20, 90], [130, 40, 70, 95], [160, 88, 35, 55], [92, 75, 30, 120])[i]!
    return { t, perDay, slo, budget, bad: Math.floor((budget * used) / 100) }
  })
  const over = svc.filter((s) => s.bad > s.budget)
  const most = [...svc].sort((a, b) => b.bad - a.bad)[0]!
  /** The bad ones by cause for the service over its budget. */
  const o = over[0]!
  const causes = pick(
    ['배포', '외부 API', 'DB', '알 수 없음'],
    ['설정', '배포', '네트워크', 'DB'],
    ['배포', '캐시', '외부 API', '트래픽'],
    ['트래픽', '배포', 'DB', '설정'],
  )
  const parts = [7, 2, 1].map((k) => Math.floor((o.bad * k) / 11))
  const byCause = [...parts, o.bad - sum(parts)].map((n, i) => [causes[i]!, n] as const)
  const SETUP = `DROP TABLE IF EXISTS black_budget, black_budget_cause, black_budget_gate;
CREATE TABLE black_budget (service text PRIMARY KEY, per_day int NOT NULL, promise int NOT NULL, bad int NOT NULL);
INSERT INTO black_budget VALUES ${values(svc.map((s) => [s.t, s.perDay, s.slo, s.bad]))};
CREATE TABLE black_budget_cause (service text NOT NULL, cause text NOT NULL, bad int NOT NULL);
INSERT INTO black_budget_cause VALUES ${values(byCause.map((c) => [o.t, ...c]))};
CREATE TABLE black_budget_gate (service text PRIMARY KEY, state text NOT NULL);`
  const USED = 'bad * 100 / (per_day * 30::bigint * (10000 - promise) / 10000)'
  const state = (s: (typeof svc)[number]) => {
    const u = Math.floor((s.bad * 100) / s.budget)
    return u >= 100 ? 'freeze' : u >= 80 ? 'careful' : 'open'
  }
  const GATE = `INSERT INTO black_budget_gate SELECT service, CASE WHEN ${USED} >= 100 THEN 'freeze' WHEN ${USED} >= 80 THEN 'careful' ELSE 'open' END FROM black_budget`
  const BUG = `    return bad / total
`
  const FIX = `    if not total:
        return 0.0
    return bad * 10000 / (total * (10000 - promise))
`
  const RING_BUG = `    return 'page' if short['bad'] > 0 else None
`
  const RING_FIX = `    for name, limit, windows in (('page', 14, ('5m', '1h')), ('ticket', 3, ('30m', '6h'))):
        if all(burn(seen[w]['bad'], seen[w]['total'], promise) >= limit for w in windows):
            return name
    return None
`
  return {
    id: 'black-error-budget',
    title: '오류 예산이 바닥났어요',
    summary:
      '안정파와 배포파가 날마다 싸운다. 서비스마다 약속한 만큼의 오류를 "예산" 으로 셈해, 누가 멈추고 누가 마음껏 배포해도 되는지 정한다. 알림도 예산이 타는 속도로 울리게 고친다.',
    rank: 'lead',
    skill: 'SLO · SQL · Python',
    chapter: 'cto-error-budget',
    culture: '다투지 말고 예산을 본다',
    names: ['burn.py', 'black_budget_gate'],
    order: `오류 제일 많은 게 ${josa(most.t, '이네', '네')}. ${most.t} 팀 배포 금지! 아니 그냥 다 금지. 100% 안 멈추는 걸 목표로 하자.`,
    advice:
      '많이 쓰이는 서비스는 오류 개수도 많아요. 약속한 것에 견줘야 해요. 99.9% 를 약속했으면 천 번에 한 번은 틀려도 되는 거예요. 그 "틀려도 되는 만큼" 을 다 쓴 팀만 멈추고, 남은 팀은 마음껏 배포하면 돼요.',
    done: [
      `${most.t} 팀한테 사과했어. 약속 안에 있었다며. 100% 는… 그래, 나도 100% 는 아니지.`,
      '이제 배포해도 되느냐고 저한테 안 묻고 표를 봐요. 그게 가장 좋아요.',
    ],
    files: {
      ...ANSWERS,
      'test_burn.py': `"""burn.py 의 burn 테스트. 실행: python3 test_burn.py (테스트는 고치지 마세요)"""
from burn import burn

assert burn(10, 10000, 9990) == 1.0, '99.9% 를 약속하고 0.1% 틀리면 딱 예산만큼'
assert burn(140, 10000, 9990) == 14.0 and burn(5, 10000, 9950) == 0.1
assert burn(0, 0, 9990) == 0.0, '요청이 없으면 타지도 않아요'
print('OK — burn')
`,
      'test_ring.py': `"""burn.py 의 ring 테스트. 실행: python3 test_ring.py (테스트는 고치지 마세요)"""
from burn import ring


def seen(**bad):
    return {w: {'bad': bad.get('w' + w, 0), 'total': 10000} for w in ('5m', '30m', '1h', '6h')}


p = 9990
assert ring(seen(w5m=500, w1h=20), p) is None, '5분만 튄 것은 이미 지나갔어요'
assert ring(seen(w5m=0, w1h=500), p) is None, '한 시간은 나쁘지만 이미 고쳐졌어요'
assert ring(seen(w5m=140, w1h=140), p) == 'page', '둘 다 14배 이상이면 지금 깨워요'
assert ring(seen(w5m=139, w1h=500, w30m=30, w6h=30), p) == 'ticket', '천천히 새는 것은 낮에 봐요'
assert ring(seen(w30m=30, w6h=29), p) is None
assert ring(seen(w5m=200, w1h=200, w30m=200, w6h=200), p) == 'page', '급한 쪽 하나만'
print('OK — ring')
`,
    },
    setup: [
      repo('feat: 오류 예산', {
        'burn.py': `"""오류 예산이 타는 속도."""


def burn(bad, total, promise):
    """예산의 몇 배로 틀리고 있나 (1.0 = 딱 예산만큼). promise 는 만 번에 몇 번 맞기로 했는지 (99.9% = 9990)."""
${BUG}

def ring(seen, promise):
    """seen: {'5m' · '30m' · '1h' · '6h': {'bad', 'total'}}. 'page' (지금 깨움) · 'ticket' (낮에 봄) · None.

    - page: 5분과 1시간이 모두 14배 이상 · ticket: 30분과 6시간이 모두 3배 이상. page 를 먼저 봐요.
    """
${RING_BUG.replace("short['bad']", "seen['5m']['bad']")}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '한 달 (30일) 의 오류 예산 (틀려도 되는 요청 수) 을 다 쓰고 넘은 서비스',
        'over.txt',
        over.map((s) => s.t),
        {
          sql: 'SELECT service FROM black_budget WHERE bad > per_day * 30::bigint * (10000 - promise) / 10000 ORDER BY 1',
          hint: '`SELECT service, bad, per_day * 30::bigint * (10000 - promise) / 10000 AS budget FROM black_budget` 에서 bad 가 budget 보다 큰 것이에요. promise 는 만 번에 몇 번 맞기로 했는지예요.',
        },
        `오류가 가장 많은 건 ${most.t}이지만, 약속에 견주면 이야기가 달라요.`,
      ),
      lookUp(
        `⟦${o.t}의¦그 서비스의⟧ 오류에서 가장 큰 까닭 (black_budget_cause)`,
        'cause.txt',
        [[...byCause].sort((x, y) => y[1] - x[1])[0]![0]],
        { sql: 'SELECT cause, bad FROM black_budget_cause ORDER BY bad DESC' },
        '예산을 다시 채우려면 여기부터예요. 나머지를 다 고쳐도 절반이 안 돼요.',
      ),
      fixCode(
        '⟦예산의 몇 배로 타나¦약속 (SLO) 이 달라도 같은 숫자가 나온다⟧',
        'burn.py',
        'test_burn.py',
        BUG,
        FIX,
        '틀린 비율 `bad / total` 을 틀려도 되는 비율 `(10000 - promise) / 10000` 으로 나눠요. 곱셈을 먼저 해야 딱 떨어져요.',
        '14배로 타면 한 달 예산이 이틀이면 없어져요.',
      ),
      fixCode(
        '⟦두 창이 함께 나쁠 때만 울리기¦5분에 하나만 틀려도 깨운다⟧',
        'burn.py',
        'test_ring.py',
        RING_BUG.replace("short['bad']", "seen['5m']['bad']"),
        RING_FIX,
        '두 규칙을 (이름, 배수, 창 둘) 로 적고, 창 둘의 burn 이 모두 배수 이상이면 그 이름을 돌려줘요.',
        '짧은 창은 "지금도 그런가", 긴 창은 "정말 큰일인가" 를 봐요.',
      ),
      {
        label:
          "black_budget_gate 에 서비스마다 state: 예산을 100% 이상 쓰면 'freeze', 80% 이상이면 'careful', 아니면 'open'",
        hint: `\`${GATE}\``,
        check: [
          {
            sql: 'SELECT g.service, g.state FROM black_budget_gate g JOIN black_budget b USING (service) ORDER BY b.promise',
            rows: [...svc].sort((x, y) => x.slo - y.slo).map((s) => [s.t, state(s)]),
          },
        ],
        solve: [sql(GATE), sql('SELECT * FROM black_budget_gate')],
        note: 'open 인 팀은 더 과감해도 돼요. 예산이 남는다는 건 너무 조심했다는 뜻이기도 해요.',
      },
      writeDoc(
        'POLICY.md: "open: ", "careful: ", "freeze: " 와 "예외: " 네 줄 (멈춰도 되는 배포는 무엇인가)',
        'POLICY.md',
        [
          'open: 마음껏 배포해요',
          'careful: 5% 에게 먼저 켜고, 하루 지켜본 뒤 넓혀요',
          'freeze: 새 기능은 멈추고, 가장 큰 까닭부터 고쳐요',
          '예외: 보안과 오류를 고치는 배포는 언제나 돼요',
        ],
        ['open: ', 'careful: ', 'freeze: ', '예외: '],
        '예외를 안 적으면 고치는 배포까지 막혀요.',
        '바닥나기 전에 정한 약속이라 아무도 억울하지 않아요.',
      ),
      saveWork(
        ['burn.py', 'test_burn.py', 'test_ring.py', 'POLICY.md'],
        'feat: 오류 예산',
        '안정파와 배포파가 같은 표를 봐요.',
      ),
    ],
  }
})

// ── 4. 배포 대기줄 ──

export const deployLine = job((pick) => {
  const step = pick(3, 5, 7, 11)
  const slow = pick(2, 1, 2, 1)
  const changes = range(40).map((i) => {
    const code = 60 + ((i * step) % 9) * 20
    const review = (slow === 1 ? 900 : 200) + ((i * step) % 11) * 30
    const wait = (slow === 2 ? 1500 : 260) + ((i * 7) % 13) * 40
    const roll = 15 + (i % 4) * 5
    return { id: i + 1, code, review, wait, roll }
  })
  const COL = ['code_min', 'review_min', 'wait_min', 'roll_min']
  const totals = [
    changes.map((c) => c.code),
    changes.map((c) => c.review),
    changes.map((c) => c.wait),
    changes.map((c) => c.roll),
  ].map(sum)
  const big = COL[totals.indexOf(Math.max(...totals))]!
  const sizes = pick(
    [2, 3, 12, 15, 1, 18, 4, 14, 2, 20],
    [1, 14, 2, 16, 3, 12, 4, 19, 2, 13],
    [3, 1, 17, 2, 13, 4, 15, 12, 1, 22],
    [16, 2, 12, 3, 1, 14, 4, 21, 13, 2],
  )
  const failed = sizes.map((s, i) => (s > 10 && i !== sizes.indexOf(Math.max(...sizes)) ? true : s === 4))
  const rate = (f: (s: number) => boolean) => {
    const xs = sizes.map((s, i) => [s, failed[i]!] as const).filter((x) => f(x[0]))
    return Math.floor((xs.filter((x) => x[1]).length * 100) / xs.length)
  }
  const SETUP = `DROP TABLE IF EXISTS black_line_change, black_line_deploy;
CREATE TABLE black_line_change (id int PRIMARY KEY, code_min int NOT NULL, review_min int NOT NULL, wait_min int NOT NULL, roll_min int NOT NULL);
INSERT INTO black_line_change VALUES ${values(changes.map((c) => [c.id, c.code, c.review, c.wait, c.roll]))};
CREATE TABLE black_line_deploy (id int PRIMARY KEY, changes int NOT NULL, failed boolean NOT NULL);
INSERT INTO black_line_deploy SELECT id, changes, failed = 1 FROM (VALUES ${values(sizes.map((s, i) => [i + 1, s, failed[i] ? 1 : 0]))}) v(id, changes, failed);`
  const share = Math.floor((Math.max(...totals) * 100) / sum(totals))
  const BUG = `    if test(line):
        return line, []
    return [], line
`
  const FIX = `    good, bad = [], []

    def go(part):
        if not part:
            return
        if test(good + part):
            good.extend(part)
        elif len(part) == 1:
            bad.extend(part)
        else:
            half = len(part) // 2
            go(part[:half])
            go(part[half:])

    go(list(line))
    return good, bad
`
  return {
    id: 'black-deploy-line',
    title: '금요일에 몰아서 배포',
    summary:
      '다 만든 것이 배포되기까지 사흘이 걸린다. 사람들은 "코드 짜는 게 느려서" 라고 한다. 어디서 기다리는지 재고, 많이 모아 배포할수록 더 잘 깨지는 것을 보이고, 하나가 깨져도 나머지는 나가는 줄을 만든다.',
    rank: 'lead',
    skill: '배포 흐름 · SQL · Python',
    chapter: 'lead-metrics',
    culture: '작게, 자주, 깨진 것만 빼고 내보낸다',
    names: ['line.py', 'black_line_change', 'black_line_deploy'],
    order: '배포가 자꾸 깨지니까 한 달에 한 번만 하자. 몰아서 한 번에! 그리고 다들 코드 좀 빨리 짜.',
    advice:
      '코드 짜는 시간은 전체의 조금이에요. 나머지는 기다리는 시간이고요. 그리고 모을수록 하나가 깨졌을 때 무엇 때문인지 찾기 어렵고, 함께 있던 멀쩡한 것도 못 나가요. 줄을 자동으로 만들면 작게 자주 할 수 있어요.',
    done: [
      '하루에 열 번 배포했는데 아무도 야근을 안 해? 그럼 야근은 왜 했던 거야…',
      '깨진 하나만 돌려보내고 나머지는 나갔어요. 금요일이 그냥 금요일이 됐어요.',
    ],
    files: {
      ...ANSWERS,
      'test_line.py': `"""line.py 테스트. 실행: python3 test_line.py (테스트는 고치지 마세요)"""
from line import land

runs = []


def world(*bad, pairs=()):
    del runs[:]

    def test(group):
        runs.append(list(group))
        return not any(b in group for b in bad) and not any(a in group and b in group for a, b in pairs)

    return test


assert land([1, 2, 3], world()) == ([1, 2, 3], []) and len(runs) == 1, '다 괜찮으면 한 번만 돌려요'
assert land([], world()) == ([], []) and runs == []
assert land([1, 2, 3, 4, 5, 6, 7, 8], world(6)) == ([1, 2, 3, 4, 5, 7, 8], [6]), '깨진 하나만 빼요'
assert len(runs) <= 8, ('하나씩 다 돌리는 것보다 적어야 해요', len(runs))
assert land([1, 2, 3, 4], world(1, 4)) == ([2, 3], [1, 4])
assert land([1, 2, 3, 4], world(pairs=[(1, 4)])) == ([1, 2, 3], [4]), '따로는 괜찮은데 함께면 깨지는 것: 먼저 온 것을 살려요'
line = [1, 2]
land(line, world(1))
assert line == [1, 2], '받은 줄은 그대로'
print('OK — line')
`,
    },
    setup: [
      repo('feat: 배포 줄', {
        'line.py': `"""배포 줄."""


def land(line, test):
    """줄 선 변경들을 모아 시험하고 (들어간 것, 돌려보낸 것) 을 돌려줘요. 둘 다 줄 선 순서.

    - test(변경들) 은 함께 시험해 True/False. 느려서 되도록 적게 불러요. 빈 것으로는 부르지 않아요.
    - 모두 함께 되면 한 번으로 끝. 깨지면 반으로 나눠 찾아요 (앞 반부터).
    - 시험할 때는 이미 들어간 것과 함께 봐요. 따로는 되는데 함께면 깨지는 것도 있으니까요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '변경 하나가 나가기까지 (code · review · wait · roll), 모두 더해 가장 오래 걸린 칸의 이름',
        'slow.txt',
        [big],
        {
          sql: `SELECT sum(code_min) AS code_min, sum(review_min) AS review_min, sum(wait_min) AS wait_min, sum(roll_min) AS roll_min FROM black_line_change`,
          hint: '`SELECT sum(code_min), sum(review_min), sum(wait_min), sum(roll_min) FROM black_line_change` 에서 가장 큰 칸의 이름을 적어요.',
        },
        '코드를 두 배로 빨리 짜도 거의 안 줄어요.',
      ),
      lookUp(
        '그 칸이 전체 시간의 몇 % 인가 (소수점 버림)',
        'share.txt',
        [share],
        { sql: `SELECT sum(${big}) * 100 / sum(code_min + review_min + wait_min + roll_min) FROM black_line_change` },
        '일이 아니라 기다림이에요. 사람을 더 뽑아도 줄지 않아요.',
      ),
      lookUp(
        '한 번에 10개 넘게 모은 배포와 10개까지인 배포의 실패 % (소수점 버림, 예: big 50)',
        'fail.txt',
        [`big ${rate((s) => s > 10)}`, `small ${rate((s) => s <= 10)}`],
        {
          sql: "SELECT CASE WHEN changes > 10 THEN 'big' ELSE 'small' END, count(*) FILTER (WHERE failed) * 100 / count(*) FROM black_line_deploy GROUP BY 1 ORDER BY 1",
        },
        '"자꾸 깨지니까 모아서 하자" 가 더 깨지게 만들고 있었어요.',
      ),
      fixCode(
        '⟦깨진 것만 돌려보내는 줄¦하나가 깨지면 모두 돌아간다⟧',
        'line.py',
        'test_line.py',
        BUG,
        FIX,
        '`go(묶음)` 을 만들어요. 이미 들어간 것 + 묶음이 되면 모두 넣고, 안 되는데 하나뿐이면 돌려보내고, 여럿이면 앞 반과 뒤 반을 차례로 `go` 해요.',
        '여덟 개 중 하나가 깨졌을 때, 하나씩 다 해 보지 않고도 찾아요.',
      ),
      writeDoc(
        `FLOW.md: "지금: " (⟦${josa(big, '이', '가')} ${share}% 라고¦가장 오래 걸린 칸이 몇 % 인지⟧), "바꿀 것: ", "안 할 것: " (한 달에 한 번 몰아 하기) 세 줄`,
        'FLOW.md',
        [
          `지금: 기다림 (${big}) 이 전체의 ${share}% 예요`,
          '바꿀 것: 줄을 자동으로 돌려서 되는 대로 하루에 여러 번 내보내요',
          '안 할 것: 한 달에 한 번 몰아서 배포하기. 모을수록 더 깨졌어요',
        ],
        ['지금: ', `${share}%`, '바꿀 것: ', '안 할 것: ', '몰아'],
        '실장의 지시와 다른 결론이니 숫자를 앞에 둬요.',
        '의견과 의견이 부딪치면 목소리가 이기고, 숫자가 있으면 숫자가 이겨요.',
      ),
      saveWork(['line.py', 'test_line.py', 'FLOW.md'], 'feat: 스스로 도는 배포 줄', '금요일 밤 배포가 사라졌어요.'),
    ],
  }
})

// ── 5. 탓하는 회고 ──

export const blameless = job((pick) => {
  const who = pick('도현', '세아', '준서', '유나')
  const start = pick(2 * 60 + 14, 3 * 60 + 7, 60 + 41, 4 * 60 + 22)
  const [found, called, fixed] = pick([23, 9, 31], [37, 6, 24], [18, 14, 42], [29, 11, 27])
  const at = (m: number) => `${two(Math.floor(m / 60))}:${two(m % 60)}`
  const log = [
    `${at(start - 30)} deploy web v41 ok`,
    `${at(start)} config push: db.pool=5 (by ${who})`,
    `${at(start + 1)} order error rate 0.2% -> 38%`,
    `${at(start + 6)} alert muted: night-quiet rule`,
    `${at(start + 12)} order error rate 41%`,
    `${at(start + found)} first page sent to oncall`,
    `${at(start + found + called)} oncall joined`,
    `${at(start + found + called + 4)} tried: web restart, no change`,
    `${at(start + found + called + fixed)} config push: db.pool=50, recovered`,
    `${at(start + found + called + fixed + 20)} order error rate 0.1%`,
  ]
  const all = found + called + fixed
  const OLD = `# 회고: 주문이 멈춘 밤

- 까닭: ${who}의 부주의로 설정을 잘못 넣음
- 고친 사람: 당직
- 할 일: ${josa(who, '은', '는')} 앞으로 더 조심한다
- 할 일: 모두 정신 차린다
`
  const NEW = [
    '# 회고: 주문이 멈춘 밤',
    '',
    `- 까닭: 접속 수를 50에서 5로 바꾸는 설정이 아무 확인 없이 바로 나갔다`,
    `- 까닭: 밤에는 조용히 규칙이 급한 알림까지 막았다`,
    `- 시간: 알기까지 ${found}분, 모이기까지 ${called}분, 고치기까지 ${fixed}분`,
    '- 할 일: 설정도 코드처럼 검토하고 5% 부터 내보낸다 @플랫폼 07-10',
    '- 할 일: 조용히 규칙에서 급한 알림을 뺀다 @당직 07-03',
  ]
  const BUG = `    return []
`
  const FIX = `    out = []
    jobs = 0
    for n, line in enumerate(text.splitlines(), 1):
        for word in BLAME:
            if word in line:
                out.append((n, '탓: ' + word))
        for name in names:
            if name in line:
                out.append((n, '이름: ' + name))
        if line.startswith('- 할 일:'):
            jobs += 1
            if not re.search(r'@\\S+ \\d\\d-\\d\\d$', line.rstrip()):
                out.append((n, '담당과 날짜가 없음'))
    if not jobs:
        out.append((0, '할 일이 없음'))
    return out
`
  return {
    id: 'black-blameless',
    title: '회고에 이름이 적혀 있다',
    summary: `주문이 멈춘 밤의 회고에 "${who}의 부주의" 라고만 적혀 있다. 기록으로 어디서 시간이 샜는지 재고, 왜 실수가 그대로 나갈 수 있었는지를 적고, 탓하는 회고는 통과하지 못하게 검사기를 만든다.`,
    rank: 'lead',
    skill: '회고 · Linux · Python',
    chapter: 'lead-postmortem',
    culture: '누가가 아니라 어떻게 그럴 수 있었나를 묻는다',
    names: ['REVIEW.md', 'lint.py', 'night.log'],
    order: `${who} 때문이잖아. 회고에 크게 적고 전체 메일로 돌려. 그래야 다음부터 조심하지.`,
    advice: `이름을 적으면 다음 사람은 실수를 숨겨요. 그러면 더 늦게 알게 돼요. 접속 수를 5로 바꾸는 설정이 새벽에 아무 확인 없이 나갈 수 있었다는 게 문제예요. 다른 누가 눌러도 같았어요. 알기까지 ${found}분이 걸린 까닭도 기록에 있고요.`,
    done: [
      `${who} 한테 메일 안 보내길 잘했네. 어제 나도 설정 하나 잘못 넣었거든. 쉿.`,
      `${who} 님이 먼저 와서 "저도 고칠 것 하나 찾았어요" 하더라고요. 이게 회고예요.`,
    ],
    files: {
      ...ANSWERS,
      'night.log': log.join('\n') + '\n',
      'names.txt': `${who}\n민재\n`,
      'test_lint.py': `"""lint.py 테스트. 실행: python3 test_lint.py (테스트는 고치지 마세요)"""
from lint import check

good = '# 회고\\n- 까닭: 확인이 없었다\\n- 할 일: 확인을 넣는다 @플랫폼 07-10\\n'
assert check(good, ['가람']) == [], check(good, ['가람'])
assert check('- 까닭: 가람 이 눌렀다\\n- 할 일: x @a 01-02', ['가람']) == [(1, '이름: 가람')]
got = check('- 까닭: 부주의\\n- 할 일: 더 조심한다\\n- 할 일: 고친다 @a 1월', [])
assert got == [(1, '탓: 부주의'), (2, '탓: 조심'), (2, '담당과 날짜가 없음'), (3, '담당과 날짜가 없음')], got
assert check('# 회고\\n', []) == [(0, '할 일이 없음')], '할 일이 없는 회고는 일기예요'
assert check('- 할 일: x @팀 12-31  \\n', []) == [], '끝의 빈칸은 봐줘요'
print('OK — lint')
`,
    },
    setup: [
      repo('docs: 주문이 멈춘 밤', {
        'REVIEW.md': OLD,
        'lint.py': `"""회고 검사기. 실행: python3 lint.py REVIEW.md (아무것도 안 나오면 통과)"""
import re
import sys

BLAME = ['부주의', '조심', '정신', '실수한']


def check(text, names):
    """고칠 곳 [(줄 번호, 말)]. 줄마다 이 순서로 봐요.

    - BLAME 의 말이 있으면 '탓: 말' · 사람 이름 (names) 이 있으면 '이름: 이름'
    - '- 할 일:' 로 시작하는 줄이 '@담당 MM-DD' 로 안 끝나면 '담당과 날짜가 없음'
    - 할 일이 하나도 없으면 마지막에 (0, '할 일이 없음')
    """
${BUG}

if __name__ == '__main__':
    with open('names.txt', encoding='utf-8') as f:
        people = f.read().split()
    with open(sys.argv[1], encoding='utf-8') as f:
        found = check(f.read(), people)
    for n, why in found:
        print(f'{n}: {why}')
    print('통과' if not found else f'고칠 곳 {len(found)}')
`,
      }),
    ],
    steps: [
      {
        label: 'night.log: 설정이 나간 때부터 다시 살아난 (recovered) 때까지 몇 분 → answers/total.txt',
        hint: '`grep "config push" night.log` 의 두 시각을 빼요.',
        check: [{ answer: String(all), file: 'answers/total.txt' }],
        solve: [sh('grep "config push" night.log'), sh(`echo ${all} > answers/total.txt`)],
        note: '이만큼 주문이 열에 넷은 실패했어요.',
      },
      {
        label:
          '그중 "알기까지 (첫 호출)", "모이기까지 (당직이 들어올 때)", "고치기까지" 를 분으로 → answers/parts.txt (한 줄에 빈칸으로, 예: 5 5 5)',
        hint: '`grep -E "config push|first page|joined" night.log` 의 시각 넷을 차례로 빼요.',
        check: [{ answer: `${found} ${called} ${fixed}`, file: 'answers/parts.txt' }],
        solve: [
          sh('grep -E "config push|first page|joined" night.log'),
          sh(`echo "${found} ${called} ${fixed}" > answers/parts.txt`),
        ],
        note: `누가 눌렀든, 오류가 1분 만에 38% 가 됐는데 ${found}분 동안 아무도 몰랐어요.`,
      },
      {
        label: `알림이 늦은 까닭이 적힌 규칙의 이름 → answers/muted.txt`,
        hint: '`grep muted night.log`',
        check: [{ answer: 'night-quiet', file: 'answers/muted.txt' }],
        solve: [sh('grep muted night.log'), sh('echo night-quiet > answers/muted.txt')],
        note: '잠을 지키려던 좋은 규칙이 급한 것까지 막았어요. 이것도 누구 한 사람의 탓이 아니에요.',
      },
      fixCode(
        '⟦탓하는 말 · 이름 · 담당 없는 할 일 찾기¦탓하는 회고도 통과한다⟧',
        'lint.py',
        'test_lint.py',
        BUG,
        FIX,
        "`enumerate(text.splitlines(), 1)` 로 줄 번호와 함께 보고, `'- 할 일:'` 줄은 `re.search(r'@\\S+ \\d\\d-\\d\\d$', line.rstrip())` 로 확인해요.",
        '사람이 "탓하지 맙시다" 하면 또 하나의 잔소리지만, 검사기가 하면 규칙이에요.',
      ),
      {
        label: `REVIEW.md 다시 쓰기: 이름 없이 까닭 둘 (설정이 확인 없이 나감 · 조용히 규칙), 시간 (⟦${found} · ${called} · ${fixed}분¦앞에서 잰 셋⟧), 담당과 날짜가 있는 할 일 둘 이상. 다 고쳤으면 lint.py 의 답 → answers/lint.txt`,
        hint: `\`python3 lint.py REVIEW.md\` 로 고칠 곳을 보고, 편집기에서 고쳐요. 할 일은 \`- 할 일: … @플랫폼 07-10\` 꼴이에요. 시간 줄은 \`- 시간: 알기까지 ${found}분, 모이기까지 ${called}분, 고치기까지 ${fixed}분\`. 다 고치면 \`python3 lint.py REVIEW.md > answers/lint.txt\` 에 "통과" 가 나와요`,
        check: [
          { file: 'REVIEW.md', contains: '설정' },
          { file: 'REVIEW.md', contains: '규칙' },
          { file: 'REVIEW.md', contains: `알기까지 ${found}분, 모이기까지 ${called}분, 고치기까지 ${fixed}분` },
          { file: 'REVIEW.md', contains: '@' },
          { file: 'answers/lint.txt', contains: '통과' },
        ],
        solve: [
          sh('python3 lint.py REVIEW.md'),
          edit('REVIEW.md', OLD, NEW.join('\n') + '\n'),
          sh('python3 lint.py REVIEW.md > answers/lint.txt'),
          sh('cat answers/lint.txt'),
        ],
        note: '"더 조심한다" 는 아무도 끝낼 수 없는 할 일이에요. 담당과 날짜가 있어야 끝나요.',
      },
      saveWork(
        ['REVIEW.md', 'lint.py', 'test_lint.py'],
        'docs: 탓하지 않는 회고',
        '이 회고는 전체에 돌려도 돼요. 아무도 안 다쳐요.',
      ),
    ],
  }
})

// ── 6. 회의로 사라진 하루 ──

export const meetings = job((pick) => {
  const people = pick(
    ['가온', '나래', '다솜', '라온', '마루'],
    ['바다', '새봄', '아름', '여울', '이든'],
    ['은별', '하늘', '한별', '푸름', '도담'],
    ['슬기', '미르', '단비', '초롱', '보람'],
  )
  const names = pick(
    ['주간 보고', '아침 공유', '설계 이야기', '숫자 보기', '전체 모임'],
    ['월간 점검', '저녁 공유', '코드 이야기', '지표 보기', '실장 말씀'],
    ['진행 확인', '점심 공유', '구조 이야기', '일정 보기', '전체 회의'],
    ['현황 보고', '매일 공유', '장애 이야기', '계획 보기', '모두 모임'],
  )
  const step = pick(1, 2, 3, 4)
  /** [회의, 요일 (1~5), 시작 (분), 길이, 사람들, 지난 네 번 가운데 정한 것이 있던 횟수] */
  const meets = names.map((n, i) => {
    const len = [60, 30, 60, 60, 90][i]!
    const days = i === 1 ? [1, 2, 3, 4, 5] : [1 + ((i * step) % 5)]
    const who = i === 4 || i === 1 ? people : people.filter((_, k) => (k + i + step) % 5 < (i === 0 ? 4 : 2))
    const start = [600, 840, 960, 690, 870][i]! + pick(0, 30, 0, 30)
    return { n, len, days, who, start, decided: [0, 0, 4, 3, pick(1, 0, 1, 0)][i]! }
  })
  const rows = meets.flatMap((m) =>
    m.days.flatMap((d) =>
      m.who.map((w) => [m.n, d, m.start, m.start + m.len, w] as [string, number, number, number, string]),
    ),
  )
  const cost = (m: (typeof meets)[number]) => m.len * m.days.length * m.who.length
  const none = meets.filter((m) => m.decided === 0)
  const by = (p: string) => sum(rows.filter((r) => r[4] === p).map((r) => r[3] - r[2]))
  const total = sum(meets.map(cost))
  const SETUP = `DROP TABLE IF EXISTS black_meet_time, black_meet_kind;
CREATE TABLE black_meet_time (meeting text NOT NULL, day int NOT NULL, start_min int NOT NULL, end_min int NOT NULL, who text NOT NULL);
INSERT INTO black_meet_time VALUES ${values(rows)};
CREATE TABLE black_meet_kind (meeting text PRIMARY KEY, decided int NOT NULL, state text NOT NULL DEFAULT 'keep');
INSERT INTO black_meet_kind (meeting, decided) VALUES ${values(meets.map((m) => [m.n, m.decided]))};`
  const top = [...meets].sort((a, b) => cost(b) - cost(a))[0]!
  const BUG = `    return end - start - sum(b - a for a, b in busy)
`
  const FIX = `    best, at = 0, start
    for a, b in sorted(busy):
        best = max(best, min(a, end) - at)
        at = max(at, b)
    return max(best, end - at, 0)
`
  const saved = sum(none.map(cost))
  return {
    id: 'black-meeting-day',
    title: '회의하느라 일을 못 했습니다',
    summary:
      '모두 바쁜데 나온 것이 없다. 회의가 사람들의 시간을 얼마나 쓰는지, 지난 네 번 동안 정한 것이 하나도 없는 회의가 무엇인지 센다. 이어서 일할 수 있는 시간을 재는 코드를 고치고, 회의를 줄이는 안을 낸다.',
    rank: 'lead',
    skill: '일하는 방식 · SQL · Python',
    chapter: 'lead-planning',
    culture: '이어진 두 시간을 지켜 준다',
    names: ['focus.py', 'black_meet_kind'],
    order: '요즘 결과가 안 나와. 매일 점검 회의를 하나 더 만들자. 다 들어와. 한 시간이면 돼.',
    advice:
      '한 시간짜리 회의에 다섯 명이면 다섯 시간이에요. 거기에 앞뒤로 끊긴 시간까지요. 코드는 이어진 시간이 있어야 짜요. 하루에 빈 시간이 네 시간이어도 30분씩 여덟 조각이면 아무것도 못 해요. 정한 것이 없는 회의부터 글로 바꿔요.',
    done: [
      '회의 하나 만들려다 둘을 없앴네. 나 그 시간에 뭐 하지? 일? 그게 뭔데?',
      '사라진 회의를 찾는 사람이 아무도 없었어요. 그게 답이었어요.',
    ],
    files: {
      ...ANSWERS,
      'test_focus.py': `"""focus.py 테스트. 실행: python3 test_focus.py (테스트는 고치지 마세요)"""
from focus import longest

assert longest([], 540, 1080) == 540
assert longest([(600, 660)], 540, 1080) == 420, '가장 긴 한 덩어리예요. 빈 시간의 합이 아니에요'
assert longest([(900, 960), (600, 660)], 540, 1080) == 240, '순서가 섞여 있을 수 있어요'
assert longest([(600, 900), (660, 700)], 540, 1080) == 180, '긴 회의 안에 짧은 회의가 겹칠 수 있어요'
assert longest([(500, 560), (1000, 1200)], 540, 1080) == 440, '일하는 시간 밖으로 나간 회의'
assert longest([(1100, 1200)], 540, 1080) == 540, '퇴근 뒤의 회의'
assert longest([(500, 1100)], 540, 1080) == 0, '하루 종일'
print('OK — focus')
`,
    },
    setup: [
      repo('feat: 이어진 시간', {
        'focus.py': `"""이어서 일할 수 있는 시간."""


def longest(busy, start, end):
    """busy: [(시작, 끝)] 회의들 (분, 순서가 섞이거나 겹칠 수 있음). start ~ end 안에서 가장 긴 빈 덩어리 (분)."""
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '한 주에 사람들의 시간 (분 × 사람) 을 가장 많이 쓰는 회의',
        'cost.txt',
        [top.n],
        {
          sql: 'SELECT meeting, sum(end_min - start_min) FROM black_meet_time GROUP BY meeting ORDER BY 2 DESC',
        },
        '"30분밖에 안 해요" 가 다섯 명 × 닷새면 이만큼이에요.',
      ),
      lookUp(
        '한 주에 회의를 가장 오래 (분) 하는 사람의 분',
        'person.txt',
        [Math.max(...people.map(by))],
        { sql: 'SELECT who, sum(end_min - start_min) FROM black_meet_time GROUP BY who ORDER BY 2 DESC LIMIT 1' },
        '이 사람에게 "왜 늦어요" 라고 물었어요.',
      ),
      fixCode(
        '⟦가장 긴 빈 덩어리¦조각난 틈을 다 더해 많이 비었다고 한다⟧',
        'focus.py',
        'test_focus.py',
        BUG,
        FIX,
        '회의를 시작 순으로 보며 "여기까지 비었다" 인 at 을 옮겨요. 덩어리는 `min(회의 시작, end) - at`, 다음 at 은 `max(at, 회의 끝)`. 마지막에 end 까지 남은 것도 봐요.',
        '빈 시간의 합이 같아도, 조각난 하루와 이어진 하루는 전혀 달라요.',
      ),
      {
        label: "지난 네 번 동안 정한 것이 하나도 없는 (decided 가 0) 회의를 state 'letter' (글로 바꿈) 로",
        hint: "`UPDATE black_meet_kind SET state = 'letter' WHERE decided = 0`",
        check: [
          {
            sql: 'SELECT meeting, state FROM black_meet_kind ORDER BY decided, meeting',
            rows: [...meets]
              .sort((a, b) => a.decided - b.decided || (a.n < b.n ? -1 : 1))
              .map((m) => [m.n, m.decided ? 'keep' : 'letter']),
          },
        ],
        solve: [sql("UPDATE black_meet_kind SET state = 'letter' WHERE decided = 0")],
        note: '듣기만 하는 회의는 글로 읽으면 5분이에요. 지우는 게 아니라 바꾸는 거예요.',
      },
      lookUp(
        '글로 바꾼 회의가 한 주에 돌려주는 시간 (분 × 사람)',
        'saved.txt',
        [saved],
        {
          sql: "SELECT sum(t.end_min - t.start_min) FROM black_meet_time t JOIN black_meet_kind k USING (meeting) WHERE k.state = 'letter'",
        },
        `한 주 회의 ${total}분 가운데 ${Math.floor((saved * 100) / total)}% 예요.`,
      ),
      writeDoc(
        `MEETING.md: "없애는 것: " (회의 이름 모두), "돌려받는 시간: ⟦${saved}¦N⟧분", "지킬 것: " (회의 없는 시간) 세 줄`,
        'MEETING.md',
        [
          `없애는 것: ${none.map((m) => m.n).join(', ')}. 글로 올리고 물음은 댓글로`,
          `돌려받는 시간: ${saved}분 (한 주, 모두 합쳐)`,
          '지킬 것: 아침 9시부터 12시까지는 회의를 잡지 않아요. 한 달 해 보고 다시 정해요',
        ],
        ['없애는 것: ', ...none.map((m) => m.n), `돌려받는 시간: ${saved}분`, '지킬 것: '],
        '한 달만 해 보자고 하면 실장도 고개를 끄덕여요.',
        '영원히 바꾸자고 하면 다투고, 한 달만 해 보자고 하면 해 봐요.',
      ),
      saveWork(['focus.py', 'test_focus.py', 'MEETING.md'], 'docs: 회의를 글로', '새 점검 회의는 만들지 않았어요.'),
    ],
  }
})

export const moreLead1: Dealt[] = [saleCapacity, peeked, errorBudget, deployLine, blameless, meetings]
