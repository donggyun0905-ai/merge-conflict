import { rand } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 맑은 출근길 (8-11): a desktop commute dashboard (Java Swing client, socket server). Its README:
 * the server keeps users and their alarms in plain files (users.txt, alarms_<id>.txt), reads
 * weather, fine dust and bus arrivals from public APIs, and refreshes the bus every 3 minutes.
 */

// ── 파일 저장소: alarms of people who left ──

const USERS = ['minji', 'hoon', 'seoa', 'jiho', 'yerin']
const LEFT = ['dami', 'kwon']
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI']
const r = rand(5505)
const alarms = Object.fromEntries(
  [...USERS, ...LEFT].map((u) => [
    u,
    Array.from({ length: 2 + r.int(0, 2) }, () => `${r.pick(DAYS)} 0${6 + r.int(0, 2)}:${r.pick(['00', '20', '40'])}`),
  ]),
)
const MONDAY = USERS.reduce((n, u) => n + alarms[u]!.filter((a) => a.startsWith('MON')).length, 0)
const CONFIG = 'server.port=9999\nbus.refresh.seconds=60\ndust.refresh.seconds=3600\n'

export const commuteFiles: HardMission = {
  id: 'co-commute-files',
  company: 'commute',
  title: '탈퇴한 사람의 알람이 아직 울린다',
  rank: 'intern',
  stack: 'linux',
  minMastery: 0,
  from: 'taesik',
  brief:
    '맑은 출근길 서버는 파일에 저장해요. data/users.txt 가 지금 회원이고, 알람은 data/alarms_<아이디>.txt (한 줄에 "요일 시각") 예요. 탈퇴한 사람 알람 파일이 남아 서버가 계속 읽어요. 그리고 버스 정보를 1분마다 불러서 공공 API 한도가 걱정이에요. README 대로 3분이면 돼요.',
  files: {
    'data/users.txt': USERS.join('\n') + '\n',
    ...Object.fromEntries([...USERS, ...LEFT].map((u) => [`data/alarms_${u}.txt`, alarms[u]!.join('\n') + '\n'])),
    'config.properties': CONFIG,
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: 'users.txt 에 없는 사람의 알람 파일 지우기 (회원 알람은 그대로)',
      check: [
        ...LEFT.map((u) => ({ file: `data/alarms_${u}.txt`, missing: true })),
        ...USERS.map((u) => ({ file: `data/alarms_${u}.txt`, equals: alarms[u]!.join('\n') + '\n' })),
      ],
      solve: LEFT.map((u) => ({ sh: `rm data/alarms_${u}.txt` })),
    },
    {
      label: '남은 회원 알람 중 월요일(MON) 알람 수 → answers/monday.txt',
      check: [{ answer: String(MONDAY), file: 'answers/monday.txt' }],
      solve: [{ sh: 'cat data/alarms_*.txt | grep -c MON > answers/monday.txt' }],
    },
    {
      label: 'config.properties 의 버스 새로고침을 180초로 (다른 줄은 그대로)',
      check: [
        { file: 'config.properties', equals: CONFIG.replace('bus.refresh.seconds=60', 'bus.refresh.seconds=180') },
      ],
      solve: [{ sh: "sed -i 's/bus.refresh.seconds=60/bus.refresh.seconds=180/' config.properties" }],
    },
  ],
  prize: 900_000,
  mastery: 6,
  badge: '알람 정리 담당',
  done: '파일 저장소는 지우는 것까지가 일이에요. 버스도 3분이면 아침 출근길에 충분해요.',
}

// ── 캐시: bus and dust answers kept too long ──

const STOPS = ['bus:seomyeon', 'bus:busanjin', 'bus:jeonpo', 'bus:munhyeon']
const REGIONS = ['dust:jin-gu', 'dust:nam-gu']
const hits = STOPS.map((s, i) => ({ stop: s.slice(4), n: 40 + i * 23 + r.int(0, 9) }))
const busiest = [...hits].sort((a, b) => b.n - a.n)[0]!.stop

export const commuteCache: HardMission = {
  id: 'co-commute-cache',
  company: 'commute',
  title: '버스가 떠났는데 도착 예정이라고 나온다',
  rank: 'intern',
  stack: 'redis',
  minMastery: 0,
  from: 'jaehyun',
  brief:
    '음… 맑은 출근길이 공공 API 답을 Redis 에 담아 두는데, 만료가 없어서 어제 버스가 아직 "3분 뒤 도착"이에요. 버스 캐시(hard:bus:*)는 3분, 미세먼지(hard:dust:*)는 1시간이면 충분해요. 설정 키 hard:config:city 는 지우면 안 돼요. 정류장 조회 수(hits.csv)로 인기 정류장 순위도 부탁해요.',
  files: {
    'hits.csv': 'stop,hits\n' + hits.map((h) => `${h.stop},${h.n}`).join('\n') + '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [
    {
      redis: [
        ...STOPS.map((k) => ['SET', `hard:${k}`, '{"next":"3분"}']),
        ...REGIONS.map((k) => ['SET', `hard:${k}`, '{"pm10":41}']),
        ['SET', 'hard:config:city', 'busan'],
      ],
    },
  ],
  steps: [
    {
      label: '버스 캐시 hard:bus:* 가 모두 180초 안에 만료되게',
      check: STOPS.map((k) => ({ redis: { key: `hard:${k}`, ttlMax: 180 } })),
      solve: [{ sh: 'redis-cli --scan --pattern "hard:bus:*" | xargs -I{} redis-cli EXPIRE {} 180' }],
    },
    {
      label: '미세먼지 캐시 hard:dust:* 는 3600초 안에, 설정 키 hard:config:city 는 만료 없이',
      check: [
        ...REGIONS.map((k) => ({ redis: { key: `hard:${k}`, ttlMax: 3600 } })),
        { redis: { key: 'hard:config:city', value: 'busan', persist: true } },
      ],
      solve: [{ sh: 'redis-cli --scan --pattern "hard:dust:*" | xargs -I{} redis-cli EXPIRE {} 3600' }],
    },
    {
      label: 'hits.csv 로 정렬 집합 hard:stop:hits (점수는 조회 수), 가장 많이 본 정류장 → answers/top.txt',
      check: [
        ...hits.map((h) => ({ redisCmd: { cmd: ['ZSCORE', 'hard:stop:hits', h.stop], reply: String(h.n) } })),
        { answer: busiest, file: 'answers/top.txt' },
      ],
      solve: [
        { sh: "awk -F, 'NR>1 {print $2, $1}' hits.csv | xargs redis-cli ZADD hard:stop:hits" },
        { sh: 'redis-cli ZREVRANGE hard:stop:hits 0 0 > answers/top.txt' },
      ],
    },
  ],
  prize: 900_000,
  mastery: 6,
  badge: '캐시 유통기한 관리자',
  done: '캐시는 언제 버릴지까지 정해야 캐시예요. 이제 떠난 버스는 3분 안에 사라져요.',
}
