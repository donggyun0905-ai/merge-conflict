import { deepSpecs } from './deep'
import { blackMission } from './kit'
import type { BlackSpec } from './kit'

/**
 * 블랙기업 전용 업무 (직급마다 셋, 미들부터는 심화 deep.ts 가 더 있음): 마도진 wants it done tonight; the player does it, and leaves the
 * company a little better (each one's `culture` is a line in the black ending).
 */

const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }

// ── 무리한 일정 ──

const TASKS: [number, string, number][] = [
  [1, '로그인-개편', 16],
  [2, '결제-오류-수정', 8],
  [3, '알림-문구', 4],
  [4, '관리자-통계', 12],
  [5, '다크모드', 10],
  [6, '앱-온보딩', 14],
]
const TOTAL = TASKS.reduce((s, t) => s + t[2], 0)

const crunchSchedule: BlackSpec = {
  id: 'black-crunch-schedule',
  title: '금요일까지 전부 다',
  summary: '일감 여섯 개의 추정 시간을 더해 보여 주고, 이번 주에 할 일과 다음 주로 넘길 일을 나눈다.',
  rank: 'intern',
  skill: 'Linux',
  chapter: 'linux-logs',
  culture: '일정은 추정 시간을 더해 보고 정한다',
  order:
    '`tasks.txt` 에 있는 거 금요일까지 전부 끝내요. 못 한다는 말은 안 듣습니다. 일단 합이 몇 시간인지, 그거라도 가져와요.',
  advice:
    '한 주는 40시간이에요. 합을 숫자로 보여 드리면 대화가 달라져요. 열은 우선순위 · 이름 · 시간이고, `awk` 로 더할 수 있어요.',
  done: [
    '…40시간 넘는 건 알겠어요. 1~3번부터 해요. 나머진 다음 주.',
    '숫자로 말하니까 실장님도 일정을 나눴어요. 첫 승리예요.',
  ],
  files: {
    ...ANSWERS,
    'tasks.txt': TASKS.map((t) => t.join(' ')).join('\n') + '\n',
  },
  steps: [
    {
      label: '추정 시간 합 → answers/total.txt',
      hint: "셋째 열을 더해요: `awk '{s += $3} END {print s}' tasks.txt`",
      check: [{ answer: String(TOTAL), file: 'answers/total.txt' }],
      solve: [{ sh: "awk '{s += $3} END {print s}' tasks.txt > answers/total.txt" }],
      note: `${TOTAL}시간. 한 사람의 한 주(40시간)를 훌쩍 넘어요. 이 숫자 하나가 "못 해요" 보다 힘이 세요.`,
    },
    {
      label: '우선순위 1~3 일감 이름 → this-week.txt',
      hint: "첫째 열이 3 이하인 줄의 둘째 열: `awk '$1 <= 3 {print $2}' tasks.txt`",
      check: [{ lines: { file: 'this-week.txt', equals: TASKS.filter((t) => t[0] <= 3).map((t) => t[1]) } }],
      solve: [{ sh: "awk '$1 <= 3 {print $2}' tasks.txt > this-week.txt" }],
      note: '세 개를 더하면 28시간. 한 주 안에 들어가요.',
    },
    {
      label: '나머지 일감 이름 → next-week.txt',
      hint: "`awk '$1 > 3 {print $2}' tasks.txt > next-week.txt`",
      check: [{ lines: { file: 'next-week.txt', equals: TASKS.filter((t) => t[0] > 3).map((t) => t[1]) } }],
      solve: [{ sh: "awk '$1 > 3 {print $2}' tasks.txt > next-week.txt" }],
      note: '넘길 일을 적어 두면 "안 한다" 가 아니라 "다음 주에 한다" 가 돼요.',
    },
  ],
}

// ── 몰래 바뀐 요구사항 ──

const SPEC_V1 = '적립률: 1%\n유효기간: 12개월\n'
const SPEC_V2 = '적립률: 3%\n유효기간: 6개월\n'
const CHANGELOG = '- 적립률 1% → 3%\n- 유효기간 12개월 → 6개월\n'
const SNEAKY = 'chore: 오타 수정'

const silentSpec: BlackSpec = {
  id: 'black-silent-spec',
  title: '몰래 바뀐 요구사항',
  summary: '"오타 수정" 이라는 커밋에 숨어 바뀐 포인트 정책을 찾아 CHANGELOG.md 에 적고 main 에 커밋한다.',
  rank: 'intern',
  skill: 'Git',
  chapter: 'git-commands',
  culture: '요구사항이 바뀌면 CHANGELOG 에 남긴다',
  names: ['CHANGELOG.md'],
  order: '포인트 화면, 고객 문의가 터졌어요. 적립률이 왜 다르냐고. 난 바꾼 적 없어요. 누가 언제 바꿨는지 찾아요.',
  advice:
    '`git log --oneline` 으로 기록을 보고, 수상한 커밋은 `git show <해시>` 로 무엇이 바뀌었는지 봐요. 메시지가 거짓말일 수도 있어요.',
  done: [
    '"오타 수정" 이라니. …앞으로 정책 바뀌면 CHANGELOG 부터 봐요. 나도 볼게요.',
    '바뀐 건 기록으로 남기는 거, 이제 이 회사의 규칙이에요.',
  ],
  files: ANSWERS,
  setup: [
    {
      git: {
        commits: [
          { message: 'docs: 포인트 정책 초안', files: { 'spec/points.md': SPEC_V1 } },
          { message: 'feat: 포인트 적립 API', files: { 'src/points.js': 'export const earn = (won) => won * RATE\n' } },
          { message: SNEAKY, files: { 'spec/points.md': SPEC_V2 } },
          { message: 'feat: 포인트 내역 화면', files: { 'src/history.js': 'export const history = []\n' } },
        ],
      },
    },
  ],
  steps: [
    {
      label: '정책을 바꾼 커밋의 메시지 → answers/commit.txt',
      hint: '`git log --oneline` 에서 하나씩 `git show <해시>` 로 열어 spec/points.md 가 바뀐 커밋을 찾아요.',
      check: [{ answer: SNEAKY, file: 'answers/commit.txt' }],
      solve: [{ sh: 'git log --oneline' }, { sh: 'git show HEAD~1' }, { sh: `echo "${SNEAKY}" > answers/commit.txt` }],
      note: '"오타 수정" 이라더니 적립률 1% → 3%, 유효기간 12 → 6개월. 메시지만 믿으면 못 찾아요.',
    },
    {
      label: 'CHANGELOG.md 에 두 줄: "- 적립률 1% → 3%", "- 유효기간 12개월 → 6개월"',
      hint: '`echo "- 적립률 1% → 3%" > CHANGELOG.md` 다음 줄은 `>>` 로 덧붙여요.',
      check: [{ file: 'CHANGELOG.md', equals: CHANGELOG }],
      solve: [
        { sh: 'echo "- 적립률 1% → 3%" > CHANGELOG.md' },
        { sh: 'echo "- 유효기간 12개월 → 6개월" >> CHANGELOG.md' },
      ],
      note: '무엇이 무엇으로 바뀌었는지, 숫자 그대로.',
    },
    {
      label: 'CHANGELOG.md 를 main 에 커밋',
      hint: '`git add CHANGELOG.md` → `git commit -m "docs: 포인트 정책 변경 기록"`',
      check: [{ git: { ref: 'main', file: 'CHANGELOG.md', equals: CHANGELOG } }],
      solve: [{ sh: 'git add CHANGELOG.md' }, { sh: 'git commit -m "docs: 포인트 정책 변경 기록"' }],
      note: '다음에 누가 정책을 바꾸면, 여기에 한 줄 더 쓰게 돼요.',
    },
  ],
}

// ── 야간 배포 ──

const RUNBOOK = '배포 v2.3.0\n되돌리기 v2.2.1\n'

const nightDeploy: BlackSpec = {
  id: 'black-night-deploy',
  title: '밤 11시 배포',
  summary: '지금 운영 버전을 확인해 되돌릴 태그를 적고, 새 버전에 v2.3.0 태그를 단 뒤 RUNBOOK.md 를 남긴다.',
  rank: 'junior',
  skill: 'Git',
  chapter: 'git-commands',
  culture: '배포 전에 되돌리는 길부터 적는다',
  names: ['v2.3.0', 'RUNBOOK.md'],
  order: '정기 결제, 오늘 밤 11시에 나가요. 대표님 약속이에요. 태그 v2.3.0 달고 대기해요.',
  advice:
    '밤 배포는 사람이 제일 지쳐 있을 때예요. 문제가 생기면 바로 돌아갈 버전부터 적어 둬요. `git tag` 로 지금 태그들을 볼 수 있어요.',
  done: [
    '배포 끝. …되돌릴 버전 적어 둔 거, 다음부턴 배포 체크리스트에 넣어요.',
    'RUNBOOK 한 장이 새벽 3시의 당신을 살려요. 다음엔 낮에 배포하자고 같이 말해 봐요.',
  ],
  files: ANSWERS,
  setup: [
    {
      git: {
        commits: [
          { message: 'feat: 결제 화면 개편', files: { 'src/pay.js': 'export const pay = () => "v2.2"\n' } },
          { message: 'fix: 결제 금액 반올림', files: { 'src/round.js': 'export const round = Math.round\n' } },
          { message: 'feat: 정기 결제', files: { 'src/subscribe.js': 'export const subscribe = () => true\n' } },
        ],
        tags: { 'v2.2.0': 0, 'v2.2.1': 1 },
      },
    },
  ],
  steps: [
    {
      label: '지금 운영 중인 버전(가장 최근 태그) → answers/rollback.txt',
      hint: '`git tag` 로 태그 목록을 보고, 가장 최근 것을 `echo` 로 적어요.',
      check: [{ answer: 'v2.2.1', file: 'answers/rollback.txt' }],
      solve: [{ sh: 'git tag' }, { sh: 'git log --oneline' }, { sh: 'echo v2.2.1 > answers/rollback.txt' }],
      note: '문제가 생기면 돌아갈 곳: v2.2.1.',
    },
    {
      label: 'main 의 마지막 커밋에 v2.3.0 태그',
      hint: 'main 에서 `git tag v2.3.0`',
      check: [{ gitRef: { ref: 'v2.3.0', contains: 'feat: 정기 결제', commits: 3 } }],
      solve: [{ sh: 'git tag v2.3.0' }],
      note: '태그는 이름표예요. 나중에 "그때 그 버전" 을 정확히 가리켜요.',
    },
    {
      label: 'RUNBOOK.md: "배포 v2.3.0", "되돌리기 v2.2.1" 두 줄',
      hint: '`echo "배포 v2.3.0" > RUNBOOK.md`, 다음 줄은 `>>`',
      check: [{ file: 'RUNBOOK.md', equals: RUNBOOK }],
      solve: [{ sh: 'echo "배포 v2.3.0" > RUNBOOK.md' }, { sh: 'echo "되돌리기 v2.2.1" >> RUNBOOK.md' }],
      note: '새벽에 깨어난 다음 사람이 읽고 바로 움직일 수 있게.',
    },
  ],
}

// ── 야근 장부 ──

const PEOPLE = ['지훈', '서준', '유나', '태식']
const OUT: Record<string, string[]> = {
  지훈: ['19:10', '22:40', '23:05', '21:30', '18:55'],
  서준: ['18:30', '19:00', '20:45', '19:20', '18:10'],
  유나: ['22:10', '21:50', '23:40', '22:30', '20:00'],
  태식: ['21:15', '18:40', '19:30', '22:05', '19:00'],
}
const lateOf = (n: string) => OUT[n]!.filter((t) => t > '21:00').length
const LATE = PEOPLE.map((n) => [n, lateOf(n)] as const)
  .filter(([, d]) => d > 0)
  .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
const TIMESHEET_SQL = `DROP VIEW IF EXISTS black_late_days CASCADE;
DROP TABLE IF EXISTS black_comp_leave;
DROP TABLE IF EXISTS black_timesheet;
CREATE TABLE black_timesheet (name TEXT, day INT, out_time TEXT);
INSERT INTO black_timesheet VALUES ${PEOPLE.flatMap((n) => OUT[n]!.map((t, i) => `('${n}', ${i + 1}, '${t}')`)).join(', ')};`

const overtimeLedger: BlackSpec = {
  id: 'black-overtime-ledger',
  title: '없던 일이 된 야근',
  summary: '퇴근 기록에서 21시 넘어 나간 날을 사람별로 세는 뷰를 만들고, 3일 이상인 사람의 대체휴가 표를 만든다.',
  rank: 'junior',
  skill: 'SQL',
  chapter: 'sql-group',
  tool: 'sql',
  culture: '야근은 기록하고 대체휴가로 갚는다',
  names: ['black_late_days', 'black_comp_leave'],
  order:
    '인사팀에서 야근 현황 달래요. 적당히 줄여서 보내요. 회사 이미지가 있으니까. `black_timesheet` 에 퇴근 기록 있어요.',
  advice:
    '숫자를 줄이면 다음 달에 똑같이 또 야근해요. 있는 그대로 세어서 보상까지 붙여 봐요. 21시 넘어 퇴근한 날이 야근이에요.',
  done: [
    '…대체휴가까지 붙여 왔네요. 인사팀이 승인했어요. 이번만이에요.',
    '"이번만" 이 규칙이 되는 거예요. 기록이 있으니까요.',
  ],
  setup: [{ sql: TIMESHEET_SQL }],
  steps: [
    {
      label: '뷰 black_late_days(name, days): 21시 넘어 퇴근한 날 수, 많은 순(같으면 이름순)',
      hint: "`CREATE VIEW black_late_days AS SELECT name, COUNT(*) AS days FROM black_timesheet WHERE out_time > '21:00' GROUP BY name ORDER BY days DESC, name;`",
      check: [
        {
          sqlSame: {
            sql: 'SELECT name, days FROM black_late_days',
            expected:
              "SELECT name, COUNT(*) AS days FROM black_timesheet WHERE out_time > '21:00' GROUP BY name ORDER BY days DESC, name",
          },
        },
      ],
      solve: [
        {
          sql: "CREATE VIEW black_late_days AS SELECT name, COUNT(*) AS days FROM black_timesheet WHERE out_time > '21:00' GROUP BY name ORDER BY days DESC, name;",
        },
        { sql: 'SELECT * FROM black_late_days;' },
      ],
      note: `${LATE.map(([n, d]) => `${n} ${d}일`).join(', ')}. 시각은 'HH:MM' 글자라서 그대로 비교해도 순서가 맞아요.`,
    },
    {
      label: '표 black_comp_leave(name, days): 야근 3일 이상인 사람만',
      hint: '`CREATE TABLE black_comp_leave AS SELECT name, days FROM black_late_days WHERE days >= 3;`',
      check: [
        {
          sql: 'SELECT name, days FROM black_comp_leave ORDER BY name',
          rows: LATE.filter(([, d]) => d >= 3)
            .map(([n, d]) => [n, String(d)])
            .sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
        },
      ],
      solve: [{ sql: 'CREATE TABLE black_comp_leave AS SELECT name, days FROM black_late_days WHERE days >= 3;' }],
      note: '뷰를 표의 재료로 쓰면, 기준(21시 · 3일)이 바뀌어도 고칠 곳이 한 군데예요.',
    },
  ],
}

// ── 주말 핫픽스 ──

const ORDER_CONF = 'retry = 3\ntimeout = 5s\n'
const BROKEN_CONF = 'retry = 0\ntimeout = 5s\n'
const COUPON = 'export const coupon = (c) => c.name\n'
const POSTMORTEM = '원인: 리뷰 없이 주말에 retry = 0 으로 바꿈\n조치: 그 커밋을 revert\n'

const weekendHotfix: BlackSpec = {
  id: 'black-weekend-hotfix',
  title: '토요일 밤의 핫픽스',
  summary: '리뷰 없이 주말에 들어간 "핫픽스" 만 git revert 로 되돌리고, 짧은 회고 postmortem.md 를 main 에 커밋한다.',
  rank: 'mid',
  skill: 'Git',
  chapter: 'collab-revert',
  culture: '리뷰 없는 주말 배포를 하지 않는다',
  names: ['postmortem.md'],
  order:
    '월요일 아침부터 주문 실패가 쏟아져요. 토요일에 내가 급하게 하나 고친 게 있긴 한데… 아무튼 빨리 고쳐요. 회고 같은 건 필요 없어요.',
  advice:
    '`git log --oneline` 에서 "hotfix: 주말 긴급 수정" 을 찾아요. 그 뒤 커밋(쿠폰)은 살려야 하니까 그것만 `git revert`. 회고는 짧게라도 남겨요. 비난이 아니라 기록이에요.',
  done: [
    '…retry 0 이 내가 넣은 거였네요. 회고, 팀에 공유해요. 내 이름 빼고.',
    '사람 이름 대신 원인과 조치. 그게 좋은 회고예요. 주말 배포 금지도 이제 규칙이 됐어요.',
  ],
  files: ANSWERS,
  setup: [
    {
      git: {
        commits: [
          { message: 'feat: 주문 재시도 설정', files: { 'conf/order.conf': ORDER_CONF } },
          { message: 'feat: 주문 알림', files: { 'src/notify.js': 'export const notify = () => true\n' } },
          { message: 'hotfix: 주말 긴급 수정', files: { 'conf/order.conf': BROKEN_CONF } },
          { message: 'feat: 쿠폰 이름 표시', files: { 'src/coupon.js': COUPON } },
        ],
      },
    },
  ],
  steps: [
    {
      label: '"hotfix: 주말 긴급 수정" 만 되돌리기 (기록은 남기고, 쿠폰 커밋은 살리고)',
      hint: '`git log --oneline` 에서 해시를 찾아 `git revert <해시>` (지금보다 한 칸 전이면 `HEAD~1`)',
      check: [
        { git: { ref: 'main', file: 'conf/order.conf', equals: ORDER_CONF } },
        { git: { ref: 'main', file: 'src/coupon.js', equals: COUPON } },
        { gitRef: { ref: 'main', contains: 'hotfix: 주말 긴급 수정' } },
      ],
      solve: [{ sh: 'git log --oneline' }, { sh: 'git revert HEAD~1' }, { sh: 'cat conf/order.conf' }],
      note: 'retry 가 다시 3. 잘못된 커밋도, 되돌린 커밋도 기록에 남아요.',
    },
    {
      label: 'postmortem.md: "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈", "조치: 그 커밋을 revert"',
      hint: '`echo "원인: …" > postmortem.md`, 다음 줄은 `>>`',
      check: [{ file: 'postmortem.md', equals: POSTMORTEM }],
      solve: [
        { sh: 'echo "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈" > postmortem.md' },
        { sh: 'echo "조치: 그 커밋을 revert" >> postmortem.md' },
      ],
      note: '누가 했는지가 아니라 무엇이 왜 일어났는지.',
    },
    {
      label: 'postmortem.md 를 main 에 커밋',
      hint: '`git add postmortem.md` → `git commit -m "docs: 주말 핫픽스 회고"`',
      check: [{ git: { ref: 'main', file: 'postmortem.md', equals: POSTMORTEM } }],
      solve: [{ sh: 'git add postmortem.md' }, { sh: 'git commit -m "docs: 주말 핫픽스 회고"' }],
      note: '회고가 저장소에 있으면 다음 사람이 같은 실수를 안 해요.',
    },
  ],
}

// ── 요청 폭탄 ──

const REQUESTS: [string, string, number, number][] = [
  ['R1', '마도진', 8, 4],
  ['R2', '영업팀', 2, 6],
  ['R3', '마도진', 5, 5],
  ['R4', 'CS팀', 1, 4],
  ['R5', '마도진', 13, 8],
  ['R6', '마케팅', 3, 9],
  ['R7', '마도진', 2, 2],
  ['R8', 'CS팀', 4, 10],
]
const worth = (r: (typeof REQUESTS)[number]) => r[3] / r[2] >= 2

const requestFlood: BlackSpec = {
  id: 'black-request-flood',
  title: '오늘 들어온 요청 여덟 개',
  summary: '요청 목록에서 마도진의 요청 수를 세고, 가치 ÷ 공수가 2 이상인 요청만 이번 스프린트로 고른다.',
  rank: 'mid',
  skill: 'Linux',
  chapter: 'lead-planning',
  culture: '요청은 백로그로 받고, 가치 대비 공수로 고른다',
  order: '`requests.txt` 에 오늘 들어온 요청 있어요. 전부 이번 스프린트에 넣어요. 특히 내 거. 내 건 다 급해요.',
  advice:
    '열은 번호 · 요청자 · 공수 · 가치예요. 가치를 공수로 나눠 2 이상인 것부터 하자고 숫자로 말해 봐요. 실장님 요청도 같은 기준으로요.',
  done: [
    '…내 요청이 하나만 들어갔네요. 기준이 그렇다면, 할 말은 없어요.',
    '같은 자로 재니까 아무도 억울하지 않아요. 백로그 회의, 다음 주부터 정례로 한대요.',
  ],
  files: {
    ...ANSWERS,
    'requests.txt': REQUESTS.map((r) => r.join(' ')).join('\n') + '\n',
  },
  steps: [
    {
      label: '마도진이 넣은 요청 수 → answers/devil.txt',
      hint: '`grep -c 마도진 requests.txt`',
      check: [{ answer: String(REQUESTS.filter((r) => r[1] === '마도진').length), file: 'answers/devil.txt' }],
      solve: [{ sh: 'grep -c 마도진 requests.txt > answers/devil.txt' }],
      note: '여덟 개 중 네 개. 급하다는 말만으로는 순서를 정할 수 없어요.',
    },
    {
      label: '가치 ÷ 공수가 2 이상인 요청 번호 → answers/sprint.txt',
      hint: "`awk '$4 / $3 >= 2 {print $1}' requests.txt`",
      check: [{ lines: { file: 'answers/sprint.txt', equals: REQUESTS.filter(worth).map((r) => r[0]) } }],
      solve: [{ sh: "awk '$4 / $3 >= 2 {print $1}' requests.txt > answers/sprint.txt" }],
      note: '적게 들고 많이 돌려주는 일부터.',
    },
    {
      label: '나머지 요청 번호 → answers/backlog.txt',
      hint: "`awk '$4 / $3 < 2 {print $1}' requests.txt`",
      check: [{ lines: { file: 'answers/backlog.txt', equals: REQUESTS.filter((r) => !worth(r)).map((r) => r[0]) } }],
      solve: [{ sh: "awk '$4 / $3 < 2 {print $1}' requests.txt > answers/backlog.txt" }],
      note: '버리는 게 아니라 백로그. 다음 스프린트에 다시 잴 거예요.',
    },
  ],
}

// ── 당직표 ──

const ROSTER: [number, string][] = [
  [1, '태식'],
  [2, '지훈'],
  [3, '태식'],
  [4, '태식'],
  [5, '유나'],
  [6, '태식'],
  [7, '서준'],
  [8, '태식'],
]
const NEXT = ['9 지훈', '10 유나', '11 서준', '12 태식']

const oncallRoster: BlackSpec = {
  id: 'black-oncall-roster',
  title: '여덟 주 중 다섯 주',
  summary: '당직표에서 한 사람에게 몰린 당직을 세고, 다음 4주는 네 사람이 한 주씩 돌아가게 짠다.',
  rank: 'senior',
  skill: 'Linux',
  chapter: 'incident-runbook',
  culture: '당직은 한 사람에게 몰지 않고 돌아가며 선다',
  names: ['next.txt'],
  order: '다음 달 당직표도 지금처럼 가요. 태식 씨가 잘하잖아요. 굳이 바꿀 필요 없어요.',
  advice: '`oncall.txt` 는 주 · 이름이에요. 한 사람이 몇 주를 섰는지 세어 봐요. 잘하는 사람이 먼저 지쳐요.',
  done: [
    '…다섯 주. 태식 씨가 아무 말도 안 해서 몰랐어요. 다음 달부터 돌아가며 서요.',
    '말 안 하는 사람의 몫을 숫자가 대신 말해 줬어요. 태식 씨가 고맙대요.',
  ],
  files: {
    ...ANSWERS,
    'oncall.txt': ROSTER.map((r) => r.join(' ')).join('\n') + '\n',
  },
  steps: [
    {
      label: '당직을 가장 많이 선 사람 → answers/most.txt',
      hint: "`awk '{print $2}' oncall.txt | sort | uniq -c | sort -rn | head -1`",
      check: [{ answer: '태식', file: 'answers/most.txt' }],
      solve: [
        {
          sh: "awk '{print $2}' oncall.txt | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/most.txt",
        },
      ],
      note: '세는 건 sort → uniq -c → sort -rn. 로그에서 쓰던 그 줄이에요.',
    },
    {
      label: '그 사람이 선 주 수 → answers/weeks.txt',
      hint: '`grep -c 태식 oncall.txt`',
      check: [{ answer: String(ROSTER.filter((r) => r[1] === '태식').length), file: 'answers/weeks.txt' }],
      solve: [{ sh: 'grep -c 태식 oncall.txt > answers/weeks.txt' }],
      note: '여덟 주 중 다섯 주. 이러면 장애보다 사람이 먼저 쓰러져요.',
    },
    {
      label: `next.txt: 다음 4주 "${NEXT.join('", "')}" (한 줄에 한 주)`,
      hint: '`echo "9 지훈" > next.txt`, 나머지는 `>>` 로 한 줄씩',
      check: [{ lines: { file: 'next.txt', equals: NEXT } }],
      solve: NEXT.map((l, i) => ({ sh: `echo "${l}" ${i ? '>>' : '>'} next.txt` })),
      note: '네 사람이 한 주씩. 태식 씨는 마지막 주로.',
    },
  ],
}

// ── 장애 은폐 ──

const API_LOG: [string, number][] = [
  ['02:10', 200],
  ['02:14', 200],
  ['02:21', 503],
  ['02:22', 503],
  ['02:25', 500],
  ['02:31', 200],
  ['02:40', 502],
  ['02:44', 200],
  ['02:50', 200],
]
const ERRORS = API_LOG.filter(([, s]) => s >= 500)
const NOTICE = `등급 SEV2\n시작 ${ERRORS[0]![0]}\n오류 ${ERRORS.length}건\n`
const NOTICE_FILE = 'status/2026-12-night.md'

const hiddenOutage: BlackSpec = {
  id: 'black-hidden-outage',
  title: '없던 장애',
  summary: '새벽 로그에서 5xx 를 세고 시작 시각을 찾아, 장애 공지를 status/ 에 써서 main 에 커밋한다.',
  rank: 'senior',
  skill: 'Linux',
  chapter: 'incident-postmortem',
  culture: '장애는 숨기지 않고 공지한다',
  names: [NOTICE_FILE],
  order: '새벽에 잠깐 튄 거, 고객은 모를 거예요. 공지 같은 거 쓰지 마요. 위에서 물어보면 "이상 없음" 이에요.',
  advice:
    '고객은 이미 알아요. 우리가 먼저 말하는 게 신뢰예요. `logs/api.log` 는 시각 · 상태 코드예요. 500 이상이 오류예요.',
  done: [
    '…공지 나가고 문의가 오히려 줄었네요. 이해가 안 되지만, 숫자는 그래요.',
    '숨기면 다음 장애 때 아무도 믿지 않아요. 오늘 이 회사에 상태 페이지가 생겼어요.',
  ],
  files: {
    ...ANSWERS,
    'logs/api.log': API_LOG.map((l) => l.join(' ')).join('\n') + '\n',
  },
  setup: [{ git: { commits: [{ message: 'docs: 상태 페이지', files: { 'status/README.md': '# 서비스 상태\n' } }] } }],
  steps: [
    {
      label: '상태 코드 500 이상인 줄 수 → answers/errors.txt',
      hint: "`awk '$2 >= 500' logs/api.log | wc -l`",
      check: [{ answer: String(ERRORS.length), file: 'answers/errors.txt' }],
      solve: [{ sh: "awk '$2 >= 500' logs/api.log | wc -l > answers/errors.txt" }],
      note: `${ERRORS.length}건. "잠깐 튄 것" 이 아니에요.`,
    },
    {
      label: '첫 오류 시각 → answers/start.txt',
      hint: "`awk '$2 >= 500 {print $1}' logs/api.log | head -1`",
      check: [{ answer: ERRORS[0]![0], file: 'answers/start.txt' }],
      solve: [{ sh: "awk '$2 >= 500 {print $1}' logs/api.log | head -1 > answers/start.txt" }],
      note: '언제부터였는지가 공지의 첫 줄이에요.',
    },
    {
      label: `${NOTICE_FILE}: "등급 SEV2", "시작 ${ERRORS[0]![0]}", "오류 ${ERRORS.length}건" 세 줄을 main 에 커밋`,
      hint: '`echo` 로 세 줄을 쓰고 `git add` → `git commit -m "docs: 새벽 장애 공지"`',
      check: [{ git: { ref: 'main', file: NOTICE_FILE, equals: NOTICE } }],
      solve: [
        ...NOTICE.trimEnd()
          .split('\n')
          .map((l, i) => ({ sh: `echo "${l}" ${i ? '>>' : '>'} ${NOTICE_FILE}` })),
        { sh: `git add ${NOTICE_FILE}` },
        { sh: 'git commit -m "docs: 새벽 장애 공지"' },
      ],
      note: '등급 · 시작 · 규모. 공지는 짧고 정확하면 돼요.',
    },
  ],
}

// ── 채용 근거 ──

const TEAMS: Record<string, number[]> = {
  결제팀: [58, 61, 55, 60],
  앱팀: [44, 46, 42, 48],
  운영팀: [54, 57, 53, 56],
}
const avgOf = (h: number[]) => Math.round(h.reduce((a, b) => a + b, 0) / h.length)
const HOURS_SQL = `DROP VIEW IF EXISTS black_team_load CASCADE;
DROP TABLE IF EXISTS black_hiring;
DROP TABLE IF EXISTS black_team_hours;
CREATE TABLE black_team_hours (team TEXT, week INT, hours INT);
INSERT INTO black_team_hours VALUES ${Object.entries(TEAMS)
  .flatMap(([t, hs]) => hs.map((h, i) => `('${t}', ${i + 1}, ${h})`))
  .join(', ')};
CREATE TABLE black_hiring (team TEXT, people INT);`

const hiringCase: BlackSpec = {
  id: 'black-hiring-case',
  title: '야근 말고 채용',
  summary: '팀별 주 평균 근무 시간 뷰를 만들고, 평균 52시간을 넘는 팀마다 채용 요청 한 명씩을 black_hiring 에 넣는다.',
  rank: 'lead',
  skill: 'SQL',
  chapter: 'lead-metrics',
  tool: 'sql',
  culture: '사람이 모자라면 야근 대신 채용으로 푼다',
  names: ['black_team_load', 'black_hiring'],
  order:
    '채용 예산 없어요. 지금 인원으로 다음 분기 두 배 해요. 다들 조금씩만 더 남으면 돼요. `black_team_hours` 보면 아직 여유 있잖아요.',
  advice:
    '주 52시간이 넘는 팀은 이미 여유가 없어요. 팀별 평균을 뷰로 만들어 숫자로 채용을 요청해 봐요. 리드의 일이에요.',
  done: [
    '…결제팀 61시간 찍힌 주가 있었네요. 대표님께 채용 두 명 올렸어요. 이번엔 통과시킬게요.',
    '야근으로 버티는 회사에서 사람을 뽑는 회사로. 리드가 숫자로 바꾼 거예요.',
  ],
  setup: [{ sql: HOURS_SQL }],
  steps: [
    {
      label: '뷰 black_team_load(team, avg_hours): 팀별 주 평균(반올림 정수), 많은 순',
      hint: '`CREATE VIEW black_team_load AS SELECT team, ROUND(AVG(hours)) AS avg_hours FROM black_team_hours GROUP BY team ORDER BY avg_hours DESC;`',
      check: [
        {
          sql: 'SELECT team, avg_hours::int FROM black_team_load',
          rows: Object.entries(TEAMS)
            .map(([t, h]) => [t, String(avgOf(h))])
            .sort((a, b) => Number(b[1]) - Number(a[1])),
        },
      ],
      solve: [
        {
          sql: 'CREATE VIEW black_team_load AS SELECT team, ROUND(AVG(hours)) AS avg_hours FROM black_team_hours GROUP BY team ORDER BY avg_hours DESC;',
        },
        { sql: 'SELECT * FROM black_team_load;' },
      ],
      note: Object.entries(TEAMS)
        .map(([t, h]) => `${t} ${avgOf(h)}시간`)
        .join(', '),
    },
    {
      label: '평균 52시간 넘는 팀마다 black_hiring 에 (팀, 1)',
      hint: '`INSERT INTO black_hiring SELECT team, 1 FROM black_team_load WHERE avg_hours > 52;`',
      check: [
        {
          sql: 'SELECT team, people FROM black_hiring ORDER BY team',
          rows: Object.entries(TEAMS)
            .filter(([, h]) => avgOf(h) > 52)
            .map(([t]) => [t, '1'])
            .sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
        },
      ],
      solve: [{ sql: 'INSERT INTO black_hiring SELECT team, 1 FROM black_team_load WHERE avg_hours > 52;' }],
      note: '근거가 뷰에 있으니, 다음 분기에도 같은 쿼리로 다시 물어볼 수 있어요.',
    },
  ],
}

// ── 일하는 방식 합의서 ──

const AGREEMENT = [
  '- 퇴근 후 연락은 다음 날 아침에 답한다',
  '- 주말 배포는 하지 않는다',
  '- 야근한 날은 대체휴가로 갚는다',
  '- 장애는 숨기지 않고 공지한다',
]
const AGREEMENT_TEXT = AGREEMENT.join('\n') + '\n'
const CULTURE_BRANCH = 'culture/agreement'

const workingAgreement: BlackSpec = {
  id: 'black-working-agreement',
  title: '우리가 일하는 방식',
  summary: `팀이 함께 정한 네 줄 합의서 AGREEMENT.md 를 ${CULTURE_BRANCH} 브랜치에 커밋하고 main 에 머지한다.`,
  rank: 'lead',
  skill: 'Git',
  chapter: 'collab-merge',
  culture: '일하는 방식을 합의서로 남겨 모두가 지킨다',
  names: [CULTURE_BRANCH, 'AGREEMENT.md'],
  order: '팀에서 무슨 합의서를 만들었다면서요? 좋아요, 올려 봐요. 대신 일정에 지장 주면 바로 내려요.',
  advice: `팀 회의에서 나온 네 줄이에요. \`${CULTURE_BRANCH}\` 브랜치에서 AGREEMENT.md 로 커밋하고, 리뷰 받은 셈 치고 main 에 머지해요. 이건 당신이 바꾼 것들의 목록이기도 해요.`,
  done: [
    '…주말 배포 금지라. 내가 제일 많이 어겼던 거네요. 나도 지킬게요.',
    '처음 이 회사에 왔을 때를 생각하면, 정말 많이 바뀌었어요. 당신 덕분이에요.',
  ],
  setup: [{ git: { commits: [{ message: 'docs: 팀 소개', files: { 'README.md': '# 개발팀\n' } }] } }],
  steps: [
    {
      label: `${CULTURE_BRANCH} 브랜치에 AGREEMENT.md (네 줄: ${AGREEMENT.map((l) => `"${l}"`).join(', ')}) 커밋`,
      hint: `\`git switch -c ${CULTURE_BRANCH}\` → \`echo\` 로 한 줄씩 → \`git add AGREEMENT.md\` → \`git commit\``,
      check: [{ git: { ref: CULTURE_BRANCH, file: 'AGREEMENT.md', equals: AGREEMENT_TEXT } }],
      solve: [
        { sh: `git switch -c ${CULTURE_BRANCH}` },
        ...AGREEMENT.map((l, i) => ({ sh: `echo "${l}" ${i ? '>>' : '>'} AGREEMENT.md` })),
        { sh: 'git add AGREEMENT.md' },
        { sh: 'git commit -m "docs: 팀 합의서"' },
      ],
      note: '말로 한 약속은 바쁜 날 잊혀요. 저장소에 있는 약속은 남아요.',
    },
    {
      label: 'main 에 머지',
      hint: `\`git switch main\` → \`git merge ${CULTURE_BRANCH}\``,
      check: [{ git: { ref: 'main', file: 'AGREEMENT.md', equals: AGREEMENT_TEXT } }],
      solve: [{ sh: 'git switch main' }, { sh: `git merge ${CULTURE_BRANCH}` }],
      note: '이제 이 회사의 규칙이에요.',
    },
  ],
}

// ── 인수인계 없는 퇴사자 코드 (G-9e) ──

const CRONTAB = '30 2 * * * /opt/settle/settle.sh\n'
const MANUAL = '# 매월 1일: rates.csv 를 재무팀 메일 받아 손으로 바꿔야 함 (안 하면 지난달 요율)'
const SETTLE_SH = `#!/bin/sh
# 정산 배치 (만든 사람: 퇴사)
${MANUAL}
cat rates.csv > /tmp/rates
echo "정산 끝" >> out/settle.log
`
const HANDOVER = ['- 실행: 매일 02:30', '- 입력: rates.csv', '- 수동: 매월 1일 rates.csv 갱신']

const noHandover: BlackSpec = {
  id: 'black-no-handover',
  title: '인수인계 없는 퇴사자 코드',
  summary:
    '말없이 떠난 사람의 정산 배치를 떠안았다. 언제 돌고, 무엇을 읽고, 손으로 할 일이 무엇인지 찾아 HANDOVER.md 에 남긴다.',
  rank: 'intern',
  skill: 'Linux',
  chapter: 'linux-cron',
  culture: '퇴사할 때는 인수인계 문서를 남긴다',
  names: ['HANDOVER.md'],
  order:
    '정산 배치 만든 사람 그만뒀어요. 인수인계? 그런 거 없어요. 오늘부터 당신 거예요. 내일 아침 정산 틀리면 당신 책임이에요.',
  advice:
    '`crontab.txt` 가 언제 도는지, `settle.sh` 의 주석이 손으로 할 일을 알려 줘요. 찾은 걸 문서로 남기면 다음 사람은 같은 고생을 안 해요.',
  done: [
    '…매월 1일에 손으로? 몰랐어요. 그 문서 팀 위키에도 올려요.',
    '이제 누가 떠나도 HANDOVER.md 부터 쓰자고 했어요. 첫 문서가 당신 거예요.',
  ],
  files: { ...ANSWERS, 'crontab.txt': CRONTAB, 'settle.sh': SETTLE_SH, 'rates.csv': 'grade,rate\nA,0.012\nB,0.018\n' },
  steps: [
    {
      label: '배치가 도는 시각 (HH:MM) → answers/time.txt',
      hint: 'crontab 은 "분 시 일 월 요일" 순서예요. `cat crontab.txt` 의 "30 2" 는 2시 30분: `echo 02:30 > answers/time.txt`',
      check: [{ answer: '02:30', file: 'answers/time.txt' }],
      solve: [{ sh: 'cat crontab.txt' }, { sh: 'echo 02:30 > answers/time.txt' }],
      note: '매일 새벽 2시 30분. 첫 칸이 분, 둘째 칸이 시예요.',
    },
    {
      label: '손으로 해야 하는 일이 적힌 줄 → answers/manual.txt',
      hint: "`grep '손으로' settle.sh > answers/manual.txt`",
      check: [{ answer: MANUAL, file: 'answers/manual.txt' }],
      solve: [{ sh: "grep '손으로' settle.sh > answers/manual.txt" }],
      note: '자동인 줄 알았던 배치에 사람이 할 일이 숨어 있었어요. 이걸 모르면 다음 달 정산이 틀려요.',
    },
    {
      label: `HANDOVER.md 세 줄: "${HANDOVER.join('", "')}"`,
      hint: `\`echo "${HANDOVER[0]}" > HANDOVER.md\` 다음 두 줄은 \`>>\` 로 덧붙여요.`,
      check: [{ lines: { file: 'HANDOVER.md', equals: HANDOVER } }],
      solve: [
        { sh: `echo "${HANDOVER[0]}" > HANDOVER.md` },
        { sh: `echo "${HANDOVER[1]}" >> HANDOVER.md` },
        { sh: `echo "${HANDOVER[2]}" >> HANDOVER.md` },
      ],
      note: '언제 · 무엇을 · 사람이 할 일. 세 줄이면 다음 사람이 새벽에 전화받지 않아요.',
    },
  ],
}

// ── 문서 없는 레거시 (G-9e) ──

const MAIN_PY =
  "import os\n\nPORT = int(os.environ.get('PORT', '8080'))\n\nif __name__ == '__main__':\n    print('정산 리포트', PORT)\n"
const OLD_PY = "if __name__ == '__main__':\n    print('옛 마이그레이션')\n"
const README = ['# 정산 리포트', '실행: python3 app/main.py', '포트: PORT (기본 8080)']
const README_TEXT = README.join('\n') + '\n'

const legacyNoDoc: BlackSpec = {
  id: 'black-legacy-nodoc',
  title: '문서 없는 레거시',
  summary:
    'README 하나 없는 정산 리포트 저장소를 받았다. 진짜 진입점과 설정을 찾아 README.md 를 쓰고 main 에 커밋한다.',
  rank: 'junior',
  skill: 'Git',
  chapter: 'git-commands',
  culture: '저장소에는 README 부터 둔다',
  names: ['README.md'],
  order: '리포트 저장소 이거 어떻게 돌리는지 아는 사람이 없어요. 내일 데모예요. 돌려 놔요.',
  advice:
    '`__main__` 이 있는 파일이 둘이에요. 어느 쪽이 살아 있는지는 `git log --oneline` 이 알려 줘요. 찾은 건 README 로 남겨요.',
  done: [
    '돌아가네요. …README 도 있네? 다음부터 저장소 만들면 README 부터 쓰라고 해요.',
    '"어떻게 돌려요?" 질문이 이 저장소에선 사라졌어요.',
  ],
  files: ANSWERS,
  setup: [
    {
      git: {
        commits: [
          { message: 'feat: 정산 마이그레이션', files: { 'scripts/old_migrate.py': OLD_PY } },
          {
            message: 'feat: 정산 리포트 서버',
            files: { 'app/main.py': MAIN_PY, 'app/util.py': 'def won(n):\n    return f"{n}원"\n' },
          },
          {
            message: 'chore: scripts/old_migrate.py 는 더 이상 안 씀 (app/main.py 로 옮김)',
            files: { 'scripts/DEPRECATED': 'old_migrate.py 안 씀\n' },
          },
        ],
      },
    },
  ],
  steps: [
    {
      label: '진짜 진입점 파일 경로 → answers/entry.txt',
      hint: '`grep -rl __main__ .` 로 후보를 찾고, `git log --oneline` 에서 안 쓰는 쪽을 빼요. 답: `echo app/main.py > answers/entry.txt`',
      check: [{ answer: 'app/main.py', file: 'answers/entry.txt' }],
      solve: [
        { sh: 'grep -rl __main__ .' },
        { sh: 'git log --oneline' },
        { sh: 'echo app/main.py > answers/entry.txt' },
      ],
      note: '후보는 둘, 살아 있는 건 하나. 커밋 기록이 문서 대신이었어요.',
    },
    {
      label: `README.md 세 줄: "${README.join('", "')}"`,
      hint: `\`cat app/main.py\` 로 PORT 기본값을 보고, \`echo "${README[0]}" > README.md\` 다음 줄은 \`>>\`.`,
      check: [{ file: 'README.md', equals: README_TEXT }],
      solve: [
        { sh: 'cat app/main.py' },
        { sh: `echo "${README[0]}" > README.md` },
        { sh: `echo "${README[1]}" >> README.md` },
        { sh: `echo "${README[2]}" >> README.md` },
      ],
      note: '무엇인지 · 어떻게 돌리는지 · 무엇을 설정하는지.',
    },
    {
      label: 'README.md 를 main 에 커밋',
      hint: '`git add README.md` → `git commit -m "docs: README 추가"`',
      check: [{ git: { ref: 'main', file: 'README.md', equals: README_TEXT } }],
      solve: [{ sh: 'git add README.md' }, { sh: 'git commit -m "docs: README 추가"' }],
      note: '다음 사람은 저장소를 열자마자 돌릴 수 있어요.',
    },
  ],
}

// ── 운영 DB 직접 수정 지시 (G-9e) ──

const CUSTOMERS: [number, string, number, string][] = [
  [1, '가람', 720000, 'BASIC'],
  [2, '나래', 130000, 'BASIC'],
  [3, '다솜', 510000, 'BASIC'],
  [4, '라온', 480000, 'BASIC'],
  [5, '마루', 900000, 'BASIC'],
  [6, '바다', 20000, 'BASIC'],
  [7, '사랑', 500000, 'BASIC'],
  [8, '아라', 260000, 'BASIC'],
]
const VIP_MIN = 500000
const VIPS = CUSTOMERS.filter((c) => c[2] >= VIP_MIN)
const VIP_SQL = `UPDATE black_customers SET grade = 'VIP' WHERE spent >= ${VIP_MIN};`
const CUSTOMERS_SQL = `DROP TABLE IF EXISTS black_customers_backup;
DROP TABLE IF EXISTS black_customers;
CREATE TABLE black_customers (id INT, name TEXT, spent INT, grade TEXT);
INSERT INTO black_customers VALUES ${CUSTOMERS.map((c) => `(${c[0]}, '${c[1]}', ${c[2]}, '${c[3]}')`).join(', ')};`

const prodDbOrder: BlackSpec = {
  id: 'black-prod-db-order',
  title: '운영 DB, 지금 바로 고쳐요',
  summary:
    '"지난달 50만원 이상 쓴 고객을 VIP 로, 운영 DB 에서 지금 바로" 라는 지시. 바로 UPDATE 하는 대신 대상 수를 세고, 백업 표를 만들고, 변경 SQL 을 파일로 남긴 뒤 실행한다.',
  rank: 'mid',
  skill: 'SQL',
  chapter: 'sql-change',
  tool: 'sql',
  culture: '운영 DB 는 백업과 기록이 있는 변경으로만 바꾼다',
  names: ['black_customers_backup', 'migrations/001_vip.sql'],
  order:
    "VIP 이벤트 오늘 시작이에요. 운영 DB 들어가서 `UPDATE black_customers SET grade = 'VIP'` 바로 쳐요. 리뷰? 그럴 시간 없어요.",
  advice:
    '그 문장엔 WHERE 가 없어서 전부 VIP 가 돼요. 거절하지 말고 안전하게 해요: 대상을 세고, 백업하고, 변경을 파일로 남긴 다음에 실행해요. 5분이면 돼요.',
  done: [
    '…WHERE 없었으면 여덟 명 다 VIP 될 뻔했네요. 백업 표 있으니 됐어요.',
    '운영 DB 는 이제 migrations/ 에 파일이 있어야 바꾼다는 규칙이 생겼어요.',
  ],
  files: { ...ANSWERS, 'migrations/README.md': '운영 DB 변경 SQL 을 여기에 둬요.\n' },
  setup: [{ sql: CUSTOMERS_SQL }],
  steps: [
    {
      label: `바꿀 고객 수 (spent ≥ ${VIP_MIN}) → answers/count.txt`,
      hint: `SQL: \`SELECT COUNT(*) FROM black_customers WHERE spent >= ${VIP_MIN};\` 그 숫자를 터미널에서 \`echo ${VIPS.length} > answers/count.txt\``,
      check: [{ answer: String(VIPS.length), file: 'answers/count.txt' }],
      solve: [
        { sql: `SELECT COUNT(*) FROM black_customers WHERE spent >= ${VIP_MIN};` },
        { sh: `echo ${VIPS.length} > answers/count.txt` },
      ],
      note: `여덟 명 중 ${VIPS.length}명. WHERE 없는 UPDATE 는 여덟 명을 다 바꿔요.`,
    },
    {
      label: '백업 표 black_customers_backup (지금 그대로)',
      hint: '`CREATE TABLE black_customers_backup AS SELECT * FROM black_customers;`',
      check: [
        {
          sql: "SELECT COUNT(*), SUM(CASE WHEN grade = 'BASIC' THEN 1 ELSE 0 END) FROM black_customers_backup",
          rows: [[String(CUSTOMERS.length), String(CUSTOMERS.length)]],
        },
      ],
      solve: [{ sql: 'CREATE TABLE black_customers_backup AS SELECT * FROM black_customers;' }],
      note: '되돌릴 길을 먼저 만들어요.',
    },
    {
      label: 'migrations/001_vip.sql 에 변경 SQL 을 남기고, 그대로 실행',
      hint: `터미널: \`echo "${VIP_SQL}" > migrations/001_vip.sql\` → SQL 콘솔에서 같은 문장 실행.`,
      check: [
        { file: 'migrations/001_vip.sql', contains: `WHERE spent >= ${VIP_MIN}` },
        {
          sql: "SELECT name FROM black_customers WHERE grade = 'VIP' ORDER BY id",
          rows: VIPS.map((c) => [c[1]]),
        },
      ],
      solve: [{ sh: `echo "${VIP_SQL}" > migrations/001_vip.sql` }, { sql: VIP_SQL }],
      note: '파일로 남긴 변경은 리뷰할 수 있고, 다음 사람이 무엇이 언제 바뀌었는지 알아요.',
    },
  ],
}

// ── 한 번도 복구해 본 적 없는 백업 (G-9e) ──

/** Twelve orders, every other day from 2026-11-20. */
const ORDERS: [number, string, number][] = Array.from({ length: 12 }, (_, i) => [
  i + 1,
  new Date(Date.UTC(2026, 10, 20 + i * 2)).toISOString().slice(0, 10),
  12000 + ((i * 3700) % 9000),
])
const BACKUP_UNTIL = '2026-11-26'
const BACKED = ORDERS.filter((o) => o[1] <= BACKUP_UNTIL)
const LAST_BACKUP = BACKED.at(-1)![1]
const MISSING = ORDERS.length - BACKED.length
const ORDERS_SQL = `DROP TABLE IF EXISTS black_orders_backup_new;
DROP TABLE IF EXISTS black_orders_backup;
DROP TABLE IF EXISTS black_orders;
CREATE TABLE black_orders (id INT, day TEXT, amount INT);
INSERT INTO black_orders VALUES ${ORDERS.map((o) => `(${o[0]}, '${o[1]}', ${o[2]})`).join(', ')};
CREATE TABLE black_orders_backup AS SELECT * FROM black_orders WHERE day <= '${BACKUP_UNTIL}';`

const untestedBackup: BlackSpec = {
  id: 'black-untested-backup',
  title: '백업 정상이라고 써요',
  summary:
    '감사 자료에 "백업 정상" 이라고 쓰라는 지시. 백업 표를 원본과 맞춰 보니 2주 전에 멈춰 있다. 멈춘 날과 빠진 주문 수를 찾고, 새 백업을 떠서 원본과 같은지 확인한다.',
  rank: 'senior',
  skill: 'SQL',
  chapter: 'sql-restore',
  tool: 'sql',
  culture: '백업은 복구해 봐야 백업이다',
  names: ['black_orders_backup_new'],
  order: '감사 자료에 "백업: 매일 정상" 한 줄만 쓰면 돼요. 백업 매일 돈다고 들었어요. 확인? 그럴 시간 없어요.',
  advice: '"돈다" 와 "되살릴 수 있다" 는 달라요. 백업 표의 마지막 날짜를 원본과 비교해 보세요. 숫자 두 개면 충분해요.',
  done: [
    '…2주 동안 백업이 없었다고요? 감사에 그대로 쓰면 지적받겠네요. 새 백업 있으니 조치 완료로 써요.',
    '이제 매주 금요일 복구 확인이 당번 일이 됐어요.',
  ],
  files: ANSWERS,
  setup: [{ sql: ORDERS_SQL }],
  steps: [
    {
      label: '백업 표의 마지막 날짜 → answers/last_backup.txt',
      hint: `SQL: \`SELECT MAX(day) FROM black_orders_backup;\` 터미널: \`echo ${LAST_BACKUP} > answers/last_backup.txt\``,
      check: [{ answer: LAST_BACKUP, file: 'answers/last_backup.txt' }],
      solve: [
        { sql: 'SELECT MAX(day) FROM black_orders_backup;' },
        { sh: `echo ${LAST_BACKUP} > answers/last_backup.txt` },
      ],
      note: `원본은 ${ORDERS.at(-1)![1]} 까지 있는데 백업은 ${LAST_BACKUP} 에서 멈췄어요.`,
    },
    {
      label: '백업에 없는 주문 수 → answers/missing.txt',
      hint: `\`SELECT COUNT(*) FROM black_orders WHERE id NOT IN (SELECT id FROM black_orders_backup);\` → \`echo ${MISSING} > answers/missing.txt\``,
      check: [{ answer: String(MISSING), file: 'answers/missing.txt' }],
      solve: [
        { sql: 'SELECT COUNT(*) FROM black_orders WHERE id NOT IN (SELECT id FROM black_orders_backup);' },
        { sh: `echo ${MISSING} > answers/missing.txt` },
      ],
      note: `${MISSING}건. 오늘 원본이 날아가면 이만큼 사라져요.`,
    },
    {
      label: '새 백업 표 black_orders_backup_new: 원본과 건수 · 합계가 같게',
      hint: '`CREATE TABLE black_orders_backup_new AS SELECT * FROM black_orders;` 다음 `SELECT COUNT(*), SUM(amount)` 를 둘에 돌려 비교해요.',
      check: [
        {
          sql: 'SELECT COUNT(*), SUM(amount) FROM black_orders_backup_new',
          rows: [[String(ORDERS.length), String(ORDERS.reduce((a, o) => a + o[2], 0))]],
        },
      ],
      solve: [
        { sql: 'CREATE TABLE black_orders_backup_new AS SELECT * FROM black_orders;' },
        { sql: 'SELECT COUNT(*), SUM(amount) FROM black_orders;' },
        { sql: 'SELECT COUNT(*), SUM(amount) FROM black_orders_backup_new;' },
      ],
      note: '건수와 합계가 같아야 "되살릴 수 있다" 고 말할 수 있어요.',
    },
  ],
}

// ── 한 사람만 아는 코드 (G-9e) ──

const MODULES: [string, number, string][] = [
  ['정산', 1, '유나'],
  ['결제', 3, '지훈 서준 태식'],
  ['알림', 2, '서준 태식'],
  ['배치', 1, '태식'],
  ['관리자', 2, '지훈 유나'],
  ['검색', 1, '지훈'],
]
const ALONE = MODULES.filter((m) => m[1] === 1).map((m) => m[0])
const PAIRS = ['- 정산: 유나 → 서준', '- 배치: 태식 → 지훈', '- 검색: 지훈 → 유나']

const busFactor: BlackSpec = {
  id: 'black-bus-factor',
  title: '그 사람 없으면 아무도 몰라요',
  summary:
    '유나가 휴가 간 날 정산이 멈췄다. 모듈마다 아는 사람 수를 보고 한 사람만 아는 모듈을 찾아, 짝을 지어 나누는 계획 PAIRS.md 를 쓴다.',
  rank: 'lead',
  skill: 'Linux',
  chapter: 'lead-planning',
  culture: '한 사람만 아는 코드는 짝을 지어 나눈다',
  names: ['PAIRS.md'],
  order: '유나 씨 휴가 취소시켜요. 정산 아는 사람이 그 사람뿐이잖아요. 휴가는 다음 분기에 가라고 해요.',
  advice:
    '휴가를 막으면 다음엔 퇴사로 와요. 한 사람만 아는 모듈이 몇 개인지 세고, 짝을 지어 나누면 누구든 쉴 수 있어요. `modules.csv` 의 둘째 열이 아는 사람 수예요.',
  done: [
    '…세 군데나요? 유나 씨 휴가는 그대로 가요. 대신 다음 주부터 짝 지어서 넘겨요.',
    '휴가 가는 사람이 미안해하지 않아도 되는 팀이 됐어요.',
  ],
  files: {
    ...ANSWERS,
    'modules.csv': MODULES.map((m) => m.join(',')).join('\n') + '\n',
  },
  steps: [
    {
      label: '아는 사람이 한 명뿐인 모듈 → answers/alone.txt (한 줄에 하나)',
      hint: "`awk -F, '$2 == 1 {print $1}' modules.csv > answers/alone.txt`",
      check: [{ lines: { file: 'answers/alone.txt', equals: ALONE } }],
      solve: [{ sh: 'cat modules.csv' }, { sh: "awk -F, '$2 == 1 {print $1}' modules.csv > answers/alone.txt" }],
      note: `${ALONE.join(' · ')}. 이 사람들이 아프면 그 모듈이 멈춰요. 이 숫자를 버스 팩터라고 불러요.`,
    },
    {
      label: `PAIRS.md 세 줄: "${PAIRS.join('", "')}"`,
      hint: `\`echo "${PAIRS[0]}" > PAIRS.md\` 다음 두 줄은 \`>>\` 로.`,
      check: [{ lines: { file: 'PAIRS.md', equals: PAIRS } }],
      solve: [
        { sh: `echo "${PAIRS[0]}" > PAIRS.md` },
        { sh: `echo "${PAIRS[1]}" >> PAIRS.md` },
        { sh: `echo "${PAIRS[2]}" >> PAIRS.md` },
      ],
      note: '아는 사람 → 배울 사람. 한 분기면 세 모듈 모두 두 사람이 알게 돼요.',
    },
  ],
}

export const blackSpecs: BlackSpec[] = [
  crunchSchedule,
  silentSpec,
  noHandover,
  nightDeploy,
  overtimeLedger,
  legacyNoDoc,
  weekendHotfix,
  requestFlood,
  prodDbOrder,
  ...deepSpecs.mid,
  oncallRoster,
  hiddenOutage,
  untestedBackup,
  ...deepSpecs.senior,
  hiringCase,
  workingAgreement,
  busFactor,
  ...deepSpecs.lead,
]

export const blackMissions = blackSpecs.map((s) => blackMission(s))
