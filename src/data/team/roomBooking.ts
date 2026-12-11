import { standupStep } from './common'
import type { TeamProject } from './types'

/**
 * The first team project (TP-1, 교육 프로젝트): a meeting-room booking service. The player is the
 * backend developer (card T-2); 윤성호 designs the tables, 김하늘 writes the usage report, 최유나
 * the deploy scripts. 김하늘's PR touches the same lines of app.py as the player's, so catching up
 * with main means resolving a real conflict. Every step has a terminal hint and an app hint.
 */
export const REPO = 'room-booking'
const DIR = `~/team/${REPO}`
export const MY_BRANCH = 'feature/T-2-booking'

const SPEC = `# 회의실 예약 서비스 (팀 프로젝트)

대표님 지시: "회의실 잡느라 메신저로 서로 묻는 일을 없애 주세요. 금요일에 데모 봅시다."

## 예약 규칙
- 시간은 분 단위 정수예요 (9시 = 540, 18시 = 1080).
- 예약은 [시작, 끝) 이에요. 끝 시각과 다음 예약의 시작이 같으면 겹치지 않아요.
- 09:00 ~ 18:00 안에서만, 시작 < 끝.
- 같은 방에서 겹치는 예약은 안 돼요. 다른 방은 괜찮아요.

## 카드 (팀 보드: board 명령 또는 팀 보드 앱)
- T-1 DB 표 설계 (schema.sql) · 윤성호
- T-2 예약 규칙 (booking.py) · 백엔드 · 담당자 없음
- T-3 이용률 리포트 (report.py) · 김하늘
- T-4 배포 스크립트 (deploy/) · 최유나

## 팀 규칙
- main 에는 바로 push 하지 않아요: feature/<카드>-<이름> 브랜치 → push → PR → 리뷰 → 머지.
- 커밋 메시지는 feat: · fix: · docs: 로 시작해요.
- 내 PR 보다 먼저 머지된 코드와 겹치면, main 을 내 브랜치에 머지해서 내가 풀어요.
- 운영 배포 전에 스테이징에 먼저 올려 확인해요.
`

const README = `# room-booking

회의실 예약 서비스. 요구사항과 팀 규칙은 SPEC.md 에 있어요.

- 예약 규칙 테스트: python3 test_booking.py
- 통합 테스트 (모든 카드가 main 에 모이면 통과): python3 test_integration.py
`

export const APP = `"""회의실 예약 서비스의 주소 표. 팀 모두가 같이 고치는 파일이에요."""

ROUTES = {
    "/health": "health",
}

if __name__ == "__main__":
    for path, handler in ROUTES.items():
        print(path, "->", handler)
`
const HEALTH = '    "/health": "health",\n'
const BOOK = '    "/book": "booking.can_book",\n'
const REPORT = '    "/report": "report.usage",\n'
export const APP_MINE = APP.replace(HEALTH, HEALTH + BOOK)
const APP_REPORT = APP.replace(HEALTH, HEALTH + REPORT)
export const APP_BOTH = APP.replace(HEALTH, HEALTH + BOOK + REPORT)

const OVERLAP_TODO = '    # TODO: 두 시간이 겹치는지\n    return False\n'
const OVERLAP_DONE = '    return a_start < b_end and b_start < a_end\n'
const CAN_TODO = '    # TODO: 영업 시간 · 시작 < 끝 · 같은 방 겹침\n    return True\n'
const CAN_DONE = `    if start >= end or start < OPEN or end > CLOSE:
        return False
    for r, s, e in bookings:
        if r == room and overlaps(start, end, s, e):
            return False
    return True
`

export const BOOKING = `"""예약 규칙 (T-2 · 백엔드). 시간은 분 단위 정수예요 (9시 = 540)."""

OPEN = 9 * 60
CLOSE = 18 * 60


def overlaps(a_start, a_end, b_start, b_end):
    """두 시간 [시작, 끝) 이 겹치면 True. 끝 = 다음 시작이면 겹치지 않아요."""
${OVERLAP_TODO}

def can_book(bookings, room, start, end):
    """bookings: [(방, 시작, 끝), ...]. 영업 시간 안이고, 같은 방의 다른 예약과 안 겹치면 True."""
${CAN_TODO}`

const TEST_BOOKING = `"""booking.py 테스트. 실행: python3 test_booking.py (테스트는 고치지 마세요)"""
from booking import can_book, overlaps

assert overlaps(600, 660, 630, 690), '10:00~11:00 과 10:30~11:30 은 겹쳐요'
assert not overlaps(600, 660, 660, 720), '끝 = 다음 시작이면 안 겹쳐요'
assert not overlaps(600, 660, 700, 720)
assert overlaps(600, 720, 630, 660), '안에 들어가도 겹쳐요'

booked = [('A101', 600, 660)]
assert can_book(booked, 'A101', 660, 720), '바로 뒤는 돼요'
assert not can_book(booked, 'A101', 630, 690), '같은 방에서 겹쳐요'
assert can_book(booked, 'A102', 630, 690), '다른 방은 괜찮아요'
assert not can_book([], 'A101', 480, 540), '9시 전은 안 돼요'
assert not can_book([], 'A101', 1050, 1110), '18시를 넘으면 안 돼요'
assert not can_book([], 'A101', 700, 700), '시작 < 끝'
print('OK — booking')
`

const TEST_INTEGRATION = `"""통합 테스트: 모든 카드가 main 에 모이면 통과해요. 실행: python3 test_integration.py"""
from app import ROUTES

assert "/book" in ROUTES, 'T-2 (예약) 가 아직 여기 없어요'
assert "/report" in ROUTES, 'T-3 (리포트) 가 아직 여기 없어요'

from booking import can_book
from report import usage

booked = [('A101', 600, 660)]
assert not can_book(booked, 'A101', 630, 690)
if can_book(booked, 'A101', 660, 720):
    booked.append(('A101', 660, 720))
assert usage(booked) == {'A101': 120}, '예약 2개 = 120분'
print('OK — 통합 테스트')
`

const SCHEMA = `-- T-1 · DB 표 설계 (윤성호)
CREATE TABLE rooms (
  id    TEXT PRIMARY KEY,   -- A101
  name  TEXT NOT NULL,
  seats INT  NOT NULL
);

CREATE TABLE bookings (
  id        SERIAL PRIMARY KEY,
  room_id   TEXT NOT NULL REFERENCES rooms(id),
  start_min INT  NOT NULL,
  end_min   INT  NOT NULL,
  booked_by TEXT NOT NULL,
  CHECK (start_min < end_min)
);
`

const REPORT_PY = `"""이용률 리포트 (T-3 · 데이터). 방마다 예약된 시간(분)을 더해요."""


def usage(bookings):
    total = {}
    for room, start, end in bookings:
        total[room] = total.get(room, 0) + (end - start)
    return dict(sorted(total.items()))
`

const deploy = (
  target: string,
  name: string,
  check: string,
) => `# ${name} 배포 (T-4 · 최유나). 저장소 폴더의 main 에서: bash deploy/${target}.sh
${check}python3 test_integration.py
mkdir -p ${target === 'staging' ? '/srv/staging' : '/srv'}/room-booking
cp app.py ${target === 'staging' ? '/srv/staging' : '/srv'}/room-booking/app.py
cp booking.py ${target === 'staging' ? '/srv/staging' : '/srv'}/room-booking/booking.py
cp report.py ${target === 'staging' ? '/srv/staging' : '/srv'}/room-booking/report.py
echo "${target} ok" > ${target === 'staging' ? '/srv/staging' : '/srv'}/room-booking/DEPLOYED
echo "${name} 배포 끝"
`
const STAGING = deploy('staging', '스테이징', '')
const PROD = deploy('prod', '운영', 'cat /srv/staging/room-booking/DEPLOYED\n')

export const roomBooking: TeamProject = {
  id: 'room-booking',
  title: '회의실 예약 서비스',
  rank: 'junior',
  from: 'ceo',
  mentor: 'angel',
  brief:
    '회의실 잡느라 메신저로 서로 묻는 일, 이제 그만하고 싶어요. 회의실 예약 서비스를 만들어 주세요. 윤성호 책임 (DB) · 김하늘 님 (리포트) · 최유나 선임 (배포) 과 한 팀이고, 예약 규칙 (백엔드) 카드를 맡아 줄 사람이 필요해요. 금요일에 제 앞에서 데모해요.',
  repo: REPO,
  files: {
    'SPEC.md': SPEC,
    'README.md': README,
    'app.py': APP,
    'booking.py': BOOKING,
    'test_booking.py': TEST_BOOKING,
    'test_integration.py': TEST_INTEGRATION,
    '.gitignore': '__pycache__/\n',
  },
  cards: [
    {
      id: 'T-1',
      title: 'DB 표 설계',
      role: 'DB',
      owner: 'sungho',
      state: 'review',
      branch: 'feature/T-1-schema',
      pr: 11,
    },
    {
      id: 'T-2',
      title: '예약 규칙 (booking.py)',
      role: '백엔드',
      owner: null,
      state: 'todo',
      branch: MY_BRANCH,
      pr: 14,
    },
    {
      id: 'T-3',
      title: '이용률 리포트 (report.py)',
      role: '데이터',
      owner: 'haneul',
      state: 'doing',
      branch: 'feature/T-3-report',
      pr: 12,
    },
    {
      id: 'T-4',
      title: '배포 스크립트 (deploy/)',
      role: '배포',
      owner: 'yuna',
      state: 'doing',
      branch: 'feature/T-4-deploy',
      pr: 13,
    },
  ],
  branches: [
    {
      card: 'T-1',
      by: 'sungho',
      commits: [{ message: 'feat: T-1 rooms · bookings 표', files: { 'schema.sql': SCHEMA } }],
    },
    {
      card: 'T-3',
      by: 'haneul',
      commits: [
        { message: 'feat: T-3 방별 이용 시간 리포트', files: { 'report.py': REPORT_PY } },
        { message: 'feat: T-3 /report 주소 등록', files: { 'app.py': APP_REPORT } },
      ],
    },
    {
      card: 'T-4',
      by: 'yuna',
      commits: [
        {
          message: 'feat: T-4 스테이징 · 운영 배포 스크립트',
          files: { 'deploy/staging.sh': STAGING, 'deploy/prod.sh': PROD },
        },
      ],
    },
  ],
  mine: 'T-2',
  steps: [
    {
      label: '요구사항 (SPEC.md) 을 읽고, 팀 보드에서 T-2 카드를 내 것으로 가져오기',
      hint: `cd ${DIR} → cat SPEC.md → board (카드 보기) → board take T-2`,
      gui: '팀 보드 앱 → T-2 카드의 "내가 할게요" (SPEC.md 는 보드 위의 "요구사항 보기")',
      teach:
        '팀 프로젝트는 회사 일 그대로예요. 먼저 요구사항 문서를 읽고, 팀 보드 (회사에선 Jira 같은 이슈 트래커) 에서 할 카드를 골라 담당자를 나로 바꿔요. 그래야 다른 사람이 같은 일을 두 번 하지 않아요.',
      check: [{ card: { id: 'T-2', owner: 'me', state: 'doing' } }],
      solve: [{ sh: 'cat SPEC.md' }, { sh: 'board' }, { sh: 'board take T-2' }],
    },
    standupStep('T-2'),
    {
      label: `팀 규칙대로 카드 브랜치 ${MY_BRANCH} 만들기`,
      hint: `git switch -c ${MY_BRANCH}`,
      gui: `소스 제어 앱 → 저장소 탭에서 ${DIR} 열기 → 브랜치 탭 → 새 브랜치 이름 ${MY_BRANCH} → "만들고 이동"`,
      teach: `main 은 모두가 쓰는 줄기라 보호돼 있어요. 내 일은 카드 번호가 들어간 브랜치에서 해요: ${MY_BRANCH}. 이름만 봐도 어느 카드인지 알 수 있죠.`,
      check: [{ gitRef: { ref: MY_BRANCH } }],
      solve: [{ sh: `git switch -c ${MY_BRANCH}` }],
      then: [
        { merge: { card: 'T-1' } },
        {
          say: {
            from: 'sungho',
            text: 'T-1 (DB 표) PR 머지했어요. schema.sql 에 rooms · bookings 표가 있으니 시간 칸 이름 참고하세요.',
          },
        },
      ],
    },
    {
      label: 'booking.py 의 TODO 두 곳을 채워 python3 test_booking.py 통과',
      hint: 'code booking.py 로 열어 overlaps · can_book 을 채우고 저장 → python3 test_booking.py → OK — booking',
      gui: '코드 앱 위 칸에 booking.py → 고치고 저장 → 터미널 앱에서 python3 test_booking.py',
      teach:
        '이제 내 역할 코드예요. 테스트가 요구사항이에요: 시작 < 끝, 9시 ~ 18시, 같은 방에서 [시작, 끝) 이 겹치면 안 돼요. 두 시간이 겹치는 조건은 "a 의 시작 < b 의 끝 그리고 b 의 시작 < a 의 끝" 이에요.',
      check: [{ pythonPass: 'test_booking.py' }],
      solve: [
        { edit: { file: 'booking.py', find: OVERLAP_TODO, replace: OVERLAP_DONE } },
        { edit: { file: 'booking.py', find: CAN_TODO, replace: CAN_DONE } },
        { sh: 'python3 test_booking.py' },
      ],
    },
    {
      label: 'app.py 의 ROUTES 에 "/book": "booking.can_book" 를 넣고, feat: 로 시작하는 메시지로 커밋',
      hint: 'code app.py 에서 "/health" 줄 아래에 "/book": "booking.can_book", 한 줄 → git add booking.py app.py → git commit -m "feat: T-2 예약 규칙"',
      gui: '코드 앱에서 app.py 고치고 저장 → 소스 제어 앱 변경 사항 탭 → 두 파일 스테이징 → 메시지 "feat: T-2 예약 규칙" → 커밋',
      teach:
        '기능을 다 만들면 주소 표 (app.py) 에 등록해요. 이 파일은 팀 모두가 같이 고치는 곳이라 나중에 겹칠 수 있어요. 커밋 메시지는 팀 규칙대로 feat: 로 시작해요.',
      check: [
        {
          gitHas: { ref: MY_BRANCH, file: 'app.py', contains: ['"/book": "booking.can_book"'] },
        },
        { gitHas: { ref: MY_BRANCH, file: 'booking.py', lacks: ['# TODO'] } },
        { gitRef: { ref: MY_BRANCH, contains: 'feat' } },
      ],
      solve: [
        { edit: { file: 'app.py', find: HEALTH, replace: HEALTH + BOOK } },
        { sh: 'git add booking.py app.py' },
        { sh: 'git commit -m "feat: T-2 예약 규칙과 /book 주소"' },
      ],
      then: [
        { merge: { card: 'T-3' } },
        {
          say: {
            from: 'haneul',
            text: 'T-3 (리포트) 머지했어요! app.py 에 /report 주소를 넣었는데, 같은 자리를 고치셨으면 겹칠 수도 있어요.',
          },
        },
      ],
    },
    {
      label: '브랜치를 push 하고 PR 열기',
      hint: `git push origin ${MY_BRANCH} → board pr T-2`,
      gui: '소스 제어 앱 브랜치 탭 → 내 브랜치 "push" → 팀 보드 앱 T-2 카드 → "PR 열기"',
      teach:
        '내 컴퓨터에만 있는 커밋은 팀이 못 봐요. push 해서 회사 저장소에 올리고, PR (풀 리퀘스트) 을 열어 "main 에 넣어 주세요" 하고 리뷰를 부탁해요.',
      check: [{ pushed: { branch: MY_BRANCH } }, { card: { id: 'T-2', state: 'review' } }],
      solve: [{ sh: `git push origin ${MY_BRANCH}` }, { sh: 'board pr T-2' }],
    },
    {
      label: 'main 을 내 브랜치에 머지해 app.py 충돌을 풀고 (두 주소 모두) 다시 push',
      hint: 'git merge main → app.py 의 <<<<<<< ======= >>>>>>> 를 지우고 /book · /report 두 줄 모두 남기기 → git add app.py → git commit → git push',
      gui: '소스 제어 앱 브랜치 탭 → main 의 "합치기" → 코드 앱에서 app.py 충돌 표시를 지우고 두 줄 남겨 저장 → 변경 사항 탭에서 스테이징 · 커밋 → 브랜치 탭 "push"',
      teach:
        'PR 에 "충돌" 이 떴어요. 김하늘 님 PR 이 먼저 머지되면서 app.py 의 같은 자리를 고쳤거든요. 회사에서는 늦게 온 사람이 main 을 자기 브랜치에 받아서 풀어요. 둘 중 하나를 지우는 게 아니라 두 주소를 모두 살려야 해요.',
      check: [
        { upToDate: { branch: MY_BRANCH } },
        {
          gitHas: {
            ref: MY_BRANCH,
            file: 'app.py',
            contains: ['"/book": "booking.can_book"', '"/report": "report.usage"'],
            lacks: ['<<<<<<<', '=======', '>>>>>>>'],
          },
        },
        { pushed: { branch: MY_BRANCH } },
      ],
      solve: [
        { sh: 'git merge main' },
        { write: { file: 'app.py', text: APP_BOTH } },
        { sh: 'git add app.py' },
        { sh: 'git commit -m "merge: main (T-3) 을 받아 app.py 충돌 해결"' },
        { sh: `git push origin ${MY_BRANCH}` },
      ],
    },
    {
      label: '리뷰 승인을 받고 PR 머지',
      hint: 'board merge T-2 (충돌이 없고 push 가 최신이면 한결 팀장이 승인하고 머지돼요)',
      gui: '팀 보드 앱 T-2 카드 → "머지"',
      teach:
        '충돌이 없어졌으니 리뷰를 다시 봐 달라고 하면 돼요. 회사에서는 승인 1명 이상 + 테스트 통과여야 머지 버튼이 켜져요.',
      check: [
        { card: { id: 'T-2', state: 'done' } },
        { gitHas: { ref: 'main', file: 'app.py', contains: ['"/book"', '"/report"'] } },
      ],
      solve: [{ sh: 'board merge T-2' }],
      then: [
        { merge: { card: 'T-4' } },
        {
          say: {
            from: 'yuna',
            text: 'T-4 (배포 스크립트) 도 방금 머지했어요. main 으로 가서 통합 테스트 돌리고, deploy/staging.sh 부터 써 주세요.',
          },
        },
      ],
    },
    {
      label: 'main 으로 가서 통합 테스트 통과 (모든 카드가 모였는지)',
      hint: 'git switch main → python3 test_integration.py → OK — 통합 테스트',
      gui: '소스 제어 앱 브랜치 탭 → main "이동" → 터미널 앱에서 python3 test_integration.py',
      teach:
        '내 테스트만 통과해선 안 돼요. 모두의 코드가 합쳐진 main 에서 통합 테스트를 돌려야 서로 맞물리는지 알 수 있어요.',
      check: [{ pythonPass: 'test_integration.py' }, { file: 'deploy/staging.sh', contains: 'staging' }],
      solve: [{ sh: 'git switch main' }, { sh: 'python3 test_integration.py' }],
    },
    {
      label: '스테이징에 먼저 배포하고 확인',
      hint: 'bash deploy/staging.sh → cat /srv/staging/room-booking/DEPLOYED',
      gui: '서버 관리 앱 파일 탭 (또는 터미널 앱 폴더 패널) 에서 deploy 폴더 → staging.sh 실행',
      teach:
        '운영에 바로 올리지 않아요. 운영과 똑같이 생긴 스테이징 서버에 먼저 올려서 확인해요. 스크립트를 열어 보면 테스트 → 폴더 만들기 → 파일 복사 순서예요.',
      check: [{ path: { file: '/srv/staging/room-booking/app.py', contains: '"/book"' } }],
      solve: [{ sh: 'bash deploy/staging.sh' }, { sh: 'cat /srv/staging/room-booking/DEPLOYED' }],
    },
    {
      label: '운영에 배포',
      hint: 'bash deploy/prod.sh → ls /srv/room-booking',
      gui: '서버 관리 앱 파일 탭에서 deploy/prod.sh 실행',
      teach: '스테이징이 괜찮으니 운영으로 가요. prod.sh 는 스테이징에 올라간 적이 있는지부터 확인해요.',
      check: [
        { path: { file: '/srv/room-booking/app.py', contains: '"/report"' } },
        { path: { file: '/srv/room-booking/booking.py', contains: 'def can_book' } },
      ],
      solve: [{ sh: 'bash deploy/prod.sh' }, { sh: 'ls /srv/room-booking' }],
    },
    {
      label: '대표님 앞에서 데모 (질문 3개)',
      hint: '포털의 팀 프로젝트 카드 → "데모 시작"',
      gui: '포털의 팀 프로젝트 카드 → "데모 시작"',
      teach: '마지막은 데모예요. 대표님이 "왜 그렇게 했는지" 를 물어볼 거예요. 오늘 한 순서를 떠올리면 돼요.',
      check: [{ demo: true }],
      solve: [{ demo: true }],
    },
  ],
  demo: [
    {
      q: '왜 main 에 바로 push 하지 않고 브랜치와 PR 로 올렸죠?',
      options: [
        '리뷰를 받고 테스트가 통과한 코드만 main 에 들어가게 하려고요',
        'main 에 push 하면 속도가 느려서요',
        '브랜치가 많을수록 일을 많이 한 것처럼 보여서요',
      ],
      answer: 0,
      why: 'main 은 모두가 쓰는 줄기라, 다른 사람 눈과 테스트를 거친 코드만 들어가게 보호해요.',
    },
    {
      q: 'PR 에 충돌이 났을 때 어떻게 했나요?',
      options: [
        '먼저 머지된 김하늘 님 코드를 지우고 제 것만 남겼어요',
        'main 을 제 브랜치에 머지해서, 두 주소를 모두 살려 제가 풀었어요',
        '충돌이 없어질 때까지 기다렸어요',
      ],
      answer: 1,
      why: '늦게 온 쪽이 main 을 받아서 풀어요. 남의 코드를 지우는 게 아니라 둘 다 살리는 게 해결이에요.',
    },
    {
      q: '운영에 올리기 전에 스테이징에 먼저 올린 이유는요?',
      options: [
        '운영과 같은 환경에서 문제가 없는지 먼저 확인하려고요',
        '스테이징이 더 빨라서요',
        '운영 서버 비밀번호를 몰라서요',
      ],
      answer: 0,
      why: '손님이 쓰는 운영에서 처음 터지지 않게, 똑같이 생긴 곳에서 먼저 확인해요.',
    },
  ],
  prize: 1_500_000,
  done: '좋아요, 다음 주부터 바로 씁시다. 카드 나누고, 브랜치 · PR · 충돌 · 스테이징 · 운영까지 팀이 일하는 순서 그대로였어요. 다음 프로젝트는 힌트 없이 맡겨 볼게요.',
}
