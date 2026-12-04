import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** The lead's team: four weeks of signals, before anyone says "I'm fine". */
export const TEAM_DIR = `${HOME}/team`
export const SIGNALS = `${TEAM_DIR}/signals.csv`
export const SCRIPT = `${TEAM_DIR}/signals.py`
export const TEST = `${TEAM_DIR}/test_signals.py`
export const TEMPLATE = `${HOME}/templates/one-on-one.md`
export const AGENDA = `${TEAM_DIR}/AGENDA.md`

export const MEMBERS = ['박지훈', '최유나', '김하늘', '이서준'] as const

/** name → [overtime hours, on-call pages] for weeks 1..4 (week 4 is the latest). */
const WEEKS: Record<(typeof MEMBERS)[number], [number, number][]> = {
  박지훈: [
    [6, 3],
    [5, 2],
    [7, 2],
    [4, 2],
  ],
  최유나: [
    [13, 0],
    [4, 1],
    [14, 0],
    [5, 1],
  ],
  김하늘: [
    [9, 1],
    [11, 0],
    [13, 1],
    [16, 0],
  ],
  이서준: [
    [2, 0],
    [3, 0],
    [1, 0],
    [2, 1],
  ],
}

export const OVERTIME_LIMIT = 12
export const PAGES_LIMIT = 8

/** The rule signals.py should follow: the last two weeks both over the overtime line, or too many pages in four weeks. */
export function atRisk(): string[] {
  return MEMBERS.filter((m) => {
    const w = WEEKS[m]
    const lastTwo = w.slice(-2).every(([o]) => o >= OVERTIME_LIMIT)
    const pages = w.reduce((a, [, p]) => a + p, 0)
    return lastTwo || pages >= PAGES_LIMIT
  })
}

const signalsCsv = () =>
  [
    'name,week,overtime_h,pages',
    ...MEMBERS.flatMap((m) => WEEKS[m].map(([o, p], i) => `${m},${i + 1},${o},${p}`)),
  ].join('\n') + '\n'

const RISK_TODO = `def at_risk(rows):
    """번아웃 위험인 사람 이름들 (signals.csv 에 나온 순서대로).

    - 최근 2주(가장 큰 week 두 개) 모두 야근 OVERTIME_LIMIT 시간 이상, 또는
    - 4주 온콜 호출 합이 PAGES_LIMIT 회 이상
    """
    # TODO
    raise NotImplementedError('at_risk 를 채워 주세요')
`

const RISK_DONE = `def at_risk(rows):
    """번아웃 위험인 사람 이름들 (signals.csv 에 나온 순서대로).

    - 최근 2주(가장 큰 week 두 개) 모두 야근 OVERTIME_LIMIT 시간 이상, 또는
    - 4주 온콜 호출 합이 PAGES_LIMIT 회 이상
    """
    names = []
    for row in rows:
        if row['name'] not in names:
            names.append(row['name'])
    risky = []
    for name in names:
        weeks = sorted((r for r in rows if r['name'] == name), key=lambda r: r['week'])
        last_two = weeks[-2:]
        overtime = len(last_two) == 2 and all(r['overtime_h'] >= OVERTIME_LIMIT for r in last_two)
        pages = sum(r['pages'] for r in weeks) >= PAGES_LIMIT
        if overtime or pages:
            risky.append(name)
    return risky
`

export const SIGNALS_PY = `"""팀 신호 보기. 실행: python3 signals.py

숫자는 대화를 시작할 이유일 뿐, 평가가 아니다. 위험 신호가 보이면 1:1 을 먼저 잡는다.
"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OVERTIME_LIMIT = ${OVERTIME_LIMIT}  # 주 야근 시간
PAGES_LIMIT = ${PAGES_LIMIT}  # 4주 온콜 호출 횟수


def load(path=os.path.join(HERE, 'signals.csv')):
    with open(path, encoding='utf-8') as f:
        return [
            {'name': r['name'], 'week': int(r['week']), 'overtime_h': int(r['overtime_h']), 'pages': int(r['pages'])}
            for r in csv.DictReader(f)
        ]


${RISK_TODO}

if __name__ == '__main__':
    rows = load()
    for name in dict.fromkeys(r['name'] for r in rows):
        weeks = [r for r in rows if r['name'] == name]
        print(f"{name}  야근 {[r['overtime_h'] for r in weeks]}  온콜 {sum(r['pages'] for r in weeks)}회")
    print('1:1 먼저: ' + (', '.join(at_risk(rows)) or '없음'))
`

export const TEST_PY = `"""at_risk() 테스트. 실행: python3 test_signals.py (테스트는 고치지 마세요)"""
from signals import at_risk


def rows(name, weeks):
    return [{'name': name, 'week': i + 1, 'overtime_h': o, 'pages': p} for i, (o, p) in enumerate(weeks)]


# 1. 최근 2주 연속 야근
assert at_risk(rows('a', [(0, 0), (0, 0), (12, 0), (13, 0)])) == ['a']
# 2. 띄엄띄엄 야근은 아직 아니다
assert at_risk(rows('b', [(15, 0), (2, 0), (15, 0), (3, 0)])) == [], '연속이 아니면 위험으로 보지 않아요'
# 3. 온콜 호출이 쌓이면 위험
assert at_risk(rows('c', [(0, 2), (0, 2), (0, 2), (0, 2)])) == ['c']
# 4. 여러 명이면 파일 순서대로
assert at_risk(rows('d', [(0, 9)]) + rows('e', [(0, 0)]) + rows('f', [(20, 0), (20, 0)])) == ['d', 'f']

print('OK — 테스트 4개 통과')
`

export const TEMPLATE_TEXT = `# 1:1 준비

## 대상
(누구와 먼저 이야기하나)

## 확인한 것
(숫자로 본 신호: 평가가 아니라 대화의 이유)

## 질문
(열린 질문: "요즘 어때요?" 처럼 답이 정해지지 않은 것)

## 조정
(리드가 바로 바꿔 줄 수 있는 것)
`

const FILLED = `# 1:1 준비

## 대상
박지훈, 김하늘

## 확인한 것
- 박지훈: 4주 온콜 호출 9회. 새벽 호출이 몰렸어요.
- 김하늘: 최근 2주 야근 13시간 · 16시간. 배치 장애 뒤로 계속 늘었어요.

## 질문
- 요즘 일하면서 제일 힘든 게 뭐예요?
- 제가 덜어 줄 수 있는 게 있다면 뭘까요?

## 조정
- 온콜 순번을 다시 짜서 박지훈님 다음 2주는 빼기
- 김하늘님 배치 리팩터링은 다음 스프린트로 미루고, 이번 주는 정시 퇴근
`

async function prepare(disk: Disk) {
  await disk.mkdirp(TEAM_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [SIGNALS]: signalsCsv(),
    [SCRIPT]: SIGNALS_PY,
    [TEST]: TEST_PY,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

/** The right people (and only them), with open questions and something the lead will change. */
export function agendaOk(doc: string | null): boolean {
  if (!doc) return false
  const who = sectionBody(doc, '대상')
  const seen = sectionBody(doc, '확인한 것')
  const questions = sectionBody(doc, '질문')
  const changes = sectionBody(doc, '조정')
  if (!who || !seen || !questions || !changes) return false
  const risky = atRisk()
  if (!risky.every((m) => who.includes(m))) return false
  if (MEMBERS.some((m) => !risky.includes(m) && who.includes(m))) return false
  return /\?|？/.test(questions)
}

async function agendaReady(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0)) return false
  if ((await ws.disk.readText(SIGNALS).catch(() => '')) !== signalsCsv()) return false
  return agendaOk(await ws.disk.readText(AGENDA).catch(() => null))
}

export const oneOnOne: MissionDef = {
  id: 'lead-one-on-one',
  title: '"괜찮아요" 라고 하기 전에 — 팀원 1:1',
  summary:
    '팀원들은 힘들다고 먼저 말하지 않는다. 4주치 야근 · 온콜 신호에서 먼저 이야기할 사람을 찾고, 듣고 바꿔 줄 1:1 을 준비한다.',
  rank: '리드',
  skill: 'Python · 팀 관리',
  service: 'Dativus',
  from: 'angel',
  chapter: 'lead-one-on-one',
  names: ['~/team/AGENDA.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'signals.py 의 at_risk 를 완성해 test_signals.py 통과',
      hint: '`cd ~/team` → `code signals.py`. 이름마다 week 순으로 정렬해서, 마지막 두 주가 모두 `OVERTIME_LIMIT` 이상이거나 `pages` 합이 `PAGES_LIMIT` 이상이면 위험. 이름은 파일에 처음 나온 순서대로. 그다음 `python3 test_signals.py`.',
      check: testsPassed,
    },
    {
      id: 'agenda',
      label: '먼저 만날 사람의 1:1 준비 AGENDA.md (대상 · 확인한 것 · 질문 · 조정)',
      hint: '`python3 signals.py` 로 누구인지 보고, `cp ~/templates/one-on-one.md AGENDA.md` → `code AGENDA.md`. 대상엔 위험 신호가 있는 사람만, 질문은 열린 질문(물음표)으로, 조정엔 리드가 바로 바꿀 수 있는 것을.',
      check: agendaReady,
    },
  ],

  solution: [
    {
      title: '신호 보기',
      commands: ['cd ~/team', 'cat signals.csv'],
      text: '네 명, 4주치 야근 시간과 온콜 호출 횟수.',
    },
    {
      title: '위험 신호 찾기',
      commands: ['cat test_signals.py'],
      edit: { file: SCRIPT, find: RISK_TODO, replace: RISK_DONE },
      text: '한 주 튄 야근은 넘기고, 최근 2주 연속인지 본다. 온콜은 4주 합으로. 숫자는 판단이 아니라 대화를 시작할 이유다.',
    },
    {
      title: '누구와 먼저',
      commands: ['python3 test_signals.py', 'python3 signals.py'],
      text: '박지훈(온콜 9회) · 김하늘(최근 2주 야근 13 · 16시간). 최유나는 들쭉날쭉하지만 연속은 아니다.',
    },
    {
      title: '1:1 준비',
      commands: ['cp ~/templates/one-on-one.md AGENDA.md'],
      edit: { file: AGENDA, find: TEMPLATE_TEXT, replace: FILLED },
      text: '숫자로 이유를, 열린 질문으로 이야기를, 조정으로 행동을. 1:1 은 리드가 듣는 시간이다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '리드가 되면 제일 놓치기 쉬운 게 사람이에요. 다들 "괜찮아요" 라고 하거든요. ~/team 에 4주치 신호가 있어요. 누구와 먼저 이야기할지 찾아봐요',
      },
      {
        from: 'devil',
        text: '번아웃으로 한 명 나가면 그 일은 다 남은 사람 몫이다. 숫자로 먼저 보고, 말로 확인해.',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '이제 python3 signals.py 로 누구인지 보고, 1:1 을 준비해요. 양식은 ~/templates/one-on-one.md',
        },
      ],
    },
    complete: [
      { from: 'angel', text: '김하늘님이 "먼저 물어봐 줘서 고마웠다" 고 하셨대요. 이런 리드가 팀을 지켜요' },
      { from: 'devil', text: '…온콜 순번 다시 짠 거 봤다. 박지훈이 이번 주 처음으로 칼퇴했다더라.' },
    ],
  },
}
