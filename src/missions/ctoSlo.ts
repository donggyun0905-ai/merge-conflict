import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import { numbersIn } from './ctoAdr'
import type { MissionDef } from './types'

/** A month of downtime against each service's promise (SLO): who has spent their error budget? */
export const SLO_DIR = `${HOME}/slo`
export const SCRIPT = `${SLO_DIR}/slo.py`
export const TEST = `${SLO_DIR}/test_slo.py`
export const TARGETS = `${SLO_DIR}/slo.csv`
export const DOWNTIME = `${SLO_DIR}/downtime-2026-11.csv`
export const TEMPLATE = `${HOME}/templates/slo-decision.md`
export const DECISION = `${SLO_DIR}/DECISION.md`

/** Minutes in the month (30 days). */
export const MONTH_MINUTES = 30 * 24 * 60

/** Each service's promise, in percent of the month it is up. */
export const SLOS: Record<string, number> = { 'commute-app': 99.9, 'weather-api': 99.9, admin: 99.5 }

/** Minutes down in November, one row per outage. */
export const OUTAGES: { date: string; service: string; minutes: number; cause: string }[] = [
  { date: '2026-11-03', service: 'commute-app', minutes: 12, cause: '배포 후 캐시 키 충돌' },
  { date: '2026-11-07', service: 'admin', minutes: 40, cause: '관리자 DB 마이그레이션' },
  { date: '2026-11-11', service: 'commute-app', minutes: 18, cause: '버스 API 타임아웃 연쇄' },
  { date: '2026-11-14', service: 'weather-api', minutes: 7, cause: '인증서 만료' },
  { date: '2026-11-19', service: 'commute-app', minutes: 9, cause: '배포 롤백' },
  { date: '2026-11-22', service: 'admin', minutes: 35, cause: '관리자 서버 디스크 가득' },
  { date: '2026-11-26', service: 'weather-api', minutes: 13, cause: '외부 기상청 API 장애' },
  { date: '2026-11-28', service: 'commute-app', minutes: 21, cause: '배포 직후 메모리 누수' },
]

export interface Budget {
  service: string
  down: number
  availability: number
  /** Minutes of the budget left (negative: over budget). */
  left: number
}

/** What slo.py prints, worked out here so the decision can be checked. */
export function budgets(): Budget[] {
  return Object.entries(SLOS).map(([service, slo]) => {
    const down = OUTAGES.filter((o) => o.service === service).reduce((s, o) => s + o.minutes, 0)
    return {
      service,
      down,
      availability: (100 * (MONTH_MINUTES - down)) / MONTH_MINUTES,
      left: MONTH_MINUTES * (1 - slo / 100) - down,
    }
  })
}

const SLO_CSV = `service,slo_percent\n${Object.entries(SLOS)
  .map(([s, v]) => `${s},${v}`)
  .join('\n')}\n`

const DOWNTIME_CSV = `date,service,minutes,cause\n${OUTAGES.map(
  (o) => `${o.date},${o.service},${o.minutes},${o.cause}`,
).join('\n')}\n`

const TODO = `def availability(total_minutes, down_minutes):
    """가용성(%): 전체 시간 중 서비스가 살아 있던 비율."""
    # TODO
    raise NotImplementedError('availability 를 채워 주세요')


def budget_left(slo_percent, total_minutes, down_minutes):
    """남은 에러 예산(분). 예산 = 전체 시간 × (1 - SLO). 다 쓰고 넘치면 음수."""
    # TODO
    raise NotImplementedError('budget_left 를 채워 주세요')
`

const DONE = `def availability(total_minutes, down_minutes):
    """가용성(%): 전체 시간 중 서비스가 살아 있던 비율."""
    return (total_minutes - down_minutes) / total_minutes * 100


def budget_left(slo_percent, total_minutes, down_minutes):
    """남은 에러 예산(분). 예산 = 전체 시간 × (1 - SLO). 다 쓰고 넘치면 음수."""
    return total_minutes * (1 - slo_percent / 100) - down_minutes
`

export const SLO_PY = `"""서비스별 에러 예산. 실행: python3 slo.py downtime-2026-11.csv"""
import csv
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MONTH_MINUTES = 30 * 24 * 60  # 11월: 30일


${TODO}

if __name__ == '__main__':
    with open(os.path.join(HERE, 'slo.csv'), encoding='utf-8') as f:
        slos = {r['service']: float(r['slo_percent']) for r in csv.DictReader(f)}
    down = {s: 0 for s in slos}
    with open(sys.argv[1], encoding='utf-8') as f:
        for r in csv.DictReader(f):
            down[r['service']] += int(r['minutes'])
    print(f"{'서비스':12} {'SLO':>6} {'장애(분)':>8} {'가용성':>9} {'남은 예산(분)':>13}")
    for s, slo in slos.items():
        left = budget_left(slo, MONTH_MINUTES, down[s])
        mark = '  << 예산 초과' if left < 0 else ''
        print(f"{s:12} {slo:>5}% {down[s]:>8} {availability(MONTH_MINUTES, down[s]):>8.2f}% {left:>13.1f}{mark}")
`

export const TEST_PY = `"""slo.py 테스트. 실행: python3 test_slo.py (테스트는 고치지 마세요)"""
from slo import availability, budget_left

assert round(availability(1000, 1), 1) == 99.9, availability(1000, 1)
assert availability(500, 0) == 100, '장애가 없으면 100%'
assert round(budget_left(99.9, 10000, 4), 1) == 6.0, '예산 10분 중 4분 썼으면 6분 남음'
assert round(budget_left(99.0, 1000, 15), 1) == -5.0, '넘치면 음수'

print('OK — 테스트 4개 통과')
`

export const TEMPLATE_TEXT = `# 11월 에러 예산 결정

## 숫자
(서비스마다 가용성 %와 남은 예산(분))

## 동결
(새 기능 배포를 멈추고 안정화만 할 서비스)

## 계속
(평소대로 배포할 서비스와 이유)

## 해제 조건
(동결을 언제 푸나)
`

const FILLED = `# 11월 에러 예산 결정

## 숫자
- commute-app: 가용성 99.86%, 예산 43.2분 중 60분 사용 → 16.8분 초과
- weather-api: 가용성 99.95%, 23.2분 남음
- admin: 가용성 99.83%, SLO 99.5% 라 예산 216분 중 141분 남음

## 동결
commute-app. 12월 첫 2주는 새 기능 배포를 멈추고 배포 롤백 · 메모리 누수 재발 방지만 한다.

## 계속
weather-api, admin. 장애 시간이 가장 긴 건 admin 이지만 약속(99.5%) 안이다.

## 해제 조건
배포 후 자동 롤백과 메모리 경보가 들어가고, 2주 동안 commute-app 장애 0분이면 푼다.
`

async function prepare(disk: Disk) {
  await disk.mkdirp(SLO_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [SCRIPT]: SLO_PY,
    [TEST]: TEST_PY,
    [TARGETS]: SLO_CSV,
    [DOWNTIME]: DOWNTIME_CSV,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

async function testsPassed(ws: Workspace): Promise<boolean> {
  return ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0) && unchanged(ws, TEST, TEST_PY)
}

async function measured(ws: Workspace): Promise<boolean> {
  return (
    ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
    (await unchanged(ws, DOWNTIME, DOWNTIME_CSV)) &&
    unchanged(ws, TARGETS, SLO_CSV)
  )
}

/** Each service's availability in the numbers, only the over-budget one frozen, the rest kept going. */
export function decisionOk(doc: string | null): boolean {
  if (!doc) return false
  const numbers = sectionBody(doc, '숫자')
  const freeze = sectionBody(doc, '동결')
  const keep = sectionBody(doc, '계속')
  const lift = sectionBody(doc, '해제 조건')
  if (!numbers || !freeze || !keep || !lift) return false
  const nums = numbersIn(numbers)
  const all = budgets()
  // Availability to two decimals (99.86), and how far over the budget went.
  if (!all.every((b) => nums.some((n) => Math.abs(n - b.availability) <= 0.006))) return false
  const over = all.filter((b) => b.left < 0)
  if (!over.every((b) => nums.some((n) => Math.abs(n - Math.abs(b.left)) <= 0.1))) return false
  return all.every((b) =>
    b.left < 0
      ? freeze.includes(b.service) && !keep.includes(b.service)
      : keep.includes(b.service) && !freeze.includes(b.service),
  )
}

async function decided(ws: Workspace): Promise<boolean> {
  return decisionOk(await ws.disk.readText(DECISION).catch(() => null))
}

export const ctoSlo: MissionDef = {
  id: 'cto-error-budget',
  title: '[CTO] 에러 예산: 어디를 멈춰 세우나',
  summary:
    '11월 장애 기록이 올라왔다. 서비스마다 약속한 가용성(SLO)과 비교해 에러 예산을 다 쓴 서비스만 기능 배포를 멈추고, 나머지는 계속 달리게 결정한다.',
  rank: 'CTO',
  skill: 'Python · SRE',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'cto-error-budget',
  names: ['~/slo/DECISION.md'],
  parSeconds: 660,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'slo.py 의 availability · budget_left 를 완성해 test_slo.py 통과',
      hint: '`cd ~/slo` → `code slo.py`. ⟦가용성 = `(total - down) / total * 100`. 남은 예산 = `total * (1 - slo / 100) - down`.¦가용성은 살아 있던 시간의 비율, 예산은 약속이 허락하는 멈춤 시간이에요. 거기서 실제로 멈춘 시간을 빼요. 비율과 퍼센트를 섞지 않게 조심해요.⟧ 그다음 `python3 test_slo.py`.',
      check: testsPassed,
    },
    {
      id: 'measure',
      label: '11월 장애 기록으로 서비스별 예산 보기 (python3 slo.py downtime-2026-11.csv)',
      hint: '`python3 slo.py downtime-2026-11.csv` — 장애 시간이 가장 긴 서비스가 예산을 넘었을까요? SLO 가 서비스마다 달라요.',
      check: measured,
    },
    {
      id: 'decide',
      label: '결정 DECISION.md (숫자 · 동결 · 계속 · 해제 조건)',
      hint: '`cp ~/templates/slo-decision.md DECISION.md` → `code DECISION.md`. 숫자엔 세 서비스의 가용성(소수 둘째 자리)과 초과한 분을, 동결엔 예산을 넘긴 서비스만, 계속엔 나머지를 적어요.',
      check: decided,
    },
  ],

  solution: [
    {
      title: '약속과 기록 보기',
      commands: ['cd ~/slo', 'cat slo.csv', 'cat downtime-2026-11.csv'],
      text: 'commute-app · weather-api 는 99.9%, 관리자(admin)는 99.5% 를 약속했어요. 한 달 43,200분 중 99.9% 면 43.2분까지 멈춰도 돼요.',
    },
    {
      title: '계산기 완성',
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '에러 예산은 "약속 안에서 멈춰도 되는 시간". 남은 예산이 음수면 약속을 어긴 거예요.',
    },
    {
      title: '예산 보기',
      commands: ['python3 test_slo.py', 'python3 slo.py downtime-2026-11.csv'],
      text: 'commute-app 은 60분 멈춰 16.8분 초과. admin 은 75분으로 가장 길지만 예산 216분 안이에요. 숫자가 큰 곳이 아니라 약속을 넘은 곳을 멈춰요.',
    },
    {
      title: '결정 남기기',
      commands: ['cp ~/templates/slo-decision.md DECISION.md'],
      edit: { file: DECISION, find: TEMPLATE_TEXT, replace: FILLED },
      text: '동결은 벌이 아니라 "안정화에 시간을 쓰자" 는 합의예요. 언제 풀지까지 정해야 팀이 기다릴 수 있어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'CTO님. 11월 장애 기록 올렸습니다. ~/slo. 관리자 페이지가 제일 오래 멈췄으니 거기부터 배포 막자는 말이 나옵니다. 결정해 주십쇼.',
        prompt: 'd-slo',
      },
      {
        from: 'angel',
        text: '팀원들은 "또 동결이에요?" 하며 걱정하고 있어요. 어디를, 왜 멈추는지 숫자로 보여 주시면 다들 납득할 거예요.',
      },
    ],
    steps: {
      measure: [
        {
          from: 'angel',
          text: '표가 나왔네요! 장애가 가장 길었던 곳과 약속을 넘긴 곳이 다르죠? 결정 양식은 ~/templates/slo-decision.md 에 있어요.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: 'commute-app 만 2주 동결, 나머지는 계속. 관리자 쪽은 "우리 약속은 99.5%" 라는 말에 조용해졌습니다.',
      },
      {
        from: 'angel',
        text: '동결 팀도 "언제 풀리는지 알아서 좋다" 고 했어요. 멈출 때도 출구를 알려 주는 것, 멋졌어요.',
      },
    ],
    prompts: {
      'd-slo': [
        {
          text: '장애 시간 말고, 서비스마다 약속한 SLO 대비로 보겠습니다.',
          effects: { devil: 5, angel: 2 },
          reactions: [{ from: 'devil', text: '그렇죠. 관리자 페이지는 원래 약속이 느슨합니다.' }],
        },
        {
          text: '제일 오래 멈춘 관리자 페이지부터 막죠.',
          effects: { devil: -3 },
          reactions: [{ from: 'devil', text: '…숫자 한 번만 더 보시죠. 관리자는 99.5% 약속입니다.' }],
        },
      ],
    },
  },
}
