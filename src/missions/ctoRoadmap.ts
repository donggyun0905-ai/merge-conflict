import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** Next year's ideas, scored with RICE, and the team's capacity to build some of them. */
export const ROADMAP_DIR = `${HOME}/roadmap`
export const SCRIPT = `${ROADMAP_DIR}/rice.py`
export const TEST = `${ROADMAP_DIR}/test_rice.py`
export const LIST = `${ROADMAP_DIR}/ideas.csv`
export const TEMPLATE = `${HOME}/templates/roadmap.md`
export const ROADMAP = `${ROADMAP_DIR}/ROADMAP-2027-H1.md`
/** Person-months the team can build in the first half. */
export const CAPACITY = 8
/** The CEO's own idea. */
export const PET = 'R-5'

interface Idea {
  id: string
  title: string
  /** Users it reaches in a quarter. */
  reach: number
  /** 0.25 (작음) … 3 (아주 큼). */
  impact: number
  /** 0.5 … 1: how sure we are of the numbers above. */
  confidence: number
  /** Person-months to build. */
  effort: number
}

export const IDEAS: Idea[] = [
  { id: 'R-1', title: '출근길 알림 개인화', reach: 40000, impact: 2, confidence: 0.8, effort: 4 },
  { id: 'R-2', title: '유료 구독 플랜', reach: 8000, impact: 3, confidence: 0.5, effort: 6 },
  { id: 'R-3', title: '지하철 혼잡도 연동', reach: 30000, impact: 1, confidence: 0.8, effort: 2 },
  { id: 'R-4', title: '앱 첫 화면 속도 개선', reach: 50000, impact: 0.5, confidence: 1, effort: 1 },
  { id: 'R-5', title: '메타버스 사옥 (대표님 제안)', reach: 2000, impact: 3, confidence: 0.5, effort: 8 },
  { id: 'R-6', title: '스크린리더 접근성 개선', reach: 6000, impact: 2, confidence: 1, effort: 2 },
]

export const rice = (i: Idea) => (i.reach * i.impact * i.confidence) / i.effort

/** The rule rice.py follows: best score first, take what fits the capacity, skip what doesn't. */
export function plan(capacity = CAPACITY): { picked: string[]; skipped: string[] } {
  const picked: string[] = []
  const skipped: string[] = []
  let used = 0
  for (const i of [...IDEAS].sort((a, b) => rice(b) - rice(a))) {
    if (used + i.effort <= capacity) {
      picked.push(i.id)
      used += i.effort
    } else skipped.push(i.id)
  }
  return { picked, skipped }
}

const TODO = `def rice(idea):
    """RICE 점수 = 도달(reach) × 영향(impact) × 확신(confidence) ÷ 노력(effort)."""
    # TODO
    raise NotImplementedError('rice 를 채워 주세요')


def plan(ideas, capacity):
    """(할 것, 안 할 것). 점수 높은 순으로 보며, 남은 인월(capacity)에 들어가면 하고 아니면 뺀다."""
    # TODO
    raise NotImplementedError('plan 을 채워 주세요')
`

const DONE = `def rice(idea):
    """RICE 점수 = 도달(reach) × 영향(impact) × 확신(confidence) ÷ 노력(effort)."""
    return idea['reach'] * idea['impact'] * idea['confidence'] / idea['effort']


def plan(ideas, capacity):
    """(할 것, 안 할 것). 점수 높은 순으로 보며, 남은 인월(capacity)에 들어가면 하고 아니면 뺀다."""
    picked, skipped, used = [], [], 0
    for idea in sorted(ideas, key=rice, reverse=True):
        if used + idea['effort'] <= capacity:
            picked.append(idea)
            used += idea['effort']
        else:
            skipped.append(idea)
    return picked, skipped
`

export const RICE_PY = `"""내년 상반기 로드맵 고르기. 실행: python3 rice.py ideas.csv"""
import csv
import sys

CAPACITY = ${CAPACITY}  # 상반기에 쓸 수 있는 인월 (person-month)


def load(path):
    with open(path, encoding='utf-8') as f:
        return [dict(r, reach=int(r['reach']), impact=float(r['impact']),
                     confidence=float(r['confidence']), effort=float(r['effort']))
                for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    picked, skipped = plan(load(sys.argv[1]), CAPACITY)
    print(f'인월 {CAPACITY} · 사용 {sum(i["effort"] for i in picked):g}')
    for i in picked:
        print(f"  한다      {i['id']}  {rice(i):>8,.0f}  {i['effort']:>3g}인월  {i['title']}")
    for i in skipped:
        print(f"  안 한다   {i['id']}  {rice(i):>8,.0f}  {i['effort']:>3g}인월  {i['title']}")
`

export const TEST_PY = `"""rice.py 테스트. 실행: python3 test_rice.py (테스트는 고치지 마세요)"""
from rice import plan, rice


def idea(id, reach, impact, confidence, effort):
    return {'id': id, 'title': id, 'reach': reach, 'impact': impact, 'confidence': confidence, 'effort': effort}


def ids(items):
    return [i['id'] for i in items]


assert rice(idea('a', 1000, 2, 0.5, 2)) == 500, rice(idea('a', 1000, 2, 0.5, 2))

# 영향이 커도 오래 걸리고 확신이 없으면 뒤로
picked, skipped = plan([idea('big', 1000, 3, 0.5, 10), idea('small', 1000, 1, 1, 1)], 20)
assert ids(picked) == ['small', 'big'], ids(picked)

# 인월이 모자라면 빼고, 뒤의 작은 일은 한다
picked, skipped = plan([idea('a', 900, 1, 1, 3), idea('b', 400, 1, 1, 2), idea('c', 100, 1, 1, 1)], 4)
assert ids(picked) == ['a', 'c'] and ids(skipped) == ['b'], (ids(picked), ids(skipped))

print('OK — 테스트 3개 통과')
`

export const TEMPLATE_TEXT = `# 2027 상반기 로드맵

## 한다
(id 와 이유)

## 하지 않는다
(특히 누군가 꼭 하고 싶어 하는 것은 왜 지금이 아닌지)

## 팀에게
(이 로드맵을 팀에 한두 문장으로)
`

const FILLED = `# 2027 상반기 로드맵

## 한다
- R-4 앱 첫 화면 속도 개선: 1인월로 5만 명 (RICE 25,000)
- R-1 출근길 알림 개인화: RICE 16,000
- R-3 지하철 혼잡도 연동: RICE 12,000
8인월 중 7인월.

## 하지 않는다
R-5 메타버스 사옥은 8인월로 상반기 전부를 쓰는데 도달이 2,000명이고 확신이 낮아요 (RICE 375). 대표님께는 하반기에 작은 시험(1인월)으로 수요부터 확인하자고 제안한다. R-6 · R-2 는 하반기 후보.

## 팀에게
상반기는 "매일 쓰는 사람이 바로 느끼는 것" 세 가지에 집중합니다. 빼는 것도 숫자로 정했어요.
`

const csvText = () =>
  [
    'id,title,reach,impact,confidence,effort',
    ...IDEAS.map((i) => `${i.id},${i.title},${i.reach},${i.impact},${i.confidence},${i.effort}`),
  ].join('\n') + '\n'

async function prepare(disk: Disk) {
  await disk.mkdirp(ROADMAP_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [SCRIPT]: RICE_PY,
    [TEST]: TEST_PY,
    [LIST]: csvText(),
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

async function testsPassed(ws: Workspace): Promise<boolean> {
  return ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0) && unchanged(ws, TEST, TEST_PY)
}

async function ranked(ws: Workspace): Promise<boolean> {
  return ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) && unchanged(ws, LIST, csvText())
}

/** Builds what the scores pick, says no to the CEO's idea with a reason, and tells the team. */
export function roadmapOk(doc: string | null): boolean {
  if (!doc) return false
  const yes = sectionBody(doc, '한다')
  const no = sectionBody(doc, '하지 않는다')
  const team = sectionBody(doc, '팀에게')
  if (!yes || !no || !team) return false
  const { picked } = plan()
  return picked.every((id) => yes.includes(id)) && !yes.includes(PET) && no.includes(PET)
}

async function written(ws: Workspace): Promise<boolean> {
  return roadmapOk(await ws.disk.readText(ROADMAP).catch(() => null))
}

export const ctoRoadmap: MissionDef = {
  id: 'cto-roadmap',
  title: '[CTO] 내년 로드맵: 대표님 아이디어를 거절하기',
  summary:
    '내년 상반기에 만들 수 있는 건 8인월. 여섯 개 아이디어를 RICE 점수로 줄 세워 고르고, 점수가 낮은 대표님의 아이디어는 이유와 대안을 붙여 정중히 뺀다.',
  rank: 'CTO',
  skill: 'Python · 제품 전략',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'cto-roadmap',
  names: ['~/roadmap/ROADMAP-2027-H1.md'],
  parSeconds: 720,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'rice.py 의 rice · plan 을 완성해 test_rice.py 통과',
      hint: "`cd ~/roadmap` → `code rice.py`. rice 는 `idea['reach'] * idea['impact'] * idea['confidence'] / idea['effort']`. plan 은 `sorted(ideas, key=rice, reverse=True)` 를 돌며 인월에 들어가면 하고 아니면 빼요. 그다음 `python3 test_rice.py`.",
      check: testsPassed,
    },
    {
      id: 'rank',
      label: '여섯 아이디어 줄 세우기 (python3 rice.py ideas.csv)',
      hint: '`python3 rice.py ideas.csv` — 영향이 가장 큰 아이디어가 맨 위일까요?',
      check: ranked,
    },
    {
      id: 'roadmap',
      label: '로드맵 ROADMAP-2027-H1.md (한다 · 하지 않는다 · 팀에게)',
      hint: '`cp ~/templates/roadmap.md ROADMAP-2027-H1.md` → `code ROADMAP-2027-H1.md`. 한다엔 rice.py 가 "한다" 로 고른 id 를 모두, 하지 않는다엔 R-5 와 이유 · 대안을, 팀에게엔 한두 문장을.',
      check: written,
    },
  ],

  solution: [
    {
      title: '아이디어 보기',
      commands: ['cd ~/roadmap', 'cat ideas.csv', 'cat test_rice.py'],
      text: 'R-5 메타버스 사옥은 영향이 3(최대)이지만 도달 2,000명 · 확신 0.5 · 8인월. 상반기 전부를 써야 해요.',
    },
    {
      title: '점수 계산기 완성',
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: 'RICE: 몇 명에게(R), 얼마나 크게(I), 얼마나 확실히(C), 얼마나 들여서(E).',
    },
    {
      title: '줄 세우기',
      commands: ['python3 test_rice.py', 'python3 rice.py ideas.csv'],
      text: 'R-4 (25,000) → R-1 (16,000) → R-3 (12,000) 로 7인월. R-6 은 2인월이라 넘고, R-5 는 375 로 맨 끝.',
    },
    {
      title: '로드맵 쓰기',
      commands: ['cp ~/templates/roadmap.md ROADMAP-2027-H1.md'],
      edit: { file: ROADMAP, find: TEMPLATE_TEXT, replace: FILLED },
      text: '윗사람의 아이디어를 뺄 때는 숫자와 함께 "언제, 어떻게라면 해 볼 수 있는지" 를 같이 내밀어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '내년 상반기 로드맵을 정할 때예요! 팀이 낸 아이디어 여섯 개가 ~/roadmap/ideas.csv 에 있어요. 쓸 수 있는 건 8인월이에요.',
      },
      {
        from: 'devil',
        text: '…R-5 는 대표님 아이디어입니다. "메타버스 사옥". 저는 아무 말도 안 했습니다. CTO님이 정하시죠.',
        prompt: 'd-pet',
      },
    ],
    steps: {
      rank: [
        {
          from: 'angel',
          text: '줄이 섰네요. 대표님 아이디어가 어디 있는지 보셨죠? 빼더라도 어떻게 말씀드릴지가 중요해요. 양식은 ~/templates/roadmap.md',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '대표님이 "하반기에 1인월로 수요부터 보자" 에 웃으면서 OK 하셨습니다. …솔직히 놀랐습니다.',
      },
      { from: 'angel', text: '팀이 로드맵을 보고 "이건 해 볼 만하다" 래요. 고르는 것만큼 빼는 걸 잘하셨어요.' },
    ],
    prompts: {
      'd-pet': [
        {
          text: '대표님 아이디어도 같은 점수표로 보겠습니다.',
          effects: { devil: 4, angel: 3 },
          reactions: [{ from: 'devil', text: '…그 말, 대표님 앞에서도 하실 수 있으면 됩니다.' }],
        },
        {
          text: '대표님 거니까 일단 넣죠.',
          effects: { devil: -2, angel: -3 },
          reactions: [{ from: 'angel', text: '그러면 팀이 상반기 내내 그것만 하게 돼요. 숫자부터 같이 봐요.' }],
        },
      ],
    },
  },
}
