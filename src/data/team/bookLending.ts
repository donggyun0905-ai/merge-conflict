import { staffById } from '../staff'
import { standupStep } from './common'
import type { TeamBug, TeamBranch, TeamCard, TeamCheck, TeamProject, TeamRole, TeamSolve, TeamStep } from './types'

/**
 * The second team project (TP-2): a book-lending service for the company library. The player
 * picks a role (DB · 백엔드 · 데이터 · 인프라); the coworker who had that card helps elsewhere and
 * the other three do theirs. Every card adds a line to CHANGELOG.md under the sprint's heading,
 * so whoever merges second meets a conflict there: the everyday conflict of a shared file.
 * Hints are folded on this one (it is not the 교육 프로젝트).
 */
export const REPO = 'book-lending'
const DIR = `~/team/${REPO}`
const HEAD = '## 0.1.0 (이번 스프린트)\n'
const CHANGELOG = `# 변경 기록\n\n${HEAD}`
const withLines = (...lines: string[]) => CHANGELOG.replace(HEAD, HEAD + lines.map((l) => `${l}\n`).join(''))

const SPEC = `# 사내 도서 대여 서비스 (팀 프로젝트 2)

대표님 지시: "3층 책장 책이 자꾸 사라져요. 누가 빌렸는지, 언제 돌려주는지 보이게 해 주세요."

## 규칙
- 날짜는 정수예요 (스프린트 1일 = 1).
- 빌린 날 + 14일이 반납일이에요.
- 한 사람이 아직 안 돌려준 책은 3권까지. 반납일이 지난 책이 있으면 더 못 빌려요.
- 인기 도서: 대여 횟수가 많은 순, 같으면 제목 가나다순으로 3권.

## 카드
- L-1 DB 표 설계 (schema.sql) · DB
- L-2 대여 규칙 (lending.py) · 백엔드
- L-3 인기 도서 리포트 (report.py) · 데이터
- L-4 배포 스크립트 (deploy/) · 인프라

## 팀 규칙
- feature/<카드>-<이름> 브랜치 → push → PR → 리뷰 → 머지. 커밋은 feat: · fix: · docs:.
- 코드 전에 설계: 카드마다 docs/ 에 그림이 있어요 (L-1 erd.dbml · L-2 borrow.mmd · L-3 report.mmd · L-4 deploy.mmd).
- 카드가 끝나면 CHANGELOG.md 의 "0.1.0" 아래에 한 줄을 써요.
- 테스트 파일은 고치지 않아요. 통합 테스트는 모든 카드가 main 에 모이면 통과해요.
`

// ── L-1 DB ──
const SCHEMA_LOANS_TODO =
  '-- TODO: lend_loans 표 (id 정수 PK · book_id 는 lend_books(id) 참조 · member · out_day · due_day · back_day 는 비어 있어도 됨)\n'
const SCHEMA_VIEW_TODO = '-- TODO: 아직 반납 안 된 대여만 보여 주는 뷰 lend_open\n'
const SCHEMA_LOANS = `CREATE TABLE lend_loans (
  id       INT PRIMARY KEY,
  book_id  TEXT NOT NULL REFERENCES lend_books(id),
  member   TEXT NOT NULL,
  out_day  INT NOT NULL,
  due_day  INT NOT NULL,
  back_day INT
);
`
const SCHEMA_VIEW = `CREATE VIEW lend_open AS
  SELECT * FROM lend_loans WHERE back_day IS NULL;
`
const SCHEMA_HEAD = `-- L-1 · DB 표 설계. DB 클라이언트에서 이 파일을 실행하고, 그다음 seed.sql 을 실행해요.
CREATE TABLE lend_books (
  id    TEXT PRIMARY KEY,
  title TEXT NOT NULL
);

`
const SCHEMA = `${SCHEMA_HEAD}${SCHEMA_LOANS_TODO}\n${SCHEMA_VIEW_TODO}`
const SCHEMA_DONE = `${SCHEMA_HEAD}${SCHEMA_LOANS}\n${SCHEMA_VIEW}`
const SEED = `-- 테스트 데이터. schema.sql 다음에 실행해요.
INSERT INTO lend_books VALUES ('B1', '데이터 중심 애플리케이션 설계'), ('B2', '리팩터링'), ('B3', '클린 코드');
INSERT INTO lend_loans VALUES
  (1, 'B1', '박지훈', 1, 15, 9),
  (2, 'B2', '최유나', 2, 16, NULL),
  (3, 'B1', '김하늘', 10, 24, NULL),
  (4, 'B3', '박지훈', 11, 25, NULL);
`
export const DROP_SQL =
  'DROP VIEW IF EXISTS lend_open; DROP TABLE IF EXISTS lend_loans; DROP TABLE IF EXISTS lend_books;'

// ── L-2 백엔드 ──
const DUE_TODO = '    # TODO: 빌린 날 + 14일\n    return out_day\n'
const DUE_DONE = '    return out_day + DAYS\n'
const CAN_TODO = '    # TODO: 안 돌려준 책 3권 · 연체\n    return True\n'
const CAN_DONE = `    mine = [l for l in loans if l['member'] == member and l['back_day'] is None]
    if len(mine) >= MAX_LOANS:
        return False
    return not any(l['due_day'] < today for l in mine)
`
const LENDING_HEAD = `"""대여 규칙 (L-2 · 백엔드). 날짜는 정수예요 (스프린트 1일 = 1)."""

MAX_LOANS = 3
DAYS = 14


def due_day(out_day):
    """빌린 날 + 14일."""
`
const LENDING_MID = `

def can_borrow(loans, member, today):
    """loans: [{'member', 'due_day', 'back_day'}, ...]. 안 돌려준 책이 3권이거나 연체가 있으면 False."""
`
const LENDING = LENDING_HEAD + DUE_TODO + LENDING_MID + CAN_TODO
const LENDING_DONE = LENDING_HEAD + DUE_DONE + LENDING_MID + CAN_DONE
const TEST_LENDING = `"""lending.py 테스트. 실행: python3 test_lending.py (고치지 마세요)"""
from lending import can_borrow, due_day

assert due_day(1) == 15, '빌린 날 + 14일'
loan = lambda m, due, back=None: {'member': m, 'due_day': due, 'back_day': back}
assert can_borrow([], '나', 1)
assert can_borrow([loan('나', 20), loan('나', 20)], '나', 5), '2권은 괜찮아요'
assert not can_borrow([loan('나', 20)] * 3, '나', 5), '3권이면 안 돼요'
assert can_borrow([loan('나', 20, back=4)] * 3, '나', 5), '돌려준 책은 세지 않아요'
assert not can_borrow([loan('나', 4)], '나', 5), '반납일이 지났으면 안 돼요'
assert can_borrow([loan('남', 4)], '나', 5), '다른 사람 연체는 상관없어요'
print('OK — lending')
`

// ── L-3 데이터 ──
const POPULAR_TODO = '    # TODO: 횟수 많은 순, 같으면 제목 가나다순\n    return []\n'
const POPULAR_DONE = `    count = {}
    for r in rows:
        count[r['title']] = count.get(r['title'], 0) + 1
    return sorted(count, key=lambda t: (-count[t], t))[:n]
`
const REPORT_HEAD = `"""인기 도서 리포트 (L-3 · 데이터). 실행: python3 report.py (loans.csv 를 읽어요)"""
import csv


def popular(rows, n=3):
    """대여 횟수가 많은 책 제목 n개. 횟수가 같으면 제목 가나다순."""
`
const REPORT_MAIN = `

if __name__ == "__main__":
    with open("loans.csv", encoding="utf-8") as f:
        for title in popular(list(csv.DictReader(f))):
            print(title)
`
const REPORT = REPORT_HEAD + POPULAR_TODO + REPORT_MAIN
const REPORT_DONE = REPORT_HEAD + POPULAR_DONE + REPORT_MAIN
const LOANS_CSV = `book_id,title,member,out_day
B1,데이터 중심 애플리케이션 설계,박지훈,1
B2,리팩터링,최유나,2
B1,데이터 중심 애플리케이션 설계,김하늘,10
B3,클린 코드,박지훈,11
B2,리팩터링,윤성호,12
B4,객체지향의 사실과 오해,오태식,12
B1,데이터 중심 애플리케이션 설계,서지윤,13
`
export const POPULAR = ['데이터 중심 애플리케이션 설계', '리팩터링', '객체지향의 사실과 오해']
const TEST_REPORT = `"""report.py 테스트. 실행: python3 test_report.py (고치지 마세요)"""
from report import popular

r = lambda t: {'title': t}
assert popular([r('나'), r('가'), r('나'), r('다')]) == ['나', '가', '다'], '많은 순, 같으면 가나다순'
assert popular([r('a')] * 5 + [r('b')], n=1) == ['a']
assert popular([]) == []
print('OK — report')
`

// ── L-4 인프라 ──
const files3 = ['lending.py', 'report.py', 'schema.sql']
const STAGING_TODO =
  '# TODO: lending.py · report.py · schema.sql 를 /srv/staging/book-lending/ 로 복사\n# TODO: 마지막에 /srv/staging/book-lending/DEPLOYED 에 "staging ok" 쓰기\n'
const STAGING_DONE =
  files3.map((f) => `cp ${f} /srv/staging/book-lending/${f}`).join('\n') +
  '\necho "staging ok" > /srv/staging/book-lending/DEPLOYED\n'
const STAGING_HEAD = `# 스테이징 배포 (L-4 · 인프라). main 에서: bash deploy/staging.sh
python3 test_integration.py
mkdir -p /srv/staging/book-lending
`
const PROD_CHECK_TODO = '# TODO: 맨 먼저 cat /srv/staging/book-lending/DEPLOYED 로 스테이징을 거쳤는지 확인\n'
const PROD_CHECK = 'cat /srv/staging/book-lending/DEPLOYED\n'
const PROD_COPY_TODO = '# TODO: 세 파일을 /srv/book-lending/ 로 복사하고, DEPLOYED 에 "prod ok" 쓰기\n'
const PROD_COPY =
  files3.map((f) => `cp ${f} /srv/book-lending/${f}`).join('\n') + '\necho "prod ok" > /srv/book-lending/DEPLOYED\n'
const PROD_HEAD = '# 운영 배포 (L-4 · 인프라). 스테이징을 거친 뒤에만: bash deploy/prod.sh\n'
const PROD_MID = 'mkdir -p /srv/book-lending\n'
const STAGING = STAGING_HEAD + STAGING_TODO
const STAGING_FULL = STAGING_HEAD + STAGING_DONE
const PROD = PROD_HEAD + PROD_CHECK_TODO + PROD_MID + PROD_COPY_TODO
const PROD_FULL = PROD_HEAD + PROD_CHECK + PROD_MID + PROD_COPY
const TEST_DEPLOY = `"""배포 스크립트 검사 (L-4). 실행: python3 test_deploy.py (고치지 마세요)"""


def lines(path):
    with open(path, encoding="utf-8") as f:
        return [l.strip() for l in f if l.strip() and not l.strip().startswith("#")]


s = lines("deploy/staging.sh")
p = lines("deploy/prod.sh")
for name in ["lending.py", "report.py", "schema.sql"]:
    assert any(l.startswith(f"cp {name} /srv/staging/book-lending") for l in s), f"staging.sh: {name} 복사"
    assert any(l.startswith(f"cp {name} /srv/book-lending") for l in p), f"prod.sh: {name} 복사"
assert s[-1] == 'echo "staging ok" > /srv/staging/book-lending/DEPLOYED', 'staging.sh 마지막 줄: DEPLOYED 쓰기'
assert p[0] == "cat /srv/staging/book-lending/DEPLOYED", 'prod.sh 첫 줄: 스테이징 확인'
assert p[-1] == 'echo "prod ok" > /srv/book-lending/DEPLOYED', 'prod.sh 마지막 줄: DEPLOYED 쓰기'
print("OK — deploy")
`

const TEST_INTEGRATION = `"""통합 테스트: 네 카드가 모두 main 에 모이면 통과해요. 실행: python3 test_integration.py"""
from lending import can_borrow, due_day
from report import popular

assert due_day(3) == 17, 'L-2 (대여 규칙) 가 없거나 틀려요'
assert not can_borrow([{'member': 'a', 'due_day': 1, 'back_day': None}], 'a', 2), 'L-2 연체'
assert popular([{'title': 'x'}, {'title': 'y'}, {'title': 'y'}]) == ['y', 'x'], 'L-3 (리포트) 가 없거나 틀려요'
with open('schema.sql', encoding='utf-8') as f:
    schema = f.read()
assert 'REFERENCES lend_books' in schema and 'CREATE VIEW lend_open' in schema, 'L-1 (DB 표) 가 없거나 틀려요'
with open('deploy/staging.sh', encoding='utf-8') as f:
    assert 'cp lending.py' in f.read(), 'L-4 (배포 스크립트) 가 없거나 틀려요'
print('OK — 통합 테스트')
`

// ── 설계 (TP-4): each role draws its part before coding, with the ERD 편집기 or the 문서 작업실 ──

const ERD_HEAD = `// L-1 설계: 도서 대여 ERD (DBML). ERD 편집기나 erd check 로 확인해요.
Table lend_books {
  id text [pk]
  title text [not null]
}
`
const ERD_TODO =
  '\n// TODO: lend_loans 표 (id · book_id · member · out_day · due_day · back_day) 와 lend_books 로 가는 관계 (Ref)\n'
const ERD_LOANS = `
Table lend_loans {
  id integer [pk]
  book_id text [not null]
  member text [not null]
  out_day integer [not null]
  due_day integer [not null]
  back_day integer
}

Ref: lend_loans.book_id > lend_books.id
`
const FLOW_TODO = '  %% TODO: 화살표로 잇기\n'
const flowFile = (title: string, dir: string, boxes: string) => `%% ${title}\nflowchart ${dir}\n${boxes}${FLOW_TODO}`
const BORROW_BOXES = `  A[대여 요청]
  B{안 돌려준 책 3권?}
  C{연체 있음?}
  OK[대여]
  NO[거절]
`
const BORROW_LINKS = `  A --> B
  B -->|예| NO
  B -->|아니요| C
  C -->|예| NO
  C -->|아니요| OK
`
const REPORT_BOXES = `  CSV[(loans.csv)]
  PY[report.py]
  TXT[popular.txt]
  DEMO([대표 데모])
`
const REPORT_LINKS = '  CSV --> PY --> TXT --> DEMO\n'
const DEPLOY_BOXES = `  M[main 에 머지]
  T[통합 테스트]
  S[staging 배포]
  P[prod 배포]
  X[멈추고 고치기]
`
const DEPLOY_LINKS = `  M --> T
  T -->|통과| S
  T -->|실패| X
  S --> P
`
const DESIGN_FILES = {
  'docs/erd.dbml': ERD_HEAD + ERD_TODO,
  'docs/borrow.mmd': flowFile('L-2 설계: 대여 규칙 흐름도', 'TD', BORROW_BOXES),
  'docs/report.mmd': flowFile('L-3 설계: 인기 도서 리포트 데이터 흐름', 'LR', REPORT_BOXES),
  'docs/deploy.mmd': flowFile('L-4 설계: 배포 흐름', 'TD', DEPLOY_BOXES),
}

/** A role's design step: fill the TODO of its drawing (a flowchart, made into a picture with mmdc). */
function flowStep(file: string, what: string, links: string, reach: [string, string][], teach: string): TeamStep {
  const svg = file.replace(/\.mmd$/, '.svg')
  return {
    label: `설계: ${file} 의 ${what} 을 화살표로 잇고, mmdc 로 그림 (${svg}) 만들기`,
    hint: `code ${file} 에서 TODO 자리에 화살표 (A --> B, 갈림길은 B -->|예| C) → mmdc -i ${file} -o ${svg}`,
    gui: `바탕화면 문서 작업실 → 다이어그램 탭 → 열기에 ${DIR}/${file} → 아래 "화살표 더하기" 로 잇기 → "그림 저장 (mmdc)"`,
    teach,
    check: [{ flow: { file, reaches: reach } }, { file: svg, contains: '<svg' }],
    solve: [{ edit: { file, find: FLOW_TODO, replace: links } }, { sh: `mmdc -i ${file} -o ${svg}` }],
  }
}

// ── PR review: what the reviewer asks to change (TP-3) ──

const SCHEMA_CHECK_FIND = '  back_day INT\n);'
const SCHEMA_CHECK = '  back_day INT,\n  CHECK (out_day < due_day)\n);'
const GUARD_FIND = "    mine = [l for l in loans if l['member'] == member"
const GUARD = '    if not member:\n        return False\n' + GUARD_FIND
export const TEST_LENDING_REVIEW = `from lending import can_borrow

assert not can_borrow([], '', 1), '이름 없는 사람은 빌릴 수 없어요'
assert can_borrow([], '나', 1)
print('OK — review')
`
const BLANK_FIND = '    for r in rows:\n        count['
const BLANK = "    for r in rows:\n        if not r['title'].strip():\n            continue\n        count["
export const TEST_REPORT_REVIEW = `from report import popular

r = lambda t: {'title': t}
assert popular([r(''), r(' '), r('a')]) == ['a'], '빈 제목은 세지 않아요'
print('OK — review')
`
const LS_FIND = 'echo "staging ok"'
const LS = 'ls /srv/staging/book-lending\necho "staging ok"'

// ── cards and roles ──

interface CardWork {
  card: TeamCard
  /** The coworker who does it when the player does not. */
  by: TeamCard['owner'] & string
  log: string
  /** The finished files (a coworker's branch, and what the player's work must reach). */
  done: Record<string, string>
  /** The player's steps for the card itself, between the branch and the CHANGELOG commit. */
  work: TeamStep[]
  /** Files the CHANGELOG commit adds. */
  add: string[]
  /** What the commit must hold. */
  committed: (branch: string) => TeamCheck[]
  /** The design before the code (TP-4): its file goes into the card's commit. */
  design: TeamStep
  /** The mistake in their hurried commit when they are the late one (TP-3b). */
  bug: TeamBug
  /** The change the reviewer (the coworker who would have had the card) asks for on the PR. */
  review: {
    text: string
    label: string
    hint: string
    gui: string
    check: (branch: string) => TeamCheck[]
    solve: TeamSolve[]
  }
}

const card = (id: string, title: string, role: string, branch: string, pr: number): TeamCard => ({
  id,
  title,
  role,
  owner: null,
  state: 'doing',
  branch,
  pr,
})

const WORK: CardWork[] = [
  {
    card: card('L-1', 'DB 표 설계 (schema.sql)', 'DB', 'feature/L-1-schema', 21),
    by: 'sungho',
    log: '- L-1 lend_books · lend_loans 표와 lend_open 뷰',
    done: { 'schema.sql': SCHEMA_DONE },
    work: [
      {
        label:
          'schema.sql 의 TODO 두 곳 (lend_loans 표 · lend_open 뷰) 을 채우고, DB 클라이언트에서 schema.sql → seed.sql 실행',
        hint: 'code schema.sql 로 채우기 (book_id 는 REFERENCES lend_books(id), 뷰는 WHERE back_day IS NULL) → 파일 내용을 DB 클라이언트에 붙여 실행 (터미널이면 psql -f schema.sql) → seed.sql 도 → SELECT * FROM lend_open',
        gui: 'DB 클라이언트 앱 → 쿼리 창에 schema.sql 내용 → 실행 → seed.sql 내용 → 실행 → 표 목록에서 lend_open 확인',
        teach:
          'DB 담당은 표를 설계하고 실제 DB 에 만들어 보는 사람이에요. 다른 표를 가리키는 칸은 REFERENCES 로 묶어야 없는 책을 빌리는 일이 막혀요. 뷰는 자주 쓰는 조회에 이름을 붙인 거예요.',
        check: [
          {
            sql: 'SELECT id, book_id, member FROM lend_open ORDER BY id',
            rows: [
              ['2', 'B2', '최유나'],
              ['3', 'B1', '김하늘'],
              ['4', 'B3', '박지훈'],
            ],
          },
          {
            sql: "SELECT count(*) FROM information_schema.table_constraints WHERE table_name = 'lend_loans' AND constraint_type = 'FOREIGN KEY'",
            rows: [['1']],
          },
        ],
        solve: [
          { edit: { file: 'schema.sql', find: SCHEMA_LOANS_TODO, replace: SCHEMA_LOANS } },
          { edit: { file: 'schema.sql', find: SCHEMA_VIEW_TODO, replace: SCHEMA_VIEW } },
          { sql: SCHEMA_DONE },
          { sql: SEED },
        ],
      },
    ],
    add: ['schema.sql', 'docs/erd.dbml'],
    committed: (b) => [
      { gitHas: { ref: b, file: 'schema.sql', contains: ['REFERENCES lend_books', 'CREATE VIEW lend_open'] } },
    ],
    design: {
      label: '설계: docs/erd.dbml 에 lend_loans 표와 lend_books 로 가는 관계를 그리고, erd check 로 오류 없음 확인',
      hint: 'code docs/erd.dbml 의 TODO 자리에 Table lend_loans { id integer [pk] · book_id text [not null] · … } 와 Ref: lend_loans.book_id > lend_books.id → erd check docs/erd.dbml',
      gui: `바탕화면 ERD 편집기 → 열기에 ${DIR}/docs/erd.dbml → 표 더하기 (lend_loans) · 열 더하기 → 관계 잇기 (book_id → lend_books.id) → 저장`,
      teach:
        '회사에서는 표를 만들기 전에 ERD 부터 그려서 팀이 같이 봐요. 백엔드는 이 그림을 보고 코드를 짜고, 데이터 담당은 어떤 표를 조인할지 알아요. 그림이 맞으면 SQL 은 그대로 옮기면 돼요 (erd sql 로 만들어 볼 수도 있어요).',
      check: [{ erd: { file: 'docs/erd.dbml', tables: ['lend_books', 'lend_loans'], refs: 1 } }],
      solve: [
        { edit: { file: 'docs/erd.dbml', find: ERD_TODO, replace: ERD_LOANS } },
        { sh: 'erd check docs/erd.dbml' },
      ],
    },
    bug: { file: 'schema.sql', find: 'REFERENCES lend_books(id)', replace: 'REFERENCES lend_book(id)' },
    review: {
      text: '반납일이 빌린 날보다 앞인 대여도 들어갈 수 있어요. lend_loans 에 CHECK (out_day < due_day) 를 걸어 주세요. schema.sql 에도, 지금 DB 에도요 (ALTER TABLE).',
      label: '리뷰 반영: lend_loans 에 CHECK (out_day < due_day) 를 schema.sql 과 DB 에 걸고, 커밋 · push',
      hint: 'code schema.sql 에서 back_day INT 뒤에 , CHECK (out_day < due_day) → DB 클라이언트 (또는 psql) 에서 ALTER TABLE lend_loans ADD CHECK (out_day < due_day) → git add schema.sql → git commit -m "fix: …" → git push',
      gui: '코드 앱에서 schema.sql 고치고 저장 → DB 클라이언트에서 ALTER TABLE 실행 → 소스 제어 앱에서 커밋 · push',
      check: (b) => [
        { gitHas: { ref: b, file: 'schema.sql', contains: ['CHECK (out_day < due_day)'] } },
        {
          sql: "SELECT count(*) FROM pg_constraint WHERE conrelid = 'lend_loans'::regclass AND contype = 'c'",
          rows: [['1']],
        },
        { pushed: { branch: b } },
      ],
      solve: [
        { edit: { file: 'schema.sql', find: SCHEMA_CHECK_FIND, replace: SCHEMA_CHECK } },
        { sql: 'ALTER TABLE lend_loans ADD CHECK (out_day < due_day)' },
        { sh: 'git add schema.sql' },
        { sh: 'git commit -m "fix: L-1 리뷰 반영 (반납일 CHECK)"' },
        { sh: 'git push origin feature/L-1-schema' },
      ],
    },
  },
  {
    card: card('L-2', '대여 규칙 (lending.py)', '백엔드', 'feature/L-2-lending', 22),
    by: 'park',
    log: '- L-2 대여 규칙 (14일 · 3권 · 연체)',
    done: { 'lending.py': LENDING_DONE },
    work: [
      {
        label: 'lending.py 의 TODO 두 곳을 채워 python3 test_lending.py 통과',
        hint: 'code lending.py → due_day 는 out_day + DAYS, can_borrow 는 안 돌려준 내 책만 골라 3권 · 연체 확인 → python3 test_lending.py',
        gui: '코드 앱에서 lending.py 고치고 저장 → 터미널 앱에서 python3 test_lending.py',
        teach:
          '백엔드는 규칙을 코드로 옮기는 사람이에요. "안 돌려준 내 책" 만 먼저 골라 두면 3권 확인과 연체 확인이 둘 다 쉬워져요.',
        check: [{ pythonPass: 'test_lending.py' }],
        solve: [
          { edit: { file: 'lending.py', find: DUE_TODO, replace: DUE_DONE } },
          { edit: { file: 'lending.py', find: CAN_TODO, replace: CAN_DONE } },
          { sh: 'python3 test_lending.py' },
        ],
      },
    ],
    add: ['lending.py', 'docs/borrow.mmd', 'docs/borrow.svg'],
    committed: (b) => [{ gitHas: { ref: b, file: 'lending.py', lacks: ['# TODO'] } }],
    design: flowStep(
      'docs/borrow.mmd',
      '대여 규칙 갈림길',
      BORROW_LINKS,
      [
        ['요청', '3권'],
        ['3권', '연체'],
        ['연체', '대여'],
        ['3권', '거절'],
      ],
      '코드를 짜기 전에 규칙을 흐름도로 그려 팀과 맞춰 봐요. 마름모 (갈림길) 하나가 코드의 if 하나예요. 그림이 맞으면 코드는 그림을 위에서부터 옮기면 돼요.',
    ),
    bug: { file: 'lending.py', find: '    return out_day + DAYS\n', replace: '    return out_day + DAYS - 1\n' },
    review: {
      text: "로그인 안 한 사람 (member 가 빈 문자열) 도 빌릴 수 있게 돼 있어요. 테스트를 붙여 드릴게요. test_lending_review.py 로 만들어서 통과시켜 주세요:\nfrom lending import can_borrow\nassert not can_borrow([], '', 1), '이름 없는 사람은 빌릴 수 없어요'\nassert can_borrow([], '나', 1)\nprint('OK — review')",
      label: '리뷰 반영: 리뷰어가 준 test_lending_review.py 를 만들고, 빈 이름을 막아 통과시킨 뒤 커밋 · push',
      hint: 'code test_lending_review.py 에 리뷰 코드 붙여 넣기 → python3 test_lending_review.py (실패) → can_borrow 맨 위에 if not member: return False → 다시 실행 → git add lending.py test_lending_review.py → git commit -m "fix: …" → git push',
      gui: '코드 앱에서 새 파일 test_lending_review.py 와 lending.py 저장 → 터미널 앱에서 테스트 → 소스 제어 앱에서 커밋 · push',
      check: (b) => [
        { pythonPass: 'test_lending_review.py' },
        { gitHas: { ref: b, file: 'test_lending_review.py', contains: ["can_borrow([], '', 1)"] } },
        { gitHas: { ref: b, file: 'lending.py', contains: ['if not member'] } },
        { pushed: { branch: b } },
      ],
      solve: [
        { write: { file: 'test_lending_review.py', text: TEST_LENDING_REVIEW } },
        { edit: { file: 'lending.py', find: GUARD_FIND, replace: GUARD } },
        { sh: 'python3 test_lending_review.py' },
        { sh: 'git add lending.py test_lending_review.py' },
        { sh: 'git commit -m "fix: L-2 리뷰 반영 (빈 이름 막기)"' },
        { sh: 'git push origin feature/L-2-lending' },
      ],
    },
  },
  {
    card: card('L-3', '인기 도서 리포트 (report.py)', '데이터', 'feature/L-3-report', 23),
    by: 'haneul',
    log: '- L-3 인기 도서 리포트 (popular.txt)',
    done: { 'report.py': REPORT_DONE, 'popular.txt': POPULAR.map((t) => `${t}\n`).join('') },
    work: [
      {
        label: 'report.py 의 popular 를 채워 python3 test_report.py 통과',
        hint: 'code report.py → 제목별로 세고 sorted(…, key=lambda t: (-count[t], t)) 로 정렬 → python3 test_report.py',
        gui: '코드 앱에서 report.py 고치고 저장 → 터미널 앱에서 python3 test_report.py',
        teach:
          '데이터 담당은 쌓인 기록에서 답을 뽑아요. 많은 순은 숫자에 - 를 붙여 정렬하고, 같을 때 기준 (제목) 을 두 번째 값으로 주면 한 번에 정렬돼요.',
        check: [{ pythonPass: 'test_report.py' }],
        solve: [
          { edit: { file: 'report.py', find: POPULAR_TODO, replace: POPULAR_DONE } },
          { sh: 'python3 test_report.py' },
        ],
      },
      {
        label: '진짜 데이터 (loans.csv) 로 리포트를 만들어 popular.txt 에 저장',
        hint: 'python3 report.py > popular.txt → cat popular.txt',
        gui: '터미널 앱에서 python3 report.py > popular.txt (리다이렉트는 터미널에서)',
        teach: '함수가 맞으면 실제 데이터로 돌려 결과 파일을 남겨요. 대표님 데모에서 보여 줄 숫자가 여기서 나와요.',
        check: [{ lines: { file: 'popular.txt', equals: POPULAR } }],
        solve: [{ sh: 'python3 report.py > popular.txt' }, { sh: 'cat popular.txt' }],
      },
    ],
    add: ['report.py', 'popular.txt', 'docs/report.mmd', 'docs/report.svg'],
    committed: (b) => [
      { gitHas: { ref: b, file: 'report.py', lacks: ['# TODO'] } },
      { gitHas: { ref: b, file: 'popular.txt', contains: POPULAR } },
    ],
    design: flowStep(
      'docs/report.mmd',
      '데이터 흐름',
      REPORT_LINKS,
      [
        ['loans.csv', 'report.py'],
        ['report.py', 'popular.txt'],
        ['popular.txt', '데모'],
      ],
      '데이터 일은 "어디서 읽어서, 무엇으로 바꿔, 어디에 남기는지" 부터 그려요. 원천 (loans.csv) → 처리 (report.py) → 결과 (popular.txt) → 쓰는 사람 (대표 데모). 원통 모양은 저장소예요.',
    ),
    bug: { file: 'report.py', find: 'key=lambda t: (-count[t], t)', replace: 'key=lambda t: (count[t], t)' },
    review: {
      text: "loans.csv 는 사람이 손으로 쓰는 거라 제목이 빈 줄이 섞여 들어와요. 빈 제목이 1등이 되면 안 되니 건너뛰어 주세요. 테스트는 test_report_review.py 로:\nfrom report import popular\nr = lambda t: {'title': t}\nassert popular([r(''), r(' '), r('a')]) == ['a'], '빈 제목은 세지 않아요'\nprint('OK — review')",
      label: '리뷰 반영: test_report_review.py 를 만들고, 빈 제목을 건너뛰게 고쳐 통과시킨 뒤 커밋 · push',
      hint: "code test_report_review.py 에 리뷰 코드 → for r in rows: 아래에 if not r['title'].strip(): continue → python3 test_report_review.py → git add report.py test_report_review.py → git commit → git push",
      gui: '코드 앱에서 새 파일 test_report_review.py 와 report.py 저장 → 터미널 앱에서 테스트 → 소스 제어 앱에서 커밋 · push',
      check: (b) => [
        { pythonPass: 'test_report_review.py' },
        { gitHas: { ref: b, file: 'test_report_review.py', contains: ["r(''), r(' ')"] } },
        { gitHas: { ref: b, file: 'report.py', contains: ['strip()'] } },
        { pushed: { branch: b } },
      ],
      solve: [
        { write: { file: 'test_report_review.py', text: TEST_REPORT_REVIEW } },
        { edit: { file: 'report.py', find: BLANK_FIND, replace: BLANK } },
        { sh: 'python3 test_report_review.py' },
        { sh: 'git add report.py test_report_review.py' },
        { sh: 'git commit -m "fix: L-3 리뷰 반영 (빈 제목 건너뛰기)"' },
        { sh: 'git push origin feature/L-3-report' },
      ],
    },
  },
  {
    card: card('L-4', '배포 스크립트 (deploy/)', '인프라', 'feature/L-4-deploy', 24),
    by: 'taesik',
    log: '- L-4 스테이징 · 운영 배포 스크립트',
    done: { 'deploy/staging.sh': STAGING_FULL, 'deploy/prod.sh': PROD_FULL },
    work: [
      {
        label: 'deploy/staging.sh · deploy/prod.sh 의 TODO 를 채워 python3 test_deploy.py 통과',
        hint: 'code deploy/staging.sh → cp lending.py /srv/staging/book-lending/lending.py (세 파일) → echo "staging ok" > /srv/staging/book-lending/DEPLOYED. prod.sh 는 첫 줄 cat /srv/staging/book-lending/DEPLOYED, 복사 셋, echo "prod ok" > /srv/book-lending/DEPLOYED → python3 test_deploy.py',
        gui: '코드 앱에서 deploy/staging.sh · deploy/prod.sh 고치고 저장 → 터미널 앱에서 python3 test_deploy.py',
        teach:
          '인프라는 코드가 서버까지 가는 길을 만드는 사람이에요. 배포 스크립트는 사람이 손으로 치던 명령을 순서대로 적어 둔 거예요. 운영 스크립트는 스테이징을 거쳤는지부터 확인해야 해요.',
        check: [{ pythonPass: 'test_deploy.py' }],
        solve: [
          { edit: { file: 'deploy/staging.sh', find: STAGING_TODO, replace: STAGING_DONE } },
          { edit: { file: 'deploy/prod.sh', find: PROD_CHECK_TODO, replace: PROD_CHECK } },
          { edit: { file: 'deploy/prod.sh', find: PROD_COPY_TODO, replace: PROD_COPY } },
          { sh: 'python3 test_deploy.py' },
        ],
      },
    ],
    add: ['deploy/staging.sh', 'deploy/prod.sh', 'docs/deploy.mmd', 'docs/deploy.svg'],
    committed: (b) => [
      { gitHas: { ref: b, file: 'deploy/staging.sh', lacks: ['# TODO'], contains: ['cp lending.py'] } },
      { gitHas: { ref: b, file: 'deploy/prod.sh', lacks: ['# TODO'] } },
    ],
    design: flowStep(
      'docs/deploy.mmd',
      '배포 순서',
      DEPLOY_LINKS,
      [
        ['main', '통합'],
        ['통합', 'staging'],
        ['staging', 'prod'],
        ['통합', '멈추고'],
      ],
      '배포 스크립트를 쓰기 전에 순서를 그림으로 남겨요. 통합 테스트가 실패하면 어디로 가는지 (멈추고 고치기) 까지 그려야 새벽에 장애가 나도 누구나 같은 순서로 움직여요.',
    ),
    bug: { file: 'deploy/staging.sh', find: 'cp lending.py /srv/staging', replace: 'cp lendng.py /srv/staging' },
    review: {
      text: '스테이징에 무엇이 올라갔는지 배포 기록에 안 남아요. staging.sh 에서 DEPLOYED 쓰기 바로 앞에 ls /srv/staging/book-lending 한 줄 넣어 주세요 (마지막 줄은 그대로 DEPLOYED 쓰기).',
      label: '리뷰 반영: staging.sh 의 마지막 줄 바로 앞에 ls /srv/staging/book-lending 넣고, 커밋 · push',
      hint: 'code deploy/staging.sh → echo "staging ok" 줄 위에 ls /srv/staging/book-lending → python3 test_deploy.py → git add deploy/staging.sh → git commit -m "fix: …" → git push',
      gui: '코드 앱에서 deploy/staging.sh 고치고 저장 → 소스 제어 앱에서 커밋 · push',
      check: (b) => [{ gitHas: { ref: b, file: 'deploy/staging.sh', contains: [LS] } }, { pushed: { branch: b } }],
      solve: [
        { edit: { file: 'deploy/staging.sh', find: LS_FIND, replace: LS } },
        { sh: 'python3 test_deploy.py' },
        { sh: 'git add deploy/staging.sh' },
        { sh: 'git commit -m "fix: L-4 리뷰 반영 (배포 기록)"' },
        { sh: 'git push origin feature/L-4-deploy' },
      ],
    },
  },
]

const branchOf = (w: CardWork): TeamBranch => ({
  card: w.card.id,
  by: w.by,
  commits: [
    { message: `feat: ${w.card.id} ${w.card.title}`, files: w.done },
    { message: `docs: ${w.card.id} 변경 기록`, files: { 'CHANGELOG.md': withLines(w.log) } },
  ],
  log: w.log,
})

const hello = (w: CardWork) =>
  `${w.card.id} (${w.card.role}) 머지했어요! CHANGELOG.md 0.1.0 아래에 한 줄 썼는데, 같은 자리에 쓰셨으면 겹칠 거예요.`

/** The steps when the player takes `mine`. */
function roleSteps(mine: CardWork): TeamStep[] {
  const others = WORK.filter((w) => w !== mine)
  const first = others[0]!
  const rest = others.slice(1)
  // The last of them is late, and merges in a hurry with a mistake (TP-3b).
  const late = rest[rest.length - 1]!
  const onTime = rest.slice(0, -1)
  const b = mine.card.branch
  const id = mine.card.id
  const both = withLines(first.log, mine.log)
  return [
    {
      label: `요구사항을 읽고, 팀 보드에서 내 역할 카드 ${id} 를 가져오기`,
      hint: `cd ${DIR} → cat SPEC.md → board → board take ${id}`,
      gui: `팀 보드 앱 → ${id} 카드의 "내가 할게요"`,
      teach: `이번엔 ${mine.card.role} 자리예요. 요구사항에서 내 카드 부분을 먼저 찾아 읽어요. 나머지 카드는 동료들이 동시에 진행해요.`,
      check: [{ card: { id, owner: 'me', state: 'doing' } }],
      solve: [{ sh: 'cat SPEC.md' }, { sh: `board take ${id}` }],
    },
    standupStep(id),
    {
      label: `카드 브랜치 ${b} 만들기`,
      hint: `git switch -c ${b}`,
      gui: `소스 제어 앱 → 저장소 탭에서 ${DIR} 열기 → 브랜치 탭 → ${b} 만들고 이동`,
      teach: '브랜치 이름은 팀 규칙 그대로예요: feature/카드번호-짧은 이름. 리뷰어가 이름만 보고 어느 카드인지 알아요.',
      check: [{ gitRef: { ref: b } }],
      solve: [{ sh: `git switch -c ${b}` }],
    },
    mine.design,
    ...mine.work,
    {
      label: 'CHANGELOG.md 의 0.1.0 아래에 내 카드 한 줄을 쓰고, feat: 로 커밋',
      hint: `code CHANGELOG.md 에 "${mine.log}" → git add ${[...mine.add, 'CHANGELOG.md'].join(' ')} → git commit -m "feat: ${id} …"`,
      gui: '코드 앱에서 CHANGELOG.md 고치고 저장 → 소스 제어 앱 변경 사항 탭 → 스테이징 → feat: 메시지로 커밋',
      teach: '변경 기록은 팀 모두가 같이 쓰는 파일이에요. 각자 다른 파일을 맡아도 이런 공용 파일에서는 겹칠 수 있어요.',
      check: [
        ...mine.committed(b),
        ...mine.add
          .filter((f) => f.startsWith('docs/') && !f.endsWith('.svg'))
          .map((file) => ({ gitHas: { ref: b, file, lacks: ['TODO'] } })),
        { gitHas: { ref: b, file: 'CHANGELOG.md', contains: [mine.log] } },
        { gitRef: { ref: b, contains: 'feat' } },
      ],
      solve: [
        { edit: { file: 'CHANGELOG.md', find: HEAD, replace: HEAD + mine.log + '\n' } },
        { sh: `git add ${[...mine.add, 'CHANGELOG.md'].join(' ')}` },
        { sh: `git commit -m "feat: ${id} ${mine.card.title}"` },
      ],
      then: [{ merge: { card: first.card.id } }, { say: { from: first.by, text: hello(first) } }],
    },
    {
      label: '브랜치를 push 하고 PR 열기',
      hint: `git push origin ${b} → board pr ${id}`,
      gui: '소스 제어 앱 브랜치 탭 "push" → 팀 보드 앱 "PR 열기"',
      teach: 'push 로 회사 저장소에 올리고 PR 을 열어 리뷰를 부탁해요. PR 이 열려야 팀이 내 코드를 볼 수 있어요.',
      check: [{ pushed: { branch: b } }, { card: { id, state: 'review' } }],
      solve: [{ sh: `git push origin ${b}` }, { sh: `board pr ${id}` }],
      then: [{ review: { card: id, from: mine.by, text: mine.review.text } }],
    },
    {
      label: mine.review.label,
      hint: mine.review.hint,
      gui: mine.review.gui,
      teach: `${staffById[mine.by].name} 님이 PR 에 변경 요청 (Request changes) 을 남겼어요. 리뷰는 혼내는 게 아니라 같이 코드를 지키는 거예요. 같은 브랜치에 고쳐서 커밋하고 push 하면 PR 이 저절로 새 커밋을 보여 줘요. 내용은 board 나 팀 보드 앱 카드에서 다시 볼 수 있어요.`,
      check: [{ review: { card: id, open: true } }, ...mine.review.check(b)],
      solve: mine.review.solve,
      then: [{ approve: { card: id } }],
    },
    {
      label: 'main 을 받아 CHANGELOG.md 충돌을 풀고 (두 줄 모두) 다시 push',
      hint: 'git merge main → CHANGELOG.md 의 <<<<<<< ======= >>>>>>> 지우고 두 줄 남기기 → git add CHANGELOG.md → git commit → git push',
      gui: '소스 제어 앱 브랜치 탭 → main "합치기" → 코드 앱에서 CHANGELOG.md 정리 → 커밋 → push',
      teach: `${first.card.id} 가 먼저 머지돼서 CHANGELOG.md 가 겹쳤어요. 지난번처럼 main 을 받아서 두 줄 다 살려요.`,
      check: [
        { upToDate: { branch: b } },
        {
          gitHas: {
            ref: b,
            file: 'CHANGELOG.md',
            contains: [mine.log, first.log],
            lacks: ['<<<<<<<', '=======', '>>>>>>>'],
          },
        },
        { pushed: { branch: b } },
      ],
      solve: [
        { sh: 'git merge main' },
        { write: { file: 'CHANGELOG.md', text: both } },
        { sh: 'git add CHANGELOG.md' },
        { sh: 'git commit -m "merge: main 을 받아 CHANGELOG 충돌 해결"' },
        { sh: `git push origin ${b}` },
      ],
    },
    {
      label: '리뷰 승인을 받고 PR 머지',
      hint: `board merge ${id}`,
      gui: `팀 보드 앱 ${id} 카드 → "머지"`,
      teach: '충돌이 풀렸으면 리뷰를 다시 부탁해요. 승인 1명과 최신 push 가 있어야 머지돼요.',
      check: [{ card: { id, state: 'done' } }, { gitHas: { ref: 'main', file: 'CHANGELOG.md', contains: [mine.log] } }],
      solve: [{ sh: `board merge ${id}` }],
      then: [
        ...onTime.map((w) => ({ merge: { card: w.card.id } })),
        {
          say: {
            from: late.by,
            text: `죄송해요, ${late.card.id} 는 테스트 하나가 안 풀려서 조금 늦어요. 오후 안에 올릴게요.`,
          },
        },
        {
          say: {
            from: 'ceo',
            text: '데모 전에 하나만 더요. 책을 한 번 연장할 수 있게 해 주세요. 이번 주에 같이 넣을 수 있죠?',
          },
        },
      ],
    },
    {
      label: '범위 변경: 대표님의 새 요청 (반납 연장) 을 다음 스프린트 카드로 남기기',
      hint: 'board add "반납 연장 기능" → board (할 일 칸에 새 카드)',
      gui: '팀 보드 앱 → 새 카드 칸에 반납 연장 기능 → "다음 스프린트로"',
      teach: `스프린트 중에 새 요청이 오면 바로 만들지 않아요. 약속한 범위가 흔들리면 지금 일도 늦어져요. 카드로 남기고 다음 스프린트 계획 때 우선순위를 정해요. 대표님께는 "다음 스프린트 카드로 올렸어요" 라고 말하면 돼요. 그동안 ${late.card.id} 는 ${staffById[late.by].name} 님이 마무리 중이에요.`,
      check: [{ added: { kind: 'backlog', title: '연장' } }],
      solve: [{ sh: 'board add "반납 연장 기능"' }],
      then: [
        { merge: { card: late.card.id, bug: late.bug } },
        {
          say: {
            from: late.by,
            text: `${late.card.id} 급하게 머지했어요! 테스트는 나중에 돌려 볼게요.`,
          },
        },
        {
          say: {
            from: 'angel',
            text: 'main 에서 통합 테스트가 깨졌다는 알림이 왔어요. 누구 탓인지보다 무엇이 바뀌었는지부터 찾아요.',
          },
        },
      ],
    },
    {
      label: '깨진 원인 찾기: main 에서 통합 테스트를 돌려 보고, 버그 카드를 만들어 fix 브랜치로',
      hint: 'git switch main → python3 test_integration.py (어느 카드인지) → git log --oneline → git show (마지막 커밋) → board bug "통합 테스트 깨짐" → git switch -c fix/L-6-hotfix (카드 번호는 board 로 확인)',
      gui: '소스 제어 앱 → main 이동 → 기록 탭에서 마지막 커밋의 바뀐 줄 보기 → 팀 보드 앱 "버그 카드" → 소스 제어 앱 브랜치 탭에서 fix/카드번호-hotfix 만들기',
      teach:
        '통합 테스트의 에러 메시지가 어느 카드인지 알려 줘요. git log 로 최근 커밋을 보고, git show 로 그 커밋이 바꾼 줄을 봐요. 고치는 일도 카드로 남기고 (버그 카드), main 에서 fix/ 브랜치를 따서 고쳐요. main 에 바로 고치지 않는 건 여기서도 같아요.',
      check: [{ added: { kind: 'bug', title: '', state: 'doing', branched: true } }],
      solve: [
        { sh: 'git switch main' },
        { sh: 'python3 test_integration.py' },
        { sh: 'git log --oneline' },
        { sh: 'board bug "통합 테스트 깨짐"' },
        { sh: 'git switch -c fix/L-6-hotfix' },
      ],
    },
    {
      label: `${late.bug.file} 의 실수를 고쳐 fix: 로 커밋 · push · PR · 머지`,
      hint: `code ${late.bug.file} 에서 ${late.bug.replace.trim()} → ${late.bug.find.trim()} → git add ${late.bug.file} → git commit -m "fix: …" → git push origin fix/L-6-hotfix → board pr L-6 → board merge L-6`,
      gui: '코드 앱에서 고치고 저장 → 소스 제어 앱에서 커밋 · push → 팀 보드 앱 버그 카드 "PR 열기" → "머지"',
      teach: `한 글자 실수도 운영에서는 장애예요. 고친 뒤에는 PR 로 올려 머지해요. ${staffById[late.by].name} 님께는 "급해도 테스트 한 번" 을 다음 회고 (KPT) 에서 같이 이야기하면 돼요. 사람이 아니라 과정을 고쳐요.`,
      check: [
        { added: { kind: 'bug', title: '', state: 'done' } },
        { gitHas: { ref: 'main', file: late.bug.file, contains: [late.bug.find], lacks: [late.bug.replace] } },
      ],
      solve: [
        { edit: { file: late.bug.file, find: late.bug.replace, replace: late.bug.find } },
        { sh: `git add ${late.bug.file}` },
        { sh: `git commit -m "fix: ${late.card.id} 실수 고치기 (통합 테스트)"` },
        { sh: 'git push origin fix/L-6-hotfix' },
        { sh: 'board pr L-6' },
        { sh: 'board merge L-6' },
      ],
    },
    {
      label: 'main 으로 가서 통합 테스트 통과',
      hint: 'git switch main → python3 test_integration.py',
      gui: '소스 제어 앱 → main 이동 → 터미널 앱에서 python3 test_integration.py',
      teach:
        '내 카드 테스트만으로는 부족해요. 네 카드가 모두 합쳐진 main 에서 통합 테스트를 돌려 서로 맞물리는지 봐요.',
      check: [{ pythonPass: 'test_integration.py' }, { file: 'deploy/staging.sh', contains: 'cp lending.py' }],
      solve: [{ sh: 'git switch main' }, { sh: 'python3 test_integration.py' }],
    },
    {
      label: '스테이징에 배포',
      hint: 'bash deploy/staging.sh → cat /srv/staging/book-lending/DEPLOYED',
      gui: '서버 관리 앱 파일 탭에서 deploy/staging.sh 실행',
      teach: '운영과 똑같이 생긴 스테이징에 먼저 올려 확인해요. 스크립트를 열어 무엇을 하는지 먼저 읽어 봐도 좋아요.',
      check: [
        { path: { file: '/srv/staging/book-lending/DEPLOYED', contains: 'staging ok' } },
        { path: { file: '/srv/staging/book-lending/schema.sql', contains: 'lend_open' } },
      ],
      solve: [{ sh: 'bash deploy/staging.sh' }],
    },
    {
      label: '운영에 배포',
      hint: 'bash deploy/prod.sh → ls /srv/book-lending',
      gui: '서버 관리 앱 파일 탭에서 deploy/prod.sh 실행',
      teach: '스테이징이 괜찮으니 운영으로 가요. prod.sh 는 스테이징을 거쳤는지부터 확인해요.',
      check: [
        { path: { file: '/srv/book-lending/DEPLOYED', contains: 'prod ok' } },
        { path: { file: '/srv/book-lending/lending.py', contains: 'def can_borrow' } },
      ],
      solve: [{ sh: 'bash deploy/prod.sh' }],
    },
    {
      label: '대표님 앞에서 데모 (질문 3개)',
      hint: '포털의 팀 프로젝트 카드 → "데모 시작"',
      gui: '포털의 팀 프로젝트 카드 → "데모 시작"',
      teach: '데모예요. 대표님은 결과보다 "왜 그렇게 했는지" 를 물어요. 이번 스프린트에서 겪은 일을 떠올려요.',
      check: [{ demo: true }],
      solve: [{ demo: true } as TeamSolve],
    },
  ]
}

const roles: TeamRole[] = WORK.map((mine) => ({
  card: mine.card.id,
  name: mine.card.role,
  helper: mine.by,
  steps: roleSteps(mine),
  branches: WORK.filter((w) => w !== mine).map(branchOf),
  cards: WORK.map((w) => ({ ...w.card, owner: w === mine ? null : w.by, state: w === mine ? 'todo' : 'doing' })),
}))

const base = WORK[1]!
export const bookLending: TeamProject = {
  id: 'book-lending',
  title: '사내 도서 대여 서비스',
  rank: 'junior',
  from: 'ceo',
  mentor: 'angel',
  edu: false,
  brief:
    '3층 책장 책이 자꾸 사라져요. 누가 빌렸는지, 언제 돌려주는지 보이게 해 주세요. 이번엔 역할을 직접 골라요: DB · 백엔드 · 데이터 · 인프라. 안 고른 카드는 박지훈 · 윤성호 · 김하늘 · 오태식 님이 맡아요.',
  repo: REPO,
  files: {
    'SPEC.md': SPEC,
    'README.md': `# book-lending\n\n사내 도서 대여 서비스. 요구사항과 팀 규칙은 SPEC.md.\n`,
    'CHANGELOG.md': CHANGELOG,
    'schema.sql': SCHEMA,
    'seed.sql': SEED,
    'lending.py': LENDING,
    'test_lending.py': TEST_LENDING,
    'report.py': REPORT,
    'test_report.py': TEST_REPORT,
    'loans.csv': LOANS_CSV,
    'deploy/staging.sh': STAGING,
    'deploy/prod.sh': PROD,
    'test_deploy.py': TEST_DEPLOY,
    'test_integration.py': TEST_INTEGRATION,
    ...DESIGN_FILES,
    '.gitignore': '__pycache__/\n',
  },
  dropSql: DROP_SQL,
  changelog: { file: 'CHANGELOG.md', after: HEAD },
  // Before a role is chosen, the backend view stands in (the card on the portal shows the brief only).
  cards: roles[1]!.cards,
  branches: roles[1]!.branches,
  mine: base.card.id,
  steps: roles[1]!.steps,
  roles,
  demo: [
    {
      q: '각자 다른 파일을 맡았는데 왜 충돌이 났죠?',
      options: [
        '모두가 같이 쓰는 CHANGELOG 같은 공용 파일의 같은 자리를 고쳐서요',
        'Git 이 가끔 이유 없이 충돌을 내서요',
        '누군가 남의 파일을 몰래 고쳐서요',
      ],
      answer: 0,
      why: '공용 파일 (변경 기록 · 설정 · 주소 표) 은 누구나 고쳐요. 같은 줄 근처를 고치면 Git 이 어느 쪽을 살릴지 사람에게 물어요.',
    },
    {
      q: '회고 (KPT) 에서 "다음에 해 볼 것" 으로 가장 좋은 건요?',
      options: [
        '충돌이 귀찮으니 혼자 main 에 바로 push 하기',
        'PR 을 작게 자주 올려서 main 과 덜 멀어지기',
        '변경 기록을 쓰지 않기',
      ],
      answer: 1,
      why: '브랜치가 오래 떨어져 있을수록 겹치는 곳이 늘어요. 작게 자주 합치면 충돌도 작아요.',
    },
    {
      q: 'SPEC 에 없는 기능을 제가 데모에서 갑자기 원하면요?',
      options: [
        '오늘 밤에 몰래 만들어서 내일 넣는다',
        '안 된다고 한다',
        '팀 보드에 카드로 만들고, 다음 스프린트 우선순위를 같이 정한다',
      ],
      answer: 2,
      why: '새 요구는 카드로 남겨 우선순위를 정해요. 그래야 지금 약속한 일정이 흔들리지 않아요.',
    },
  ],
  prize: 2_000_000,
  done: '좋아요, 내일부터 3층 책장에 QR 붙일게요. 역할을 맡아서 끝까지 갔고, 공용 파일 충돌도 혼자 풀었네요. 다음엔 PM 자리도 맡겨 볼게요.',
}
