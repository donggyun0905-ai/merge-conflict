import { templateByKind } from '../../docs/check'
import type { TeamBranch, TeamCard, TeamProject } from './types'

/**
 * The third team project (TP-5, PM 모드): a lunch-menu vote, from 리드. The player has no card:
 * they write the plan, assign the cards to the right people, cut the nice-to-have card when the
 * demo moves up, review the coworkers' PRs (one has red CI: ask for changes, never approve it),
 * check main, and write the weekly report. The plan and the report are company templates that
 * `doccheck` (문서 작업실) reviews.
 */
export const REPO = 'menu-vote'
const DIR = `~/team/${REPO}`

const SPEC = `# 사내 식당 메뉴 투표 (팀 프로젝트 3 · PM)

대표님 지시: "점심 메뉴를 투표로 정하고 싶어요. 금요일 데모 때 보여 주세요."

## 이번엔 내가 PM
- 코드는 동료가 짜요. 나는 계획서 → 카드 배정 → 범위 조정 → PR 리뷰 → 통합 확인 → 주간 보고.
- 계획서와 주간 보고는 회사 템플릿 (docs/plan.md · docs/weekly.md) 으로, doccheck 로 검토해요.

## 카드 (우선순위)
- M-1 투표 표 (schema.sql) · DB · 필수
- M-2 투표 규칙 (vote.py) · 백엔드 · 필수
- M-3 결과 집계 (tally.py) · 데이터 · 필수
- M-4 배포 스크립트 (deploy.sh) · 인프라 · 필수
- M-5 메뉴 사진 올리기 · 프론트 · 있으면 좋음

## 팀
- 윤성호 (DBA) · 박지훈 (백엔드) · 김하늘 (데이터) · 오태식 (리눅스 서버) · 이서준 (프론트, 인턴)

## 규칙
- 한 사람은 한 번만 투표해요.
- 가장 많이 받은 메뉴가 1등, 같으면 이름 가나다순으로 앞선 메뉴.
- main 보호: CI (테스트) 가 통과하고 승인 1명이 있어야 머지돼요.
`

const SCHEMA = '-- M-1 · 투표 표\n-- TODO: vote_votes (member 는 PK: 한 사람 한 표 · menu)\n'
const SCHEMA_DONE =
  '-- M-1 · 투표 표\nCREATE TABLE vote_votes (\n  member TEXT PRIMARY KEY,\n  menu   TEXT NOT NULL\n);\n'

const VOTE_HEAD = `"""투표 규칙 (M-2 · 백엔드)."""


def can_vote(votes, member):
    """votes: [{'member', 'menu'}, ...]. 한 사람은 한 번만."""
`
const VOTE = VOTE_HEAD + '    # TODO\n    return True\n'
export const VOTE_DONE = VOTE_HEAD + "    return all(v['member'] != member for v in votes)\n"
/** 박지훈's hurried version: == for != (CI red). */
const VOTE_BUG = VOTE_HEAD + "    return all(v['member'] == member for v in votes)\n"
const TEST_VOTE = `"""vote.py 테스트. 실행: python3 test_vote.py"""
from vote import can_vote

v = lambda m: {'member': m, 'menu': '비빔밥'}
assert can_vote([], '나')
assert can_vote([v('남')], '나'), '다른 사람이 투표했어도 나는 할 수 있어요'
assert not can_vote([v('나')], '나'), '두 번은 안 돼요'
print('OK — vote')
`

const TALLY_HEAD = `"""결과 집계 (M-3 · 데이터)."""


def winner(votes):
    """가장 많이 받은 메뉴. 같으면 이름 가나다순. 표가 없으면 None."""
`
const TALLY = TALLY_HEAD + '    # TODO\n    return None\n'
const TALLY_DONE =
  TALLY_HEAD +
  `    count = {}
    for v in votes:
        count[v['menu']] = count.get(v['menu'], 0) + 1
    if not count:
        return None
    return sorted(count, key=lambda m: (-count[m], m))[0]
`
const TEST_TALLY = `"""tally.py 테스트. 실행: python3 test_tally.py"""
from tally import winner

v = lambda m: {'member': m, 'menu': m}
assert winner([]) is None
assert winner([v('국수'), v('국수'), v('김밥')]) == '국수'
assert winner([v('라면'), v('김밥')]) == '김밥', '같으면 가나다순'
print('OK — tally')
`

const DEPLOY =
  '# M-4 · 배포 (main 에서: bash deploy.sh)\n# TODO: vote.py · tally.py · schema.sql 를 /srv/menu-vote 로\n'
const DEPLOY_DONE =
  '# M-4 · 배포 (main 에서: bash deploy.sh)\npython3 test_integration.py\nmkdir -p /srv/menu-vote\ncp vote.py /srv/menu-vote/vote.py\ncp tally.py /srv/menu-vote/tally.py\ncp schema.sql /srv/menu-vote/schema.sql\necho "deployed" > /srv/menu-vote/DEPLOYED\n'

const TEST_INTEGRATION = `"""통합 테스트: 필수 카드 네 장이 main 에 모이면 통과해요. 실행: python3 test_integration.py"""
from vote import can_vote
from tally import winner

assert not can_vote([{'member': 'a', 'menu': 'x'}], 'a'), 'M-2 (투표 규칙) 가 없거나 틀려요'
assert winner([{'member': 'a', 'menu': 'x'}]) == 'x', 'M-3 (집계) 가 없거나 틀려요'
with open('schema.sql', encoding='utf-8') as f:
    assert 'CREATE TABLE vote_votes' in f.read(), 'M-1 (투표 표) 가 없어요'
with open('deploy.sh', encoding='utf-8') as f:
    assert 'cp vote.py' in f.read(), 'M-4 (배포) 가 없어요'
print('OK — 통합 테스트')
`

export const PLAN_DONE = `# 프로젝트 계획서: 사내 식당 메뉴 투표

- 작성자: PM
- 작성일: 2026-03-02
- 상태: 초안

## 배경

점심 메뉴를 단톡방에서 정하느라 매일 20분씩 걸리고, 목소리 큰 사람 메뉴로만 정해져요.

## 목표

금요일 데모까지 투표 1회로 메뉴가 정해지고, 1인 1표가 지켜져요. 결과는 3초 안에 나와요.

## 범위

M-1 ~ M-4 (투표 표 · 투표 규칙 · 집계 · 배포), M-5 메뉴 사진은 여유가 있으면.
범위 밖: 메뉴 추천 · 식당 예약 · 결제.

## 일정

| 단계 | 기간 | 담당 |
| ---- | ---- | ---- |
| 개발 (M-1 ~ M-4) | 03-02 ~ 03-04 | 윤성호 · 박지훈 · 김하늘 · 오태식 |
| 리뷰 · 통합 | 03-05 | PM |
| 데모 | 03-06 | PM |

## 위험과 대응

- 데모 날이 당겨질 수 있음 → 있으면 좋음 카드 (M-5) 부터 뺀다
- 급한 PR 에 버그 → CI 가 빨간 PR 은 승인하지 않는다
`

export const WEEKLY_DONE = `# 주간 보고: 메뉴 투표 · PM

- 기간: 2026-03-02 ~ 2026-03-06

## 이번 주 한 일

- M-1 ~ M-4 머지, 통합 테스트 통과
- M-2 는 CI 실패로 변경 요청 후 머지

## 다음 주 할 일

- M-5 메뉴 사진 올리기 (다음 스프린트로 뺌)

## 지표

카드 5장 중 4장 완료, PR 4개 중 1개 변경 요청.

## 이슈 · 도움 필요

데모가 목요일로 당겨져 M-5 를 뺐어요. 다음 스프린트에 이서준 님 지원이 필요해요.
`

const card = (id: string, title: string, role: string, branch: string, pr: number, fit: TeamCard['fit']) =>
  ({ id, title, role, owner: null, state: 'todo', branch, pr, fit }) as TeamCard

const cards: TeamCard[] = [
  card('M-1', '투표 표 (schema.sql)', 'DB', 'feature/M-1-schema', 31, ['sungho']),
  card('M-2', '투표 규칙 (vote.py)', '백엔드', 'feature/M-2-vote', 32, ['park']),
  card('M-3', '결과 집계 (tally.py)', '데이터', 'feature/M-3-tally', 33, ['haneul']),
  card('M-4', '배포 스크립트 (deploy.sh)', '인프라', 'feature/M-4-deploy', 34, ['taesik']),
  card('M-5', '메뉴 사진 올리기', '프론트', 'feature/M-5-photo', 35, ['seojun']),
]

const branches: TeamBranch[] = [
  { card: 'M-1', by: 'sungho', commits: [{ message: 'feat: M-1 투표 표', files: { 'schema.sql': SCHEMA_DONE } }] },
  {
    card: 'M-2',
    by: 'park',
    commits: [{ message: 'feat: M-2 투표 규칙', files: { 'vote.py': VOTE_BUG } }],
    ci: {
      test: 'test_vote.py',
      fix: { 'vote.py': VOTE_DONE },
      says: '앗, != 를 == 로 썼네요. 고쳐서 다시 올렸어요 (CI 통과). 급할수록 테스트부터 돌릴게요.',
    },
  },
  {
    card: 'M-3',
    by: 'haneul',
    commits: [{ message: 'feat: M-3 결과 집계', files: { 'tally.py': TALLY_DONE } }],
  },
  { card: 'M-4', by: 'taesik', commits: [{ message: 'feat: M-4 배포 스크립트', files: { 'deploy.sh': DEPLOY_DONE } }] },
]

export const menuVote: TeamProject = {
  id: 'menu-vote',
  title: '사내 식당 메뉴 투표 (PM)',
  rank: 'lead',
  from: 'ceo',
  mentor: 'angel',
  brief:
    '점심 메뉴를 투표로 정하고 싶어요. 이번엔 PM 을 맡아 주세요. 코드는 팀이 짜고, 계획 · 배정 · 리뷰 · 보고가 PM 일이에요. 금요일 데모 때 보여 주세요.',
  repo: REPO,
  pm: true,
  files: {
    'SPEC.md': SPEC,
    'README.md': '# menu-vote\n\n사내 식당 메뉴 투표. 요구사항은 SPEC.md.\n',
    'schema.sql': SCHEMA,
    'vote.py': VOTE,
    'test_vote.py': TEST_VOTE,
    'tally.py': TALLY,
    'test_tally.py': TEST_TALLY,
    'deploy.sh': DEPLOY,
    'test_integration.py': TEST_INTEGRATION,
    'docs/plan.md': templateByKind.plan.text,
    'docs/weekly.md': templateByKind.weekly.text,
    '.gitignore': '__pycache__/\n',
  },
  cards,
  branches,
  mine: '',
  steps: [
    {
      label: 'SPEC.md 를 읽고 계획서 docs/plan.md 를 채워 doccheck 통과',
      hint: `cd ${DIR} → cat SPEC.md → code docs/plan.md (배경 · 숫자 목표 · 범위와 범위 밖 · 일정 표 2줄 이상 · 위험 → 대응) → doccheck docs/plan.md`,
      gui: `바탕화면 문서 작업실 → 열기에 ${DIR}/docs/plan.md → 섹션마다 채우기 → "검토 받기"`,
      teach:
        'PM 의 첫 일은 계획서예요. 왜 하는지, 끝났는지 잴 수 있는 숫자 목표, 하지 않을 것 (범위 밖), 누가 언제까지, 그리고 위험과 대응. 이 문서가 있어야 나중에 범위가 흔들려도 무엇을 뺄지 바로 정해요.',
      check: [{ doc: { file: 'docs/plan.md', kind: 'plan' } }],
      solve: [
        { sh: 'cat SPEC.md' },
        { write: { file: 'docs/plan.md', text: PLAN_DONE } },
        { sh: 'doccheck docs/plan.md' },
      ],
    },
    {
      label: '카드 다섯 장을 그 일을 잘하는 사람에게 맡기기',
      hint: 'board → board assign M-1 윤성호 → board assign M-2 박지훈 → board assign M-3 김하늘 → board assign M-4 오태식 → board assign M-5 이서준',
      gui: '팀 보드 앱 → 카드마다 "맡기기" 에서 사람 고르기',
      teach:
        '카드는 그 일을 가장 잘하는 사람에게 맡겨요. SPEC 의 팀 목록에서 각자 무엇을 하는 사람인지 보고 정해요. 잘 모르는 일을 맡기면 늦어지고, 그 사람도 힘들어요.',
      check: cards.map((c) => ({ card: { id: c.id, ownerIn: c.fit! } })),
      solve: [
        { sh: 'board' },
        { sh: 'board assign M-1 윤성호' },
        { sh: 'board assign M-2 박지훈' },
        { sh: 'board assign M-3 김하늘' },
        { sh: 'board assign M-4 오태식' },
        { sh: 'board assign M-5 이서준' },
      ],
      then: [
        {
          say: {
            from: 'ceo',
            text: '미안해요, 데모를 목요일로 당겨야 해요. 사람은 그대로고요. 금요일 아침 회의에서 쓰고 싶어서요.',
          },
        },
      ],
    },
    {
      label: '범위 조정: 데모가 당겨졌으니 우선순위가 가장 낮은 카드를 이번 스프린트에서 빼기',
      hint: 'SPEC 의 우선순위에서 "있으면 좋음" 카드 → board cut M-5',
      gui: '팀 보드 앱 → M-5 카드의 "이번 스프린트에서 빼기"',
      teach:
        '사람과 시간이 그대로인데 날짜가 당겨지면 범위를 줄여요. 필수 카드는 지키고 "있으면 좋음" 부터 빼요. 빼는 것도 PM 의 결정이에요. 계획서의 위험과 대응에 적어 둔 그대로 하면 돼요.',
      check: [{ cut: { card: 'M-5' } }, ...cards.slice(0, 4).map((c) => ({ card: { id: c.id, ownerIn: c.fit! } }))],
      solve: [{ sh: 'board cut M-5' }],
      then: [
        ...cards.slice(0, 4).map((c) => ({ open: { card: c.id } })),
        { say: { from: 'angel', text: 'PR 4개가 올라왔어요 (#31 ~ #34). PM 이 리뷰하고 승인해 주세요.' } },
      ],
    },
    {
      label: 'CI 가 통과한 PR (M-1 · M-3 · M-4) 을 보고 승인하기',
      hint: 'board review M-1 (바뀐 줄 · CI) → board approve M-1 → M-3 · M-4 도 같이',
      gui: '팀 보드 앱 → 리뷰 칸의 카드 → "리뷰 보기" → "승인"',
      teach:
        '리뷰는 바뀐 줄과 CI (자동 테스트) 결과를 같이 봐요. CI 가 통과했고 SPEC 대로면 승인해요. 승인하면 main 에 머지돼요. 하나씩, 바뀐 줄을 읽고 나서요.',
      check: ['M-1', 'M-3', 'M-4'].map((id) => ({ card: { id, state: 'done' as const } })),
      solve: ['M-1', 'M-3', 'M-4'].flatMap((id) => [{ sh: `board review ${id}` }, { sh: `board approve ${id}` }]),
    },
    {
      label: 'CI 가 실패한 PR (M-2) 은 변경 요청하고, 고쳐지면 승인하기',
      hint: 'board review M-2 (CI 실패) → 직접 확인해 보려면 git switch feature/M-2-vote → python3 test_vote.py → git switch main → board request M-2 "test_vote.py 가 실패해요" → board review M-2 → board approve M-2',
      gui: '팀 보드 앱 → M-2 "리뷰 보기" → "변경 요청" → 다시 "리뷰 보기" (CI 통과) → "승인"',
      teach:
        'CI 가 빨간 PR 은 아무리 급해도 승인하지 않아요. main 이 깨지면 팀 전체가 멈춰요. 어디가 틀렸는지 같이 적어 변경 요청을 남기면, 작성자가 고쳐서 다시 올려요. 사람을 탓하지 말고 무엇이 깨졌는지만 말해요.',
      check: [
        { card: { id: 'M-2', state: 'done' } },
        { gitHas: { ref: 'main', file: 'vote.py', contains: ['!= member'] } },
      ],
      solve: [
        { sh: 'board review M-2' },
        { sh: 'board approve M-2' },
        { sh: 'board request M-2 "test_vote.py 가 실패해요. 두 번 투표가 막히는지 봐 주세요"' },
        { sh: 'board review M-2' },
        { sh: 'board approve M-2' },
      ],
    },
    {
      label: 'main 에서 통합 테스트로 네 카드가 맞물리는지 확인',
      hint: 'git switch main → git log --oneline → python3 test_integration.py',
      gui: '소스 제어 앱 → main → 터미널 앱에서 python3 test_integration.py',
      teach: 'PM 도 main 이 실제로 동작하는지 직접 확인해요. 데모에서 "다 됐어요" 라고 말하기 전에요.',
      check: [{ pythonPass: 'test_integration.py' }],
      solve: [{ sh: 'git switch main' }, { sh: 'python3 test_integration.py' }],
    },
    {
      label: '주간 보고 docs/weekly.md 를 채워 doccheck 통과 (뺀 카드 M-5 와 그 이유 포함)',
      hint: 'code docs/weekly.md (한 일 · 다음 주 할 일 · 숫자 지표 · 이슈) → 뺀 카드 M-5 를 꼭 적기 → doccheck docs/weekly.md',
      gui: `문서 작업실 → 열기에 ${DIR}/docs/weekly.md → 채우기 → "검토 받기"`,
      teach:
        '주간 보고는 대표님이 한눈에 보는 문서예요. 한 일, 다음 주 할 일, 숫자, 그리고 막힌 것. 뺀 카드는 숨기지 말고 왜 뺐는지와 언제 할지를 적어요. 나쁜 소식일수록 빨리 알려요.',
      check: [{ doc: { file: 'docs/weekly.md', kind: 'weekly', contains: ['M-5'] } }],
      solve: [{ write: { file: 'docs/weekly.md', text: WEEKLY_DONE } }, { sh: 'doccheck docs/weekly.md' }],
    },
    {
      label: '대표님 앞에서 데모 (질문 3개)',
      hint: '포털의 팀 프로젝트 카드 → "데모 시작"',
      gui: '포털의 팀 프로젝트 카드 → "데모 시작"',
      teach:
        'PM 데모는 기능보다 결정을 설명하는 자리예요. 왜 그 사람에게 맡겼고, 왜 그 카드를 뺐고, 왜 그 PR 을 막았는지요.',
      check: [{ demo: true }],
      solve: [{ demo: true }],
    },
  ],
  demo: [
    {
      q: '데모가 하루 당겨졌을 때 왜 M-5 를 뺐죠?',
      options: [
        '우선순위가 "있으면 좋음" 이라서요. 필수 네 장은 지키고 다음 스프린트로 미뤘어요',
        '이서준 님이 인턴이라서요',
        '그냥 제일 마지막 카드라서요',
      ],
      answer: 0,
      why: '범위를 줄일 때는 사람이 아니라 우선순위로 정해요. 계획서에 미리 적어 두면 그때 다투지 않아요.',
    },
    {
      q: '박지훈 님 PR 은 급했는데 왜 바로 승인하지 않았어요?',
      options: [
        '박지훈 님이 실수가 잦아서요',
        'CI 가 실패해서요. 깨진 코드가 main 에 들어가면 팀 전체가 멈춰요',
        '리뷰는 원래 하루 기다려야 해서요',
      ],
      answer: 1,
      why: 'main 보호 규칙은 급할 때를 위해 있어요. 빨간 CI 는 변경 요청, 고쳐지면 승인.',
    },
    {
      q: '카드를 맡길 때 가장 먼저 본 건요?',
      options: ['누가 가장 한가한지', '직급이 누가 높은지', '그 일을 가장 잘하는 사람이 누구인지'],
      answer: 2,
      why: '일과 사람의 기술을 맞추면 빠르고 품질도 좋아요. 한가한 사람에게 모르는 일을 주면 둘 다 늦어요.',
    },
  ],
  prize: 3_000_000,
  done: '목요일 점심부터 바로 썼어요. 계획서에 위험을 미리 적어 둔 덕에 범위를 줄일 때도 흔들리지 않았고, 빨간 PR 도 잘 막았어요. 다음 스프린트 M-5 도 부탁해요.',
}
