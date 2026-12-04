import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** Four weeks of the team's deploys, measured the way the industry does (DORA). */
export const DORA_DIR = `${HOME}/team-metrics`
export const SCRIPT = `${DORA_DIR}/dora.py`
export const TEST = `${DORA_DIR}/test_dora.py`
export const DEPLOYS = `${DORA_DIR}/deploys.csv`
export const TEMPLATE = `${HOME}/templates/metrics-report.md`
export const REPORT = `${DORA_DIR}/REPORT.md`
export const WEEKS = 4

interface Deploy {
  id: string
  committed: string
  deployed: string
  failed: boolean
  restored: string
}

/** [first commit, deploy, failed?, restored] — times on 2026-11-02 … 11-27, Korean time. */
export const DEPLOY_ROWS: Deploy[] = [
  ['D-01', '11-02 10:00', '11-03 15:00', false, ''],
  ['D-02', '11-03 09:00', '11-05 11:00', false, ''],
  ['D-03', '11-04 14:00', '11-06 16:00', true, '11-06 18:30'],
  ['D-04', '11-09 10:00', '11-10 14:00', false, ''],
  ['D-05', '11-10 11:00', '11-12 15:00', false, ''],
  ['D-06', '11-12 09:00', '11-13 17:00', false, ''],
  ['D-07', '11-16 10:00', '11-18 10:00', true, '11-18 11:00'],
  ['D-08', '11-17 13:00', '11-19 15:00', false, ''],
  ['D-09', '11-18 10:00', '11-20 12:00', false, ''],
  ['D-10', '11-19 09:00', '11-20 18:00', true, '11-21 00:30'],
  ['D-11', '11-23 10:00', '11-24 16:00', false, ''],
  ['D-12', '11-24 09:00', '11-26 11:00', false, ''],
  ['D-13', '11-25 14:00', '11-27 15:00', false, ''],
].map(([id, committed, deployed, failed, restored]) => ({
  id: id as string,
  committed: committed as string,
  deployed: deployed as string,
  failed: failed as boolean,
  restored: restored as string,
}))

const iso = (t: string) => (t ? `2026-${t.replace(' ', 'T')}:00` : '')
// Read as UTC so the machine's own time zone (daylight saving) cannot change the gaps.
const hours = (a: string, b: string) => (Date.parse(iso(b) + 'Z') - Date.parse(iso(a) + 'Z')) / 3_600_000

/** The four numbers dora.py prints (rounded to one decimal, as Python's round would here). */
export function expected() {
  const leads = DEPLOY_ROWS.map((d) => hours(d.committed, d.deployed)).sort((a, b) => a - b)
  const mid = Math.floor(leads.length / 2)
  const median = leads.length % 2 ? leads[mid]! : (leads[mid - 1]! + leads[mid]!) / 2
  const failed = DEPLOY_ROWS.filter((d) => d.failed)
  return {
    perWeek: DEPLOY_ROWS.length / WEEKS,
    leadHours: median,
    failureRate: (failed.length / DEPLOY_ROWS.length) * 100,
    restoreHours: failed.reduce((s, d) => s + hours(d.deployed, d.restored), 0) / failed.length,
  }
}

const TODO = `def change_failure_rate(deploys):
    """배포 중 장애를 낸 비율(%)."""
    # TODO
    raise NotImplementedError('change_failure_rate 를 채워 주세요')


def time_to_restore_hours(deploys):
    """장애를 낸 배포들이 복구되기까지 걸린 평균 시간. 장애가 없으면 0."""
    # TODO
    raise NotImplementedError('time_to_restore_hours 를 채워 주세요')
`

const DONE = `def change_failure_rate(deploys):
    """배포 중 장애를 낸 비율(%)."""
    failed = [d for d in deploys if d['failed']]
    return len(failed) / len(deploys) * 100


def time_to_restore_hours(deploys):
    """장애를 낸 배포들이 복구되기까지 걸린 평균 시간. 장애가 없으면 0."""
    failed = [d for d in deploys if d['failed']]
    if not failed:
        return 0
    return sum(hours_between(d['deployed'], d['restored']) for d in failed) / len(failed)
`

export const DORA_PY = `"""우리 팀 배포 지표 (DORA 네 가지). 실행: python3 dora.py deploys.csv

- 배포 빈도: 주에 몇 번 내보내나
- 리드 타임: 첫 커밋부터 운영 배포까지 (중앙값, 시간)
- 변경 실패율: 배포 중 장애를 낸 비율
- 복구 시간: 장애를 낸 배포가 복구되기까지 평균 (시간)
"""
import csv
import statistics
import sys
from datetime import datetime

WEEKS = ${WEEKS}


def load(path):
    with open(path, encoding='utf-8') as f:
        return [dict(row, failed=row['failed'] == '1') for row in csv.DictReader(f)]


def hours_between(a, b):
    return (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() / 3600


def deploys_per_week(deploys):
    return len(deploys) / WEEKS


def lead_time_hours(deploys):
    return statistics.median(hours_between(d['committed'], d['deployed']) for d in deploys)


${TODO}

if __name__ == '__main__':
    rows = load(sys.argv[1])
    print(f'배포 빈도: {deploys_per_week(rows):.1f}회/주')
    print(f'리드 타임: {lead_time_hours(rows):.1f}시간 (중앙값)')
    print(f'변경 실패율: {change_failure_rate(rows):.1f}%')
    print(f'복구 시간: {time_to_restore_hours(rows):.1f}시간 (평균)')
`

export const TEST_PY = `"""dora.py 테스트. 실행: python3 test_dora.py (테스트는 고치지 마세요)"""
from dora import change_failure_rate, time_to_restore_hours


def d(failed, deployed='2026-11-02T10:00:00', restored=''):
    return {'committed': '2026-11-01T10:00:00', 'deployed': deployed, 'failed': failed, 'restored': restored}


# 1. 네 번 중 한 번 장애 → 25%
assert change_failure_rate([d(False), d(False), d(True, restored='2026-11-02T11:00:00'), d(False)]) == 25, '변경 실패율'

# 2. 복구 시간은 장애 낸 배포만의 평균
rows = [
    d(True, '2026-11-02T10:00:00', '2026-11-02T11:00:00'),
    d(True, '2026-11-02T10:00:00', '2026-11-02T13:00:00'),
    d(False),
]
assert time_to_restore_hours(rows) == 2, '복구 시간: (1 + 3) / 2 = 2시간'

# 3. 장애가 없으면 0
assert time_to_restore_hours([d(False)]) == 0, '장애가 없으면 0'

print('OK — 테스트 3개 통과')
`

export const TEMPLATE_TEXT = `# 팀 배포 지표 보고 (11월)

## 숫자
(dora.py 결과 네 가지)

## 해석
(가장 문제인 지표와 그 이유)

## 다음 달 한 가지
(바꿀 것 하나와, 다음 달 무엇으로 확인할지)
`

const FILLED = `# 팀 배포 지표 보고 (11월)

## 숫자
- 배포 빈도: 3.2회/주
- 리드 타임: 49.0시간 (중앙값)
- 변경 실패율: 23.1%
- 복구 시간: 3.3시간 (평균)

## 해석
네 번 중 한 번꼴로 배포가 장애를 냈어요 (변경 실패율 23.1%). 장애 난 세 번 모두 배포 전 테스트가 없던 화면 변경이었어요.

## 다음 달 한 가지
배포 전에 스테이징에서 핵심 화면 점검(스모크 테스트)을 자동으로 돌립니다. 다음 달 변경 실패율이 15% 아래로 내려가는지 봅니다.
`

const csvText = () =>
  [
    'id,committed,deployed,failed,restored',
    ...DEPLOY_ROWS.map((d) => `${d.id},${iso(d.committed)},${iso(d.deployed)},${d.failed ? 1 : 0},${iso(d.restored)}`),
  ].join('\n') + '\n'

async function prepare(disk: Disk) {
  await disk.mkdirp(DORA_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [SCRIPT]: DORA_PY,
    [TEST]: TEST_PY,
    [DEPLOYS]: csvText(),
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
  return ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) && unchanged(ws, DEPLOYS, csvText())
}

/** A number in the text close to `want` (the report writer copies what dora.py printed). */
const mentions = (text: string, want: number) =>
  [...text.matchAll(/\d+(?:\.\d+)?/g)].some((m) => Math.abs(Number(m[0]) - want) < 0.051)

export function reportOk(doc: string | null): boolean {
  if (!doc) return false
  const numbers = sectionBody(doc, '숫자')
  const why = sectionBody(doc, '해석')
  const next = sectionBody(doc, '다음 달 한 가지')
  if (!numbers || !why || !next) return false
  const e = expected()
  // The worst of the four is the failure rate: the reading has to name it.
  return (
    [e.perWeek, e.leadHours, e.failureRate, e.restoreHours].every((n) => mentions(numbers, n)) &&
    /실패/.test(why) &&
    /\d/.test(next)
  )
}

async function reported(ws: Workspace): Promise<boolean> {
  return reportOk(await ws.disk.readText(REPORT).catch(() => null))
}

export const doraMetrics: MissionDef = {
  id: 'lead-dora-metrics',
  title: '우리 팀, 잘하고 있는 걸까? 숫자로 보기',
  summary:
    '경영진이 "개발팀 생산성" 을 묻는다. 한 달 치 배포 기록으로 배포 지표 네 가지를 계산하고, 가장 문제인 하나와 다음 달 바꿀 것 하나를 보고한다.',
  rank: '리드',
  skill: 'Python · 팀 지표',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-metrics',
  names: ['~/team-metrics/REPORT.md'],
  parSeconds: 720,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'dora.py 의 두 함수를 완성해 test_dora.py 통과',
      hint: "`cd ~/team-metrics` → `code dora.py`. 장애 난 배포만 `[d for d in deploys if d['failed']]` 로 골라요. 실패율은 그 수 ÷ 전체 × 100, 복구 시간은 `hours_between(d['deployed'], d['restored'])` 의 평균 (없으면 0). 그다음 `python3 test_dora.py`.",
      check: testsPassed,
    },
    {
      id: 'measure',
      label: '11월 배포 기록으로 지표 뽑기 (python3 dora.py deploys.csv)',
      hint: '`python3 dora.py deploys.csv` — 네 숫자가 나와요. 무엇이 가장 나빠 보이나요?',
      check: measured,
    },
    {
      id: 'report',
      label: '경영진 보고 REPORT.md (숫자 네 개 · 가장 문제인 지표 · 다음 달 한 가지)',
      hint: '`cp ~/templates/metrics-report.md REPORT.md` → `code REPORT.md`. 숫자 칸엔 dora.py 결과 네 개를 그대로, 해석 칸엔 가장 나쁜 지표(실패율)와 이유를, 다음 달 칸엔 바꿀 것 하나와 확인할 목표 숫자를.',
      check: reported,
    },
  ],

  solution: [
    {
      title: '기록 보기',
      commands: ['cd ~/team-metrics', 'cat deploys.csv', 'cat test_dora.py'],
      text: '13번 배포, 그중 3번이 장애(failed=1). 장애 난 배포는 복구 시각(restored)이 있어요.',
    },
    {
      title: '지표 완성',
      commands: [],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '장애 난 배포만 골라 비율과 평균 복구 시간을 구해요. 장애가 없을 때 0 으로 나누지 않게.',
    },
    {
      title: '계산',
      commands: ['python3 test_dora.py', 'python3 dora.py deploys.csv'],
      text: '배포는 주 3회 넘게 자주 하는데, 네 번 중 한 번꼴로 장애. 가장 먼저 손볼 곳은 변경 실패율.',
    },
    {
      title: '보고 쓰기',
      commands: ['cp ~/templates/metrics-report.md REPORT.md'],
      edit: { file: REPORT, find: TEMPLATE_TEXT, replace: FILLED },
      text: '숫자 네 개를 나열하는 걸로 끝내지 말고, 가장 나쁜 하나와 다음 달 바꿀 한 가지, 그걸 확인할 숫자까지.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '대표님이 "개발팀 생산성이 어떻게 되냐" 고 물으신다. "열심히 하고 있습니다" 는 대답이 아니야. ~/team-metrics 에 11월 배포 기록 있다. 숫자로 가져와.',
        prompt: 'd-dora',
      },
      {
        from: 'angel',
        text: '업계에서 많이 쓰는 배포 지표가 네 가지 있어요 (배포 빈도 · 리드 타임 · 변경 실패율 · 복구 시간). dora.py 에 둘은 만들어 뒀어요. 나머지 둘만 채우면 돼요!',
      },
    ],
    steps: {
      measure: [
        {
          from: 'angel',
          text: '숫자 나왔네요! 이제 보고서예요. 네 개를 다 잘하려 하지 말고, 가장 나쁜 하나를 골라요. 템플릿은 ~/templates/metrics-report.md',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '대표님이 "다음 달 실패율 보자" 고 하셨다. 숫자로 약속했으니 숫자로 지키면 된다.',
      },
      { from: 'angel', text: '사람을 재는 게 아니라 흐름을 재는 거예요. 팀원 누구 탓도 아니라고 꼭 같이 말해 줘요.' },
    ],
    prompts: {
      'd-dora': [
        {
          text: '배포 기록으로 지표를 뽑고, 가장 문제인 것 하나를 가져가겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 하나만 제대로.' }],
        },
        {
          text: '팀원별 커밋 수를 세서 가져갈까요?',
          effects: { devil: -2, angel: -4 },
          reactions: [
            { from: 'angel', text: '커밋 수로 사람을 재기 시작하면, 다들 커밋만 잘게 쪼개요…' },
            { from: 'devil', text: '팀을 재라고 했지, 사람을 재라고 안 했다.' },
          ],
        },
      ],
    },
  },
}
