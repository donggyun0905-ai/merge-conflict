import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** The decision a CTO signs: rent the model (Groq) or run it in-house (Ollama on our GPUs). */
export const ADR_DIR = `${HOME}/adr`
export const COSTS = `${ADR_DIR}/costs.csv`
export const TRAFFIC = `${ADR_DIR}/traffic.csv`
export const SCRIPT = `${ADR_DIR}/cost.py`
export const TEST = `${ADR_DIR}/test_cost.py`
export const TEMPLATE = `${HOME}/templates/adr.md`
export const ADR = `${ADR_DIR}/ADR-007-llm.md`

/** won per month fixed, won per 1,000 requests. */
export const OPTIONS = {
  groq: { fixed: 0, per1k: 1800 },
  ollama: { fixed: 2_400_000, per1k: 150 },
} as const
export const TRAFFIC_NOW = 1_200_000
export const TRAFFIC_NEXT_YEAR = 3_000_000

export const monthlyCost = (o: keyof typeof OPTIONS, requests: number) =>
  OPTIONS[o].fixed + Math.round((requests / 1000) * OPTIONS[o].per1k)

/** Requests per month where the two cost the same. */
export const breakEven = () =>
  Math.round(((OPTIONS.ollama.fixed - OPTIONS.groq.fixed) / (OPTIONS.groq.per1k - OPTIONS.ollama.per1k)) * 1000)

const COSTS_CSV = `option,fixed_monthly,per_1k_requests,note
groq,${OPTIONS.groq.fixed},${OPTIONS.groq.per1k},외부 API · 쓴 만큼 · 우리 손 밖
ollama,${OPTIONS.ollama.fixed},${OPTIONS.ollama.per1k},사내 GPU 서버 임대 + 전기 · 운영
`

const TRAFFIC_CSV = `period,requests_per_month
now,${TRAFFIC_NOW}
next_year,${TRAFFIC_NEXT_YEAR}
`

const COST_TODO = `def monthly_cost(option, requests):
    """한 달 비용(원). option 은 load_costs() 의 한 줄."""
    # TODO: 고정비 + (요청 수 / 1000) × 1천 건당 비용. 반올림해서 정수로.
    raise NotImplementedError('monthly_cost 를 채워 주세요')


def break_even(a, b):
    """두 선택지의 한 달 비용이 같아지는 요청 수 (반올림 정수)."""
    # TODO: a.fixed + x/1000 × a.per_1k = b.fixed + x/1000 × b.per_1k 를 x 에 대해 풀기
    raise NotImplementedError('break_even 을 채워 주세요')
`

const COST_DONE = `def monthly_cost(option, requests):
    """한 달 비용(원). option 은 load_costs() 의 한 줄."""
    return option['fixed'] + round(requests / 1000 * option['per_1k'])


def break_even(a, b):
    """두 선택지의 한 달 비용이 같아지는 요청 수 (반올림 정수)."""
    return round((b['fixed'] - a['fixed']) / (a['per_1k'] - b['per_1k']) * 1000)
`

export const COST_PY = `"""LLM 선택지 비용 비교. 실행: python3 cost.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def load_costs():
    with open(os.path.join(HERE, 'costs.csv'), encoding='utf-8') as f:
        return {
            r['option']: {'fixed': int(r['fixed_monthly']), 'per_1k': int(r['per_1k_requests'])}
            for r in csv.DictReader(f)
        }


def load_traffic():
    with open(os.path.join(HERE, 'traffic.csv'), encoding='utf-8') as f:
        return {r['period']: int(r['requests_per_month']) for r in csv.DictReader(f)}


${COST_TODO}

if __name__ == '__main__':
    costs = load_costs()
    for period, requests in load_traffic().items():
        line = '  '.join(f'{name} {monthly_cost(opt, requests):>10,}원' for name, opt in costs.items())
        print(f'{period:10} {requests:>10,}건/월  {line}')
    print(f"손익분기: 월 {break_even(costs['groq'], costs['ollama']):,}건")
`

export const TEST_PY = `"""비용 계산 테스트. 실행: python3 test_cost.py (테스트는 고치지 마세요)"""
from cost import break_even, monthly_cost

a = {'fixed': 0, 'per_1k': 1000}
b = {'fixed': 500000, 'per_1k': 0}

assert monthly_cost(a, 200000) == 200000, monthly_cost(a, 200000)
assert monthly_cost(b, 200000) == 500000, '고정비는 요청이 적어도 나가요'
assert monthly_cost({'fixed': 100, 'per_1k': 3}, 1700) == 105, '반올림해서 정수로'
assert break_even(a, b) == 500000, break_even(a, b)
assert break_even(b, a) == 500000, '순서를 바꿔도 같은 지점'

print('OK — 테스트 5개 통과')
`

export const TEMPLATE_TEXT = `# ADR-007: 챗봇 기본 LLM

## 상황
(무엇을 결정해야 하나, 왜 지금)

## 결정
(무엇을 고르나)

## 근거
(숫자로: 지금과 내년의 비용)

## 대가
(이 결정으로 포기하는 것 · 위험)

## 재검토 조건
(언제 이 결정을 다시 보나: 숫자로)
`

const FILLED = `# ADR-007: 챗봇 기본 LLM

## 상황
챗봇은 Groq 를 기본으로 쓰고 장애 때만 사내 Ollama 로 넘어간다. 트래픽이 내년 2.5배로 늘 전망이라 기본을 바꿀지 정해야 한다.

## 결정
지금은 Groq 를 기본으로 유지하고 Ollama 는 폴백으로 둔다. 트래픽이 손익분기를 넘으면 Ollama 를 기본으로 바꾼다.

## 근거
- 지금 월 1,200,000건: Groq 2,160,000원 · Ollama 2,580,000원 → Groq 가 싸다
- 내년 월 3,000,000건: Groq 5,400,000원 · Ollama 2,850,000원 → Ollama 가 싸다

## 대가
- Groq 기본: 외부 장애 · 가격 변경에 묶인다 (폴백으로 완화)
- Ollama 전환 시: GPU 서버 운영 인력과 모델 업데이트를 우리가 책임진다

## 재검토 조건
월 요청이 손익분기 1,454,545건을 넘으면 (분기마다 확인) Ollama 기본 전환을 다시 결정한다.
`

async function prepare(disk: Disk) {
  await disk.mkdirp(ADR_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [COSTS]: COSTS_CSV,
    [TRAFFIC]: TRAFFIC_CSV,
    [SCRIPT]: COST_PY,
    [TEST]: TEST_PY,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

/** Numbers written in a text: `1,454,545` · `1454545` · `145만` · `145.5만` → won / requests. */
export function numbersIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(만)?/g)) {
    const n = Number(m[1]!.replace(/,/g, ''))
    if (!Number.isNaN(n)) out.push(m[2] ? n * 10_000 : n)
  }
  return out
}

const near = (nums: number[], target: number, tolerance: number) => nums.some((n) => Math.abs(n - target) <= tolerance)

/** Decides, shows both options' cost now and next year, names a trade-off, and says when to revisit (the break-even). */
export function adrOk(doc: string | null): boolean {
  if (!doc) return false
  const decision = sectionBody(doc, '결정')
  const evidence = sectionBody(doc, '근거')
  const tradeoff = sectionBody(doc, '대가')
  const revisit = sectionBody(doc, '재검토 조건')
  if (!sectionBody(doc, '상황') || !decision || !evidence || !tradeoff || !revisit) return false
  if (!/groq/i.test(decision)) return false
  const nums = numbersIn(evidence)
  const costs = [TRAFFIC_NOW, TRAFFIC_NEXT_YEAR].flatMap((t) => [monthlyCost('groq', t), monthlyCost('ollama', t)])
  if (!costs.every((c) => near(nums, c, 10_000))) return false
  return near(numbersIn(revisit), breakEven(), 10_000)
}

async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

async function decided(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0)) return false
  for (const [path, text] of [
    [COSTS, COSTS_CSV],
    [TRAFFIC, TRAFFIC_CSV],
  ] as const)
    if ((await ws.disk.readText(path).catch(() => '')) !== text) return false
  return adrOk(await ws.disk.readText(ADR).catch(() => null))
}

export const ctoAdr: MissionDef = {
  id: 'cto-build-vs-buy',
  title: '[진급 과제] ADR-007: 빌려 쓸까, 직접 돌릴까',
  summary:
    'CTO 는 코드를 고치지 않고 결정을 남긴다. 챗봇 기본 LLM 을 외부 Groq 로 둘지 사내 Ollama 로 옮길지, 비용을 숫자로 계산하고 결정 기록(ADR)을 쓴다.',
  rank: '리드',
  skill: 'Python · 기술 전략',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cto-adr',
  names: ['~/adr/ADR-007-llm.md'],
  parSeconds: 720,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'cost.py 의 monthly_cost · break_even 을 완성해 test_cost.py 통과',
      hint: "`cd ~/adr` → `code cost.py`. 한 달 비용 = `option['fixed'] + round(requests / 1000 * option['per_1k'])`. 손익분기는 두 식을 같게 놓고 풀어요: `round((b['fixed'] - a['fixed']) / (a['per_1k'] - b['per_1k']) * 1000)`. 그다음 `python3 test_cost.py`.",
      check: testsPassed,
    },
    {
      id: 'adr',
      label: '결정 기록 ADR-007-llm.md (결정 · 숫자 근거 · 대가 · 재검토 조건)',
      hint: '`python3 cost.py` 로 지금 · 내년 비용과 손익분기를 보고, `cp ~/templates/adr.md ADR-007-llm.md` → `code ADR-007-llm.md`. 근거엔 네 비용을 모두, 재검토 조건엔 손익분기 요청 수를 적어요.',
      check: decided,
    },
  ],

  solution: [
    {
      title: '판을 보기',
      commands: ['cd ~/adr', 'cat costs.csv', 'cat traffic.csv'],
      text: 'Groq 는 고정비 0 · 1천 건당 1,800원. Ollama 는 월 240만 원 고정 · 1천 건당 150원. 지금 월 120만 건, 내년 300만 건.',
    },
    {
      title: '비용 계산',
      commands: ['cat test_cost.py'],
      edit: { file: SCRIPT, find: COST_TODO, replace: COST_DONE },
      text: '고정비 + 변동비. 손익분기 = 고정비 차이 ÷ 건당 비용 차이.',
    },
    {
      title: '숫자 보기',
      commands: ['python3 test_cost.py', 'python3 cost.py'],
      text: '지금은 Groq 216만 원 < Ollama 258만 원. 내년엔 Groq 540만 원 > Ollama 285만 원. 손익분기 월 1,454,545건.',
    },
    {
      title: '결정 남기기',
      commands: ['cp ~/templates/adr.md ADR-007-llm.md'],
      edit: { file: ADR, find: TEMPLATE_TEXT, replace: FILLED },
      text: '"지금은 Groq, 손익분기를 넘으면 Ollama". 좋은 결정 기록은 언제 결정을 바꿀지까지 숫자로 남긴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'CTO 심사 과제다. 백도윤 CTO 님이 직접 본다. 챗봇 LLM, 계속 Groq 에 돈 낼 거냐, GPU 사서 직접 돌릴 거냐. 감으로 말하지 말고 숫자로 결정 남겨. ~/adr',
      },
      {
        from: 'angel',
        text: 'ADR 은 "왜 그렇게 정했는지" 를 남기는 문서예요. 1년 뒤 누가 와도 이해할 수 있게요. 양식은 ~/templates/adr.md',
      },
    ],
    steps: {
      tests: [
        { from: 'angel', text: '계산기 완성! python3 cost.py 로 지금과 내년을 비교해 봐요. 답이 하나가 아닐 거예요.' },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '…"지금은 Groq, 145만 건 넘으면 전환". 언제 바꿀지까지 정했군. 백 CTO 님이 면접에서 보잔다.',
      },
      { from: 'angel', text: '마지막 면접이에요. 여기까지 온 것만으로도 정말 대단해요' },
    ],
  },
}
