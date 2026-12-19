import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * CTO 업무 (docs/GAPS_PLAN.md G-9d-3): buy or build the push-notification service. 마도진 compares
 * a monthly licence with a one-off build ("만들면 6천이면 끝") and forgets the people who keep a
 * system running. The CTO computes the three-year total cost of ownership (tco.py, with tests) for
 * buying a SaaS, building it, or running open source, writes the risks with a mitigation each,
 * decides, and says when to look again. Judged by the test run and the decision document.
 */
export const DIR = `${HOME}/buy-or-build`
export const OPTIONS = `${DIR}/options.csv`
export const SCRIPT = `${DIR}/tco.py`
export const TEST = `${DIR}/test_tco.py`
export const MEMO = `${DIR}/memo-from-devil.md`
export const TEMPLATE = `${HOME}/templates/buy-or-build.md`
export const DOC = `${DIR}/DECISION.md`

/** 만원. One person-month costs 1,000 (salary and overhead). */
export const PERSON_MONTH = 1000
/** option, build person-months, licence a month, infra a month, people to run it (FTE). */
const OPTION_ROWS: [string, number, number, number, number][] = [
  ['buy-saas', 0.5, 300, 0, 0.1],
  ['build', 6, 0, 80, 0.5],
  ['open-source', 2, 0, 120, 0.3],
]
export const tco = (r: (typeof OPTION_ROWS)[number], years = 3) =>
  Math.round(r[1] * PERSON_MONTH + (r[2] + r[3]) * 12 * years + r[4] * PERSON_MONTH * 12 * years)
export const TCO = Object.fromEntries(OPTION_ROWS.map((r) => [r[0], tco(r)]))
export const CHOICE = 'buy-saas'
const csv = () =>
  ['option,build_months,license_per_month,infra_per_month,ops_fte', ...OPTION_ROWS.map((r) => r.join(','))].join('\n') +
  '\n'

const TODO = `def tco(row, years=3):
    """years 년 동안의 총비용 (만원, 반올림한 정수).

    만드는 비용     = build_months × PERSON_MONTH
    매달 드는 돈    = (license_per_month + infra_per_month) × 12 × years
    운영하는 사람   = ops_fte × PERSON_MONTH × 12 × years
    """
    # TODO
    raise NotImplementedError('tco 를 채워 주세요')
`

const DONE = `def tco(row, years=3):
    """years 년 동안의 총비용 (만원, 반올림한 정수).

    만드는 비용     = build_months × PERSON_MONTH
    매달 드는 돈    = (license_per_month + infra_per_month) × 12 × years
    운영하는 사람   = ops_fte × PERSON_MONTH × 12 × years
    """
    build = row['build_months'] * PERSON_MONTH
    monthly = (row['license_per_month'] + row['infra_per_month']) * 12 * years
    people = row['ops_fte'] * PERSON_MONTH * 12 * years
    return round(build + monthly + people)
`

export const TCO_PY = `"""사서 쓸까 만들까: 총비용 (TCO). 실행: python3 tco.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PERSON_MONTH = ${PERSON_MONTH}  # 만원, 1인월 (급여와 간접비)


def load(path=os.path.join(HERE, 'options.csv')):
    with open(path, encoding='utf-8') as f:
        return [{k: (v if k == 'option' else float(v)) for k, v in r.items()} for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    for row in load():
        print(f"{row['option']}: 1년 {tco(row, 1)}만원, 3년 {tco(row)}만원")
`

export const TEST_PY = `"""tco() 테스트. 실행: python3 test_tco.py (테스트는 고치지 마세요)"""
from tco import tco

row = {'option': 'x', 'build_months': 1, 'license_per_month': 10, 'infra_per_month': 5, 'ops_fte': 0.5}
assert tco(row, 1) == 1000 + 180 + 6000
assert tco(row) == 1000 + 540 + 18000
assert tco({'option': 'y', 'build_months': 0, 'license_per_month': 0, 'infra_per_month': 0, 'ops_fte': 0}) == 0
print('OK — 테스트 3개 통과')
`

const MEMO_TEXT = `# 푸시 알림 (메모, 마도진)

사면 매달 300, 3년이면 1억 넘게 나갑니다.
만들면 6인월, 6천이면 끝입니다. 우리 기술력으로 만들죠.
`

const VENDOR_TEXT = `# 푸시 SaaS 견적 요약 (구매팀)

- 월 300만원 (월 5천만 건까지), 넘으면 건당 추가 요금
- 국내 리전, ISMS-P 인증 보유
- 계약 1년 단위, 가격 인상은 연 10% 이내
- 표준 HTTP API, 발송 기록 내보내기 가능
`

const TEMPLATE_TEXT = `# 사서 쓸까 만들까: 푸시 알림

## 선택지

## 3년 비용
(tco.py 결과, 선택지마다)

## 위험
(위험 → 대응)

## 결정

## 다시 볼 때
(어떤 숫자가 되면 다시 결정하나)
`

export const FILLED = `# 사서 쓸까 만들까: 푸시 알림

## 선택지
- buy-saas: 푸시 SaaS 를 사서 붙이기
- build: 직접 만들기
- open-source: 오픈소스를 우리 서버에 운영

## 3년 비용
- buy-saas: ${TCO['buy-saas']}만원
- build: ${TCO.build}만원
- open-source: ${TCO['open-source']}만원

## 위험
- 벤더 종속 → 발송은 우리 API 래퍼 하나로만 부르고, 발송 기록은 매달 내보내기
- 가격 인상 → 계약에 인상 상한 (연 10%) 확인, 다년 계약 협상
- 만들면 운영 인력 0.5명이 3년 묶임 → 사면 그 인원을 출근길 기능에

## 결정
buy-saas. 3년 총비용이 가장 낮고, 운영할 사람이 거의 필요 없어요. 푸시는 우리의 차별점이 아니에요.

## 다시 볼 때
- 발송이 월 5천만 건을 넘거나, 가격이 연 10% 넘게 오르면 다시 계산
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [OPTIONS]: csv(),
    [SCRIPT]: TCO_PY,
    [TEST]: TEST_PY,
    [MEMO]: MEMO_TEXT,
    [`${DIR}/vendor-quote.md`]: VENDOR_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

/** What is wrong with the decision, or null when it is good (for the check and `stuck`). */
export function buyBuildProblem(doc: string | null): string | null {
  if (!doc) return 'DECISION.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['선택지', '3년 비용', '위험', '결정', '다시 볼 때']) if (!body(s)) return `"${s}" 칸이 비었어요.`
  const cost = body('3년 비용')!.replace(/,/g, '')
  for (const [name, value] of Object.entries(TCO)) {
    const line = cost.split('\n').find((l) => l.includes(name))
    if (!line) return `3년 비용에 ${name} 이 없어요. 선택지 셋을 같은 잣대로 비교해요.`
    if (!line.includes(String(value)))
      return `${name} 의 3년 비용은 ${value}만원이에요 (python3 tco.py). 만드는 비용만이 아니라 운영하는 사람까지 넣어요.`
  }
  const decision = body('결정')!
  const picked = Object.keys(TCO).filter((name) => decision.includes(name))
  if (picked.length !== 1) return '결정에 선택지 하나 (buy-saas · build · open-source) 를 적어요.'
  if (picked[0] !== CHOICE)
    return `3년 총비용은 buy-saas 가 가장 낮아요 (${TCO['buy-saas']} < ${TCO['open-source']} < ${TCO.build}). 다른 걸 고르려면 숫자보다 큰 이유가 있어야 해요.`
  const risks = body('위험')!
    .split('\n')
    .filter((l) => l.trim())
  if (risks.length < 2) return '위험을 두 가지 이상 적어요.'
  if (!risks.every((l) => /→|->|대응/.test(l))) return '위험마다 대응을 붙여요 ("위험 → 대응").'
  if (!/종속|lock-?in/i.test(body('위험')!))
    return '사서 쓰면 가장 큰 위험은 벤더 종속이에요. 빠져나올 길 (래퍼 · 기록 내보내기) 을 적어요.'
  if (!/\d/.test(body('다시 볼 때')!))
    return '다시 볼 때는 숫자로 (예: 월 5천만 건, 가격 연 10%). 그래야 언제 다시 정할지 모두 알아요.'
  return null
}

export const ctoBuyBuild: MissionDef = {
  id: 'cto-build-or-buy',
  title: '[CTO] 사서 쓸까 만들까: 3년 총비용으로',
  summary:
    '푸시 알림을 SaaS 로 살지, 직접 만들지, 오픈소스로 운영할지 정한다. 마도진은 월 이용료와 한 번 만드는 비용만 비교한다. 운영 인력까지 넣은 3년 총비용과 위험 · 대응으로 결정하고, 언제 다시 볼지도 적는다.',
  rank: 'CTO',
  skill: 'Python · 기술 전략',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'cto-build-or-buy',
  names: ['~/buy-or-build/DECISION.md'],
  parSeconds: 660,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'tco.py 의 tco 를 완성해 test_tco.py 통과',
      hint: '`cd ~/buy-or-build` → `code tco.py`: 만드는 인월 × PERSON_MONTH + (이용료 + 인프라) × 12 × years + 운영 인원 × PERSON_MONTH × 12 × years, round. 그다음 `python3 test_tco.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'DECISION.md: 셋의 3년 비용 · 위험과 대응 · 결정 · 다시 볼 숫자',
      hint: '`python3 tco.py` → `cat memo-from-devil.md vendor-quote.md` → `cp ~/templates/buy-or-build.md DECISION.md` → `code DECISION.md`. 비용은 tco.py 숫자 그대로, 위험마다 "→ 대응", 벤더 종속은 꼭.',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(OPTIONS).catch(() => '')) === csv() &&
        buyBuildProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? buyBuildProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '총비용 식',
      commands: ['cd ~/buy-or-build', 'cat options.csv', 'cat test_tco.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '한 번 드는 돈 + 매달 드는 돈 + 운영하는 사람.',
    },
    {
      title: '숫자와 견적',
      commands: ['python3 test_tco.py', 'python3 tco.py', 'cat memo-from-devil.md', 'cat vendor-quote.md'],
      text: `3년: buy-saas ${TCO['buy-saas']}, open-source ${TCO['open-source']}, build ${TCO.build} (만원). 메모는 운영 인력을 빼먹었다.`,
    },
    {
      title: '결정 쓰기',
      commands: ['cp ~/templates/buy-or-build.md DECISION.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '차별점이 아닌 것은 사고, 사람은 차별점에 쓴다. 대신 빠져나올 길을 만들어 둔다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'CTO님, 푸시 알림 건입니다. ~/buy-or-build. 사면 매달 돈 나가고, 만들면 한 번이면 끝입니다. 만들죠.',
      },
      {
        from: 'angel',
        text: '만들고 나면 누가 밤에 푸시 서버를 지키는지도 같이 봐 주세요. 팀이 벌써 바빠요.',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: 'ops_fte 0.5 면 한 사람의 절반이 3년 내내예요. 그것도 돈이죠.' }],
    },
    complete: [
      { from: 'devil', text: '운영 인력까지 넣으니 만드는 쪽이 두 배 가까이 비싸군요. …이번엔 사는 걸로 하죠.' },
      { from: 'angel', text: '아낀 반 사람 몫으로 출근길 경로 개선을 시작하기로 했어요. 다들 좋아해요.' },
    ],
  },
}
