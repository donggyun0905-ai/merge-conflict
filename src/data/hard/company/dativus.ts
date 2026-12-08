import { rand, top } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 다티부스 랩스 (8-11): the multi-agent chatbot from the Dativus project. Its README: a LangGraph
 * router sends each question to a general, expert or coding agent on Groq, falls back to a local
 * Ollama model when Groq says no (rate limit), and writes a trace line per request (JSONL).
 */

// ── 라우터: which agent, and the fallback ──

const ROUTE_BUG = `def route(question):
    """질문 → 에이전트: 코드 · 수식이면 coding, 전문 용어면 expert, 나머지는 general."""
    q = question.lower()
    if any(w in q for w in EXPERT_WORDS):
        return 'expert'
    if any(w in q for w in CODING_WORDS):
        return 'coding'
    return 'general'`
const ROUTE_FIX = `def route(question):
    """질문 → 에이전트: 코드 · 수식이면 coding, 전문 용어면 expert, 나머지는 general."""
    q = question.lower()
    if any(w in q for w in CODING_WORDS):
        return 'coding'
    if any(w in q for w in EXPERT_WORDS):
        return 'expert'
    return 'general'`
const CALL_BUG = `def answer(question, call_groq, call_ollama):
    """Groq 로 답하고, 한도 초과(429)면 로컬 Ollama 로. 돌려주는 값: (모델, 답)."""
    agent = route(question)
    status, text = call_groq(MODELS[agent], question)
    return MODELS[agent], text`
const CALL_FIX = `def answer(question, call_groq, call_ollama):
    """Groq 로 답하고, 한도 초과(429)면 로컬 Ollama 로. 돌려주는 값: (모델, 답)."""
    agent = route(question)
    status, text = call_groq(MODELS[agent], question)
    if status == 429:
        return FALLBACK, call_ollama(FALLBACK, question)
    return MODELS[agent], text`

const WORDS_BUG = "CODING_WORDS = ['코드', '함수', '에러', 'sql', '수식', '계산']"
const WORDS_FIX = "CODING_WORDS = ['코드', '함수', '에러', 'sql', '쿼리', '수식', '계산']"
const ROUTER = `"""다티부스 라우터: 질문마다 에이전트를 고르고, Groq 가 막히면 로컬 모델로."""

${WORDS_BUG}
EXPERT_WORDS = ['아키텍처', '트랜잭션', '인덱스', '정규화', '설계']
MODELS = {
    'general': 'llama-3.1-8b-instant',
    'expert': 'llama-3.3-70b-versatile',
    'coding': 'llama-3.3-70b-versatile',
}
FALLBACK = 'qwen2.5:14b'


${ROUTE_BUG}


${CALL_BUG}
`
const TEST_ROUTE = `"""route 테스트. 실행: python3 test_route.py (테스트는 고치지 마세요)"""
from router import route

assert route('오늘 점심 뭐 먹지') == 'general'
assert route('트랜잭션 격리 수준 설명해 줘') == 'expert'
assert route('이 SQL 에러 왜 나요') == 'coding'
assert route('인덱스 타는 SQL 함수로 짜 줘') == 'coding', '코드 이야기가 섞이면 coding 이 먼저예요'
print('test_route 통과')
`
const TEST_FALLBACK = `"""answer 테스트. 실행: python3 test_fallback.py (테스트는 고치지 마세요)"""
from router import answer

def groq_ok(model, q):
    return 200, 'groq:' + q

def groq_limited(model, q):
    return 429, ''

def ollama(model, q):
    return 'local:' + q

assert answer('안녕', groq_ok, ollama) == ('llama-3.1-8b-instant', 'groq:안녕')
assert answer('안녕', groq_limited, ollama) == ('qwen2.5:14b', 'local:안녕'), '429 면 로컬 모델로'
print('test_fallback 통과')
`
const TEST_WORDS = `"""코딩 단어 테스트. 실행: python3 test_words.py (테스트는 고치지 마세요)"""
from router import route

assert route('이 쿼리 왜 느려요') == 'coding', '쿼리는 코딩 질문'
assert route('정규화는 몇 단계까지 해요') == 'expert'
print('test_words 통과')
`

export const dativusRouter: HardMission = {
  id: 'co-dativus-router',
  company: 'dativus',
  title: '코딩 질문이 전문가 에이전트로 간다',
  rank: 'intern',
  stack: 'python',
  minMastery: 0,
  from: 'haneul',
  brief:
    '오… 다티부스 랩스 챗봇이 "인덱스 타는 SQL 함수"를 전문가 에이전트로 보내요. 그리고 Groq 가 한도 초과(429)를 주면 빈 답을 그대로 돌려주고, "쿼리" 질문은 일반 에이전트로 가요. router.py 만 고쳐서 세 테스트를 통과시켜 주세요 (테스트는 고치지 마세요).',
  files: {
    'router.py': ROUTER,
    'test_route.py': TEST_ROUTE,
    'test_fallback.py': TEST_FALLBACK,
    'test_words.py': TEST_WORDS,
  },
  steps: [
    {
      label: 'test_route.py 통과 (코드 이야기가 섞이면 coding 먼저)',
      check: [{ pythonPass: 'test_route.py' }],
      solve: [{ edit: { file: 'router.py', find: ROUTE_BUG, replace: ROUTE_FIX } }, { sh: 'python3 test_route.py' }],
    },
    {
      label: 'test_fallback.py 통과 (429 면 Ollama 로)',
      check: [{ pythonPass: 'test_fallback.py' }],
      solve: [{ edit: { file: 'router.py', find: CALL_BUG, replace: CALL_FIX } }, { sh: 'python3 test_fallback.py' }],
    },
    {
      label: 'test_words.py 통과 ("쿼리" 도 코딩 질문이에요)',
      check: [{ pythonPass: 'test_words.py' }],
      solve: [{ edit: { file: 'router.py', find: WORDS_BUG, replace: WORDS_FIX } }, { sh: 'python3 test_words.py' }],
    },
  ],
  prize: 1_800_000,
  mastery: 7,
  badge: '라우터 조율사',
  done: '고르는 순서 하나, 막혔을 때 갈 곳 하나. 멀티 에이전트도 결국 그 두 가지예요.',
}

// ── 트레이스: one JSON line per request ──

const r = rand(3303)
const AGENTS = ['general', 'expert', 'coding']
interface Trace {
  id: string
  agent: string
  ms: number
  status: string
}
const traces: Trace[] = Array.from({ length: 30 }, (_, i) => {
  const agent = r.pick(AGENTS)
  const fallback = i % 7 === 4
  return {
    id: `t${String(i + 1).padStart(3, '0')}`,
    agent,
    ms: (agent === 'general' ? 300 : 900) + r.int(0, 700) + (fallback ? 2500 : 0),
    status: fallback ? 'fallback' : 'ok',
  }
})
const counts = AGENTS.map((a) => [a, traces.filter((t) => t.agent === a).length] as const)
const COUNT_LINES = counts.map(([a, n]) => `${n} ${a}`)
const SLOWEST = top(traces, (t) => t.ms).id
const FALLBACKS = traces.filter((t) => t.status === 'fallback').length
const line = (t: Trace) => `{"trace_id":"${t.id}","agent":"${t.agent}","ms":${t.ms},"status":"${t.status}"}`

export const dativusTrace: HardMission = {
  id: 'co-dativus-trace',
  company: 'dativus',
  title: '어제 챗봇이 왜 느렸는지 트레이스로',
  rank: 'intern',
  stack: 'linux',
  minMastery: 0,
  from: 'taesik',
  brief:
    '다티부스 랩스가 요청마다 트레이스를 한 줄 JSON 으로 남겨요 (traces.jsonl: trace_id · agent · ms · status). 어제 느렸다는 말이 많아요. 에이전트별 요청 수, 가장 느린 요청, 로컬 모델로 넘어간(fallback) 수를 answers/ 에 적어 주세요.',
  files: {
    'traces.jsonl': traces.map(line).join('\n') + '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: '에이전트별 요청 수 → answers/agents.txt (한 줄에 "개수 에이전트", 예: 9 general)',
      check: [{ lines: { file: 'answers/agents.txt', equals: COUNT_LINES } }],
      solve: [{ sh: `awk -F'"' '{print $8}' traces.jsonl | sort | uniq -c > answers/agents.txt` }],
    },
    {
      label: '가장 오래 걸린 요청의 trace_id → answers/slowest.txt',
      check: [{ answer: SLOWEST, file: 'answers/slowest.txt' }],
      solve: [
        {
          sh: `awk -F: '{print $4, $2}' traces.jsonl | sort -rn | head -1 | awk -F'"' '{print $4}' > answers/slowest.txt`,
        },
      ],
    },
    {
      label: 'status 가 fallback 인 요청 수 → answers/fallback.txt',
      check: [{ answer: String(FALLBACKS), file: 'answers/fallback.txt' }],
      solve: [{ sh: `grep -c '"status":"fallback"' traces.jsonl > answers/fallback.txt` }],
    },
  ],
  prize: 1_800_000,
  mastery: 7,
  badge: '트레이스 추적자',
  done: `느린 건 대부분 로컬 모델로 넘어간 ${FALLBACKS}건이었어요. Groq 한도부터 보면 되겠어요.`,
}
