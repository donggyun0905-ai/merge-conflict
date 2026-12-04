import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/** Dativus 사내 AI 챗봇 (a small Python service in the player's home folder). */
export const BOT_DIR = `${HOME}/dativus-chatbot`
export const PROVIDERS = `${BOT_DIR}/providers.py`
export const LLM = `${BOT_DIR}/llm.py`
export const TEST = `${BOT_DIR}/test_llm.py`
export const ASK = `${BOT_DIR}/ask.py`
export const ANSWERS_LOG = `${BOT_DIR}/logs/answers.log`
export const STATUS_DIR = `${BOT_DIR}/status`

export const PROVIDERS_PY = `"""LLM 제공자 연결 (사내 게이트웨이 흉내). 이 파일은 고치지 마세요.

status/<이름>.txt 에 up 이 적혀 있으면 살아 있는 것, 아니면 죽은 것.
"""
import os

STATUS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'status')


class ProviderError(Exception):
    """제공자가 응답하지 않을 때 나는 에러."""


def _up(name):
    try:
        with open(os.path.join(STATUS_DIR, name + '.txt'), encoding='utf-8') as f:
            return f.read().strip() == 'up'
    except FileNotFoundError:
        return False


def groq_chat(question):
    """외부 Groq API. 빠르지만 우리 손 밖에 있다."""
    if not _up('groq'):
        raise ProviderError('groq: 503 Service Unavailable')
    return f'(Groq) "{question}" 에 대한 답변이에요.'


def ollama_chat(question):
    """사내 GPU 서버의 Ollama. 조금 느리지만 우리 서버라 Groq 와 같이 죽지 않는다."""
    if not _up('ollama'):
        raise ProviderError('ollama: connection refused')
    return f'(Ollama) "{question}" 에 대한 답변이에요.'
`

const ANSWER_TODO = `def answer(question):
    """(답변, 쓴 제공자) 를 돌려준다. 제공자는 'groq' · 'ollama' · 'none' 중 하나."""
    # TODO: Groq 가 실패하면(ProviderError) 사내 Ollama 로 다시 물어본다.
    #       둘 다 실패하면 (BUSY, 'none') 을 돌려준다. 챗봇이 에러로 죽으면 안 된다.
    return groq_chat(question), 'groq'
`

const ANSWER_DONE = `def answer(question):
    """(답변, 쓴 제공자) 를 돌려준다. 제공자는 'groq' · 'ollama' · 'none' 중 하나."""
    try:
        return groq_chat(question), 'groq'
    except ProviderError:
        pass  # Groq 가 죽었다: 사내 서버로 넘어간다 (폴백)
    try:
        return ollama_chat(question), 'ollama'
    except ProviderError:
        return BUSY, 'none'
`

export const LLM_PY = `"""Dativus 사내 챗봇: 질문 하나에 답 하나.

지금은 Groq 만 부른다. 그래서 Groq 가 죽으면 챗봇도 같이 죽는다.
"""
from providers import ProviderError, groq_chat, ollama_chat

BUSY = '지금은 답변이 어려워요. 잠시 후 다시 물어봐 주세요.'


${ANSWER_TODO}`

export const TEST_PY = `"""answer() 테스트. 실행: python3 test_llm.py (테스트는 고치지 마세요)"""
import providers
import llm


def set_status(groq, ollama):
    providers._up = lambda name: {'groq': groq, 'ollama': ollama}[name]


set_status(True, True)
text, used = llm.answer('안녕')
assert used == 'groq', f'Groq 가 살아 있으면 Groq 로 답해야 해요 (지금: {used})'

set_status(False, True)
text, used = llm.answer('안녕')
assert used == 'ollama', f'Groq 가 죽으면 Ollama 로 넘어가야 해요 (지금: {used})'
assert text.startswith('(Ollama)'), 'Ollama 의 답변을 그대로 돌려줘야 해요'

set_status(False, False)
assert llm.answer('안녕') == (llm.BUSY, 'none'), '둘 다 죽어도 에러로 죽지 말고 (BUSY, "none") 을 돌려줘야 해요'

print('OK — 테스트 3개 통과')
`

export const ASK_PY = `"""챗봇에 질문 하나 보내기. 실행: python3 ask.py "질문"   (기록: logs/answers.log)"""
import os
import sys

from llm import answer

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))

question = ' '.join(sys.argv[1:]) or '오늘 출근길 어때?'
text, used = answer(question)
print(text)
print(f'[provider={used}]')

os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
with open(os.path.join(HERE, 'logs', 'answers.log'), 'a', encoding='utf-8') as f:
    f.write(f'provider={used} q={question}\\n')
`

const README = `# dativus-chatbot

사내 AI 챗봇의 답변 모듈.

| 파일 | 하는 일 |
| --- | --- |
| llm.py | 질문 → 답변 (어느 LLM 을 부를지 정한다) |
| providers.py | Groq · Ollama 연결 (고치지 마세요) |
| test_llm.py | answer() 테스트 |
| ask.py | 터미널에서 질문 하나 보내 보기 |
| status/ | 지금 각 제공자가 살아 있는지 (up / down) |
`

/** The chatbot files, and today's outage: Groq is down, the in-house Ollama is up. */
async function prepare(disk: Disk) {
  await disk.mkdirp(STATUS_DIR)
  const files: Record<string, string> = {
    [PROVIDERS]: PROVIDERS_PY,
    [LLM]: LLM_PY,
    [TEST]: TEST_PY,
    [ASK]: ASK_PY,
    [`${BOT_DIR}/README.md`]: README,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
  if (!(await disk.exists(`${STATUS_DIR}/groq.txt`))) await disk.writeText(`${STATUS_DIR}/groq.txt`, 'down\n')
  if (!(await disk.exists(`${STATUS_DIR}/ollama.txt`))) await disk.writeText(`${STATUS_DIR}/ollama.txt`, 'up\n')
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

/** The tests (and the provider stub they lean on) are untouched, and they passed. */
async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await unchanged(ws, TEST, TEST_PY)) && (await unchanged(ws, PROVIDERS, PROVIDERS_PY))
}

/** The real chatbot answered a question through Ollama while Groq is still down. */
async function answeredByOllama(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === ASK && r.exitCode === 0)) return false
  const log = await ws.disk.readText(ANSWERS_LOG).catch(() => '')
  return /^provider=ollama\b/m.test(log)
}

export const chatbotFallback: MissionDef = {
  id: 'chatbot-llm-fallback',
  title: 'Groq 가 죽었다 — 챗봇에 Ollama 폴백 (Python)',
  summary:
    '외부 LLM(Groq)이 멈추자 사내 챗봇도 같이 죽었다. 실패하면 사내 Ollama 로 넘어가도록 고치고, 실제로 답이 나오는지 확인한다.',
  rank: '미들',
  skill: 'Python',
  service: 'Dativus',
  from: 'devil',
  chapter: 'python-fallback',
  parSeconds: 420,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'answer() 에 폴백을 넣어 test_llm.py 통과시키기',
      hint: "`cd ~/dativus-chatbot` → `code llm.py`. `try:` 로 Groq 를 부르고 `except ProviderError:` 에서 `ollama_chat` 을 불러요. 둘 다 실패하면 `(BUSY, 'none')`. 그다음 `python3 test_llm.py`. 테스트와 providers.py 는 고치면 안 돼요.",
      check: testsPassed,
    },
    {
      id: 'recover',
      label: '챗봇에 실제로 물어봐서 Ollama 로 답이 나오는지 확인',
      hint: '`python3 ask.py "오늘 출근길 어때?"` — 아직 Groq 는 죽어 있으니(`cat status/groq.txt`) `[provider=ollama]` 가 나오면 성공이에요.',
      check: answeredByOllama,
    },
  ],

  solution: [
    {
      title: '죽는 걸 먼저 보기',
      commands: ['cd ~/dativus-chatbot', 'cat status/groq.txt', 'python3 ask.py "오늘 출근길 어때?"'],
      text: 'ProviderError: groq: 503 Service Unavailable — 외부 API 하나가 멈췄는데 챗봇 전체가 에러로 죽는다.',
    },
    {
      title: '폴백 넣기',
      commands: ['cat test_llm.py'],
      edit: { file: LLM, find: ANSWER_TODO, replace: ANSWER_DONE },
      text: 'Groq 를 try 로 감싸고, ProviderError 가 나면 사내 Ollama 를 부른다. 둘 다 안 되면 에러 대신 BUSY 안내를 돌려준다. except 는 넓게(Exception) 말고 예상한 에러만 잡는다.',
    },
    {
      title: '테스트로 확인',
      commands: ['python3 test_llm.py'],
      text: '"OK — 테스트 3개 통과": 살아 있을 때 · Groq 만 죽었을 때 · 둘 다 죽었을 때 모두 약속대로 동작한다.',
    },
    {
      title: '실제로 물어보기',
      commands: ['python3 ask.py "오늘 출근길 어때?"', 'cat logs/answers.log'],
      text: '[provider=ollama] — Groq 가 살아나기 전에도 챗봇은 답한다. 조금 느려도 멈추는 것보단 낫다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '사내 챗봇 죽었다. Groq API 가 503 이야. 저쪽이 언제 살아날지 몰라. ~/dativus-chatbot, 지금 당장 봐.',
      },
      {
        from: 'angel',
        text: '사내 GPU 서버에 Ollama 가 있어요. Groq 가 실패하면 그쪽으로 넘어가게(폴백) 만들면 돼요. 같이 있는 test_llm.py 부터 돌려 봐요',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: '테스트 통과! 이제 진짜 챗봇에 한 번 물어봐요. Groq 는 아직 죽어 있어요.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '…살았네. 남의 API 는 언젠가 죽는다. 처음부터 그걸 가정하고 짜. 그게 미들과 시니어의 차이야.',
      },
      { from: 'angel', text: '챗봇 살렸어요! 김하늘 사원이 고맙다고 전해 달래요' },
    ],
  },
}
