import { rand } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 제자리 (8-11): a pretend train booking service for the holiday rush. Its README: a Redis
 * waiting line that pushes suspected scalpers back by their risk score, seats held for a few
 * minutes until paid, and not one seat sold twice.
 */

// ── 대기열: risk scores push people back, the first in line holds a seat ──

const r = rand(1106)
const USERS = Array.from({ length: 10 }, (_, i) => `u${String(i + 1).padStart(2, '0')}`)
/** Entry order: the score is the second they came in. */
const entered = USERS.map((u, i) => ({ user: u, at: 10 + i * 3 + r.int(0, 2) }))
/** Two accounts the risk model flagged: bought many, cancelled fast. */
const RISK = [
  { user: 'u02', risk: 40 },
  { user: 'u03', risk: 25 },
]
const after = entered.map((e) => ({ ...e, at: e.at + (RISK.find((x) => x.user === e.user)?.risk ?? 0) }))
const order = [...after].sort((a, b) => a.at - b.at)
if (new Set(after.map((e) => e.at)).size !== after.length) throw new Error('제자리 대기열: 점수가 겹쳐요')
const NEXT3 = order.slice(0, 3).map((e) => e.user)
const FIRST = NEXT3[0]!
const Q = 'hard:queue:chuseok'
const SEAT = 'hard:seat:run101:3A'

export const jejariQueue: HardMission = {
  id: 'co-jejari-queue',
  company: 'jejari',
  title: '추석 예매 대기열, 의심 계정은 뒤로',
  rank: 'intern',
  stack: 'redis',
  minMastery: 0,
  from: 'jaehyun',
  brief: `제자리 예매가 7시에 열렸어요. 대기열은 정렬 집합 ${Q} 이고 점수는 들어온 시각(초)이에요. 위험 모델이 risk.csv 의 계정을 골랐어요. 막지는 않고, 위험 점수만큼 순번을 뒤로 보내는 게 원칙이에요. 답 파일은 answers/ 에 둬요.`,
  files: {
    'risk.csv': 'user,risk\n' + RISK.map((x) => `${x.user},${x.risk}`).join('\n') + '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [{ redis: [['ZADD', Q, ...entered.flatMap((e) => [String(e.at), e.user])]] }],
  steps: [
    {
      label: 'risk.csv 의 계정마다 위험 점수만큼 점수를 올려 순번을 뒤로 (다른 사람은 그대로)',
      check: after.map((e) => ({ redisCmd: { cmd: ['ZSCORE', Q, e.user], reply: String(e.at) } })),
      solve: RISK.map((x) => ({ sh: `redis-cli ZINCRBY ${Q} ${x.risk} ${x.user}` })),
    },
    {
      label: '지금 맨 앞 세 사람 → answers/next3.txt (한 줄에 하나)',
      check: [{ lines: { file: 'answers/next3.txt', equals: NEXT3 } }],
      solve: [{ sh: `redis-cli ZRANGE ${Q} 0 2 > answers/next3.txt` }],
    },
    {
      label: `맨 앞 사람이 3A 좌석을 선점: ${SEAT} 값은 그 사람, 결제 기한 5분(300초) 뒤 자동 반환, 이미 있으면 덮지 않기`,
      check: [{ redis: { key: SEAT, value: FIRST, ttlMax: 300 } }],
      solve: [{ sh: `redis-cli SET ${SEAT} ${FIRST} NX EX 300` }],
    },
  ],
  prize: 1_500_000,
  mastery: 7,
  badge: '대기열 지기',
  done: '막지 않고 뒤로 보내는 것, 그리고 선점은 꼭 기한과 함께. 제자리 팀이 그 두 줄을 제일 좋아해요.',
}

// ── 좌석: the same seat sold twice ──

const s = rand(1107)
const RUNS = ['run101', 'run102', 'run103']
const SEATS = ['1A', '1B', '2A', '2B', '3A', '3B']
interface Booking {
  id: number
  run: string
  seat: string
  user: string
}
const bookings: Booking[] = []
const taken = new Set<string>()
for (let i = 0; bookings.length < 12; i++) {
  const run = s.pick(RUNS)
  const seat = s.pick(SEATS)
  if (taken.has(`${run}:${seat}`)) continue
  taken.add(`${run}:${seat}`)
  bookings.push({ id: bookings.length + 1, run, seat, user: `u${String(s.int(11, 60))}` })
}
// Three seats went out twice when two requests came in the same moment (later ids).
const doubled = [bookings[1]!, bookings[5]!, bookings[9]!].map((b, k) => ({
  ...b,
  id: 13 + k,
  user: `u${String(70 + k)}`,
}))
const ALL = [...bookings, ...doubled]
const LATE = doubled.map((b) => b.id).join(',')
const left = RUNS.map((run) => [run, String(SEATS.length - bookings.filter((b) => b.run === run).length)])

const BOOK_SQL = `CREATE TABLE hard_seats (run_id TEXT NOT NULL, seat_no TEXT NOT NULL);
INSERT INTO hard_seats VALUES ${RUNS.flatMap((run) => SEATS.map((seat) => `('${run}', '${seat}')`)).join(', ')};
CREATE TABLE hard_bookings (id INTEGER PRIMARY KEY, run_id TEXT NOT NULL, seat_no TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL);
INSERT INTO hard_bookings VALUES ${ALL.map((b) => `(${b.id}, '${b.run}', '${b.seat}', '${b.user}', 'confirmed')`).join(', ')};`

const LEFT = `SELECT s.run_id, count(*) - count(b.id) AS seats_left FROM hard_seats s
  LEFT JOIN hard_bookings b ON b.run_id = s.run_id AND b.seat_no = s.seat_no AND b.status = 'confirmed'
  GROUP BY s.run_id`

export const jejariSeat: HardMission = {
  id: 'co-jejari-seat',
  company: 'jejari',
  title: '같은 좌석이 두 번 팔렸다',
  rank: 'intern',
  stack: 'sql',
  minMastery: 0,
  from: 'sungho',
  brief:
    '에휴… 제자리 부하 테스트에서 같은 운행 · 같은 좌석이 두 사람에게 확정됐어요. 동시에 들어온 요청이라 먼저 들어온 예약(id 가 작은 것)이 맞아요. 바로잡고, DB 가 다시는 받지 않게 막고, 남은 좌석 뷰를 만들어 주세요. 표는 hard_bookings · hard_seats 예요.',
  setup: [{ sql: BOOK_SQL }],
  steps: [
    {
      label: "겹친 예약 중 늦게 들어온 것(id 가 큰 것)만 status 를 'cancelled' 로",
      tip: '겹친 곳부터 봐요: `SELECT run_id, seat_no, count(*) FROM hard_bookings GROUP BY run_id, seat_no HAVING count(*) > 1`. 늦은 쪽만 고르려면 같은 표를 한 번 더 읽어요. `UPDATE hard_bookings b SET status = … WHERE EXISTS (SELECT 1 FROM hard_bookings o WHERE …)` 에서, 운행 · 좌석이 같고 id 가 b 보다 작은 o 가 있으면 b 가 늦게 들어온 예약이에요.',
      check: [
        {
          sql: "SELECT string_agg(id::text, ',' ORDER BY id) FROM hard_bookings WHERE status = 'cancelled'",
          rows: [[LATE]],
        },
      ],
      solve: [
        {
          sql: "UPDATE hard_bookings b SET status = 'cancelled' WHERE EXISTS (SELECT 1 FROM hard_bookings o WHERE o.run_id = b.run_id AND o.seat_no = b.seat_no AND o.id < b.id)",
        },
      ],
    },
    {
      label:
        '확정(confirmed) 예약끼리만 운행 · 좌석이 겹치지 않게 막는 UNIQUE 인덱스 (취소된 줄은 지우지 않고 남겨 둬요)',
      tip: '그냥 `(run_id, seat_no)` 에 UNIQUE 를 걸면 취소된 줄과 확정된 줄이 같은 좌석이라 만들어지지 않아요. 인덱스 끝에 `WHERE` 를 붙이면 그 조건에 맞는 줄끼리만 따지는 **부분 인덱스**가 돼요: `CREATE UNIQUE INDEX 이름 ON hard_bookings (run_id, seat_no) WHERE …`. 조건에는 status 를 써요.',
      check: [
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_bookings' AND indexdef LIKE 'CREATE UNIQUE INDEX%' AND indexdef LIKE '%run_id%' AND indexdef LIKE '%seat_no%' AND indexdef LIKE '%confirmed%'",
          rows: [['1']],
        },
      ],
      solve: [
        {
          sql: "CREATE UNIQUE INDEX hard_bookings_seat_once ON hard_bookings (run_id, seat_no) WHERE status = 'confirmed'",
        },
      ],
    },
    {
      label: '운행별 남은 좌석 뷰 hard_seats_left(run_id, seats_left)',
      tip: '좌석 표 hard_seats 를 기준으로 hard_bookings 를 `LEFT JOIN` 해요. 확정된 예약만 붙게 status 조건은 WHERE 가 아니라 `ON` 에 둬요 (WHERE 에 두면 빈 좌석 줄이 사라져요). 운행별로 `GROUP BY` 하고 `count(*) - count(b.id)` 가 남은 좌석이에요. 뷰는 `CREATE VIEW hard_seats_left AS SELECT …`.',
      check: [
        { sql: 'SELECT run_id, seats_left::text FROM hard_seats_left ORDER BY run_id', rows: left },
        { sqlSame: { sql: 'SELECT * FROM hard_seats_left ORDER BY run_id', expected: `${LEFT} ORDER BY run_id` } },
      ],
      solve: [{ sql: `CREATE VIEW hard_seats_left AS ${LEFT}` }],
    },
  ],
  prize: 1_500_000,
  mastery: 7,
  badge: '좌석 한 번만',
  done: '고치는 것보다 막는 게 먼저예요. 부분 인덱스 하나로 취소 기록은 남기고 중복은 막았어요.',
}
