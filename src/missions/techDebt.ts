import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** The team's list of things that slow them down, and one sprint's worth of days to fix some. */
export const DEBT_DIR = `${HOME}/tech-debt`
export const SCRIPT = `${DEBT_DIR}/debt.py`
export const TEST = `${DEBT_DIR}/test_debt.py`
export const LIST = `${DEBT_DIR}/debt.csv`
export const TEMPLATE = `${HOME}/templates/tech-debt.md`
export const PROPOSAL = `${DEBT_DIR}/PROPOSAL.md`
/** Days the team can give to debt next sprint (20% of 4 people × 10 days, rounded). */
export const BUDGET = 8

interface Debt {
  id: string
  title: string
  /** Hours the team loses to it every month. */
  hoursPerMonth: number
  /** Days it takes to fix. */
  fixDays: number
}

export const DEBTS: Debt[] = [
  { id: 'TD-1', title: '배포 스크립트 수동 단계', hoursPerMonth: 24, fixDays: 2 },
  { id: 'TD-2', title: '레거시 출근길 앱 전면 재작성', hoursPerMonth: 30, fixDays: 40 },
  { id: 'TD-3', title: '느린 통합 테스트 (25분)', hoursPerMonth: 40, fixDays: 4 },
  { id: 'TD-4', title: '로그 포맷 제각각', hoursPerMonth: 6, fixDays: 1 },
  { id: 'TD-5', title: '관리자 페이지 디자인 낡음', hoursPerMonth: 2, fixDays: 3 },
  { id: 'TD-6', title: '배치 재시도 수동', hoursPerMonth: 10, fixDays: 2 },
]

/** Hours saved per month for each day spent fixing. */
const score = (d: Debt) => d.hoursPerMonth / d.fixDays

/** The rule debt.py follows: best score first, take what fits the budget, skip what doesn't. */
export function choose(budget = BUDGET): { picked: string[]; skipped: string[] } {
  const picked: string[] = []
  const skipped: string[] = []
  let used = 0
  for (const d of [...DEBTS].sort((a, b) => score(b) - score(a))) {
    if (used + d.fixDays <= budget) {
      picked.push(d.id)
      used += d.fixDays
    } else skipped.push(d.id)
  }
  return { picked, skipped }
}

const TODO = `def score(item):
    """고치는 데 하루 쓰면 한 달에 몇 시간을 아끼나 (월 손실 시간 ÷ 고치는 데 드는 일수)."""
    # TODO
    raise NotImplementedError('score 를 채워 주세요')


def choose(items, budget_days):
    """(고를 것, 미룰 것). 점수 높은 순으로 보며, 예산(일)에 들어가면 고르고 아니면 미룬다."""
    # TODO
    raise NotImplementedError('choose 를 채워 주세요')
`

const DONE = `def score(item):
    """고치는 데 하루 쓰면 한 달에 몇 시간을 아끼나 (월 손실 시간 ÷ 고치는 데 드는 일수)."""
    return item['hours_per_month'] / item['fix_days']


def choose(items, budget_days):
    """(고를 것, 미룰 것). 점수 높은 순으로 보며, 예산(일)에 들어가면 고르고 아니면 미룬다."""
    picked, skipped, used = [], [], 0
    for item in sorted(items, key=score, reverse=True):
        if used + item['fix_days'] <= budget_days:
            picked.append(item)
            used += item['fix_days']
        else:
            skipped.append(item)
    return picked, skipped
`

export const DEBT_PY = `"""기술 부채 고르기. 실행: python3 debt.py debt.csv

팀이 매달 잃는 시간과 고치는 데 드는 날을 비교해, 다음 스프린트 예산 안에서 무엇을 먼저 갚을지 정한다.
"""
import csv
import sys

BUDGET_DAYS = ${BUDGET}  # 다음 스프린트에 부채에 쓸 수 있는 날 (팀 시간의 20%)


def load(path):
    with open(path, encoding='utf-8') as f:
        return [dict(row, hours_per_month=int(row['hours_per_month']), fix_days=int(row['fix_days']))
                for row in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    items = load(sys.argv[1])
    picked, skipped = choose(items, BUDGET_DAYS)
    print(f'예산 {BUDGET_DAYS}일 · 사용 {sum(i["fix_days"] for i in picked)}일')
    for i in picked:
        print(f"  갚음  {i['id']}  {score(i):5.1f}시간/일  {i['fix_days']:>2}일  {i['title']}")
    for i in skipped:
        print(f"  미룸  {i['id']}  {score(i):5.1f}시간/일  {i['fix_days']:>2}일  {i['title']}")
`

export const TEST_PY = `"""debt.py 테스트. 실행: python3 test_debt.py (테스트는 고치지 마세요)"""
from debt import choose, score


def item(id, hours, days):
    return {'id': id, 'title': id, 'hours_per_month': hours, 'fix_days': days}


def ids(items):
    return [i['id'] for i in items]


# 1. 점수 = 월 손실 시간 ÷ 고치는 날
assert score(item('a', 30, 3)) == 10, '30시간 ÷ 3일 = 10'

# 2. 손실이 커도 오래 걸리면 뒤로: 효율 순서
picked, skipped = choose([item('big', 50, 25), item('quick', 10, 1)], 30)
assert ids(picked) == ['quick', 'big'], ids(picked)

# 3. 예산에 안 들어가면 미루고, 뒤의 작은 일은 고른다
picked, skipped = choose([item('a', 40, 5), item('b', 9, 3), item('c', 2, 1)], 6)
assert ids(picked) == ['a', 'c'] and ids(skipped) == ['b'], (ids(picked), ids(skipped))

print('OK — 테스트 3개 통과')
`

export const TEMPLATE_TEXT = `# 기술 부채 상환 제안 (다음 스프린트)

## 고른 것
(항목 id 와 이유: 하루 고치면 한 달에 몇 시간 아끼나)

## 미루는 것
(특히 큰 것은 왜 지금이 아닌지)

## 기대 효과
(한 달에 아끼는 시간)
`

const FILLED = `# 기술 부채 상환 제안 (다음 스프린트)

## 고른 것
- TD-1 배포 스크립트 수동 단계: 2일 들여 매달 24시간 (하루당 12시간)
- TD-3 느린 통합 테스트: 4일 들여 매달 40시간 (하루당 10시간)
- TD-4 로그 포맷 정리: 1일 들여 매달 6시간
예산 8일 중 7일.

## 미루는 것
TD-2 레거시 앱 재작성은 매달 30시간을 잃지만 40일이 걸려요 (하루당 0.75시간). 지금은 손해예요. TD-6 · TD-5 는 다음 스프린트에.

## 기대 효과
한 달에 70시간 (팀원 한 명의 거의 2주) 을 돌려받아요.
`

const csvText = () =>
  ['id,title,hours_per_month,fix_days', ...DEBTS.map((d) => `${d.id},${d.title},${d.hoursPerMonth},${d.fixDays}`)].join(
    '\n',
  ) + '\n'

async function prepare(disk: Disk) {
  await disk.mkdirp(DEBT_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [SCRIPT]: DEBT_PY,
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

/** Picks what the rule picks, says why the big rewrite waits, and puts a number on the gain. */
export function proposalOk(doc: string | null): boolean {
  if (!doc) return false
  const picked = sectionBody(doc, '고른 것')
  const later = sectionBody(doc, '미루는 것')
  const gain = sectionBody(doc, '기대 효과')
  if (!picked || !later || !gain) return false
  const { picked: want } = choose()
  const saved = DEBTS.filter((d) => want.includes(d.id)).reduce((s, d) => s + d.hoursPerMonth, 0)
  return (
    want.every((id) => picked.includes(id)) &&
    !picked.includes('TD-2') &&
    later.includes('TD-2') &&
    gain.includes(String(saved))
  )
}

async function proposed(ws: Workspace): Promise<boolean> {
  return proposalOk(await ws.disk.readText(PROPOSAL).catch(() => null))
}

export const techDebt: MissionDef = {
  id: 'lead-tech-debt',
  title: '갚을 부채는 많고, 시간은 8일',
  summary:
    '팀이 "이거 때문에 느려요" 라고 적어 둔 기술 부채 여섯 개. 다음 스프린트 8일로 무엇을 먼저 갚을지 효율로 고르고, 큰 재작성을 왜 미루는지까지 제안한다.',
  rank: '리드',
  skill: 'Python · 기술 부채',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'lead-tech-debt',
  names: ['~/tech-debt/PROPOSAL.md'],
  parSeconds: 720,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'debt.py 의 score · choose 를 완성해 test_debt.py 통과',
      hint: "`cd ~/tech-debt` → `code debt.py`. score 는 `item['hours_per_month'] / item['fix_days']`. choose 는 `sorted(items, key=score, reverse=True)` 를 돌며 예산에 들어가면 고르고 아니면 미뤄요. 그다음 `python3 test_debt.py`.",
      check: testsPassed,
    },
    {
      id: 'rank',
      label: '팀의 부채 목록으로 순위 뽑기 (python3 debt.py debt.csv)',
      hint: '`python3 debt.py debt.csv` — 가장 손실이 큰 게 맨 위일까요?',
      check: ranked,
    },
    {
      id: 'proposal',
      label: '상환 제안 PROPOSAL.md (고른 것 · 미루는 것과 이유 · 아끼는 시간)',
      hint: '`cp ~/templates/tech-debt.md PROPOSAL.md` → `code PROPOSAL.md`. 고른 것엔 debt.py 가 "갚음" 으로 고른 id 를 모두, 미루는 것엔 ⟦TD-2 와¦가장 큰 일과⟧ 이유를, 기대 효과엔 고른 것들의 월 손실 시간 합을.',
      check: proposed,
    },
  ],

  solution: [
    {
      title: '목록 보기',
      commands: ['cd ~/tech-debt', 'cat debt.csv', 'cat test_debt.py'],
      text: '매달 가장 많은 시간을 잃는 건 TD-3 (40시간). 가장 "크게 보이는" 건 TD-2 재작성. 하지만 기준은 하루 들일 때 얼마나 돌려받나.',
    },
    {
      title: '고르는 도구 완성',
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '효율(시간/일) 높은 순으로, 예산에 들어가면 고르고 아니면 미룬다.',
    },
    {
      title: '순위',
      commands: ['python3 test_debt.py', 'python3 debt.py debt.csv'],
      text: 'TD-1 (12시간/일) → TD-3 (10) → TD-4 (6) 를 갚으면 7일. TD-6 은 2일이라 예산을 넘고, TD-2 재작성은 0.75시간/일로 맨 끝.',
    },
    {
      title: '제안 쓰기',
      commands: ['cp ~/templates/tech-debt.md PROPOSAL.md'],
      edit: { file: PROPOSAL, find: TEMPLATE_TEXT, replace: FILLED },
      text: '"재작성하고 싶다" 는 마음은 이해하되, 숫자로 왜 지금이 아닌지 말한다. 그리고 얻는 시간을 숫자로.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '팀원들이 "이것 때문에 느려요" 목록을 ~/tech-debt/debt.csv 에 모아 왔어요. 다음 스프린트에 8일을 부채 갚는 데 쓸 수 있대요. 뭘 먼저 할지 리드님이 정해 주세요!',
      },
      {
        from: 'devil',
        text: '박지훈이 "출근길 앱 전면 재작성" 을 밀고 있다. 마음은 알아. 근데 8일이야. 숫자로 정해.',
        prompt: 'd-debt',
      },
    ],
    steps: {
      rank: [
        {
          from: 'angel',
          text: '순위가 나왔네요. 가장 큰 게 아니라, 들인 날 대비 돌려받는 게 큰 순서예요. 제안서 템플릿은 ~/templates/tech-debt.md',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '박지훈이 "재작성은 하루당 0.75시간이라 지금은 손해" 라는 걸 보고 수긍했다. 대신 테스트 빨라지는 거 제일 기대하더라.',
      },
      { from: 'angel', text: '한 달에 70시간! 팀이 그만큼 숨 쉴 시간을 번 거예요.' },
    ],
    prompts: {
      'd-debt': [
        {
          text: '들인 날 대비 아끼는 시간으로 고르겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 재작성파 설득도 그 숫자로 해.' }],
        },
        {
          text: '재작성이 제일 근본적이니 그걸 시작할까요?',
          effects: { devil: -3 },
          reactions: [{ from: 'devil', text: '40일짜리를 8일에 시작만 하면, 반쯤 된 코드만 하나 더 생긴다.' }],
        },
      ],
    },
  },
}
