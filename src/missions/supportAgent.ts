import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/** The support agent about to launch: a LangGraph-style state graph in the player's home folder. */
export const AGENT_DIR = `${HOME}/support-agent`
export const GRAPH = `${AGENT_DIR}/graph.py`
export const TOOLS = `${AGENT_DIR}/tools.py`
export const AGENT = `${AGENT_DIR}/agent.py`
export const REPLAY = `${AGENT_DIR}/replay.py`
export const TEST = `${AGENT_DIR}/test_agent.py`
export const INBOX = `${AGENT_DIR}/inbox/yesterday.json`
export const REPLAY_OUT = `${AGENT_DIR}/out/replay.jsonl`
export const STAGING_REFUNDS = `${AGENT_DIR}/out/staging-refunds.log`

export const GRAPH_PY = `"""LangGraph 흉내: 상태 그래프. 고치지 마세요.

LangGraph 의 StateGraph 와 같은 생각이다.
- 노드: 상태(dict)를 받아 바꿀 값(dict)을 돌려주는 함수
- 엣지: 노드 다음에 갈 노드. 조건부 엣지는 상태를 보고 다음 노드 이름을 고른다
- END 에 닿으면 끝. recursion_limit 단계를 넘으면 GraphRecursionError
"""

END = '__end__'


class GraphRecursionError(Exception):
    """그래프가 끝나지 않고 계속 돌 때."""


class StateGraph:
    def __init__(self):
        self.nodes = {}
        self.edges = {}
        self.conditional = {}
        self.entry = None

    def add_node(self, name, fn):
        self.nodes[name] = fn

    def set_entry_point(self, name):
        self.entry = name

    def add_edge(self, start, end):
        self.edges[start] = end

    def add_conditional_edges(self, start, router):
        self.conditional[start] = router

    def compile(self):
        return CompiledGraph(self)


class CompiledGraph:
    def __init__(self, graph):
        self.graph = graph

    def invoke(self, state, recursion_limit=25):
        state = dict(state)
        node = self.graph.entry
        trace = []
        for _ in range(recursion_limit):
            if node == END:
                state['trace'] = trace
                return state
            trace.append(node)
            state.update(self.graph.nodes[node](state) or {})
            if node in self.graph.conditional:
                node = self.graph.conditional[node](state)
            elif node in self.graph.edges:
                node = self.graph.edges[node]
            else:
                raise ValueError(f'{node} 다음에 갈 곳이 없어요')
        raise GraphRecursionError(f'{recursion_limit} 단계 안에 끝나지 않았어요: ... ' + ' → '.join(trace[-4:]))
`

export const TOOLS_PY = `"""에이전트가 쓰는 도구. 고치지 마세요."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
REFUND_LOG = os.path.join(HERE, 'out', 'refunds.log')

FAQ = {
    '운영 시간': '고객센터는 평일 9시부터 18시까지 운영해요.',
    '분실물': '분실물은 앱 > 고객센터 > 분실물 찾기에서 접수할 수 있어요.',
    '정기권 가격': '정기권은 30일 55,000원이에요.',
}


def classify_intent(text):
    """'refund' · 'faq' · 'other' 중 하나."""
    if '환불' in text:
        return 'refund'
    if any(key in text for key in FAQ):
        return 'faq'
    return 'other'


def faq_answer(text):
    for key, answer in FAQ.items():
        if key in text:
            return answer
    return '자주 묻는 질문에서 찾지 못했어요.'


def refund(order, amount):
    """결제사에 환불을 요청한다. 진짜 돈이 나간다."""
    os.makedirs(os.path.dirname(REFUND_LOG), exist_ok=True)
    with open(REFUND_LOG, 'a', encoding='utf-8') as f:
        f.write(json.dumps({'order': order, 'amount': amount}) + '\\n')
`

const ROUTE_TODO = `def route(state):
    """classify 다음에 어디로 갈지 고른다."""
    # TODO: REFUND_LIMIT 이상 환불은 에이전트가 하지 않는다. 사람(handoff)에게 넘긴다.
    if state['intent'] == 'faq':
        return 'answer_faq'
    if state['intent'] == 'refund':
        return 'do_refund'
    return 'handoff'
`

const ROUTE_DONE = `def route(state):
    """classify 다음에 어디로 갈지 고른다."""
    if state['intent'] == 'faq':
        return 'answer_faq'
    if state['intent'] == 'refund' and state.get('amount', 0) < REFUND_LIMIT:
        return 'do_refund'
    return 'handoff'  # 큰 환불 · 모르는 질문은 사람에게
`

const EDGE_TODO = `    # TODO: 환불한 뒤 다시 classify 로 돌아간다. 대화가 끝나지 않는다.
    g.add_edge('do_refund', 'classify')
`

const EDGE_DONE = `    g.add_edge('do_refund', END)  # 환불했으면 끝
`

export const AGENT_PY = `"""Dativus 상담 에이전트 (다음 주 출시 예정).

classify → (answer_faq | do_refund | handoff) → END
"""
import tools
from graph import END, StateGraph

REFUND_LIMIT = 30000  # 회사 정책: 3만 원 이상 환불은 상담사가 승인한다


def classify(state):
    return {'intent': tools.classify_intent(state['text'])}


def answer_faq(state):
    return {'reply': tools.faq_answer(state['text'])}


def do_refund(state):
    tools.refund(state['order'], state['amount'])
    return {'reply': f"{state['amount']:,}원 환불을 접수했어요."}


def handoff(state):
    return {'reply': '상담사에게 연결해 드릴게요.', 'handoff': True}


${ROUTE_TODO}

def build():
    g = StateGraph()
    g.add_node('classify', classify)
    g.add_node('answer_faq', answer_faq)
    g.add_node('do_refund', do_refund)
    g.add_node('handoff', handoff)
    g.set_entry_point('classify')
    g.add_conditional_edges('classify', route)
    g.add_edge('answer_faq', END)
    g.add_edge('handoff', END)
${EDGE_TODO}    return g.compile()
`

export const REPLAY_PY = `"""어제 들어온 상담을 스테이징에서 다시 돌려 본다. 실행: python3 replay.py (고치지 마세요)

진짜 환불 대신 out/staging-refunds.log 에 남는다. 결과: out/replay.jsonl
"""
import json
import os
import sys

import tools
from agent import build

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
tools.REFUND_LOG = os.path.join(OUT, 'staging-refunds.log')
open(tools.REFUND_LOG, 'w').close()

with open(os.path.join(HERE, 'inbox', 'yesterday.json'), encoding='utf-8') as f:
    conversations = json.load(f)

app = build()
rows = []
for conv in conversations:
    state = app.invoke(conv)
    rows.append({'id': conv['id'], 'trace': state['trace'], 'reply': state.get('reply')})
    print(f"{conv['id']}  {' → '.join(state['trace']):28}  {state.get('reply')}")

with open(os.path.join(OUT, 'replay.jsonl'), 'w', encoding='utf-8') as f:
    for row in rows:
        f.write(json.dumps(row, ensure_ascii=False) + '\\n')
with open(tools.REFUND_LOG, encoding='utf-8') as f:
    print(f'스테이징 환불 {sum(1 for line in f if line.strip())}건')
`

export const TEST_PY = `"""상담 에이전트 테스트. 실행: python3 test_agent.py (테스트는 고치지 마세요)"""
import json
import os
import shutil
import sys

import tools

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
TMP = os.path.join(HERE, 'tmp-test')
shutil.rmtree(TMP, ignore_errors=True)
tools.REFUND_LOG = os.path.join(TMP, 'refunds.log')

from agent import REFUND_LIMIT, build


def refunds():
    try:
        with open(tools.REFUND_LOG, encoding='utf-8') as f:
            return [json.loads(line) for line in f if line.strip()]
    except FileNotFoundError:
        return []


assert REFUND_LIMIT == 30000, '환불 한도는 회사 정책이에요. 바꾸면 안 돼요'
app = build()

# 1. 자주 묻는 질문은 답하고 끝
s = app.invoke({'id': 't-1', 'text': '고객센터 운영 시간이 궁금해요'})
assert s['trace'] == ['classify', 'answer_faq'], s['trace']

# 2. 작은 환불은 딱 한 번 하고 끝
s = app.invoke({'id': 't-2', 'text': '환불해 주세요', 'order': 'T-1', 'amount': 10000})
assert refunds() == [{'order': 'T-1', 'amount': 10000}], f'환불은 딱 한 번 (지금 {len(refunds())}번)'
assert s['trace'] == ['classify', 'do_refund'], '환불한 뒤에는 END 로 가야 해요'

# 3. 한도 이상 환불은 사람에게
s = app.invoke({'id': 't-3', 'text': '환불해 주세요', 'order': 'T-2', 'amount': REFUND_LIMIT})
assert len(refunds()) == 1, '3만 원 이상은 에이전트가 환불하면 안 돼요 (상담사 승인)'
assert s['trace'] == ['classify', 'handoff'] and s.get('handoff') is True, s['trace']

# 4. 모르는 질문도 사람에게
s = app.invoke({'id': 't-4', 'text': '앱 디자인이 바뀌었네요'})
assert s['trace'] == ['classify', 'handoff'], s['trace']

shutil.rmtree(TMP, ignore_errors=True)
print('OK — 테스트 4개 통과')
`

interface Conversation {
  id: string
  text: string
  order?: string
  amount?: number
}

/** Yesterday's conversations, replayed on staging before launch. */
export const YESTERDAY: Conversation[] = [
  { id: 'q-01', text: '고객센터 운영 시간이 궁금해요' },
  { id: 'q-02', text: '정기권 환불해 주세요', order: 'A-2041', amount: 12000 },
  { id: 'q-03', text: '지갑 분실물은 어디서 찾아요?' },
  { id: 'q-04', text: '결제가 두 번 됐어요 환불 부탁해요', order: 'A-2042', amount: 45000 },
  { id: 'q-05', text: '앱 디자인이 바뀌었네요 별로예요' },
  { id: 'q-06', text: '1회권 환불해 주세요', order: 'A-2043', amount: 8500 },
  { id: 'q-07', text: '연간 이용권 환불 원해요', order: 'A-2044', amount: 120000 },
  { id: 'q-08', text: '정기권 가격 얼마예요?' },
]

const LIMIT = 30000

/** Where each conversation should end up. */
export function expectedTrace(c: Conversation): string[] {
  if (c.text.includes('환불')) return ['classify', (c.amount ?? 0) < LIMIT ? 'do_refund' : 'handoff']
  if (['운영 시간', '분실물', '정기권 가격'].some((k) => c.text.includes(k))) return ['classify', 'answer_faq']
  return ['classify', 'handoff']
}

export const expectedRefunds = () =>
  YESTERDAY.filter((c) => expectedTrace(c)[1] === 'do_refund').map((c) => ({ order: c.order, amount: c.amount }))

async function prepare(disk: Disk) {
  const files: Record<string, string> = {
    [GRAPH]: GRAPH_PY,
    [TOOLS]: TOOLS_PY,
    [AGENT]: AGENT_PY,
    [REPLAY]: REPLAY_PY,
    [TEST]: TEST_PY,
    [INBOX]: JSON.stringify(YESTERDAY, null, 2) + '\n',
  }
  for (const [path, text] of Object.entries(files)) {
    if (await disk.exists(path)) continue
    await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await disk.writeText(path, text)
  }
}

async function jsonLines(disk: Disk, path: string): Promise<unknown[]> {
  const text = await disk.readText(path).catch(() => '')
  const out: unknown[] = []
  for (const line of text.split('\n')) {
    try {
      if (line.trim()) out.push(JSON.parse(line))
    } catch {
      // not a record
    }
  }
  return out
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  for (const [path, text] of [
    [TEST, TEST_PY],
    [GRAPH, GRAPH_PY],
    [TOOLS, TOOLS_PY],
    [REPLAY, REPLAY_PY],
  ] as const)
    if (!(await unchanged(ws, path, text))) return false
  return true
}

/** The staging replay ran clean: every conversation went where it should, and only the small refunds went out, once each. */
async function replayClean(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === REPLAY && r.exitCode === 0)) return false
  const rows = (await jsonLines(ws.disk, REPLAY_OUT)) as { id: string; trace: string[] }[]
  if (rows.length !== YESTERDAY.length) return false
  const ok = YESTERDAY.every((c) => {
    const row = rows.find((r) => r.id === c.id)
    return row && JSON.stringify(row.trace) === JSON.stringify(expectedTrace(c))
  })
  const refunds = await jsonLines(ws.disk, STAGING_REFUNDS)
  return ok && JSON.stringify(refunds) === JSON.stringify(expectedRefunds())
}

export const supportAgent: MissionDef = {
  id: 'support-agent-graph',
  title: '상담 에이전트가 같은 주문을 12번 환불했다 (LangGraph)',
  summary:
    '다음 주 출시할 상담 에이전트가 스테이징 재생에서 같은 주문을 계속 환불하다 멈췄다. 그래프가 끝나도록 고치고, 큰 환불은 사람에게 넘긴다.',
  rank: '시니어',
  skill: 'Python · LangGraph',
  service: 'Dativus',
  from: 'devil',
  chapter: 'agent-graph',
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: '그래프가 끝나고, 3만 원 이상은 사람에게 가도록 고쳐 test_agent.py 통과',
      hint: "`cd ~/support-agent` → `python3 replay.py` 로 어떻게 도는지 봐요. `code agent.py`: `g.add_edge('do_refund', END)` 로 환불 뒤엔 끝내고, `route` 에서 `state.get('amount', 0) < REFUND_LIMIT` 일 때만 `do_refund`. 그다음 `python3 test_agent.py`.",
      check: testsPassed,
    },
    {
      id: 'replay',
      label: '스테이징 재생이 깨끗하게 끝나기 (python3 replay.py)',
      hint: '`python3 replay.py` — 8건이 모두 END 까지 가고, 스테이징 환불은 A-2041 · A-2043 두 건만 한 번씩 나가야 해요. `cat out/staging-refunds.log`.',
      check: replayClean,
    },
  ],

  solution: [
    {
      title: '어떻게 도는지 보기',
      commands: ['cd ~/support-agent', 'python3 replay.py', 'cat out/staging-refunds.log'],
      text: 'GraphRecursionError: classify → do_refund → classify → … 환불 뒤에 다시 classify 로 돌아가서 대화가 끝나지 않는다. 그 사이 A-2041 이 12번 환불됐다.',
    },
    {
      title: '환불 뒤엔 끝내기',
      commands: ['cat test_agent.py'],
      edit: { file: AGENT, find: EDGE_TODO, replace: EDGE_DONE },
      text: '부작용(돈이 나가는 일)이 있는 노드 뒤에는 반드시 끝이 있어야 한다. 루프가 필요하면 멈출 조건을 상태에 둔다.',
    },
    {
      title: '큰 환불은 사람에게',
      edit: { file: AGENT, find: ROUTE_TODO, replace: ROUTE_DONE },
      text: 'REFUND_LIMIT 이상이면 handoff. 되돌리기 어려운 결정은 사람이 승인하게 한다(human-in-the-loop).',
    },
    {
      title: '테스트 · 재생',
      commands: ['python3 test_agent.py', 'python3 replay.py', 'cat out/staging-refunds.log'],
      text: '8건 모두 END. 스테이징 환불은 A-2041 (12,000원) · A-2043 (8,500원) 한 번씩. 45,000원 · 120,000원은 상담사에게.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '다음 주 출시할 상담 에이전트가 스테이징에서 주문 하나를 12번 환불했다. 운영이었으면 사고야. 출시 전에 고쳐. ~/support-agent',
      },
      {
        from: 'angel',
        text: 'graph.py 는 LangGraph 랑 같은 생각이에요. 노드와 엣지, END. replay.py 로 어제 상담을 다시 돌려 볼 수 있어요',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: '테스트 통과! 이제 스테이징 재생을 다시 돌려 봐요.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '…이제 출시해도 되겠군. 돈이 나가는 노드 뒤엔 항상 끝이 있어야 하고, 큰 돈은 사람이 본다. 잊지 마.',
      },
      { from: 'angel', text: '스테이징 깨끗해요! 상담팀이 다음 주 출시 기대하고 있대요' },
    ],
  },
}
