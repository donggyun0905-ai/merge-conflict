import { ANSWER, pad, rand, sum, top } from './kit'
import type { Spec } from './kit'

/**
 * CS 이론 · 시스템 설계 를 손으로: the wiki's two theory books as problems. No stack of their own:
 * each sits with the tool it is met in (a dying process in the Linux ones, a race in the SQL and
 * Python ones). `chapter` is the wiki chapter that teaches it.
 *
 * Diagnoses ask for the cause and the evidence together (a name and a number), so a guess from the
 * list is not enough. The Python ones ship a test that plays the situation out and must pass unchanged.
 */

// ── Linux: read the evidence, name the cause ────────────────────────────────

/** A diagnosis whose answer is one line in answer.txt. */
function find(
  chapter: string,
  level: 2 | 3,
  title: string,
  text: string,
  hint: string,
  files: Record<string, string>,
  command: string,
  answer: string,
): Spec {
  return {
    chapter,
    level,
    title,
    text: `${text} 답은 ${ANSWER} 에 적어 주세요.`,
    hint,
    files,
    check: [{ answer }],
    solve: [{ sh: `${command} > ${ANSWER}` }],
  }
}

const MEMORY = [
  ['1204', 'postgres', 812],
  ['1377', 'api', 640],
  ['2210', 'thumbnail', 5931],
  ['2391', 'nginx', 38],
  ['2502', 'redis-server', 455],
] as const
const DMESG = `[81233.10] thumbnail invoked oom-killer: gfp_mask=0x100cca, order=0
[81233.11] Tasks state (memory values in MB):
[81233.11] pid name rss
${MEMORY.map(([pid, name, mb]) => `[81233.11] ${pid} ${name} ${mb}`).join('\n')}
[81233.12] Out of memory: Killed process 2210 (thumbnail) total-vm:7340032kB
[81233.40] api: request failed: connection to thumbnail refused
[81240.02] systemd: thumbnail.service: Main process exited, code=killed, status=9/KILL
`

const SOCKETS = (() => {
  const r = rand(711)
  const apps = ['api', 'batch', 'chat', 'pay']
  const rows = Array.from({ length: 60 }, (_, i) => {
    const app = i % 5 === 0 ? 'pay' : apps[i % 4]!
    const state =
      app === 'pay' && i % 3 !== 0 ? 'CLOSE-WAIT' : i % 11 === 0 ? 'CLOSE-WAIT' : i % 4 ? 'ESTAB' : 'TIME-WAIT'
    return { state, port: 40000 + r.int(0, 9999), app }
  })
  return rows
})()
const waiting = (app: string) => SOCKETS.filter((s) => s.app === app && s.state === 'CLOSE-WAIT').length
const LEAKER = top(['api', 'batch', 'chat', 'pay'], waiting)

const CERTS = [
  ['pay.example', '2026-04-02'],
  ['map.example', '2026-11-19'],
  ['api.example', '2026-03-28'],
  ['www.example', '2027-01-08'],
  ['chat.example', '2026-05-30'],
  ['admin.example', '2026-03-14'],
] as const
const CERT_LIMIT = '2026-04-10'

/** curl's times are counted from the start, so each step is the difference to the one before. */
const TIMES = [
  ['/map', 12, 31, 74, 1290, 1312],
  ['/bus/7016', 11, 30, 70, 1105, 1121],
  ['/login', 14, 35, 81, 1420, 1433],
  ['/stations', 10, 29, 72, 990, 1240],
] as const
const STEPS = ['dns', 'connect', 'tls', 'wait', 'download']
const stepSum = (i: number) => sum(TIMES.map((t) => Number(t[i + 1]) - (i ? Number(t[i]) : 0)))
const SLOWEST = top([0, 1, 2, 3, 4], stepSum)

/** Lock log: who holds what and who waits. Only 배차 · 정산 wait for each other; 알림 just queues. */
const LOCKS = `10:02:01 정산 LOCK rides
10:02:01 알림 LOCK messages
10:02:02 배차 LOCK drivers
10:02:02 알림 UNLOCK messages
10:02:03 정산 WAIT drivers
10:02:03 통계 LOCK reports
10:02:04 배차 WAIT rides
10:02:05 알림 WAIT reports
10:02:06 통계 UNLOCK reports
10:02:06 알림 LOCK reports
10:02:33 정산 WAIT drivers
10:02:34 배차 WAIT rides
`

const CALLS = (() => {
  const r = rand(4242)
  return Array.from({ length: 48 }, (_, i) => {
    const to = ['map', 'pay', 'sms', 'weather'][i % 4]!
    const ms = to === 'pay' ? 29000 + r.int(0, 1000) : to === 'map' ? 60 + r.int(0, 90) : 20 + r.int(0, 400)
    return { at: `12:0${Math.floor(i / 12)}:${pad((i * 5) % 60)}`, to, ms, status: to === 'pay' ? 504 : 200 }
  })
})()
const held = (to: string) => sum(CALLS.filter((c) => c.to === to).map((c) => c.ms))
const HOLDER = top(['map', 'pay', 'sms', 'weather'], held)

/** An event loop should tick every 100 ms; the gap shows who held it. */
const LOOP = (() => {
  const out: string[] = []
  let t = 0
  const run = ['bus', 'weather', 'bus', 'report', 'login', 'bus', 'report', 'weather', 'login', 'bus']
  for (const name of run) {
    out.push(`${t} start ${name}`)
    t += name === 'report' ? 2350 : 4
    out.push(`${t} await ${name}`)
    t += 100
    out.push(`${t} tick`)
  }
  return out.join('\n') + '\n'
})()

const THREADS = (() => {
  const count = { api: 24, batch: 6, chat: 412, nginx: 5 }
  const pid = { api: 811, batch: 902, chat: 1033, nginx: 640 }
  const rows = Object.entries(count).flatMap(([name, n]) =>
    Array.from({ length: n }, (_, i) => `${pid[name as 'api']} ${pid[name as 'api'] * 10 + i} ${name}`),
  )
  return { text: `PID TID NAME\n${rows.join('\n')}\n`, answer: `${pid.chat} ${count.chat}` }
})()

export const linuxTheory: Spec[] = [
  find(
    'cs-memory',
    2,
    '갑자기 사라진 프로세스',
    'dmesg.txt 는 서버의 커널 기록이에요. 메모리가 모자라 커널이 죽인 프로세스의 이름과, 그때 쓰던 메모리(MB)를 "이름 숫자" 한 줄로 적어 주세요.',
    'Killed process 줄에서 이름을 찾고, 위의 표에서 그 이름의 rss 를 봐요. grep 이름 dmesg.txt',
    { 'dmesg.txt': DMESG },
    `grep ' 2210 thumbnail ' dmesg.txt | awk '{print $3, $4}'`,
    'thumbnail 5931',
  ),
  find(
    'cs-tcp',
    3,
    '연결을 안 닫는 프로그램',
    'CLOSE-WAIT 은 상대는 끊었는데 우리 프로그램이 아직 닫지 않은 연결이에요. sockets.txt (상태 포트 프로그램) 에서 CLOSE-WAIT 이 가장 많은 프로그램과 그 수를 "이름 숫자" 한 줄로 적어 주세요.',
    "grep CLOSE-WAIT 으로 거르고 awk '{print $3}' | sort | uniq -c | sort -rn",
    { 'sockets.txt': SOCKETS.map((s) => `${s.state} ${s.port} ${s.app}`).join('\n') + '\n' },
    `grep CLOSE-WAIT sockets.txt | awk '{print $3}' | sort | uniq -c | sort -rn | head -1 | awk '{print $2, $1}'`,
    `${LEAKER} ${waiting(LEAKER)}`,
  ),
  {
    chapter: 'cs-https',
    level: 2,
    title: '곧 끝나는 인증서',
    text: `certs.csv 에서 끝나는 날이 ${CERT_LIMIT} 이전인 도메인을 모두 골라 renew.txt 에 한 줄에 하나씩 적어 주세요.`,
    hint: `날짜가 연-월-일 순서라 글자로 비교해도 맞아요. awk -F, '$2 < "${CERT_LIMIT}" {print $1}'`,
    files: { 'certs.csv': CERTS.map((c) => c.join(',')).join('\n') + '\n' },
    check: [{ lines: { file: 'renew.txt', equals: CERTS.filter((c) => c[1] < CERT_LIMIT).map((c) => c[0]) } }],
    solve: [{ sh: `awk -F, '$2 < "${CERT_LIMIT}" {print $1}' certs.csv > renew.txt` }],
  },
  {
    ...find(
      'cs-url',
      3,
      '어느 걸음이 느릴까',
      `times.txt 는 요청마다 curl 로 잰 시간(ms)이에요. 열은 주소, ${STEPS.join(', ')} 이고 모두 "시작부터 그 걸음이 끝날 때까지" 예요. 네 요청을 합쳐 가장 오래 걸린 걸음의 이름을 적어 주세요.`,
      '한 걸음에 걸린 시간은 앞 걸음을 빼야 나와요. 예: wait 는 wait - tls. awk 로 열끼리 빼서 더해 보세요.',
      { 'times.txt': `url ${STEPS.join(' ')}\n${TIMES.map((t) => t.join(' ')).join('\n')}\n` },
      '',
      STEPS[SLOWEST]!,
    ),
    solve: [
      { sh: `awk 'NR > 1 {a+=$2; b+=$3-$2; c+=$4-$3; d+=$5-$4; e+=$6-$5} END {print a, b, c, d, e}' times.txt` },
      { sh: `echo ${STEPS[SLOWEST]} > ${ANSWER}` },
    ],
  },
  {
    chapter: 'cs-race',
    level: 3,
    title: '서로 기다리는 둘',
    text: 'locks.log 에서 서로 상대가 잡은 락을 기다리며 멈춘 두 작업(교착)을 찾아 deadlock.txt 에 한 줄에 하나씩 적어 주세요. 잠깐 기다렸다가 받은 작업은 아니에요.',
    hint: 'WAIT 줄마다 그 표를 누가 LOCK 했는지 찾아요. 그 작업도 WAIT 중이고, 기다리는 표를 내가 잡고 있으면 교착이에요.',
    files: { 'locks.log': LOCKS },
    check: [{ lines: { file: 'deadlock.txt', equals: ['정산', '배차'] } }],
    solve: [{ sh: 'echo 정산 > deadlock.txt' }, { sh: 'echo 배차 >> deadlock.txt' }],
  },
  find(
    'design-failure',
    3,
    '로그인까지 멈춘 까닭',
    '점심에 로그인이 멈췄어요. 로그인 코드는 멀쩡해요. calls.log (시각 부른곳 걸린ms 상태) 에서 스레드를 가장 오래 붙잡은 바깥 서비스와 그 시간의 합(ms)을 "이름 숫자" 한 줄로 적어 주세요.',
    "awk '{s[$2]+=$3} END {for (k in s) print k, s[k]}' 로 서비스마다 더해요.",
    { 'calls.log': CALLS.map((c) => `${c.at} ${c.to} ${c.ms} ${c.status}`).join('\n') + '\n' },
    `awk '{s[$2]+=$3} END {for (k in s) print k, s[k]}' calls.log | sort -k2 -rn | head -1`,
    `${HOLDER} ${held(HOLDER)}`,
  ),
  find(
    'cs-io',
    3,
    '이벤트 루프를 붙잡은 함수',
    'loop.log 는 이벤트 루프의 기록이에요 (시각ms 일 이름). start 와 await 사이에는 다른 요청이 모두 멈춰요. 그 사이가 1000ms 를 넘는 함수와 한 번에 붙잡은 시간(ms)을 "이름 숫자" 한 줄로 적어 주세요.',
    'await 의 시각에서 바로 앞 start 의 시각을 빼요.',
    { 'loop.log': LOOP },
    `awk '$2 == "start" {s=$1} $2 == "await" && $1 - s > 1000 {print $3, $1 - s}' loop.log | tail -1`,
    'report 2350',
  ),
  find(
    'cs-process',
    2,
    '스레드가 계속 늘어요',
    'threads.txt 는 지금 도는 스레드 목록이에요 (PID TID NAME). 스레드가 가장 많은 프로세스의 PID 와 스레드 수를 "PID 숫자" 한 줄로 적어 주세요.',
    "awk '{print $1}' 로 PID 만 뽑아 sort | uniq -c | sort -rn",
    { 'threads.txt': THREADS.text },
    `awk '{print $1}' threads.txt | sort | uniq -c | sort -rn | head -1 | awk '{print $2, $1}'`,
    THREADS.answer,
  ),
]

// ── Python: play the situation out ──────────────────────────────────────────

const TEST = 'test_solution.py'

/** Repair or fill in solution.py until the test, which acts the situation out, passes. */
function code(
  chapter: string,
  level: 2 | 3,
  title: string,
  text: string,
  hint: string,
  before: string,
  tests: string,
  find: string,
  replace: string,
): Spec {
  return {
    chapter,
    level,
    title,
    text: `${text} solution.py 를 고쳐서 python3 ${TEST} 를 통과시켜 주세요 (테스트 파일은 고치지 않아요).`,
    hint,
    files: { 'solution.py': before, [TEST]: `${tests}print('통과')\n` },
    check: [{ pythonPass: TEST }],
    solve: [{ edit: { file: 'solution.py', find, replace } }, { sh: `python3 ${TEST}` }],
  }
}

export const pythonTheory: Spec[] = [
  code(
    'design-estimate',
    2,
    '몇 대가 필요할까',
    '하루 요청 수로 몰릴 때의 초당 요청과 서버 수를 어림해요. 하루는 10만 초로 보고, 서버는 한 대가 죽어도 버티게 한 대 더 둬요. 지금 코드는 평균만 보고 여유도 없어요.',
    '몰릴 때 = 평균 × peak. 서버 수는 올림(math.ceil) 하고 1을 더해요.',
    `import math

DAY = 100_000  # 하루를 어림한 초


def peak_rps(per_day, peak):
    """몰릴 때 초당 요청. peak 는 평균의 몇 배인지."""
    return per_day / DAY


def servers(per_day, peak, one_server):
    """한 대가 초당 one_server 번을 받을 때 필요한 대수 (여유 한 대 포함)."""
    return int(peak_rps(per_day, peak) / one_server)
`,
    `from solution import peak_rps, servers

assert peak_rps(20_000_000, 5) == 1000, '하루 2천만 번, 5배로 몰리면 초당 1,000번이에요'
assert servers(20_000_000, 5, 300) == 5, '1,000 / 300 은 올려서 4대, 여유 한 대를 더해 5대예요'
assert servers(1_000_000, 3, 500) == 2, '아무리 작아도 한 대가 죽을 때를 위해 2대예요'
`,
    `    return per_day / DAY


def servers(per_day, peak, one_server):
    """한 대가 초당 one_server 번을 받을 때 필요한 대수 (여유 한 대 포함)."""
    return int(peak_rps(per_day, peak) / one_server)
`,
    `    return per_day / DAY * peak


def servers(per_day, peak, one_server):
    """한 대가 초당 one_server 번을 받을 때 필요한 대수 (여유 한 대 포함)."""
    return math.ceil(peak_rps(per_day, peak) / one_server) + 1
`,
  ),
  code(
    'cs-race',
    3,
    '송금의 락 순서',
    'A 가 B 에게, 동시에 B 가 A 에게 송금하면 가끔 둘 다 멈춰요. lock_order 는 송금 하나가 락을 잡는 순서를 돌려줘요. 어떤 순서로 겹쳐도 멈추지 않게 해 주세요.',
    '모두가 같은 순서로 잡으면 고리가 생기지 않아요. 누가 보내는지와 상관없이 정렬하세요.',
    `def lock_order(sender, receiver):
    """송금할 때 잠글 두 통장을, 잠그는 순서대로."""
    return [sender, receiver]
`,
    `from itertools import permutations

from solution import lock_order


def stuck(jobs, schedule):
    """schedule 순서로 한 걸음씩 움직여 봐요. 모두 기다리기만 하면 교착이에요."""
    held = {}
    at = [0] * len(jobs)
    queue = list(schedule)
    while any(at[i] < len(jobs[i]) for i in range(len(jobs))):
        moved = False
        for i in queue + list(range(len(jobs))):
            if at[i] >= len(jobs[i]):
                continue
            lock = jobs[i][at[i]]
            if held.get(lock, i) != i:
                continue
            held[lock] = i
            at[i] += 1
            moved = True
            if at[i] == len(jobs[i]):
                held = {k: v for k, v in held.items() if v != i}
        if not moved:
            return True
        queue = []
    return False


pairs = [('A', 'B'), ('B', 'A'), ('B', 'C'), ('C', 'A')]
for sender, receiver in pairs:
    assert sorted(lock_order(sender, receiver)) == sorted([sender, receiver]), '두 통장을 모두 잠가야 해요'
for group in permutations(pairs, 3):
    jobs = [lock_order(*p) for p in group]
    for schedule in permutations(range(3)):
        assert not stuck(jobs, schedule), f'{group} 이 겹치면 서로 기다리다 멈춰요'
`,
    '    return [sender, receiver]',
    '    return sorted([sender, receiver])',
  ),
  code(
    'cs-wal',
    3,
    '전원이 나간 뒤 되살리기',
    'DB 가 갑자기 꺼졌어요. 남은 것은 체크포인트 때의 표와 그 뒤의 일기(WAL)예요. 지금 코드는 일기를 모두 적용해서, 확정되지 않은 송금까지 살아나요. COMMIT 이 적힌 거래만 되살려 주세요.',
    "먼저 ('COMMIT', 번호) 가 있는 거래 번호를 모으고, 그 번호의 SET 만 순서대로 적용해요.",
    `def recover(table, wal):
    """table 은 체크포인트 때의 값, wal 은 그 뒤의 기록.

    기록은 ('SET', 거래번호, 키, 값) 또는 ('COMMIT', 거래번호).
    """
    table = dict(table)
    for record in wal:
        if record[0] == 'SET':
            _, tx, key, value = record
            table[key] = value
    return table
`,
    `from solution import recover

start = {'나': 100, '친구': 30, '가게': 0}
wal = [
    ('SET', 1, '나', 90),
    ('SET', 2, '가게', 500),
    ('SET', 1, '친구', 40),
    ('COMMIT', 1),
    ('SET', 3, '나', 70),
    ('SET', 3, '가게', 20),
    ('COMMIT', 3),
    ('SET', 4, '나', 0),
]
want = {'나': 70, '친구': 40, '가게': 20}
assert recover(start, wal) == want, f'{recover(start, wal)} 이 나왔어요. 2번과 4번 거래는 COMMIT 이 없어요'
assert recover(want, wal) == want, '두 번 되살려도 같은 답이어야 해요'
assert start['나'] == 100, '받은 표를 직접 고치지 않아요'
`,
    `    table = dict(table)
    for record in wal:
        if record[0] == 'SET':
            _, tx, key, value = record
            table[key] = value
`,
    `    table = dict(table)
    done = {record[1] for record in wal if record[0] == 'COMMIT'}
    for record in wal:
        if record[0] == 'SET' and record[1] in done:
            _, tx, key, value = record
            table[key] = value
`,
  ),
  code(
    'cs-memory',
    3,
    '끝없이 자라는 캐시',
    '서버 메모리가 며칠에 걸쳐 계속 올라요. 캐시에 넣기만 하고 지우지 않아서예요. size 개를 넘으면 가장 오래 안 쓴 것부터 버리게 해 주세요.',
    'OrderedDict 를 써요. 읽거나 넣을 때 move_to_end(key), 넘치면 popitem(last=False) 로 맨 앞을 버려요.',
    `from collections import OrderedDict


class Cache:
    def __init__(self, size):
        self.size = size
        self.data = OrderedDict()

    def get(self, key):
        return self.data.get(key)

    def put(self, key, value):
        self.data[key] = value
`,
    `from solution import Cache

c = Cache(2)
c.put('강남', 1)
c.put('시청', 2)
assert c.get('강남') == 1
c.put('사당', 3)
assert c.get('시청') is None, '가장 오래 안 쓴 시청을 버려야 해요'
assert c.get('강남') == 1, '방금 읽은 강남은 남아야 해요'
assert c.get('사당') == 3

big = Cache(100)
for i in range(10_000):
    big.put(i, i)
assert len(big.data) == 100, f'100개만 남아야 하는데 {len(big.data)}개예요'
`,
    `        return self.data.get(key)

    def put(self, key, value):
        self.data[key] = value
`,
    `        if key not in self.data:
            return None
        self.data.move_to_end(key)
        return self.data[key]

    def put(self, key, value):
        self.data[key] = value
        self.data.move_to_end(key)
        if len(self.data) > self.size:
            self.data.popitem(last=False)
`,
  ),
  code(
    'design-shortener',
    2,
    '짧은 주소 되돌리기',
    '번호를 짧은 글자로 바꾸는 encode 는 있는데, 글자를 번호로 되돌리는 decode 가 틀려요.',
    '왼쪽부터 한 글자씩: 지금까지의 값 × 62 + 그 글자의 자리.',
    `ABC = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


def encode(n):
    s = ''
    while True:
        n, r = divmod(n, 62)
        s = ABC[r] + s
        if n == 0:
            return s


def decode(s):
    n = 0
    for ch in s:
        n = n + ABC.index(ch)
    return n
`,
    `from solution import decode, encode

assert decode('21') == 125
assert decode('4c92') == 1_000_000
for n in [0, 1, 61, 62, 3843, 3844, 987_654_321]:
    assert decode(encode(n)) == n, f'{n} 이 {encode(n)} 을 거쳐 {decode(encode(n))} 이 됐어요'
`,
    '        n = n + ABC.index(ch)',
    '        n = n * 62 + ABC.index(ch)',
  ),
  code(
    'design-failure',
    3,
    '한꺼번에 두드리지 않기',
    '서버가 잠깐 죽으면 앱 1,000개가 1초마다 똑같이 다시 두드려서, 살아나던 서버가 또 죽어요. 기다림을 두 배씩 늘리고(최대 cap), 0 과 그 값 사이에서 무작위로 골라 주세요.',
    'top = min(cap, base * 2 ** n) 을 구하고 rnd.uniform(0, top) 을 돌려줘요.',
    `def wait(n, rnd, base=1, cap=30):
    """n 번째(0부터) 재시도 전에 기다릴 초. rnd 는 random.Random 이에요."""
    return base
`,
    `import random

from solution import wait

rnd = random.Random(7)
for n, top in enumerate([1, 2, 4, 8, 16, 30, 30]):
    got = [wait(n, rnd) for _ in range(500)]
    assert 0 <= min(got) and max(got) <= top, f'{n}번째는 0 ~ {top}초 사이여야 해요 (나온 값 {max(got):.1f})'
    assert max(got) > top * 0.9, f'{n}번째는 {top}초 가까이도 나와야 해요'
    assert len(set(got)) > 400, '모두 같은 때에 두드려요. 흩어 주세요'

seconds = [0] * 9
for _ in range(1000):
    seconds[int(wait(3, rnd))] += 1
assert max(seconds) < 200, f'1초에 {max(seconds)}개가 몰렸어요'
`,
    '    return base',
    '    return rnd.uniform(0, min(cap, base * 2**n))',
  ),
  code(
    'design-failure',
    3,
    '안 되면 잠시 부르지 않기',
    '결제 회사가 죽었는데 요청마다 30초씩 기다려요. 연속 limit 번 실패하면 rest 초 동안은 부르지 않고 바로 None 을 돌려주는 서킷 브레이커를 완성해 주세요. 쉬고 난 뒤에는 다시 한번 불러 봐요.',
    '실패하면 fails 를 올리고, limit 에 닿으면 opened = now. 성공하면 fails = 0, opened = None.',
    `class Breaker:
    def __init__(self, limit, rest):
        self.limit = limit
        self.rest = rest
        self.fails = 0
        self.opened = None  # 끊은 시각

    def call(self, fn, now):
        """fn 을 불러 답을 돌려줘요. 실패(예외)하거나 끊겨 있으면 None."""
        try:
            return fn()
        except Exception:
            return None
`,
    `from solution import Breaker

calls = 0


def broken():
    global calls
    calls += 1
    raise TimeoutError


def fine():
    global calls
    calls += 1
    return '결제됨'


b = Breaker(limit=3, rest=10)
for now in range(3):
    assert b.call(broken, now) is None
assert calls == 3
assert b.call(fine, 5) is None and calls == 3, '세 번 실패했으면 쉬는 동안 부르지 않아요'
assert b.call(fine, 13) == '결제됨', '10초를 쉬었으면 다시 불러 봐요'
assert b.call(broken, 14) is None and b.call(fine, 15) == '결제됨', '성공하면 실패 수를 처음부터 세요'

c = Breaker(limit=2, rest=10)
c.call(broken, 0)
c.call(broken, 1)
before = calls
c.call(broken, 12)
assert calls == before + 1, '쉬고 난 뒤 한 번은 불러 봐요'
c.call(broken, 13)
assert calls == before + 1, '다시 실패했으면 또 쉬어요'
`,
    `        try:
            return fn()
        except Exception:
            return None
`,
    `        if self.opened is not None and now - self.opened < self.rest:
            return None
        try:
            answer = fn()
        except Exception:
            self.fails += 1
            if self.fails >= self.limit:
                self.opened = now
            return None
        self.fails = 0
        self.opened = None
        return answer
`,
  ),
  code(
    'cs-distributed',
    3,
    '서버를 늘려도 덜 옮기기',
    '키를 hash % 서버 수 로 나눴더니, 서버를 4대에서 5대로 늘리자 키의 80% 가 자리를 옮겨요. 고리 위에 서버를 여러 점으로 놓고, 키 다음에 처음 만나는 점의 서버를 고르게(consistent hashing) 해 주세요.',
    "점 = sorted((h(f'{s}-{i}'), s) for s in servers for i in range(100)). 키의 해시보다 큰 첫 점, 없으면 맨 앞 점이에요 (bisect).",
    `import bisect
import hashlib


def h(text):
    return int(hashlib.md5(text.encode()).hexdigest(), 16)


def pick(key, servers):
    """key 를 맡을 서버."""
    return servers[h(key) % len(servers)]
`,
    `from collections import Counter

from solution import pick

keys = [f'user-{i}' for i in range(400)]
four = ['s1', 's2', 's3', 's4']
before = {k: pick(k, four) for k in keys}
after = {k: pick(k, four + ['s5']) for k in keys}
moved = [k for k in keys if before[k] != after[k]]
assert len(moved) < 160, f'400개 가운데 {len(moved)}개가 옮겨졌어요'
assert all(after[k] == 's5' for k in moved), '새 서버로만 옮겨야 해요'
load = Counter(before.values())
assert len(load) == 4 and max(load.values()) < 180, f'한 서버에 몰려요: {dict(load)}'
`,
    '    return servers[h(key) % len(servers)]',
    `    points = sorted((h(f'{s}-{i}'), s) for s in servers for i in range(100))
    at = bisect.bisect(points, (h(key), ''))
    return points[at % len(points)][1]`,
  ),
  code(
    'design-steps',
    2,
    '조건을 듣고 고르기',
    '설계 회의에서 나온 조건 여섯 개에 알맞은 도구를 골라요. 지금은 모두 "db" 예요. 고를 수 있는 것: db, redis, kafka, s3, cdn, batch. 한 번씩만 써요.',
    '무엇이 가장 중요한 조건인지 보세요. 틀리면 테스트가 이유를 알려 줘요.',
    `ANSWERS = {
    # 돈과 재고. 두 표를 함께 고치고, 중간에 실패하면 모두 되돌려야 해요
    '결제 기록': 'db',
    # 1초에 수만 번 읽는 인기 글 순위. 몇 초 틀려도 괜찮아요
    '인기 순위': 'db',
    # 버스 1만 대의 위치. 읽는 팀이 셋이고, 한 팀이 멈췄다 이어서 읽어야 해요
    '위치 기록 나눠 주기': 'db',
    # 몇 년치 원본 로그. 가끔 읽고, 싸야 해요
    '원본 보관': 'db',
    # 전 세계 손님이 받는 그림과 JS. 거의 안 바뀌어요
    '그림과 JS': 'db',
    # 아침 9시까지만 나오면 되는 어제 매출 표
    '어제 매출': 'db',
}
`,
    `from solution import ANSWERS

why = {
    '결제 기록': ('db', '함께 성공하거나 함께 되돌리는 것은 트랜잭션이 있는 DB 의 일이에요'),
    '인기 순위': ('redis', '자주 읽고 조금 틀려도 되는 값은 메모리에 두면 DB 가 쉬어요'),
    '위치 기록 나눠 주기': ('kafka', '여러 팀이 저마다의 자리에서 이어 읽으려면 쌓아 두는 로그가 필요해요'),
    '원본 보관': ('s3', '크고 가끔 읽는 파일은 싼 객체 저장소에 둬요'),
    '그림과 JS': ('cdn', '거리는 코드로 못 줄여요. 손님 가까이에 미리 둬요'),
    '어제 매출': ('batch', '아침이면 되는 일에 실시간은 비싸기만 해요. 새벽에 한 번 돌려요'),
}
wrong = [f'{k}: {reason}' for k, (tool, reason) in why.items() if ANSWERS.get(k) != tool]
assert not wrong, '\\n' + '\\n'.join(wrong)
`,
    `    '인기 순위': 'db',
    # 버스 1만 대의 위치. 읽는 팀이 셋이고, 한 팀이 멈췄다 이어서 읽어야 해요
    '위치 기록 나눠 주기': 'db',
    # 몇 년치 원본 로그. 가끔 읽고, 싸야 해요
    '원본 보관': 'db',
    # 전 세계 손님이 받는 그림과 JS. 거의 안 바뀌어요
    '그림과 JS': 'db',
    # 아침 9시까지만 나오면 되는 어제 매출 표
    '어제 매출': 'db',
`,
    `    '인기 순위': 'redis',
    # 버스 1만 대의 위치. 읽는 팀이 셋이고, 한 팀이 멈췄다 이어서 읽어야 해요
    '위치 기록 나눠 주기': 'kafka',
    # 몇 년치 원본 로그. 가끔 읽고, 싸야 해요
    '원본 보관': 's3',
    # 전 세계 손님이 받는 그림과 JS. 거의 안 바뀌어요
    '그림과 JS': 'cdn',
    # 아침 9시까지만 나오면 되는 어제 매출 표
    '어제 매출': 'batch',
`,
  ),
]

// ── SQL ─────────────────────────────────────────────────────────────────────

export const sqlTheory: Spec[] = [
  {
    chapter: 'design-coupon',
    level: 3,
    title: '두 번 나간 쿠폰',
    text: '큐가 같은 메시지를 두 번 줘서 daily_claims 에 (event, user_id) 가 같은 줄이 생겼어요. 사람마다 가장 먼저 받은 줄(id 가 가장 작은 줄)만 남기고 지운 뒤, 다시는 못 생기게 (event, user_id) 에 UNIQUE 제약을 걸어 주세요.',
    hint: 'DELETE FROM daily_claims a USING daily_claims b WHERE 같은 event · user_id AND a.id > b.id. 그다음 ALTER TABLE … ADD UNIQUE (event, user_id).',
    setup: [
      {
        sql: `CREATE TABLE daily_claims (id int PRIMARY KEY, event text NOT NULL, user_id int NOT NULL);
INSERT INTO daily_claims VALUES (1,'spring',7),(2,'spring',9),(3,'spring',7),(4,'summer',7),(5,'spring',12),(6,'spring',9),(7,'spring',7),(8,'summer',12);`,
      },
    ],
    check: [
      { sql: 'SELECT id FROM daily_claims ORDER BY id', rows: [['1'], ['2'], ['4'], ['5'], ['8']] },
      {
        sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'daily_claims' AND indexdef LIKE 'CREATE UNIQUE INDEX%(event, user_id)'",
        rows: [['1']],
      },
    ],
    solve: [
      {
        sql: 'DELETE FROM daily_claims a USING daily_claims b WHERE a.event = b.event AND a.user_id = b.user_id AND a.id > b.id;',
      },
      { sql: 'ALTER TABLE daily_claims ADD UNIQUE (event, user_id);' },
    ],
  },
  {
    chapter: 'design-location',
    level: 3,
    title: '늦게 온 점은 버리기',
    text: '터널을 나온 버스가 옛 위치를 뒤늦게 보내요. daily_points 의 새 점들을 daily_now (버스마다 한 줄) 에 넣되, 지금 있는 것보다 새 시각(at)일 때만 덮어써 주세요. 처음 보는 버스는 새로 넣어요.',
    hint: 'INSERT INTO daily_now SELECT … FROM daily_points ON CONFLICT (bus) DO UPDATE SET … WHERE EXCLUDED.at > daily_now.at',
    setup: [
      {
        sql: `CREATE TABLE daily_now (bus int PRIMARY KEY, stop text NOT NULL, at int NOT NULL);
INSERT INTO daily_now VALUES (101,'시청',900),(102,'강남',905),(103,'사당',880);
CREATE TABLE daily_points (bus int PRIMARY KEY, stop text NOT NULL, at int NOT NULL);
INSERT INTO daily_points VALUES (101,'서울역',870),(102,'역삼',912),(104,'교대',910);`,
      },
    ],
    check: [
      {
        sql: 'SELECT bus, stop, at FROM daily_now ORDER BY bus',
        rows: [
          ['101', '시청', '900'],
          ['102', '역삼', '912'],
          ['103', '사당', '880'],
          ['104', '교대', '910'],
        ],
      },
    ],
    solve: [
      {
        sql: 'INSERT INTO daily_now SELECT bus, stop, at FROM daily_points ON CONFLICT (bus) DO UPDATE SET stop = EXCLUDED.stop, at = EXCLUDED.at WHERE EXCLUDED.at > daily_now.at;',
      },
    ],
  },
  {
    chapter: 'design-pipeline',
    level: 3,
    title: '다시 돌려도 같은 표',
    text: '3월 2일 집계가 두 번 돌아 daily_sales 에 그날이 두 배로 들어갔고, 늦게 온 주문도 빠졌어요. daily_sales 에서 2026-03-02 를 지우고 daily_orders 로 그날만 다시 만들어 주세요 (day, total). 다른 날은 그대로예요.',
    hint: "BEGIN; DELETE FROM daily_sales WHERE day = '2026-03-02'; INSERT INTO daily_sales SELECT day, sum(amount) … GROUP BY day; COMMIT;",
    setup: [
      {
        sql: `CREATE TABLE daily_orders (id int PRIMARY KEY, day date NOT NULL, amount int NOT NULL);
INSERT INTO daily_orders VALUES (1,'2026-03-01',4000),(2,'2026-03-02',1500),(3,'2026-03-02',2500),(4,'2026-03-03',900),(5,'2026-03-02',3000);
CREATE TABLE daily_sales (day date NOT NULL, total int NOT NULL);
INSERT INTO daily_sales VALUES ('2026-03-01',4100),('2026-03-02',4000),('2026-03-02',4000),('2026-03-03',900);`,
      },
    ],
    check: [
      {
        sql: 'SELECT day::text, total FROM daily_sales ORDER BY day, total',
        rows: [
          ['2026-03-01', '4100'],
          ['2026-03-02', '7000'],
          ['2026-03-03', '900'],
        ],
      },
    ],
    solve: [
      { sql: "DELETE FROM daily_sales WHERE day = '2026-03-02';" },
      {
        sql: "INSERT INTO daily_sales SELECT day, sum(amount) FROM daily_orders WHERE day = '2026-03-02' GROUP BY day;",
      },
    ],
  },
  {
    chapter: 'cs-race',
    level: 2,
    title: '사라지지 않는 재고 빼기',
    text: "두 사람이 재고를 읽고 각자 1을 빼서 저장하면 하나가 사라져요. 읽지 않고 한 번에 빼면 돼요. daily_stock 에서 우산(item = 'umbrella')과 양말('socks')을 1씩 빼되, 남은 것이 0 인 물건은 음수가 되지 않게 해 주세요.",
    hint: 'UPDATE daily_stock SET left_count = left_count - 1 WHERE item IN (…) AND left_count > 0',
    setup: [
      {
        sql: `CREATE TABLE daily_stock (item text PRIMARY KEY, left_count int NOT NULL);
INSERT INTO daily_stock VALUES ('umbrella',12),('socks',0),('cup',5);`,
      },
    ],
    check: [
      {
        sql: 'SELECT item, left_count FROM daily_stock ORDER BY item',
        rows: [
          ['cup', '5'],
          ['socks', '0'],
          ['umbrella', '11'],
        ],
      },
    ],
    solve: [
      {
        sql: "UPDATE daily_stock SET left_count = left_count - 1 WHERE item IN ('umbrella', 'socks') AND left_count > 0;",
      },
    ],
  },
]

// ── Redis · Kafka ───────────────────────────────────────────────────────────

const REQUESTS = ['7', '9', '7', '12', '3', '9', '21'] // The first three different people get one.

export const redisTheory: Spec[] = [
  {
    chapter: 'design-coupon',
    level: 3,
    title: '선착순 세 명',
    text: `쿠폰은 3장이고 한 사람에 한 장이에요. 요청은 ${REQUESTS.join(', ')}번 손님 순서로 왔어요. 받은 사람만 세트 daily:coupon:users 에 담고, 남은 장수를 daily:coupon:left 에 맞춰 주세요 (지금 3).`,
    hint: 'SADD 가 1 을 돌려주면 처음 온 사람이에요. 그때만 DECR 해요. 0 이 되면 그 뒤 손님은 받지 못해요.',
    setup: [{ redis: [['SET', 'daily:coupon:left', '3']] }],
    check: [
      { redisCmd: { cmd: ['SCARD', 'daily:coupon:users'], reply: '3' } },
      ...['7', '9', '12'].map((u) => ({ redisCmd: { cmd: ['SISMEMBER', 'daily:coupon:users', u], reply: '1' } })),
      { redis: { key: 'daily:coupon:left', value: '0' } },
    ],
    solve: [{ sh: 'redis-cli SADD daily:coupon:users 7 9 12' }, { sh: 'redis-cli DECRBY daily:coupon:left 3' }],
  },
  {
    chapter: 'design-location',
    level: 2,
    title: '소식 없는 버스는 사라지게',
    text: '버스 7016 의 지금 위치 "시청" 을 daily:bus:7016 에 적되, 60초 동안 새 소식이 없으면 저절로 사라지게 해 주세요. 운행이 끝난 daily:bus:402 는 지워 주세요.',
    hint: 'SET 키 값 EX 60 은 값과 만료를 한 번에 넣어요. 지우는 건 DEL.',
    setup: [
      {
        redis: [
          ['SET', 'daily:bus:7016', '서울역'],
          ['SET', 'daily:bus:402', '남산'],
        ],
      },
    ],
    check: [
      { redis: { key: 'daily:bus:7016', value: '시청', ttlMax: 60 } },
      { redis: { key: 'daily:bus:402', exists: false } },
    ],
    solve: [{ sh: 'redis-cli SET daily:bus:7016 시청 EX 60' }, { sh: 'redis-cli DEL daily:bus:402' }],
  },
  {
    chapter: 'design-shortener',
    level: 3,
    title: '없는 주소도 잠깐 기억하기',
    text: '없는 짧은 주소 zzz 를 누가 계속 두드려서 매번 DB 까지 가요. daily:url:zzz 에 "none" 을 30초만 적어 두고, 진짜 주소 daily:url:a8K 는 하루(86400초) 동안 남게 만료를 걸어 주세요.',
    hint: '"없음" 은 짧게(SET … EX 30), 있는 값의 만료만 바꿀 때는 EXPIRE 키 초.',
    setup: [{ redis: [['SET', 'daily:url:a8K', 'https://commute.dev/map']] }],
    check: [
      { redis: { key: 'daily:url:zzz', value: 'none', ttlMax: 30 } },
      { redis: { key: 'daily:url:a8K', value: 'https://commute.dev/map', ttlMax: 86400 } },
    ],
    solve: [{ sh: 'redis-cli SET daily:url:zzz none EX 30' }, { sh: 'redis-cli EXPIRE daily:url:a8K 86400' }],
  },
]

const KT = 'kafka-topics.sh --bootstrap-server localhost:9092'

export const kafkaTheory: Spec[] = [
  {
    chapter: 'design-location',
    level: 3,
    title: '파티션 수 어림하기',
    text: '버스 1만 대가 3초마다 위치를 보내고, 출근 때는 두 배로 몰려요. 컨슈머 하나가 초당 700건을 처리해요. 몰릴 때도 밀리지 않는 가장 작은 파티션 수로 daily-bus-gps 토픽을 복제 3 으로 만들어 주세요.',
    hint: '초당 10,000 ÷ 3 × 2 를 700 으로 나눠 올려요. 한 파티션은 그룹 안에서 컨슈머 하나만 읽으니 파티션 수가 곧 최대 컨슈머 수예요.',
    check: [{ kafka: { topic: 'daily-bus-gps', partitions: Math.ceil(((10_000 / 3) * 2) / 700) } }],
    solve: [
      {
        sh: `${KT} --create --topic daily-bus-gps --partitions ${Math.ceil(((10_000 / 3) * 2) / 700)} --replication-factor 3`,
      },
    ],
  },
  {
    chapter: 'design-pipeline',
    level: 3,
    title: '못 읽은 메시지 보관함',
    text: '깨진 메시지 하나 때문에 집계가 멈추지 않게 따로 빼 둘 토픽 daily-clicks-dlq 를 만들어 주세요. 파티션 1개, 복제 3. 사람이 볼 시간이 필요하니 14일 동안 보관해요 (retention.ms).',
    hint: '14일 = 14 × 24 × 60 × 60 × 1000 밀리초. 만들 때 --config retention.ms=값 으로 한 번에 넣어요.',
    check: [
      { kafka: { topic: 'daily-clicks-dlq', partitions: 1 } },
      { kafka: { topic: 'daily-clicks-dlq', config: 'retention.ms', value: String(14 * 86_400_000) } },
    ],
    solve: [
      {
        sh: `${KT} --create --topic daily-clicks-dlq --partitions 1 --replication-factor 3 --config retention.ms=${14 * 86_400_000}`,
      },
    ],
  },
]
