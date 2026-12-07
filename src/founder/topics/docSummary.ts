import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const reference = `"""문서 요약 파이프라인: 문단 나누기 · 핵심 문장 고르기 · 목차 만들기."""
import re


def _text(value):
    """문자열이 아니면 TypeError."""
    if not isinstance(value, str):
        raise TypeError('글은 문자열이어야 해요')
    return value


def split_paragraphs(text):
    """빈 줄로 문단을 나눈다. 앞뒤 공백은 걷고 빈 문단은 버린다."""
    blocks = re.split(r'\\n\\s*\\n', _text(text))
    return [b.strip() for b in blocks if b.strip()]


def _sentences(text):
    """. ? ! 뒤의 공백에서 문장을 나눈다."""
    return [s.strip() for s in re.split(r'(?<=[.?!])\\s+', text.strip()) if s.strip()]


def _words(sentence):
    """두 글자 이상인 낱말(소문자)."""
    return {w for w in re.findall(r'\\w+', sentence.lower()) if len(w) >= 2}


def top_sentences(text, k=2):
    """여러 문장에 나온 낱말을 많이 가진 문장 k 개를, 원래 순서대로."""
    if not isinstance(k, int) or k < 1:
        raise ValueError('k 는 1 이상이에요')
    sentences = _sentences(_text(text))
    seen = {}
    for s in sentences:
        for w in _words(s):
            seen[w] = seen.get(w, 0) + 1

    def score(i):
        """이 문장에서 두 문장 이상에 나온 낱말 수."""
        return sum(1 for w in _words(sentences[i]) if seen[w] >= 2)

    best = sorted(range(len(sentences)), key=lambda i: (-score(i), i))[:k]
    return [sentences[i] for i in sorted(best)]


def toc(markdown):
    """# ~ ### 제목으로 목차를 만든다. 코드 블록 안의 # 은 제목이 아니다."""
    out = []
    fenced = False
    for line in _text(markdown).splitlines():
        if line.lstrip().startswith('\`\`\`'):
            fenced = not fenced
            continue
        m = re.match(r'^(#{1,3}) +(\\S.*)$', line)
        if m and not fenced:
            out.append('  ' * (len(m.group(1)) - 1) + '- ' + m.group(2).strip())
    return out
`

export const docSummary: PyTopic = {
  id: 'doc-summary',
  lang: 'python',
  title: '문서 요약 파이프라인',
  summary: '긴 글을 문단으로 나누고, 핵심 문장을 고르고, 제목으로 목차를 만드는 라이브러리.',
  like: 'SmartDoc',
  tag: '문서요약',
  module: 'summary',
  codeFile: 'summary.py',
  testsFile: 'test_summary.py',
  readme: '# 문서 요약 파이프라인\n',
  spec: `# SPEC: 문서 요약 파이프라인

\`summary.py\` 에 아래 세 함수를 만들어요. 이름과 인자는 바꾸지 마세요(채점이 이 이름으로 불러요).
글(text, markdown)이 문자열이 아니면 세 함수 모두 \`TypeError\` 예요.

## split_paragraphs(text) -> list[str]

빈 줄(공백만 있는 줄 포함)로 문단을 나눠요.

- 문단 앞뒤 공백은 걷어요. 문단 안의 줄바꿈 하나는 그대로 둬요.
- 빈 문단은 버려요. 글이 비어 있으면 \`[]\`.

\`\`\`python
split_paragraphs('첫 문단\\n\\n둘째\\n문단')   # ['첫 문단', '둘째\\n문단']
\`\`\`

## top_sentences(text, k=2) -> list[str]

핵심 문장 k 개를 **원래 순서대로** 돌려줘요.

- 문장은 \`.\` \`?\` \`!\` 뒤의 공백에서 나눠요.
- 낱말은 두 글자 이상인 글자 덩어리(소문자로)예요. 두 문장 이상에 나온 낱말이 "공통 낱말"이에요.
- 문장 점수 = 그 문장에 든 서로 다른 공통 낱말 수. 점수가 높은 문장부터 고르고, 같으면 앞 문장을 먼저 골라요.
- 문장이 k 개보다 적으면 있는 만큼만. k 가 1 보다 작으면 \`ValueError\`.

\`\`\`python
top_sentences('점심은 김밥. 배포 전에 테스트 돌려요. 테스트 실패면 배포 멈춤.', 1)
# ['배포 전에 테스트 돌려요.']
\`\`\`

## toc(markdown) -> list[str]

\`#\` \`##\` \`###\` 제목으로 목차를 만들어요.

- 제목은 줄 맨 앞의 \`#\` 1~3 개 + 공백 + 글이에요. \`#태그\` 처럼 공백이 없거나 \`####\` 이상은 제목이 아니에요.
- \`\`\` 로 감싼 코드 블록 안의 줄은 제목이 아니에요.
- 한 단계 깊을 때마다 앞에 공백 두 칸, 그리고 \`- 제목\`.

\`\`\`python
toc('# 소개\\n## 설치\\n### 윈도우')   # ['- 소개', '  - 설치', '    - 윈도우']
\`\`\`
`,
  kitCode: `"""문서 요약 파이프라인: 문단 나누기 · 핵심 문장 고르기 · 목차 만들기."""


def split_paragraphs(text):
    """빈 줄로 문단을 나눈다. 앞뒤 공백은 걷고 빈 문단은 버린다."""
${TODO}


def top_sentences(text, k=2):
    """여러 문장에 나온 낱말을 많이 가진 문장 k 개를, 원래 순서대로."""
${TODO}


def toc(markdown):
    """# ~ ### 제목으로 목차를 만든다. 코드 블록 안의 # 은 제목이 아니다."""
${TODO}
`,
  kitTests: `from summary import split_paragraphs


def test_split_paragraphs_example():
    assert split_paragraphs('가\\n\\n나') == ['가', '나']
`,
  reference,
  referenceTests: `import pytest

from summary import split_paragraphs, toc, top_sentences

D3 = '점심은 김밥 먹고 산책했어요. 테스트 실패면 배포 멈춤. 배포 전에 테스트 돌려요.'
D4 = '배포 알림 보내요. 점심은 김밥. 배포 전에 테스트 돌려요. 테스트 실패면 다시.'


def test_paragraph_keeps_inner_newline():
    assert split_paragraphs('첫\\n문단\\n\\n둘째') == ['첫\\n문단', '둘째']


def test_top_sentences_counts_shared_words():
    assert top_sentences(D3, 1) == ['테스트 실패면 배포 멈춤.']


def test_top_sentences_keeps_original_order():
    assert top_sentences(D4, 2) == ['배포 알림 보내요.', '배포 전에 테스트 돌려요.']


def test_top_sentences_rejects_zero():
    with pytest.raises(ValueError):
        top_sentences(D4, 0)


def test_toc_skips_code_and_deep_headings():
    md = '# 소개\\n#### 깊음\\n\`\`\`\\n# 주석\\n\`\`\`\\n## 설치'
    assert toc(md) == ['- 소개', '  - 설치']
`,
  scenarios: [
    {
      id: 'b1',
      group: 'basic',
      fn: 'split_paragraphs',
      args: [
        '회의록 정리는 귀찮아요. 회의록 요약이 있으면 좋아요.\n\n요약은 핵심 문장 몇 개면 충분해요. 날씨가 좋네요!',
      ],
      expected: [
        '회의록 정리는 귀찮아요. 회의록 요약이 있으면 좋아요.',
        '요약은 핵심 문장 몇 개면 충분해요. 날씨가 좋네요!',
      ],
    },
    {
      id: 'b2',
      group: 'basic',
      fn: 'split_paragraphs',
      args: ['첫 문단\n\n둘째 문단\n\n셋째 문단'],
      expected: ['첫 문단', '둘째 문단', '셋째 문단'],
    },
    {
      id: 'b3',
      group: 'basic',
      fn: 'top_sentences',
      args: ['점심은 김밥 먹고 산책했어요. 테스트 실패면 배포 멈춤. 배포 전에 테스트 돌려요.', 1],
      expected: ['테스트 실패면 배포 멈춤.'],
    },
    {
      id: 'b4',
      group: 'basic',
      fn: 'top_sentences',
      args: ['배포 알림 보내요. 점심은 김밥. 배포 전에 테스트 돌려요. 테스트 실패면 다시.', 2],
      expected: ['배포 알림 보내요.', '배포 전에 테스트 돌려요.'],
    },
    {
      id: 'b5',
      group: 'basic',
      fn: 'toc',
      args: ['# 소개\n## 설치\n## 사용법'],
      expected: ['- 소개', '  - 설치', '  - 사용법'],
    },
    {
      id: 'b6',
      group: 'basic',
      fn: 'toc',
      args: ['# 소개\n본문\n## 설치\n### 윈도우\n#### 너무 깊음\n#태그\n```bash\n# 주석\n```\n## 사용법'],
      expected: ['- 소개', '  - 설치', '    - 윈도우', '  - 사용법'],
    },
    {
      id: 'e1',
      group: 'edge',
      fn: 'split_paragraphs',
      args: ['  \n\n첫 문단\n\n\n   \n둘째\n문단  \n'],
      expected: ['첫 문단', '둘째\n문단'],
    },
    {
      id: 'e2',
      group: 'edge',
      fn: 'split_paragraphs',
      args: [''],
      expected: [],
    },
    {
      id: 'e3',
      group: 'edge',
      fn: 'top_sentences',
      args: ['배포 알림 보내요. 점심은 김밥. 배포 전에 테스트 돌려요. 테스트 실패면 다시.', 10],
      expected: ['배포 알림 보내요.', '점심은 김밥.', '배포 전에 테스트 돌려요.', '테스트 실패면 다시.'],
    },
    {
      id: 'e4',
      group: 'edge',
      fn: 'top_sentences',
      args: ['', 2],
      expected: [],
    },
    {
      id: 'e5',
      group: 'edge',
      fn: 'toc',
      args: ['제목 없음\n#태그만'],
      expected: [],
    },
    {
      id: 'f1',
      group: 'failure',
      fn: 'top_sentences',
      args: ['배포 알림 보내요. 점심은 김밥. 배포 전에 테스트 돌려요. 테스트 실패면 다시.', 0],
      raises: 'ValueError',
    },
    {
      id: 'f2',
      group: 'failure',
      fn: 'split_paragraphs',
      args: [null],
      raises: 'TypeError',
    },
    {
      id: 'f3',
      group: 'failure',
      fn: 'toc',
      args: [123],
      raises: 'TypeError',
    },
  ],
  mutants: [
    {
      id: 'one-newline',
      desc: '줄바꿈 하나에서도 문단을 나눠요',
      find: "r'\\n\\s*\\n'",
      replace: "r'\\n'",
    },
    {
      id: 'score-order',
      desc: '고른 문장을 점수 순서로 돌려줘서 원래 순서가 바뀌어요',
      find: 'for i in sorted(best)',
      replace: 'for i in best',
    },
    {
      id: 'once-words',
      desc: '한 문장에만 나온 낱말도 핵심으로 세요',
      find: 'seen[w] >= 2',
      replace: 'seen[w] >= 1',
    },
    {
      id: 'fence',
      desc: '코드 블록 안의 # 주석을 제목으로 넣어요',
      find: ' and not fenced',
      replace: '',
    },
    {
      id: 'deep',
      desc: '#### 아래 깊은 제목까지 목차에 넣어요',
      find: '#{1,3}',
      replace: '#{1,6}',
    },
    {
      id: 'k-zero',
      desc: 'k 가 0 이어도 막지 않아요',
      find: 'k < 1',
      replace: 'k < 0',
    },
  ],
}
