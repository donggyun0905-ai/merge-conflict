import { relayRoles } from './common'
import type { RoleWork } from './common'
import type { TeamCard, TeamProject } from './types'

/**
 * The fifth team project (TP-6b, from 미들): the company's FAQ chatbot. Three Python cards that
 * call each other: 지식 정리 (index.py reads faq/*.md), 검색 (search.py picks the document), 답변
 * (bot.py answers with its source, says "I don't know" instead of making things up, and masks
 * phone numbers before logging). Each card has its own test; bot.py's test mocks the search card,
 * which is not merged yet. At the end the real bot answers on main.
 */
export const REPO = 'helpdesk-bot'
const DIR = `~/team/${REPO}`

const FAQ: Record<string, string> = {
  'faq/leave.md':
    '# 연차 신청\n키워드: 연차, 휴가, 반차\n인사 시스템 > 휴가 > 연차 신청에서 사흘 전까지 올려요. 팀장 승인이 필요해요.\n',
  'faq/expense.md':
    '# 비용 정산\n키워드: 비용, 정산, 영수증, 법인카드\n영수증 사진을 경비 앱에 올리고 다음 달 5일까지 정산해요.\n',
  'faq/wifi.md':
    '# 사내 와이파이\n키워드: 와이파이, wifi, 인터넷, 비밀번호\n이름은 dativus-office, 비밀번호는 매달 1일 사내 게시판에 올라와요.\n',
  'faq/parking.md': '# 주차 등록\n키워드: 주차, 차량, 주차장\n지하 2층, 총무팀에 차량 번호를 등록하면 돼요.\n',
}

const SPEC = `# 사내 규정 도우미 챗봇 (팀 프로젝트 5)

대표님 지시: "연차 · 정산 · 와이파이 같은 질문이 인사팀에 하루 50통이에요. 챗봇이 먼저 답하게 해 주세요."

## 흐름
질문 → index.py (faq/*.md 를 읽어 제목 · 키워드 · 본문) → search.py (키워드가 가장 많이 든 문서) → bot.py (답 + 출처)

## 카드
- B-1 지식 정리 (index.py) · 데이터
- B-2 검색 (search.py) · 검색
- B-3 답변 (bot.py) · 백엔드

## 챗봇 규칙
- 답에는 꼭 출처 (어느 문서) 를 붙여요. 사람이 확인할 수 있게요.
- 문서에 없으면 지어내지 말고 "잘 모르겠어요" 와 문의처를 말해요.
- 질문을 기록할 때 전화번호는 가려요 (010-****-****).

## 팀 규칙
- 카드마다 테스트 파일이 있어요. 아직 머지 안 된 카드는 테스트에서 가짜 (mock) 로 바꿔 시험해요.
- 머지 전에 최신 main 을 받아 (git merge main) 다시 push 해요.
`

// ── B-1 지식 정리 ──
const PARSE_TODO =
  "        # TODO: '키워드:' 로 시작하는 줄은 쉼표로 나눠 keywords 에 (앞뒤 공백 빼고), 본문에는 넣지 않기\n"
const PARSE_DONE = `        if l.startswith('키워드:'):
            keywords = [k.strip() for k in l[len('키워드:'):].split(',') if k.strip()]
            continue
`
const index = (parse: string) => `"""B-1 · 지식 정리. faq/*.md 를 읽어 문서마다 (제목, 키워드, 본문) 을 만들어요."""
import glob


def parse(text):
    """문서 하나 → (제목, 키워드 목록, 본문)."""
    lines = text.strip().split('\\n')
    title = lines[0].lstrip('#').strip()
    keywords = []
    body = []
    for l in lines[1:]:
${parse}        body.append(l)
    return title, keywords, '\\n'.join(body).strip()


def build_index(folder='faq'):
    """{파일: (제목, 키워드, 본문)}, 파일 이름 순."""
    docs = {}
    for path in sorted(glob.glob(f'{folder}/*.md')):
        with open(path, encoding='utf-8') as f:
            docs[path] = parse(f.read())
    return docs
`
const TEST_INDEX = `"""index.py 테스트. 실행: python3 test_index.py"""
from index import build_index, parse

t, k, b = parse('# 연차 신청\\n키워드: 연차, 휴가 , 반차\\n사흘 전까지 올려요.\\n')
assert t == '연차 신청'
assert k == ['연차', '휴가', '반차'], '키워드는 쉼표로 나누고 앞뒤 공백을 빼요'
assert b == '사흘 전까지 올려요.', '키워드 줄은 본문에 넣지 않아요'
docs = build_index()
assert docs['faq/leave.md'][1][0] == '연차', 'faq/ 의 진짜 문서도 읽혀야 해요'
print('OK — index')
`

// ── B-2 검색 ──
const SEARCH_TODO =
  '    # TODO: 문서마다 질문에 든 키워드 수를 세서 가장 많은 문서 (같으면 파일 이름 순, 0 이면 None)\n    return None\n'
const SEARCH_DONE = `    best, score = None, 0
    for path in sorted(docs):
        n = sum(1 for k in docs[path][1] if k.lower() in question.lower())
        if n > score:
            best, score = path, n
    return best
`
const search = (body: string) => `"""B-2 · 검색. 질문에 맞는 문서를 골라요."""


def search(question, docs):
    """docs: {파일: (제목, 키워드, 본문)}. 키워드가 가장 많이 든 문서의 파일 이름."""
${body}`
const TEST_SEARCH = `"""search.py 테스트. 실행: python3 test_search.py"""
from search import search

docs = {'a.md': ('A', ['연차', '휴가'], ''), 'b.md': ('B', ['비용'], '')}
assert search('연차 휴가 쓰고 싶어요', docs) == 'a.md'
assert search('비용 정산', docs) == 'b.md'
assert search('점심 메뉴', docs) is None, '하나도 없으면 None'
assert search('WiFi 가 안 돼요', {'w.md': ('W', ['wifi'], '')}) == 'w.md', '영어는 대소문자 무시'
assert search('a', {'y.md': ('', ['a'], ''), 'x.md': ('', ['a'], '')}) == 'x.md', '같으면 파일 이름 순'
print('OK — search')
`

// ── B-3 답변 ──
const MASK_TODO = '    # TODO: 010-1234-5678 → 010-****-****\n    return text\n'
const MASK_DONE = "    return re.sub(r'(\\d{2,3})-\\d{3,4}-\\d{4}', r'\\1-****-****', text)\n"
const ANSWER_TODO = '    # TODO: 못 찾으면 FALLBACK, 찾으면 제목 · 본문 · (출처: 파일)\n    return docs[path][2]\n'
const ANSWER_DONE = `    if path is None:
        return FALLBACK
    title, _, body = docs[path]
    return f'{title}\\n{body}\\n(출처: {path})'
`
export const FALLBACK = '잘 모르겠어요. 인사팀 (내선 1234) 에 물어봐 주세요.'
const bot = (mask: string, answer: string) => `"""B-3 · 답변. 실행: python3 bot.py "질문" """
import re
import sys

from index import build_index
from search import search

FALLBACK = '${FALLBACK}'


def mask(text):
    """전화번호 가운데 · 끝을 * 로 (로그에 개인 정보를 남기지 않아요)."""
${mask}

def answer(question, docs=None):
    docs = docs if docs is not None else build_index()
    path = search(question, docs)
${answer}

if __name__ == '__main__':
    q = ' '.join(sys.argv[1:])
    print('질문:', mask(q))
    print(answer(q))
`
const TEST_BOT = `"""bot.py 테스트. 실행: python3 test_bot.py"""
import bot

# 검색 카드 (B-2) 가 아직 main 에 없을 수 있어요. 테스트에서는 가짜 (mock) 검색으로 바꿔요.
bot.search = lambda q, docs: 'a.md' if '연차' in q else None
docs = {'a.md': ('연차 신청', ['연차'], '사흘 전까지.')}
assert bot.answer('연차 어떻게 써요', docs) == '연차 신청\\n사흘 전까지.\\n(출처: a.md)', '답에는 출처'
assert bot.answer('점심 뭐 먹지', docs) == bot.FALLBACK, '모르면 모른다고 해요 (지어내지 않기)'
assert bot.mask('제 번호는 010-1234-5678 이에요') == '제 번호는 010-****-**** 이에요'
print('OK — bot')
`

const TEST_INTEGRATION = `"""통합 테스트: 세 카드가 main 에 모이면 통과해요. 실행: python3 test_integration.py"""
from bot import FALLBACK, answer

a = answer('연차는 어떻게 신청해요?')
assert '(출처: faq/leave.md)' in a, f'연차 질문에 연차 문서가 나와야 해요: {a!r}'
assert '사흘 전까지' in a, 'B-1 (본문) 이 없거나 틀려요'
assert answer('주식 추천해 주세요') == FALLBACK, '문서에 없는 질문'
print('OK — 통합 테스트')
`

const QUESTION = '와이파이 비밀번호 알려 주세요 제 번호는 010-1111-2222 예요'

const card = (id: string, title: string, role: string, branch: string, pr: number): TeamCard => ({
  id,
  title,
  role,
  owner: null,
  state: 'doing',
  branch,
  pr,
})

const WORK: RoleWork[] = [
  {
    card: card('B-1', '지식 정리 (index.py)', '데이터', 'feature/B-1-index', 51),
    by: 'haneul',
    done: { 'index.py': index(PARSE_DONE) },
    work: [
      {
        label: "index.py 의 parse 에서 '키워드:' 줄을 읽게 하고 python3 test_index.py 통과",
        hint: "code index.py → if l.startswith('키워드:'): keywords = [k.strip() for k in l[len('키워드:'):].split(',') if k.strip()] 다음 continue → python3 test_index.py",
        gui: '코드 앱에서 index.py 저장 → 터미널 앱에서 python3 test_index.py',
        teach:
          '챗봇은 아는 것만 답할 수 있어요. 지식 정리 담당은 사람이 쓴 문서를 프로그램이 읽을 수 있는 모양 (제목 · 키워드 · 본문) 으로 바꿔요. 회사의 RAG 챗봇도 첫 단계는 문서를 잘게 나누고 색인하는 일이에요.',
        check: [{ pythonPass: 'test_index.py' }],
        solve: [{ edit: { file: 'index.py', find: PARSE_TODO, replace: PARSE_DONE } }, { sh: 'python3 test_index.py' }],
      },
    ],
    add: ['index.py'],
    committed: (b) => [
      { gitHas: { ref: b, file: 'index.py', lacks: ['# TODO'], contains: ["startswith('키워드:')"] } },
    ],
  },
  {
    card: card('B-2', '검색 (search.py)', '검색', 'feature/B-2-search', 52),
    by: 'jaehyun',
    done: { 'search.py': search(SEARCH_DONE) },
    work: [
      {
        label: 'search.py 의 search 를 채워 python3 test_search.py 통과',
        hint: 'code search.py → 문서마다 sum(1 for k in 키워드 if k.lower() in question.lower()) 로 점수, 더 큰 것만 바꾸기 (sorted 순으로 돌면 같을 때 앞 파일이 남아요) → python3 test_search.py',
        gui: '코드 앱에서 search.py 저장 → 터미널 앱에서 python3 test_search.py',
        teach:
          '검색 담당은 질문에 가장 맞는 문서를 골라요. 이번엔 키워드 개수로 점수를 매기는 가장 단순한 방법이에요. 실제 서비스는 벡터 검색 같은 걸 쓰지만, "점수를 매겨 가장 높은 것" 이라는 뼈대는 같아요. 점수가 0 이면 아무것도 고르지 않는 게 중요해요.',
        check: [{ pythonPass: 'test_search.py' }],
        solve: [
          { edit: { file: 'search.py', find: SEARCH_TODO, replace: SEARCH_DONE } },
          { sh: 'python3 test_search.py' },
        ],
      },
    ],
    add: ['search.py'],
    committed: (b) => [{ gitHas: { ref: b, file: 'search.py', lacks: ['# TODO'] } }],
  },
  {
    card: card('B-3', '답변 (bot.py)', '백엔드', 'feature/B-3-bot', 53),
    by: 'park',
    done: { 'bot.py': bot(MASK_DONE, ANSWER_DONE) },
    work: [
      {
        label: 'bot.py 의 mask · answer 를 채워 python3 test_bot.py 통과 (출처 · 모르면 모른다 · 번호 가리기)',
        hint: "code bot.py → mask: re.sub(r'(\\d{2,3})-\\d{3,4}-\\d{4}', r'\\1-****-****', text) → answer: path 가 None 이면 FALLBACK, 아니면 f'{title}\\n{body}\\n(출처: {path})' → python3 test_bot.py",
        gui: '코드 앱에서 bot.py 저장 → 터미널 앱에서 python3 test_bot.py',
        teach:
          '답변 담당은 챗봇의 얼굴이에요. 세 가지를 지켜요: 답마다 출처, 문서에 없으면 지어내지 않고 "모르겠어요", 기록에는 개인 정보를 가리기. 검색 카드가 아직 없으니 테스트는 가짜 검색 (mock) 으로 내 코드만 시험해요.',
        check: [{ pythonPass: 'test_bot.py' }],
        solve: [
          { edit: { file: 'bot.py', find: MASK_TODO, replace: MASK_DONE } },
          { edit: { file: 'bot.py', find: ANSWER_TODO, replace: ANSWER_DONE } },
          { sh: 'python3 test_bot.py' },
        ],
      },
    ],
    add: ['bot.py'],
    committed: (b) => [{ gitHas: { ref: b, file: 'bot.py', lacks: ['# TODO'], contains: ['(출처:'] } }],
  },
]

const roles = relayRoles({
  dir: DIR,
  all: WORK,
  intro: (mine) =>
    `이번엔 사내 챗봇이에요. 세 파일이 서로를 불러요: index.py → search.py → bot.py. 내 카드는 ${mine.card.role} 자리예요. SPEC 의 챗봇 규칙 세 줄을 먼저 읽어요. 회사에서 챗봇을 열기 전에 꼭 지키는 것들이에요.`,
  together: '세 카드가 main 에 모였으니 진짜 챗봇에 물어봐요.',
  finale: [
    {
      label: 'main 에서 통합 테스트를 통과하고, 진짜 챗봇에 와이파이를 물어 answer.txt 에 저장',
      hint: `git switch main → python3 test_integration.py → python3 bot.py "${QUESTION}" > answer.txt → cat answer.txt (출처 · 가린 번호 확인)`,
      gui: '소스 제어 앱 → main 이동 → 터미널 앱에서 같은 명령',
      teach:
        '각자 테스트는 통과했어도, 진짜 문서와 진짜 검색으로 이어 붙였을 때 맞게 답하는지 봐요. 질문에 전화번호를 일부러 넣어 기록에서 가려지는지도 확인해요.',
      check: [
        { pythonPass: 'test_integration.py' },
        { file: 'answer.txt', contains: '(출처: faq/wifi.md)' },
        { file: 'answer.txt', contains: '010-****-****' },
      ],
      solve: [
        { sh: 'git switch main' },
        { sh: 'python3 test_integration.py' },
        { sh: `python3 bot.py "${QUESTION}" > answer.txt` },
        { sh: 'cat answer.txt' },
      ],
    },
    {
      label: '대표님 앞에서 데모 (질문 3개)',
      hint: '포털의 팀 프로젝트 카드 → "데모 시작"',
      gui: '포털의 팀 프로젝트 카드 → "데모 시작"',
      teach: '데모예요. 챗봇이 틀릴 때 어떻게 되는지를 대표님이 꼭 물어요.',
      check: [{ demo: true }],
      solve: [{ demo: true }],
    },
  ],
})

const base = roles[2]!
export const helpdeskBot: TeamProject = {
  id: 'helpdesk-bot',
  title: '사내 규정 도우미 챗봇',
  rank: 'mid',
  from: 'ceo',
  mentor: 'angel',
  edu: false,
  brief:
    '연차 · 정산 · 와이파이 같은 질문이 인사팀에 하루 50통이에요. 챗봇이 먼저 답하게 해 주세요. 역할을 골라요: 지식 정리 · 검색 · 답변. 나머지는 김하늘 · 문재현 · 박지훈 님이 맡아요.',
  repo: REPO,
  files: {
    'SPEC.md': SPEC,
    'README.md': `# helpdesk-bot\n\n사내 규정 도우미 챗봇. 요구사항은 SPEC.md. 실행: python3 bot.py "질문"\n`,
    ...FAQ,
    'index.py': index(PARSE_TODO),
    'test_index.py': TEST_INDEX,
    'search.py': search(SEARCH_TODO),
    'test_search.py': TEST_SEARCH,
    'bot.py': bot(MASK_TODO, ANSWER_TODO),
    'test_bot.py': TEST_BOT,
    'test_integration.py': TEST_INTEGRATION,
    '.gitignore': '__pycache__/\nanswer.txt\n',
  },
  cards: base.cards,
  branches: base.branches,
  mine: base.card,
  steps: base.steps,
  roles,
  demo: [
    {
      q: '챗봇 답에 왜 꼭 출처를 붙였죠?',
      options: [
        '멋있어 보여서요',
        '틀렸을 때 사람이 원문을 바로 확인할 수 있고, 문서가 바뀌면 어디를 고칠지 알 수 있어서요',
        '법으로 정해져 있어서요',
      ],
      answer: 1,
      why: '출처가 있으면 챗봇의 답을 믿을지 사람이 판단할 수 있어요. 문서 담당자도 어디를 고칠지 알아요.',
    },
    {
      q: '"주식 추천해 주세요" 처럼 문서에 없는 질문이 오면요?',
      options: ['그럴듯한 답을 지어낸다', '가장 비슷한 문서를 아무거나 보여 준다', '모른다고 하고 문의처를 알려 준다'],
      answer: 2,
      why: '지어낸 답 (환각) 은 틀린 답보다 위험해요. 모를 때 모른다고 하는 게 사내 챗봇의 첫 규칙이에요.',
    },
    {
      q: '질문을 기록하기 전에 전화번호를 가린 이유는요?',
      options: [
        '로그에는 많은 사람이 접근하니 개인 정보를 남기지 않으려고요',
        '로그 파일 용량을 줄이려고요',
        '전화번호는 검색에 방해돼서요',
      ],
      answer: 0,
      why: '로그 · 분석 데이터는 여러 사람이 봐요. 필요 없는 개인 정보는 처음부터 남기지 않아요.',
    },
  ],
  prize: 2_000_000,
  done: '인사팀 메신저에 바로 붙였어요. 출처가 붙어 있으니 인사팀도 믿고 쓰겠대요. 다음엔 모르는 질문을 모아서 문서를 더 채워 볼까요?',
}
