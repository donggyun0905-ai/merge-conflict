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

  // ── 인턴 캠페인 ──
  {
    kind: 'choice',
    id: 'git-commit-convention',
    skill: 'git',
    missionId: 'bus-cache-timeout',
    question: '우리 팀 규칙에 맞는 버그 수정 커밋 메시지는?',
    choices: ['수정함', 'fix: 버스 도착 캐시 10초로 단축', 'FIX!!!', 'update BusService.java'],
    answer: 1,
    explain: '`종류: 무엇을` 형식. 버그 수정은 fix, 기능 추가는 feat, 문서는 docs.',
  },
  {
    kind: 'choice',
    id: 'git-restore-staged',
    skill: 'git',
    missionId: 'stray-debug-changes',
    question: '실수로 git add 한 파일을, 파일 내용은 그대로 둔 채 커밋 목록에서만 빼는 명령은?',
    choices: ['git restore --staged <파일>', 'git restore <파일>', 'rm <파일>', 'git commit --undo'],
    answer: 0,
    explain: '`--staged` 는 스테이징만 취소. `--staged` 없이 쓰면 작업 중인 내용까지 마지막 커밋으로 되돌아가요.',
  },
  {
    kind: 'choice',
    id: 'git-conflict-markers',
    skill: 'git',
    missionId: 'release-merge-conflict',
    question: 'merge 충돌이 난 파일에서 `=======` 줄의 의미는?',
    choices: [
      '파일의 끝',
      '내 브랜치 내용과 합치려는 브랜치 내용의 경계',
      '삭제해야 할 코드의 시작',
      'git이 자동으로 고친 부분',
    ],
    answer: 1,
    explain:
      '`<<<<<<<` 부터 `=======` 까지가 지금 브랜치, `=======` 부터 `>>>>>>>` 까지가 합치려는 브랜치. 정리 후 표시 줄은 모두 지워요.',
  },
  {
    kind: 'choice',
    id: 'git-revert-why',
    skill: 'git',
    missionId: 'revert-test-server',
    question: '이미 push 된 잘못된 커밋 하나를 없앨 때 git revert 를 쓰는 이유는?',
    choices: [
      '커밋을 기록에서 완전히 지워서',
      '되돌리는 새 커밋을 만들어서, 이미 받아 간 팀원의 기록과 어긋나지 않아서',
      '그 뒤의 커밋도 모두 지워 주어서',
      'push 없이도 원격에 반영돼서',
    ],
    answer: 1,
    explain: 'revert 는 기록을 고치지 않고 "반대 변경"을 새로 쌓아요. 공유된 브랜치에서 안전한 되돌리기.',
  },
  // ── 미들 업무 ──
  {
    kind: 'choice',
    id: 'git-cherry-pick',
    skill: 'git',
    missionId: 'cherry-pick-hotfix',
    question: '릴리스 브랜치에 다른 브랜치의 버그 수정 커밋 하나만 넣고 싶다. 알맞은 명령은?',
    choices: [
      'git merge <그 브랜치>',
      'git cherry-pick <수정 커밋>',
      'git revert <수정 커밋>',
      'git rebase <그 브랜치>',
    ],
    answer: 1,
    explain: 'merge 는 브랜치의 다른 커밋까지 딸려 와요. cherry-pick 은 고른 커밋의 변경만 새 커밋으로 옮겨요.',
  },
  {
    kind: 'sql',
    id: 'sql-join-vip',
    skill: 'sql',
    missionId: 'orphan-reports-join',
    question: 'VIP 회원이 남긴 제보의 id 를 모두 조회하세요. (등급은 members 에만 있어요)',
    expected: `SELECT r.id FROM commute_reports r JOIN members m ON m.id = r.member_id WHERE m.grade = 'VIP'`,
    hint: "commute_reports 와 members 를 member_id 로 JOIN 하고 grade = 'VIP' 로 걸러요.",
  },
  // ── 주니어 업무 ──
  {
    kind: 'choice',
    id: 'sql-having',
    skill: 'sql',
    missionId: 'vip-upgrade-reporters',
    question: '`GROUP BY member_id` 로 묶은 뒤 "3번 이상"인 그룹만 남기는 조건은 어디에 쓸까?',
    choices: ['WHERE count(*) >= 3', 'HAVING count(*) >= 3', 'ORDER BY count(*) >= 3', 'LIMIT 3'],
    answer: 1,
    explain: 'WHERE 는 묶기 전 행을, HAVING 은 묶은 결과(집계)를 거릅니다.',
  },
  {
    kind: 'choice',
    id: 'sql-unique',
    skill: 'sql',
    missionId: 'signup-dedupe',
    question: '중복 데이터를 지운 뒤, 같은 회원이 다시 두 번 들어오지 못하게 하려면?',
    choices: ['매일 중복을 지운다', 'member_id 에 UNIQUE 제약을 건다', '인덱스를 지운다', 'signup_log 를 비운다'],
    answer: 1,
    explain: 'UNIQUE 제약이 있으면 DB가 같은 값의 두 번째 INSERT를 거절해요. 데이터 정리 + 재발 방지.',
  },
  {
    kind: 'choice',
    id: 'sql-index-seqscan',
    skill: 'sql',
    missionId: 'report-station-index',
    question: 'EXPLAIN 결과에 "Seq Scan on commute_reports" 가 보이면?',
    choices: [
      '인덱스를 잘 쓰고 있다',
      '표 전체를 처음부터 훑고 있다. 조건 컬럼에 인덱스를 고려한다',
      '쿼리에 문법 오류가 있다',
      'DB가 꺼져 있다',
    ],
    answer: 1,
    explain: 'Seq Scan = 순차 스캔. 큰 표에서 자주 거르는 컬럼이면 인덱스가 도움이 돼요.',
  },
  {
    kind: 'sql',
    id: 'sql-heavy-reporters',
    skill: 'sql',
    missionId: 'vip-upgrade-reporters',
    question: '출근길 제보를 3번 이상 한 회원의 member_id 를 모두 구하세요.',
    expected: 'SELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3',
    hint: 'GROUP BY member_id HAVING count(*) >= 3',
  },

  // ── 시니어 · 리드 업무 ──
  {
    kind: 'choice',
    id: 'work-rate-limit',
    skill: 'work',
    missionId: 'gateway-rate-limit',
    question: '고객사 한 곳이 API 에 요청을 쏟아부어 모두가 느려졌다. 가장 알맞은 조치는?',
    choices: [
      'API 전체의 처리량을 낮춘다',
      '고객사별로 요청 속도를 제한해 그 고객사만 잠깐 막히게 한다',
      '그 고객사를 영구 차단한다',
      '서버를 재시작한다',
    ],
    answer: 1,
    explain: '고객사마다 따로 제한(토큰 버킷)하면 폭주한 곳만 429 를 받고, 나머지는 평소대로예요.',
  },
  {
    kind: 'choice',
    id: 'sql-masked-view',
    skill: 'sql',
    missionId: 'analytics-masked-view',
    question: '분석팀에 회원 데이터를 줄 때 이름 · 이메일을 보이지 않게 하는 방법은?',
    choices: [
      '원본 테이블을 복사해서 준다',
      '필요한 열만 고르고 개인정보는 가린 VIEW 를 만들어 그 뷰만 권한을 준다',
      'members 테이블에서 이름 열을 지운다',
      'SELECT * 결과를 엑셀로 보낸다',
    ],
    answer: 1,
    explain: '뷰는 SELECT 를 저장한 것. 원본은 그대로 두고, 보여 줄 것만 정해서 권한을 줘요.',
  },
  {
    kind: 'choice',
    id: 'work-tech-debt',
    skill: 'work',
    missionId: 'lead-tech-debt',
    question: '기술 부채를 무엇부터 갚을지 정하는 가장 좋은 기준은?',
    choices: [
      '가장 오래된 것부터',
      '팀이 매달 잃는 시간 ÷ 고치는 데 드는 날이 큰 것부터',
      '가장 크게 고치는 것(재작성)부터',
      '리드가 싫어하는 코드부터',
    ],
    answer: 1,
    explain: '들인 날 대비 돌려받는 시간이 큰 순서. 큰 재작성은 숫자로 따져 보면 대개 나중이에요.',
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
  {
    kind: 'choice',
    id: 'git-conflict-committed',
    skill: 'git',
    missionId: 'broken-release',
    question: '충돌 표시(<<<<<<<)가 든 채로 커밋이 push 됐다. 올바른 대처는?',
    choices: [
      '그 브랜치로 가서 표시를 정리하고, 고친 커밋을 새로 올린다',
      '원격 저장소를 지우고 다시 만든다',
      '컴파일러 설정에서 <<<<<<< 를 무시하게 한다',
      '다음 배포 때 누군가 고치길 기다린다',
    ],
    answer: 0,
    explain:
      '올라간 기록은 그대로 두고 고친 커밋을 위에 쌓아요. 커밋 전에 `git diff --staged` 로 표시가 남았는지 확인하는 습관이 예방책.',
  },
  {
    kind: 'choice',
    id: 'git-rm-cached',
    skill: 'git',
    missionId: 'secret-leak',
    question: '`git rm --cached config/push.env` 는 무엇을 하나요?',
    choices: [
      '내 PC의 파일까지 지운다',
      '저장소(인덱스)에서만 빼고 내 PC의 파일은 남긴다',
      '예전 커밋들에서도 파일을 지운다',
      '.gitignore 에 자동으로 등록한다',
    ],
    answer: 1,
    explain: '--cached 는 추적만 끊어요. 예전 커밋엔 여전히 남아 있으니, 유출된 키는 반드시 폐기 · 재발급해야 합니다.',
  },
  {
    kind: 'choice',
    id: 'sql-update-from',
    skill: 'sql',
    missionId: 'grade-update-accident',
    question: '변경 이력 테이블로 등급을 되돌릴 때 `WHERE a.changed_by = ...` 같은 조건이 꼭 필요한 이유는?',
    choices: [
      '조건이 없으면 문법 오류라서',
      '한 회원에 이력이 여러 줄이면 엉뚱한 이력의 old_grade 가 들어갈 수 있어서',
      'UPDATE 가 더 빨라져서',
      '이력 테이블이 지워지지 않게 하려고',
    ],
    answer: 1,
    explain:
      'UPDATE … FROM 은 조인된 줄 중 아무거나 쓸 수 있어요. 이번 사고에 해당하는 줄만 골라야 예전 승급 기록을 건드리지 않습니다.',
  },
  {
    kind: 'choice',
    id: 'linux-restart-config',
    skill: 'work',
    missionId: 'api-timeout-logs',
    question: '서버 설정 파일(application.properties)을 고쳤는데 아무것도 안 바뀐다. 왜일까?',
    choices: [
      '파일 이름이 틀려서',
      '서버는 켜질 때만 설정을 읽어서 — 재시작해야 한다',
      '로그가 너무 길어서',
      'git push 를 안 해서',
    ],
    answer: 1,
    explain: '`systemctl restart <서비스>` 로 다시 켜야 새 설정이 적용돼요.',
  },
  {
    kind: 'choice',
    id: 'linux-disk-full',
    skill: 'work',
    missionId: 'server-disk-full',
    question: '로그 디스크가 97% 라 서버가 죽었다. 먼저 지울 것은?',
    choices: [
      '지금 쓰고 있는 app.log',
      '날짜별로 돌려 놓은 옛 로그 app.log.1, app.log.2 …',
      '설정 파일',
      '/var/log 폴더 통째로',
    ],
    answer: 1,
    explain: '현재 로그는 서버가 쓰는 중이에요. 옛 로그부터 정리하고, 재발 방지는 logrotate 로.',
  },
  {
    kind: 'choice',
    id: 'python-traceback',
    skill: 'work',
    missionId: 'daily-stats-batch-crash',
    question: '파이썬 프로그램이 긴 Traceback 을 남기고 죽었다. 어디부터 읽을까?',
    choices: [
      '맨 위 첫 줄',
      '맨 아래 줄(에러 종류와 메시지), 그 바로 위가 문제의 코드 줄',
      '가운데 아무 데나',
      '읽지 않고 다시 실행한다',
    ],
    answer: 1,
    explain: '맨 아래가 "무슨 에러인지", 그 위의 File … line N 이 "어디서" 예요. 위쪽은 거기까지 온 호출 경로.',
  },
  {
    kind: 'choice',
    id: 'python-test-first',
    skill: 'work',
    missionId: 'slow-endpoint-report',
    question: '함께 받은 테스트가 실패한다. 올바른 대응은?',
    choices: [
      '테스트 파일의 기대값을 내 결과에 맞게 고친다',
      '테스트를 지운다',
      '테스트가 말하는 약속대로 동작하게 코드를 고친다',
      '실패해도 리포트만 나오면 된다',
    ],
    answer: 2,
    explain: '테스트는 "이렇게 동작해야 한다"는 약속이에요. 코드를 고쳐 통과시켜요.',
  },
  {
    kind: 'choice',
    id: 'security-sql-injection',
    skill: 'work',
    missionId: 'login-brute-force',
    question: "로그인 로그에 user=admin'-- 로 로그인 성공한 줄이 있다. 근본적인 해결은?",
    choices: [
      '그 IP 를 차단한다',
      '아이디에 작은따옴표를 못 쓰게 화면에서 막는다',
      'SQL 에 입력을 이어 붙이지 않고 ? 자리표시자로 값만 넘긴다',
      '관리자 계정을 지운다',
    ],
    answer: 2,
    explain: 'IP 차단 · 화면 검사는 우회돼요. 자리표시자(PreparedStatement)를 쓰면 입력은 끝까지 그냥 값이에요.',
  },
]

export const examQuestionById = Object.fromEntries(examQuestions.map((q) => [q.id, q])) as Record<string, ExamQuestion>
