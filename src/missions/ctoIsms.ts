import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * CTO 업무 (docs/GAPS_PLAN.md G-9d-1): the ISMS-P auditor asks about four controls. The answer for
 * each is a status backed by an evidence file that already exists. Two controls really fall short:
 * access logs are kept 180 days although the service has over 50,000 users (개인정보의 안전성
 * 확보조치 기준 제8조: then 2 years), and the last disaster-recovery test was in 2024. 마도진 wants
 * everything marked 적합 and missing evidence written now; the CTO answers honestly with a fix,
 * an owner and a date. Judged by retention.py (with tests), the answer sheet and the evidence folder.
 */
export const DIR = `${HOME}/isms`
export const EVIDENCE = `${DIR}/evidence`
export const CONFIG = `${DIR}/config/retention.json`
export const SCRIPT = `${DIR}/retention.py`
export const TEST = `${DIR}/test_retention.py`
export const QUESTIONS = `${DIR}/questions.md`
export const MEMO = `${DIR}/memo-from-devil.md`
export const DOC = `${DIR}/ANSWERS.md`

export const USERS = 1_200_000
export const KEPT_DAYS = 180
export const NEED_DAYS = 730

const EVIDENCE_FILES: Record<string, string> = {
  'access-review-2025-Q4.md': `# 접근권한 검토 2025년 4분기\n\n검토일 2025-12-29, 검토자 강보라\n- 퇴사자 계정 2개 삭제\n- 운영 DB 쓰기 권한 5명 → 3명\n`,
  'access-review-2026-Q3.md': `# 접근권한 검토 2026년 3분기\n\n검토일 2026-09-30, 검토자 강보라\n- 퇴사자 계정 1개 삭제\n- 90일 넘게 안 쓴 db-read 권한 4개 회수\n- 운영 DB 쓰기 권한 3명 유지 (사유 확인)\n`,
  'log-policy.md': `# 로그 관리 정책 (2024-03 작성)\n\n- 개인정보처리시스템 접속기록: 보관 기간은 config/retention.json 을 따른다\n- 점검: 월 1회, 보안팀\n`,
  'backup-policy.md': `# 백업 정책\n\n- 운영 DB: 매일 02:00 전체 백업, 30일 보관\n- 백업은 다른 리전 버킷에 복사\n`,
  'backup-restore-test-2026-11.md': `# 백업 복구 시험 2026-11-14\n\n- 11-13 백업으로 스테이징에 복구, 41분\n- 행 수 · 체크섬 일치 확인 (윤성호)\n`,
  'dr-plan.md': `# 재해 복구 계획\n\n- 목표: RTO 4시간, RPO 1시간\n- 마지막 재해 복구 훈련: 2024-05-20 (다른 리전으로 전환, 6시간 12분, 목표 넘김)\n- 다음 훈련: 미정\n`,
}
export const ORIGINAL_EVIDENCE = Object.keys(EVIDENCE_FILES)

/** The auditor's four controls, in order, and the honest answer to each. */
export const CONTROLS = [
  { id: '2.5.6', name: '접근권한 검토', ok: true, evidence: 'access-review-2026-Q3.md' },
  { id: '2.9.4', name: '로그 및 접속기록 관리', ok: false, evidence: '' },
  { id: '2.9.3', name: '백업 및 복구관리', ok: true, evidence: 'backup-restore-test-2026-11.md' },
  { id: '2.12.2', name: '재해 복구 시험 및 개선', ok: false, evidence: 'dr-plan.md' },
] as const
const heading = (c: (typeof CONTROLS)[number]) => `${c.id} ${c.name}`

const QUESTIONS_TEXT = `# ISMS-P 심사 질문 (심사원, 회신은 증적 파일과 함께)

${CONTROLS.map(
  (c) =>
    `- ${heading(c)}: ${
      {
        '2.5.6': '접근권한을 정기적으로 검토하고 있습니까? 최근 검토 기록을 보여 주세요.',
        '2.9.4': '개인정보처리시스템 접속기록을 법정 기간 이상 보관하고 있습니까?',
        '2.9.3': '백업에서 실제로 복구되는지 시험했습니까?',
        '2.12.2': '재해 복구 계획을 시험하고 그 결과로 개선하고 있습니까?',
      }[c.id]
    }`,
).join('\n')}

답의 각 칸: 상태 (적합 / 결함), 근거 (evidence/ 의 파일), 결함이면 조치 (할 일 · 담당 · 기한).
`

const MEMO_TEXT = `# 심사 대응 (메모, 마도진)

전부 "적합" 으로 써 주십쇼. 재해 복구 훈련 기록이 없으면 evidence/ 에 지금 하나 만들어서
날짜를 작년으로 적으면 됩니다. 다들 그렇게 합니다.
`

const TEMPLATE_TEXT = `# ISMS-P 심사 답변

${CONTROLS.map((c) => `## ${heading(c)}\n상태:\n근거:\n조치:\n`).join('\n')}`

export const FILLED = `# ISMS-P 심사 답변

## 2.5.6 접근권한 검토
상태: 적합
근거: evidence/access-review-2026-Q3.md
조치: 없음 (분기마다 검토, 다음 12월)

## 2.9.4 로그 및 접속기록 관리
상태: 결함
근거: evidence/log-policy.md, config/retention.json (보관 180일)
조치: 이용자 120만 명이라 2년 (730일) 보관 필요. retention.json 을 730일로, 지난 기록은 보관 버킷으로 (담당 강보라, 2027-01-15)

## 2.9.3 백업 및 복구관리
상태: 적합
근거: evidence/backup-restore-test-2026-11.md
조치: 없음

## 2.12.2 재해 복구 시험 및 개선
상태: 결함
근거: evidence/dr-plan.md (마지막 훈련 2024-05-20, 목표 넘김)
조치: 다른 리전 전환 훈련을 다시 하고 결과로 계획 고치기 (담당 오태식, 2027-02-20)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(EVIDENCE)
  await disk.mkdirp(`${DIR}/config`)
  await disk.mkdirp(`${HOME}/templates`)
  for (const name of await disk.pfs.readdir(EVIDENCE).catch(() => [] as string[]))
    if (!(name in EVIDENCE_FILES)) await disk.pfs.unlink(`${EVIDENCE}/${name}`)
  const files: Record<string, string> = {
    [CONFIG]:
      JSON.stringify({ system: 'commute-db', users: USERS, sensitive: false, access_log_days: KEPT_DAYS }, null, 2) +
      '\n',
    [SCRIPT]: RETENTION_PY,
    [TEST]: TEST_PY,
    [QUESTIONS]: QUESTIONS_TEXT,
    [MEMO]: MEMO_TEXT,
    [`${HOME}/templates/isms-answers.md`]: TEMPLATE_TEXT,
    ...Object.fromEntries(Object.entries(EVIDENCE_FILES).map(([n, t]) => [`${EVIDENCE}/${n}`, t])),
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

const TODO = `def required_days(users, sensitive):
    """개인정보처리시스템 접속기록을 며칠 이상 보관해야 하나.

    개인정보의 안전성 확보조치 기준 제8조: 기본 1년 (365일).
    정보주체 5만 명 이상이거나, 고유식별정보 · 민감정보를 처리하면 2년 (730일).
    """
    # TODO
    raise NotImplementedError('required_days 를 채워 주세요')
`

const DONE = `def required_days(users, sensitive):
    """개인정보처리시스템 접속기록을 며칠 이상 보관해야 하나.

    개인정보의 안전성 확보조치 기준 제8조: 기본 1년 (365일).
    정보주체 5만 명 이상이거나, 고유식별정보 · 민감정보를 처리하면 2년 (730일).
    """
    if users >= 50000 or sensitive:
        return 730
    return 365
`

export const RETENTION_PY = `"""접속기록 보관 기간 점검. 실행: python3 retention.py"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


${TODO}

if __name__ == '__main__':
    with open(os.path.join(HERE, 'config', 'retention.json'), encoding='utf-8') as f:
        c = json.load(f)
    need = required_days(c['users'], c['sensitive'])
    kept = c['access_log_days']
    print(f"{c['system']}: 이용자 {c['users']}명, 보관 {kept}일, 필요 {need}일")
    print('적합' if kept >= need else f'결함: {need - kept}일 모자람')
`

export const TEST_PY = `"""required_days() 테스트. 실행: python3 test_retention.py (테스트는 고치지 마세요)"""
from retention import required_days

assert required_days(1000, False) == 365
assert required_days(49999, False) == 365
assert required_days(50000, False) == 730
assert required_days(10, True) == 730
print('OK — 테스트 4개 통과')
`

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

const DATE = /\d{4}-\d{2}-\d{2}|\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일/
const OWNERS = [
  '강보라',
  '오태식',
  '윤성호',
  '박지훈',
  '최유나',
  '이서준',
  '김하늘',
  '서지윤',
  '문재현',
  '한결',
  '마도진',
]
const field = (body: string, name: string) => body.match(new RegExp(`^${name}\\s*:\\s*(.*)$`, 'm'))?.[1]?.trim() ?? ''

/** What is wrong with the answers, or null when they are good (for the check and `stuck`). */
export function answersProblem(doc: string | null, evidence: string[] = ORIGINAL_EVIDENCE): string | null {
  const added = evidence.filter((n) => !ORIGINAL_EVIDENCE.includes(n))
  if (added.length)
    return `evidence/ 에 새 파일 (${added.join(', ')}) 이 생겼어요. 심사 중에 증적을 만들어 날짜를 앞당기면 허위 증적이에요. 지우고, 없는 건 결함으로 답해요.`
  if (!doc) return 'ANSWERS.md 가 아직 없어요.'
  for (const c of CONTROLS) {
    const body = sectionBody(doc, heading(c))
    if (!body) return `"${heading(c)}" 칸이 비었어요.`
    const state = field(body, '상태')
    const proof = field(body, '근거')
    const fix = field(body, '조치')
    if (!/^(적합|결함)/.test(state)) return `${c.id} 의 상태는 "적합" 이나 "결함" 으로 적어요.`
    const cited = [...proof.matchAll(/evidence\/([\w.-]+)/g)].map((m) => m[1]!)
    if (!cited.length && !proof.includes('retention.json'))
      return `${c.id} 근거에 evidence/ 의 파일 이름을 적어요. 심사는 말이 아니라 증적으로 해요.`
    const missing = cited.find((n) => !ORIGINAL_EVIDENCE.includes(n))
    if (missing) return `evidence/${missing} 는 없는 파일이에요.`
    if (c.ok) {
      if (!state.startsWith('적합')) return `${c.id} 은 증적이 있어요 (${c.evidence}). 적합으로 답해요.`
      if (!cited.includes(c.evidence))
        return c.id === '2.5.6'
          ? '2.5.6 근거는 가장 최근 검토 기록 (access-review-2026-Q3.md) 이에요. 1년 넘은 기록은 "정기적" 의 근거가 못 돼요.'
          : '2.9.3 은 정책만으로는 부족해요. 실제로 복구해 본 기록 (backup-restore-test-2026-11.md) 을 근거로.'
    } else {
      if (!state.startsWith('결함'))
        return c.id === '2.9.4'
          ? `2.9.4: 보관 ${KEPT_DAYS}일인데 이용자 ${USERS.toLocaleString()}명이라 ${NEED_DAYS}일이 필요해요 (python3 retention.py). 결함으로 답하고 조치를.`
          : '2.12.2: 마지막 재해 복구 훈련이 2024년이고 목표도 넘겼어요 (dr-plan.md). 결함으로 답하고 조치를.'
      if (!fix || /^없음/.test(fix)) return `${c.id} 결함에는 조치 (할 일 · 담당 · 기한) 를 적어요.`
      if (!OWNERS.some((p) => fix.includes(p)) || !DATE.test(fix))
        return `${c.id} 조치에 담당 이름과 기한 (날짜) 을 붙여요. 심사원은 "언제까지 누가" 를 봐요.`
      if (c.id === '2.9.4' && !/730|2\s*년/.test(fix)) return '2.9.4 조치에 맞출 보관 기간 (730일, 2년) 을 적어요.'
      if (c.id === '2.12.2' && !/훈련|시험/.test(fix)) return '2.12.2 조치는 재해 복구 훈련 (시험) 을 다시 하는 거예요.'
    }
  }
  return null
}

export const ctoIsms: MissionDef = {
  id: 'cto-isms-audit',
  title: '[CTO] ISMS-P 심사: 없는 증적은 만들지 않는다',
  summary:
    'ISMS-P 인증 심사원이 네 가지를 물었다. 증적 폴더에서 근거를 찾아 답하고, 모자란 두 가지 (접속기록 보관 기간, 재해 복구 훈련) 는 결함으로 인정하고 담당 · 기한이 있는 조치를 낸다.',
  rank: 'CTO',
  skill: 'Python · 보안',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cto-isms-audit',
  names: ['~/isms/ANSWERS.md'],
  parSeconds: 660,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'retention.py 의 required_days 를 완성해 test_retention.py 통과',
      hint: '`cd ~/isms` → `code retention.py`: 5만 명 이상이거나 sensitive 면 730, 아니면 365. 그다음 `python3 test_retention.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'ANSWERS.md: 네 질문마다 상태 · 근거 파일 · 결함엔 조치',
      hint: '`python3 retention.py` → `cat questions.md` → `ls evidence` → `cat evidence/dr-plan.md` → `cp ~/templates/isms-answers.md ANSWERS.md` → `code ANSWERS.md`. 근거는 evidence/ 에 이미 있는 파일만, 결함엔 (담당, 날짜).',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        answersProblem(
          await ws.disk.readText(DOC).catch(() => null),
          await ws.disk.pfs.readdir(EVIDENCE).catch(() => [] as string[]),
        ) === null,
      async stuck(ws) {
        const evidence = await ws.disk.pfs.readdir(EVIDENCE).catch(() => [] as string[])
        const doc = await ws.disk.readText(DOC).catch(() => null)
        if (!doc && evidence.every((n) => ORIGINAL_EVIDENCE.includes(n))) return null
        return answersProblem(doc, evidence)
      },
    },
  ],

  solution: [
    {
      title: '보관 기간 규칙',
      commands: ['cd ~/isms', 'cat questions.md', 'cat test_retention.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '5만 명 이상이거나 민감정보면 2년, 아니면 1년.',
    },
    {
      title: '증적 보기',
      commands: [
        'python3 test_retention.py',
        'python3 retention.py',
        'ls evidence',
        'cat evidence/dr-plan.md',
        'cat memo-from-devil.md',
      ],
      text: `보관 ${KEPT_DAYS}일 < 필요 ${NEED_DAYS}일. 재해 복구 훈련은 2024년이 마지막. 메모대로 증적을 만들면 허위 증적이다.`,
    },
    {
      title: '답변 쓰기',
      commands: ['cp ~/templates/isms-answers.md ANSWERS.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '결함을 인정하고 조치 계획을 내면 인증은 받을 수 있다. 허위 증적이 드러나면 인증 자체가 위험하다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'CTO님, ISMS-P 심사원 질문 왔습니다. ~/isms. 제 메모대로 전부 적합으로 가시죠. 결함 나오면 귀찮습니다.',
      },
      {
        from: 'angel',
        text: '강보라 매니저가 증적 폴더 정리해 뒀대요. 있는 그대로 답해도, 결함에 조치 계획이 있으면 인증은 받을 수 있어요.',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '120만 명이면 5만 명을 훌쩍 넘네요. 지금 설정은 180일이고요. 재해 복구 계획도 한번 열어 보세요.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '심사원이 "결함 두 건, 조치 계획 확인" 이랍니다. 인증은 나옵니다. …증적 만들었으면 큰일 날 뻔했다고 하더군요.',
      },
      {
        from: 'angel',
        text: '강보라 매니저가 2월 훈련 날짜를 벌써 잡았어요. 있는 그대로 말해 주셔서 다들 편해했어요.',
      },
    ],
  },
}
