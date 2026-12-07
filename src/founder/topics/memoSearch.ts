import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const reference = `"""메모 검색 엔진: 메모 묶음에서 낱말 · 태그로 찾고, 최근 메모를 꺼낸다."""
import re

WORD = re.compile(r'[0-9a-z가-힣]+')


def tokenize(text):
    """소문자로 바꾼 뒤 글자 · 숫자 덩어리로 나눈다."""
    return WORD.findall(text.lower())


def search(memos, query, tag=None):
    """검색어의 낱말이 모두 든 메모의 id: 많이 나온 순, 같으면 최근 순, 그다음 id 순."""
    words = tokenize(query)
    if not words:
        raise ValueError('검색어가 비었어요')
    hits = []
    for memo in memos:
        if tag is not None and tag not in memo['tags']:
            continue
        tokens = tokenize(memo['text'])
        if all(w in tokens for w in words):
            score = sum(tokens.count(w) for w in words)
            hits.append((-score, -memo['day'], memo['id']))
    return [memo_id for _, _, memo_id in sorted(hits)]


def recent(memos, n):
    """가장 최근 메모 n 개의 id: 날짜가 늦은 순, 같은 날이면 id 가 큰 순."""
    if n < 0:
        raise ValueError('n 은 0 이상이어야 해요')
    ordered = sorted(memos, key=lambda m: (-m['day'], -m['id']))
    return [m['id'] for m in ordered[:n]]
`

/** The memos every scenario searches. */
const MEMOS = [
  { id: 1, text: 'Redis 캐시 TTL 정리. 캐시 키 규칙', tags: ['redis', 'study'], day: 3 },
  { id: 2, text: 'Kafka 컨슈머 랙 확인', tags: ['kafka'], day: 5 },
  { id: 3, text: '캐시 무효화 회의 메모', tags: ['meeting'], day: 5 },
  { id: 4, text: 'redis TTL 실험: 캐시 만료', tags: ['redis'], day: 7 },
  { id: 5, text: '점심 메뉴', tags: [], day: 7 },
]

export const memoSearch: PyTopic = {
  id: 'memo-search',
  lang: 'python',
  title: '메모 검색 엔진',
  summary: '쌓인 메모에서 낱말과 태그로 찾고, 많이 나온 순 · 최근 순으로 줄 세우는 검색 라이브러리.',
  like: 'Engram',
  tag: '메모검색',
  module: 'memo_search',
  codeFile: 'memo_search.py',
  testsFile: 'test_memo_search.py',
  readme: '# 메모 검색 엔진\n',
  spec: `# SPEC: 메모 검색 엔진

\`memo_search.py\` 에 아래 세 함수를 만들어요. 이름과 인자는 바꾸지 마세요.

메모 하나는 이런 딕셔너리예요.

\`\`\`python
{'id': 4, 'text': 'redis TTL 실험: 캐시 만료', 'tags': ['redis'], 'day': 7}
\`\`\`

## tokenize(text) -> list[str]

소문자로 바꾼 뒤, 영문 소문자 · 숫자 · 한글이 이어진 덩어리를 차례로 돌려줘요. 나머지(띄어쓰기 · 문장 부호)는 경계예요.

\`\`\`python
tokenize('Redis TTL, 정리!')   # ['redis', 'ttl', '정리']
\`\`\`

## search(memos, query, tag=None) -> list[int]

검색어를 \`tokenize\` 한 낱말이 **모두** 든 메모의 id 목록이에요.

- 대소문자는 가리지 않아요.
- \`tag\` 를 주면 그 태그가 붙은 메모만 봐요.
- 순서: 검색 낱말이 나온 횟수의 합이 많은 순 → 같으면 날짜(day)가 늦은 순 → 그래도 같으면 id 가 작은 순.
- 검색어에 낱말이 하나도 없으면(빈칸 · 문장 부호뿐) \`ValueError\`.

\`\`\`python
search(memos, '캐시')            # [1, 4, 3]
\`\`\`

## recent(memos, n) -> list[int]

가장 최근 메모 n 개의 id. 날짜가 늦은 순, 같은 날이면 id 가 큰 순이에요. n 이 음수면 \`ValueError\`.

\`\`\`python
recent(memos, 2)                 # [5, 4]
\`\`\`

예시의 \`memos\` 는 이 다섯 개예요.

\`\`\`python
${JSON.stringify(MEMOS, null, 0).replace(/^\[/, '[\n    ').replace(/\]$/, '\n]').replace(/\},\{/g, '},\n    {')}
\`\`\`
`,
  kitCode: `"""메모 검색 엔진: 메모 묶음에서 낱말 · 태그로 찾고, 최근 메모를 꺼낸다."""


def tokenize(text):
    """소문자로 바꾼 뒤 글자 · 숫자 덩어리로 나눈다."""
${TODO}


def search(memos, query, tag=None):
    """검색어의 낱말이 모두 든 메모의 id: 많이 나온 순, 같으면 최근 순, 그다음 id 순."""
${TODO}


def recent(memos, n):
    """가장 최근 메모 n 개의 id: 날짜가 늦은 순, 같은 날이면 id 가 큰 순."""
${TODO}
`,
  kitTests: `from memo_search import tokenize


def test_tokenize_example():
    assert tokenize('Redis TTL, 정리!') == ['redis', 'ttl', '정리']
`,
  reference,
  referenceTests: `import pytest

from memo_search import recent, search, tokenize

MEMOS = [
    {'id': 1, 'text': 'Redis 캐시 TTL 정리. 캐시 키 규칙', 'tags': ['redis'], 'day': 3},
    {'id': 3, 'text': '캐시 무효화 회의 메모', 'tags': ['meeting'], 'day': 5},
    {'id': 4, 'text': 'redis TTL 실험: 캐시 만료', 'tags': ['redis'], 'day': 7},
]


def test_tokenize_lowercases():
    assert tokenize('Redis TTL, 정리!') == ['redis', 'ttl', '정리']


def test_search_orders_by_count_then_day():
    assert search(MEMOS, '캐시') == [1, 4, 3]


def test_search_needs_every_word():
    assert search(MEMOS, '캐시 회의') == [3]


def test_search_ignores_case():
    assert search(MEMOS, 'REDIS') == [4, 1]


def test_search_by_tag():
    assert search(MEMOS, '캐시', 'meeting') == [3]


def test_empty_query_is_an_error():
    with pytest.raises(ValueError):
        search(MEMOS, '  !! ')


def test_recent():
    assert recent(MEMOS, 2) == [4, 3]
`,
  scenarios: [
    { id: 'b1', group: 'basic', fn: 'tokenize', args: ['Redis TTL, 정리!'], expected: ['redis', 'ttl', '정리'] },
    { id: 'b2', group: 'basic', fn: 'search', args: [MEMOS, '캐시'], expected: [1, 4, 3] },
    { id: 'b3', group: 'basic', fn: 'search', args: [MEMOS, 'redis ttl'], expected: [4, 1] },
    { id: 'b4', group: 'basic', fn: 'search', args: [MEMOS, 'kafka'], expected: [2] },
    { id: 'b5', group: 'basic', fn: 'search', args: [MEMOS, '캐시', 'redis'], expected: [1, 4] },
    { id: 'b6', group: 'basic', fn: 'recent', args: [MEMOS, 2], expected: [5, 4] },
    { id: 'e1', group: 'edge', fn: 'search', args: [MEMOS, 'REDIS'], expected: [4, 1] },
    { id: 'e2', group: 'edge', fn: 'search', args: [MEMOS, '없는말'], expected: [] },
    { id: 'e3', group: 'edge', fn: 'search', args: [MEMOS, '캐시 회의'], expected: [3] },
    { id: 'e4', group: 'edge', fn: 'search', args: [MEMOS, '캐시', 'none'], expected: [] },
    { id: 'e5', group: 'edge', fn: 'recent', args: [MEMOS, 0], expected: [] },
    { id: 'e6', group: 'edge', fn: 'recent', args: [MEMOS, 10], expected: [5, 4, 3, 2, 1] },
    { id: 'f1', group: 'failure', fn: 'search', args: [MEMOS, '   '], raises: 'ValueError' },
    { id: 'f2', group: 'failure', fn: 'search', args: [MEMOS, '!!'], raises: 'ValueError' },
    { id: 'f3', group: 'failure', fn: 'recent', args: [MEMOS, -1], raises: 'ValueError' },
  ],
  mutants: [
    { id: 'case', desc: '대문자로 찾으면 못 찾아요', find: 'text.lower()', replace: 'text' },
    { id: 'or', desc: '낱말 하나만 들어도 찾아 버려요', find: 'all(w in tokens', replace: 'any(w in tokens' },
    {
      id: 'old-first',
      desc: '횟수가 같으면 오래된 메모가 앞에 와요',
      find: "-memo['day'], memo['id']",
      replace: "memo['day'], memo['id']",
    },
    {
      id: 'no-tag',
      desc: '태그를 주어도 거르지 않아요',
      find: "tag is not None and tag not in memo['tags']",
      replace: 'False',
    },
    {
      id: 'empty-ok',
      desc: '빈 검색어를 막지 않아요',
      find: "raise ValueError('검색어가 비었어요')",
      replace: 'return []',
    },
  ],
}
