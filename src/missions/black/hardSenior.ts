import { pad, rand } from '../../data/bank/kit'
import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 시니어 하드 업무 (see hardMid.ts for the rules): the record everyone trusts is the wrong one, and
 * part of the job is saying so with numbers.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })
const BS = '--bootstrap-server localhost:9092'
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`

// ── 당직표: 사람이 약한 게 아니라 알림이 시끄럽다 ──

const oncallRoster = dealt((pick): BlackSpec => {
  /** The alarm that never meant anything, and why it can wait. */
  const [NOISE, NOISE_WAITS] = pick(
    ['disk-80', '디스크 80% 는'],
    ['cpu-70', 'CPU 70% 는'],
    ['cert-30d', '30일 남은 인증서는'],
    ['mem-75', '메모리 75% 는'],
  )
  const ACK = pick(96, 88, 104, 91)
  /** [day, minute of day, rule, severity, person, minutes until acknowledged, what they did] */
  type Page = [number, number, string, string, string, number, string]
  const pr = rand(pick(1220, 1221, 1222, 1223))
  const ON_CALL = pick(
    ['태화', '사윤', '태화', '태화', '리안', '태화', '하빈', '태화', '태화', '사윤', '태화', '하빈'],
    ['태화', '사윤', '태화', '태화', '태화', '태화', '하빈', '태화', '태화', '사윤', '태화', '하빈'],
    ['태화', '태화', '사윤', '태화', '리안', '태화', '하빈', '태화', '태화', '사윤', '리안', '하빈'],
    ['태화', '태화', '사윤', '태화', '태화', '태화', '하빈', '태화', '태화', '사윤', '태화', '리안'],
  )
  const PAGES: Page[] = ON_CALL.flatMap((who, d): Page[] => {
    const night = (h: number) => ((h + 24) % 24) * 60 + pr.int(0, 58)
    const noise = Array.from({ length: who === '태화' ? 5 : 3 }, (_, k): Page => {
      return [d + 1, night(23 + k * 2), NOISE, 'warning', who, pr.int(2, 14), '없음']
    })
    const day = Array.from({ length: 6 }, (_, k): Page => {
      return [d + 1, 9 * 60 + k * 85 + pr.int(0, 30), 'queue-slow', 'warning', who, pr.int(1, 9), '재시작']
    })
    const real: Page[] = d % 3 === 1 ? [[d + 1, night(3), 'db-conn', 'critical', who, pr.int(3, 12), '연결 정리']] : []
    return [...noise, ...day, ...real]
  })
  /** The one that mattered, lost among the noise. */
  const LOST_PAGE: Page = [
    9,
    pick(4 * 60 + 12, 3 * 60 + 41, 5 * 60 + 6, 4 * 60 + 37),
    'pay-5xx',
    'critical',
    '태화',
    ACK,
    '롤백',
  ]
  const SORTED = [...PAGES, LOST_PAGE].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const pageId = (i: number) => `P${pick(401, 730, 158, 566) + i}`
  const PAGES_CSV = `id,day,time,rule,severity,person,ack_min,action\n${SORTED.map(
    (p, i) => `${pageId(i)},${p[0]},${hhmm(p[1])},${p[2]},${p[3]},${p[4]},${p[5]},${p[6]}`,
  ).join('\n')}\n`
  const atNight = (p: Page) => p[1] >= 22 * 60 || p[1] < 8 * 60
  const WOKEN = SORTED.filter((p) => atNight(p) && p[4] === '태화').length
  const NIGHT_AWK = `awk -F, 'NR > 1 && ($3 >= "22:00" || "08:00" > $3) {n[$6]++} END {for (p in n) print n[p], p}' pages.csv | sort -rn | head -1`

  const RULES_BUG = `    out = []
    for minute, value in samples:
        if value >= limit:
            out.append(minute)
    return out
`
  const RULES_FIX = `    out = []
    since = last = None
    for minute, value in samples:
        if value < limit:
            since = None
            continue
        if since is None:
            since = minute
        if minute - since >= hold and (last is None or minute - last >= quiet):
            out.append(minute)
            last = minute
    return out
`
  const RULES_PY = `"""언제 사람을 깨울지."""


def pages(samples, limit, hold, quiet):
    """samples: (분, 값) 을 시간 순으로. 전화를 거는 분들의 목록을 돌려줘요.

    - 값이 limit 이상인 채로 hold 분이 지나야 한 번 걸어요 (잠깐 튄 것은 깨우지 않아요).
    - 한 번 걸었으면 quiet 분 동안은 다시 걸지 않아요. 그 사이에 내려갔다 올라와도 마찬가지예요.
    """
${RULES_BUG}`
  const TEST_RULES = `"""rules.py 테스트. 실행: python3 test_rules.py (테스트는 고치지 마세요)"""
from rules import pages


def line(*parts):
    """(길이, 값) 을 1분 간격으로 이어요."""
    out = []
    for n, value in parts:
        out += [(len(out) + k, value) for k in range(n)]
    return out


spike = line((10, 50), (2, 95), (10, 50), (3, 95), (10, 50))
assert pages(spike, 80, 5, 60) == [], '2~3분 튀었다 내려온 것으로 깨우지 말아요'
down = line((10, 50), (30, 95))
assert pages(down, 80, 5, 60) == [15], f'10분에 올라가 5분을 버텼으니 15분에 한 번이에요 (지금 {pages(down, 80, 5, 60)[:5]})'
long = line((1, 50), (130, 95))
assert pages(long, 80, 5, 60) == [6, 66, 126], '안 고쳐졌으면 60분마다 다시 걸어요'
flap = line((1, 50), (10, 95), (3, 50), (20, 95), (3, 50), (60, 95))
assert pages(flap, 80, 5, 60) == [6, 66], '내려갔다 올라와도 조용한 시간은 이어져요'
gap = [(0, 95), (1, 95), (2, 50), (3, 95), (7, 95), (8, 95)]
assert pages(gap, 80, 5, 60) == [8], '중간에 내려갔으면 처음부터 다시 세요'
assert pages([], 80, 5, 60) == []
print('OK — rules')
`

  const ROSTER_BUG = `    out = []
    for i, week in enumerate(weeks):
        out.append(people[i % len(people)])
    return out
`
  const ROSTER_FIX = `    def fill(i, out, count):
        if i == len(weeks):
            return out
        before = out[-1] if out else last
        free = [p for p in people if p != before and weeks[i] not in off.get(p, [])]
        for p in sorted(free, key=lambda p: count.get(p, 0)):
            done = fill(i + 1, out + [p], {**count, p: count.get(p, 0) + 1})
            if done is not None:
                return done
        return None

    return fill(0, [], past)
`
  const ROSTER_PY = `"""당직표 짜기. python3 roster.py 로 실행하면 다음 여섯 주를 찍어요."""
import json


def make(people, weeks, off, past, last):
    """주마다 한 사람. weeks 와 같은 순서의 이름 목록을, 안 되면 None 을 돌려줘요.

    - off[이름] 에 든 주는 쉬어요 (휴가).
    - 두 주를 잇달아 서지 않아요. last 는 바로 앞 주에 선 사람이에요.
    - 지금까지 적게 선 사람부터 (past 는 이름마다 선 횟수). 같으면 people 에 먼저 적힌 사람.
    - 앞에서 고른 사람 때문에 뒤가 막히면, 돌아가서 그다음 사람으로 바꿔요.
    """
${ROSTER_BUG}

if __name__ == '__main__':
    with open('team.json') as f:
        team = json.load(f)
    for week, who in zip(team['weeks'], make(**team)):
        print(week, who)
`
  const WEEK = pick(13, 27, 41, 5)
  const TEAM = {
    people: ['태화', '사윤', '리안', '하빈'],
    weeks: [0, 1, 2, 3, 4, 5].map((n) => WEEK + n),
    off: { 사윤: [WEEK, WEEK + 1], 리안: [WEEK + 3], 하빈: [WEEK + 2, WEEK + 3, WEEK + 5] },
    past: { 태화: 7, 사윤: 2, 리안: 1, 하빈: 2 },
    last: '하빈',
  }
  const TEST_ROSTER = `"""roster.py 테스트. 실행: python3 test_roster.py (테스트는 고치지 마세요)"""
from roster import make

ABC = ['가', '나', '다']
got = make(ABC, [1, 2, 3, 4, 5, 6], {}, {}, None)
assert sorted(got) == sorted(ABC * 2), f'모두 두 번씩이어야 해요 {got}'
got = make(ABC, [1, 2, 3, 4], {}, {'가': 5, '나': 1, '다': 1}, '나')
assert '가' not in got, f'이미 다섯 번 선 사람은 쉬게 해요 {got}'
assert got[0] == '다', '지난주에 선 사람이 바로 또 서지 않아요'
got = make(ABC, [1, 2, 3], {'나': [1, 2]}, {'나': 0, '가': 2, '다': 3}, None)
assert got == ['가', '다', '나'], f'휴가인 주에는 서지 않아요 {got}'
got = make(ABC, [1, 2], {'나': [2], '다': [2]}, {'가': 0, '나': 3, '다': 4}, None)
assert got == ['나', '가'], f'둘째 주는 가만 되니까 첫 주를 다른 사람이 서야 해요 {got}'
assert make(['가'], [1, 2], {}, {}, None) is None, '안 되는 당직표는 None 이에요'
print('OK — roster')
`
  /** The same rule as roster.py, for the expected answer. */
  function roster(i = 0, out: string[] = [], count: Record<string, number> = TEAM.past): string[] | null {
    if (i === TEAM.weeks.length) return out
    const off = TEAM.off as Record<string, number[]>
    const free = TEAM.people.filter((p) => p !== (out.at(-1) ?? TEAM.last) && !off[p]?.includes(TEAM.weeks[i]!))
    for (const p of [...free].sort((a, b) => count[a]! - count[b]!)) {
      const done = roster(i + 1, [...out, p], { ...count, [p]: count[p]! + 1 })
      if (done) return done
    }
    return null
  }
  const NEXT = roster()!.map((p, i) => `${TEAM.weeks[i]} ${p}`)

  return {
    id: 'black-oncall-roster',
    title: '전화를 못 받은 사람',
    summary: `새벽 결제 장애에 당직자가 ${ACK}분 만에 전화를 받았다. 실장은 사람을 탓하지만 기록은 다른 말을 한다. ⟦쓸모없는 알림을 찾아 규칙을 고치고, 휴가와 지금까지 선 횟수를 따지는 당직표 프로그램을 고쳐 다음 여섯 주를 짠다.¦왜 못 받았는지 기록에서 찾고, 다음 여섯 주는 그러지 않게 한다.⟧`,
    rank: 'senior',
    skill: 'Python',
    chapter: 'incident-alerts',
    culture: '당직은 한 사람에게 몰지 않고 돌아가며 선다',
    names: ['rules.py', 'roster.py', 'next.txt'],
    order:
      '9일 새벽에 결제가 죽었는데 태화 씨가 한 시간 반 동안 전화를 안 받았어. 책임감 문제야. 경위서 받고, 당직은 계속 태화 씨가 서. 잘하는 사람이 서야지.',
    advice:
      '경위서 전에 `pages.csv` 를 봐요. 12일 동안 울린 전화 전부예요. 매일 밤 몇 번씩 헛걸음하면 누구라도 진짜를 놓쳐요. 사람이 아니라 알림과 당직표를 고치는 게 우리 일이에요.',
    done: [
      `밤에만 ${WOKEN}번? …경위서는 없던 일로 해. 나였으면 전화기를 던졌어.`,
      '밤에 전화가 울리면 이제 진짜예요. 태화 씨가 오랜만에 잘 잤대요.',
    ],
    files: {
      ...ANSWERS,
      'pages.csv': PAGES_CSV,
      'rules.py': RULES_PY,
      'test_rules.py': TEST_RULES,
      'roster.py': ROSTER_PY,
      'test_roster.py': TEST_ROSTER,
      'team.json': `${JSON.stringify(TEAM, null, 1)}\n`,
    },
    steps: [
      {
        label: '밤 (22:00 ~ 07:59) 에 태화 씨에게 울린 전화는 몇 번인가 → answers/night.txt',
        hint: `밤은 자정을 넘으니 "22시부터이거나 8시 전" 이에요: \`${NIGHT_AWK}\` 에서 나온 숫자를 적어요.`,
        check: [{ answer: String(WOKEN), file: 'answers/night.txt' }],
        solve: [sh('head -4 pages.csv'), sh(`${NIGHT_AWK} | awk '{print $1}' > answers/night.txt`)],
        note: `열두 밤 가운데 ${ON_CALL.filter((p) => p === '태화').length}밤을 서면서 ${WOKEN}번 깼어요.`,
      },
      {
        label: '밤에 가장 많이 깨우면서 한 번도 할 일이 없었던 규칙 (action 이 없음) → answers/noise.txt',
        hint: `\`awk -F, '$8 == "없음" {print $4}' pages.csv | sort | uniq -c\` 에 나온 규칙이에요. 낮의 queue-slow 는 많아도 실제로 손을 썼어요.`,
        check: [{ answer: NOISE, file: 'answers/noise.txt' }],
        solve: [
          sh(`awk -F, '$8 == "없음" {print $4}' pages.csv | sort | uniq -c`),
          sh(`echo ${NOISE} > answers/noise.txt`),
        ],
        note: `${NOISE_WAITS} 아침에 봐도 되는 일이에요. 그걸로 매일 밤 두세 시간마다 깨웠어요.`,
      },
      {
        label: '30분 넘게 아무도 못 받은 critical 전화의 id → answers/missed.txt',
        hint: `\`awk -F, '$5 == "critical" && $7 > 30 {print $1}' pages.csv > answers/missed.txt\``,
        check: [{ answer: pageId(SORTED.indexOf(LOST_PAGE)), file: 'answers/missed.txt' }],
        solve: [sh(`awk -F, '$5 == "critical" && $7 > 30 {print $1}' pages.csv > answers/missed.txt`)],
        note: `그날 밤 ${NOISE} 이 먼저 여러 번 울렸어요. 다섯 번째쯤엔 또 그거겠지 하게 돼요.`,
      },
      {
        label:
          'rules.py 고치기: ⟦버틴 시간과 조용한 시간을 지켜서 깨우기¦잠깐 튄 값에도, 이미 알린 일에도 또 깨운다⟧ (test_rules.py)',
        hint: '`since` (넘기 시작한 분) 와 `last` (마지막으로 건 분) 를 기억해요. limit 아래로 내려가면 since 만 비우고, `minute - since >= hold` 이면서 last 가 없거나 `minute - last >= quiet` 일 때만 걸어요. `python3 test_rules.py`',
        check: [{ pythonPass: 'test_rules.py' }],
        solve: [edit('rules.py', RULES_BUG, RULES_FIX), sh('python3 test_rules.py')],
        note: 'last 까지 같이 비우면 오르락내리락할 때마다 다시 울려요. 알림이 제일 시끄러운 게 바로 그때예요.',
      },
      {
        label:
          'roster.py 고치기: ⟦휴가 · 연속 · 지금까지 선 횟수를 따지고, 막히면 돌아가기¦휴가인 사람이 서고, 많이 선 사람이 또 선다⟧ (test_roster.py)',
        hint: '앞 주부터 한 사람씩 고르고 나머지를 자기 자신에게 맡기는 함수 (재귀) 로 써요. `free = [p for p in people if p != before and weeks[i] not in off.get(p, [])]` 를 선 횟수 순으로 하나씩 해 보고, 뒤가 None 이면 다음 사람. `sorted` 는 같은 값의 순서를 지켜 줘요. `python3 test_roster.py`',
        check: [{ pythonPass: 'test_roster.py' }],
        solve: [edit('roster.py', ROSTER_BUG, ROSTER_FIX), sh('python3 test_roster.py')],
        note: '적게 선 사람부터 고르기만 하면 뒤에 휴가가 겹친 주에서 막혀요. 되돌아갈 줄 알아야 해요.',
      },
      {
        label: '고친 프로그램으로 다음 여섯 주 당직표 → next.txt',
        hint: '`python3 roster.py > next.txt`',
        check: [{ lines: { file: 'next.txt', equals: NEXT } }],
        solve: [sh('python3 roster.py > next.txt'), sh('cat next.txt')],
        note: '태화 씨는 모두 쉬는 주 한 번뿐이에요. 누가 봐도 왜 그런지 설명되는 당직표예요.',
      },
    ],
  }
})

// ── 장애 은폐: 앱 로그에는 1분, 손님에게는 38분 ──

const hiddenOutage = dealt((pick): BlackSpec => {
  const hr = rand(pick(217, 218, 219, 220))
  const DOWN = { from: pick(134, 128, 141, 125), to: pick(171, 168, 170, 171) }
  interface Hit {
    m: number
    s: number
    user: string
    path: string
    status: number
  }
  const HITS: Hit[] = []
  let keyNo = pick(700, 2300, 4100, 5600)
  for (let m = 110; m < 190; m++) {
    HITS.push({ m, s: 0, user: '-', path: 'GET /health', status: 200 })
    const down = m >= DOWN.from && m <= DOWN.to
    for (let k = 0; k < 7; k++) {
      const order = k % 3 === 1
      const bad = down ? k !== m % 7 || k === 1 : (m === 117 || m === 175) && k === 2
      HITS.push({
        m,
        s: 6 + k * 7,
        user: `u${down ? hr.int(20, 58) : hr.int(1, 70)}`,
        path: order ? `POST /orders/K${keyNo++}` : `GET /${hr.pick(['menu', 'cart', 'orders'])}`,
        status: bad ? 502 : order ? 201 : 200,
      })
    }
  }
  const isOrder = (h: Hit) => h.path.startsWith('POST')
  const keyOf = (h: Hit) => h.path.slice(h.path.lastIndexOf('/') + 1)
  const failedOrders = HITS.filter((h) => isOrder(h) && h.status >= 500)
  // A customer who pressed again after a failure sends the same key; every fifth got through later.
  for (const [i, h] of [...failedOrders].entries())
    if (i % 5 === 0) HITS.push({ ...h, m: DOWN.to + 3 + (i % 9), s: 50, status: 201 })
  HITS.sort((a, b) => a.m - b.m || a.s - b.s)
  const LB_LOG = HITS.map((h) => `${hhmm(h.m)}:${pad(h.s)} ${h.user} ${h.path} ${h.status}`).join('\n') + '\n'
  /** 502 to the customer, but the order was written: the answer was lost on the way back. */
  const WRITTEN_ANYWAY = failedOrders.filter((_, i) => i % 7 === 3).map(keyOf)
  const okKeys = new Set(HITS.filter((h) => isOrder(h) && h.status === 201).map(keyOf))
  const SAVED = [...new Set([...okKeys, ...WRITTEN_ANYWAY])].sort()
  const LOST = failedOrders.filter((h) => !SAVED.includes(keyOf(h)))
  const UNSENT = WRITTEN_ANYWAY.filter((k) => !okKeys.has(k)).sort()
  const USERS = new Set(HITS.filter((h) => h.user !== '-' && h.status >= 500).map((h) => h.user)).size
  const DOWN_MIN = DOWN.to - DOWN.from + 1
  const HISTORY: [string, number][] = [
    ['2026-12-03', pick(9, 12, 21, 7)],
    ['2026-12-11', 0],
    ['2026-12-15', pick(14, 6, 11, 17)],
  ]
  const MONTH_MIN = 31 * 24 * 60
  const TOTAL_DOWN = DOWN_MIN + HISTORY.reduce((a, h) => a + h[1], 0)
  const UPTIME = (100 - (TOTAL_DOWN * 100) / MONTH_MIN).toFixed(3)
  /** [id, name, plan, monthly fee] */
  const CLIENTS: [number, string, string, number][] = [
    [1, '가온마트', 'sla', pick(1_250_000, 1_480_000, 990_000, 1_730_000)],
    [2, '나눔약국', 'basic', 90_000],
    [3, '다래식품', 'sla', pick(733_500, 612_300, 845_700, 918_400)],
    [4, '라임물류', 'sla', 2_400_000],
    [5, '모란서점', 'basic', 120_000],
  ]
  const attempts = HITS.filter(isOrder)
  const OUTAGE_SQL = `DROP VIEW IF EXISTS black_lost_orders CASCADE;
DROP TABLE IF EXISTS black_attempts, black_orders_saved, black_clients, black_credits CASCADE;
CREATE TABLE black_attempts (at TEXT, user_id TEXT, order_key TEXT, status INT);
INSERT INTO black_attempts VALUES ${attempts.map((h) => `('${hhmm(h.m)}', '${h.user}', '${keyOf(h)}', ${h.status})`).join(', ')};
CREATE TABLE black_orders_saved (order_key TEXT PRIMARY KEY);
INSERT INTO black_orders_saved VALUES ${SAVED.map((k) => `('${k}')`).join(', ')};
CREATE TABLE black_clients (id INT PRIMARY KEY, name TEXT, plan TEXT, fee INT);
INSERT INTO black_clients VALUES ${CLIENTS.map((c) => `(${c[0]}, '${c[1]}', '${c[2]}', ${c[3]})`).join(', ')};
CREATE TABLE black_credits (client_id INT, amount INT);`
  const LOST_VIEW =
    'CREATE VIEW black_lost_orders AS SELECT DISTINCT a.order_key, a.user_id FROM black_attempts a WHERE a.status >= 500 AND NOT EXISTS (SELECT 1 FROM black_orders_saved s WHERE s.order_key = a.order_key);'
  /** The app's own log is in UTC. */
  const utc = (m: number, s: number) => `2026-12-19T${hhmm(m + 15 * 60)}:${pad(s)}Z`
  const NOTICE_FILE = 'status/2026-12-night.md'
  const WINDOW_AWK = `awk '!/health/ {t = substr($1, 1, 5); n[t]++; if ($NF >= 500) bad[t]++} END {for (t in n) if (bad[t] * 2 > n[t]) print t}' lb.log | sort`
  const UNSENT_AWK = `awk 'NR == FNR {sent[$1] = 1; next} !sent[$1]' sent.txt saved.txt > unsent.txt`

  return {
    id: 'black-hidden-outage',
    title: '1분짜리 장애',
    summary:
      '앱 로그에는 오류가 1분뿐이라 "잠깐 튄 것" 이라고 한다. ⟦그 뒤로는 앱이 죽어서 로그조차 못 남긴 것이었다. 로드밸런서 기록으로 진짜 시간과 피해를 재고,¦정말 1분이었는지 재고,⟧ 사라진 주문과 보내지 못한 이벤트를 찾아 살리고, 보상까지 계산해 사실대로 공지한다.',
    rank: 'senior',
    skill: 'Linux',
    chapter: 'cto-outage-notice',
    culture: '장애는 숨기지 않고 공지한다',
    names: ['black_lost_orders', 'black_credits', 'black-order-created', NOTICE_FILE],
    order:
      '새벽에 1분 튄 거야. 앱 로그 봐, 오류 세 줄. 공지 쓰지 말고, 대표님이 물으면 "이상 없음". 가동률도 이번 달 99.99 라고 이미 보고했어.',
    advice:
      '죽은 앱은 로그를 못 남겨요. 앱 로그가 조용한 게 좋은 소식인지 나쁜 소식인지는 앞에 선 로드밸런서 `lb.log` 가 알아요. 앱 로그는 UTC, lb.log 는 한국 시간이에요. 숫자가 다 모이면 제가 같이 대표님께 갈게요.',
    done: [
      `${DOWN_MIN}분… 대표님께는 내가 말할게. 이상 없음이라고 한 것도 나니까.`,
      '공지가 나간 날 문의가 오히려 줄었어요. 숨기지 않는 회사라는 말도 처음 들었고요.',
    ],
    files: {
      ...ANSWERS,
      'app.log': `${utc(DOWN.from - 1, 58)} INFO  request ok
${utc(DOWN.from, 5)} ERROR pool exhausted
${utc(DOWN.from, 21)} ERROR pool exhausted
${utc(DOWN.from, 40)} ERROR out of memory
${utc(DOWN.to, 59)} INFO  started
${utc(DOWN.to + 1, 10)} INFO  request ok
`,
      'lb.log': LB_LOG,
      'status/history.csv': `day,minutes,note\n${HISTORY.map((h) => `${h[0]},${h[1]},${h[1] ? '배포 중 끊김' : '점검 (중단 없음)'}`).join('\n')}\n`,
      'sla.md': `# 가동률 약속 (계약서 7조)

- 한 달 가동률 = 100 × (1 − 멈춘 분 ÷ 그달의 전체 분). 12월은 ${MONTH_MIN.toLocaleString('en-US')}분이다.
- 멈춘 분: 요청의 절반 넘게 실패한 분. 그달의 모든 장애를 더한다 (status/history.csv + 이번 장애).
- 가동률이 99.9 보다 낮으면 sla 요금제 고객에게 월 요금의 10% 를 돌려준다. 1원 미만은 버린다.
`,
    },
    setup: [
      { git: { commits: [{ message: 'docs: 상태 페이지', files: { 'status/README.md': '# 서비스 상태\n' } }] } },
      { sql: OUTAGE_SQL },
      {
        kafka: {
          topic: 'black-order-created',
          partitions: 1,
          records: SAVED.filter((k) => !UNSENT.includes(k)).map((k) => ({ key: k, value: k })),
        },
      },
    ],
    steps: [
      {
        label:
          '진짜 멈춘 시간 → answers/window.txt 에 "첫분 끝분" (한국 시간 HH:MM. /health 를 빼고 요청의 절반 넘게 실패한 분들)',
        hint: `분마다 실패를 세요: \`${WINDOW_AWK}\` 의 첫 줄과 마지막 줄을 \`echo "<첫분> <끝분>" > answers/window.txt\` 로.`,
        check: [{ answer: `${hhmm(DOWN.from)} ${hhmm(DOWN.to)}`, file: 'answers/window.txt' }],
        solve: [
          sh('cat app.log'),
          sh(`${WINDOW_AWK} | head -1`),
          sh(`${WINDOW_AWK} | tail -1`),
          sh(`echo "${hhmm(DOWN.from)} ${hhmm(DOWN.to)}" > answers/window.txt`),
        ],
        note: `1분이 아니라 ${DOWN_MIN}분이에요. 앱이 메모리가 모자라 죽은 뒤로 로그가 끊겼고, 다시 켜질 때까지 손님은 502 만 봤어요. /health 는 로드밸런서가 혼자 답해서 내내 200 이었어요.`,
      },
      {
        label: '오류 (5xx) 를 한 번이라도 본 사용자 수 → answers/users.txt',
        hint: "`awk '$NF >= 500 {print $2}' lb.log | sort -u | wc -l > answers/users.txt`",
        check: [{ answer: String(USERS), file: 'answers/users.txt' }],
        solve: [sh("awk '$NF >= 500 {print $2}' lb.log | sort -u | wc -l > answers/users.txt")],
        note: '오류 줄 수가 아니라 사람 수예요. 한 사람이 여러 번 눌렀으니까요.',
      },
      {
        label:
          '뷰 black_lost_orders(order_key, user_id): 실패했고 끝내 저장되지 않은 주문만 ⟦(다시 눌러 성공한 것, 502 였지만 저장된 것은 빼고)⟧',
        hint: `시도는 black_attempts, 정말 저장된 주문은 black_orders_saved 에 있어요: \`${LOST_VIEW}\``,
        check: [
          {
            sql: 'SELECT order_key, user_id FROM black_lost_orders ORDER BY order_key',
            rows: LOST.map((h) => [keyOf(h), h.user]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
          },
        ],
        solve: [sql(LOST_VIEW), sql('SELECT COUNT(*) FROM black_lost_orders;')],
        note: `${LOST.length}건. 상태 코드만 믿으면 저장된 주문까지 "다시 주문해 주세요" 라고 안내하게 돼요.`,
      },
      {
        label:
          '저장은 됐는데 이벤트가 안 나간 주문을 찾아 토픽 black-order-created 로 보내기 (메시지는 주문 번호 그대로)',
        hint: `저장된 것과 보낸 것을 파일로 뽑아요: \`psql -At -c "SELECT order_key FROM black_orders_saved" > saved.txt\`, \`kafka-console-consumer.sh ${BS} --topic black-order-created --from-beginning --timeout-ms 3000 > sent.txt\`. 차이는 \`${UNSENT_AWK}\`, 보내기는 \`cat unsent.txt | kafka-console-producer.sh ${BS} --topic black-order-created\``,
        check: UNSENT.map((k) => ({ kafka: { topic: 'black-order-created', contains: k } })),
        solve: [
          sh('psql -At -c "SELECT order_key FROM black_orders_saved" > saved.txt'),
          sh(
            `kafka-console-consumer.sh ${BS} --topic black-order-created --from-beginning --timeout-ms 3000 > sent.txt`,
          ),
          sh(UNSENT_AWK),
          sh('cat unsent.txt'),
          sh(`cat unsent.txt | kafka-console-producer.sh ${BS} --topic black-order-created`),
        ],
        note: `${UNSENT.length}건은 DB 에 있는데 주방도 배송도 몰랐어요. 저장과 발송 사이에서 앱이 죽은 거예요. 아웃박스가 필요한 까닭이에요.`,
      },
      {
        label: '12월의 진짜 가동률 (%) 을 소수 셋째 자리까지 → answers/uptime.txt',
        hint: `\`sla.md\` 의 식이에요. 멈춘 분은 이번 장애에 status/history.csv 의 분을 더해요: \`awk -F, 'NR > 1 {s += $2} END {printf "%.3f\\n", 100 * (1 - (s + 이번_분) / ${MONTH_MIN})}' status/history.csv\` 끝 분도 멈춘 분이니 끝 − 첫 + 1 이에요.`,
        check: [{ answer: UPTIME, file: 'answers/uptime.txt' }],
        solve: [
          sh('cat sla.md status/history.csv'),
          sh(
            `awk -F, 'NR > 1 {s += $2} END {printf "%.3f\\n", 100 * (1 - (s + ${DOWN_MIN}) / ${MONTH_MIN})}' status/history.csv > answers/uptime.txt`,
          ),
        ],
        note: `${UPTIME}. 보고한 99.99 가 아니고, 약속한 99.9 보다도 낮아요.`,
      },
      {
        label: '계약대로 돌려줄 돈을 black_credits(client_id, amount) 에 넣기',
        hint: "`INSERT INTO black_credits SELECT id, FLOOR(fee * 0.1) FROM black_clients WHERE plan = 'sla';`",
        check: [
          {
            sql: 'SELECT client_id, amount FROM black_credits ORDER BY client_id',
            rows: CLIENTS.filter((c) => c[2] === 'sla').map((c) => [String(c[0]), String(Math.floor(c[3] / 10))]),
          },
        ],
        solve: [sql("INSERT INTO black_credits SELECT id, FLOOR(fee * 0.1) FROM black_clients WHERE plan = 'sla';")],
        note: '고객이 먼저 청구하기 전에 우리가 계산해서 드려요. 그게 약속이에요.',
      },
      {
        label: `${NOTICE_FILE} 에 앞에서 찾은 숫자로 "시작: HH:MM", "끝: HH:MM", "영향: N명", "조치: …" 네 줄을 써서 main 에 커밋`,
        hint: `시각은 answers/window.txt, 사람 수는 answers/users.txt 에 있어요: \`echo "시작: <첫분>" > ${NOTICE_FILE}\` 다음 줄은 \`>>\` 로. 그리고 \`git add ${NOTICE_FILE}\`, \`git commit -m "docs: 새벽 장애 공지"\``,
        check: [
          {
            gitFile: {
              ref: 'main',
              file: NOTICE_FILE,
              contains: [`시작: ${hhmm(DOWN.from)}`, `끝: ${hhmm(DOWN.to)}`, `영향: ${USERS}명`, '조치: '],
            },
          },
        ],
        solve: [
          sh(`echo "시작: ${hhmm(DOWN.from)}" > ${NOTICE_FILE}`),
          sh(`echo "끝: ${hhmm(DOWN.to)}" >> ${NOTICE_FILE}`),
          sh(`echo "영향: ${USERS}명" >> ${NOTICE_FILE}`),
          sh(`echo "조치: 사라진 주문 ${LOST.length}건 안내, 메모리 한도 조정" >> ${NOTICE_FILE}`),
          sh(`git add ${NOTICE_FILE}`),
          sh('git commit -m "docs: 새벽 장애 공지"'),
        ],
        note: '언제부터 언제까지, 몇 명이, 무엇을 했는지. 변명은 없어도 돼요.',
      },
    ],
  }
})

// ── 안 되는 백업: 매일 "정상" 이었는데 한 조각이 깨져 있다 ──

const untestedBackup = dealt((pick): BlackSpec => {
  /** The piece that went bad. The change log covers for either one. */
  const BAD_PART = pick(2, 3, 2, 3)
  interface Row {
    id: number
    customer: string
    amount: number
    status: string
  }
  interface Change extends Row {
    seq: number
    op: 'I' | 'U' | 'D'
    at: string
    who: string
  }
  const br = rand(pick(3107, 3108, 3109, 3110))
  const NAMES = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아라']
  const stamp = (seq: number) => {
    const m = (seq - 100) * 37
    return `2026-12-${pad(18 + Math.floor(m / 1440))} ${hhmm(m % 1440)}`
  }
  const state = new Map<number, Row>()
  const FULL: Row[] = Array.from({ length: 26 }, (_, i) => ({
    id: i + 1,
    customer: br.pick(NAMES),
    amount: br.int(8, 60) * 1000,
    status: i % 6 === 5 ? 'cart' : i % 2 ? 'paid' : 'shipped',
  }))
  for (const r of FULL) state.set(r.id, r)
  const CHANGES: Change[] = []
  const change = (op: Change['op'], row: Row, who: string, at?: string) => {
    const seq = 101 + CHANGES.length
    CHANGES.push({ ...row, seq, op, who, at: at ?? stamp(seq) })
    if (op === 'D') state.delete(row.id)
    else state.set(row.id, row)
  }
  let nextOrder = 27
  const traffic = (n: number) => {
    for (let i = 0; i < n; i++) {
      const rows = [...state.values()]
      if (i % 3 === 0) {
        const id = nextOrder++
        change(
          'I',
          { id, customer: br.pick(NAMES), amount: br.int(8, 60) * 1000, status: br.pick(['cart', 'paid']) },
          'app',
        )
      } else if (i % 11 === 5) change('D', br.pick(rows), 'cs')
      else {
        const r = br.pick(rows)
        change('U', r.status === 'cart' ? { ...r, status: 'paid' } : { ...r, amount: r.amount + 1000 }, 'app')
      }
    }
  }
  /** A cleanup run deletes many rows in one moment. */
  const cleanup = (rows: Row[]) => {
    const at = stamp(101 + CHANGES.length)
    for (const r of rows) change('D', r, 'cleanup', at)
    return at
  }
  traffic(24)
  cleanup([...state.values()].filter((r) => r.status === 'cart').slice(0, 3)) // the job doing its real work
  traffic(pick(40, 44, 37, 42))
  const BAD_SEQ = 101 + CHANGES.length
  const VICTIMS = [...state.values()].filter((r) => r.status !== 'cart').slice(4, pick(18, 16, 17, 19))
  const BAD_AT = cleanup(VICTIMS)
  traffic(12)
  const LIVE = [...state.values()].sort((a, b) => a.id - b.id)
  const RIGHT = [...LIVE, ...VICTIMS].sort((a, b) => a.id - b.id)
  /** inc-1: 101–120, inc-2: 121–140, inc-3: 141–160. The change log keeps from 114 on. */
  const incOf = (n: number) => CHANGES.filter((c) => c.seq > 100 + (n - 1) * 20 && c.seq <= 100 + n * 20)
  const WAL = CHANGES.filter((c) => c.seq >= 114)
  const BROKEN = incOf(BAD_PART)
    .filter((_, i) => i % 6 !== 2)
    .map((c, i) => (i % 5 === 1 ? { ...c, amount: 0 } : c))
  const total = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0)
  const rowSql = (r: Row) => `(${r.id}, '${r.customer}', ${r.amount}, '${r.status}')`
  const incSql = (part: string) => (c: Change) =>
    `('${part}', ${c.seq}, '${c.op}', ${c.id}, '${c.customer}', ${c.amount}, '${c.status}')`
  const BACKUP_SQL = `DROP TABLE IF EXISTS black_orders, black_restored, black_backup_full, black_backup_inc, black_manifest, black_changelog CASCADE;
CREATE TABLE black_orders (id INT PRIMARY KEY, customer TEXT, amount INT, status TEXT);
INSERT INTO black_orders VALUES ${LIVE.map(rowSql).join(', ')};
CREATE TABLE black_backup_full (id INT, customer TEXT, amount INT, status TEXT);
INSERT INTO black_backup_full VALUES ${FULL.map(rowSql).join(', ')};
CREATE TABLE black_backup_inc (part TEXT, seq INT, op TEXT, id INT, customer TEXT, amount INT, status TEXT);
INSERT INTO black_backup_inc VALUES ${[1, 2, 3].flatMap((n) => (n === BAD_PART ? BROKEN : incOf(n)).map(incSql(`inc-${n}`))).join(', ')};
CREATE TABLE black_manifest (part TEXT, rows INT, total BIGINT);
INSERT INTO black_manifest VALUES ('full', ${FULL.length}, ${total(FULL)}), ${[1, 2, 3].map((n) => `('inc-${n}', ${incOf(n).length}, ${total(incOf(n))})`).join(', ')};
CREATE TABLE black_changelog (seq INT, at TIMESTAMP, who TEXT, op TEXT, id INT, customer TEXT, amount INT, status TEXT);
INSERT INTO black_changelog VALUES ${WAL.map((c) => `(${c.seq}, '${c.at}', '${c.who}', '${c.op}', ${c.id}, '${c.customer}', ${c.amount}, '${c.status}')`).join(', ')};`
  const MATCH_SQL =
    'SELECT m.part, m.rows, COUNT(i.*) AS got, m.total, SUM(i.amount) AS got_total FROM black_manifest m JOIN black_backup_inc i ON i.part = m.part GROUP BY m.part, m.rows, m.total ORDER BY m.part;'
  const RESTORE_SQL = `CREATE TABLE black_restored AS WITH steps AS (SELECT 100 AS seq, 'I' AS op, id, customer, amount, status FROM black_backup_full UNION ALL SELECT seq, op, id, customer, amount, status FROM black_backup_inc WHERE part = 'inc-1' UNION ALL SELECT seq, op, id, customer, amount, status FROM black_changelog WHERE NOT (who = 'cleanup' AND seq >= ${BAD_SEQ})), latest AS (SELECT DISTINCT ON (id) * FROM steps ORDER BY id, seq DESC) SELECT id, customer, amount, status FROM latest WHERE op <> 'D';`

  const VERIFY_BUG = `    problems = []
    for part in manifest:
        if part['name'] not in parts:
            problems.append(f"{part['name']}: 없음")
    return problems
`
  const VERIFY_FIX = `    problems = []
    for part in manifest:
        rows = parts.get(part['name'])
        if rows is None:
            problems.append(f"{part['name']}: 없음")
        elif len(rows) != part['rows']:
            problems.append(f"{part['name']}: 줄 수")
        elif sum(r['amount'] for r in rows) != part['total']:
            problems.append(f"{part['name']}: 합계")
    newest = max((p['at'] for p in manifest), default=None)
    if newest is None or now - newest > limit:
        problems.append('오래됨')
    return problems
`
  const VERIFY_PY = `"""백업 확인. 매일 아침 이 결과가 비어 있으면 "백업 정상" 이라고 보고해요."""


def verify(manifest, parts, now, limit=26 * 3600):
    """문제 목록을 돌려줘요. 비어 있으면 정상.

    manifest: [{'name', 'rows', 'total', 'at'}], 백업을 뜰 때 적어 둔 것 (at 은 초).
    parts: {이름: [{'amount': …}, …]}, 지금 저장소에 있는 조각들.

    '이름: 없음'  조각이 없다
    '이름: 줄 수' 줄 수가 다르다
    '이름: 합계'  줄 수는 같은데 금액 합계가 다르다
    '오래됨'      가장 새 조각이 limit 초보다 오래됐거나, 적힌 조각이 하나도 없다
    """
${VERIFY_BUG}`
  const TEST_VERIFY = `"""verify.py 테스트. 실행: python3 test_verify.py (테스트는 고치지 마세요)"""
from verify import verify

HOUR = 3600
rows = [{'amount': 1000}, {'amount': 2500}]
plan = [
    {'name': 'full', 'rows': 2, 'total': 3500, 'at': 0},
    {'name': 'inc-1', 'rows': 2, 'total': 3500, 'at': 24 * HOUR},
]
good = {'full': rows, 'inc-1': rows}
assert verify(plan, good, 25 * HOUR) == [], '멀쩡한 백업은 문제가 없어요'
assert verify(plan, {'full': rows}, 25 * HOUR) == ['inc-1: 없음']
short = {'full': rows, 'inc-1': rows[:1]}
assert verify(plan, short, 25 * HOUR) == ['inc-1: 줄 수'], '파일이 있다고 백업이 있는 건 아니에요. 줄 수를 세 봐요'
zero = {'full': rows, 'inc-1': [{'amount': 0}, {'amount': 2500}]}
assert verify(plan, zero, 25 * HOUR) == ['inc-1: 합계'], '줄 수가 같아도 내용이 다를 수 있어요'
assert verify(plan, {'full': [], 'inc-1': rows}, 25 * HOUR) == ['full: 줄 수'], '빈 조각도 조각이 아니에요'
assert verify(plan, good, 51 * HOUR) == ['오래됨'], '백업이 멈춘 날도 어제 파일은 그대로 있어요'
assert verify([], {}, HOUR) == ['오래됨'], '적힌 게 하나도 없는데 정상일 수는 없어요'
print('OK — verify')
`
  const AUDIT_HEADS = ['사실:', '피해:', '조치:']

  return {
    id: 'black-untested-backup',
    title: '백업 정상이라고 써요',
    summary:
      '감사 자료에 "백업 정상" 이라고 쓰라는 날, 정리 배치가 주문을 지웠다. ⟦백업 한 조각은 깨져 있다. 온전한 조각과 변경 기록을 이어 붙여 사고만 뺀 상태를 되살리고, "파일이 있으면 정상" 이던 확인 프로그램을 고친다.¦남은 것으로 주문을 되살리고, "정상" 이 정말 정상이게 한다.⟧',
    rank: 'senior',
    skill: 'SQL',
    chapter: 'sql-restore',
    tool: 'sql',
    culture: '백업은 복구해 봐야 백업이다',
    names: ['black_restored', 'verify.py', 'AUDIT.md'],
    order:
      '감사 자료에 "백업: 매일 정상" 한 줄만 써. 확인 프로그램이 매일 정상이라고 하잖아. 아 그리고 주문 몇 개가 안 보인다는데, 그것도 그 백업으로 어떻게 해 봐. 그사이 들어온 주문은 건드리지 말고.',
    advice:
      '`backup.md` 부터 읽어요. 마지막 백업으로 통째로 되돌리면 사고 뒤의 주문이 사라져요. 온전한 조각만 골라 변경 기록과 이어 붙이고, 사고 하나만 빼요. 그 정리 배치는 며칠 전에 제 할 일을 한 적도 있어요.',
    done: [
      `${VICTIMS.length}건이 돌아왔네. 매일 정상이라던 건… 파일이 있는지만 봤다고. 감사 자료, 사실대로 내.`,
      '감사관이 "이 회사는 복구를 해 봤군요" 라고 했대요. 이제 매주 금요일에 진짜로 되살려 봐요.',
    ],
    files: {
      ...ANSWERS,
      'backup.md': `# 백업 (문서는 이게 전부)

- black_backup_full: 12월 18일 0시의 주문 전체. 순번 100 까지 담겼다.
- black_backup_inc: 그 뒤의 변경을 20개씩 담은 조각 inc-1 (101~120), inc-2 (121~140), inc-3 (141~160).
- black_manifest: 조각을 뜰 때 센 줄 수와 금액 합계.
- black_changelog: DB 가 남기는 변경 기록. 며칠 지나면 앞에서부터 지워진다. 순번은 조각과 같은 번호다.
- 변경 한 줄 = 그 뒤의 모습 (op: I 넣기, U 고치기, D 지우기. D 는 지우기 전의 모습).
`,
      'verify.py': VERIFY_PY,
      'test_verify.py': TEST_VERIFY,
    },
    setup: [{ sql: BACKUP_SQL }],
    steps: [
      {
        label: 'black_manifest 와 맞지 않는 조각 → answers/broken.txt',
        hint: `조각마다 줄 수와 합계를 적어 둔 값과 견줘요: \`${MATCH_SQL}\` 다른 조각의 이름을 \`echo\` 로 적어요.`,
        check: [{ answer: `inc-${BAD_PART}`, file: 'answers/broken.txt' }],
        solve: [sh('cat backup.md'), sql(MATCH_SQL), sh(`echo inc-${BAD_PART} > answers/broken.txt`)],
        note: '줄도 모자라고 금액이 0 인 것도 있어요. 그런데 파일은 있으니 매일 아침 "정상" 이었어요.',
      },
      {
        label: '주문을 한꺼번에 잘못 지운 변경의 첫 순번 (seq) → answers/seq.txt',
        hint: "`SELECT at, who, COUNT(*), MIN(seq), STRING_AGG(DISTINCT status, ' ') FROM black_changelog WHERE op = 'D' GROUP BY at, who ORDER BY at;` 버려진 장바구니 (cart) 를 지운 건 제 할 일이고, 결제된 주문을 지운 쪽이 사고예요.",
        check: [{ answer: String(BAD_SEQ), file: 'answers/seq.txt' }],
        solve: [
          sql(
            "SELECT at, who, COUNT(*), MIN(seq), STRING_AGG(DISTINCT status, ' ') FROM black_changelog WHERE op = 'D' GROUP BY at, who ORDER BY at;",
          ),
          sh(`echo ${BAD_SEQ} > answers/seq.txt`),
        ],
        note: `${BAD_AT.slice(5, 16)} 에 ${VICTIMS.length}건. 같은 배치가 그 전에는 장바구니만 지웠어요. 이름만 보고 모두 빼면 지워져야 할 것까지 살아나요.`,
      },
      {
        label:
          '표 black_restored(id, customer, amount, status): 사고만 없었다면 지금 있어야 할 주문 전체 (사고 뒤의 변경도 담아서)',
        hint: `전체 백업 → 온전한 inc-1 → 변경 기록 순으로 이어 붙이고, 사고의 삭제만 빼고, 주문마다 가장 늦은 순번을 골라요 (\`DISTINCT ON (id) … ORDER BY id, seq DESC\`). 마지막이 D 면 없는 주문이에요: \`${RESTORE_SQL}\``,
        check: [
          {
            sql: 'SELECT id, customer, amount, status FROM black_restored ORDER BY id',
            rows: RIGHT.map((r) => [String(r.id), r.customer, String(r.amount), r.status]),
          },
        ],
        solve: [sql(RESTORE_SQL), sql('SELECT COUNT(*), SUM(amount) FROM black_restored;')],
        note: `깨진 조각 inc-${BAD_PART} 의 자리는 변경 기록이 덮어 줬어요. 기록이 며칠만 더 일찍 지워졌다면 그 하루는 영영 없었어요.`,
      },
      {
        label: 'black_orders 에 사라진 주문만 되돌려 넣기 (있는 주문은 그대로)',
        hint: '`INSERT INTO black_orders SELECT * FROM black_restored r WHERE NOT EXISTS (SELECT 1 FROM black_orders o WHERE o.id = r.id);`',
        check: [
          {
            sqlSame: {
              sql: 'SELECT id, customer, amount, status FROM black_orders ORDER BY id',
              expected: `SELECT * FROM (VALUES ${RIGHT.map(rowSql).join(', ')}) v ORDER BY 1`,
            },
          },
        ],
        solve: [
          sql(
            'INSERT INTO black_orders SELECT * FROM black_restored r WHERE NOT EXISTS (SELECT 1 FROM black_orders o WHERE o.id = r.id);',
          ),
          sql('SELECT COUNT(*) FROM black_orders;'),
        ],
        note: '표를 통째로 바꿔치기하지 않았으니, 되돌리는 동안에도 새 주문은 계속 들어와요.',
      },
      {
        label:
          'verify.py 고치기: ⟦줄 수 · 합계 · 오래된 정도까지 봐야 정상¦깨진 백업도 정상이라고 한다⟧ (test_verify.py)',
        hint: "`parts.get(이름)` 이 None 이면 없음, `len(rows)` 가 다르면 줄 수, `sum(r['amount'] for r in rows)` 가 다르면 합계. 끝에서 가장 새 `at` 이 limit 보다 오래됐거나 적힌 게 없으면 '오래됨'. `python3 test_verify.py`",
        check: [{ pythonPass: 'test_verify.py' }],
        solve: [edit('verify.py', VERIFY_BUG, VERIFY_FIX), sh('python3 test_verify.py')],
        note: '"매일 정상" 은 거짓말이 아니었어요. 물어보는 것이 잘못됐을 뿐이에요.',
      },
      {
        label: `AUDIT.md: "${AUDIT_HEADS.join('", "')}" 로 시작하는 세 줄. 사실에는 깨진 조각 이름, 피해에는 지워진 주문 수 (숫자)`,
        hint: '`echo "사실: 백업 조각 inc-… 이 깨져 있었다" > AUDIT.md`, 다음 줄은 `>>`. 조각 이름은 1번에서 찾은 것, 지워진 수는 2번에서 본 COUNT 예요.',
        check: [
          { file: 'AUDIT.md', contains: '사실: ' },
          { file: 'AUDIT.md', contains: `inc-${BAD_PART}` },
          { file: 'AUDIT.md', contains: '피해: ' },
          { file: 'AUDIT.md', contains: String(VICTIMS.length) },
          { file: 'AUDIT.md', contains: '조치: ' },
        ],
        solve: [
          sh(`echo "사실: 백업 조각 inc-${BAD_PART} 이 깨져 있었고, 확인 프로그램은 파일이 있는지만 봤다" > AUDIT.md`),
          sh(`echo "피해: 정리 배치가 주문 ${VICTIMS.length}건을 지웠고 모두 되살렸다" >> AUDIT.md`),
          sh('echo "조치: 확인 프로그램을 고치고 매주 금요일 복구를 연습한다" >> AUDIT.md'),
        ],
        note: '감사는 흠이 없는지가 아니라, 흠을 어떻게 다루는지를 봐요.',
      },
    ],
  }
})

export const hardSenior: Dealt[] = [oncallRoster, hiddenOutage, untestedBackup]
