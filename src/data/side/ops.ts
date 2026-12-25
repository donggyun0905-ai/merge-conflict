import { fileClue, lines, sqlClue } from './types'
import type { SideCase } from './types'

/** Cases about servers and access: 디스크, 목요일, 유령 회원. */

export const fullDisk: SideCase = {
  id: 'full-disk',
  title: '지워도 줄지 않는 디스크',
  from: 'taesik',
  rank: 'junior',
  intro:
    '디스크가 매일 조금씩 차요. 큰 로그를 지웠어요. 용량은 그대로. 이상해요. 급하진 않아요. 하루에 하나씩 같이 봐요.',
  make(r) {
    const dirs = r.shuffle(['/var/log', '/var/lib', '/srv/app', '/home', '/opt'])
    const grown = dirs[0]!
    const before = dirs.map(() => r.int(4, 20))
    const plus = r.int(18, 34)
    const pid = r.int(1200, 4800)
    const proc = r.pick(['api-server', 'push-worker', 'map-server'])
    const size = r.int(21, 60)
    return {
      clues: [
        sqlClue({
          title: '어디가 자랐나',
          say: '일주일 전이랑 오늘 폴더 크기. 표에 넣어 뒀어요. 어디가 자랐는지부터.',
          text: '일주일 동안 가장 많이 커진 (after_gb - before_gb) 폴더는 어디인가요?',
          ask: '폴더 경로',
          sql: 'SELECT path FROM case_folders ORDER BY after_gb - before_gb DESC LIMIT 1',
          table: {
            name: 'case_folders',
            columns: 'path text, before_gb integer, after_gb integer',
            // The big one that did not grow is there on purpose.
            rows: [
              ...dirs.map((d, i) => [d, before[i]!, before[i]! + (i === 0 ? plus : r.int(0, 2))]),
              ['/backup', 210, 211],
            ].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
          },
          answer: grown,
          found: `제일 큰 폴더는 /backup 이지만, 자란 곳은 ${grown} 이다 (+${plus}GB).`,
        }),
        fileClue({
          title: '지웠는데 그대로',
          say: '그 폴더 큰 로그, 어제 지웠어요. 경로 두 번 보고요. 지우기 전후 기록이에요.',
          text: 'df.log 는 시각과 쓰는 용량 (GB) 이에요. rm 한 뒤 (after) 쓰는 용량은 몇 GB 인가요?',
          ask: 'GB (숫자)',
          cmd: 'grep after df.log',
          chapter: 'linux-disk',
          files: {
            'df.log': lines([`14:00 before used=${size + 300}`, '14:01 rm app.log', `14:02 after used=${size + 300}`]),
          },
          answer: size + 300,
          found: '파일을 지웠는데 쓰는 용량이 1GB 도 줄지 않았다.',
        }),
        fileClue({
          title: '아직 쥐고 있는 손',
          say: '지운 파일을 누가 아직 열고 있으면 용량이 안 돌아와요. 열린 파일 목록이에요.',
          text: 'lsof.txt 에서 지워진 (deleted) 파일을 아직 열고 있는 프로그램의 PID 는 무엇인가요?',
          ask: 'PID',
          cmd: 'grep deleted lsof.txt',
          chapter: 'linux-disk',
          files: {
            'lsof.txt': lines([
              'COMMAND PID SIZE NAME',
              `nginx ${pid - 211} 2G ${grown}/access.log`,
              `${proc} ${pid} ${size}G ${grown}/app.log (deleted)`,
              `sshd ${pid + 97} 0G ${grown}/auth.log`,
            ]),
          },
          answer: pid,
          found: `${proc} (PID ${pid}) 가 지워진 app.log ${size}GB 를 아직 열고 있다.`,
        }),
        fileClue({
          title: '왜 매번 쌓이나',
          say: '누가 쥐고 있는지 찾았네요. 그런데 왜 이 로그만 커질까요. 로그 돌리기 설정 봐요.',
          text: '설정 파일 (.conf) 중 rotate 라는 말이 없는 파일은 무엇인가요? (grep 의 -L 은 "없는 파일" 을 찾아요)',
          ask: '파일 이름',
          cmd: 'grep -L rotate *.conf',
          files: {
            'nginx.conf': lines(['access.log {', '  daily', '  rotate 7', '  compress', '}']),
            'sshd.conf': lines(['auth.log {', '  weekly', '  rotate 4', '}']),
            'app.conf': lines(['app.log {', '  # TODO: 나중에 정하기', '}']),
          },
          answer: 'app.conf',
          found: 'app 로그만 돌려서 버리는 설정이 비어 있었다. 끝없이 커질 수밖에 없다.',
        }),
      ],
      suspects: [
        { label: '백업이 디스크를 다 먹었다', no: '/backup 은 크기만 하지 일주일 동안 거의 자라지 않았어요.' },
        {
          label: '디스크가 고장 나 용량을 잘못 말한다',
          no: '지워진 파일의 크기를 누가 쥐고 있는지까지 정확히 나왔어요.',
        },
        { label: '프로그램이 지워진 로그를 계속 열고 있다' },
        { label: '누가 몰래 큰 파일을 올린다', no: '자란 것은 서버 프로그램이 스스로 쓰는 로그였어요.' },
      ],
    }
  },
  truth:
    '리눅스에서 파일은 이름을 지워도 누가 열고 있으면 내용이 남아요. 프로그램이 로그를 계속 쥐고 있어서 용량이 안 돌아온 거예요. 프로그램을 다시 시작하자 바로 돌아왔고, 로그 돌리기 설정을 채웠어요.',
  habit:
    '켜져 있는 프로그램의 로그는 rm 하지 않고 비우거나 (truncate) logrotate 로 돌린다. 지워도 안 줄면 lsof 로 deleted 를 찾는다.',
}

export const slowThursday: SideCase = {
  id: 'slow-thursday',
  title: '목요일마다 느려지는 앱',
  from: 'park',
  rank: 'junior',
  intro:
    '목요일만 되면 앱이 느리다는 문의가 와요. 근데 가 보면 이미 멀쩡함 ㅋㅋ 매주 놓쳐서요, 이번엔 기록으로 잡아 봐요. 하루에 하나씩만요!',
  make(r) {
    const hour = r.int(11, 14)
    const table = r.pick(['rides', 'orders', 'visits'])
    const others = ['members', 'coupons', 'stores']
    const read = r.int(31, 89) * 100_000 + r.int(1, 9) * 137
    const job = r.pick(['weekly_report.sh', 'send_summary.sh', 'rank_stores.sh'])
    return {
      clues: [
        sqlClue({
          title: '목요일 몇 시',
          say: '지난 목요일 응답 시간 뽑아 왔어요. 제일 느린 때가 언제인지부터 볼까요?',
          text: '응답 시간 (ms) 이 가장 긴 시각 (hour) 은 몇 시인가요?',
          ask: '시 (숫자)',
          sql: 'SELECT hour FROM case_speed ORDER BY ms DESC LIMIT 1',
          table: {
            name: 'case_speed',
            columns: 'hour integer, ms integer',
            rows: Array.from({ length: 12 }, (_, i) => [i + 8, i + 8 === hour ? r.int(3800, 5200) : r.int(110, 260)]),
          },
          answer: hour,
          found: `목요일 ${hour}시에만 튄다. 앞뒤 시간은 멀쩡하다.`,
        }),
        fileClue({
          title: '그 시각의 느린 쿼리',
          say: `${hour}시요? 하필 밥시간 ㅋㅋ 그 시각에 1초 넘게 걸린 쿼리 기록이에요. 걸린 초랑 표 이름만 남겼어요.`,
          text: 'slow.log 에 가장 자주 나오는 표의 이름은 무엇인가요?',
          ask: '표 이름',
          cmd: "cut -d' ' -f2 slow.log | sort | uniq -c | sort -nr | head -1",
          files: {
            'slow.log': lines(
              r
                .shuffle([...Array.from({ length: 8 }, () => table), ...others, ...others.slice(0, 2)])
                .map((t) => `${r.int(1, 6)}s ${t}`),
            ),
          },
          answer: table,
          found: `느린 쿼리는 거의 다 ${table} 를 읽는다. 앱 화면도 이 표를 쓴다.`,
        }),
        fileClue({
          title: '얼마나 읽었나',
          say: '그중 제일 오래 걸린 쿼리의 실행 계획 떠 왔어요. 색인을 쓰는지 봐 주세요.',
          text: 'plan.txt 에서 표를 처음부터 끝까지 읽은 (Seq Scan) 줄의 rows 는 몇인가요?',
          ask: '줄 수 (숫자)',
          cmd: 'grep "Seq Scan" plan.txt',
          chapter: 'sql-index',
          files: {
            'plan.txt': lines([
              'Aggregate (rows=7)',
              '  -> Hash Join (rows=52000)',
              `       -> Seq Scan on ${table} (rows=${read})`,
              '       -> Index Scan on stores (rows=120)',
            ]),
          },
          answer: read,
          found: `한 번에 ${read.toLocaleString()}줄을 통째로 읽는다. 날짜 칸에 색인이 없다.`,
        }),
        fileClue({
          title: '누가 시켰나',
          say: '사람이 매주 같은 시각에 손으로 돌릴 리는 없잖아요. 저라면 까먹음. 서버 crontab 가져왔어요.',
          text: 'crontab.txt 에서 목요일 (맨 뒤 요일 칸이 4) 에만 도는 작업의 파일 이름은 무엇인가요?',
          ask: '파일 이름',
          cmd: "grep '\\* 4 ' crontab.txt",
          chapter: 'linux-cron',
          files: {
            'crontab.txt': lines([
              '# 분 시 일 월 요일 명령',
              '0 3 * * * backup.sh',
              `0 ${hour} * * 4 ${job}`,
              '30 4 * * 1 clean_logs.sh',
              '*/10 * * * * health.sh',
            ]),
          },
          answer: job,
          found: `${job} 가 목요일 ${hour}시 정각에 돈다. 튀는 시각과 같다.`,
        }),
      ],
      suspects: [
        {
          label: '목요일 점심에 손님이 몰린다',
          no: '손님이 몰린 거라면 앞뒤 시간도 조금은 느렸을 거예요. 딱 한 시각만 튀었어요.',
        },
        { label: '주간 작업이 큰 표를 통째로 읽는다' },
        { label: '서버가 낡아서 가끔 느려진다', no: '낡아서라면 아무 때나 느려야 해요. 매주 같은 시각이었어요.' },
        { label: '새벽 백업이 늦게까지 돈다', no: '백업은 매일 새벽 3시예요. 목요일만 느린 것과 맞지 않아요.' },
      ],
    }
  },
  truth:
    '매주 도는 작업이 색인 없는 큰 표를 처음부터 끝까지 읽었고, 그동안 같은 표를 쓰는 앱 화면이 함께 기다렸어요. 날짜 칸에 색인을 만들고 작업은 새벽으로 옮겼어요.',
  habit:
    '주기적으로 나타나는 문제는 crontab 부터 본다. 무거운 집계는 손님이 없는 시간이나 읽기 전용 복제본에서 돌린다.',
}

export const ghostMembers: SideCase = {
  id: 'ghost-members',
  title: '유령 회원 사건',
  from: 'bora',
  rank: 'junior',
  intro:
    '회원이 갑자기 늘었는데 앱을 켜는 사람은 그대로예요. 가입만 하고 사라지는 유령이 있어요. 공격이라고 단정하긴 일러요. 며칠 동안 조용히 살펴봅시다.',
  make(r) {
    const hour = r.int(1, 5)
    const ghosts = r.int(6, 11)
    const ip = `10.0.${r.int(2, 9)}.${r.int(11, 99)}`
    const web = () => `203.0.113.${r.int(2, 250)}`
    const env = r.pick(['stage.env', 'loadtest.env', 'qa.env'])
    const real = ['minji', 'hyun', 'sora', 'dahye', 'woojin', 'taeyang', 'yerin', 'jun']
    return {
      clues: [
        sqlClue({
          title: '유령이 나오는 시각',
          say: '하루 가입 수를 시간마다 세어 봤어요. 유난히 튀는 때가 있나요?',
          text: '가입 (signups) 이 가장 많은 시각 (hour) 은 몇 시인가요?',
          ask: '시 (숫자)',
          sql: 'SELECT hour FROM case_signups ORDER BY signups DESC LIMIT 1',
          table: {
            name: 'case_signups',
            columns: 'hour integer, signups integer',
            rows: Array.from({ length: 24 }, (_, h) => [
              h,
              h === hour ? r.int(480, 620) : h < 7 ? r.int(0, 4) : r.int(12, 60),
            ]),
          },
          answer: hour,
          found: `사람들이 자는 새벽 ${hour}시에 가입이 몰린다.`,
        }),
        sqlClue({
          title: '이름표를 보자',
          say: `새벽 ${hour}시에 생긴 계정을 조금 뽑아 왔어요. 이메일이 어딘가 이상해요.`,
          text: "이메일이 '@example.com' 으로 끝나는 회원은 몇 명인가요?",
          ask: '명',
          sql: "SELECT count(*) FROM case_members WHERE email LIKE '%@example.com'",
          table: {
            name: 'case_members',
            columns: 'id integer, email text',
            rows: r
              .shuffle([
                ...Array.from({ length: ghosts }, (_, i) => `user${i + 1}@example.com`),
                ...real.map((n) => `${n}@mail.test`),
              ])
              .map((e, i) => [i + 1, e]),
          },
          answer: ghosts,
          found: `유령은 user1, user2 처럼 번호를 붙인 이름에 example.com 을 쓴다. ${ghosts}명이 그랬다. 숨을 생각이 없어 보인다.`,
        }),
        fileClue({
          title: '어디서 왔나',
          say: '숨지 않는 침입자라니 이상하죠. 가입 요청이 어디서 왔는지 접속 기록을 봐요.',
          text: 'access.log (주소 · 요청) 에서 /signup 을 가장 많이 부른 IP 주소는 무엇인가요?',
          ask: 'IP 주소',
          cmd: "grep signup access.log | cut -d' ' -f1 | sort | uniq -c | sort -nr | head -1",
          files: {
            'access.log': lines(
              r.shuffle([
                ...Array.from({ length: 9 }, () => `${ip} POST /signup`),
                ...Array.from({ length: 3 }, () => `${web()} POST /signup`),
                ...Array.from({ length: 10 }, () => `${web()} GET /home`),
              ]),
            ),
          },
          answer: ip,
          found: `${ip} 는 10. 으로 시작하는 사내망 주소다. 바깥에서 온 게 아니다.`,
        }),
        fileClue({
          title: '사내의 그 서버',
          say: '회사 안이라고요? 그 주소는 시험용 서버 묶음이에요. 서버들의 설정 파일을 받아 왔어요.',
          text: '시험용 서버인데 운영 DB (prod-db) 를 가리키는 설정 파일은 무엇인가요?',
          ask: '파일 이름',
          cmd: 'grep -l prod-db *.env',
          chapter: 'security-login',
          files: Object.fromEntries(
            ['stage.env', 'loadtest.env', 'qa.env', 'demo.env'].map((f) => [
              f,
              lines([`NAME=${f.split('.')[0]}`, `DB_HOST=${f === env ? 'prod-db' : 'test-db'}`]),
            ]),
          ),
          answer: env,
          found: `${env} 의 DB_HOST 가 운영 DB 다. 밤마다 도는 시험이 진짜 회원 표에 가입하고 있었다.`,
        }),
      ],
      suspects: [
        { label: '경쟁사가 가짜 회원을 만들었다', no: '요청이 사내망 주소에서 왔고, 이름도 숨기지 않았어요.' },
        { label: '해커가 훔친 이메일로 가입했다', no: 'example.com 은 예시로만 쓰는 주소예요. 훔칠 사람이 없어요.' },
        { label: '이벤트를 노린 사람들이 여러 번 가입했다', no: '한 주소에서, 그것도 사내망에서 새벽마다 왔어요.' },
        { label: '시험용 서버가 운영 DB 에 연결돼 있었다' },
      ],
    }
  },
  truth:
    '밤마다 가입 기능을 시험하는 서버의 설정이 운영 DB 를 가리키고 있었어요. 공격이 아니라 우리 실수였어요. 설정을 고치고, 시험 서버에서는 운영 DB 에 아예 닿지 못하게 망을 막았어요. 유령 회원은 확인을 거쳐 지웠어요.',
  habit:
    '시험 환경에는 운영 접속 정보를 두지 않고, 설정을 틀려도 닿지 못하게 망과 권한으로 막는다. 공격이라고 단정하기 전에 안쪽부터 본다.',
}
