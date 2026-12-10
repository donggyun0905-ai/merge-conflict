/**
 * The in-house coding contest: algorithm problems in JavaScript or Python (data/contestPy.ts), judged by test cases,
 * and the coworkers the player competes against.
 */

export type Level = 'easy' | 'medium' | 'hard'

export interface TestCase {
  args: unknown[]
  expected: unknown
}

export interface ContestProblem {
  id: string
  level: Level
  title: string
  /** Markdown-ish text: paragraphs, `code`, and "- " list lines. */
  statement: string
  /** Starting code in the editor. The function must be called `solution`. */
  template: string
  /** Shown to the player and runnable before submitting. */
  samples: TestCase[]
  /** Only used when grading. */
  hidden: TestCase[]
  /** A correct answer; tests check it passes every case. */
  reference: string
}

export const contestProblems: ContestProblem[] = [
  // ── Easy ──
  {
    id: 'bad-air-days',
    level: 'easy',
    title: '나쁜 공기 날 세기',
    statement: `하루 평균 미세먼지(PM10) 값이 담긴 배열 \`values\` 가 주어져요.
"나쁨" 이상(81 이상)인 날이 며칠인지 반환하세요.`,
    template: `function solution(values) {
  // 81 이상인 값의 개수
  return 0
}`,
    samples: [
      { args: [[20, 81, 150, 80]], expected: 2 },
      { args: [[]], expected: 0 },
    ],
    hidden: [
      { args: [[81, 81, 81]], expected: 3 },
      { args: [[0, 30, 80]], expected: 0 },
      { args: [[200, 10, 95, 81, 79]], expected: 3 },
    ],
    reference: `function solution(values) {
  return values.filter((v) => v >= 81).length
}`,
  },
  {
    id: 'next-bus',
    level: 'easy',
    title: '가장 빨리 오는 버스',
    statement: `정류장의 버스 도착 예정 시간(분) 배열 \`minutes\` 가 주어져요. 0은 "이미 떠남"이라 무시해요.
가장 빨리 오는 버스의 시간을 반환하고, 탈 수 있는 버스가 없으면 -1 을 반환하세요.`,
    template: `function solution(minutes) {
  return -1
}`,
    samples: [
      { args: [[7, 3, 0, 12]], expected: 3 },
      { args: [[0, 0]], expected: -1 },
    ],
    hidden: [
      { args: [[]], expected: -1 },
      { args: [[5]], expected: 5 },
      { args: [[9, 1, 1, 0, 4]], expected: 1 },
    ],
    reference: `function solution(minutes) {
  const ok = minutes.filter((m) => m > 0)
  return ok.length ? Math.min(...ok) : -1
}`,
  },
  {
    id: 'commit-convention',
    level: 'easy',
    title: '커밋 메시지 검사기',
    statement: `커밋 메시지 배열 \`messages\` 가 주어져요. 팀 규칙에 맞는 메시지가 몇 개인지 반환하세요.
- 규칙: \`종류: 내용\` — 종류는 \`feat\`, \`fix\`, \`docs\`, \`chore\` 중 하나
- 콜론 뒤에 공백 한 칸, 그 뒤에 내용이 한 글자 이상`,
    template: `function solution(messages) {
  return 0
}`,
    samples: [
      { args: [['fix: 버그 수정', 'update', 'feat:기능']], expected: 1 },
      { args: [['docs: README 보강', 'chore: 의존성 갱신']], expected: 2 },
    ],
    hidden: [
      { args: [[]], expected: 0 },
      { args: [['fix: ', 'Fix: 대문자', 'refactor: 구조']], expected: 0 },
      { args: [['feat: a', 'fix: b', 'fix:c', 'docs:  d']], expected: 3 },
    ],
    reference: `function solution(messages) {
  return messages.filter((m) => /^(feat|fix|docs|chore): ./.test(m)).length
}`,
  },

  {
    id: 'total-lag',
    level: 'easy',
    title: '컨슈머가 얼마나 밀렸나',
    statement: `컨슈머 그룹의 파티션마다 \`[커밋한 오프셋, 마지막 오프셋]\` 쌍이 배열 \`parts\` 로 주어져요.
밀린 메시지 수(lag)의 합을 반환하세요. 파티션의 lag 는 \`마지막 - 커밋\` 이고, 음수면 0 으로 봐요.`,
    template: `function solution(parts) {
  return 0
}`,
    samples: [
      {
        args: [
          [
            [95, 100],
            [40, 40],
            [7, 30],
          ],
        ],
        expected: 28,
      },
      { args: [[]], expected: 0 },
    ],
    hidden: [
      { args: [[[10, 10]]], expected: 0 },
      {
        args: [
          [
            [120, 100],
            [0, 5],
          ],
        ],
        expected: 5,
      },
      {
        args: [
          [
            [1, 2],
            [3, 5],
            [8, 13],
            [0, 0],
          ],
        ],
        expected: 8,
      },
    ],
    reference: `function solution(parts) {
  return parts.reduce((sum, [committed, end]) => sum + Math.max(0, end - committed), 0)
}`,
  },

  // ── Medium ──
  {
    id: 'worst-station',
    level: 'medium',
    title: '공기가 가장 나쁜 역',
    statement: `출근길 제보 \`reports\` 는 \`[역 이름, pm10]\` 쌍의 배열이에요.
역별 평균 pm10 이 가장 높은 역 이름을 반환하세요. 평균이 같으면 이름이 사전순으로 앞선 역을 반환하세요.`,
    template: `function solution(reports) {
  return ''
}`,
    samples: [
      {
        args: [
          [
            ['강남', 50],
            ['판교', 90],
            ['강남', 70],
          ],
        ],
        expected: '판교',
      },
      {
        args: [
          [
            ['잠실', 40],
            ['홍대입구', 40],
          ],
        ],
        expected: '잠실',
      },
    ],
    hidden: [
      { args: [[['여의도', 10]]], expected: '여의도' },
      {
        args: [
          [
            ['판교', 100],
            ['판교', 0],
            ['강남', 60],
          ],
        ],
        expected: '강남',
      },
      {
        args: [
          [
            ['b', 30],
            ['a', 20],
            ['a', 40],
            ['c', 29],
          ],
        ],
        expected: 'a',
      },
    ],
    reference: `function solution(reports) {
  const sum = new Map()
  for (const [s, v] of reports) {
    const x = sum.get(s) || [0, 0]
    sum.set(s, [x[0] + v, x[1] + 1])
  }
  let best = ''
  let bestAvg = -Infinity
  for (const [s, [t, n]] of [...sum].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (t / n > bestAvg) {
      best = s
      bestAvg = t / n
    }
  }
  return best
}`,
  },
  {
    id: 'dedupe-signups',
    level: 'medium',
    title: '중복 가입 정리',
    statement: `가입 로그의 회원 번호 배열 \`ids\` 가 주어져요. 더블클릭 버그로 같은 번호가 여러 번 들어 있어요.
처음 나온 순서는 지키면서 중복을 뺀 배열을 반환하세요.`,
    template: `function solution(ids) {
  return []
}`,
    samples: [
      { args: [[3, 1, 3, 2, 1]], expected: [3, 1, 2] },
      { args: [[]], expected: [] },
    ],
    hidden: [
      { args: [[5, 5, 5]], expected: [5] },
      { args: [[1, 2, 3]], expected: [1, 2, 3] },
      { args: [[9, 8, 9, 7, 8, 6, 9]], expected: [9, 8, 7, 6] },
    ],
    reference: `function solution(ids) {
  return [...new Set(ids)]
}`,
  },
  {
    id: 'busiest-hour',
    level: 'medium',
    title: '제보가 가장 많은 시간대',
    statement: `제보 시각 배열 \`times\` 가 \`"HH:MM"\` 형식으로 주어져요.
제보가 가장 많은 "시"(0~23, 숫자)를 반환하세요. 같으면 더 이른 시를 반환하세요.`,
    template: `function solution(times) {
  return 0
}`,
    samples: [
      { args: [['08:10', '08:55', '09:00', '18:30']], expected: 8 },
      { args: [['23:59', '00:01']], expected: 0 },
    ],
    hidden: [
      { args: [['07:00']], expected: 7 },
      { args: [['18:00', '18:01', '08:00', '08:30']], expected: 8 },
      { args: [['12:00', '13:00', '13:30', '12:59', '13:10']], expected: 13 },
    ],
    reference: `function solution(times) {
  const n = new Array(24).fill(0)
  for (const t of times) n[Number(t.slice(0, 2))]++
  return n.indexOf(Math.max(...n))
}`,
  },

  {
    id: 'count-sessions',
    level: 'medium',
    title: '방문 세션 세기',
    statement: `클릭 로그 \`events\` 는 \`[회원, 분]\` 쌍의 배열이에요(시간 순서가 아닐 수 있어요). 숫자 \`gap\` 도 주어져요.
같은 회원의 두 클릭 사이가 \`gap\` 분을 **넘으면** 새 세션이 시작돼요. 모든 회원의 세션 수 합을 반환하세요.
- 회원의 첫 클릭은 언제나 세션 하나를 시작해요
- 사이가 정확히 \`gap\` 이면 같은 세션이에요`,
    template: `function solution(events, gap) {
  return 0
}`,
    samples: [
      {
        args: [
          [
            ['a', 0],
            ['a', 10],
            ['a', 50],
            ['b', 5],
          ],
          30,
        ],
        expected: 3,
      },
      { args: [[], 30], expected: 0 },
    ],
    hidden: [
      {
        args: [
          [
            ['a', 50],
            ['a', 0],
            ['a', 30],
          ],
          30,
        ],
        expected: 1,
      },
      {
        args: [
          [
            ['u', 0],
            ['u', 31],
            ['v', 0],
            ['v', 30],
            ['u', 62],
          ],
          30,
        ],
        expected: 4,
      },
      { args: [[['x', 100]], 10], expected: 1 },
    ],
    reference: `function solution(events, gap) {
  const byUser = new Map()
  for (const [user, minute] of events) {
    if (!byUser.has(user)) byUser.set(user, [])
    byUser.get(user).push(minute)
  }
  let sessions = 0
  for (const minutes of byUser.values()) {
    minutes.sort((a, b) => a - b)
    sessions += 1
    for (let i = 1; i < minutes.length; i++) if (minutes[i] - minutes[i - 1] > gap) sessions++
  }
  return sessions
}`,
  },

  // ── Hard ──
  {
    id: 'merge-bookings',
    level: 'hard',
    title: '회의실 예약 합치기',
    statement: `회의실 예약 \`bookings\` 는 \`[시작, 끝]\` (분 단위 정수) 배열이에요. 순서는 섞여 있어요.
겹치거나 맞닿은 예약을 하나로 합친 결과를 시작 시간 순으로 반환하세요.
- 예) \`[60, 90]\` 과 \`[90, 120]\` 은 맞닿아서 \`[60, 120]\``,
    template: `function solution(bookings) {
  return []
}`,
    samples: [
      {
        args: [
          [
            [60, 90],
            [10, 30],
            [80, 100],
          ],
        ],
        expected: [
          [10, 30],
          [60, 100],
        ],
      },
      {
        args: [
          [
            [60, 90],
            [90, 120],
          ],
        ],
        expected: [[60, 120]],
      },
    ],
    hidden: [
      { args: [[]], expected: [] },
      {
        args: [
          [
            [0, 100],
            [10, 20],
            [30, 40],
          ],
        ],
        expected: [[0, 100]],
      },
      {
        args: [
          [
            [5, 6],
            [1, 2],
            [3, 4],
            [2, 3],
          ],
        ],
        expected: [
          [1, 4],
          [5, 6],
        ],
      },
    ],
    reference: `function solution(bookings) {
  const s = [...bookings].sort((a, b) => a[0] - b[0])
  const out = []
  for (const [a, b] of s) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}`,
  },
  {
    id: 'deploy-order',
    level: 'hard',
    title: '배포 순서 정하기',
    statement: `서비스 이름 배열 \`services\` 와 의존 관계 \`deps\` 가 주어져요. \`[a, b]\` 는 "a 를 먼저 배포해야 b 를 배포할 수 있다"는 뜻이에요.
모든 서비스를 배포할 수 있는 순서를 반환하세요. 동시에 배포할 수 있는 게 여럿이면 이름이 사전순으로 앞선 것부터.
순환 의존이 있어서 불가능하면 빈 배열을 반환하세요.`,
    template: `function solution(services, deps) {
  return []
}`,
    samples: [
      {
        args: [
          ['web', 'db', 'api'],
          [
            ['db', 'api'],
            ['api', 'web'],
          ],
        ],
        expected: ['db', 'api', 'web'],
      },
      {
        args: [
          ['a', 'b'],
          [
            ['a', 'b'],
            ['b', 'a'],
          ],
        ],
        expected: [],
      },
    ],
    hidden: [
      { args: [['c', 'b', 'a'], []], expected: ['a', 'b', 'c'] },
      {
        args: [
          ['engram', 'dativus', 'auth', 'gateway'],
          [
            ['auth', 'gateway'],
            ['auth', 'dativus'],
            ['gateway', 'dativus'],
          ],
        ],
        expected: ['auth', 'engram', 'gateway', 'dativus'],
      },
      { args: [['x'], [['x', 'x']]], expected: [] },
    ],
    reference: `function solution(services, deps) {
  const indeg = new Map(services.map((s) => [s, 0]))
  const next = new Map(services.map((s) => [s, []]))
  for (const [a, b] of deps) {
    next.get(a).push(b)
    indeg.set(b, indeg.get(b) + 1)
  }
  const ready = services.filter((s) => indeg.get(s) === 0)
  const out = []
  while (ready.length) {
    ready.sort()
    const s = ready.shift()
    out.push(s)
    for (const t of next.get(s)) {
      indeg.set(t, indeg.get(t) - 1)
      if (indeg.get(t) === 0) ready.push(t)
    }
  }
  return out.length === services.length ? out : []
}`,
  },
  {
    id: 'fewest-stops',
    level: 'hard',
    title: '최소 정거장 경로',
    statement: `지하철 노선 \`links\` 는 서로 바로 이어진 역 쌍 \`[a, b]\` 의 배열이에요 (양방향).
\`from\` 역에서 \`to\` 역까지 (Python 은 \`start\` · \`end\`) 가려면 최소 몇 정거장을 이동해야 하는지 반환하세요.
같은 역이면 0, 갈 수 없으면 -1.`,
    template: `function solution(links, from, to) {
  return -1
}`,
    samples: [
      {
        args: [
          [
            ['강남', '역삼'],
            ['역삼', '선릉'],
            ['강남', '선릉'],
          ],
          '강남',
          '선릉',
        ],
        expected: 1,
      },
      { args: [[['a', 'b']], 'a', 'c'], expected: -1 },
    ],
    hidden: [
      { args: [[], 'a', 'a'], expected: 0 },
      {
        args: [
          [
            ['a', 'b'],
            ['b', 'c'],
            ['c', 'd'],
            ['d', 'e'],
          ],
          'e',
          'a',
        ],
        expected: 4,
      },
      {
        args: [
          [
            ['판교', '정자'],
            ['정자', '미금'],
            ['판교', '양재'],
            ['양재', '강남'],
            ['강남', '역삼'],
          ],
          '미금',
          '역삼',
        ],
        expected: 5,
      },
    ],
    reference: `function solution(links, from, to) {
  if (from === to) return 0
  const g = new Map()
  for (const [a, b] of links) {
    if (!g.has(a)) g.set(a, [])
    if (!g.has(b)) g.set(b, [])
    g.get(a).push(b)
    g.get(b).push(a)
  }
  const dist = new Map([[from, 0]])
  const q = [from]
  while (q.length) {
    const s = q.shift()
    for (const t of g.get(s) || []) {
      if (dist.has(t)) continue
      dist.set(t, dist.get(s) + 1)
      if (t === to) return dist.get(t)
      q.push(t)
    }
  }
  return -1
}`,
  },
  {
    id: 'ttl-dedupe',
    level: 'hard',
    title: '다시 보낸 이벤트 걸러내기',
    statement: `스트림으로 들어오는 이벤트 \`events\` 는 \`[이벤트 id, 초]\` 쌍의 배열이고 시간 순서대로예요. 숫자 \`ttl\` 도 주어져요.
보내는 쪽이 재시도하면 같은 id 가 다시 와요. 중복 저장소는 **받아들인** 이벤트의 id 를 \`ttl\` 초 동안만 기억해요.
- 같은 id 를 받아들인 지 \`ttl\` 초가 안 됐으면 버려요 (버린 이벤트는 기억을 늘리지 않아요)
- \`ttl\` 초 이상 지났으면 새 이벤트로 받아들이고, 그 시각부터 다시 기억해요
받아들인 이벤트 수를 반환하세요.`,
    template: `function solution(events, ttl) {
  return 0
}`,
    samples: [
      {
        args: [
          [
            ['e1', 0],
            ['e2', 1],
            ['e1', 5],
            ['e1', 12],
          ],
          10,
        ],
        expected: 3,
      },
      { args: [[], 60], expected: 0 },
    ],
    hidden: [
      {
        args: [
          [
            ['a', 0],
            ['a', 10],
            ['a', 20],
          ],
          10,
        ],
        expected: 3,
      },
      {
        args: [
          [
            ['p', 0],
            ['p', 9],
            ['p', 18],
            ['q', 18],
          ],
          10,
        ],
        expected: 3,
      },
      {
        args: [
          [
            ['k', 3],
            ['k', 3],
            ['k', 4],
          ],
          1,
        ],
        expected: 2,
      },
    ],
    reference: `function solution(events, ttl) {
  const acceptedAt = new Map()
  let kept = 0
  for (const [id, second] of events) {
    const at = acceptedAt.get(id)
    if (at !== undefined && second - at < ttl) continue
    acceptedAt.set(id, second)
    kept++
  }
  return kept
}`,
  },
]

export const contestProblemById = Object.fromEntries(contestProblems.map((p) => [p.id, p])) as Record<
  string,
  ContestProblem
>

export const levelName: Record<Level, string> = { easy: '쉬움', medium: '보통', hard: '어려움' }

/** Coworkers in the contest. `skill` is the chance to fully solve a medium problem. */
export interface Rival {
  name: string
  team: string
  skill: number
}

export const rivals: Rival[] = [
  { name: '최유나 선임', team: '플랫폼팀', skill: 0.85 },
  { name: '박지훈 대리', team: '서비스팀', skill: 0.65 },
  { name: '김하늘 사원', team: '데이터팀', skill: 0.5 },
  { name: '이서준 인턴', team: '서비스팀', skill: 0.3 },
]
