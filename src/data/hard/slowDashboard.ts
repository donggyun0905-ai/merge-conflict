import { rand } from '../bank/kit'
import type { BankCheck } from '../bank/types'
import type { HardMission } from './types'

/**
 * Senior · SQL: a dashboard that takes 40 seconds (wiki: SQL 심화). Find the query that costs most in
 * total, index for the way it is asked, rewrite a condition an index cannot use, drop the indexes
 * nobody needs, and stop adding a year up on every click.
 */
const r = rand(915)
const STATIONS = ['강남', '시청', '사당', '홍대입구', '잠실']
const pad = (n: number) => String(n).padStart(2, '0')
interface Ride {
  id: number
  user: number
  station: string
  fare: number
  status: string
  at: string
}
const RIDES: Ride[] = Array.from({ length: 240 }, (_, i) => ({
  id: i + 1,
  user: 1 + r.int(0, 11),
  station: r.pick(STATIONS),
  fare: 1250 + r.int(0, 12) * 100,
  status: i % 24 === 7 ? 'waiting' : 'done',
  // Every minute is its own, so "the latest ride" has one answer.
  at: `2026-0${1 + Math.floor(i / 80)}-${pad(1 + (Math.floor(i / 3) % 27))} ${pad(6 + (i % 16))}:${pad(i % 60)}:00`,
}))
const values = RIDES.map((x) => `(${x.id}, ${x.user}, '${x.station}', ${x.fare}, '${x.status}', '${x.at}')`).join(', ')

/** query id, calls today, mean ms: q3 is not the slowest one, but the day's most expensive. */
const LOG = [
  ['q1', 12, 41_200, '1년치 역별 매출'],
  ['q2', 96, 3_100, '3월 매출'],
  ['q3', 88_400, 210, '한 회원의 최근 이용 20건'],
  ['q4', 1_440, 95, '처리 대기 건'],
  ['q5', 310_000, 1, '회원 하나'],
] as const
const total = (q: (typeof LOG)[number]) => q[1] * q[2]
const WORST = [...LOG].sort((a, b) => total(b) - total(a))[0]!

const index = (like: string, n: string, extra = ''): BankCheck => ({
  sql: `SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_rides' AND indexdef LIKE '${like}'${extra}`,
  rows: [[n]],
})
const MARCH =
  "SELECT station, sum(fare) AS total FROM hard_rides WHERE at >= '2026-03-01' AND at < '2026-04-01' GROUP BY station"
const DAILY =
  'SELECT at::date AS day, station, count(*)::int AS rides, sum(fare)::int AS total FROM hard_rides GROUP BY 1, 2'

export const slowDashboard: HardMission = {
  id: 'slow-dashboard',
  title: '40초 걸리는 대시보드',
  rank: 'senior',
  stack: 'sql',
  minMastery: 45,
  from: 'sungho',
  brief:
    '에휴… 아침마다 대시보드가 40초씩 걸리고, 그동안 다른 화면도 같이 느려져요. 어제의 쿼리 기록이 slow.csv 에 있어요 (번호, 부른 횟수, 평균 ms, 하는 일). 표는 hard_rides 하나예요. 가장 비싼 것부터 찾고, 묻는 방법에 맞는 인덱스를 걸고, 인덱스를 못 쓰는 조건을 고치고, 아무도 안 쓰는 인덱스는 치워 주세요. 답은 숫자까지 똑같아야 해요.',
  files: {
    'slow.csv': `id,calls,mean_ms,what\n${LOG.map((q) => q.join(',')).join('\n')}\n`,
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [
    {
      sql: `CREATE TABLE hard_rides (id int PRIMARY KEY, user_id int NOT NULL, station text NOT NULL, fare int NOT NULL, status text NOT NULL, at timestamp NOT NULL);
INSERT INTO hard_rides VALUES ${values};
CREATE INDEX hard_rides_station ON hard_rides (station);
CREATE INDEX hard_rides_station_copy ON hard_rides (station);
CREATE INDEX hard_rides_at ON hard_rides (at);
CREATE INDEX hard_rides_status ON hard_rides (status);
CREATE VIEW hard_march AS SELECT station, sum(fare) AS total FROM hard_rides WHERE to_char(at, 'YYYY-MM') = '2026-03' GROUP BY station;`,
    },
  ],
  steps: [
    {
      label: '하루 동안 DB 시간을 가장 많이 쓴 쿼리 번호 → answers/worst.txt (횟수 × 평균)',
      check: [{ answer: WORST[0], file: 'answers/worst.txt' }],
      solve: [
        {
          sh: "awk -F, 'NR > 1 {print $1, $2 * $3}' slow.csv | sort -k2 -rn | head -1 | awk '{print $1}' > answers/worst.txt",
        },
      ],
    },
    {
      label: '"한 회원의 최근 이용 20건" 이 정렬 없이 바로 나오는 인덱스 (회원, 최근 순)',
      check: [index('%(user_id, at DESC)%', '1')],
      solve: [{ sql: 'CREATE INDEX hard_rides_user_at ON hard_rides (user_id, at DESC)' }],
    },
    {
      label: '뷰 hard_march 를 at 의 인덱스를 쓸 수 있게 다시 만들기 (열을 함수로 감싸지 않기, 결과는 같게)',
      check: [
        {
          sql: "SELECT count(*) FROM pg_views WHERE viewname = 'hard_march' AND definition NOT ILIKE '%to_char%' AND definition NOT ILIKE '%date_trunc%' AND definition NOT ILIKE '%extract%' AND definition ILIKE '%2026-03-01%'",
          rows: [['1']],
        },
        {
          sqlSame: {
            sql: 'SELECT station, total FROM hard_march ORDER BY station',
            expected: `${MARCH} ORDER BY station`,
          },
        },
      ],
      solve: [{ sql: `CREATE OR REPLACE VIEW hard_march AS ${MARCH}` }],
    },
    {
      label: "처리 대기(status = 'waiting') 줄만 담는 작은 인덱스를 시간 순으로 걸고, 표 전체의 status 인덱스는 지우기",
      check: [
        index("%(at) WHERE (status = ''waiting''::text)%", '1'),
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_rides' AND indexdef LIKE '%(status)%'",
          rows: [['0']],
        },
      ],
      solve: [
        { sql: "CREATE INDEX hard_rides_waiting ON hard_rides (at) WHERE status = 'waiting'" },
        { sql: 'DROP INDEX hard_rides_status' },
      ],
    },
    {
      label: '같은 일을 하는 station 인덱스 둘 가운데 하나 지우기 (쓰기마다 둘 다 고치고 있어요)',
      check: [index('%(station)%', '1')],
      solve: [{ sql: 'DROP INDEX hard_rides_station_copy' }],
    },
    {
      label: '날마다 · 역마다 미리 더해 둔 표 hard_daily (day, station, rides, total), 기본 키는 (day, station)',
      check: [
        {
          sqlSame: {
            sql: 'SELECT day::text, station, rides::int, total::int FROM hard_daily ORDER BY 1, 2',
            expected: `SELECT day::text, station, rides, total FROM (${DAILY}) d ORDER BY 1, 2`,
          },
        },
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_daily' AND indexdef LIKE 'CREATE UNIQUE INDEX%(day, station)'",
          rows: [['1']],
        },
      ],
      solve: [
        { sql: `CREATE TABLE hard_daily AS ${DAILY}` },
        { sql: 'ALTER TABLE hard_daily ADD PRIMARY KEY (day, station)' },
      ],
    },
    {
      label: '역별 전체 매출 뷰 hard_station_total(station, total) 을 hard_daily 에서 읽기, 매출 큰 순',
      check: [
        {
          sqlSame: {
            sql: 'SELECT station, total::int FROM hard_station_total',
            expected: 'SELECT station, sum(fare)::int AS total FROM hard_rides GROUP BY station ORDER BY total DESC',
          },
        },
        {
          sql: "SELECT count(*) FROM pg_views WHERE viewname = 'hard_station_total' AND definition LIKE '%hard_daily%' AND definition NOT LIKE '%hard_rides%'",
          rows: [['1']],
        },
      ],
      solve: [
        {
          sql: 'CREATE VIEW hard_station_total AS SELECT station, sum(total) AS total FROM hard_daily GROUP BY station ORDER BY sum(total) DESC',
        },
      ],
    },
  ],
  prize: 1_800_000,
  mastery: 10,
  badge: '40초를 지운 사람',
  done: '에휴… 이제 커피 타러 안 가도 되겠네요. 가장 느린 것부터 고치는 사람은 많은데, 가장 비싼 것부터 찾는 사람은 드물어요.',
}
