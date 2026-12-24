import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { BOT_DIR, STATUS_DIR, chatbotFallback } from './chatbotFallback'
import type { MissionDef } from './types'

export const HEALTH = `${BOT_DIR}/healthcheck.py`
export const HEALTH_JSON = `${BOT_DIR}/out/health.json`
export const TEMPLATE = `${HOME}/templates/runbook-chatbot.md`
export const RUNBOOK = `${BOT_DIR}/RUNBOOK.md`

/** Everything the chatbot leans on. */
export const DEPENDENCIES = ['groq', 'ollama', 'vectordb'] as const

const STATUS_TODO = `def status_of(name):
    """status/<name>.txt 를 읽어 'up' 또는 'down' 을 돌려준다. 파일이 없으면 'down'."""
    # TODO
    raise NotImplementedError('status_of 를 채워 주세요')
`

const STATUS_DONE = `def status_of(name):
    """status/<name>.txt 를 읽어 'up' 또는 'down' 을 돌려준다. 파일이 없으면 'down'."""
    path = os.path.join(HERE, 'status', name + '.txt')
    try:
        with open(path, encoding='utf-8') as f:
            return 'up' if f.read().strip() == 'up' else 'down'
    except FileNotFoundError:
        return 'down'
`

export const HEALTH_PY = `"""챗봇이 기대는 것들이 살아 있는지 한 번에 본다. 실행: python3 healthcheck.py

결과는 화면과 out/health.json ({"groq": "up", ...}) 에 남는다.
하나라도 죽어 있으면 종료 코드 1 (알림 시스템이 이걸 보고 사람을 깨운다).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
DEPENDENCIES = ['groq', 'ollama', 'vectordb']


${STATUS_TODO}

if __name__ == '__main__':
    result = {name: status_of(name) for name in DEPENDENCIES}
    for name, state in result.items():
        print(f'{name:10} {state}')
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with open(os.path.join(HERE, 'out', 'health.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    sys.exit(1 if any(state != 'up' for state in result.values()) else 0)
`

export const TEMPLATE_TEXT = `# 온콜 런북: Dativus 사내 챗봇

## 증상
(사용자는 무엇을 보게 되나)

## 확인
(무엇으로 어디가 죽었는지 보나)

## 조치
(순서대로 무엇을 하나)

## 연락처
(누구에게 연락하나: 부서 · 이름)
`

const FILLED = `# 온콜 런북: Dativus 사내 챗봇

## 증상
챗봇이 "지금은 답변이 어려워요" 만 말하거나, 답이 평소보다 느리다.

## 확인
\`python3 healthcheck.py\` 로 groq · ollama · vectordb 상태를 본다. out/health.json 에 남는다.

## 조치
1. groq 만 down: 자동으로 ollama 폴백 중. 답변 기록(logs/answers.log)에 provider=ollama 가 찍히는지 본다.
2. ollama 도 down: 사내 GPU 서버를 인프라팀에 확인 요청.
3. vectordb down: 문서 검색이 안 된다. 데이터팀 DBA 에게 연락.

## 연락처
- 인프라팀 오태식 책임: GPU 서버 · Ollama
- 데이터팀 윤성호 책임: 벡터 DB
- 개발본부 마도진 실장: 30분 넘게 복구가 안 되면 보고
`

/** The health check script and the runbook template; the vector DB is flaky today. */
async function prepare(disk: Disk) {
  await chatbotFallback.setup(disk)
  await disk.mkdirp(`${HOME}/templates`)
  if (!(await disk.exists(HEALTH))) await disk.writeText(HEALTH, HEALTH_PY)
  if (!(await disk.exists(TEMPLATE))) await disk.writeText(TEMPLATE, TEMPLATE_TEXT)
  if (!(await disk.exists(`${STATUS_DIR}/vectordb.txt`))) await disk.writeText(`${STATUS_DIR}/vectordb.txt`, 'down\n')
}

/** What the health check should report right now, from the status files on disk. */
export async function currentHealth(disk: Disk): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const name of DEPENDENCIES) {
    const text = await disk.readText(`${STATUS_DIR}/${name}.txt`).catch(() => '')
    out[name] = text.trim() === 'up' ? 'up' : 'down'
  }
  return out
}

async function healthOk(ws: Workspace): Promise<boolean> {
  let got: Record<string, unknown>
  try {
    got = JSON.parse(await ws.disk.readText(HEALTH_JSON))
  } catch {
    return false
  }
  const want = await currentHealth(ws.disk)
  return Object.keys(got).length === DEPENDENCIES.length && DEPENDENCIES.every((n) => got[n] === want[n])
}

/** Sections a runbook must fill in. */
const SECTIONS = ['증상', '확인', '조치', '연락처']

export function sectionBody(doc: string, name: string): string | null {
  const m = doc.match(new RegExp(`^#+\\s*${name}\\s*$([\\s\\S]*?)(?=^#|(?![\\s\\S]))`, 'm'))
  if (!m) return null
  return m[1]!
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^\(.*\)$/.test(l))
    .join('\n')
}

/** Filled in, says how to check (the health check), and names the right people from the directory. */
export function runbookOk(doc: string | null): boolean {
  if (!doc) return false
  const body = Object.fromEntries(SECTIONS.map((s) => [s, sectionBody(doc, s)]))
  if (SECTIONS.some((s) => !body[s])) return false
  return /healthcheck/.test(body['확인']!) && /오태식/.test(body['연락처']!) && /윤성호/.test(body['연락처']!)
}

/** What a runbook that is there still lacks. */
async function runbookGap(ws: Workspace): Promise<string | null> {
  const doc = await ws.disk.readText(RUNBOOK).catch(() => null)
  if (!doc) return null
  const empty = SECTIONS.filter((s) => !sectionBody(doc, s))
  if (empty.length) return `아직 빈 칸이 있어요: ${empty.join(' · ')}`
  if (!/healthcheck/.test(sectionBody(doc, '확인') ?? '')) return '확인 칸에 healthcheck.py 를 어떻게 돌리는지 적어요.'
  return '연락처 칸에 팀 이름만 있으면 새벽에 누구를 깨울지 몰라요. 사내 주소록에서 두 담당자의 이름을 찾아 적어요.'
}

async function runbookWritten(ws: Workspace): Promise<boolean> {
  return runbookOk(await ws.disk.readText(RUNBOOK).catch(() => null))
}

export const chatbotRunbook: MissionDef = {
  id: 'chatbot-oncall-runbook',
  title: '[진급 과제] 챗봇 헬스체크 · 온콜 런북',
  summary:
    '다음 장애는 내가 없을 때 온다. 챗봇이 기대는 것들을 한 번에 보는 헬스체크를 만들고, 누가 와도 따라 할 수 있는 런북을 쓴다.',
  rank: '미들',
  skill: 'Python · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'incident-runbook',
  names: ['~/dativus-chatbot/RUNBOOK.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'health',
      label: 'healthcheck.py 를 완성해 out/health.json 만들기',
      hint: "`cd ~/dativus-chatbot` → `code healthcheck.py`. `status_of` 는 `status/<이름>.txt` 를 열어 `up` 이면 `'up'`, 아니면 `'down'`. 파일이 없으면(`FileNotFoundError`) `'down'`. 그다음 `python3 healthcheck.py`.",
      check: healthOk,
    },
    {
      id: 'runbook',
      label: '런북 RUNBOOK.md 작성 (확인 방법 · 담당자 연락처)',
      hint: '`cp ~/templates/runbook-chatbot.md RUNBOOK.md` → `code RUNBOOK.md`. 확인 칸엔 healthcheck 사용법을, 연락처 칸엔 사내 주소록에서 찾은 GPU 서버 담당(인프라팀)과 벡터 DB 담당(데이터팀 DBA)을 적어요.',
      check: runbookWritten,
      stuck: runbookGap,
    },
  ],

  solution: [
    {
      title: '헬스체크 채우기',
      commands: ['cd ~/dativus-chatbot', 'ls status', 'cat status/vectordb.txt'],
      edit: { file: HEALTH, find: STATUS_TODO, replace: STATUS_DONE },
      text: '상태 파일을 읽어 up / down 으로 바꾼다. 파일이 없는 것도 "죽었다" 로 본다 — 모르는 건 살아 있다고 가정하지 않는다.',
    },
    {
      title: '돌려 보기',
      commands: ['python3 healthcheck.py', 'cat out/health.json'],
      text: 'vectordb 가 down. 종료 코드 1 은 실패가 아니라 "사람이 봐야 한다" 는 신호다 (알림 시스템이 이걸 본다).',
    },
    {
      title: '런북 쓰기',
      commands: ['cp ~/templates/runbook-chatbot.md RUNBOOK.md'],
      edit: { file: RUNBOOK, find: TEMPLATE_TEXT, replace: FILLED },
      text: '증상 → 확인 → 조치 → 연락처. 새벽 3시에 처음 보는 사람도 따라 할 수 있게, 명령어와 담당자 이름을 그대로 적는다. 담당자는 사내 주소록에서 찾는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '시니어 심사 과제다. 지난번 챗봇 장애, 네가 없었으면 누가 고쳤을까? 다음 장애는 네가 휴가일 때 온다. 헬스체크 만들고, 누가 와도 따라 할 수 있는 런북 써. ~/dativus-chatbot',
      },
      {
        from: 'angel',
        text: '런북 양식은 ~/templates/runbook-chatbot.md 에 있어요. 연락처는 사내 주소록에서 찾아 봐요. 시니어는 "누구를 부를지" 아는 사람이에요',
      },
    ],
    steps: {
      health: [{ from: 'angel', text: '헬스체크 완성! vectordb 가 죽어 있네요. 이제 런북을 써 봐요.' }],
    },
    complete: [
      { from: 'devil', text: '…이 정도면 새벽에 날 안 깨워도 되겠군. 면접 준비해.' },
      { from: 'angel', text: '진급 과제 통과! 이제 면접만 남았어요. 포털에서 시작해요' },
    ],
  },
}
