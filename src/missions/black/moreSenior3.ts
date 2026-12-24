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

/** 하드 100 (docs/HELL100_PLAN.md) 시니어 셋째 묶음: 늦게 오는 것, 바꿔 끼우는 것, 조금만 먼저 해 보는 것. */

// ── 1. 늦게 온 매출 ──

export const lateSales = job((pick) => {
  const step = pick(3, 5, 7, 9)
  const DAYS = 8
  const LATE = pick([5, 0, 1, 0, 2], [0, 4, 0, 2, 1], [1, 0, 6, 0, 2], [0, 2, 0, 5, 1])
  const sales = range(80).map((i) => {
    const day = 1 + (i % DAYS)
    const late = i % 5 === 0 ? LATE[(i / 5) % 5]! : 0
    return { id: i + 1, day, late, won: 1000 * (3 + ((i * step) % 14)) }
  })
  const total = (d: number, f: (s: (typeof sales)[number]) => boolean = () => true) =>
    sum(sales.filter((s) => s.day === d && f(s)).map((s) => s.won))
  const closed = range(DAYS).map((d) => ({ day: d + 1, won: total(d + 1, (s) => s.late === 0) }))
  const off = closed.filter((c) => c.won !== total(c.day))
  const within = (w: number) => sales.filter((s) => s.late <= w).length
  const WAIT = range(9).find((w) => within(w) * 100 >= sales.length * 95)!
  const SETUP = `DROP VIEW IF EXISTS black_late_true; DROP TABLE IF EXISTS black_late_sales, black_late_closed, black_late_adjust;
CREATE TABLE black_late_sales (id int PRIMARY KEY, sold_day int NOT NULL, arrived_day int NOT NULL, won int NOT NULL);
INSERT INTO black_late_sales VALUES ${values(sales.map((s) => [s.id, s.day, s.day + s.late, s.won]))};
CREATE TABLE black_late_closed (day int PRIMARY KEY, won int NOT NULL);
INSERT INTO black_late_closed VALUES ${values(closed.map((c) => [c.day, c.won]))};
CREATE TABLE black_late_adjust (day int NOT NULL, won int NOT NULL, why text NOT NULL);`
  const TRUE = 'SELECT sold_day AS day, sum(won) AS won FROM black_late_sales GROUP BY sold_day'
  const DIFF = `SELECT c.day, t.won - c.won AS won FROM black_late_closed c JOIN (${TRUE}) t USING (day) WHERE t.won <> c.won`
  const RATIO =
    'SELECT arrived_day - sold_day AS late, round(sum(count(*)) OVER (ORDER BY arrived_day - sold_day) * 100.0 / sum(count(*)) OVER (), 1) AS pct FROM black_late_sales GROUP BY 1 ORDER BY 1'
  const BUG = `    days = {}
    for arrived, day, won in events:
        days[day] = days.get(day, 0) + won
    return [('close', day, days[day]) for day in sorted(days)]
`
  const FIX = `    open_days, closed, out = {}, set(), []

    def close(before):
        for day in sorted(d for d in open_days if d + wait < before):
            out.append(('close', day, open_days.pop(day)))
            closed.add(day)

    for arrived, day, won in events:
        close(arrived)
        if day in closed or day + wait < arrived:
            out.append(('adjust', day, won))
        else:
            open_days[day] = open_days.get(day, 0) + won
    close(now)
    return out
`
  return {
    id: 'black-late-sales',
    title: '어제 매출이 오늘 늘었어요',
    summary:
      '자정에 닫은 하루 매출이 진짜보다 적다. 지하철에서 결제한 것, 배터리가 나간 단말기의 것이 며칠 뒤에 온다. 얼마나 기다릴지 숫자로 정하고, 닫은 뒤에 온 것은 고쳐 쓰지 않고 조정으로 남긴다.',
    rank: 'senior',
    skill: 'SQL · 워터마크 · Python',
    chapter: 'spark-streaming',
    culture: '닫은 숫자는 고쳐 쓰지 않고 조정을 덧붙인다',
    names: ['close.py', 'black_late_adjust', 'black_late_true'],
    order: '어제 매출 보고했는데 오늘 보니 늘었다고? 늦게 온 건 그냥 버려. 아니면 온 날 매출로 치든가.',
    advice:
      '버리면 손님은 돈을 냈는데 회사 장부에는 없어요. 온 날로 치면 비 온 날과 갠 날이 뒤섞이고요. 판 날로 세되, 얼마나 기다릴지를 정하고, 그 뒤에 온 것은 "조정" 으로 따로 적어요.',
    done: [
      '보고한 숫자가 안 바뀌네? 조정은 따로 있고. 이거면 대표님한테 안 혼나겠다.',
      '기다리는 날을 늘리면 더 맞고 더 늦어요. 그걸 감이 아니라 표로 정했어요.',
    ],
    files: {
      ...ANSWERS,
      'test_close.py': `"""close.py 테스트. 실행: python3 test_close.py (테스트는 고치지 마세요)"""
from close import run

assert run([(1, 1, 10), (1, 1, 5), (2, 2, 7)], 0, 3) == [('close', 1, 15), ('close', 2, 7)]
assert run([(1, 1, 10), (2, 2, 7)], 0, 2) == [('close', 1, 10)], '오늘은 아직 안 닫아요'
late = [(1, 1, 10), (2, 2, 7), (2, 1, 3), (5, 5, 1)]
assert run(late, 0, 5) == [('close', 1, 10), ('adjust', 1, 3), ('close', 2, 7)], '닫은 뒤에 온 것은 조정'
assert run(late, 1, 5) == [('close', 1, 13), ('close', 2, 7)], '하루 기다리면 함께 닫혀요'
assert run([(4, 1, 3)], 1, 9) == [('adjust', 1, 3)], '그날 것이 처음 왔어도 이미 늦었으면 조정'
assert run([(1, 1, 1), (9, 9, 1)], 2, 9) == [('close', 1, 1)]
total = run(late, 0, 99)
assert sum(won for _, _, won in total) == 21, '어디로 가든 1원도 안 사라져요'
assert run([], 3, 99) == []
print('OK — close')
`,
    },
    setup: [
      repo('feat: 하루 닫기', {
        'close.py': `"""하루 매출 닫기."""


def run(events, wait, now):
    """events: [(온 날, 판 날, 원)] 온 순서. 일어난 일을 순서대로 [('close', 날, 합) · ('adjust', 날, 원)].

    - 판 날 d 는 d + wait 까지 기다려요. 온 날이 그보다 뒤인 것이 오면 (또는 마지막에 now 가 그 뒤면) 먼저 닫아요.
    - 여러 날을 닫을 때는 이른 날부터. 닫힌 (또는 이미 기다림이 끝난) 날의 것은 'adjust'.
    - 아직 안 닫힌 날은 내보내지 않아요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '닫은 매출 (black_late_closed) 이 판 날로 다시 센 것과 다른 날',
        'off.txt',
        off.map((c) => c.day),
        { sql: `SELECT day FROM (${DIFF}) d ORDER BY 1` },
        '닫을 때는 맞았어요. 그 뒤에 온 것이 있을 뿐이에요.',
      ),
      lookUp(
        '모자란 돈의 합 (원)',
        'short.txt',
        [sum(off.map((c) => total(c.day) - c.won))],
        { sql: `SELECT sum(won) FROM (${DIFF}) d` },
        '버렸다면 이만큼이 장부에 없는 돈이 됐어요.',
      ),
      lookUp(
        '며칠을 기다리면 (온 날 - 판 날) 모든 판매의 95% 이상이 들어오나 (가장 작은 날 수)',
        'wait.txt',
        [WAIT],
        { sql: RATIO },
        '100% 를 기다리면 보고서가 일주일 뒤에 나와요. 95% 에서 닫고 나머지는 조정으로 받아요.',
      ),
      {
        label: "틀린 날마다 black_late_adjust 에 모자란 만큼 한 줄 (why 는 'late'). black_late_closed 는 그대로",
        hint: `\`INSERT INTO black_late_adjust SELECT day, won, 'late' FROM (${DIFF}) d\``,
        check: [
          {
            sql: 'SELECT day::text, sum(won)::text, min(why) FROM black_late_adjust GROUP BY day ORDER BY black_late_adjust.day',
            rows: off.map((c) => [String(c.day), String(total(c.day) - c.won), 'late']),
          },
          { sql: 'SELECT sum(won)::text FROM black_late_closed', rows: [[String(sum(closed.map((c) => c.won)))]] },
        ],
        solve: [sql(`INSERT INTO black_late_adjust SELECT day, won, 'late' FROM (${DIFF}) d`)],
        note: '이미 보고한 숫자를 몰래 고치면, 아무도 어떤 숫자도 안 믿게 돼요.',
      },
      {
        label: 'black_late_true 뷰 (day, won): 닫은 것 + 조정',
        hint: '`CREATE VIEW black_late_true AS SELECT day, sum(won) AS won FROM (SELECT day, won FROM black_late_closed UNION ALL SELECT day, won FROM black_late_adjust) x GROUP BY day`. `UNION` 은 같은 줄을 지우니 `UNION ALL` 이에요.',
        check: [
          {
            sql: 'SELECT day::text, won::text FROM black_late_true ORDER BY black_late_true.day',
            rows: closed.map((c) => [String(c.day), String(total(c.day))]),
          },
        ],
        solve: [
          sql(
            'CREATE VIEW black_late_true AS SELECT day, sum(won) AS won FROM (SELECT day, won FROM black_late_closed UNION ALL SELECT day, won FROM black_late_adjust) x GROUP BY day',
          ),
          sql('SELECT * FROM black_late_true ORDER BY day'),
        ],
        note: '"그때 뭐라고 보고했나" 와 "지금 진짜는 얼마인가" 에 둘 다 답할 수 있어요.',
      },
      fixCode(
        '⟦기다렸다 닫고, 늦은 것은 조정으로¦이미 닫은 날의 매출이 나중에 또 바뀐다⟧',
        'close.py',
        'test_close.py',
        BUG,
        FIX,
        '열린 날 dict 와 닫힌 날 set 을 둬요. 하나 올 때마다 먼저 `날 + wait < 온 날` 인 열린 날들을 이른 것부터 닫고, 그다음 그 하나를 열린 날에 더하거나 adjust 로 내보내요. 끝에 now 로 한 번 더 닫아요.',
        '이 "여기까지는 다 왔다고 치자" 는 선을 워터마크라고 불러요.',
      ),
      saveWork(
        ['close.py', 'test_close.py'],
        'fix: 늦게 온 매출은 조정으로',
        '보고한 숫자가 밤사이에 바뀌는 일이 없어졌어요.',
      ),
    ],
  }
})

// ── 2. 열쇠 바꾸는 날 ──

export const keyDay = job((pick) => {
  const OLD = pick('k3', 'k5', 'k7', 'k2')
  const NEW = pick('k4', 'k6', 'k8', 'k3')
  const apps = pick(
    ['web', 'mobile', 'admin', 'batch', 'partner'],
    ['shop', 'kiosk', 'report', 'mailer', 'partner'],
    ['front', 'tablet', 'console', 'crawler', 'vendor'],
    ['store', 'watch', 'ops', 'export', 'vendor'],
  )
  const step = pick(3, 7, 11, 13)
  /** Which key each app signs with now: two never moved; one more moved half way. */
  const stay = pick([3, 4], [1, 3], [2, 4], [0, 3])
  const half = pick(1, 2, 0, 1)
  const log = range(70).map((i) => {
    const a = (i * step + (i >> 3)) % 5
    const old = stay.includes(a) || (a === half && i < 40)
    return `${two(8 + Math.floor(i / 7))}:${two((i % 7) * 8)} app=${apps[a]} kid=${old ? OLD : NEW} ok`
  })
  const oldLines = log.filter((l) => l.includes(`kid=${OLD}`))
  const NOW = pick(1000, 5000, 9000, 3000)
  const BUG = `    token = f'{kid}.{user}'
    return token + '.' + mac(secrets[ring['current']], token) == given
`
  const FIX = `    parts = given.split('.')
    if len(parts) != 3:
        return None
    kid, user, sig = parts
    alive = kid == ring['current'] or now < ring['retiring'].get(kid, 0)
    if not alive or kid not in secrets:
        return None
    return user if hmac.compare_digest(mac(secrets[kid], f'{kid}.{user}'), sig) else None
`
  const TURN_BUG = `    return {'current': new, 'retiring': {}}
`
  const TURN_FIX = `    if new == ring['current']:
        return ring
    retiring = {k: t for k, t in ring['retiring'].items() if t > now and k != new}
    retiring[ring['current']] = now + keep
    return {'current': new, 'retiring': retiring}
`
  return {
    id: 'black-key-day',
    title: '열쇠를 바꾸는 날',
    summary:
      '서명 열쇠가 퇴사자 노트북에 남아 있어 바꿔야 한다. 한 번에 바꾸면 로그인한 모두가 튕기고, 옛 열쇠를 쓰는 앱이 멈춘다. ⟦두 열쇠를 함께 받는 기간을 두고, 누가 아직 옛것을 쓰는지 세어 가며 닫는다.¦아무도 튕기지 않게 바꾼다.⟧',
    rank: 'senior',
    skill: '보안 · Python · Linux',
    chapter: 'security-login',
    culture: '열쇠는 새것을 먼저 받게 하고, 옛것은 아무도 안 쓸 때 닫는다',
    names: ['keys.py', 'ring.json'],
    order: '열쇠 샜다며? 지금 당장 바꿔. 그냥 새 걸로 갈아 끼우면 되잖아. 튕기는 손님은 다시 로그인하라고 해.',
    advice:
      '한 번에 갈아 끼우면 손님도, 우리 앱도 다 멈춰요. 순서가 있어요: 새 열쇠를 "받을 수 있게" 하고, 새 열쇠로 "만들게" 하고, 옛 열쇠를 쓰는 곳이 0 이 되면 닫아요. 정해 둔 끝나는 시각도 있어야 해요.',
    done: [
      '열쇠를 바꿨는데 전화가 한 통도 안 와. 안 바꾼 거 아냐?',
      '아무도 몰랐다면 잘한 거예요. 다음엔 열쇠가 새지 않아도 석 달마다 해요.',
    ],
    files: {
      ...ANSWERS,
      'auth.log': log.join('\n') + '\n',
      'test_verify.py': `"""keys.py 의 verify 테스트. 실행: python3 test_verify.py (테스트는 고치지 마세요)"""
from keys import sign, verify

secrets = {'a': 'one', 'b': 'two', 'c': 'three'}
old = sign({'current': 'a', 'retiring': {}}, secrets, 'u1')
ring = {'current': 'b', 'retiring': {'a': 150}}
assert verify({'current': 'a', 'retiring': {}}, secrets, old, 0) == 'u1'
assert verify(ring, secrets, sign(ring, secrets, 'u2'), 999) == 'u2'
assert verify(ring, secrets, old, 149) == 'u1', '옛것도 한동안 받아요'
assert verify(ring, secrets, old, 150) is None, '정한 시각부터는 안 받아요'
assert verify(ring, secrets, old[:-1] + ('0' if old[-1] != '0' else '1'), 0) is None
assert verify(ring, secrets, 'b.u2.' + old.split('.')[2], 0) is None, '이름만 바꾼 토큰'
for bad in ('', 'a', 'a.u1', 'z.u1.abc', 'a.u1.x.y', 'c.u1.abc'):
    assert verify(ring, secrets, bad, 0) is None, bad
print('OK — verify')
`,
      'test_keys.py': `"""keys.py 의 turn 테스트. 실행: python3 test_keys.py (테스트는 고치지 마세요)"""
from keys import sign, turn

secrets = {'a': 'one', 'b': 'two', 'c': 'three'}
ring = {'current': 'a', 'retiring': {}}
two = turn(ring, 'b', 100, 50)
assert two == {'current': 'b', 'retiring': {'a': 150}}, two
assert ring == {'current': 'a', 'retiring': {}}, '받은 것을 고치지 마세요 (되돌릴 수 있게)'
assert sign(two, secrets, 'u1').startswith('b.'), '만드는 것은 새 열쇠로만'
assert turn(two, 'b', 120, 50) == two, '같은 명령을 두 번 해도 그대로 (끝나는 시각이 안 늘어나요)'
three = turn(two, 'c', 160, 50)
assert three == {'current': 'c', 'retiring': {'b': 210}}, '이미 끝난 열쇠는 치워요'
print('OK — keys')
`,
    },
    setup: [
      repo('feat: 서명', {
        'keys.py': `"""서명 열쇠 돌리기. 열쇠의 값은 환경 변수에만 있고, ring.json 에는 이름만 있어요.

실행: python3 keys.py turn <새 열쇠 이름> <지금> <옛것을 받아 줄 초>  (새 ring.json 을 보여 줘요)
"""
import hashlib
import hmac
import json
import sys


def mac(secret, text):
    return hmac.new(secret.encode(), text.encode(), hashlib.sha256).hexdigest()


def sign(ring, secrets, user):
    kid = ring['current']
    return f'{kid}.{user}.' + mac(secrets[kid], f'{kid}.{user}')


def verify(ring, secrets, given, now):
    """맞으면 user, 아니면 None. 지금 열쇠와, 아직 끝나지 않은 (now < 끝나는 시각) 옛 열쇠를 받아요."""
    kid, user = given.split('.')[:2]
${BUG}

def turn(ring, new, now, keep):
    """new 를 지금 열쇠로, 지금 것은 now + keep 까지 받아 주는 옛 열쇠로. 끝난 옛 열쇠는 치워요. 두 번 해도 같아요."""
${TURN_BUG}

if __name__ == '__main__' and sys.argv[1:2] == ['turn']:
    with open('ring.json', encoding='utf-8') as f:
        now_ring = json.load(f)
    print(json.dumps(turn(now_ring, sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))))
`,
        'ring.json': `{"current": "${OLD}", "retiring": {}}\n`,
      }),
    ],
    steps: [
      {
        label: `시험으로 새 열쇠 (${NEW}) 를 켜 본 날의 auth.log 에서, 옛 열쇠 (${OLD}) 로 온 요청 수 → answers/old.txt`,
        hint: `\`grep -c kid=${OLD} auth.log\``,
        check: [{ answer: String(oldLines.length), file: 'answers/old.txt' }],
        solve: [sh(`grep -c kid=${OLD} auth.log > answers/old.txt`)],
        note: '바로 갈아 끼웠다면 이만큼이 그대로 실패예요.',
      },
      {
        label: `마지막 두 시간 (16 · 17시) 에도 옛 열쇠를 쓰는 앱 → answers/apps.txt (한 줄에 하나)`,
        hint: `\`grep kid=${OLD} auth.log | grep -E '^1[67]:' | cut -d' ' -f2 | sort -u\` 로 앱을 봐요. \`app=\` 은 빼고 적어요.`,
        check: [
          {
            lines: {
              file: 'answers/apps.txt',
              equals: [
                ...new Set(oldLines.filter((l) => /^1[67]:/.test(l)).map((l) => l.split(' ')[1]!.slice(4))),
              ].sort(),
            },
          },
        ],
        solve: [
          sh(`grep kid=${OLD} auth.log | grep -E '^1[67]:' | cut -d' ' -f2 | sort -u | cut -d= -f2 > answers/apps.txt`),
          sh('cat answers/apps.txt'),
        ],
        note: `${josa(apps[half]!, '은', '는')} 오후에 새것으로 옮겨 갔어요. 하루 전체로 세면 이미 옮긴 앱까지 잡혀요.`,
      },
      {
        label:
          'keys.py 의 verify 고치기: ⟦토큰에 적힌 이름의 열쇠로, 살아 있는 열쇠만, 이상한 토큰은 None¦열쇠를 바꾸면 로그인한 모두가 튕긴다⟧ (test_verify.py)',
        hint: '`split` 한 조각이 셋이 아니면 None. 지금 열쇠이거나 `now < 끝나는 시각` 일 때만 살아 있어요. 비교는 `hmac.compare_digest`. 조각을 셋으로 받고, 먼저 있던 `kid, user = …` 줄은 지워요. 고친 뒤 `python3 test_verify.py`',
        check: [{ pythonPass: 'test_verify.py' }, { file: 'keys.py', contains: 'compare_digest' }],
        solve: [edit('keys.py', "    kid, user = given.split('.')[:2]\n" + BUG, FIX), sh('python3 test_verify.py')],
        note: '`==` 는 앞에서부터 틀린 곳에서 멈춰서, 걸린 시간으로 한 글자씩 맞혀 볼 수 있어요.',
      },
      fixCode(
        '⟦열쇠를 돌릴 때 옛 열쇠에 끝나는 시각 남기기¦새 열쇠를 켜는 순간 옛 열쇠가 사라진다⟧',
        'keys.py',
        'test_keys.py',
        TURN_BUG,
        TURN_FIX,
        '이미 new 가 지금 열쇠면 그대로 돌려줘요. 아니면 끝난 옛것을 빼고, 지금 열쇠를 `now + keep` 과 함께 retiring 에 넣은 새 dict 를 돌려줘요.',
        '끝나는 시각이 없는 "잠깐만 함께" 는 몇 년을 가요.',
      ),
      {
        label: `새 열쇠 ${NEW} 로 돌리기 (지금 ${NOW}, 옛것은 7200초 더): 나온 것을 ring.json 에`,
        hint: `바로 \`> ring.json\` 하면 읽기 전에 비워져요. \`python3 keys.py turn ${NEW} ${NOW} 7200 > new.json\` 다음 \`mv new.json ring.json\``,
        check: [
          { file: 'ring.json', contains: `"current": "${NEW}"` },
          { file: 'ring.json', contains: `"${OLD}": ${NOW + 7200}` },
        ],
        solve: [
          sh(`python3 keys.py turn ${NEW} ${NOW} 7200 > new.json`),
          sh('mv new.json ring.json'),
          sh('cat ring.json'),
        ],
        note: '두 시간이면 로그인한 손님들의 토큰이 저절로 새것으로 바뀌어요.',
      },
      writeDoc(
        'ROTATE.md: 다음 사람이 따라 할 순서 "1. " ~ "4. " (받게 하기 · 만들게 하기 · 세기 · 닫기)',
        'ROTATE.md',
        [
          '1. 새 열쇠를 모든 서버가 받게 해요 (아직 만들지는 않아요)',
          '2. 새 열쇠로 만들게 바꿔요. 옛것도 함께 받아요',
          `3. 옛 열쇠로 오는 요청을 세요. 남은 앱 담당자에게 알려요`,
          '4. 0 이 되면 닫고 열쇠 값을 지워요. 닫은 시각을 적어요',
        ],
        ['1. ', '2. ', '3. ', '4. ', '받게', '세'],
        '서버가 여러 대라, 만들기를 먼저 켜면 아직 새 열쇠를 모르는 서버가 거절해요.',
        '1과 2를 바꾸면 배포하는 5분 동안 절반이 튕겨요.',
      ),
      saveWork(
        ['keys.py', 'test_verify.py', 'test_keys.py', 'ring.json', 'ROTATE.md'],
        'feat: 겹쳐서 바꾸는 열쇠',
        '저장소에는 열쇠의 이름만 있고 값은 없어요.',
      ),
    ],
  }
})

// ── 3. 5%만 먼저 ──

export const canary = job((pick) => {
  const paths = pick(
    ['/cart', '/pay', '/search', '/my'],
    ['/order', '/coupon', '/home', '/point'],
    ['/login', '/refund', '/list', '/review'],
    ['/gift', '/join', '/rank', '/mail'],
  )
  const bad = pick(1, 3, 0, 2)
  const step = pick(7, 11, 13, 17)
  const reqs = range(240).map((i) => {
    const fresh = i % 6 === 5
    const path = (i * step + (i >> 2)) % 4
    const fail = fresh ? path === bad && i % 4 !== 0 : (i * step) % 23 === 0
    return {
      id: i + 1,
      user: 500 + ((i * step) % 61),
      ver: fresh ? 'new' : 'old',
      path: paths[path]!,
      status: fail ? 500 : 200,
    }
  })
  const of = (v: string) => reqs.filter((r) => r.ver === v)
  const errors = (v: string) => of(v).filter((r) => r.status === 500).length
  const pct = (v: string) => Math.floor((errors(v) * 100) / of(v).length)
  const hurt = [
    ...new Set(
      of('new')
        .filter((r) => r.status === 500)
        .map((r) => r.user),
    ),
  ].sort((a, b) => a - b)
  const FLAG = pick('new_cart', 'fast_order', 'login_v2', 'gift_box')
  const SETUP = `DROP TABLE IF EXISTS black_canary_req, black_canary_flag;
CREATE TABLE black_canary_req (id int PRIMARY KEY, user_id int NOT NULL, ver text NOT NULL, path text NOT NULL, status int NOT NULL);
INSERT INTO black_canary_req VALUES ${values(reqs.map((r) => [r.id, r.user, r.ver, r.path, r.status]))};
CREATE TABLE black_canary_flag (name text PRIMARY KEY, percent int NOT NULL CHECK (percent BETWEEN 0 AND 100), why text NOT NULL DEFAULT '');
INSERT INTO black_canary_flag VALUES ('${FLAG}', 5, ''), ('dark_mode', 50, '');`
  const BUG = `    return random.random() * 100 < percent
`
  const FIX = `    if user in always:
        return True
    n = int(hashlib.sha256(f'{flag}:{user}'.encode()).hexdigest(), 16) % 10000
    return n < percent * 100
`
  const JUDGE_BUG = `    return 'go' if new['bad'] <= old['bad'] else 'back'
`
  const JUDGE_FIX = `    if new['bad'] >= 5 and new['bad'] * old['all'] > 2 * old['bad'] * new['all']:
        return 'back'
    if new['all'] < 200:
        return 'wait'
    return 'go'
`
  return {
    id: 'black-canary',
    title: '5% 에게만 먼저',
    summary:
      '새 판을 일부에게만 켰는데, 누구에게 켜졌는지가 새로 고칠 때마다 바뀌고, 에러 "개수" 가 적다며 모두에게 켜려고 한다. ⟦비율로 다시 재고, 멈추고, 사람마다 늘 같은 쪽을 보게 고친다.¦정말 켜도 되는지 재고, 바로잡는다.⟧',
    rank: 'senior',
    skill: '점진 배포 · SQL · Python',
    chapter: 'cloud-governance',
    culture: '조금에게 먼저, 개수가 아니라 비율로 본다',
    names: ['flag.py', 'black_canary_flag'],
    order: `새 판 에러가 ${errors('new')}개, 옛날 판이 ${errors('old')}개? 비슷하네! 100% 로 켜. 오늘 발표해야 돼.`,
    advice:
      '새 판은 요청이 다섯 배나 적어요. 개수로 견주면 언제나 새 판이 좋아 보여요. 비율로, 화면마다 나눠 보세요. 그리고 켜고 끄는 걸 주사위로 정하면 한 사람이 두 판을 왔다 갔다 해요.',
    done: [
      '발표는… 다음 주로. 100% 로 켰으면 발표하다가 에러 화면이 떴겠네.',
      '피해가 5% 에서 멈췄어요. 이러려고 조금만 켜는 거예요.',
    ],
    files: {
      ...ANSWERS,
      'test_on.py': `"""flag.py 테스트. 실행: python3 test_on.py (테스트는 고치지 마세요)"""
from flag import is_on

users = range(4000)
five = {u for u in users if is_on('x', u, 5)}
assert five == {u for u in users if is_on('x', u, 5)}, '같은 사람은 언제나 같은 쪽'
assert 130 < len(five) < 270, ('5% 근처여야 해요', len(five))
twenty = {u for u in users if is_on('x', u, 20)}
assert five <= twenty, '비율을 올릴 때 켜져 있던 사람이 꺼지면 안 돼요'
other = {u for u in users if is_on('y', u, 5)}
assert len(five & other) < 40, '기능마다 다른 사람이 먼저 겪어야 공평해요'
assert not any(is_on('x', u, 0) for u in users) and all(is_on('x', u, 100) for u in users)
assert is_on('x', 7, 0, {7}) is True, '우리 직원은 0% 일 때도 먼저 봐요'
print('OK — on')
`,
      'test_judge.py': `"""flag.py 의 judge 테스트. 실행: python3 test_judge.py (테스트는 고치지 마세요)"""
from flag import judge


def n(all_, bad):
    return {'all': all_, 'bad': bad}


assert judge(n(4000, 40), n(200, 2)) == 'go'
assert judge(n(4000, 40), n(200, 5)) == 'back', '1% 대 2.5%'
assert judge(n(4000, 40), n(200, 4)) == 'go', '다섯 개도 안 되면 우연일 수 있어요'
assert judge(n(4000, 40), n(199, 1)) == 'wait', '아직 200개가 안 됐어요'
assert judge(n(4000, 40), n(30, 6)) == 'back', '너무 나쁘면 200개를 기다리지 않아요'
assert judge(n(4000, 0), n(300, 5)) == 'back', '옛것이 0 이어도 나눗셈 에러가 나면 안 돼요'
print('OK — judge')
`,
    },
    setup: [
      repo('feat: 일부에게만', {
        'flag.py': `"""일부에게만 켜기."""
import hashlib
import random


def is_on(flag, user, percent, always=()):
    """이 사람에게 켜나요? always 에 있으면 늘 True.

    - 같은 사람은 언제나 같은 답. percent 를 올리면 켜진 사람은 그대로 있고 더 늘기만 해요.
    - flag 가 다르면 뽑히는 사람도 달라요. 파이썬의 hash() 는 켤 때마다 달라져서 못 써요.
    """
${BUG}

def judge(old, new):
    """old · new: {'all': 요청, 'bad': 에러}. 'go' · 'wait' · 'back'.

    - 새것의 에러가 5개 이상이고 비율이 옛것의 두 배를 넘으면 'back' (얼마나 모였든).
    - 아니면, 새것의 요청이 200개보다 적으면 'wait', 그 밖에는 'go'.
    """
${JUDGE_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '옛 판 (old) 과 새 판 (new) 의 에러 (500) 비율 %, 소수점 버림. 첫 줄 old, 둘째 줄 new',
        'rate.txt',
        [`old ${pct('old')}`, `new ${pct('new')}`],
        {
          sql: 'SELECT ver, count(*) FILTER (WHERE status = 500) * 100 / count(*) AS pct FROM black_canary_req GROUP BY ver ORDER BY ver DESC',
          hint: '`SELECT ver, count(*) FILTER (WHERE status = 500) * 100 / count(*) AS pct FROM black_canary_req GROUP BY ver ORDER BY ver DESC`. 답은 `old 3` 처럼 이름과 숫자예요.',
        },
        '개수는 비슷했지만 비율은 전혀 달라요.',
      ),
      lookUp(
        '새 판에서 에러가 나는 화면 (path)',
        'path.txt',
        [paths[bad]!],
        { sql: "SELECT path, count(*) FROM black_canary_req WHERE ver = 'new' AND status = 500 GROUP BY path" },
        '한 화면에서만 나요. 전체 비율만 보면 이 화면의 사람들은 거의 다 실패한다는 걸 몰라요.',
      ),
      {
        label: `black_canary_flag 에서 ${FLAG} 만 0% 로, why 에 그 화면 이름을 넣어 까닭 적기`,
        hint: `\`UPDATE black_canary_flag SET percent = 0, why = '${paths[bad]} 500' WHERE name = '${FLAG}'\``,
        check: [
          {
            sql: `SELECT name, percent::text, (why LIKE '%${paths[bad]}%')::text FROM black_canary_flag ORDER BY name`,
            rows: [
              ['dark_mode', '50', 'false'],
              [FLAG, '0', 'true'],
            ].sort((a, b) => a[0]!.localeCompare(b[0]!)),
          },
        ],
        solve: [sql(`UPDATE black_canary_flag SET percent = 0, why = '${paths[bad]} 500' WHERE name = '${FLAG}'`)],
        note: '새로 배포하지 않고 표의 숫자 하나로 껐어요. 까닭을 안 적으면 누군가 내일 다시 켜요.',
      },
      lookUp(
        '새 판에서 에러를 본 사람 (user_id, 한 번씩)',
        'hurt.txt',
        hurt,
        { sql: "SELECT DISTINCT user_id FROM black_canary_req WHERE ver = 'new' AND status = 500 ORDER BY 1" },
        '이 사람들에게만 사과하면 돼요. 100% 였다면 모두였어요.',
      ),
      fixCode(
        '⟦사람마다 늘 같은 쪽¦새로 고칠 때마다 판이 바뀐다⟧',
        'flag.py',
        'test_on.py',
        BUG,
        FIX,
        '기능 이름과 사람을 붙여 sha256 으로 0 ~ 9999 사이 숫자를 만들고 `percent * 100` 보다 작으면 켜요.',
        '숫자가 사람마다 정해져 있으니, 비율을 올리면 선만 움직여요.',
      ),
      fixCode(
        '⟦비율로 판단하기¦5% 에게만 켠 새 판이 늘 이긴다⟧',
        'flag.py',
        'test_judge.py',
        JUDGE_BUG,
        JUDGE_FIX,
        "나눗셈 대신 곱셈으로 견줘요: `new['bad'] * old['all'] > 2 * old['bad'] * new['all']`. back 을 먼저 보고, 그다음 wait, 끝으로 go.",
        '나쁜 소식은 빨리 믿고, 좋은 소식은 충분히 모일 때까지 기다려요.',
      ),
      saveWork(
        ['flag.py', 'test_on.py', 'test_judge.py'],
        'fix: 사람마다 정해진 쪽, 비율로 판단',
        '다음부터는 새벽 2시에 100% 를 누르는 사람이 없어요.',
      ),
    ],
  }
})

// ── 4. 같은 사람 셋 ──

export const samePerson = job((pick) => {
  const base = pick(10, 40, 70, 90)
  const [n1, n2, n3, n4, n5] = pick(
    ['가온', '나래', '다솜', '라온', '마루'],
    ['바다', '보람', '새봄', '아름', '여울'],
    ['이든', '은별', '하늘', '한별', '푸름'],
    ['도담', '슬기', '미르', '단비', '초롱'],
  )
  const p = (k: number) => `010-${pick(2000, 3000, 4000, 5000) + k}-${pick(1100, 2200, 3300, 4400) + k * 7}`
  const mail = (s: string) => `${s}${base}@mail.test`
  /** [이름, 전화, 이메일]: 0·1·2 are one person only through 1; 3·4 a family phone; 5·6 one; the rest alone. */
  const people: [string, string, string][] = [
    [n1!, p(1), mail('one')],
    [n1!, p(2), ` ${mail('One').toUpperCase()}`],
    [n1!, p(2), mail('uno')],
    [n2!, p(3), mail('two')],
    [n3!, p(3), mail('three')],
    [n4!, p(4), mail('four')],
    [n4!, p(5), `${mail('four')} `],
    [n1!, p(6), mail('five')],
    [n5!, p(7), mail('six')],
  ]
  const order = pick(
    [4, 1, 7, 0, 5, 8, 2, 3, 6],
    [2, 6, 0, 3, 8, 1, 5, 7, 4],
    [6, 3, 1, 8, 2, 4, 0, 5, 7],
    [8, 0, 4, 6, 1, 7, 3, 2, 5],
  )
  const rows = order.map((k, i) => ({ id: base + i, k, points: 100 * (1 + ((k * 7 + base) % 9)) }))
  const team = (k: number) => (k <= 2 ? 0 : k === 5 || k === 6 ? 5 : k)
  const keepOf = (k: number) => Math.min(...rows.filter((r) => team(r.k) === team(k)).map((r) => r.id))
  const lost = rows.filter((r) => keepOf(r.k) !== r.id)
  const SETUP = `DROP TABLE IF EXISTS black_same_member, black_same_map;
CREATE TABLE black_same_member (id int PRIMARY KEY, name text NOT NULL, phone text NOT NULL, email text NOT NULL, points int NOT NULL, merged_into int);
INSERT INTO black_same_member VALUES ${values(rows.map((r) => [r.id, ...people[r.k]!, r.points, null]))};
CREATE TABLE black_same_map (id int PRIMARY KEY, keep int NOT NULL);`
  const MAP = `WITH RECURSIVE link AS (SELECT a.id AS x, b.id AS y FROM black_same_member a JOIN black_same_member b ON lower(trim(a.email)) = lower(trim(b.email)) OR (a.phone = b.phone AND a.name = b.name)), walk AS (SELECT id, id AS root FROM black_same_member UNION SELECT link.y, walk.root FROM walk JOIN link ON link.x = walk.id) INSERT INTO black_same_map SELECT id, min(root) FROM walk GROUP BY id`
  const BUG = `    keep = {}
    for m in members:
        keep.setdefault(m['email'], m['id'])
    return {m['id']: keep[m['email']] for m in members}
`
  const FIX = `    boss = {m['id']: m['id'] for m in members}

    def top(i):
        while boss[i] != i:
            i = boss[i]
        return i

    seen = {}
    for m in members:
        keys = [('phone', m['phone'], m['name'])] if m['phone'] else []
        email = (m['email'] or '').strip().lower()
        if email:
            keys.append(('email', email))
        for key in keys:
            a, b = top(m['id']), top(seen.setdefault(key, m['id']))
            boss[max(a, b)] = min(a, b)
    return {i: top(i) for i in boss}
`
  return {
    id: 'black-same-person',
    title: '같은 사람 셋, 다른 사람 하나',
    summary:
      '회원이 겹쳐 있어 한 사람이 쿠폰을 세 번 받는다. 그런데 전화번호가 같다고 다 같은 사람은 아니다 (가족). ⟦이어진 것까지 따라가 묶고, 포인트를 한 푼도 안 잃고 합친다.¦진짜 같은 사람만 찾아, 포인트를 한 푼도 안 잃고 합친다.⟧',
    rank: 'senior',
    skill: 'SQL · 재귀 · Python',
    chapter: 'algo-graph',
    culture: '합치는 것은 되돌릴 수 있게, 지우지 않고 이어 둔다',
    names: ['same.py', 'black_same_map', 'merged_into'],
    order: '전화번호 같으면 다 같은 사람이지. 나중에 만든 거 싹 지워. 포인트? 나중에 만든 게 잘못이지.',
    advice:
      '번호 하나를 가족이 함께 써요. 그걸 합치면 남의 주문이 보여요. 이메일이 같거나 (대소문자 · 빈칸은 무시), 번호와 이름이 함께 같을 때만요. 그리고 A=B, B=C 면 A=C 예요. 지우지 말고 "누구로 합쳤는지" 를 남기고요.',
    done: [
      '어머니랑 아들을 한 사람으로 합칠 뻔했네. 집에 난리 났겠다.',
      '합친 기록이 남아 있어서, 틀렸으면 그 한 사람만 다시 나누면 돼요.',
    ],
    files: {
      ...ANSWERS,
      'test_same.py': `"""same.py 테스트. 실행: python3 test_same.py (테스트는 고치지 마세요)"""
from same import groups


def m(i, name, phone, email):
    return {'id': i, 'name': name, 'phone': phone, 'email': email}


assert groups([m(1, 'a', '1', 'x@x'), m(2, 'b', '2', ' X@x ')]) == {1: 1, 2: 1}, '이메일은 대소문자와 빈칸을 무시해요'
assert groups([m(1, 'a', '1', 'x'), m(2, 'b', '1', 'y')]) == {1: 1, 2: 2}, '번호만 같으면 가족일 수 있어요'
chain = [m(9, 'a', '1', 'x'), m(5, 'a', '2', 'y'), m(7, 'a', '1', 'y')]
assert groups(chain) == {5: 5, 7: 5, 9: 5}, '9 와 5 는 7 을 거쳐 이어져요. 가장 작은 id 로 모아요'
assert groups([m(1, 'a', '', ''), m(2, 'a', '', ''), m(3, 'a', None, None)]) == {1: 1, 2: 2, 3: 3}, '빈 것끼리는 같은 게 아니에요'
big = [m(i, 'a', str(i // 2), str((i + 1) // 2)) for i in range(400, 0, -1)]
assert set(groups(big).values()) == {1}, '길게 이어져도'
assert groups([]) == {}
print('OK — same')
`,
    },
    setup: [
      repo('feat: 겹친 회원', {
        'same.py': `"""겹친 회원 묶기."""


def groups(members):
    """members: [{'id', 'name', 'phone', 'email'}]. {id: 남길 id} (묶음에서 가장 작은 id).

    - 이메일이 같으면 (앞뒤 빈칸과 대소문자 무시) 같은 사람.
    - 전화번호와 이름이 둘 다 같아도 같은 사람. 번호만 같으면 아니에요.
    - 이어지면 (A=B, B=C) 모두 한 묶음. 빈 값 ('' · None) 은 아무것과도 같지 않아요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '이름이 다른 사람들이 함께 쓰는 전화번호 (합치면 안 되는 것)',
        'family.txt',
        [p(3)],
        { sql: 'SELECT phone FROM black_same_member GROUP BY phone HAVING count(DISTINCT name) > 1' },
        '실장 말대로 지웠다면 한 사람의 계정이 통째로 사라졌어요.',
      ),
      lookUp(
        '앞뒤 빈칸과 대소문자를 무시하면 겹치는 이메일 (다듬어서 소문자로)',
        'emails.txt',
        [mail('four'), mail('one')],
        {
          sql: 'SELECT lower(trim(email)) FROM black_same_member GROUP BY 1 HAVING count(*) > 1 ORDER BY 1',
        },
        '화면에서는 똑같아 보이는데 DB 에게는 다른 글자예요.',
      ),
      fixCode(
        '⟦이어진 것까지 한 묶음으로¦이메일이 조금만 달라도 다른 사람이라고 한다⟧',
        'same.py',
        'test_same.py',
        BUG,
        FIX,
        '저마다 자기가 대표인 것에서 시작해요. 이메일 (다듬은 것) 이나 (번호, 이름) 이 앞에 나온 사람과 같으면 두 대표를 찾아 큰 쪽이 작은 쪽을 가리키게 해요. 빈 값은 열쇠로 쓰지 않아요.',
        '이 방법을 유니온 파인드라고 해요. "친구의 친구" 를 묶을 때 언제나 써요.',
      ),
      {
        label: 'black_same_map 에 모든 회원의 (id, 남길 id) 넣기: same.py 와 같은 규칙, 혼자면 자기 자신',
        hint: `이어진 것을 따라가려면 재귀예요: \`${MAP}\``,
        check: [
          {
            sql: 'SELECT id::text, keep::text FROM black_same_map ORDER BY black_same_map.id',
            rows: rows.map((r) => [String(r.id), String(keepOf(r.k))]),
          },
        ],
        solve: [sql(MAP)],
        note: '`UNION ALL` 이 아니라 `UNION` 이라 이미 가 본 곳에서 멈춰요.',
      },
      {
        label: '합치기: 포인트를 남길 회원에게 모으고, 나머지는 points 0 · merged_into 에 남길 id (지우지 않아요)',
        hint: '한 문장이면 중간에 포인트가 사라질 틈이 없어요. `UPDATE black_same_member m SET points = CASE WHEN x.id = x.keep THEN x.total ELSE 0 END, merged_into = nullif(x.keep, x.id) FROM (SELECT p.id, p.keep, sum(b.points) OVER (PARTITION BY p.keep) AS total FROM black_same_map p JOIN black_same_member b USING (id)) x WHERE x.id = m.id`',
        check: [
          {
            sql: 'SELECT id::text, points::text, merged_into::text FROM black_same_member ORDER BY black_same_member.id',
            rows: rows.map((r) => {
              const keep = keepOf(r.k)
              const all = sum(rows.filter((x) => keepOf(x.k) === keep).map((x) => x.points))
              return [String(r.id), String(r.id === keep ? all : 0), r.id === keep ? null : String(keep)]
            }),
          },
        ],
        solve: [
          sql(
            'UPDATE black_same_member m SET points = CASE WHEN x.id = x.keep THEN x.total ELSE 0 END, merged_into = nullif(x.keep, x.id) FROM (SELECT p.id, p.keep, sum(b.points) OVER (PARTITION BY p.keep) AS total FROM black_same_map p JOIN black_same_member b USING (id)) x WHERE x.id = m.id',
          ),
        ],
        note: `${lost.length}명의 계정이 이어졌고, 포인트의 합은 1점도 안 바뀌었어요.`,
      },
      writeDoc(
        'MERGE.md: "같은 사람: ", "아닌 것: ", "되돌리기: " 세 줄',
        'MERGE.md',
        [
          '같은 사람: 이메일이 같거나, 전화번호와 이름이 함께 같을 때',
          '아닌 것: 번호만 같은 사람. 가족일 수 있어요',
          '되돌리기: merged_into 를 비우고 포인트 기록으로 다시 나눠요',
        ],
        ['같은 사람: ', '아닌 것: ', '되돌리기: '],
        '고객센터가 이 글을 보고 답해요.',
        '합치기는 언젠가 한 번은 틀려요. 되돌리는 길을 먼저 만들어요.',
      ),
      saveWork(
        ['same.py', 'test_same.py', 'MERGE.md'],
        'fix: 이어진 회원까지 묶기',
        '쿠폰이 한 사람에 한 장이 됐어요.',
      ),
    ],
  }
})

export const moreSenior3: Dealt[] = [lateSales, keyDay, canary, samePerson]
