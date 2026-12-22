import { linuxTheory } from './theory'
import { ANSWER, ask, counts, lines, mostCommon, numbered, pad, rand, sum, top } from './kit'
import type { Spec } from './kit'

/**
 * Linux problems: logs, CSV files and folders on the work PC. Answers go in answer.txt or are
 * judged from the files left behind.
 */

// ── Data ─────────────────────────────────────────────────────────────────────

interface Hit {
  ip: string
  method: string
  path: string
  status: number
  bytes: number
  ms: number
}

/** An access log: ip method path status bytes ms, one request per line. */
function accessLog(seed: number, n: number, paths: string[]): Hit[] {
  const r = rand(seed)
  const ips = Array.from({ length: 6 }, () => `10.${r.int(0, 9)}.${r.int(0, 99)}.${r.int(1, 254)}`)
  // A heavier user so "most requests" always has one answer.
  const weighted = [ips[0]!, ips[0]!, ips[0]!, ips[1]!, ips[1]!, ...ips]
  return Array.from({ length: n }, (_, i) => ({
    ip: r.pick(weighted),
    method: r.pick(['GET', 'GET', 'GET', 'POST', 'PUT', 'DELETE']),
    path: i % 5 === 0 ? paths[0]! : r.pick(paths),
    status: r.pick([200, 200, 200, 200, 201, 304, 404, 404, 500, 502, 503]),
    bytes: r.int(80, 9000),
    ms: r.int(5, 1500) + i,
  }))
}
const logText = (hits: Hit[]) =>
  hits.map((h) => `${h.ip} ${h.method} ${h.path} ${h.status} ${h.bytes} ${h.ms}`).join('\n') + '\n'

const BUS = accessLog(11, 48, ['/api/bus', '/api/stations', '/api/arrivals', '/health', '/api/favorites'])
const LOGIN = accessLog(23, 40, ['/api/login', '/api/logout', '/api/me', '/api/token', '/health'])
const BUS_LOG = logText(BUS)
const LOGIN_LOG = logText(LOGIN)

interface Entry {
  date: string
  time: string
  level: string
  service: string
  msg: string
}

/** An app log: date time level service message… */
function appLog(seed: number, n: number, services: string[]): Entry[] {
  const r = rand(seed)
  const msgs = [
    'request ok',
    'cache miss',
    'db timeout',
    'retry scheduled',
    'user login',
    'payment failed',
    'Timeout calling api',
  ]
  return Array.from({ length: n }, (_, i) => {
    const level = i % 7 === 3 ? 'ERROR' : r.pick(['INFO', 'INFO', 'INFO', 'WARN', 'DEBUG', 'ERROR'])
    return {
      date: '2026-03-06',
      time: `${pad(9 + Math.floor(i / 8))}:${pad(r.int(0, 59))}:${pad(r.int(0, 59))}`,
      level,
      service: i % 7 === 3 ? services[0]! : r.pick(services),
      msg: r.pick(msgs),
    }
  })
}
const appText = (es: Entry[]) => es.map((e) => `${e.date} ${e.time} ${e.level} ${e.service} ${e.msg}`).join('\n') + '\n'

const APP = appLog(31, 56, ['pay', 'bus', 'login', 'notice', 'push'])
const BATCH = appLog(47, 42, ['report', 'etl', 'mailer', 'backup'])
const APP_LOG = appText(APP)
const BATCH_LOG = appText(BATCH)

interface Member {
  name: string
  email: string
  age: number
  team: string
  points: number
}
const NAMES = [
  'kim',
  'lee',
  'park',
  'choi',
  'jung',
  'kang',
  'cho',
  'yoon',
  'jang',
  'lim',
  'han',
  'oh',
  'seo',
  'shin',
  'kwon',
  'hwang',
]
function members(seed: number, teams: string[]): Member[] {
  const r = rand(seed)
  const ages = r.sample(
    Array.from({ length: 30 }, (_, i) => 22 + i),
    NAMES.length,
  )
  const points = r.sample(
    Array.from({ length: 90 }, (_, i) => 100 + i * 10),
    NAMES.length,
  )
  return NAMES.map((name, i) => ({
    name,
    // Two people signed up twice with the same address.
    email: i === 5 ? `${NAMES[1]}@commute.app` : i === 9 ? `${NAMES[2]}@commute.app` : `${name}@commute.app`,
    age: ages[i]!,
    team: i < 5 ? teams[0]! : r.pick(teams),
    points: points[i]!,
  }))
}
const csv = (ms: Member[]) => ms.map((m) => `${m.name},${m.email},${m.age},${m.team},${m.points}`).join('\n') + '\n'
const STAFF = members(5, ['data', 'infra', 'app', 'security'])
const CLUB = members(9, ['bike', 'run', 'climb'])
const STAFF_CSV = csv(STAFF)
const CLUB_CSV = csv(CLUB)

const NOTICE = `맑은 출근길 공지
이번 주 목요일 bus 도착 API 점검이 있어요.
점검 중에는 bus 화면에 지난 도착 정보가 보여요.
subway 정보는 그대로 나와요.
문의는 bus 운영팀으로 주세요.
`

const CONF = `# notice-api 설정
host=localhost
port=8080
db.host=localhost
db.port=5432
log.level=debug
cache.ttl=30
`

// ── Helpers for this file ───────────────────────────────────────────────────

const access = (log: string, name: string) => ({ [name]: log })
const count = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length
const distinct = (xs: string[]) => new Set(xs).size

function logQuestions(file: string, text: string, hits: Hit[], what: string): Spec[] {
  const f = access(text, file)
  const paths = hits.map((h) => h.path)
  const slowest = top(hits, (h) => h.ms)
  const biggest = top(hits, (h) => h.bytes)
  const ip = mostCommon(hits.map((h) => h.ip))
  return [
    ask(
      1,
      `${what} 요청 수`,
      `${file} 는 요청 하나가 한 줄이에요. 요청이 모두 몇 개인지 세어 주세요.`,
      'wc -l 은 줄 수를 세요. 파이프로 넘기면 숫자만 나와요: cat 파일 | wc -l',
      f,
      `cat ${file} | wc -l`,
      hits.length,
    ),
    ask(
      1,
      `${what} 404 세기`,
      `${file} 의 열은 IP · 메서드 · 경로 · 상태 · 바이트 · 응답시간(ms) 이에요. 상태가 404 인 요청은 몇 개인가요?`,
      "grep -c 는 찾은 줄 수를 세요. ' 404 ' 처럼 앞뒤 공백을 넣으면 다른 숫자와 헷갈리지 않아요.",
      f,
      `grep -c ' 404 ' ${file}`,
      count(hits, (h) => h.status === 404),
    ),
    ask(
      2,
      `${what} 5xx 세기`,
      `${file} 에서 상태가 500 이상인(서버 오류) 요청은 몇 개인가요? 열은 IP · 메서드 · 경로 · 상태 · 바이트 · 응답시간이에요.`,
      "awk '$4 >= 500' 은 넷째 열이 500 이상인 줄만 남겨요. 그 줄 수를 wc -l 로.",
      f,
      `awk '$4 >= 500' ${file} | wc -l`,
      count(hits, (h) => h.status >= 500),
    ),
    ask(
      1,
      `${what} POST 요청`,
      `${file} 에서 POST 요청은 몇 개인가요?`,
      'grep -c 로 POST 가 든 줄을 세요.',
      f,
      `grep -c POST ${file}`,
      count(hits, (h) => h.method === 'POST'),
    ),
    ask(
      2,
      `${what} 서로 다른 IP`,
      `${file} 에 요청을 보낸 IP 는 서로 다른 것이 몇 개인가요?`,
      'cut -d" " -f1 로 IP 만, sort -u 로 겹친 것을 지우고, wc -l 로 세요.',
      f,
      `cut -d' ' -f1 ${file} | sort -u | wc -l`,
      distinct(hits.map((h) => h.ip)),
    ),
    ask(
      2,
      `${what} 가장 많이 보낸 IP`,
      `${file} 에서 요청을 가장 많이 보낸 IP 는?`,
      '첫 열을 잘라 sort | uniq -c | sort -rn | head -1, 마지막에 awk 로 IP 만.',
      f,
      `cut -d' ' -f1 ${file} | sort | uniq -c | sort -rn | head -1 | awk '{print $2}'`,
      ip,
    ),
    ask(
      2,
      `${what} 인기 경로`,
      `${file} 에서 가장 많이 불린 경로(셋째 열)는?`,
      "awk '{print $3}' 로 경로만 뽑고 세어 정렬해요.",
      f,
      `awk '{print $3}' ${file} | sort | uniq -c | sort -rn | head -1 | awk '{print $2}'`,
      mostCommon(paths),
    ),
    ask(
      2,
      `${what} 보낸 바이트 합`,
      `${file} 다섯째 열은 응답 바이트예요. 모두 더하면?`,
      "awk '{s+=$5} END {print s}'",
      f,
      `awk '{s+=$5} END {print s}' ${file}`,
      sum(hits.map((h) => h.bytes)),
    ),
    ask(
      3,
      `${what} 가장 느린 요청`,
      `${file} 마지막 열은 응답시간(ms)이에요. 가장 느렸던 요청의 경로는?`,
      'sort -k6 -n 은 여섯째 열을 숫자로 정렬해요. 맨 끝 줄을 tail -1, 경로는 awk 로.',
      f,
      `sort -k6 -n ${file} | tail -1 | awk '{print $3}'`,
      slowest.path,
    ),
    ask(
      3,
      `${what} 가장 큰 응답`,
      `${file} 에서 응답 바이트(다섯째 열)가 가장 컸던 요청의 IP 는?`,
      'sort -k5 -n 으로 정렬해 마지막 줄, 첫 열.',
      f,
      `sort -k5 -n ${file} | tail -1 | cut -d' ' -f1`,
      biggest.ip,
    ),
    ask(
      3,
      `${what} 평균 응답시간`,
      `${file} 의 평균 응답시간(ms, 소수점 아래는 버림)은?`,
      'awk 의 NR 은 줄 수예요. END 에서 int(s/NR) 로 나눠요.',
      f,
      `awk '{s+=$6} END {print int(s/NR)}' ${file}`,
      Math.floor(sum(hits.map((h) => h.ms)) / hits.length),
    ),
    ask(
      2,
      `${what} 1초 넘은 요청`,
      `${file} 에서 응답시간이 1000ms 를 넘은 요청은 몇 개인가요?`,
      "awk '$6 > 1000' 으로 거르고 wc -l.",
      f,
      `awk '$6 > 1000' ${file} | wc -l`,
      count(hits, (h) => h.ms > 1000),
    ),
    ask(
      2,
      `${what} 헬스체크 빼고`,
      `${file} 에서 /health 를 뺀 요청은 몇 개인가요?`,
      'grep -v 는 그 글자가 없는 줄, -c 는 개수.',
      f,
      `grep -vc /health ${file}`,
      count(hits, (h) => h.path !== '/health'),
    ),
  ]
}

function appQuestions(file: string, text: string, es: Entry[], what: string): Spec[] {
  const f = access(text, file)
  const errors = es.filter((e) => e.level === 'ERROR')
  const worst = mostCommon(errors.map((e) => e.service))
  const firstError = errors[0]!
  const lastWarn = es.filter((e) => e.level === 'WARN').at(-1)!
  return [
    ask(
      1,
      `${what} ERROR 세기`,
      `${file} 의 열은 날짜 · 시각 · 레벨 · 서비스 · 메시지예요. ERROR 줄은 몇 개인가요?`,
      'grep -c ERROR 파일',
      f,
      `grep -c ERROR ${file}`,
      errors.length,
    ),
    ask(
      2,
      `${what} 에러가 가장 많은 서비스`,
      `${file} 에서 ERROR 가 가장 많이 난 서비스는?`,
      'grep ERROR 로 거른 뒤 넷째 열(서비스)을 세어 정렬해요.',
      f,
      `grep ERROR ${file} | awk '{print $4}' | sort | uniq -c | sort -rn | head -1 | awk '{print $2}'`,
      worst,
    ),
    ask(
      2,
      `${what} 첫 에러 시각`,
      `${file} 에서 처음 나온 ERROR 의 시각(HH:MM:SS)은?`,
      'grep ERROR | head -1 로 첫 줄, 둘째 열이 시각이에요.',
      f,
      `grep ERROR ${file} | head -1 | cut -d' ' -f2`,
      firstError.time,
    ),
    ask(
      2,
      `${what} 마지막 경고`,
      `${file} 에서 마지막 WARN 줄은 어느 서비스인가요?`,
      'grep WARN | tail -1 의 넷째 열.',
      f,
      `grep WARN ${file} | tail -1 | awk '{print $4}'`,
      lastWarn.service,
    ),
    ask(
      1,
      `${what} INFO 빼고`,
      `${file} 에서 INFO 가 아닌 줄은 몇 개인가요?`,
      'grep -vc INFO',
      f,
      `grep -vc INFO ${file}`,
      count(es, (e) => e.level !== 'INFO'),
    ),
    ask(
      2,
      `${what} 서비스 수`,
      `${file} 에 나오는 서비스는 몇 가지인가요?`,
      '넷째 열만 뽑아 sort -u | wc -l',
      f,
      `awk '{print $4}' ${file} | sort -u | wc -l`,
      distinct(es.map((e) => e.service)),
    ),
    ask(
      2,
      `${what} timeout 찾기`,
      `${file} 에서 대소문자 상관없이 timeout 이 들어간 줄은 몇 개인가요?`,
      'grep -i 는 대소문자를 가리지 않아요. -c 와 같이 써요.',
      f,
      `grep -ic timeout ${file}`,
      count(es, (e) => /timeout/i.test(e.msg)),
    ),
    ask(
      3,
      `${what} 첫 에러 줄 번호`,
      `${file} 에서 첫 ERROR 는 몇째 줄인가요?`,
      'grep -n 은 줄 번호:내용 으로 보여 줘요. head -1 다음 cut -d: -f1.',
      f,
      `grep -n ERROR ${file} | head -1 | cut -d: -f1`,
      es.indexOf(firstError) + 1,
    ),
    ask(
      2,
      `${what} 10시대 로그`,
      `${file} 에서 10시대(10:00:00 ~ 10:59:59)에 찍힌 줄은 몇 개인가요?`,
      "awk '$2 ~ /^10:/' 처럼 둘째 열이 10: 으로 시작하는 줄을 세거나, grep -c ' 10:' 도 돼요.",
      f,
      `grep -c ' 10:' ${file}`,
      count(es, (e) => e.time.startsWith('10:')),
    ),
  ]
}

function csvQuestions(file: string, text: string, ms: Member[], what: string): Spec[] {
  const f = access(text, file)
  const oldest = top(ms, (m) => m.age)
  const richest = top(ms, (m) => m.points)
  const team = mostCommon(ms.map((m) => m.team))
  const dup = [...counts(ms.map((m) => m.email)).values()].filter((n) => n > 1).length
  const vip = ms.filter((m) => m.points > 500).map((m) => m.name)
  return [
    ask(
      1,
      `${what} 인원`,
      `${file} 는 이름,이메일,나이,팀,포인트 한 사람이 한 줄이에요. 모두 몇 명인가요?`,
      'cat 파일 | wc -l',
      f,
      `cat ${file} | wc -l`,
      ms.length,
    ),
    ask(
      2,
      `${what} 최고령`,
      `${file} 에서 나이(셋째 열)가 가장 많은 사람의 이름은?`,
      'sort -t, -k3 -n 으로 정렬, tail -1, cut -d, -f1',
      f,
      `sort -t, -k3 -n ${file} | tail -1 | cut -d, -f1`,
      oldest.name,
    ),
    ask(
      2,
      `${what} 포인트 1등`,
      `${file} 에서 포인트(다섯째 열)가 가장 많은 사람은?`,
      'sort -t, -k5 -nr | head -1 | cut -d, -f1',
      f,
      `sort -t, -k5 -nr ${file} | head -1 | cut -d, -f1`,
      richest.name,
    ),
    ask(
      2,
      `${what} 포인트 합계`,
      `${file} 의 포인트를 모두 더하면?`,
      "awk -F, '{s+=$5} END {print s}'",
      f,
      `awk -F, '{s+=$5} END {print s}' ${file}`,
      sum(ms.map((m) => m.points)),
    ),
    ask(
      2,
      `${what} 가장 큰 팀`,
      `${file} 에서 사람이 가장 많은 팀(넷째 열)은?`,
      'cut -d, -f4 | sort | uniq -c | sort -rn | head -1',
      f,
      `cut -d, -f4 ${file} | sort | uniq -c | sort -rn | head -1 | awk '{print $2}'`,
      team,
    ),
    ask(
      3,
      `${what} 겹친 이메일`,
      `${file} 에 두 번 이상 나온 이메일은 몇 개인가요?`,
      'uniq -d 는 겹친 줄만 하나씩 보여 줘요(정렬 먼저).',
      f,
      `cut -d, -f2 ${file} | sort | uniq -d | wc -l`,
      dup,
    ),
    {
      level: 2,
      title: `${what} VIP 명단`,
      text: `${file} 에서 포인트가 500 보다 많은 사람의 이름만, 파일 순서대로 vip.txt 에 한 줄씩 적어 주세요.`,
      hint: "awk -F, '$5 > 500 {print $1}' 파일 > vip.txt",
      files: f,
      check: [{ file: 'vip.txt', equals: vip.join('\n') + '\n' }],
      solve: [{ sh: `awk -F, '$5 > 500 {print $1}' ${file} > vip.txt` }],
    },
    {
      level: 1,
      title: `${what} 이메일 목록`,
      text: `${file} 의 둘째 열(이메일)만 emails.txt 에 그대로(파일 순서) 저장해 주세요.`,
      hint: 'cut -d, -f2 파일 > emails.txt',
      files: f,
      check: [{ file: 'emails.txt', equals: ms.map((m) => m.email).join('\n') + '\n' }],
      solve: [{ sh: `cut -d, -f2 ${file} > emails.txt` }],
    },
    {
      level: 1,
      title: `${what} 이름순 정렬`,
      text: `${file} 를 줄 전체 기준 가나다(알파벳)순으로 정렬해 sorted.csv 에 저장해 주세요.`,
      hint: 'sort 파일 > sorted.csv',
      files: f,
      check: [{ file: 'sorted.csv', equals: [...lines(text)].sort().join('\n') + '\n' }],
      solve: [{ sh: `sort ${file} > sorted.csv` }],
    },
  ]
}

// ── Files and folders ───────────────────────────────────────────────────────

const fileTasks: Spec[] = [
  {
    level: 1,
    title: '임시 파일 정리',
    text: '폴더의 .tmp 파일을 모두 지우고 나머지는 남겨 주세요.',
    hint: 'rm *.tmp',
    files: { 'a.tmp': 'x\n', 'b.tmp': 'x\n', 'upload-3.tmp': 'x\n', 'report.csv': 'id\n', 'notes.txt': '메모\n' },
    check: [
      { file: 'a.tmp', missing: true },
      { file: 'b.tmp', missing: true },
      { file: 'upload-3.tmp', missing: true },
      { file: 'report.csv' },
      { file: 'notes.txt' },
    ],
    solve: [{ sh: 'rm *.tmp' }],
  },
  {
    level: 1,
    title: 'CSV 를 data 폴더로',
    text: 'data 폴더를 만들고 .csv 파일을 모두 그 안으로 옮겨 주세요.',
    hint: 'mkdir -p data, mv *.csv data/',
    files: { 'users.csv': 'id\n1\n', 'orders.csv': 'id\n7\n', 'README.md': '# 내보내기\n' },
    check: [
      { file: 'data/users.csv', equals: 'id\n1\n' },
      { file: 'data/orders.csv', equals: 'id\n7\n' },
      { file: 'users.csv', missing: true },
      { file: 'README.md' },
    ],
    solve: [{ sh: 'mkdir -p data' }, { sh: 'mv *.csv data/' }],
  },
  {
    level: 1,
    title: '설정 백업 만들기',
    text: 'app.conf 를 고치기 전에 같은 내용으로 app.conf.bak 을 만들어 주세요.',
    hint: 'cp 원본 사본',
    files: { 'app.conf': CONF },
    check: [
      { file: 'app.conf.bak', equals: CONF },
      { file: 'app.conf', equals: CONF },
    ],
    solve: [{ sh: 'cp app.conf app.conf.bak' }],
  },
  {
    level: 1,
    title: '파일 이름 바로잡기',
    text: 'report-final-final2.txt 의 이름을 report.txt 로 바꿔 주세요.',
    hint: 'mv 옛이름 새이름',
    files: { 'report-final-final2.txt': '3월 출근길 리포트\n' },
    check: [
      { file: 'report.txt', equals: '3월 출근길 리포트\n' },
      { file: 'report-final-final2.txt', missing: true },
    ],
    solve: [{ sh: 'mv report-final-final2.txt report.txt' }],
  },
  {
    level: 1,
    title: '로그 폴더 만들기',
    text: 'logs/2026/03 폴더를 한 번에 만들고 그 안에 빈 파일 .keep 을 만들어 주세요.',
    hint: 'mkdir -p 는 중간 폴더까지 만들어요. touch 는 빈 파일을 만들어요.',
    files: { 'README.md': '# 로그\n' },
    check: [{ file: 'logs/2026/03/.keep', equals: '' }],
    solve: [{ sh: 'mkdir -p logs/2026/03' }, { sh: 'touch logs/2026/03/.keep' }],
  },
  {
    level: 1,
    title: '로그 레벨 낮추기',
    text: 'app.conf 의 log.level 을 debug 에서 info 로 바꿔 주세요. 다른 줄은 그대로예요.',
    hint: "sed -i 's/log.level=debug/log.level=info/' app.conf",
    files: { 'app.conf': CONF },
    check: [{ file: 'app.conf', equals: CONF.replace('log.level=debug', 'log.level=info') }],
    solve: [{ sh: "sed -i 's/log.level=debug/log.level=info/' app.conf" }],
  },
  {
    level: 2,
    title: 'localhost 를 모두 바꾸기',
    text: 'app.conf 에 나오는 localhost 를 모두 db.internal 로 바꿔 주세요.',
    hint: 'sed 의 s/…/…/g 에서 g 는 한 줄의 모든 곳을 바꿔요. -i 는 파일 자체를 고쳐요.',
    files: { 'app.conf': CONF },
    check: [{ file: 'app.conf', equals: CONF.replace(/localhost/g, 'db.internal') }],
    solve: [{ sh: "sed -i 's/localhost/db.internal/g' app.conf" }],
  },
  {
    level: 2,
    title: '주석 줄 지우기',
    text: 'app.conf 에서 # 으로 시작하는 주석 줄을 지워 주세요.',
    hint: "sed -i '/^#/d' 파일 은 # 으로 시작하는 줄을 지워요.",
    files: { 'app.conf': CONF },
    check: [
      {
        file: 'app.conf',
        equals:
          lines(CONF)
            .filter((l) => !l.startsWith('#'))
            .join('\n') + '\n',
      },
    ],
    solve: [{ sh: "sed -i '/^#/d' app.conf" }],
  },
  {
    level: 2,
    title: '바뀐 설정 찾기',
    text: 'old.conf 와 new.conf 를 비교해 값이 바뀐 설정 이름(= 왼쪽)을 적어 주세요.',
    hint: 'diff 는 바뀐 줄을 < (옛것) > (새것) 로 보여 줘요. > 줄에서 = 앞만 잘라요.',
    files: { 'old.conf': CONF, 'new.conf': CONF.replace('cache.ttl=30', 'cache.ttl=300') },
    check: [{ answer: 'cache.ttl' }],
    solve: [{ sh: `diff old.conf new.conf | grep '^>' | cut -d' ' -f2 | cut -d= -f1 > ${ANSWER}` }],
  },
  {
    level: 2,
    title: '비밀번호가 든 파일',
    text: 'deploy 폴더 아래 어딘가에 password= 가 적힌 파일이 하나 있어요. 그 파일 경로(deploy/… 형태)를 적어 주세요.',
    hint: 'grep -rl 은 폴더를 뒤져 그 글자가 든 파일 이름만 보여 줘요.',
    files: {
      'deploy/web/app.env': 'PORT=8080\n',
      'deploy/web/nginx.conf': 'listen 80;\n',
      'deploy/batch/job.env': 'SCHEDULE=0 3 * * *\npassword=hunter2\n',
      'deploy/batch/README.md': '# 배치\n',
    },
    check: [{ answer: 'deploy/batch/job.env' }],
    solve: [{ sh: `grep -rl password= deploy > ${ANSWER}` }],
  },
  {
    level: 2,
    title: '로그 파일 몇 개',
    text: 'servers 폴더 아래(하위 폴더 포함) .log 파일은 모두 몇 개인가요?',
    hint: 'find 폴더 -name "*.log" 로 찾고 wc -l 로 세요.',
    files: {
      'servers/web-1/access.log': 'x\n',
      'servers/web-1/error.log': 'x\n',
      'servers/web-2/access.log': 'x\n',
      'servers/web-2/old/access.log': 'x\n',
      'servers/db/slow.log': 'x\n',
      'servers/db/my.cnf': 'x\n',
      'servers/README.md': 'x\n',
    },
    check: [{ answer: '5' }],
    solve: [{ sh: `find servers -name "*.log" | wc -l > ${ANSWER}` }],
  },
  {
    level: 1,
    title: '앞 다섯 줄만',
    text: 'access.log 의 처음 다섯 줄만 sample.log 로 저장해 주세요.',
    hint: 'head -n 5 파일 > 새파일',
    files: { 'access.log': BUS_LOG },
    check: [{ file: 'sample.log', equals: lines(BUS_LOG).slice(0, 5).join('\n') + '\n' }],
    solve: [{ sh: 'head -n 5 access.log > sample.log' }],
  },
  {
    level: 1,
    title: '마지막 세 줄만',
    text: 'app.log 의 마지막 세 줄만 last.log 로 저장해 주세요.',
    hint: 'tail -n 3 파일 > 새파일',
    files: { 'app.log': APP_LOG },
    check: [{ file: 'last.log', equals: lines(APP_LOG).slice(-3).join('\n') + '\n' }],
    solve: [{ sh: 'tail -n 3 app.log > last.log' }],
  },
  {
    level: 1,
    title: 'TODO 덧붙이기',
    text: 'todo.txt 맨 끝에 "- 캐시 TTL 확인" 한 줄을 덧붙여 주세요. 있던 줄은 그대로예요.',
    hint: 'echo "글" >> 파일 은 끝에 덧붙여요 (> 는 덮어써요).',
    files: { 'todo.txt': '- 배포 노트 쓰기\n- 리뷰 답하기\n' },
    check: [{ file: 'todo.txt', equals: '- 배포 노트 쓰기\n- 리뷰 답하기\n- 캐시 TTL 확인\n' }],
    solve: [{ sh: 'echo "- 캐시 TTL 확인" >> todo.txt' }],
  },
  {
    level: 1,
    title: '공지 단어 수',
    text: 'notice.txt 의 단어는 모두 몇 개인가요(띄어쓰기로 나눈 덩어리)?',
    hint: 'wc -w 는 단어 수를 세요. cat 파일 | wc -w 로 하면 숫자만 나와요.',
    files: { 'notice.txt': NOTICE },
    check: [{ answer: String(NOTICE.split(/\s+/).filter(Boolean).length) }],
    solve: [{ sh: `cat notice.txt | wc -w > ${ANSWER}` }],
  },
  {
    level: 2,
    title: 'bus 가 몇 번',
    text: 'notice.txt 에 bus 라는 글자가 모두 몇 번 나오나요(한 줄에 여러 번이면 모두)?',
    hint: 'grep -o 는 찾은 부분만 한 줄씩 출력해요. 그 줄 수를 세요.',
    files: { 'notice.txt': NOTICE },
    check: [{ answer: String(NOTICE.match(/bus/g)!.length) }],
    solve: [{ sh: `grep -o bus notice.txt | wc -l > ${ANSWER}` }],
  },
  {
    level: 2,
    title: '실패한 결제 줄만',
    text: 'app.log 에서 "payment failed" 가 든 줄만 failed.log 로 저장해 주세요.',
    hint: 'grep "찾을 글" 파일 > 새파일',
    files: { 'app.log': APP_LOG },
    check: [
      {
        file: 'failed.log',
        equals:
          lines(APP_LOG)
            .filter((l) => l.includes('payment failed'))
            .join('\n') + '\n',
      },
    ],
    solve: [{ sh: 'grep "payment failed" app.log > failed.log' }],
  },
  {
    level: 2,
    title: '디버그 줄 걸러 내기',
    text: 'app.log 에서 DEBUG 줄을 지운 결과를 clean.log 로 저장해 주세요. app.log 는 그대로 둬요.',
    hint: 'grep -v DEBUG 파일 > 새파일',
    files: { 'app.log': APP_LOG },
    check: [
      {
        file: 'clean.log',
        equals:
          lines(APP_LOG)
            .filter((l) => !l.includes('DEBUG'))
            .join('\n') + '\n',
      },
      { file: 'app.log', equals: APP_LOG },
    ],
    solve: [{ sh: 'grep -v DEBUG app.log > clean.log' }],
  },
  {
    level: 3,
    title: '오래된 배포 지우기',
    text: 'releases 폴더에서 2026-01 로 시작하는 폴더를 모두 지워 주세요. 2026-02, 2026-03 은 남겨요.',
    hint: 'rm -r 은 폴더째 지워요. 패턴 releases/2026-01* 을 써요.',
    files: {
      'releases/2026-01-05/app.js': 'v1\n',
      'releases/2026-01-19/app.js': 'v2\n',
      'releases/2026-02-02/app.js': 'v3\n',
      'releases/2026-03-01/app.js': 'v4\n',
    },
    check: [
      { file: 'releases/2026-01-05/app.js', missing: true },
      { file: 'releases/2026-01-19/app.js', missing: true },
      { file: 'releases/2026-02-02/app.js', equals: 'v3\n' },
      { file: 'releases/2026-03-01/app.js', equals: 'v4\n' },
    ],
    solve: [{ sh: 'rm -r releases/2026-01*' }],
  },
  {
    level: 2,
    title: '둘째 줄 하나만',
    text: 'members.csv 의 둘째 줄을 그대로 적어 주세요.',
    hint: "sed -n '2p' 파일 은 둘째 줄만 출력해요. awk 'NR==2' 도 같아요.",
    files: { 'members.csv': STAFF_CSV },
    check: [{ answer: lines(STAFF_CSV)[1]! }],
    solve: [{ sh: `sed -n '2p' members.csv > ${ANSWER}` }],
  },
]

export const linuxBank = numbered('linux', [
  ...logQuestions('access.log', BUS_LOG, BUS, '버스 API'),
  ...logQuestions('login.log', LOGIN_LOG, LOGIN, '로그인 API'),
  ...appQuestions('app.log', APP_LOG, APP, '앱 로그'),
  ...appQuestions('batch.log', BATCH_LOG, BATCH, '배치 로그'),
  ...csvQuestions('members.csv', STAFF_CSV, STAFF, '사원'),
  ...csvQuestions('club.csv', CLUB_CSV, CLUB, '동호회'),
  ...fileTasks,
  ...linuxTheory,
])
