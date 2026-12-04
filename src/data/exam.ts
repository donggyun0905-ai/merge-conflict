/** Questions for the quarterly salary review exam. */

export type ExamSkill = 'git' | 'sql' | 'work'

export interface ChoiceQuestion {
  kind: 'choice'
  id: string
  skill: ExamSkill
  /** Asked more often once this mission has been done (it tests what the mission taught). */
  missionId?: string
  question: string
  choices: string[]
  /** Index into `choices`. */
  answer: number
  explain: string
}

export interface SqlQuestion {
  kind: 'sql'
  id: string
  skill: 'sql'
  missionId?: string
  question: string
  /** A correct query; the player's result must have the same rows (column names don't matter). */
  expected: string
  /** Row order matters (the question asks for a sorted list). */
  ordered?: boolean
  hint: string
}

export type ExamQuestion = ChoiceQuestion | SqlQuestion

export const examQuestions: ExamQuestion[] = [
  // ── Git ──
  {
    kind: 'choice',
    id: 'git-branch-why',
    skill: 'git',
    missionId: 'commute-dust-grade',
    question: '버그를 고칠 때 main에서 바로 작업하지 않고 브랜치를 따는 가장 큰 이유는?',
    choices: [
      'main이 느려서',
      '다른 사람의 main을 깨뜨리지 않고, 리뷰를 거쳐 합치기 위해',
      '브랜치를 만들어야 커밋할 수 있어서',
      'push 할 때 비밀번호가 필요 없어서',
    ],
    answer: 1,
    explain: 'main은 모두가 쓰는 기준선이에요. 작업은 브랜치에서 하고 PR로 리뷰를 받아 합칩니다.',
  },
  {
    kind: 'choice',
    id: 'git-switch-c',
    skill: 'git',
    missionId: 'commute-dust-grade',
    question: '새 브랜치를 만들면서 바로 그 브랜치로 옮겨 가는 명령은?',
    choices: ['git branch -d fix/x', 'git switch -c fix/x', 'git checkout main', 'git merge fix/x'],
    answer: 1,
    explain: '`git switch -c <이름>` 은 만들고 바로 이동합니다 (예전 방식은 `git checkout -b`).',
  },
  {
    kind: 'choice',
    id: 'git-stage',
    skill: 'git',
    missionId: 'commute-dust-grade',
    question: '파일을 고친 뒤 커밋하기 전에 해야 하는 일은?',
    choices: ['git push', 'git add 로 스테이징', 'git clone', 'git log'],
    answer: 1,
    explain: '변경은 작업 폴더 → `git add`(스테이징) → `git commit` → `git push` 순서로 올라갑니다.',
  },
  {
    kind: 'choice',
    id: 'git-push-why',
    skill: 'git',
    missionId: 'commute-dust-grade',
    question: '커밋만 하고 push 하지 않으면?',
    choices: [
      '팀원도 바로 볼 수 있다',
      '내 PC에만 있고 원격 저장소에는 없다',
      '커밋이 사라진다',
      'main에 자동으로 합쳐진다',
    ],
    answer: 1,
    explain: '커밋은 로컬 저장소에 쌓일 뿐이에요. 원격에 올려야(push) 다른 사람이 볼 수 있어요.',
  },
  {
    kind: 'choice',
    id: 'git-diff',
    skill: 'git',
    question: '아직 스테이징하지 않은 변경 내용을 줄 단위로 보는 명령은?',
    choices: ['git status', 'git diff', 'git log', 'git show HEAD~1'],
    answer: 1,
    explain: '`git status` 는 어떤 파일이 바뀌었는지, `git diff` 는 무엇이 바뀌었는지 보여 줍니다.',
  },
  {
    kind: 'choice',
    id: 'git-commit-msg',
    skill: 'git',
    question: '다음 중 우리 회사 규칙에 맞는 커밋 메시지는?',
    choices: ['수정', 'asdf', 'fix: 미세먼지 좋음 기준을 30 이하로 수정', 'final_final_진짜최종'],
    answer: 2,
    explain: '무엇을 왜 바꿨는지 알 수 있게 `종류: 내용` 형식으로 씁니다.',
  },

  // ── SQL ──
  {
    kind: 'choice',
    id: 'sql-delete-where',
    skill: 'sql',
    missionId: 'db-delete-accident',
    question: '`DELETE FROM members;` 를 실행하면?',
    choices: ['아무 일도 없다', '첫 번째 행만 지워진다', '테이블의 모든 행이 지워진다', '테이블 자체가 사라진다'],
    answer: 2,
    explain: 'WHERE 가 없으면 전체 행이 대상이에요. 테이블 정의는 남지만 데이터는 전부 사라집니다.',
  },
  {
    kind: 'choice',
    id: 'sql-before-delete',
    skill: 'sql',
    missionId: 'db-delete-accident',
    question: '운영 DB에서 DELETE 하기 전에 가장 먼저 할 일은?',
    choices: [
      '같은 WHERE 로 SELECT 해서 몇 행이 지워질지 확인',
      '일단 실행하고 결과를 본다',
      '테이블을 DROP 하고 다시 만든다',
      '실장님께 대신 실행해 달라고 한다',
    ],
    answer: 0,
    explain: '같은 조건으로 먼저 SELECT 하고, 트랜잭션(BEGIN … ROLLBACK/COMMIT)으로 감싸면 안전합니다.',
  },
  {
    kind: 'choice',
    id: 'sql-rollback',
    skill: 'sql',
    question: '`BEGIN;` 이후 실수로 UPDATE 를 했다. 되돌리려면?',
    choices: ['COMMIT;', 'ROLLBACK;', 'UNDO;', 'DELETE;'],
    answer: 1,
    explain: '트랜잭션 안의 변경은 COMMIT 전까지 ROLLBACK 으로 모두 취소할 수 있어요.',
  },
  {
    kind: 'choice',
    id: 'sql-backup-gap',
    skill: 'sql',
    missionId: 'db-delete-accident',
    question: '어젯밤 백업으로 복구했다. 그래도 빠질 수 있는 데이터는?',
    choices: ['백업 이후에 생긴 데이터', '백업 이전 데이터', '테이블 이름', '없다'],
    answer: 0,
    explain: '백업 시점 이후의 변경은 로그(signup_log 같은)에서 따로 찾아 메워야 합니다.',
  },
  {
    kind: 'sql',
    id: 'sql-count-vip',
    skill: 'sql',
    question: 'members 에서 등급(grade)이 VIP 인 회원은 몇 명인가요? 개수 하나만 나오게 조회하세요.',
    expected: `SELECT count(*) FROM members WHERE grade = 'VIP'`,
    hint: 'count(*) 와 WHERE',
  },
  {
    kind: 'sql',
    id: 'sql-bad-air',
    skill: 'sql',
    question: 'commute_reports 에서 미세먼지(pm10)가 150 초과인 제보의 id 를 모두 조회하세요.',
    expected: `SELECT id FROM commute_reports WHERE pm10 > 150`,
    hint: 'SELECT id … WHERE pm10 > 150',
  },
  {
    kind: 'sql',
    id: 'sql-station-avg',
    skill: 'sql',
    question: 'commute_reports 의 역(station)별 평균 pm10 을 구하세요. 결과는 역 이름과 평균(소수점 버림, 정수) 두 열.',
    expected: `SELECT station, floor(avg(pm10))::int FROM commute_reports GROUP BY station`,
    hint: 'GROUP BY station, floor(avg(pm10))::int',
  },

  // ── 회사 생활 ──
  {
    kind: 'choice',
    id: 'work-main-push',
    skill: 'work',
    question: '우리 회사에서 main 브랜치에 직접 push 하면?',
    choices: ['괜찮다, 빠르니까', '거절된다. PR 로 올려야 한다', '실장님만 할 수 있다', '자동으로 리뷰가 된다'],
    answer: 1,
    explain: 'main 은 보호 브랜치예요. 작업 브랜치를 push 하고 PR 로 합칩니다.',
  },
  {
    kind: 'choice',
    id: 'work-incident-first',
    skill: 'work',
    question: '장애가 터졌을 때 가장 먼저 할 일은?',
    choices: ['범인을 찾는다', '피해 범위를 확인한다', '퇴근한다', '서버를 껐다 켠다'],
    answer: 1,
    explain: '피해 확인 → 복구 → 검증 → 원인 분석 순서. 탓하기는 마지막에도 하지 않아요.',
  },
]

export const examQuestionById = Object.fromEntries(examQuestions.map((q) => [q.id, q])) as Record<string, ExamQuestion>
