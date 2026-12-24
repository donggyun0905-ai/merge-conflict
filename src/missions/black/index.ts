import { deepSpecs } from './deep'
import { hardLead } from './hardLead'
import { hardLead2 } from './hardLead2'
import { hardMid } from './hardMid'
import { hardMid2 } from './hardMid2'
import { hardSenior } from './hardSenior'
import { moreSpecs } from './more'
import { hardSenior2 } from './hardSenior2'
import { blackMission } from './kit'
import type { BlackSpec } from './kit'

/**
 * 블랙기업 전용 업무 (인턴 · 주니어 것은 여기, 미들부터는 하드 hard*.ts 와 deep.ts): 야근희 wants it done tonight; the player does it, and leaves the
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
  order: '`tasks.txt` 에 있는 거 금요일까지 전부 끝내. 못 한다는 말은 안 들어. 일단 합이 몇 시간인지, 그거라도 가져와.',
  advice:
    '한 주는 40시간이에요. 합을 숫자로 보여 드리면 대화가 달라져요. 열은 우선순위 · 이름 · 시간이고, `awk` 로 더할 수 있어요.',
  done: [
    '…40시간 넘는 건 알겠어. 1~3번부터 해. 나머진 다음 주.',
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
  order: '포인트 화면, 고객 문의가 터졌어. 적립률이 왜 다르냐고. 난 바꾼 적 없어. 누가 언제 바꿨는지 찾아.',
  advice:
    '`git log --oneline` 으로 기록을 보고, 수상한 커밋은 `git show <해시>` 로 무엇이 바뀌었는지 봐요. 메시지가 거짓말일 수도 있어요.',
  done: [
    '"오타 수정" 이라니. …앞으로 정책 바뀌면 CHANGELOG 부터 봐. 나도 볼게.',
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
  order: '정기 결제, 오늘 밤 11시에 나가. 대표님 약속이야. 태그 v2.3.0 달고 대기해.',
  advice:
    '밤 배포는 사람이 제일 지쳐 있을 때예요. 문제가 생기면 바로 돌아갈 버전부터 적어 둬요. `git tag` 로 지금 태그들을 볼 수 있어요.',
  done: [
    '배포 끝. …되돌릴 버전 적어 둔 거, 다음부턴 배포 체크리스트에 넣어.',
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

const PEOPLE = ['사윤', '하빈', '리안', '태화']
const OUT: Record<string, string[]> = {
  사윤: ['19:10', '22:40', '23:05', '21:30', '18:55'],
  하빈: ['18:30', '19:00', '20:45', '19:20', '18:10'],
  리안: ['22:10', '21:50', '23:40', '22:30', '20:00'],
  태화: ['21:15', '18:40', '19:30', '22:05', '19:00'],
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
  order: '인사팀에서 야근 현황 달래. 적당히 줄여서 보내. 회사 이미지가 있으니까. `black_timesheet` 에 퇴근 기록 있어.',
  advice:
    '숫자를 줄이면 다음 달에 똑같이 또 야근해요. 있는 그대로 세어서 보상까지 붙여 봐요. 21시 넘어 퇴근한 날이 야근이에요.',
  done: [
    '…대체휴가까지 붙여 왔네. 인사팀이 승인했어. 이번만이야.',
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
  order: '정산 배치 만든 사람 그만뒀어. 인수인계? 그런 거 없어. 오늘부터 네 거야. 내일 아침 정산 틀리면 네 책임이야.',
  advice:
    '`crontab.txt` 가 언제 도는지, `settle.sh` 의 주석이 손으로 할 일을 알려 줘요. 찾은 걸 문서로 남기면 다음 사람은 같은 고생을 안 해요.',
  done: [
    '…매월 1일에 손으로? 몰랐어. 그 문서 팀 위키에도 올려.',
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
  order: '리포트 저장소 이거 어떻게 돌리는지 아는 사람이 없어. 내일 데모야. 돌려 놔.',
  advice:
    '`__main__` 이 있는 파일이 둘이에요. 어느 쪽이 살아 있는지는 `git log --oneline` 이 알려 줘요. 찾은 건 README 로 남겨요.',
  done: [
    '돌아가네. …README 도 있네? 다음부터 저장소 만들면 README 부터 쓰라고 해.',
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

export const blackSpecs: BlackSpec[] = [
  crunchSchedule,
  silentSpec,
  noHandover,
  nightDeploy,
  overtimeLedger,
  legacyNoDoc,
  ...hardMid,
  ...deepSpecs.mid,
  ...hardMid2,
  ...hardSenior,
  ...deepSpecs.senior,
  ...hardSenior2,
  ...hardLead,
  ...deepSpecs.lead,
  ...hardLead2,
  ...moreSpecs,
]

export const blackMissions = blackSpecs.map((s) => blackMission(s))
