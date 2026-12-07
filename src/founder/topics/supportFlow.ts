import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const REPLIES = {
  refund: '환불은 결제 후 7일 안에 할 수 있어요. 해결됐나요? (네/아니요)',
  delivery: '배송 조회 링크를 보내 드렸어요. 해결됐나요? (네/아니요)',
  account: '비밀번호 재설정 메일을 보냈어요. 해결됐나요? (네/아니요)',
}
const HUMAN = '상담원을 연결할게요.'
const DONE = '해결되어 다행이에요.'
const ASK = '네 또는 아니요로 답해 주세요.'
const CLOSED = '이미 끝난 상담이에요.'
const WAITING = '상담원이 곧 답해요.'

const constants = `KEYWORDS = [
    ('refund', ('환불', '취소')),
    ('delivery', ('배송', '택배', '도착')),
    ('account', ('로그인', '비밀번호', '계정')),
]
REPLIES = {
    'refund': '${REPLIES.refund}',
    'delivery': '${REPLIES.delivery}',
    'account': '${REPLIES.account}',
}
HUMAN = '${HUMAN}'
DONE = '${DONE}'
ASK = '${ASK}'
CLOSED = '${CLOSED}'
WAITING = '${WAITING}'`

const reference = `"""상담 챗봇 흐름: 문의를 나누고, 상태에 따라 답하고, 필요하면 사람에게 넘긴다."""

${constants}


def classify(message):
    """메시지의 분류. 환불 > 배송 > 계정 순서로 먼저 맞는 것, 없으면 'other'."""
    if not message.strip():
        raise ValueError('빈 메시지예요')
    for kind, words in KEYWORDS:
        if any(w in message for w in words):
            return kind
    return 'other'


def step(state, message):
    """지금 상태와 메시지로 (다음 상태, 답) 을 돌려준다."""
    if state == 'start':
        kind = classify(message)
        if kind == 'other':
            return 'human', HUMAN
        return kind, REPLIES[kind]
    if state in REPLIES:
        answer = message.strip()
        if answer == '네':
            return 'done', DONE
        if answer == '아니요':
            return 'human', HUMAN
        return state, ASK
    if state == 'done':
        return 'done', CLOSED
    if state == 'human':
        return 'human', WAITING
    raise ValueError(f'모르는 상태예요: {state}')


def run(messages):
    """'start' 에서 시작해 메시지마다 바뀐 상태를 차례로 돌려준다."""
    state = 'start'
    states = []
    for message in messages:
        state, _ = step(state, message)
        states.append(state)
    return states
`

export const supportFlow: PyTopic = {
  id: 'support-flow',
  lang: 'python',
  title: '상담 챗봇 흐름',
  summary: '문의를 환불 · 배송 · 계정으로 나누고, 상태 기계로 답하다가 안 풀리면 상담원에게 넘기는 챗봇의 뼈대.',
  like: 'Dativus · LangGraph',
  tag: '상담챗봇',
  module: 'support_flow',
  codeFile: 'support_flow.py',
  testsFile: 'test_support_flow.py',
  readme: '# 상담 챗봇 흐름\n',
  spec: `# SPEC: 상담 챗봇 흐름

\`support_flow.py\` 에 아래 세 함수를 만들어요. 이름과 인자는 바꾸지 마세요.
답 문구는 키트에 상수로 들어 있어요. 문구를 바꾸면 채점에서 틀려요.

## classify(message) -> str

메시지 안에 낱말이 들어 있으면 그 분류예요. 여러 개가 맞으면 **위에 있는 것**이 이겨요.

| 분류 | 낱말 |
| --- | --- |
| refund | 환불, 취소 |
| delivery | 배송, 택배, 도착 |
| account | 로그인, 비밀번호, 계정 |

- 어디에도 없으면 \`'other'\`.
- 빈 메시지(빈칸뿐 포함)는 \`ValueError\`.

\`\`\`python
classify('환불하고 싶어요')      # 'refund'
\`\`\`

## step(state, message) -> (state, reply)

상태 기계예요. 상태는 \`start\` · \`refund\` · \`delivery\` · \`account\` · \`human\` · \`done\`.

| 지금 상태 | 메시지 | 다음 상태 | 답 |
| --- | --- | --- | --- |
| start | 분류가 other | human | HUMAN |
| start | 그 밖 | 그 분류 | REPLIES[분류] |
| refund · delivery · account | 앞뒤 빈칸을 뺀 '네' | done | DONE |
| refund · delivery · account | 앞뒤 빈칸을 뺀 '아니요' | human | HUMAN |
| refund · delivery · account | 그 밖 | 그대로 | ASK |
| done | 무엇이든 | done | CLOSED |
| human | 무엇이든 | human | WAITING |

모르는 상태면 \`ValueError\`.

\`\`\`python
step('start', '배송 언제 와요')  # ('delivery', REPLIES['delivery'])
\`\`\`

## run(messages) -> list[str]

\`start\` 에서 시작해 메시지를 차례로 \`step\` 에 넣고, 바뀐 상태를 하나씩 모아 돌려줘요.

\`\`\`python
run(['환불 문의', '네'])         # ['refund', 'done']
\`\`\`
`,
  kitCode: `"""상담 챗봇 흐름: 문의를 나누고, 상태에 따라 답하고, 필요하면 사람에게 넘긴다."""

${constants}


def classify(message):
    """메시지의 분류. 환불 > 배송 > 계정 순서로 먼저 맞는 것, 없으면 'other'."""
${TODO}


def step(state, message):
    """지금 상태와 메시지로 (다음 상태, 답) 을 돌려준다."""
${TODO}


def run(messages):
    """'start' 에서 시작해 메시지마다 바뀐 상태를 차례로 돌려준다."""
${TODO}
`,
  kitTests: `from support_flow import classify


def test_classify_example():
    assert classify('환불하고 싶어요') == 'refund'
`,
  reference,
  referenceTests: `import pytest

from support_flow import classify, run, step


def test_refund_wins_over_delivery():
    assert classify('주문 취소하고 배송도 문의') == 'refund'


def test_unknown_goes_to_human():
    assert run(['날씨 어때요']) == ['human']


def test_no_means_human():
    assert run(['로그인이 안 돼요', '아니요']) == ['account', 'human']


def test_answer_is_trimmed():
    assert step('refund', ' 네 ')[0] == 'done'


def test_empty_message_is_an_error():
    with pytest.raises(ValueError):
        classify('   ')
`,
  scenarios: [
    { id: 'b1', group: 'basic', fn: 'classify', args: ['환불하고 싶어요'], expected: 'refund' },
    { id: 'b2', group: 'basic', fn: 'classify', args: ['택배가 안 와요'], expected: 'delivery' },
    { id: 'b3', group: 'basic', fn: 'classify', args: ['비밀번호를 잊었어요'], expected: 'account' },
    {
      id: 'b4',
      group: 'basic',
      fn: 'step',
      args: ['start', '배송 언제 와요'],
      expected: ['delivery', REPLIES.delivery],
    },
    { id: 'b5', group: 'basic', fn: 'run', args: [['환불 문의', '네']], expected: ['refund', 'done'] },
    { id: 'b6', group: 'basic', fn: 'run', args: [['로그인이 안 돼요', '아니요']], expected: ['account', 'human'] },
    { id: 'e1', group: 'edge', fn: 'classify', args: ['주문 취소하고 배송도 문의'], expected: 'refund' },
    { id: 'e2', group: 'edge', fn: 'classify', args: ['안녕하세요'], expected: 'other' },
    { id: 'e3', group: 'edge', fn: 'step', args: ['refund', ' 네 '], expected: ['done', DONE] },
    { id: 'e4', group: 'edge', fn: 'step', args: ['delivery', '글쎄요'], expected: ['delivery', ASK] },
    { id: 'e5', group: 'edge', fn: 'run', args: [['날씨 어때요', '네']], expected: ['human', 'human'] },
    { id: 'e6', group: 'edge', fn: 'run', args: [[]], expected: [] },
    { id: 'f1', group: 'failure', fn: 'classify', args: ['   '], raises: 'ValueError' },
    { id: 'f2', group: 'failure', fn: 'step', args: ['lost', '네'], raises: 'ValueError' },
    { id: 'f3', group: 'failure', fn: 'run', args: [['', '네']], raises: 'ValueError' },
  ],
  mutants: [
    {
      id: 'priority',
      desc: '환불과 배송이 함께 나오면 배송으로 나눠요',
      find: "    ('refund', ('환불', '취소')),\n    ('delivery', ('배송', '택배', '도착')),\n",
      replace: "    ('delivery', ('배송', '택배', '도착')),\n    ('refund', ('환불', '취소')),\n",
    },
    {
      id: 'no-to-done',
      desc: "'아니요' 라고 해도 상담을 끝내 버려요",
      find: "        if answer == '아니요':\n            return 'human', HUMAN",
      replace: "        if answer == '아니요':\n            return 'done', DONE",
    },
    {
      id: 'no-strip',
      desc: "' 네 ' 처럼 빈칸이 붙으면 못 알아들어요",
      find: 'answer = message.strip()',
      replace: 'answer = message',
    },
    {
      id: 'other-stays',
      desc: '분류가 안 되는 문의를 상담원에게 넘기지 않아요',
      find: "        if kind == 'other':\n            return 'human', HUMAN",
      replace: "        if kind == 'other':\n            return 'start', HUMAN",
    },
    { id: 'empty-ok', desc: '빈 메시지를 막지 않아요', find: 'if not message.strip():', replace: 'if False:' },
  ],
}
