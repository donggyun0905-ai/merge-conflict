import { counts, mostCommon, pad, rand, top } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Intern · Linux: three nights of gateway logs, a burst of 500s, one noisy address and a timeout
 * set ten times too short. Find it in the logs, block it, fix the config, ship it through Git.
 */
const r = rand(3030)
const DAYS = ['0302', '0303', '0304']
const PATHS = ['/api/route', '/api/arrival', '/api/dust', '/api/login', '/api/notice']
const IPS = ['10.0.0.12', '10.0.0.21', '10.0.0.34', '10.0.0.47', '10.0.0.58']
const BAD_IP = '10.0.0.66'

interface Hit {
  time: string
  ip: string
  path: string
  status: number
  ms: number
}

const hits: Record<string, Hit[]> = {}
for (const [d, day] of DAYS.entries()) {
  const list: Hit[] = []
  for (let i = 0; i < 70; i++) {
    const hour = r.int(0, 5)
    // The bad night: 03:xx on the second day, mostly one address hammering /api/route.
    const storm = d === 1 && hour === 3
    const ip = storm && r.next() < 0.6 ? BAD_IP : r.pick(IPS)
    const status = storm ? (r.next() < 0.7 ? 500 : 200) : r.next() < 0.06 ? 500 : r.next() < 0.1 ? 404 : 200
    list.push({
      time: `2026-03-${day.slice(2)}T${pad(hour)}:${pad(r.int(0, 59))}:${pad(r.int(0, 59))}`,
      ip,
      path: storm && ip === BAD_IP ? '/api/route' : r.pick(PATHS),
      status,
      ms: status === 500 ? 3000 + r.int(0, 40) : 40 + r.int(0, 400),
    })
  }
  hits[day] = list.sort((a, b) => a.time.localeCompare(b.time))
}
const line = (h: Hit) => `${h.time} ${h.ip} GET ${h.path} ${h.status} ${h.ms}`
const all = DAYS.flatMap((d) => hits[d]!)
const errors = all.filter((h) => h.status === 500)
const HOUR = mostCommon(errors.map((h) => h.time.slice(11, 13)))
const inHour = errors.filter((h) => h.time.slice(11, 13) === HOUR)
const ipCounts = counts(inHour.map((h) => h.ip))
const IP = top([...ipCounts.keys()], (k) => ipCounts.get(k)!)
if (IP !== BAD_IP) throw new Error('하드 업무 데이터: 범인 IP 가 달라요')

const CONF = `# 게이트웨이 설정 (오태식)
listen = 8080
upstream = route-service:9000
upstream_timeout = 3s
max_body = 1m
`
const FIXED = CONF.replace('upstream_timeout = 3s', 'upstream_timeout = 30s')
const BLOCK = '10.9.0.4\n10.9.0.17\n'
const BRANCH = 'hotfix/night-500'

export const nightOutage: HardMission = {
  id: 'night-outage',
  title: '새벽 3시, 게이트웨이가 500 을 뱉었다',
  rank: 'intern',
  stack: 'linux',
  minMastery: 10,
  from: 'taesik',
  brief: `짧게요. 사흘 동안 새벽마다 길찾기 API 가 500 을 냈어요. 로그는 ~/hard/night-outage/logs 에 날짜별로 있어요(시각 · IP · 메서드 · 경로 · 상태 · 걸린 ms). 원인을 찾고, 막고, 고쳐서 main 까지 올려 주세요. 답 파일은 answers/ 에 둬요.`,
  files: {
    ...Object.fromEntries(DAYS.map((d) => [`logs/access-${d}.log`, hits[d]!.map(line).join('\n') + '\n'])),
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [
    {
      git: {
        commits: [
          { message: 'chore: 게이트웨이 설정', files: { 'conf/gateway.conf': CONF } },
          { message: 'chore: 차단 목록', files: { 'conf/blocklist.txt': BLOCK } },
        ],
      },
    },
  ],
  steps: [
    {
      label: '사흘 동안 상태 500 인 요청 수 → answers/errors.txt',
      check: [{ answer: String(errors.length), file: 'answers/errors.txt' }],
      solve: [
        {
          sh: "cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500' | wc -l > answers/errors.txt",
        },
      ],
    },
    {
      label: '500 이 가장 많이 난 시(두 자리, 예: 07) → answers/hour.txt',
      check: [{ answer: HOUR, file: 'answers/hour.txt' }],
      solve: [
        {
          sh: "cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500 {print $1}' | cut -c12-13 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/hour.txt",
        },
      ],
    },
    {
      label: '그 시간대 500 을 가장 많이 받은 IP → answers/ip.txt',
      check: [{ answer: IP, file: 'answers/ip.txt' }],
      solve: [
        {
          sh: `cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500 {print $1, $2}' | grep T${HOUR}: | awk '{print $2}' | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/ip.txt`,
        },
      ],
    },
    {
      label: '500 난 줄만 시간 순서대로 incident.log 로 (원래 줄 그대로)',
      check: [{ file: 'incident.log', equals: errors.map(line).join('\n') + '\n' }],
      solve: [
        { sh: "cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500' > incident.log" },
      ],
    },
    {
      label: '그 IP 를 conf/blocklist.txt 에 한 줄 추가',
      check: [{ lines: { file: 'conf/blocklist.txt', equals: ['10.9.0.4', '10.9.0.17', IP] } }],
      solve: [{ sh: `echo ${IP} >> conf/blocklist.txt` }],
    },
    {
      label: 'conf/gateway.conf 의 upstream_timeout 을 30s 로',
      check: [{ file: 'conf/gateway.conf', equals: FIXED }],
      solve: [{ sh: "sed -i 's/upstream_timeout = 3s/upstream_timeout = 30s/' conf/gateway.conf" }],
    },
    {
      label: `두 설정을 ${BRANCH} 브랜치에 커밋`,
      check: [
        { git: { ref: BRANCH, file: 'conf/gateway.conf', equals: FIXED } },
        { git: { ref: BRANCH, file: 'conf/blocklist.txt', equals: `${BLOCK}${IP}\n` } },
      ],
      solve: [
        { sh: `git switch -c ${BRANCH}` },
        { sh: 'git add conf/gateway.conf conf/blocklist.txt' },
        { sh: 'git commit -m "fix: 새벽 500 - 타임아웃 30초, 공격 IP 차단"' },
      ],
    },
    {
      label: 'main 에 머지',
      check: [
        { git: { ref: 'main', file: 'conf/gateway.conf', equals: FIXED } },
        { git: { ref: 'main', file: 'conf/blocklist.txt', equals: `${BLOCK}${IP}\n` } },
      ],
      solve: [{ sh: 'git switch main' }, { sh: `git merge ${BRANCH}` }],
    },
  ],
  prize: 500_000,
  mastery: 8,
  badge: '새벽 로그 탐정',
  done: '로그만 보고 원인 · 범인 · 처방까지 혼자 찾았네요. 다음 야간 당직표에 이름 올려 둘게요. 농담이에요.',
}
