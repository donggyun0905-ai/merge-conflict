import { templateByKind } from '../../docs/check'
import { removeTree } from './common'
import type { TeamBranch, TeamCard, TeamProject } from './types'

/**
 * TP-6c, 창업 루트의 팀 프로젝트: "내 팀 꾸리기". Only on the founder path. The player is the
 * founder: they write the plan, hire the people the cards need out of the startup fund
 * (`board hire`, 전 직장 동료), assign the cards, review the PRs (one has red CI), check main and
 * deploy, and show the investor (마도진, 투자 심사역) the first sprint. PM mode underneath.
 */
export const REPO = 'beta-waitlist'
const DIR = `~/team/${REPO}`

const SPEC = `# 베타 대기 명단 (창업 팀 첫 스프린트)

투자 심사역 마도진: "혼자 만든 건 봤어요. 이번엔 팀으로 일하는 걸 보고 싶어요. 베타 신청을 받는 페이지를 2주 안에, 팀을 꾸려서요."

## 이번엔 내가 대표
- 사람을 뽑는 것부터 내 일이에요. 인건비는 창업 자금에서 나가요 (board hire).
- 필요한 사람만 뽑아요. 카드마다 그 일을 하는 사람 한 명이면 돼요.
- 계획서 (docs/plan.md) → 채용 → 카드 배정 → PR 리뷰 → main 확인 · 배포 → 투자자 데모.

## 카드
- F-1 신청 받기 (signup.py) · 백엔드 · 필수
- F-2 신청 화면 (index.html) · 프론트 · 필수
- F-3 배포 스크립트 (deploy.sh) · 인프라 · 필수

## 함께할 수 있는 전 직장 동료 (board hire 로 목록)
- 박지훈 (백엔드) · 이서준 (프론트) · 오태식 (리눅스 서버) · 김하늘 (데이터)

## 규칙
- 이메일에 @ 가 없으면 받지 않아요.
- 같은 이메일은 한 번만 (대소문자는 같은 것으로 봐요).
- main 보호: CI 가 통과하고 대표 승인이 있어야 머지돼요.
`

const SIGNUP_HEAD = `"""베타 신청 받기 (F-1 · 백엔드)."""


def add(waitlist, email):
    """waitlist: 이메일 목록. 받으면 True (목록에 더함), 안 받으면 False."""
`
const SIGNUP = SIGNUP_HEAD + '    # TODO\n    return False\n'
export const SIGNUP_DONE =
  SIGNUP_HEAD +
  `    email = email.strip().lower()
    if '@' not in email or email in waitlist:
        return False
    waitlist.append(email)
    return True
`
/** 박지훈's first push: it forgets that A@x.com and a@x.com are the same person (CI red). */
const SIGNUP_BUG =
  SIGNUP_HEAD +
  `    email = email.strip()
    if '@' not in email or email in waitlist:
        return False
    waitlist.append(email)
    return True
`
const TEST_SIGNUP = `"""signup.py 테스트. 실행: python3 test_signup.py"""
from signup import add

w = []
assert add(w, 'mina@test.kr')
assert not add(w, 'mina'), '@ 가 없으면 안 받아요'
assert not add(w, 'mina@test.kr'), '같은 이메일은 한 번만'
assert not add(w, 'MINA@test.kr'), '대소문자만 다른 이메일도 같은 사람이에요'
assert w == ['mina@test.kr']
print('OK — signup')
`

const PAGE = '<!-- F-2 · 신청 화면 -->\n<!-- TODO: 이메일 입력 (required) + 신청 버튼, POST /signup -->\n'
const PAGE_DONE = `<!-- F-2 · 신청 화면 -->
<main>
  <h1>베타 신청</h1>
  <form method="post" action="/signup">
    <label>이메일 <input type="email" name="email" required /></label>
    <button>신청하기</button>
  </form>
</main>
`
const TEST_PAGE = `"""index.html 테스트. 실행: python3 test_page.py"""
with open('index.html', encoding='utf-8') as f:
    html = f.read()
assert 'action="/signup"' in html, '신청은 /signup 으로 보내요'
assert 'type="email"' in html and 'required' in html, '이메일 칸은 꼭 채워야 해요'
print('OK — page')
`

const DEPLOY = '# F-3 · 배포 (main 에서: bash deploy.sh)\n# TODO: 테스트 → signup.py · index.html 를 /srv/waitlist 로\n'
const DEPLOY_DONE =
  '# F-3 · 배포 (main 에서: bash deploy.sh)\npython3 test_integration.py\nmkdir -p /srv/waitlist\ncp signup.py /srv/waitlist/signup.py\ncp index.html /srv/waitlist/index.html\necho "deployed" > /srv/waitlist/DEPLOYED\n'

const TEST_INTEGRATION = `"""통합 테스트: 세 카드가 main 에 모이면 통과해요. 실행: python3 test_integration.py"""
from signup import add

w = []
assert add(w, 'a@b.kr') and not add(w, 'A@b.kr'), 'F-1 (신청 받기) 가 없거나 틀려요'
with open('index.html', encoding='utf-8') as f:
    assert 'action="/signup"' in f.read(), 'F-2 (신청 화면) 가 없어요'
with open('deploy.sh', encoding='utf-8') as f:
    assert 'cp signup.py' in f.read(), 'F-3 (배포) 가 없어요'
print('OK — 통합 테스트')
`

export const PLAN_DONE = `# 프로젝트 계획서: 베타 대기 명단

- 작성자: 대표
- 작성일: 2026-04-01
- 상태: 초안

## 배경

투자 심사역이 팀으로 일하는 모습을 보고 싶어 해요. 첫 고객을 모을 베타 신청 창구도 아직 없어요.

## 목표

2주 안에 베타 신청 페이지를 배포하고, 이메일 1개당 신청 1번이 지켜져요. 인건비는 1,000만 원 안에서.

## 범위

F-1 ~ F-3 (신청 받기 · 신청 화면 · 배포). 카드마다 한 명씩 3명을 뽑아요.
범위 밖: 결제 · 로그인 · 데이터 분석 (김하늘 님은 다음 투자 뒤에).

## 일정

| 단계 | 기간 | 담당 |
| ---- | ---- | ---- |
| 채용 · 배정 | 04-01 | 대표 |
| 개발 (F-1 ~ F-3) | 04-02 ~ 04-08 | 박지훈 · 이서준 · 오태식 |
| 리뷰 · 배포 · 데모 | 04-09 ~ 04-10 | 대표 |

## 위험과 대응

- 자금이 빨리 줄어듦 → 카드에 필요한 사람만 뽑고, 데이터 담당은 다음에
- 급한 PR 에 버그 → CI 가 빨간 PR 은 대표도 승인하지 않는다
`

const card = (id: string, title: string, role: string, branch: string, pr: number, fit: TeamCard['fit']) =>
  ({ id, title, role, owner: null, state: 'todo', branch, pr, fit }) as TeamCard

const cards: TeamCard[] = [
  card('F-1', '신청 받기 (signup.py)', '백엔드', 'feature/F-1-signup', 1, ['park']),
  card('F-2', '신청 화면 (index.html)', '프론트', 'feature/F-2-page', 2, ['seojun']),
  card('F-3', '배포 스크립트 (deploy.sh)', '인프라', 'feature/F-3-deploy', 3, ['taesik']),
]

const branches: TeamBranch[] = [
  {
    card: 'F-1',
    by: 'park',
    commits: [{ message: 'feat: F-1 신청 받기', files: { 'signup.py': SIGNUP_BUG } }],
    ci: {
      test: 'test_signup.py',
      fix: { 'signup.py': SIGNUP_DONE },
      says: '대표님 죄송해요, 대문자 이메일을 생각 못 했어요. lower() 넣어서 다시 올렸어요 (CI 통과). 회사 다닐 때 버릇이 아직이네요.',
    },
  },
  { card: 'F-2', by: 'seojun', commits: [{ message: 'feat: F-2 신청 화면', files: { 'index.html': PAGE_DONE } }] },
  { card: 'F-3', by: 'taesik', commits: [{ message: 'feat: F-3 배포 스크립트', files: { 'deploy.sh': DEPLOY_DONE } }] },
]

export const founderTeam: TeamProject = {
  id: 'founder-team',
  title: '내 팀 꾸리기: 베타 대기 명단 (창업)',
  rank: 'senior',
  from: 'devil',
  mentor: 'angel',
  brief:
    '혼자 만든 건 봤어요. 투자는 결국 팀을 보고 해요. 창업 자금으로 사람을 뽑아서, 베타 신청 페이지를 팀으로 만들어 보여 주세요. 필요한 사람만요.',
  repo: REPO,
  pm: true,
  founder: {
    candidates: [
      {
        id: 'park',
        cost: 4_500_000,
        pitch: '대표님이 부르시면 가야죠! 백엔드는 맡겨 주세요. 금요일 6시 커밋은 안 할게요 ㅋㅋ',
      },
      { id: 'seojun', cost: 2_500_000, pitch: '헐 저요?! 프론트 하고 싶었어요. 신청 화면은 제가 예쁘게 만들게요!' },
      { id: 'taesik', cost: 3_500_000, pitch: '서버 한 대면 충분합니다. 배포 스크립트랑 권한은 제가 봐 드릴게요.' },
      {
        id: 'haneul',
        cost: 4_000_000,
        pitch: '데이터 쪽은 언제든 좋아요. 다만 지금 카드에 제 일이 있는지는 한번 보세요.',
      },
    ],
  },
  files: {
    'SPEC.md': SPEC,
    'README.md': '# beta-waitlist\n\n베타 신청 페이지. 요구사항은 SPEC.md.\n',
    'signup.py': SIGNUP,
    'test_signup.py': TEST_SIGNUP,
    'index.html': PAGE,
    'test_page.py': TEST_PAGE,
    'deploy.sh': DEPLOY,
    'test_integration.py': TEST_INTEGRATION,
    'docs/plan.md': templateByKind.plan.text,
    '.gitignore': '__pycache__/\n',
  },
  cards,
  branches,
  mine: '',
  reset: (ws) => removeTree(ws.disk, '/srv/waitlist'),
  steps: [
    {
      label: 'SPEC.md 를 읽고 계획서 docs/plan.md 를 채워 doccheck 통과 (몇 명을 뽑을지 · 인건비 포함)',
      hint: `cd ${DIR} → cat SPEC.md → code docs/plan.md (배경 · 숫자 목표 · 범위와 범위 밖 · 일정 표 · 위험 → 대응) → doccheck docs/plan.md`,
      gui: `바탕화면 문서 작업실 → 열기에 ${DIR}/docs/plan.md → 섹션마다 채우기 → "검토 받기"`,
      teach:
        '대표가 된 첫 주예요. 회사에서는 사람이 이미 있었지만, 이제는 누구를 뽑을지부터 정해요. 계획서에 카드마다 몇 명이 필요한지, 인건비를 얼마까지 쓸지 숫자로 적어 두면 채용에서 흔들리지 않아요.',
      check: [{ doc: { file: 'docs/plan.md', kind: 'plan' } }],
      solve: [
        { sh: 'cat SPEC.md' },
        { write: { file: 'docs/plan.md', text: PLAN_DONE } },
        { sh: 'doccheck docs/plan.md' },
      ],
    },
    {
      label: '카드에 필요한 사람만 창업 자금으로 채용하기 (백엔드 · 프론트 · 인프라)',
      hint: 'board hire (후보 · 인건비) → board hire 박지훈 → board hire 이서준 → board hire 오태식',
      gui: '팀 보드 앱 → 채용 칸에서 사람마다 "채용"',
      teach:
        '사람을 뽑으면 그달부터 인건비가 나가요. 카드를 보고 그 일을 할 사람만 뽑아요. 김하늘 님은 좋은 사람이지만 이번 카드에는 데이터 일이 없어요. 좋은 사람과 지금 필요한 사람은 달라요.',
      check: cards.map((c) => ({ hired: { anyOf: c.fit! } })),
      solve: [
        { sh: 'board hire' },
        { sh: 'board hire 박지훈' },
        { sh: 'board hire 이서준' },
        { sh: 'board hire 오태식' },
      ],
      then: [
        {
          say: {
            from: 'angel',
            text: '팀이 생겼네요, 대표님. 이제 카드를 한 장씩 맡겨 주세요. 뽑은 사람에게만 맡길 수 있어요.',
          },
        },
      ],
    },
    {
      label: '카드 세 장을 뽑은 사람에게 맡기기',
      hint: 'board → board assign F-1 박지훈 → board assign F-2 이서준 → board assign F-3 오태식',
      gui: '팀 보드 앱 → 카드마다 "맡기기" 에서 사람 고르기',
      teach:
        '작은 팀은 한 사람이 한 카드를 끝까지 가져가요. 맡길 때 무엇이 끝인지 (SPEC 의 규칙) 를 같이 말해 줘요. 대표가 바쁘다고 설명을 건너뛰면, 나중에 리뷰에서 두 번 일해요.',
      check: cards.map((c) => ({ card: { id: c.id, ownerIn: c.fit! } })),
      solve: [
        { sh: 'board' },
        { sh: 'board assign F-1 박지훈' },
        { sh: 'board assign F-2 이서준' },
        { sh: 'board assign F-3 오태식' },
      ],
      then: [
        ...cards.map((c) => ({ open: { card: c.id } })),
        { say: { from: 'angel', text: 'PR 3개가 올라왔어요 (#1 ~ #3). 이제 대표님이 리뷰어예요.' } },
      ],
    },
    {
      label: 'CI 가 통과한 PR (F-2 · F-3) 을 보고 승인하기',
      hint: 'board review F-2 (바뀐 줄 · CI) → board approve F-2 → F-3 도 같이',
      gui: '팀 보드 앱 → 리뷰 칸의 카드 → "리뷰 보기" → "승인"',
      teach:
        '작은 회사에서는 대표가 리뷰어인 날이 많아요. 그래도 순서는 같아요. 바뀐 줄을 읽고, CI 를 보고, SPEC 대로면 승인해요.',
      check: ['F-2', 'F-3'].map((id) => ({ card: { id, state: 'done' as const } })),
      solve: ['F-2', 'F-3'].flatMap((id) => [{ sh: `board review ${id}` }, { sh: `board approve ${id}` }]),
    },
    {
      label: 'CI 가 실패한 PR (F-1) 은 변경 요청하고, 고쳐지면 승인하기',
      hint: 'board review F-1 (CI 실패) → board request F-1 "test_signup.py 가 실패해요. 대문자 이메일" → board review F-1 → board approve F-1',
      gui: '팀 보드 앱 → F-1 "리뷰 보기" → "변경 요청" → 다시 "리뷰 보기" (CI 통과) → "승인"',
      teach:
        '데모가 급하고 내 회사라도, 빨간 CI 는 승인하지 않아요. 대표가 규칙을 어기면 팀도 어겨요. 무엇이 깨졌는지만 적어 돌려보내요.',
      check: [
        { card: { id: 'F-1', state: 'done' } },
        { gitHas: { ref: 'main', file: 'signup.py', contains: ['.lower()'] } },
      ],
      solve: [
        { sh: 'board review F-1' },
        { sh: 'board approve F-1' },
        { sh: 'board request F-1 "test_signup.py 가 실패해요. 대문자만 다른 이메일을 막아 주세요"' },
        { sh: 'board review F-1' },
        { sh: 'board approve F-1' },
      ],
    },
    {
      label: 'main 에서 통합 테스트를 돌리고 배포하기',
      hint: 'git switch main → git log --oneline → bash deploy.sh (통합 테스트 → /srv/waitlist)',
      gui: '소스 제어 앱 → main → 터미널 앱에서 bash deploy.sh',
      teach:
        '작은 팀에는 따로 배포 담당이 없을 때가 많아요. 오태식 님이 만든 스크립트를 대표가 직접 돌려 봐요. 테스트가 먼저 돌고, 통과해야 서버에 올라가요.',
      check: [
        { pythonPass: 'test_integration.py' },
        { path: { file: '/srv/waitlist/DEPLOYED', contains: 'deployed' } },
      ],
      solve: [{ sh: 'git switch main' }, { sh: 'bash deploy.sh' }],
    },
    {
      label: '투자 심사역 앞에서 첫 스프린트 데모 (질문 3개)',
      hint: '프로젝트 보드의 팀 프로젝트 카드 → "데모 시작"',
      gui: '프로젝트 보드의 팀 프로젝트 카드 → "데모 시작"',
      teach:
        '투자자는 기능보다 팀을 봐요. 누구를 왜 뽑았고, 왜 그 사람은 안 뽑았고, 왜 그 PR 을 막았는지요. 결정마다 이유를 말할 수 있으면 돼요.',
      check: [{ demo: true }],
      solve: [{ demo: true }],
    },
  ],
  demo: [
    {
      q: '김하늘 님은 실력이 좋은데 왜 이번에 안 뽑았죠?',
      options: [
        '이번 카드에 데이터 일이 없어서요. 인건비는 지금 필요한 사람에게 먼저 썼어요',
        '연봉이 제일 비싸서요',
        '전 직장에서 별로 안 친해서요',
      ],
      answer: 0,
      why: '초기 회사의 돈은 시간이에요. 지금 카드에 필요한 사람부터, 나머지는 다음 단계에서 뽑아요.',
    },
    {
      q: '내 회사인데 박지훈 님 PR 은 왜 바로 머지하지 않았어요?',
      options: [
        '박지훈 님을 아직 못 믿어서요',
        'CI 가 실패해서요. 대표가 규칙을 어기면 팀도 어겨요',
        '심사역님이 보고 계셔서요',
      ],
      answer: 1,
      why: '규칙은 대표부터 지켜야 문화가 돼요. 빨간 CI 는 변경 요청, 고쳐지면 승인.',
    },
    {
      q: '다음 투자를 받으면 누구를 먼저 뽑을 건가요?',
      options: [
        '아는 사람부터 다 뽑을래요',
        '가장 싼 사람부터요',
        '다음 스프린트 카드를 먼저 정하고, 그 카드에 필요한 사람을요',
      ],
      answer: 2,
      why: '채용은 일에서 시작해요. 카드가 먼저, 사람은 그다음.',
    },
  ],
  prize: 5_000_000,
  done: '팀으로 일하는 걸 보니 조금 안심이네요. 필요한 사람만 뽑았고, 빨간 PR 도 막았어요. 시드 투자 일부를 먼저 넣어 둘게요. 데모데이에서 다시 봐요.',
}
