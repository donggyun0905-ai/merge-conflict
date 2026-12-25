import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 리드 업무 (docs/GAPS_PLAN.md G-9c-3): write next quarter's team OKR. The team's brainstorm is a
 * to-do list ("Kafka 올리기", "캐시 도입"); the lead turns it into one qualitative Objective tied to
 * the company objective and Key Results that are measured outcomes, each "baseline → target" with
 * the baseline taken from the last four weeks of metrics (okr.py, with tests). The to-dos move to
 * 이니셔티브. Judged by the test run and the document.
 */
export const DIR = `${HOME}/okr`
export const METRICS = `${DIR}/metrics.csv`
export const SCRIPT = `${DIR}/okr.py`
export const TEST = `${DIR}/test_okr.py`
export const DRAFT = `${DIR}/draft-from-team.md`
export const COMPANY = `${DIR}/company-okr.md`
export const TEMPLATE = `${HOME}/templates/okr.md`
export const DOC = `${DIR}/OKR.md`

/** 13 weeks of the 출근길 API: p95 ms, errors per 10k requests, bus data delay in minutes. */
export const P95 = [820, 790, 860, 910, 880, 940, 1010, 980, 1050, 1120, 1090, 1180, 1210]
export const ERR = [3.1, 2.8, 3.4, 3.9, 4.2, 4.0, 4.8, 5.1, 5.5, 6.0, 6.4, 6.1, 6.7]
export const DELAY = [4, 4, 5, 5, 6, 7, 7, 8, 9, 9, 10, 11, 12]
const csv = () =>
  ['week,p95_ms,errors_per_10k,delay_min', ...P95.map((p, i) => `${i + 1},${p},${ERR[i]},${DELAY[i]}`)].join('\n') +
  '\n'

const last4 = (xs: number[]) => Math.round((xs.slice(-4).reduce((a, b) => a + b, 0) / 4) * 10) / 10

/** The metrics a KR can name, how to recognise them in a line, and their baseline (last 4 weeks). */
export const METRIC_DEFS = [
  { key: 'p95', words: /p95|응답 시간/i, base: last4(P95), label: 'p95 응답 시간 (ms)' },
  { key: 'errors', words: /오류|에러|error/i, base: last4(ERR), label: '1만 건당 오류' },
  { key: 'delay', words: /지연|delay/i, base: last4(DELAY), label: '버스 도착 데이터 지연 (분)' },
]

const TODO = `def baseline(rows, col, weeks=4):
    """최근 weeks 주의 col 평균을 소수 한 자리로 반올림.

    rows: [{'week': 1, 'p95_ms': 820.0, ...}, ...] (주 순서)
    rows 가 weeks 보다 짧으면 있는 만큼만 평균. 비었으면 None.
    분기 전체 평균은 추세를 가려요: 기준선은 지금 모습 (최근 4주).
    """
    # TODO
    raise NotImplementedError('baseline 을 채워 주세요')
`

const DONE = `def baseline(rows, col, weeks=4):
    """최근 weeks 주의 col 평균을 소수 한 자리로 반올림.

    rows: [{'week': 1, 'p95_ms': 820.0, ...}, ...] (주 순서)
    rows 가 weeks 보다 짧으면 있는 만큼만 평균. 비었으면 None.
    분기 전체 평균은 추세를 가려요: 기준선은 지금 모습 (최근 4주).
    """
    last = rows[-weeks:]
    if not last:
        return None
    return round(sum(r[col] for r in last) / len(last), 1)
`

export const OKR_PY = `"""KR 기준선 구하기. 실행: python3 okr.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))
COLUMNS = [
    ('p95_ms', '${METRIC_DEFS[0].label}'),
    ('errors_per_10k', '${METRIC_DEFS[1].label}'),
    ('delay_min', '${METRIC_DEFS[2].label}'),
]


def load(path=os.path.join(HERE, 'metrics.csv')):
    with open(path, encoding='utf-8') as f:
        return [{k: float(v) for k, v in r.items()} for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    rows = load()
    print(f'{len(rows)}주 기록, 기준선 = 최근 4주 평균')
    for col, label in COLUMNS:
        print(f'{label}: 분기 평균 {baseline(rows, col, len(rows))} / 최근 4주 {baseline(rows, col)}')
`

export const TEST_PY = `"""baseline() 테스트. 실행: python3 test_okr.py (테스트는 고치지 마세요)"""
from okr import baseline

rows = [{'week': 1, 'x': 1.0}, {'week': 2, 'x': 2.0}, {'week': 3, 'x': 4.0}]
assert baseline(rows, 'x', 2) == 3.0
assert baseline(rows, 'x') == 2.3
assert baseline(rows[:1], 'x') == 1.0
assert baseline([], 'x') is None
print('OK — 테스트 4개 통과')
`

const COMPANY_TEXT = `# 회사 OKR (다음 분기, CTO 실)

## Objective
출근길 앱 신뢰 회복

## Key Results
- 앱 스토어 평점 3.4 → 4.2
- "버스 시간이 틀려요" 문의 주 120건 → 40건

각 팀은 이 Objective 에 이어지는 팀 OKR 을 금요일까지 올려 주세요.
`

const DRAFT_TEXT = `# 다음 분기 OKR (팀 브레인스토밍)

O: 응답 시간 1000ms 아래로 만들기
KR1: Kafka 3.7 로 올리기
KR2: 버스 API 캐시 서버 도입
KR3: 모니터링 대시보드 만들기
KR4: 다들 열심히 하기
`

const TEMPLATE_TEXT = `# 팀 OKR

## 회사 목표 연결
(회사 Objective 중 어느 것에, 어떻게 이어지나)

## Objective
(숫자 없이, 가고 싶은 방향 한 줄)

## Key Results
(결과를 숫자로: 지표 기준선 → 목표. 할 일이 아니라 결과)

## 이니셔티브
(KR 을 움직이려고 할 일)
`

export const FILLED = `# 팀 OKR

## 회사 목표 연결
회사 Objective "출근길 앱 신뢰 회복" 에 이어져요. 느리고 틀린 버스 정보가 평점과 문의의 이유예요.

## Objective
출근길에 믿고 보는 버스 정보

## Key Results
- p95 응답 시간 1150ms → 600ms
- 1만 건당 오류 6.3 → 2.0
- 버스 도착 데이터 지연 10.5분 → 3분

## 이니셔티브
- 버스 API 캐시 서버 도입
- Kafka 3.7 로 올리기 (지연 줄이기)
- 모니터링 대시보드 (KR 세 개를 매주 보기)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [METRICS]: csv(),
    [SCRIPT]: OKR_PY,
    [TEST]: TEST_PY,
    [DRAFT]: DRAFT_TEXT,
    [COMPANY]: COMPANY_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

/** Words that make a "KR" a task (an output), not a result. */
const TASK = /도입|올리기|만들기|구축|마이그레이션|열심히|개발/
const ARROW = /(\d[\d,]*(?:\.\d+)?)\s*[a-z가-힣%]*\s*(?:→|->)\s*(\d[\d,]*(?:\.\d+)?)/i
const num = (s: string) => Number(s.replace(/,/g, ''))

/** What is wrong with an OKR, or null when it is good (for the check and `stuck`). */
export function okrProblem(doc: string | null): string | null {
  if (!doc) return 'OKR.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['회사 목표 연결', 'Objective', 'Key Results', '이니셔티브'])
    if (!body(s)) return `"${s}" 칸이 비었어요.`
  if (!/신뢰/.test(body('회사 목표 연결')!))
    return '회사 목표 연결에 회사 Objective ("출근길 앱 신뢰 회복", company-okr.md) 를 적어요.'
  if (/\d/.test(body('Objective')!))
    return 'Objective 에는 숫자를 넣지 않아요. 가고 싶은 방향 한 줄이고, 숫자는 Key Results 에.'
  const krs = body('Key Results')!
    .split('\n')
    .filter((l) => l.trim())
  if (krs.length < 2 || krs.length > 5) return 'Key Results 는 두 개에서 다섯 개 사이로 적어요.'
  for (const kr of krs) {
    if (TASK.test(kr)) return `"${kr.trim()}" 는 할 일이에요. 할 일은 이니셔티브로 옮기고, KR 에는 결과를 숫자로.`
    const metric = METRIC_DEFS.find((m) => m.words.test(kr))
    const m = ARROW.exec(kr)
    if (!metric || !m)
      return `"${kr.trim()}" 를 "지표 기준선 → 목표" 로 적어요 (예: p95 응답 시간 ${METRIC_DEFS[0].base}ms → 600ms).`
    if (num(m[1]) !== metric.base)
      return `${metric.label} 의 기준선은 최근 4주 평균 ${metric.base} 예요 (python3 okr.py). 분기 평균은 추세를 가려요.`
    if (!(num(m[2]) < metric.base)) return `${metric.label} 목표는 기준선 ${metric.base} 보다 낮아야 나아진 거예요.`
  }
  if (new Set(krs.map((kr) => METRIC_DEFS.find((m) => m.words.test(kr))!.key)).size < krs.length)
    return '같은 지표를 KR 두 개에 썼어요. 지표마다 KR 하나.'
  return null
}

export const leadOkr: MissionDef = {
  id: 'lead-okr',
  title: '할 일 말고 결과 — 분기 OKR',
  summary:
    '다음 분기 팀 OKR 을 금요일까지 올려야 한다. 팀 초안은 할 일 목록이다. 회사 목표에 잇고, 지표의 최근 4주 기준선에서 목표까지를 Key Result 로 쓰고, 할 일은 이니셔티브로 옮긴다.',
  rank: '리드',
  skill: 'Python · OKR',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-okr',
  names: ['~/okr/OKR.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'okr.py 의 baseline 을 완성해 test_okr.py 통과',
      hint: '`cd ~/okr` → `code okr.py`: 마지막 weeks 줄 (`rows[-weeks:]`) 의 평균을 `round(…, 1)`. 비었으면 None. 그다음 `python3 test_okr.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'OKR.md: 회사 목표 연결 · 숫자 없는 O · 기준선 → 목표 KR',
      hint: '`python3 okr.py` → `cat company-okr.md draft-from-team.md` → `cp ~/templates/okr.md OKR.md` → `code OKR.md`. KR 은 "p95 응답 시간 기준선ms → 목표ms" 처럼 최근 4주 값에서, 할 일 (도입 · 올리기 · 만들기) 은 이니셔티브로.',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(METRICS).catch(() => '')) === csv() &&
        okrProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? okrProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '기준선 구하기',
      commands: ['cd ~/okr', 'head -5 metrics.csv', 'cat test_okr.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '마지막 몇 주만 잘라 평균. 분기 전체 평균은 나빠지는 추세를 가린다.',
    },
    {
      title: '숫자와 회사 목표',
      commands: ['python3 test_okr.py', 'python3 okr.py', 'cat company-okr.md', 'cat draft-from-team.md'],
      text: `최근 4주: p95 ${METRIC_DEFS[0].base}ms, 오류 ${METRIC_DEFS[1].base}, 지연 ${METRIC_DEFS[2].base}분. 팀 초안의 KR 은 모두 할 일이다.`,
    },
    {
      title: 'OKR 쓰기',
      commands: ['cp ~/templates/okr.md OKR.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: 'Kafka 를 올려도 지연이 그대로면 KR 은 실패다. 그래서 KR 은 결과, 할 일은 이니셔티브.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '다음 분기 팀 OKR 금요일까지. 회사 OKR 은 ~/okr 에 있다. 숫자로 가져와.' },
      {
        from: 'park',
        text: '팀에서 브레인스토밍한 거 draft-from-team.md 에 올려 뒀어요. Kafka 올리는 거 꼭 넣어 주세요!',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '초안 KR 이 다 "무엇을 할지" 네요. Kafka 를 올렸는데 지연이 그대로면, 그 KR 은 달성한 걸까요?',
        },
      ],
    },
    complete: [
      {
        from: 'park',
        text: 'Kafka 는 이니셔티브로 갔네요… 그래도 지연 3분이 목표면, 올려야 할 이유가 더 분명해졌어요.',
      },
      { from: 'devil', text: '기준선이 최근 4주인 건 좋다. 분기 평균 썼으면 돌려보냈다.' },
    ],
  },
}
