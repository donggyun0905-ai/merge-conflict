import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 리드 업무 (docs/GAPS_PLAN.md G-9c-5): plan the first month of 정하린, 이서준's new junior. 마도진
 * wants the payment refactor on day one. The lead picks the first week from the team's task list
 * with plan.py (low risk, no production write, fits five days; with tests), then writes the plan:
 * a mentor, day one with the setup task, the first week exactly as planned, a 30-day check-in, and
 * read-only access. Judged by the test run and the document.
 */
export const DIR = `${HOME}/onboarding`
export const TASKS = `${DIR}/tasks.csv`
export const SCRIPT = `${DIR}/plan.py`
export const TEST = `${DIR}/test_plan.py`
export const MEMO = `${DIR}/memo-from-devil.md`
export const TEMPLATE = `${HOME}/templates/onboarding.md`
export const DOC = `${DIR}/ONBOARDING.md`

/** id, title, days, risk, needs. */
const TASK_ROWS: [string, string, number, string, string][] = [
  ['T-1', '개발 환경 세우기 (W-04 문서대로)', 1, 'low', ''],
  ['T-2', 'README 오타 고치기 PR', 0.5, 'low', ''],
  ['T-3', '미세먼지 등급 단위 테스트 추가', 1, 'low', ''],
  ['T-4', '운영 DB 고아 행 정리 스크립트', 2, 'high', 'db-write'],
  ['T-5', '결제 모듈 리팩터링', 5, 'high', ''],
  ['T-6', '즐겨찾기 API 페이지네이션', 3, 'low', 'db-read'],
  ['T-7', 'Kafka 컨슈머 재처리', 4, 'high', ''],
  ['T-8', '대시보드 문구 고치기', 0.5, 'low', ''],
]
/** plan.py's answer: low risk, not db-write, in order, while the days fit in 5. */
export const FIRST_WEEK = ['T-1', 'T-2', 'T-3', 'T-8']
export const HIGH = TASK_ROWS.filter((r) => r[3] === 'high').map((r) => r[0])
const known = new Set(TASK_ROWS.map((r) => r[0]))
const csv = () => ['id,title,days,risk,needs', ...TASK_ROWS.map((r) => r.join(','))].join('\n') + '\n'

const TODO = `def first_week(tasks, budget=5):
    """신입 첫 주에 줄 일의 id 목록 (tasks 순서대로).

    tasks: [{'id': 'T-1', 'days': 1.0, 'risk': 'low', 'needs': ''}, ...]
    고르는 규칙: risk 가 'low' 이고, needs 가 'db-write' 가 아니고,
    지금까지 고른 days 합에 더해도 budget 을 넘지 않으면 고름. 넘으면 그 일만 건너뜀.
    """
    # TODO
    raise NotImplementedError('first_week 를 채워 주세요')
`

const DONE = `def first_week(tasks, budget=5):
    """신입 첫 주에 줄 일의 id 목록 (tasks 순서대로).

    tasks: [{'id': 'T-1', 'days': 1.0, 'risk': 'low', 'needs': ''}, ...]
    고르는 규칙: risk 가 'low' 이고, needs 가 'db-write' 가 아니고,
    지금까지 고른 days 합에 더해도 budget 을 넘지 않으면 고름. 넘으면 그 일만 건너뜀.
    """
    picked = []
    used = 0
    for t in tasks:
        if t['risk'] != 'low' or t['needs'] == 'db-write':
            continue
        if used + t['days'] <= budget:
            picked.append(t['id'])
            used += t['days']
    return picked
`

export const PLAN_PY = `"""신입 첫 주 일 고르기. 실행: python3 plan.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def load(path=os.path.join(HERE, 'tasks.csv')):
    with open(path, encoding='utf-8') as f:
        return [dict(r, days=float(r['days'])) for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    tasks = load()
    week = first_week(tasks)
    print('첫 주:', ', '.join(week))
    later = [t['id'] for t in tasks if t['risk'] == 'low' and t['id'] not in week]
    print('그다음 (30일 안):', ', '.join(later) if later else '없음')
    print('첫 달엔 주지 않음:', ', '.join(t['id'] for t in tasks if t['risk'] != 'low'))
`

export const TEST_PY = `"""first_week() 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import first_week


def t(id, days, risk, needs=''):
    return {'id': id, 'days': days, 'risk': risk, 'needs': needs}


tasks = [t('A', 2, 'low'), t('B', 2, 'high'), t('C', 2, 'low', 'db-write'), t('D', 4, 'low'), t('E', 1, 'low')]
assert first_week([]) == []
assert first_week(tasks) == ['A', 'E']
assert first_week(tasks, 10) == ['A', 'D', 'E']
print('OK — 테스트 3개 통과')
`

const MEMO_TEXT = `# 신입 정하린 (메모, 마도진)

첫날부터 결제 모듈 리팩터링 (T-5) 맡겨. 바로 실전이 최고다.
권한은 귀찮으니 db-write 까지 한 번에 신청해.
`

const TEMPLATE_TEXT = `# 신입 온보딩 계획

## 멘토
(누가, 왜)

## 첫날

## 첫 주
(tasks.csv 의 id 와 함께)

## 30일

## 권한
`

export const FILLED = `# 신입 온보딩 계획: 정하린

## 멘토
이서준. 신입 개발 환경 문서 (W-04) 를 쓴 사람이고, 1년 전 같은 자리에 있었어요.

## 첫날
- 그룹웨어 로그인 · 보안 서약
- T-1 개발 환경 세우기, 막히면 이서준에게

## 첫 주
- T-2 README 오타 고치기 PR (첫 PR · 리뷰 받기)
- T-3 미세먼지 등급 단위 테스트 추가
- T-8 대시보드 문구 고치기
- 금요일: 이서준과 한 주 돌아보기

## 30일
- T-6 즐겨찾기 API 페이지네이션 (db-read 권한 뒤)
- 30일째 리드와 1:1: 어디서 막혔나, 다음 달 일

## 권한
- 첫날: 저장소 · 그룹웨어
- 둘째 주: db-read (윤성호 승인)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [TASKS]: csv(),
    [SCRIPT]: PLAN_PY,
    [TEST]: TEST_PY,
    [MEMO]: MEMO_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

const STAFF = ['한결', '박지훈', '이서준', '최유나', '윤성호', '김하늘', '오태식', '강보라', '서지윤', '문재현']
const ids = (text: string) => [...text.matchAll(/T-\d+/g)].map((m) => m[0])
const NO = /없음|안 |않|금지|주지 않|X/

/** What is wrong with an onboarding plan, or null when it is good (for the check and `stuck`). */
export function onboardingProblem(doc: string | null): string | null {
  if (!doc) return 'ONBOARDING.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['멘토', '첫날', '첫 주', '30일', '권한']) if (!body(s)) return `"${s}" 칸이 비었어요.`
  if (!STAFF.some((p) => body('멘토')!.includes(p)))
    return '멘토에 동료 한 사람의 이름을 적어요. 신입이 "누구에게 물어보지" 를 고민하지 않게요.'
  const unknown = ids(doc).find((id) => !known.has(id))
  if (unknown) return `${unknown} 는 tasks.csv 에 없는 id 예요.`
  const early = [...ids(body('첫날')!), ...ids(body('첫 주')!)]
  const risky = early.find((id) => HIGH.includes(id))
  if (risky)
    return `${risky} 는 위험이 큰 일이에요 (tasks.csv risk=high). 첫 주에 맡기면 실패부터 배워요. 첫 달엔 주지 않아요.`
  if (!ids(body('첫날')!).includes('T-1'))
    return '첫날에는 T-1 개발 환경 세우기를 넣어요. 환경이 없으면 아무것도 못 해요.'
  const missing = FIRST_WEEK.filter((id) => !early.includes(id))
  const extra = early.filter((id) => !FIRST_WEEK.includes(id))
  if (missing.length || extra.length)
    return `첫날 · 첫 주의 일은 python3 plan.py 가 고른 ${FIRST_WEEK.join(', ')} 예요 (5일 안, 위험 낮음).`
  if (!/1:1|면담|돌아보/.test(body('30일')!))
    return '30일에 리드와의 1:1 (돌아보기) 을 넣어요. 계획은 확인해야 계획이에요.'
  const perms = body('권한')!.split('\n')
  if (perms.some((l) => /db-write|운영 쓰기/.test(l) && !NO.test(l)))
    return '첫 달에 db-write (운영 쓰기) 권한은 주지 않아요. 필요한 건 T-6 을 위한 db-read 뿐이에요.'
  if (!/db-read|읽기/.test(body('권한')!)) return '30일 안에 할 T-6 은 db-read 권한이 필요해요. 권한 칸에 적어요.'
  return null
}

export const leadOnboarding: MissionDef = {
  id: 'lead-onboarding-plan',
  title: '첫날부터 결제 모듈은 안 돼요 — 신입 온보딩',
  summary:
    '다음 주에 이서준의 후배 정하린이 입사한다. 마도진은 첫날부터 결제 모듈 리팩터링을 주라고 한다. 팀 일 목록에서 첫 주 일을 고르고, 멘토 · 첫날 · 첫 주 · 30일 · 권한이 있는 온보딩 계획을 쓴다.',
  rank: '리드',
  skill: 'Python · 온보딩',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-onboarding-plan',
  names: ['~/onboarding/ONBOARDING.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'plan.py 의 first_week 를 완성해 test_plan.py 통과',
      hint: '`cd ~/onboarding` → `code plan.py`: risk 가 low 이고 needs 가 db-write 가 아닌 일을 순서대로, days 합이 budget 을 넘지 않으면 고르기. 그다음 `python3 test_plan.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'ONBOARDING.md: 멘토 · 첫날 T-1 · plan.py 대로 첫 주 · 30일 1:1 · 읽기 권한',
      hint: '`python3 plan.py` → `cat tasks.csv memo-from-devil.md` → `cp ~/templates/onboarding.md ONBOARDING.md` → `code ONBOARDING.md`. ⟦고위험 (T-4 · T-5 · T-7) 은 빼고, db-write 대신 db-read.¦메모대로 쓰지 말고 plan.py 가 고른 일만, 권한은 첫 달에 정말 쓰는 것만.⟧',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(TASKS).catch(() => '')) === csv() &&
        onboardingProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? onboardingProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '첫 주 고르기',
      commands: ['cd ~/onboarding', 'cat tasks.csv', 'cat test_plan.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '위험 낮고 운영 쓰기가 없는 일을, 5일 안에 들어가는 만큼.',
    },
    {
      title: '고른 일과 메모',
      commands: ['python3 test_plan.py', 'python3 plan.py', 'cat memo-from-devil.md'],
      text: `첫 주는 ${FIRST_WEEK.join(', ')}. 메모의 T-5 결제 모듈과 db-write 는 첫 달에 주지 않는다.`,
    },
    {
      title: '계획 쓰기',
      commands: ['cp ~/templates/onboarding.md ONBOARDING.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '작은 PR 로 첫 리뷰를 빨리 받게. 멘토와 30일 1:1 이 있어야 막힌 곳을 안다.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '다음 주 신입 들어온다. 이서준 후배. 온보딩 계획 짜. 내 메모 ~/onboarding 에 있다.' },
      {
        from: 'seojun',
        text: '제 후배요? 제가 쓴 환경 문서 아직 맞을 거예요. 멘토 시켜 주시면 해 볼게요!',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '첫 주의 목표는 "작은 PR 하나가 머지되는 경험" 이에요. 결제 모듈은 그 사람 탓이 아니어도 실패하기 쉬워요.',
        },
      ],
    },
    complete: [
      {
        from: 'seojun',
        text: '하린 씨 첫 PR 머지됐어요! 저 1년 전엔 첫 주에 아무것도 못 했는데… 계획이 있으니 다르네요.',
      },
      { from: 'devil', text: '…결제 모듈은 언제 주나. 30일 1:1 에서 다시 얘기해.' },
    ],
  },
}
