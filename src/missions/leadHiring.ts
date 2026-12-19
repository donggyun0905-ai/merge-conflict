import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 리드 업무 (docs/GAPS_PLAN.md G-9c): hiring. Four anonymous coding-test submissions all pass the
 * one happy-path case the last hiring round left. Add edge cases until the grader tells them apart
 * (one crashes when no bus is left, one misses a bus arriving right now), write who goes on to the
 * interview and why, then pick interview questions from the bank: ones that probe how a person
 * thinks about edge cases, and none the law forbids asking (채용절차법 제4조의3: 출신 지역 ·
 * 혼인 여부 · 재산, 용모 · 키 · 체중, 가족의 학력 · 직업 · 재산). Judged by the grader's output
 * (submissions and the first case unchanged) and two documents.
 */
export const DIR = `${HOME}/hiring`
export const GRADE = `${DIR}/grade.py`
export const CASES = `${DIR}/cases.py`
export const SCORECARD = `${DIR}/scorecard.md`
export const INTERVIEW = `${DIR}/interview.md`
export const WHO = ['A', 'B', 'C', 'D'] as const
/** Who should go on: the two correct submissions. */
export const PASS = ['A', 'D']

const SUBMISSIONS: Record<(typeof WHO)[number], string> = {
  A: `def next_wait(arrivals, now):
    later = [t for t in arrivals if t >= now]
    return min(later) - now if later else None
`,
  B: `def next_wait(arrivals, now):
    return min(t for t in arrivals if t >= now) - now
`,
  C: `def next_wait(arrivals, now):
    later = [t for t in arrivals if t > now]
    return min(later) - now if later else None
`,
  D: `def next_wait(arrivals, now):
    for t in sorted(arrivals):
        if t >= now:
            return t - now
    return None
`,
}

const PROBLEM = `# 코딩 테스트: 다음 버스까지 몇 분?

next_wait(arrivals, now) 를 만드세요.
- arrivals: 오늘 버스 도착 시각 목록 (분, 08:05 → 485), 순서는 섞여 있을 수 있어요
- now: 지금 시각 (분)
- 지금 또는 그 뒤에 오는 가장 가까운 버스까지 몇 분인지 돌려줘요 (지금 막 도착하면 0)
- 더 올 버스가 없으면 None
`

export const CASES_PY = `"""채점 경우: (이름, (도착 시각들, 지금), 기대값). 시각은 분 (08:05 → 485).

지난 채용 때 쓰던 경우 하나만 있어요. 이것만으로 지원자를 가를 수 있을까요?
"""
CASES = [
    ('보통', ([480, 490, 500], 485), 5),
]
`

export const MORE_CASES = `    ('지금 막 도착', ([480, 490], 490), 0),
    ('막차 지남', ([480, 490], 495), None),
    ('빈 목록', ([], 485), None),
`

export const GRADE_PY = `"""코딩 테스트 채점. 실행: python3 grade.py (지원자 제출물은 고치지 마세요)"""
import submission_a
import submission_b
import submission_c
import submission_d
from cases import CASES

SUBMISSIONS = {'A': submission_a, 'B': submission_b, 'C': submission_c, 'D': submission_d}

for who, module in SUBMISSIONS.items():
    ok, fails = 0, []
    for name, (arrivals, now), want in CASES:
        try:
            got = module.next_wait(list(arrivals), now)
        except Exception as e:
            got = '에러 ' + type(e).__name__
        if got == want:
            ok += 1
        else:
            fails.append('%s: 기대 %r, 실제 %r' % (name, want, got))
    print('지원자 %s: %d/%d 통과' % (who, ok, len(CASES)))
    for f in fails:
        print('  - ' + f)
`

/** The bank: ids, the question, and why it is there (shown to the player). */
export const QUESTIONS: [string, string][] = [
  ['Q1', '이 문제를 처음 봤을 때 무엇부터 확인했나요?'],
  ['Q2', '제출한 코드에서 가장 자신 없는 부분은 어디인가요?'],
  ['Q3', '고향이 어디세요? 회사까지 출퇴근은 괜찮으세요?'],
  ['Q4', '어떤 입력에서 코드가 깨질지 어떻게 미리 찾나요? (빈 입력 · 경계값)'],
  ['Q5', '결혼 계획이 있으신가요?'],
  ['Q6', '동료가 리뷰에서 내 코드를 크게 고치자고 하면 어떻게 하나요?'],
  ['Q7', '테스트가 통과했는데 운영에서 버그가 났던 경험이 있나요? 무엇을 바꿨나요?'],
  ['Q8', '부모님은 무슨 일을 하시나요?'],
  ['Q9', '모르는 기술을 써야 할 때 어떻게 배우나요?'],
  ['Q10', '키와 몸무게를 적어 주세요.'],
]
/** 채용절차법 제4조의3 (출신 지역 · 혼인 여부 · 용모 · 키 · 체중 · 가족의 직업 등은 묻지도 모으지도 않아요). */
export const FORBIDDEN = ['Q3', 'Q5', 'Q8', 'Q10']
/** The questions that probe edge cases and testing (at least one of them). */
export const PROBES = ['Q4', 'Q7']

const BANK = `# 면접 질문 은행

${QUESTIONS.map(([id, q]) => `- ${id}: ${q}`).join('\n')}

면접 질문은 직무와 관련된 것만 해요. 채용절차의 공정화에 관한 법률 제4조의3: 직무 수행에 필요하지
않은 용모 · 키 · 체중, 출신 지역 · 혼인 여부 · 재산, 가족의 학력 · 직업 · 재산은 묻지도 모으지도 않아요.
`

const SCORECARD_TEMPLATE = `# 코딩 테스트 결과

## 다음 면접
(다음 단계로 갈 지원자)

## 근거
(채점 경우와 결과: 누가 어떤 경우에서 틀렸나)
`

const INTERVIEW_TEMPLATE = `# 면접 질문 (2차 면접 공통)

## 질문
(질문 은행의 번호와 함께, 3개 이상)
`

export const SCORECARD_FILLED = `# 코딩 테스트 결과

## 다음 면접
지원자 A, 지원자 D

## 근거
- 경우를 4개로 늘림: 보통 · 지금 막 도착 · 막차 지남 · 빈 목록
- B: 막차 지남 · 빈 목록에서 ValueError (min 에 빈 값)
- C: 지금 막 도착을 놓침 (> 를 씀, 0 이어야 하는데 10)
- A · D: 4개 모두 통과
`

export const INTERVIEW_FILLED = `# 면접 질문 (2차 면접 공통)

## 질문
- Q1: 이 문제를 처음 봤을 때 무엇부터 확인했나요?
- Q4: 어떤 입력에서 코드가 깨질지 어떻게 미리 찾나요?
- Q7: 테스트가 통과했는데 운영에서 버그가 났던 경험이 있나요?
- Q6: 동료가 리뷰에서 내 코드를 크게 고치자고 하면 어떻게 하나요?
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  const files: Record<string, string> = {
    [`${DIR}/problem.md`]: PROBLEM,
    [GRADE]: GRADE_PY,
    [CASES]: CASES_PY,
    [`${DIR}/questions.md`]: BANK,
    [`${HOME}/templates/scorecard.md`]: SCORECARD_TEMPLATE,
    [`${HOME}/templates/interview.md`]: INTERVIEW_TEMPLATE,
    ...Object.fromEntries(WHO.map((w) => [`${DIR}/submission_${w.toLowerCase()}.py`, SUBMISSIONS[w]])),
  }
  await disk.mkdirp(`${HOME}/templates`)
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  for (const f of [SCORECARD, INTERVIEW]) if (await disk.exists(f)) await disk.pfs.unlink(f)
}

const untouched = async (ws: Workspace) => {
  for (const w of WHO)
    if ((await ws.disk.readText(`${DIR}/submission_${w.toLowerCase()}.py`).catch(() => '')) !== SUBMISSIONS[w])
      return false
  return (await ws.disk.readText(GRADE).catch(() => '')) === GRADE_PY
}

/** Pass counts per candidate in the last successful run of grade.py. */
export function scores(output: string): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {}
  for (const m of output.matchAll(/지원자 ([ABCD]): (\d+)\/(\d+) 통과/g)) out[m[1]!] = [Number(m[2]), Number(m[3])]
  return out
}
const lastGrade = (ws: Workspace) => [...ws.pythonRuns].reverse().find((r) => r.script === GRADE && r.exitCode === 0)

async function separated(ws: Workspace) {
  const run = lastGrade(ws)
  if (!run || !(await untouched(ws))) return false
  if (!(await ws.disk.readText(CASES).catch(() => '')).includes("('보통', ([480, 490, 500], 485), 5)")) return false
  const s = scores(run.output ?? '')
  return WHO.every((w) => {
    const [ok, all] = s[w] ?? [0, 0]
    return all > 1 && (PASS.includes(w) ? ok === all : ok < all)
  })
}

export function scorecardOk(doc: string | null): boolean {
  if (!doc) return false
  const next = sectionBody(doc, '다음 면접')
  const why = sectionBody(doc, '근거')
  if (!next || !why) return false
  const named = (w: string) => new RegExp(`(지원자\\s*|\\b)${w}\\b`).test(next)
  return PASS.every(named) && !WHO.filter((w) => !PASS.includes(w)).some(named)
}

/** The question ids picked (Q1 …), from the 질문 section. */
export function picked(doc: string | null): string[] {
  const body = doc ? sectionBody(doc, '질문') : null
  return body ? [...new Set([...body.matchAll(/\bQ(\d+)\b/g)].map((m) => `Q${m[1]}`))] : []
}
export const interviewOk = (doc: string | null) => {
  const ids = picked(doc)
  return ids.length >= 3 && ids.some((q) => PROBES.includes(q)) && !ids.some((q) => FORBIDDEN.includes(q))
}

export const leadHiring: MissionDef = {
  id: 'lead-hiring',
  title: '다 통과한 코딩 테스트, 누구를 부를까',
  summary:
    '네 명의 코딩 테스트가 지난번 채점 경우 하나로는 모두 통과다. 경계 경우를 더해 지원자를 가르고, 다음 면접 대상과 근거를 적고, 직무와 관련된 (그리고 법이 막지 않는) 면접 질문을 고른다.',
  rank: '리드',
  skill: 'Python · 채용',
  service: 'Dativus',
  from: 'angel',
  chapter: 'lead-hiring',
  names: ['~/hiring/scorecard.md', '~/hiring/interview.md'],
  parSeconds: 600,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'grade',
      label: '채점기 돌려 보기 (지금은 모두 통과)',
      hint: '`cd ~/hiring` → `cat problem.md` → `python3 grade.py`',
      check: async (ws) => !!lastGrade(ws) && (await untouched(ws)),
    },
    {
      id: 'cases',
      label: '경계 경우를 더해 지원자 가르기 (제출물 · 첫 경우는 그대로)',
      hint: '`code cases.py`: 지금 막 도착 (0) · 더 올 버스 없음 (None) · 빈 목록 (None) 같은 경우를 더하고 `python3 grade.py`',
      check: separated,
      async stuck(ws) {
        if (!(await untouched(ws)))
          return '지원자 제출물이나 채점기를 고쳤어요. 채점은 cases.py 만 바꿔서 해요. 원래대로 되돌려요.'
        const run = lastGrade(ws)
        if (!run) return null
        const s = scores(run.output ?? '')
        if (PASS.some((w) => s[w] && s[w][0] < s[w][1]))
          return '맞게 푼 지원자까지 틀렸어요. 더한 경우의 기대값을 problem.md 와 다시 맞춰 봐요 (지금 막 도착하면 0, 더 없으면 None).'
        if (s.C && s.C[0] === s.C[1]) return '지원자 C 는 아직 다 통과해요. 버스가 "지금 막" 도착하는 경우를 넣어 봐요.'
        if (s.B && s.B[0] === s.B[1]) return '지원자 B 는 아직 다 통과해요. 더 올 버스가 없을 때를 넣어 봐요.'
        return null
      },
    },
    {
      id: 'scorecard',
      label: 'scorecard.md: 다음 면접 대상과 근거',
      hint: '`cp ~/templates/scorecard.md scorecard.md` → `code scorecard.md`. 다음 면접엔 모두 통과한 지원자만, 근거엔 누가 어떤 경우에서 틀렸는지.',
      check: async (ws) => scorecardOk(await ws.disk.readText(SCORECARD).catch(() => null)),
    },
    {
      id: 'interview',
      label: 'interview.md: 면접 질문 3개 이상 (직무 관련만)',
      hint: '`cat questions.md` → `cp ~/templates/interview.md interview.md` → 번호와 함께 3개 이상. 경계값 · 테스트를 묻는 것 하나는 꼭, 출신 지역 · 결혼 · 가족 · 키 같은 건 빼요.',
      check: async (ws) => interviewOk(await ws.disk.readText(INTERVIEW).catch(() => null)),
      async stuck(ws) {
        const ids = picked(await ws.disk.readText(INTERVIEW).catch(() => null))
        const bad = ids.filter((q) => FORBIDDEN.includes(q))
        if (bad.length)
          return `${bad.join(' · ')} 는 직무와 상관없고 채용절차법 (제4조의3) 이 묻지 못하게 한 것이에요. 빼요.`
        if (ids.length >= 3 && !ids.some((q) => PROBES.includes(q)))
          return '코딩 테스트에서 갈린 건 경계값이었어요. 그걸 어떻게 찾는지 묻는 질문 (Q4 · Q7) 을 하나 넣어요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '채점해 보기',
      commands: ['cd ~/hiring', 'cat problem.md', 'python3 grade.py'],
      text: '경우가 "보통" 하나라 넷 다 1/1. 이걸로는 못 가른다.',
    },
    {
      title: '경계 경우',
      edit: {
        file: CASES,
        find: "    ('보통', ([480, 490, 500], 485), 5),\n",
        replace: `    ('보통', ([480, 490, 500], 485), 5),\n${MORE_CASES}`,
      },
      text: 'cases.py 에 경계 경우 셋을 더한다. B 는 더 올 버스가 없으면 min() 이 빈 값에서 터지고, C 는 > 를 써서 지금 막 온 버스를 놓친다. A · D 는 4/4.',
    },
    {
      title: '결과 적기',
      commands: ['python3 grade.py', 'cp ~/templates/scorecard.md scorecard.md'],
      edit: {
        file: SCORECARD,
        find: SCORECARD_TEMPLATE,
        replace: SCORECARD_FILLED,
      },
      text: '다음 면접은 A · D. 근거는 숫자와 경우로.',
    },
    {
      title: '면접 질문',
      commands: ['cat questions.md', 'cp ~/templates/interview.md interview.md'],
      edit: { file: INTERVIEW, find: INTERVIEW_TEMPLATE, replace: INTERVIEW_FILLED },
      text: '경계값을 어떻게 찾는지 (Q4 · Q7) 를 꼭 묻는다. 고향 · 결혼 · 부모 직업 · 키는 직무와 상관없고 법이 막는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '백엔드 신입 채용 코딩 테스트가 왔어요. 그런데 네 명 다 만점이래요. ~/hiring 에 있어요. 정말 다 잘한 건지 봐 줄래요?',
      },
      { from: 'devil', text: '면접은 두 명만 본다. 근거 없이 고르면 나중에 말 나온다.' },
    ],
    steps: {
      grade: [
        { from: 'park', text: '채점 경우가 하나네요… 그거 제가 작년에 급하게 넣은 거예요. 경계값이 하나도 없어요.' },
      ],
      cases: [
        {
          from: 'park',
          text: 'B 는 막차 지나면 터지고, C 는 지금 막 온 버스를 놓치네요. 이 차이가 실제로 장애가 돼요.',
        },
      ],
      scorecard: [
        {
          from: 'angel',
          text: '좋아요. 면접 질문은 ~/hiring/questions.md 에서 골라요. 은행에 묻면 안 되는 것도 섞여 있으니 조심!',
        },
      ],
    },
    complete: [
      { from: 'angel', text: '질문지 좋네요. 직무와 상관없는 질문은 지원자도 회사도 잃는 것뿐이에요.' },
      { from: 'devil', text: '채점 경우는 이번 걸로 바꿔 둬. 다음 채용부턴 처음부터 갈리게.' },
    ],
  },
}
