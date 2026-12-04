import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** Sprint 48 of the service team the player now leads. */
export const SPRINT_DIR = `${HOME}/sprint-48`
export const PLAN = `${SPRINT_DIR}/plan.py`
export const TEST = `${SPRINT_DIR}/test_plan.py`
export const BACKLOG = `${SPRINT_DIR}/backlog.csv`
export const TEAM = `${SPRINT_DIR}/team.csv`
export const REQUESTS = `${SPRINT_DIR}/requests/planning.csv`
export const PLAN_JSON = `${SPRINT_DIR}/out/plan.json`
export const TEMPLATE = `${HOME}/templates/reply-planning.md`
export const REPLY = `${SPRINT_DIR}/REPLY.md`

interface Item {
  id: string
  title: string
  points: number
  priority: 'P0' | 'P1' | 'P2'
}

export const TEAM_ROWS: [string, number][] = [
  ['박지훈', 8],
  ['최유나', 6],
  ['김하늘', 5],
  ['이서준', 3],
]
export const CAPACITY = TEAM_ROWS.reduce((a, [, n]) => a + n, 0)

export const BACKLOG_ITEMS: Item[] = [
  { id: 'B-101', title: '버스 도착 API 캐시 개선', points: 5, priority: 'P1' },
  { id: 'B-102', title: '정기권 결제 오류 수정', points: 3, priority: 'P0' },
  { id: 'B-103', title: '상담 에이전트 출시', points: 5, priority: 'P0' },
  { id: 'B-104', title: '관리자 페이지 검색', points: 3, priority: 'P2' },
  { id: 'B-105', title: '로그인 2단계 인증', points: 5, priority: 'P1' },
  { id: 'B-106', title: '혼잡도 지도 개선', points: 8, priority: 'P2' },
  { id: 'B-107', title: '배치 실패 알림', points: 2, priority: 'P1' },
]

/** What the planning team wants added two weeks before the deadline. */
export const REQUEST_ITEMS: Item[] = [
  { id: 'R-201', title: '명절 이벤트 배너', points: 3, priority: 'P0' },
  { id: 'R-202', title: '추천 노선 A/B 테스트', points: 5, priority: 'P0' },
]

const csv = (items: Item[]) =>
  ['id,title,points,priority', ...items.map((i) => `${i.id},${i.title},${i.points},${i.priority}`)].join('\n') + '\n'

/** The same rule plan.py should follow: P0 → P1 → P2, file order within, skip what doesn't fit. */
export function planFor(items: Item[], capacity = CAPACITY): { picked: string[]; deferred: string[] } {
  const picked: string[] = []
  const deferred: string[] = []
  let used = 0
  for (const pr of ['P0', 'P1', 'P2'])
    for (const i of items.filter((x) => x.priority === pr)) {
      if (used + i.points <= capacity) {
        picked.push(i.id)
        used += i.points
      } else deferred.push(i.id)
    }
  return { picked, deferred }
}

/** Items the request pushes out of the sprint (planned before, not after). */
export function pushedOut(): string[] {
  const before = planFor(BACKLOG_ITEMS).picked
  const after = planFor([...BACKLOG_ITEMS, ...REQUEST_ITEMS]).picked
  return before.filter((id) => !after.includes(id))
}

const PICK_TODO = `def pick(items, capacity):
    """(담은 것, 미룬 것) 을 돌려준다.

    우선순위 P0 → P1 → P2 순서로, 같은 우선순위는 파일 순서대로 담는다.
    안 들어가는 건 미루고 다음 것을 본다. P0 만으로 용량을 넘으면 OverCapacity.
    """
    # TODO
    raise NotImplementedError('pick 을 채워 주세요')
`

const PICK_DONE = `def pick(items, capacity):
    """(담은 것, 미룬 것) 을 돌려준다.

    우선순위 P0 → P1 → P2 순서로, 같은 우선순위는 파일 순서대로 담는다.
    안 들어가는 건 미루고 다음 것을 본다. P0 만으로 용량을 넘으면 OverCapacity.
    """
    must = sum(i['points'] for i in items if i['priority'] == 'P0')
    if must > capacity:
        raise OverCapacity(f'P0 만 {must}점인데 용량은 {capacity}점이에요')
    picked, deferred, used = [], [], 0
    for priority in PRIORITIES:
        for item in items:
            if item['priority'] != priority:
                continue
            if used + item['points'] <= capacity:
                picked.append(item)
                used += item['points']
            else:
                deferred.append(item)
    return picked, deferred
`

export const PLAN_PY = `"""스프린트 계획. 실행: python3 plan.py backlog.csv [추가 요청.csv ...]

팀 용량(team.csv 의 포인트 합) 안에서 무엇을 할지 정하고 out/plan.json 에 남긴다.
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PRIORITIES = ['P0', 'P1', 'P2']


class OverCapacity(Exception):
    """꼭 해야 하는 일(P0)만으로 용량을 넘을 때."""


def load(path):
    with open(path, encoding='utf-8') as f:
        return [dict(row, points=int(row['points'])) for row in csv.DictReader(f)]


def team_capacity():
    return sum(row['points'] for row in load(os.path.join(HERE, 'team.csv')))


${PICK_TODO}

if __name__ == '__main__':
    items = [item for path in sys.argv[1:] for item in load(path)]
    cap = team_capacity()
    picked, deferred = pick(items, cap)
    used = sum(i['points'] for i in picked)
    print(f'용량 {cap}점 · 계획 {used}점')
    for i in picked:
        print(f"  담음  {i['id']}  {i['priority']}  {i['points']:>2}점  {i['title']}")
    for i in deferred:
        print(f"  미룸  {i['id']}  {i['priority']}  {i['points']:>2}점  {i['title']}")
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with open(os.path.join(HERE, 'out', 'plan.json'), 'w', encoding='utf-8') as f:
        json.dump({'capacity': cap, 'used': used, 'picked': [i['id'] for i in picked],
                   'deferred': [i['id'] for i in deferred]}, f, ensure_ascii=False, indent=2)
`

export const TEST_PY = `"""pick() 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import OverCapacity, pick


def item(id, points, priority):
    return {'id': id, 'title': id, 'points': points, 'priority': priority}


def ids(items):
    return [i['id'] for i in items]


# 1. 우선순위 먼저, 같은 우선순위는 파일 순서
picked, deferred = pick([item('a', 3, 'P2'), item('b', 3, 'P0'), item('c', 3, 'P1')], 6)
assert ids(picked) == ['b', 'c'] and ids(deferred) == ['a'], ids(picked)

# 2. 안 들어가는 건 미루고, 뒤의 작은 일은 담는다
picked, deferred = pick([item('a', 5, 'P1'), item('b', 2, 'P1')], 4)
assert ids(picked) == ['b'] and ids(deferred) == ['a'], ids(picked)

# 3. 꼭 해야 하는 일만으로 넘치면 계획을 세우지 말고 알린다
try:
    pick([item('a', 5, 'P0'), item('b', 5, 'P0')], 8)
except OverCapacity:
    pass
else:
    raise AssertionError('P0 만으로 용량을 넘으면 OverCapacity 를 내야 해요')

print('OK — 테스트 3개 통과')
`

export const TEMPLATE_TEXT = `# 기획팀 요청 회신: 스프린트 48

## 요청
(무엇을 요청받았나)

## 영향
(용량과 숫자로: 넣으면 무엇이 빠지나, 항목 id 로)

## 제안
(선택지: 무엇을 넣고 무엇을 미룰지)
`

const FILLED = `# 기획팀 요청 회신: 스프린트 48

## 요청
명절 이벤트 배너(R-201, 3점) · 추천 노선 A/B 테스트(R-202, 5점) 를 P0 로 추가.

## 영향
팀 용량은 22점이에요. 두 요청(8점)을 넣으면 B-105 로그인 2단계 인증(5점) 과 B-107 배치 실패 알림(2점) 이 이번 스프린트에서 빠져요.

## 제안
1. 배너(R-201)는 넣고, A/B 테스트(R-202)는 스프린트 49 로 미루면 B-105 · B-107 을 지킬 수 있어요.
2. 둘 다 꼭 필요하면 B-105 는 보안 일정이라 49 첫 주에 바로 하겠다는 약속을 같이 남겨 주세요.
`

async function prepare(disk: Disk) {
  await disk.mkdirp(`${SPRINT_DIR}/requests`)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [PLAN]: PLAN_PY,
    [TEST]: TEST_PY,
    [BACKLOG]: csv(BACKLOG_ITEMS),
    [REQUESTS]: csv(REQUEST_ITEMS),
    [TEAM]: ['name,points', ...TEAM_ROWS.map(([n, p]) => `${n},${p}`)].join('\n') + '\n',
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return unchanged(ws, TEST, TEST_PY)
}

/** plan.py ran on the backlog plus the request, and its plan is the one the rule gives. */
async function planned(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === PLAN && r.exitCode === 0)) return false
  if (!(await unchanged(ws, BACKLOG, csv(BACKLOG_ITEMS))) || !(await unchanged(ws, REQUESTS, csv(REQUEST_ITEMS))))
    return false
  try {
    const plan = JSON.parse(await ws.disk.readText(PLAN_JSON))
    const want = planFor([...BACKLOG_ITEMS, ...REQUEST_ITEMS])
    return JSON.stringify(plan.picked) === JSON.stringify(want.picked) && plan.capacity === CAPACITY
  } catch {
    return false
  }
}

/** Names, in numbers, what the request pushes out, and offers a choice. */
export function replyOk(doc: string | null): boolean {
  if (!doc) return false
  const impact = sectionBody(doc, '영향')
  if (!impact || !sectionBody(doc, '요청') || !sectionBody(doc, '제안')) return false
  return pushedOut().every((id) => impact.includes(id)) && impact.includes(String(CAPACITY))
}

async function replied(ws: Workspace): Promise<boolean> {
  return replyOk(await ws.disk.readText(REPLY).catch(() => null))
}

export const sprintPlan: MissionDef = {
  id: 'lead-sprint-plan',
  title: '마감 2주 전, 기획팀이 두 개를 더 넣어 달래요',
  summary:
    '리드의 첫 스프린트. 팀 용량 안에서 계획을 세우는 도구를 만들고, 기획팀의 추가 요청이 무엇을 밀어내는지 숫자로 보여 주는 회신을 쓴다.',
  rank: '리드',
  skill: 'Python · 일정',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-planning',
  names: ['~/sprint-48/REPLY.md'],
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'plan.py 의 pick 을 완성해 test_plan.py 통과',
      hint: '`cd ~/sprint-48` → `code plan.py`. P0 합이 용량보다 크면 `raise OverCapacity(...)`. 그다음 `for priority in PRIORITIES:` 안에서 `for item in items:` 를 돌며 들어가면 `picked`, 아니면 `deferred`. 그다음 `python3 test_plan.py`.',
      check: testsPassed,
    },
    {
      id: 'plan',
      label: '추가 요청까지 넣어 계획 세우기 (python3 plan.py backlog.csv requests/planning.csv)',
      hint: '먼저 `python3 plan.py backlog.csv` 로 요청 전 계획을 보고, `python3 plan.py backlog.csv requests/planning.csv` 로 요청을 넣은 계획을 봐요. 무엇이 "담음" 에서 "미룸" 으로 바뀌었나요?',
      check: planned,
    },
    {
      id: 'reply',
      label: '기획팀 회신 REPLY.md (영향은 숫자와 항목 id 로 · 제안)',
      hint: '`cp ~/templates/reply-planning.md REPLY.md` → `code REPLY.md`. 영향 칸에 팀 용량(점수)과, 요청 때문에 빠지는 항목 id 를 모두 적어요. 제안 칸엔 선택지를.',
      check: replied,
    },
  ],

  solution: [
    {
      title: '판을 보기',
      commands: ['cd ~/sprint-48', 'cat team.csv', 'cat backlog.csv', 'cat requests/planning.csv'],
      text: '팀 용량 22점. 기획팀 요청은 P0 두 개, 8점.',
    },
    {
      title: '계획 도구 완성',
      commands: ['cat test_plan.py'],
      edit: { file: PLAN, find: PICK_TODO, replace: PICK_DONE },
      text: 'P0 → P1 → P2, 같은 우선순위는 파일 순서. 안 들어가면 미루고 다음을 본다. 꼭 해야 하는 일만으로 넘치면 계획 대신 경고를 낸다.',
    },
    {
      title: '요청 전과 후',
      commands: [
        'python3 test_plan.py',
        'python3 plan.py backlog.csv',
        'python3 plan.py backlog.csv requests/planning.csv',
      ],
      text: '요청을 넣으면 B-105 로그인 2단계 인증 · B-107 배치 실패 알림이 빠진다.',
    },
    {
      title: '회신 쓰기',
      commands: ['cp ~/templates/reply-planning.md REPLY.md'],
      edit: { file: REPLY, find: TEMPLATE_TEXT, replace: FILLED },
      text: '"안 돼요" 대신 숫자와 선택지. 무엇을 얻으면 무엇을 잃는지 상대가 고르게 한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '기획팀이 마감 2주 전에 두 개 더 넣어 달란다. 리드 첫 시험이야. 다 넣겠다고 하지도, 무작정 거절하지도 마. ~/sprint-48',
      },
      {
        from: 'angel',
        text: '팀 용량은 team.csv 에 있어요. plan.py 로 요청 전과 후를 비교해 보면, 무엇이 밀리는지 숫자로 보여 줄 수 있어요',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: '계획 도구 완성! 요청 전과 후를 한번 비교해 봐요.' }],
      plan: [
        {
          from: 'angel',
          text: '무엇이 밀리는지 보이죠? 이제 기획팀에 회신을 써요. 템플릿은 ~/templates/reply-planning.md',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '…기획팀이 A/B 테스트는 다음 스프린트로 미루겠대. 숫자로 말하니까 싸울 일이 없지. 그게 리드야.',
      },
      { from: 'angel', text: '팀원들이 야근 안 해도 된다고 좋아해요!' },
    ],
  },
}
