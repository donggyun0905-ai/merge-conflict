import { pad } from '../golden/types'
import { fileClue, lines, sqlClue } from './types'
import type { SideCase } from './types'

/**
 * 지옥회사's own cases (game/side.ts, balance.side.hell). `from` is the role; there it is held by the
 * demon of blackCast.ts, and the lines are in that one's voice. The clues ask two things at once.
 */
const STAFF = ['강하린', '남도윤', '류세아', '문지호', '배서윤', '송이안']

export const lostOvertime: SideCase = {
  id: 'hell-overtime',
  title: '사라진 야근 시간',
  from: 'seojun',
  rank: 'junior',
  intro:
    '저 지난달에 야근 엄청 했는데요. 명세서에는 거의 안 한 걸로 나와요. 저만 그런가 했는데 다들 그렇대요. 저 이거 물어봐도 되는 거예요? 잡혀가는 거 아니죠?',
  make(r) {
    const cut = r.int(4, 6)
    const people = r.shuffle(STAFF)
    const long = Array.from({ length: cut }, (_, i) => [people[i % 3]!, 12.5 + r.int(0, 5) / 2] as const)
    const short = Array.from({ length: 14 }, () => [r.pick(people), r.int(2, 23) / 2] as const)
    const rows = r.shuffle([...long, ...short]).map(([p, h], i) => [i + 1, p, h, h > 12 ? 0 : h])
    const lost = long.reduce((s, [, h]) => s + h, 0)
    const commit = `c${r.int(1000, 9999)}f`
    return {
      clues: [
        sqlClue({
          title: '모두 합쳐 몇 시간',
          say: '문에 찍힌 시간 (worked) 이랑 월급에 들어간 시간 (paid) 을 몰래 뽑아 왔어요. 몰래요.',
          text: '일한 시간의 합에서 돈으로 준 시간의 합을 빼면 몇 시간인가요?',
          ask: '시간 (예: 52.5)',
          sql: 'SELECT sum(worked) - sum(paid) FROM case_h_hours',
          chapter: 'sql-group',
          table: {
            name: 'case_h_hours',
            columns: 'id integer, person text, worked numeric(4,1), paid numeric(4,1)',
            rows,
          },
          answer: lost.toFixed(1),
          found: `모두 ${lost.toFixed(1)}시간이 사라졌다. 한 사람 일이 아니다.`,
        }),
        sqlClue({
          title: '사라진 밤들의 공통점',
          say: '그렇게 많아요? 그럼 어떤 날 것이 사라졌는지 보면 될까요? 같은 기록이에요.',
          text: 'paid 가 worked 와 다른 줄들 중 worked 가 가장 **작은** 값은 얼마인가요? 이보다 짧은 날은 멀쩡해요.',
          ask: '시간 (예: 12.5)',
          sql: 'SELECT min(worked) FROM case_h_nights WHERE paid <> worked',
          chapter: 'sql-group',
          table: {
            name: 'case_h_nights',
            columns: 'id integer, person text, worked numeric(4,1), paid numeric(4,1)',
            rows,
          },
          answer: Math.min(...long.map(([, h]) => h)).toFixed(1),
          found: '12시간이 넘는 날만 통째로 0 이 됐다. 오래 일한 날일수록 한 푼도 없다.',
        }),
        fileClue({
          title: '누가 0 으로 만드나',
          say: '12시간이라고요. 그럼 사람이 지운 게 아니라 규칙이네요? 급여 코드 폴더예요.',
          text: '코드 폴더에서 12 를 넘으면 0 으로 만드는 줄이 있는 파일은 무엇인가요?',
          ask: '파일 이름',
          cmd: "grep -l '> 12' *.py",
          files: {
            'read_gate.py': lines(['def read(path):', '    return [row for row in open(path)]']),
            'clean_hours.py': lines([
              'def clean(hours):',
              '    # 하루 12시간이 넘으면 문을 안 찍고 간 것으로 본다',
              '    if hours > 12:',
              '        return 0',
              '    return hours',
            ]),
            'pay.py': lines(['def pay(hours, rate):', '    return hours * rate * 1.5']),
          },
          answer: 'clean_hours.py',
          found: 'clean_hours.py 가 12시간이 넘는 날을 "잘못 찍힌 것" 으로 보고 0 으로 바꾼다.',
        }),
        fileClue({
          title: '그 규칙이 생긴 날',
          say: '주석은 그럴듯해요. 근데 누가 언제 왜 넣었을까요? 그 파일의 기록이에요.',
          text: 'history.txt (커밋 날짜 말) 에서 "퇴근" 이라는 말이 들어간 커밋의 번호는 무엇인가요?',
          ask: '커밋',
          cmd: 'grep 퇴근 history.txt',
          chapter: 'git-why',
          files: {
            'history.txt': lines([
              'a1b2c3d 2021-03-02 근무 시간 읽기',
              `${commit} 2021-04-11 퇴근 찍는 걸 잊으면 다음 날까지 24시간으로 잡혀서 막음`,
              'd4e5f6a 2025-01-08 야근 신청제 시작 (문 기록만 씀)',
            ]),
          },
          answer: commit,
          found: `${commit}: 퇴근을 안 찍은 기록을 막으려던 규칙이다. 정말 12시간 넘게 일하는 달이 올 줄은 몰랐다.`,
        }),
      ],
      suspects: [
        {
          label: '실장이 손으로 시간을 지웠다',
          no: '손으로 지웠다면 이렇게 12시간에서 딱 잘리지 않아요. 이번엔 아니에요.',
        },
        { label: '문 기계가 고장 나 기록이 빠졌다', no: '문에 찍힌 시간은 다 남아 있었어요. 그 뒤에서 사라졌어요.' },
        { label: '잘못 찍힌 기록을 막는 규칙이 진짜 야근까지 버린다' },
        { label: '모두 야근 신청을 안 했다', no: '짧은 야근은 신청 없이도 다 돈이 나왔어요.' },
      ],
    }
  },
  truth:
    '옛날에 퇴근 찍기를 잊은 사람 때문에 넣은 규칙이, 정말로 12시간 넘게 일한 밤을 모두 0 으로 만들고 있었어요. 이상한 값을 조용히 0 으로 바꾸면 아무도 몰라요. 0 대신 "확인 필요" 로 남겨 사람이 보게 고쳤고, 못 준 시간은 다시 계산해 돈으로 줬어요. 일한 시간의 돈을 주는 건 선택이 아니라 법이에요.',
  habit: '이상한 값을 0 이나 빈 칸으로 덮지 않는다. 따로 표시하고, 몇 건이나 걸렸는지 날마다 센다.',
}

export const meltingScores: SideCase = {
  id: 'hell-scores',
  title: '밤마다 녹는 평가 점수',
  from: 'haneul',
  rank: 'mid',
  intro:
    '이건 우리끼리 얘긴데요. 평가 점수가 밤마다 조금씩 내려가요. 아무도 안 고쳤는데요. 다들 실장님을 의심하는데, 저는 더 재미있는 게 있을 것 같거든요.',
  make(r) {
    const start = r.int(80, 95) * 10
    const nights = 8
    const table = Array.from({ length: nights }, (_, i) => [i + 1, Math.round(start * 0.98 ** i * 10) / 10])
    const at = `0${r.int(1, 4)}:${r.pick(['10', '20', '40'])}`
    const from = r.int(4, 9)
    return {
      clues: [
        sqlClue({
          title: '하룻밤에 얼마나',
          say: '한 사람 점수를 여덟 밤 동안 적어 뒀어요. 취미예요. 얼마씩 줄었을까요?',
          text: '2일째 점수를 1일째 점수로 나눠 100 을 곱하고 소수점을 반올림하면 몇인가요? (밤마다 똑같아요)',
          ask: '% (숫자)',
          sql: 'SELECT round(100.0 * max(score) FILTER (WHERE night = 2) / max(score) FILTER (WHERE night = 1)) FROM case_h_scores',
          chapter: 'sql-group',
          table: { name: 'case_h_scores', columns: 'night integer, score numeric(6,1)', rows: table },
          answer: 98,
          found: '밤마다 어제의 98% 가 된다. 몇 점씩이 아니라 똑같은 비율로 녹는다. 사람 손이 아니다.',
        }),
        fileClue({
          title: '0.98 을 아는 작업',
          say: '98% 요. 딱 떨어지는 숫자에는 주인이 있죠. 밤에 도는 작업들을 다 긁어 왔어요.',
          text: 'SQL 파일 중 0.98 이 들어 있는 파일은 무엇인가요?',
          ask: '파일 이름',
          cmd: 'grep -l 0.98 *.sql',
          files: {
            'rank_people.sql': 'INSERT INTO ranks SELECT person, rank() OVER (ORDER BY score DESC) FROM scores;\n',
            'late_penalty.sql': '-- 지각 반영: 이번 분기 점수를 2% 내린다\nUPDATE scores SET score = score * 0.98;\n',
            'backup.sql': 'CREATE TABLE scores_copy AS SELECT * FROM scores;\n',
          },
          answer: 'late_penalty.sql',
          found: 'late_penalty.sql 이 2% 를 깎는다. 이미 깎인 점수를 또 깎는 식 (score = score * 0.98) 이다.',
        }),
        fileClue({
          title: '몇 번이나 돌았나',
          say: '분기에 한 번 깎는 거면 괜찮잖아요? 그 작업이 언제 돌았는지, 기록이 있더라고요.',
          text: 'runs.log 에서 late_penalty 가 성공 (OK) 한 것은 모두 몇 번인가요?',
          ask: '번',
          cmd: 'grep late_penalty runs.log | grep -c OK',
          files: {
            'runs.log': lines([
              ...Array.from({ length: nights - 1 }, (_, i) => `${pad(from + i)}일 ${at} late_penalty OK`),
              `${pad(from + 2)}일 ${at} rank_people OK`,
              `${pad(from + 3)}일 ${at} late_penalty FAIL lock`,
              `${pad(from + 5)}일 ${at} backup OK`,
            ]),
          },
          answer: nights - 1,
          found: `분기에 한 번이어야 할 작업이 ${nights - 1}번 돌았다. 점수가 줄어든 밤의 수와 같다.`,
        }),
        fileClue({
          title: '한 칸의 차이',
          say: '그럼 왜 날마다 돌까요? 마지막 조각이에요. 예약표예요. 분기에 한 번이라고 적었대요.',
          text: 'crontab.txt 에서 late_penalty 줄의 **월** 칸 (넷째 칸) 에 적힌 것은 무엇인가요?',
          ask: '적힌 그대로',
          cmd: 'grep late_penalty crontab.txt',
          chapter: 'linux-cron',
          files: {
            'crontab.txt': lines([
              '# 분 시 일 월 요일 명령',
              `${at.split(':')[1]} ${Number(at.split(':')[0])} * 1,4,7,10 * late_penalty`,
              '0 5 * * * rank_people',
            ]),
          },
          answer: '1,4,7,10',
          found: '월은 분기의 첫 달인데 일 칸이 * 다. 그 달 내내 날마다 돈다. 일 칸에 1 이 있어야 했다.',
        }),
      ],
      suspects: [
        { label: '실장이 밤마다 점수를 깎는다', no: '밤마다 똑같이 98% 예요. 기분으로는 그렇게 못 깎아요.' },
        { label: '분기에 한 번 깎을 작업이 날마다 돌며 또 깎는다' },
        { label: '순위 작업이 점수를 덮어쓴다', no: 'rank_people 은 점수를 읽기만 하고 다른 표에 써요.' },
        { label: '백업을 되살리면서 옛 점수가 들어왔다', no: '옛 점수라면 올라가야 해요. 늘 내려가기만 했어요.' },
      ],
    }
  },
  truth:
    '예약표의 일 칸이 * 라서 분기 첫 달 내내 날마다 돌았고, 작업은 지금 점수에 또 0.98 을 곱했어요. 두 번 돌면 두 번 깎이는 코드에, 날마다 도는 예약이 만난 거예요. 원래 점수를 따로 두고 거기서 계산하게 고치고, 이미 반영한 분기는 건너뛰게 했어요. 소문은 제가 바로잡아 둘게요. 천천히요.',
  habit:
    '지금 값에 곱하거나 더하는 UPDATE 는 두 번 돌면 틀린다. 원본에서 다시 계산하게 만들고, 어디까지 반영했는지 적어 둔다.',
}

export const notMySkin: SideCase = {
  id: 'hell-not-me',
  title: '이번엔 진짜 제 허물이 아닌데요',
  from: 'park',
  rank: 'mid',
  intro:
    '결제를 멈춘 커밋에 제 이름이 있대요. 그거 제 허물 아닌데요? 네, 늘 하던 말인데 이번엔 진짜예요. 아무도 안 믿네요. 기록은 거짓말을 안 하니까, 같이 봐 주시죠.',
  make(r) {
    const hash = `e${r.int(100, 999)}b${r.int(10, 99)}`
    const hour = r.int(14, 17)
    const host = r.pick(['deploy-01', 'deploy-02'])
    const real = r.pick(['ha', 'mun', 'ryu'])
    const tty = r.int(2, 8)
    return {
      clues: [
        fileClue({
          title: '문제의 커밋',
          say: '먼저 그 커밋부터요. 시각이 중요해요. 제가 어디 있었는지는 기억하거든요.',
          text: 'commits.txt (번호 시각 이름 말) 에서 timeout 을 0 으로 바꾼 커밋의 번호는 무엇인가요?',
          ask: '커밋 번호',
          cmd: "grep 'timeout=0' commits.txt",
          chapter: 'git-why',
          files: {
            'commits.txt': lines([
              `a11c0d2 ${hour - 3}:10 seoo 결제 로그 문구`,
              `${hash} ${hour}:42 baek 급한 고침 timeout=0`,
              `b72e9aa ${hour + 1}:05 baek 문구 고침 timeout=30 그대로`,
            ]),
          },
          answer: hash,
          found: `${hash}, ${hour}시 42분, 이름은 baek. 백사윤의 이름이 맞다.`,
        }),
        fileClue({
          title: '그 시각의 나',
          say: `${hour}시 42분이요? 그때 저 회의실에서 혼나고 있었어요. 출입 기록이 있을걸요.`,
          text: `gate.csv (시각,이름,들어옴/나감,방) 에서 baek 이 ${hour}시 42분 **뒤에** 처음 회의실을 나간 (out) 시각은?`,
          ask: '시:분',
          cmd: `awk -F, '$2=="baek" && $3=="out" && $1>"${hour}:42" {print $1}' gate.csv | head -1`,
          files: {
            'gate.csv': lines([
              `${hour - 1}:55,baek,in,boiler-room`,
              `${hour}:12,seoo,in,boiler-room`,
              `${hour}:30,seoo,out,boiler-room`,
              `${hour + 1}:03,baek,out,boiler-room`,
              `${hour + 1}:20,baek,in,lobby`,
            ]),
          },
          answer: `${hour + 1}:03`,
          found: `백사윤은 ${hour - 1}시 55분부터 ${hour + 1}시 3분까지 회의실에 있었다. 노트북도 없이. 정말 아니다.`,
        }),
        fileClue({
          title: '커밋이 태어난 곳',
          say: '봐요, 제 허물 아니죠. 그럼 누가 제 이름을 입었을까요? 커밋을 올린 (push) 곳의 기록이에요.',
          text: `push.log 에서 ${hash} 를 올린 서버의 이름은 무엇인가요?`,
          ask: '서버 이름',
          cmd: `grep ${hash} push.log`,
          files: {
            'push.log': lines([
              `${hour - 3}:11 a11c0d2 from seoo-laptop`,
              `${hour}:43 ${hash} from ${host}`,
              `${hour + 1}:06 b72e9aa from baek-laptop`,
            ]),
          },
          answer: host,
          found: `노트북이 아니라 모두가 함께 쓰는 배포 서버 ${host} 에서 올렸다.`,
        }),
        fileClue({
          title: '그 서버에 있던 사람',
          say: '아, 거기. 두 달 전에 제가 거기서 한 번 커밋한 적은 있어요. git config 를 그대로 두고 왔나 봐요. 그 시각 접속 기록이에요.',
          text: `who.log (들어온시각 나간시각 접속한사람 터미널) 에서 ${hour}:42 에 접속해 있던 사람은 누구인가요?`,
          ask: '접속한 사람',
          cmd: `awk '$1<="${hour}:42" && $2>="${hour}:42" {print $3}' who.log`,
          chapter: 'linux-ssh',
          files: {
            'who.log': lines([
              `${hour - 4}:00 ${hour - 3}:30 kwak pts/1`,
              `${hour}:20 ${hour}:58 ${real} pts/${tty}`,
              `${hour + 1}:10 ${hour + 1}:40 seoo pts/2`,
            ]),
          },
          answer: real,
          found: `${real} 가 접속해 있었다. 그 서버의 git 설정에는 user.name 이 아직 baek 으로 남아 있다.`,
        }),
      ],
      suspects: [
        { label: '백사윤이 거짓말을 한다', no: '그 시각 회의실에 있었어요. 놀랍게도 이번엔 정말이에요.' },
        { label: '누가 일부러 이름을 훔쳤다', no: '자기 계정으로 들어와 그대로 커밋했어요. 숨길 생각이 없었어요.' },
        { label: '함께 쓰는 서버에 남은 git 이름이 붙었다' },
        { label: '깃이 이름을 잘못 적었다', no: '깃은 설정에 적힌 대로 적었어요. 설정이 남의 것이었어요.' },
      ],
    }
  },
  truth:
    '함께 쓰는 배포 서버에 두 달 전 백사윤의 git 이름이 남아 있었고, 급하게 고친 사람은 자기 이름이 아닌 줄도 몰랐어요. 커밋의 이름은 누구나 적을 수 있는 글자일 뿐이에요. 서버에서 직접 커밋하는 길을 막고, 배포는 PR 로만 하고, 커밋에 서명을 붙이기로 했어요. 그리고 범인 찾기보다 timeout=0 이 검사 없이 나간 까닭이 먼저예요.',
  habit: '커밋의 이름은 증거가 아니다. 함께 쓰는 서버에서 커밋하지 않고, 누구인지 증명해야 하면 서명을 쓴다.',
}

export const threeGates: SideCase = {
  id: 'hell-gates',
  title: '오후 세 시에 닫히는 문',
  from: 'jaehyun',
  rank: 'senior',
  intro:
    '매일 오후 세 시쯤 DB 가 멈춰. 첫째는 문이 잠겼대. 둘째는 누가 안에 있대. 셋째는 배고프대. 다시 켜면 풀리는데, 내일 또 그래. 같이 봐.',
  make(r) {
    const root = r.int(40, 60)
    const ids = [root, root + r.int(3, 9), root + r.int(12, 18), root + r.int(20, 26), root + r.int(30, 36)] as const
    const [, a, b, c, d] = ids
    const minutes = r.int(47, 95)
    const app = r.pick(['db-tool', 'sql-notebook'])
    const who = r.pick(['yeo', 'seoo', 'yoon'])
    return {
      clues: [
        sqlClue({
          title: '몇이나 서 있나',
          say: '세 시에 떠 둔 거야. 누가 (pid) 누구를 (blocked_by) 기다리는지. 일단 세어 봐.',
          text: '누군가를 기다리는 (blocked_by 가 있음) 접속은 몇 개인가요?',
          ask: '개수',
          sql: 'SELECT count(blocked_by) FROM case_h_waits',
          chapter: 'sql-group',
          table: {
            name: 'case_h_waits',
            columns: 'pid integer, blocked_by integer, query text',
            rows: [
              [a, root, 'UPDATE orders'],
              [b, a, 'ALTER TABLE orders'],
              [c, b, 'SELECT orders'],
              [d, b, 'SELECT orders'],
              [root, null, 'SELECT 1'],
            ],
          },
          answer: 4,
          found: '넷이 줄을 섰다. 그냥 읽기만 하는 SELECT 까지 ALTER TABLE 뒤에 서 있다.',
        }),
        sqlClue({
          title: '줄의 맨 앞',
          say: '앞사람만 보면 끝이 없어. 셋째 말이, 맨 앞을 보래. 아무도 안 기다리면서 남을 막는 놈.',
          text: '남을 막고 있으면서 (누군가의 blocked_by) 자기는 아무도 기다리지 않는 pid 는?',
          ask: 'pid',
          sql: 'SELECT DISTINCT w.pid FROM case_h_chain w JOIN case_h_chain x ON x.blocked_by = w.pid WHERE w.blocked_by IS NULL',
          chapter: 'sql-join',
          table: {
            name: 'case_h_chain',
            columns: 'pid integer, blocked_by integer',
            rows: r.shuffle([
              [a, root],
              [b, a],
              [c, b],
              [d, b],
              [root, null],
              [root + 50, null],
            ]),
          },
          answer: root,
          found: `맨 앞은 ${root} 이다. 가장 오래 기다린 놈도, 가장 무거운 놈도 아니다.`,
        }),
        fileClue({
          title: '아무것도 안 하는 놈',
          say: `${root}? 그놈 지금 뭐 하는데? 상태도 떠 놨어.`,
          text: `activity.txt (pid 상태 지난분 프로그램) 에서 ${root} 는 몇 분째 그 상태인가요?`,
          ask: '분 (숫자)',
          cmd: `grep '^${root} ' activity.txt`,
          files: {
            'activity.txt': lines([
              `${a} active 41 order-api`,
              `${root} idle-in-transaction ${minutes} ${app}`,
              `${b} active 12 migrator`,
              `${root + 50} idle 3 order-api`,
            ]),
          },
          answer: minutes,
          found: `${minutes}분째 아무것도 안 하면서 트랜잭션을 열어 두고 있다. 잠금은 트랜잭션이 끝나야 풀린다.`,
        }),
        fileClue({
          title: '점심 먹고 온 사람',
          say: `${app}? 사람이 손으로 쓰는 거잖아. 그 도구의 기록이야. BEGIN 하고 안 끝낸 놈을 찾아.`,
          text: 'tool.log (사람 명령) 에서 BEGIN 은 했지만 COMMIT 도 ROLLBACK 도 없는 사람은 누구인가요?',
          ask: '이름',
          cmd: 'awk \'$2=="BEGIN" {n[$1]=1} $2=="COMMIT" || $2=="ROLLBACK" {n[$1]=0} END {for (k in n) if (n[k]==1) print k}\' tool.log',
          files: {
            'tool.log': lines(
              ['yeo', 'seoo', 'yoon'].flatMap((p, i) => [
                `${p} BEGIN`,
                `${p} UPDATE`,
                ...(p === who ? [] : [`${p} ${i % 2 ? 'ROLLBACK' : 'COMMIT'}`]),
              ]),
            ),
          },
          answer: who,
          found: `${who} 가 한 줄 고쳐 보고 끝내지 않은 채 자리를 비웠다. 날마다 점심 뒤에 그랬다.`,
        }),
      ],
      suspects: [
        { label: '손님이 몰려 DB 가 느려진다', no: '느린 게 아니라 서 있었어요. 맨 앞은 아무 일도 안 하고 있었고요.' },
        { label: 'ALTER TABLE 이 너무 무겁다', no: '그것도 기다리는 쪽이었어요. 앞이 비켜 주면 금방 끝나요.' },
        { label: '열어 두고 잊은 트랜잭션이 맨 앞을 막고 있다' },
        { label: '디스크가 꽉 차서 못 쓴다', no: '다시 켜면 풀렸잖아요. 꽉 찼다면 켜도 그대로예요.' },
      ],
    }
  },
  truth:
    '누가 손으로 한 줄 고치다 트랜잭션을 연 채 자리를 비웠고, 그 뒤로 고치기, 표 바꾸기, 읽기가 차례로 줄을 섰어. 다시 켜면 풀린 건 그 접속이 끊겨서야. 열어 두고 노는 트랜잭션은 5분이면 끊게 했고 (idle_in_transaction_session_timeout), 표 바꾸기는 잠깐만 기다리다 물러나게 했어 (lock_timeout). 셋 다 찬성했어. 처음으로.',
  habit:
    '멈췄으면 다시 켜기 전에 "누가 누구를 기다리나" 를 떠 둔다. 줄의 맨 앞을 찾는다. 손으로 고칠 때는 열어 둔 채 자리를 비우지 않는다.',
}

export const neverInRed: SideCase = {
  id: 'hell-ledger',
  title: '절대 적자가 나지 않는 장부',
  from: 'eunbi',
  rank: 'senior',
  intro:
    '저희 장부는 한 번도 적자인 적이 없답니다. 영원히요. 그런데 통장은 비어 가네요. 계약서보다 이상한 숫자는 처음이에요. 살펴봐 주시겠어요? 서명은 나중에 하셔도 돼요.',
  make(r) {
    const back = Array.from({ length: r.int(4, 6) }, () => r.int(3, 9) * 10_000)
    const sales = Array.from({ length: 12 }, () => r.int(5, 30) * 10_000)
    const sum = (x: number[]) => x.reduce((s, n) => s + n, 0)
    const real = sum(sales) - sum(back)
    const book = sum(sales) + sum(back)
    const line = 4
    return {
      clues: [
        sqlClue({
          title: '통장과 장부 사이',
          say: '9월의 장부 합계와 통장에 정말 들어온 돈이에요. 얼마나 벌어졌을까요?',
          text: '장부 (book) 에서 통장 (bank) 을 뺀 금액의 **절반** 은 얼마인가요? 절반인 까닭은 곧 알게 돼요.',
          ask: '원 (숫자)',
          sql: 'SELECT (sum(book) - sum(bank)) / 2 FROM case_h_books',
          chapter: 'sql-group',
          table: {
            name: 'case_h_books',
            columns: 'half text, book integer, bank integer',
            rows: [
              ['first', book - 100_000, real - 100_000],
              ['second', 100_000, 100_000],
            ],
          },
          answer: sum(back),
          found: `장부가 통장보다 ${(sum(back) * 2).toLocaleString()}원 많다. 그 절반은 ${sum(back).toLocaleString()}원이다.`,
        }),
        sqlClue({
          title: '절반의 정체',
          say: '절반이라… 묘한 숫자네요. 원본 거래를 종류마다 (kind) 모아 두었어요.',
          text: `금액 합계의 크기가 ${sum(back)} 인 거래 종류 (kind) 는 무엇인가요? 원본에는 나간 돈이 음수로 적혀 있어요.`,
          ask: 'kind',
          sql: `SELECT kind FROM case_h_raw GROUP BY kind HAVING abs(sum(amount)) = ${sum(back)}`,
          chapter: 'sql-group',
          table: {
            name: 'case_h_raw',
            columns: 'id integer, kind text, amount integer',
            rows: [
              ...sales.map((n, i) => [i + 1, 'sale', n]),
              ...back.map((n, i) => [50 + i, 'refund', -n]),
              [90, 'fee', 0],
            ],
          },
          answer: 'refund',
          found: '환불 금액과 같다. 빼야 할 돈을 더하면 차이는 꼭 두 배가 된다. 그래서 절반이었다.',
        }),
        fileClue({
          title: '빼기가 사라진 줄',
          say: '음수로 적힌 환불이 장부에서는 양수라는 말씀이군요. 장부로 옮기는 코드예요.',
          text: 'to_ledger.py 에서 음수를 양수로 바꾸는 (abs) 줄은 몇 번째 줄인가요?',
          ask: '줄 번호',
          cmd: 'grep -n abs to_ledger.py',
          chapter: 'python-text',
          files: {
            'to_ledger.py': lines([
              'def to_ledger(row):',
              "    kind = row['kind']",
              '    # 장부에 빨간 숫자가 보이지 않게',
              "    amount = abs(int(row['amount']))",
              '    return kind, amount',
            ]),
          },
          answer: line,
          found: `${line}번째 줄의 abs 가 음수를 모두 양수로 만든다. "빨간 숫자가 보이지 않게".`,
        }),
        fileClue({
          title: '검사는 왜 통과했나',
          say: '이 장부는 달마다 검사를 받아요. 영원히 통과했고요. 검사 목록을 가져왔답니다.',
          text: 'checks.sql 에서 원본과 장부의 **합계를 견주는** 검사는 몇 개인가요? (sum 이라는 말이 있는 줄)',
          ask: '개수',
          cmd: 'grep -c sum checks.sql',
          chapter: 'data-quality',
          files: {
            'checks.sql': lines([
              '-- 줄 수가 같은가',
              'SELECT count(*) FROM raw EXCEPT SELECT count(*) FROM ledger;',
              '-- 빈 칸이 있는가',
              'SELECT * FROM ledger WHERE amount IS NULL;',
              '-- 음수가 있는가',
              'SELECT * FROM ledger WHERE amount < 0;',
            ]),
          },
          answer: 0,
          found:
            '줄 수, 빈 칸, 음수만 본다. 합계는 아무도 견주지 않는다. "음수가 없다" 는 오히려 틀린 장부를 통과시켰다.',
        }),
      ],
      suspects: [
        {
          label: '누가 통장에서 돈을 훔쳤다',
          no: '모자란 돈은 환불 금액과 1원도 다르지 않아요. 나갈 곳으로 나갔어요.',
        },
        { label: '매출이 두 번씩 적혔다', no: '줄 수는 원본과 같았어요. 매출 합계도 맞았고요.' },
        { label: '환불의 빼기 표시를 지우고 더했다' },
        { label: '은행 이체가 늦게 들어온다', no: '늦은 거라면 차이가 환불의 꼭 두 배일 까닭이 없어요.' },
      ],
    }
  },
  truth:
    '장부로 옮기는 코드가 빨간 숫자를 없애려고 모든 금액을 양수로 바꿨고, 환불이 매출처럼 더해졌어요. 줄 수도 맞고 빈 칸도 없으니 검사는 늘 통과했고요. abs 를 없애고, 원본과 장부의 합계를 견주는 검사를 넣고, 지난 장부를 고쳐 다시 보고했어요. 부끄러운 숫자도 숫자랍니다.',
  habit:
    '옮긴 뒤에는 줄 수만이 아니라 합계도 견준다 (대사). 차이가 어떤 금액의 두 배면 부호를, 9의 배수면 자리 바뀜을 의심한다.',
}

export const poisonLetter: SideCase = {
  id: 'hell-poison',
  title: '아무도 켜지 않은 서버 마흔 대',
  from: 'taesik',
  rank: 'lead',
  intro:
    '서버가 밤마다 늘어요. 저는 안 켰어요. 결재도 없었고요. 끄면 또 켜져요. 어제는 마흔 대. 서버실이 저보다 뜨거워요. 원인을 찾아 주세요. 결재는 제가 할게요.',
  make(r) {
    const bad = `job-${r.int(300, 900)}`
    const tries = r.int(180, 420)
    const good = Array.from({ length: 6 }, (_, i) => `job-${100 + i * 17}`)
    const len = r.int(3000, 9000)
    return {
      clues: [
        sqlClue({
          title: '언제 켜지나',
          say: '시간마다 서버 수, 그리고 줄 선 일의 수예요. 언제 켜졌는지부터요.',
          text: '서버 (servers) 가 바로 앞 시간보다 늘어난 시간은 모두 몇 번인가요?',
          ask: '번',
          sql: 'SELECT count(*) FROM (SELECT servers - lag(servers) OVER (ORDER BY hour) d FROM case_h_servers) x WHERE d > 0',
          chapter: 'incident-metrics',
          table: {
            name: 'case_h_servers',
            columns: 'hour integer, servers integer, waiting integer',
            rows: [4, 4, 8, 16, 16, 24, 32, 40].map((s, i) => [i, s, i < 2 ? 0 : len + i]),
          },
          answer: 5,
          found: '줄이 줄지 않으니 자동으로 서버를 늘리고 또 늘린다. 사람이 켠 게 아니라 규칙이 켰다.',
        }),
        fileClue({
          title: '줄지 않는 줄',
          say: '서버가 열 배인데 줄은 그대로. 일을 안 한다는 거죠. 뭘 붙잡고 있는지, 일꾼 기록이에요.',
          text: 'worker.log (일 결과) 에서 가장 자주 나오는 일의 번호 (첫 칸) 는 무엇인가요?',
          ask: '일 번호',
          cmd: "cut -d' ' -f1 worker.log | sort | uniq -c | sort -rn | head -1",
          files: {
            'worker.log': lines(
              r.shuffle([...Array.from({ length: 21 }, () => `${bad} FAIL`), ...good.map((g) => `${g} OK`)]),
            ),
          },
          answer: bad,
          found: `모두가 ${bad} 하나를 붙잡고 실패하고 있다. 멀쩡한 일은 그 뒤에서 기다린다.`,
        }),
        fileClue({
          title: '몇 번이나',
          say: `${bad} 하나 때문에 마흔 대요? 규정상 있을 수 없는 일인데. 줄을 통째로 떠 왔어요.`,
          text: `queue.jsonl 에서 ${bad} 의 tries (다시 해 본 횟수) 는 몇인가요?`,
          ask: '번',
          cmd: `grep '"${bad}"' queue.jsonl`,
          chapter: 'event-consumer-lag',
          files: {
            'queue.jsonl': lines([
              ...good.slice(0, 3).map((g) => JSON.stringify({ id: g, tries: 0, body: { count: 2 } })),
              JSON.stringify({ id: bad, tries: tries, body: { count: null } }),
              ...good.slice(3).map((g) => JSON.stringify({ id: g, tries: 1, body: { count: 1 } })),
            ]),
          },
          answer: tries,
          found: `${tries}번 다시 했다. count 가 null 이라 백만 번을 해도 실패한다. 독이 든 편지다.`,
        }),
        fileClue({
          title: '포기하는 법',
          say: '결재도 세 번 반려되면 끝이에요. 줄에도 그런 규정이 있어요. 몇 번 하고 포기하는지, 줄마다 설정이에요.',
          text: '줄 설정 (.conf) 중 dead_letter 라는 말이 **없는** 파일은 무엇인가요?',
          ask: '파일 이름',
          cmd: 'grep -L dead_letter *.conf',
          chapter: 'event-consumer-lag',
          files: {
            'mail.conf': lines(['max_tries=5', 'dead_letter=mail-dead']),
            'contract.conf': lines(['max_tries=forever', 'scale_on=waiting']),
            'report.conf': lines(['max_tries=3', 'dead_letter=report-dead']),
          },
          answer: 'contract.conf',
          found: 'contract 줄만 포기를 모른다 (max_tries=forever). 못 하는 일을 치워 둘 곳 (dead letter) 도 없다.',
        }),
      ],
      suspects: [
        { label: '일이 정말 열 배로 늘었다', no: '새 일은 몇 개뿐이었어요. 같은 일 하나가 되풀이됐어요.' },
        { label: '누가 밤에 서버를 켜 두고 간다', no: '켠 것은 자동 늘리기 규칙이에요. 줄이 안 줄어서요.' },
        { label: '서버가 느려 일을 못 끝낸다', no: '느린 게 아니라 바로 실패했어요. 열 배로 늘려도 똑같았고요.' },
        { label: '끝없이 실패하는 일 하나가 줄을 막는다' },
      ],
    }
  },
  truth:
    '값이 빠진 일 하나가 끝없이 실패하고 끝없이 돌아왔어요. 줄이 안 주니 규칙이 서버를 켰고, 켜진 서버도 같은 일에 매달렸고요. 다섯 번 실패하면 옆으로 치우게 했어요 (dead letter). 치운 일은 사람이 봐요. 줄에 넣기 전에 값도 검사하고요. 서버는 다시 네 대. 제 머리만 빼고 불은 다 껐어요.',
  habit:
    '다시 해서 될 실패 (끊김) 와 안 될 실패 (틀린 값) 를 나눈다. 횟수를 정하고 dead letter 로 치운다. 자동 늘리기에는 꼭 위 한도를 둔다.',
}

export const perfectUptime: SideCase = {
  id: 'hell-uptime',
  title: '한 번도 죽지 않은 서비스',
  from: 'bora',
  rank: 'lead',
  intro:
    '가동률 100%. 별이 그렇게 말하네요. 그런데 어젯밤 별이 세 시간 동안 하나도 안 보였어요. 아무 일도 없었던 걸까요, 아무도 못 본 걸까요? 저는 봤어요. 당신도 봐야죠.',
  make(r) {
    const from = r.int(1, 3)
    const gap = 3
    const host = r.pick(['node-7', 'node-9'])
    const calls = r.int(120, 300)
    return {
      clues: [
        sqlClue({
          title: '비어 있는 밤',
          say: '한 시간마다 60번씩 살피는 기록이에요. 실패 (failed) 는 정말 0 이죠. 다른 칸을 보세요.',
          text: '살핀 횟수 (checks) 가 60 이 안 되는 시간은 모두 몇 시간인가요?',
          ask: '시간 (숫자)',
          sql: 'SELECT count(*) FROM case_h_checks WHERE checks < 60',
          chapter: 'incident-metrics',
          table: {
            name: 'case_h_checks',
            columns: 'hour integer, checks integer, failed integer',
            rows: Array.from({ length: 12 }, (_, h) => [h, h >= from && h < from + gap ? 0 : 60, 0]),
          },
          answer: gap,
          found: `${from}시부터 ${gap}시간 동안 한 번도 살피지 않았다. 실패가 0 인 것은 본 것이 0 이기 때문이다.`,
        }),
        fileClue({
          title: '손님은 알고 있었다',
          say: '우리가 못 본 것을 본 사람들이 있어요. 문의 기록이에요. 시각과 말.',
          text: `calls.csv (시,건수,까닭) 에서 ${from}시부터 ${from + gap - 1}시까지 "접속 안 됨" 문의는 모두 몇 건인가요?`,
          ask: '건수',
          cmd: `awk -F, '$1>=${from} && $1<=${from + gap - 1} && $3=="접속 안 됨" {s+=$2} END {print s}' calls.csv`,
          files: {
            'calls.csv': lines([
              ...Array.from({ length: gap }, (_, i) => `${from + i},${calls + i * 10},접속 안 됨`),
              `${from + 1},4,비밀번호`,
              `${from + gap + 2},2,접속 안 됨`,
            ]),
          },
          answer: calls * gap + 30,
          found: `그 세 시간에 접속이 안 된다는 문의가 ${calls * gap + 30}건. 서비스는 죽어 있었다.`,
        }),
        fileClue({
          title: '눈은 어디에 있었나',
          say: '살피는 눈도 어딘가에 살아요. 무엇이 어느 서버 위에 있는지 적은 표예요.',
          text: 'where.txt (서버 프로그램) 에서 monitor (살피는 프로그램) 가 있는 서버는 어디인가요?',
          ask: '서버 이름',
          cmd: 'grep monitor where.txt',
          chapter: 'linux-ssh',
          files: {
            'where.txt': lines([
              'node-1 web',
              `${host} contract-api`,
              `${host} monitor`,
              'node-3 mail',
              'node-4 backup',
            ]),
          },
          answer: host,
          found: `살피는 프로그램이 살필 대상 (contract-api) 과 같은 ${host} 위에 있다. 함께 죽었다.`,
        }),
        fileClue({
          title: '100% 를 만드는 식',
          say: '마지막이에요. 못 본 시간을 우리는 뭐라고 셌을까요? 가동률을 내는 식이에요.',
          text: 'uptime.sql 에서 비어 있는 값을 다른 값으로 바꾸는 함수의 이름은 무엇인가요?',
          ask: '함수 이름 (소문자)',
          cmd: 'grep -o coalesce uptime.sql',
          chapter: 'data-quality',
          files: {
            'uptime.sql': lines([
              '-- 기록이 없는 시간은 문제없던 것으로 본다',
              'SELECT avg(coalesce(ok_share, 1.0)) * 100 AS uptime',
              'FROM hours LEFT JOIN checks USING (hour);',
            ]),
          },
          answer: 'coalesce',
          found: 'coalesce(ok_share, 1.0): 기록이 없으면 "완벽했다" 로 센다. 아무것도 못 볼수록 점수가 오른다.',
        }),
      ],
      suspects: [
        { label: '누가 장애 기록을 지웠다', no: '지운 게 아니라 처음부터 살핀 적이 없었어요.' },
        { label: '정말 아무 일도 없었다', no: '그 세 시간에 접속이 안 된다는 문의가 수백 건 왔어요.' },
        { label: '감시도 함께 죽었고, 못 본 것을 좋음으로 셌다' },
        { label: '손님의 인터넷이 끊겼다', no: '수백 명이 같은 세 시간에 끊기고, 우리 감시도 함께 멈췄을 리 없어요.' },
      ],
    }
  },
  truth:
    '감시하는 프로그램이 감시받는 서버 위에 있었어요. 서버가 죽자 눈도 함께 감겼고, 계산식은 본 적 없는 시간을 완벽한 시간으로 셌어요. 감시를 바깥의 다른 곳으로 옮기고, 소식이 끊기면 그것부터 알리게 했어요 (dead man’s switch). 가동률은 100% 가 아니라 87% 였어요. 별은 거짓말을 하지 않아요. 식이 했죠.',
  habit:
    '기록이 없는 것과 좋은 것은 다르다. 없으면 "모름" 으로 세고, 감시가 조용해지면 울리게 한다. 감시는 대상과 떨어뜨려 둔다.',
}

/** In the order they come. */
export const hellCases: SideCase[] = [
  lostOvertime,
  notMySkin,
  meltingScores,
  threeGates,
  neverInRed,
  poisonLetter,
  perfectUptime,
]
