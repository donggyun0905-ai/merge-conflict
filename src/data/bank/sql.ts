import { sqlTheory } from './theory'
import { numbered, rand } from './kit'
import type { Spec } from './kit'
import type { BankCheck } from './types'

/**
 * SQL problems on daily_* tables. Questions are answered with a view named daily_answer and judged
 * against a reference query on the same tables; changes are judged by the rows left behind.
 */
const q = (s: string) => `'${s.replace(/'/g, "''")}'`
const values = (rows: (string | number | null)[][]) =>
  rows
    .map((r) => `(${r.map((v) => (v === null ? 'NULL' : typeof v === 'number' ? v : q(v))).join(', ')})`)
    .join(',\n  ')

// ── Data: the subway ────────────────────────────────────────────────────────

const STATIONS: [number, string, string, number][] = [
  [1, '강남', '2호선', 1982],
  [2, '역삼', '2호선', 1982],
  [3, '선릉', '2호선', 1982],
  [4, '서울역', '1호선', 1974],
  [5, '시청', '1호선', 1974],
  [6, '여의도', '5호선', 1996],
  [7, '광화문', '5호선', 1996],
  [8, '판교', '신분당선', 2011],
  [9, '정자', '신분당선', 2011],
  [10, '마곡나루', '9호선', 2018],
]
const RIDER_NAMES = [
  '김하늘',
  '이도윤',
  '박서연',
  '최지호',
  '정민서',
  '강예준',
  '조하은',
  '윤시우',
  '장서진',
  '임도현',
  '한유나',
  '오지안',
]
const CARDS = ['adult', 'adult', 'youth', 'senior']
const RIDERS: [number, string, string, string][] = RIDER_NAMES.map((n, i) => [
  i + 1,
  n,
  CARDS[i % 4]!,
  `2026-0${1 + (i % 3)}-${String(3 + i).padStart(2, '0')}`,
])
const r1 = rand(101)
const DAYS = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']
const TRIPS: [number, number, number, number, number, string, number][] = Array.from({ length: 60 }, (_, i) => {
  // Riders 11 and 12 never ride; station 10 is never a destination.
  const rider = 1 + (i % 10)
  const from = 1 + r1.int(0, 9)
  let to = 1 + r1.int(0, 8)
  if (to === from) to = from === 9 ? 1 : from + 1
  if (to === 10) to = 9
  return [i + 1, rider, from, to, 1250 + r1.int(0, 6) * 100, DAYS[i % 5]!, 4 + r1.int(0, 40) + (i % 7)]
})
// Two rows from the test device: a ride of 0 minutes from a station to itself.
TRIPS.push([61, 3, 4, 4, 0, '2026-03-06', 0], [62, 5, 7, 7, 0, '2026-03-06', 0])

const SUBWAY = `CREATE TABLE daily_stations (id int PRIMARY KEY, name text NOT NULL, line text NOT NULL, opened int NOT NULL);
CREATE TABLE daily_riders (id int PRIMARY KEY, name text, card text NOT NULL, joined date NOT NULL);
CREATE TABLE daily_trips (id int PRIMARY KEY, rider_id int NOT NULL, from_station int NOT NULL, to_station int NOT NULL, fare int NOT NULL, day date NOT NULL, minutes int NOT NULL);
INSERT INTO daily_stations VALUES
  ${values(STATIONS)};
INSERT INTO daily_riders VALUES
  ${values(RIDERS)};
INSERT INTO daily_trips VALUES
  ${values(TRIPS)};`

const SUBWAY_TABLES =
  '표: daily_stations(id, name, line, opened) · daily_riders(id, name, card, joined) · daily_trips(id, rider_id, from_station, to_station, fare, day, minutes).'

// ── Data: the shop ──────────────────────────────────────────────────────────

const PRODUCTS: [number, string, string, number][] = [
  [1, '정기권 케이스', 'goods', 4900],
  [2, '보조배터리', 'device', 25000],
  [3, '우산', 'goods', 9900],
  [4, '텀블러', 'goods', 15000],
  [5, '무선 이어폰', 'device', 59000],
  [6, '충전 케이블', 'device', 7900],
  [7, '마스크 10입', 'care', 5500],
  [8, '손난로', 'care', 3000],
]
const CUSTOMERS: [number, string, string, string | null][] = [
  [1, '김민준', 'seoul', 'minjun@mail.kr'],
  [2, '이서연', 'busan', 'seoyeon@mail.kr'],
  [3, '박도윤', 'seoul', null],
  [4, '최하은', 'incheon', 'haeun@mail.kr'],
  [5, '정시우', 'seoul', 'siwoo@mail.kr'],
  [6, '강지아', 'busan', null],
  [7, '조예준', 'daegu', 'yejun@mail.kr'],
  [8, '윤수아', 'seoul', 'sua@mail.kr'],
]
const r2 = rand(202)
const STATUSES = ['paid', 'paid', 'paid', 'shipped', 'cancelled', 'refunded']
const ORDERS: [number, number, number, number, string, string][] = Array.from({ length: 40 }, (_, i) => [
  i + 1,
  // Customer 8 has no orders.
  1 + (i % 7),
  1 + r2.int(0, 7),
  1 + r2.int(0, 3),
  STATUSES[r2.int(0, 5)]!,
  `2026-03-0${2 + (i % 5)}`,
])
const SHOP = `CREATE TABLE daily_products (id int PRIMARY KEY, name text NOT NULL, category text NOT NULL, price int NOT NULL);
CREATE TABLE daily_customers (id int PRIMARY KEY, name text NOT NULL, city text NOT NULL, email text);
CREATE TABLE daily_orders (id int PRIMARY KEY, customer_id int NOT NULL, product_id int NOT NULL, qty int NOT NULL, status text NOT NULL, ordered date NOT NULL);
INSERT INTO daily_products VALUES
  ${values(PRODUCTS)};
INSERT INTO daily_customers VALUES
  ${values(CUSTOMERS)};
INSERT INTO daily_orders VALUES
  ${values(ORDERS)};`
const SHOP_TABLES =
  '표: daily_products(id, name, category, price) · daily_customers(id, name, city, email) · daily_orders(id, customer_id, product_id, qty, status, ordered).'

// ── Data: attendance ────────────────────────────────────────────────────────

const EMPLOYEES: [number, string, string, number | null][] = [
  [1, '오태식', 'infra', null],
  [2, '최유나', 'platform', 1],
  [3, '윤성호', 'data', 1],
  [4, '김하늘', 'data', 3],
  [5, '서지윤', 'dataplatform', 1],
  [6, '문재현', 'dataplatform', 5],
  [7, '강보라', 'security', 1],
  [8, '이서준', 'service', 2],
  [9, '박지훈', 'service', 2],
]
const r3 = rand(303)
const ATTEND: [number, number, string, string, string][] = []
for (const day of DAYS)
  for (const [id] of EMPLOYEES) {
    if (r3.int(0, 9) === 0) continue // a day off
    const inH = 8 + r3.int(0, 2)
    const inM = r3.int(0, 59)
    const outH = 17 + r3.int(0, 4)
    ATTEND.push([
      ATTEND.length + 1,
      id,
      day,
      `${String(inH).padStart(2, '0')}:${String(inM).padStart(2, '0')}`,
      `${outH}:${String(r3.int(0, 59)).padStart(2, '0')}`,
    ])
  }
const OFFICE = `CREATE TABLE daily_employees (id int PRIMARY KEY, name text NOT NULL, team text NOT NULL, manager_id int);
CREATE TABLE daily_attendance (id int PRIMARY KEY, employee_id int NOT NULL, day date NOT NULL, came time NOT NULL, left_at time NOT NULL);
INSERT INTO daily_employees VALUES
  ${values(EMPLOYEES)};
INSERT INTO daily_attendance VALUES
  ${values(ATTEND)};`
const OFFICE_TABLES =
  '표: daily_employees(id, name, team, manager_id) · daily_attendance(id, employee_id, day, came, left_at).'

// ── Helpers ─────────────────────────────────────────────────────────────────

/** The tables must still hold all their rows (no deleting your way to an answer). */
const intact = (counts: Record<string, number>): BankCheck[] =>
  Object.entries(counts).map(([t, n]) => ({ sql: `SELECT count(*) FROM ${t}`, rows: [[String(n)]] }))
const SUBWAY_INTACT = intact({
  daily_stations: STATIONS.length,
  daily_riders: RIDERS.length,
  daily_trips: TRIPS.length,
})
const SHOP_INTACT = intact({
  daily_products: PRODUCTS.length,
  daily_customers: CUSTOMERS.length,
  daily_orders: ORDERS.length,
})
const OFFICE_INTACT = intact({ daily_employees: EMPLOYEES.length, daily_attendance: ATTEND.length })

const VIEW_HINT = 'CREATE VIEW daily_answer AS SELECT … 로 만들어요. 고치려면 DROP VIEW daily_answer 후 다시 만들어요.'

function view(
  setup: string,
  tables: string,
  guard: BankCheck[],
  level: 1 | 2 | 3,
  title: string,
  ask: string,
  hint: string,
  reference: string,
): Spec {
  return {
    level,
    title,
    text: `${ask} 결과를 보여 주는 뷰 daily_answer 를 만들어 주세요. ${tables}`,
    hint: `${hint} ${VIEW_HINT}`,
    setup: [{ sql: setup }],
    check: [{ sqlSame: { sql: 'SELECT * FROM daily_answer', expected: reference } }, ...guard],
    solve: [{ sql: `CREATE VIEW daily_answer AS ${reference};` }],
  }
}

const subway = (level: 1 | 2 | 3, title: string, ask: string, hint: string, ref: string) =>
  view(SUBWAY, SUBWAY_TABLES, SUBWAY_INTACT, level, title, ask, hint, ref)
const shop = (level: 1 | 2 | 3, title: string, ask: string, hint: string, ref: string) =>
  view(SHOP, SHOP_TABLES, SHOP_INTACT, level, title, ask, hint, ref)
const office = (level: 1 | 2 | 3, title: string, ask: string, hint: string, ref: string) =>
  view(OFFICE, OFFICE_TABLES, OFFICE_INTACT, level, title, ask, hint, ref)

function change(
  setup: string,
  level: 1 | 2 | 3,
  title: string,
  text: string,
  hint: string,
  fix: string,
  check: BankCheck[],
): Spec {
  return { level, title, text, hint, setup: [{ sql: setup }], check, solve: [{ sql: fix }] }
}

// ── Questions ───────────────────────────────────────────────────────────────

const subwayViews: Spec[] = [
  subway(
    1,
    '전체 이용 건수',
    '이용 기록(daily_trips)이 모두 몇 건인지',
    'count(*) 는 줄 수를 세요.',
    'SELECT count(*) AS trips FROM daily_trips',
  ),
  subway(1, '요금 합계', '모든 이용 요금(fare)의 합계', 'sum(열)', 'SELECT sum(fare) AS total FROM daily_trips'),
  subway(
    1,
    '2호선 역 목록',
    '2호선 역 이름을 id 순으로',
    "WHERE line = '2호선' ORDER BY id",
    "SELECT name FROM daily_stations WHERE line = '2호선' ORDER BY id",
  ),
  subway(
    1,
    '2000년 이전 개통',
    '2000년 전에 개통한 역의 이름과 개통 연도를, 개통 연도 순(같으면 이름순)으로',
    'WHERE opened < 2000 ORDER BY opened, name',
    'SELECT name, opened FROM daily_stations WHERE opened < 2000 ORDER BY opened, name',
  ),
  subway(
    1,
    '청소년 카드 회원',
    '카드 종류가 youth 인 회원 이름을 이름순으로',
    "WHERE card = 'youth' ORDER BY name",
    "SELECT name FROM daily_riders WHERE card = 'youth' ORDER BY name",
  ),
  subway(
    2,
    '날짜별 이용 건수',
    '날짜(day)별 이용 건수를 날짜순으로 (열: day, trips)',
    'GROUP BY day ORDER BY day',
    'SELECT day, count(*) AS trips FROM daily_trips GROUP BY day ORDER BY day',
  ),
  subway(
    2,
    '카드 종류별 회원 수',
    '카드 종류(card)별 회원 수를 card 이름순으로',
    'GROUP BY card',
    'SELECT card, count(*) AS riders FROM daily_riders GROUP BY card ORDER BY card',
  ),
  subway(
    2,
    '노선별 역 수',
    '노선(line)별 역 수를, 역이 많은 순(같으면 노선 이름순)으로',
    'GROUP BY line ORDER BY count(*) DESC, line',
    'SELECT line, count(*) AS stations FROM daily_stations GROUP BY line ORDER BY count(*) DESC, line',
  ),
  subway(
    2,
    '출발 많은 역 TOP 3',
    '출발(from_station)이 가장 많은 역 3곳의 이름과 건수를, 많은 순(같으면 이름순)으로',
    'daily_trips 와 daily_stations 를 JOIN 하고 GROUP BY, ORDER BY, LIMIT 3.',
    'SELECT s.name, count(*) AS n FROM daily_trips t JOIN daily_stations s ON s.id = t.from_station GROUP BY s.name ORDER BY n DESC, s.name LIMIT 3',
  ),
  subway(
    2,
    '한 번도 안 탄 회원',
    '이용 기록이 하나도 없는 회원 이름을 이름순으로',
    'LEFT JOIN 후 WHERE t.id IS NULL, 또는 NOT EXISTS.',
    'SELECT r.name FROM daily_riders r WHERE NOT EXISTS (SELECT 1 FROM daily_trips t WHERE t.rider_id = r.id) ORDER BY r.name',
  ),
  subway(
    2,
    '도착지로 안 쓰인 역',
    '도착역(to_station)으로 한 번도 쓰이지 않은 역 이름을 id 순으로',
    'NOT IN (SELECT to_station FROM …) 이나 NOT EXISTS.',
    'SELECT name FROM daily_stations WHERE id NOT IN (SELECT to_station FROM daily_trips) ORDER BY id',
  ),
  subway(
    2,
    '회원별 쓴 돈 TOP 5',
    '요금을 가장 많이 쓴 회원 5명의 이름과 합계를, 많은 순(같으면 이름순)으로',
    'JOIN 후 GROUP BY r.name, sum(fare), ORDER BY … LIMIT 5',
    'SELECT r.name, sum(t.fare) AS spent FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id GROUP BY r.name ORDER BY spent DESC, r.name LIMIT 5',
  ),
  subway(
    2,
    '하루 요금 30만 넘은 날',
    '요금 합계가 30000원 넘은 날짜와 합계를 날짜순으로',
    'GROUP BY 다음의 조건은 HAVING 에 써요.',
    'SELECT day, sum(fare) AS total FROM daily_trips GROUP BY day HAVING sum(fare) > 30000 ORDER BY day',
  ),
  subway(
    2,
    '날짜별 이용한 사람 수',
    '날짜별로 이용한 서로 다른 회원 수를 날짜순으로',
    'count(DISTINCT rider_id)',
    'SELECT day, count(DISTINCT rider_id) AS riders FROM daily_trips GROUP BY day ORDER BY day',
  ),
  subway(
    2,
    '노선별 평균 이용 시간',
    '출발역 노선별 평균 이용 시간(minutes, 소수 첫째 자리 반올림)을 노선 이름순으로',
    'round(avg(minutes), 1)',
    'SELECT s.line, round(avg(t.minutes), 1) AS avg_minutes FROM daily_trips t JOIN daily_stations s ON s.id = t.from_station GROUP BY s.line ORDER BY s.line',
  ),
  subway(
    1,
    '0분 이용 기록',
    '출발역과 도착역이 같은(시험 기기) 기록의 id 를 id 순으로',
    'WHERE from_station = to_station',
    'SELECT id FROM daily_trips WHERE from_station = to_station ORDER BY id',
  ),
  subway(
    2,
    '회원별 첫 이용일',
    '이용 기록이 있는 회원의 이름과 첫 이용일(가장 이른 day)을 이름순으로',
    'min(day) 와 GROUP BY',
    'SELECT r.name, min(t.day) AS first_day FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id GROUP BY r.name ORDER BY r.name',
  ),
  subway(
    2,
    '가장 오래 탄 기록',
    '이용 시간이 가장 긴 기록 하나의 회원 이름과 분을 (같으면 기록 id 가 작은 것)',
    'ORDER BY minutes DESC, t.id LIMIT 1',
    'SELECT r.name, t.minutes FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id ORDER BY t.minutes DESC, t.id LIMIT 1',
  ),
  subway(
    3,
    '날짜별 누적 요금',
    '날짜별 요금 합계와 그날까지의 누적 합계를 날짜순으로 (열: day, total, running)',
    '윈도 함수: sum(sum(fare)) OVER (ORDER BY day)',
    'SELECT day, sum(fare) AS total, sum(sum(fare)) OVER (ORDER BY day) AS running FROM daily_trips GROUP BY day ORDER BY day',
  ),
  subway(
    3,
    '쓴 돈 순위',
    '이용 기록이 있는 회원의 이름, 쓴 돈, 순위(RANK, 많을수록 1)를 순위 다음 이름순으로',
    'RANK() OVER (ORDER BY sum(fare) DESC)',
    'SELECT r.name, sum(t.fare) AS spent, rank() OVER (ORDER BY sum(t.fare) DESC) AS rnk FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id GROUP BY r.name ORDER BY rnk, r.name',
  ),
  subway(
    3,
    '노선별 이용 비중',
    '출발역 노선별 이용 건수와 전체 대비 비율(%, 소수 첫째 자리 반올림)을 건수 많은 순(같으면 노선 이름순)으로',
    'count(*) * 100.0 / sum(count(*)) OVER ()',
    'SELECT s.line, count(*) AS n, round(count(*) * 100.0 / sum(count(*)) OVER (), 1) AS pct FROM daily_trips t JOIN daily_stations s ON s.id = t.from_station GROUP BY s.line ORDER BY n DESC, s.line',
  ),
  subway(
    3,
    '회원별 가장 긴 이용',
    '이용 기록이 있는 회원마다 가장 오래 탄 기록의 분을, 이름순으로 (열: name, longest)',
    'max(minutes) 와 GROUP BY 면 돼요.',
    'SELECT r.name, max(t.minutes) AS longest FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id GROUP BY r.name ORDER BY r.name',
  ),
  subway(
    3,
    '같은 역 왕복',
    '출발과 도착을 바꾼 기록(A→B 와 B→A)이 모두 있는 역 쌍을 (작은 id, 큰 id) 로, 작은 id 다음 큰 id 순으로',
    '자기 자신과 JOIN: a.from_station = b.to_station AND a.to_station = b.from_station, a.from_station < a.to_station, DISTINCT.',
    'SELECT DISTINCT a.from_station AS a_id, a.to_station AS b_id FROM daily_trips a JOIN daily_trips b ON a.from_station = b.to_station AND a.to_station = b.from_station WHERE a.from_station < a.to_station ORDER BY a_id, b_id',
  ),
]

const shopViews: Spec[] = [
  shop(
    1,
    '서울 고객',
    '도시(city)가 seoul 인 고객 이름을 id 순으로',
    "WHERE city = 'seoul'",
    "SELECT name FROM daily_customers WHERE city = 'seoul' ORDER BY id",
  ),
  shop(
    1,
    '이메일 없는 고객',
    '이메일이 비어 있는(NULL) 고객 이름을 id 순으로',
    'IS NULL',
    'SELECT name FROM daily_customers WHERE email IS NULL ORDER BY id',
  ),
  shop(
    1,
    '만 원 넘는 상품',
    '가격이 10000원 넘는 상품 이름과 가격을 비싼 순으로',
    'WHERE price > 10000 ORDER BY price DESC',
    'SELECT name, price FROM daily_products WHERE price > 10000 ORDER BY price DESC',
  ),
  shop(
    1,
    '취소 주문 수',
    '상태가 cancelled 인 주문 수',
    "count(*) … WHERE status = 'cancelled'",
    "SELECT count(*) AS n FROM daily_orders WHERE status = 'cancelled'",
  ),
  shop(
    2,
    '상태별 주문 수',
    '상태(status)별 주문 수를 status 이름순으로',
    'GROUP BY status',
    'SELECT status, count(*) AS n FROM daily_orders GROUP BY status ORDER BY status',
  ),
  shop(
    2,
    '카테고리별 평균 가격',
    '카테고리별 평균 가격(정수로 반올림)을 카테고리 이름순으로',
    'round(avg(price))',
    'SELECT category, round(avg(price)) AS avg_price FROM daily_products GROUP BY category ORDER BY category',
  ),
  shop(
    2,
    '결제 금액 합계',
    '취소 · 환불을 뺀 주문의 금액 합계 (qty × price)',
    "JOIN 후 sum(o.qty * p.price), WHERE status NOT IN ('cancelled', 'refunded')",
    "SELECT sum(o.qty * p.price) AS revenue FROM daily_orders o JOIN daily_products p ON p.id = o.product_id WHERE o.status NOT IN ('cancelled', 'refunded')",
  ),
  shop(
    2,
    '상품별 판매 수량',
    '상품별 판매 수량 합계(취소 제외)를 많은 순(같으면 상품 이름순)으로 (열: name, qty)',
    "JOIN, WHERE status <> 'cancelled', GROUP BY",
    "SELECT p.name, sum(o.qty) AS qty FROM daily_orders o JOIN daily_products p ON p.id = o.product_id WHERE o.status <> 'cancelled' GROUP BY p.name ORDER BY qty DESC, p.name",
  ),
  shop(
    2,
    '주문 없는 고객',
    '주문이 하나도 없는 고객 이름을 id 순으로',
    'LEFT JOIN … WHERE o.id IS NULL',
    'SELECT c.name FROM daily_customers c LEFT JOIN daily_orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.id',
  ),
  shop(
    2,
    '도시별 매출',
    '도시별 결제 금액 합계(취소 · 환불 제외)를 많은 순(같으면 도시 이름순)으로',
    '세 표를 JOIN 해요.',
    "SELECT c.city, sum(o.qty * p.price) AS revenue FROM daily_orders o JOIN daily_products p ON p.id = o.product_id JOIN daily_customers c ON c.id = o.customer_id WHERE o.status NOT IN ('cancelled', 'refunded') GROUP BY c.city ORDER BY revenue DESC, c.city",
  ),
  shop(
    2,
    '날짜별 주문 수',
    '주문일(ordered)별 주문 수를 날짜순으로',
    'GROUP BY ordered',
    'SELECT ordered, count(*) AS n FROM daily_orders GROUP BY ordered ORDER BY ordered',
  ),
  shop(
    2,
    '두 번 넘게 산 상품',
    '같은 고객이 같은 상품을 두 번 넘게(3회 이상) 주문한 경우의 고객 이름 · 상품 이름 · 횟수를 고객 이름 다음 상품 이름순으로',
    'GROUP BY 두 열, HAVING count(*) >= 3',
    'SELECT c.name AS customer, p.name AS product, count(*) AS n FROM daily_orders o JOIN daily_customers c ON c.id = o.customer_id JOIN daily_products p ON p.id = o.product_id GROUP BY c.name, p.name HAVING count(*) >= 3 ORDER BY customer, product',
  ),
  shop(
    3,
    '고객별 가장 비싼 주문',
    '고객마다 금액(qty × price)이 가장 큰 주문 하나의 고객 이름과 금액을 고객 이름순으로 (같은 금액이면 하나만)',
    'max(o.qty * p.price) 와 GROUP BY c.name',
    'SELECT c.name, max(o.qty * p.price) AS biggest FROM daily_orders o JOIN daily_products p ON p.id = o.product_id JOIN daily_customers c ON c.id = o.customer_id GROUP BY c.name ORDER BY c.name',
  ),
  shop(
    3,
    '카테고리 매출 순위',
    '카테고리별 결제 금액(취소 · 환불 제외)과 순위(RANK)를 순위 다음 카테고리 이름순으로',
    'rank() OVER (ORDER BY sum(…) DESC)',
    "SELECT p.category, sum(o.qty * p.price) AS revenue, rank() OVER (ORDER BY sum(o.qty * p.price) DESC) AS rnk FROM daily_orders o JOIN daily_products p ON p.id = o.product_id WHERE o.status NOT IN ('cancelled', 'refunded') GROUP BY p.category ORDER BY rnk, p.category",
  ),
  shop(
    3,
    '환불률 높은 상품',
    '주문 대비 환불(refunded) 비율(%, 소수 첫째 자리 반올림)이 0 보다 큰 상품을 비율 높은 순(같으면 이름순)으로 (열: name, pct)',
    "count(*) FILTER (WHERE status = 'refunded') * 100.0 / count(*)",
    "SELECT p.name, round(count(*) FILTER (WHERE o.status = 'refunded') * 100.0 / count(*), 1) AS pct FROM daily_orders o JOIN daily_products p ON p.id = o.product_id GROUP BY p.name HAVING count(*) FILTER (WHERE o.status = 'refunded') > 0 ORDER BY pct DESC, p.name",
  ),
  shop(
    3,
    '가격대 나누기',
    "상품을 가격대로 나눠(1만 원 미만 'low', 3만 원 미만 'mid', 그 위 'high') 가격대별 상품 수를 low, mid, high 순으로",
    'CASE WHEN … THEN … END 로 가격대를 만들고 GROUP BY. 순서도 CASE 로.',
    "SELECT band, count(*) AS n FROM (SELECT CASE WHEN price < 10000 THEN 'low' WHEN price < 30000 THEN 'mid' ELSE 'high' END AS band FROM daily_products) b GROUP BY band ORDER BY CASE band WHEN 'low' THEN 1 WHEN 'mid' THEN 2 ELSE 3 END",
  ),
]

const officeViews: Spec[] = [
  office(
    1,
    '데이터팀 사람',
    'team 이 data 인 직원 이름을 id 순으로',
    "WHERE team = 'data'",
    "SELECT name FROM daily_employees WHERE team = 'data' ORDER BY id",
  ),
  office(
    1,
    '팀장 없는 사람',
    '상사(manager_id)가 없는 직원 이름',
    'IS NULL',
    'SELECT name FROM daily_employees WHERE manager_id IS NULL ORDER BY id',
  ),
  office(
    2,
    '팀별 인원',
    '팀별 인원을 많은 순(같으면 팀 이름순)으로',
    'GROUP BY team',
    'SELECT team, count(*) AS n FROM daily_employees GROUP BY team ORDER BY n DESC, team',
  ),
  office(
    2,
    '직원과 상사',
    '상사가 있는 직원의 이름과 상사 이름을 직원 id 순으로 (열: name, manager)',
    '같은 표를 두 번 JOIN 해요(별칭 e, m).',
    'SELECT e.name, m.name AS manager FROM daily_employees e JOIN daily_employees m ON m.id = e.manager_id ORDER BY e.id',
  ),
  office(
    2,
    '부하가 가장 많은 사람',
    '직속 부하가 가장 많은 사람의 이름과 부하 수 (같으면 이름순 첫 사람)',
    'GROUP BY manager_id 후 JOIN, ORDER BY … LIMIT 1',
    'SELECT m.name, count(*) AS reports FROM daily_employees e JOIN daily_employees m ON m.id = e.manager_id GROUP BY m.name ORDER BY reports DESC, m.name LIMIT 1',
  ),
  office(
    2,
    '9시 넘어 온 날',
    '9시(09:00) 넘어 출근한 기록 수를 직원 이름별로, 많은 순(같으면 이름순)으로',
    "WHERE came > '09:00'",
    "SELECT e.name, count(*) AS late FROM daily_attendance a JOIN daily_employees e ON e.id = a.employee_id WHERE a.came > '09:00' GROUP BY e.name ORDER BY late DESC, e.name",
  ),
  office(
    2,
    '날짜별 출근 인원',
    '날짜별 출근 인원을 날짜순으로',
    'GROUP BY day',
    'SELECT day, count(*) AS n FROM daily_attendance GROUP BY day ORDER BY day',
  ),
  office(
    2,
    '가장 일찍 온 기록',
    '가장 일찍 출근한 기록의 직원 이름 · 날짜 · 시각 (같으면 날짜가 이른 것)',
    'ORDER BY came, day LIMIT 1',
    'SELECT e.name, a.day, a.came FROM daily_attendance a JOIN daily_employees e ON e.id = a.employee_id ORDER BY a.came, a.day LIMIT 1',
  ),
  office(
    3,
    '근무 시간 평균',
    '직원별 평균 근무 시간(시간 단위, 소수 첫째 자리 반올림)을 이름순으로',
    'left_at - came 은 interval 이에요. extract(epoch FROM …) / 3600 으로 시간이 돼요.',
    'SELECT e.name, round((avg(extract(epoch FROM a.left_at - a.came)) / 3600)::numeric, 1) AS hours FROM daily_attendance a JOIN daily_employees e ON e.id = a.employee_id GROUP BY e.name ORDER BY e.name',
  ),
  office(
    3,
    '빠진 날 찾기',
    '5일 중 출근 기록이 없는 날이 있는 직원 이름과 빠진 날 수를 이름순으로',
    '전체 날짜 수에서 출근한 날 수를 빼요: (SELECT count(DISTINCT day) …) - count(*)',
    'SELECT e.name, (SELECT count(DISTINCT day) FROM daily_attendance) - count(a.id) AS missed FROM daily_employees e LEFT JOIN daily_attendance a ON a.employee_id = e.id GROUP BY e.name HAVING (SELECT count(DISTINCT day) FROM daily_attendance) - count(a.id) > 0 ORDER BY e.name',
  ),
  office(
    3,
    '팀별 마지막 퇴근',
    '날짜와 팀마다 가장 늦은 퇴근 시각을 날짜 다음 팀 이름순으로',
    'GROUP BY day, team 과 max(left_at)',
    'SELECT a.day, e.team, max(a.left_at) AS last_out FROM daily_attendance a JOIN daily_employees e ON e.id = a.employee_id GROUP BY a.day, e.team ORDER BY a.day, e.team',
  ),
]

// ── Changes ─────────────────────────────────────────────────────────────────

const trips = (n: number) => [{ sql: `SELECT count(*) FROM daily_trips`, rows: [[String(n)]] }] as BankCheck[]
const changes: Spec[] = [
  change(
    SUBWAY,
    1,
    '시험 기록 지우기',
    '출발역과 도착역이 같은 시험 기기 기록(2건)을 daily_trips 에서 지워 주세요.',
    'DELETE … WHERE from_station = to_station. 먼저 SELECT 로 2건인지 확인해요.',
    'DELETE FROM daily_trips WHERE from_station = to_station;',
    [
      ...trips(TRIPS.length - 2),
      { sql: 'SELECT count(*) FROM daily_trips WHERE from_station = to_station', rows: [['0']] },
    ],
  ),
  change(
    SUBWAY,
    1,
    '새 역 추가',
    "daily_stations 에 id 11, 이름 '성수', 노선 '2호선', 개통 1983 인 역을 넣어 주세요.",
    'INSERT INTO 표 VALUES (…)',
    "INSERT INTO daily_stations VALUES (11, '성수', '2호선', 1983);",
    [
      { sql: 'SELECT name, line, opened FROM daily_stations WHERE id = 11', rows: [['성수', '2호선', '1983']] },
      { sql: 'SELECT count(*) FROM daily_stations', rows: [[String(STATIONS.length + 1)]] },
    ],
  ),
  change(
    SUBWAY,
    2,
    '판교 요금 정정',
    '판교역(id 8)에서 출발한 이용의 요금이 100원씩 덜 매겨졌어요. 그 기록만 100원 올려 주세요.',
    'UPDATE … SET fare = fare + 100 WHERE from_station = 8',
    'UPDATE daily_trips SET fare = fare + 100 WHERE from_station = 8;',
    [
      {
        sql: 'SELECT sum(fare) FROM daily_trips',
        rows: [[String(TRIPS.reduce((a, t) => a + t[4] + (t[2] === 8 ? 100 : 0), 0))]],
      },
      ...trips(TRIPS.length),
    ],
  ),
  change(
    SUBWAY,
    2,
    '이용 기록에 인덱스',
    '회원별 이용 내역 조회가 느려요. daily_trips 의 rider_id 에 인덱스를 만들어 주세요.',
    'CREATE INDEX 이름 ON 표 (열)',
    'CREATE INDEX daily_trips_rider_idx ON daily_trips (rider_id);',
    [
      {
        sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'daily_trips' AND indexdef LIKE '%(rider_id)%'",
        rows: [['1']],
      },
    ],
  ),
  change(
    SUBWAY,
    2,
    '역에 환승 여부 열',
    'daily_stations 에 transfer 라는 boolean 열을 추가하고, 기본값은 false 로 해 주세요.',
    'ALTER TABLE 표 ADD COLUMN 열 타입 DEFAULT 값',
    'ALTER TABLE daily_stations ADD COLUMN transfer boolean DEFAULT false;',
    [
      {
        sql: "SELECT data_type, column_default FROM information_schema.columns WHERE table_name = 'daily_stations' AND column_name = 'transfer'",
        rows: [['boolean', 'false']],
      },
    ],
  ),
  change(
    SUBWAY,
    2,
    '경로 카드 무료',
    '카드가 senior 인 회원의 이용 요금을 모두 0 으로 바꿔 주세요(다른 회원은 그대로).',
    'UPDATE … WHERE rider_id IN (SELECT id FROM daily_riders WHERE card = …)',
    "UPDATE daily_trips SET fare = 0 WHERE rider_id IN (SELECT id FROM daily_riders WHERE card = 'senior');",
    [
      {
        sql: 'SELECT sum(fare) FROM daily_trips',
        rows: [[String(TRIPS.reduce((a, t) => a + (RIDERS[t[1] - 1]![2] === 'senior' ? 0 : t[4]), 0))]],
      },
      ...trips(TRIPS.length),
    ],
  ),
  change(
    SHOP,
    1,
    '이메일 채우기',
    '박도윤 고객(id 3)의 이메일을 doyun@mail.kr 로 넣어 주세요.',
    'UPDATE … SET email = … WHERE id = 3',
    "UPDATE daily_customers SET email = 'doyun@mail.kr' WHERE id = 3;",
    [
      {
        sql: 'SELECT id, email FROM daily_customers WHERE email IS NOT NULL ORDER BY id',
        rows: CUSTOMERS.filter((c) => c[3] !== null || c[0] === 3).map((c) => [
          String(c[0]),
          c[0] === 3 ? 'doyun@mail.kr' : c[3],
        ]),
      },
    ],
  ),
  change(
    SHOP,
    1,
    '가격 인상',
    "'손난로' 가격을 3500원으로 올려 주세요.",
    "UPDATE … WHERE name = '손난로'",
    "UPDATE daily_products SET price = 3500 WHERE name = '손난로';",
    [
      {
        sql: 'SELECT name, price FROM daily_products ORDER BY id',
        rows: PRODUCTS.map((p) => [p[1], String(p[1] === '손난로' ? 3500 : p[3])]),
      },
    ],
  ),
  change(
    SHOP,
    2,
    '취소 주문 정리',
    '취소(cancelled)된 주문을 모두 지워 주세요. 환불(refunded) 주문은 남겨요.',
    "DELETE … WHERE status = 'cancelled'",
    "DELETE FROM daily_orders WHERE status = 'cancelled';",
    [
      { sql: 'SELECT count(*) FROM daily_orders', rows: [[String(ORDERS.filter((o) => o[4] !== 'cancelled').length)]] },
      {
        sql: "SELECT count(*) FROM daily_orders WHERE status = 'refunded'",
        rows: [[String(ORDERS.filter((o) => o[4] === 'refunded').length)]],
      },
    ],
  ),
  change(
    SHOP,
    2,
    '이메일 중복 막기',
    'daily_customers 의 email 이 겹치지 않게 UNIQUE 제약(또는 유일 인덱스)을 걸어 주세요.',
    'ALTER TABLE 표 ADD CONSTRAINT 이름 UNIQUE (열) — NULL 은 여러 개여도 돼요.',
    'ALTER TABLE daily_customers ADD CONSTRAINT daily_customers_email_key UNIQUE (email);',
    [
      {
        sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'daily_customers' AND indexdef LIKE 'CREATE UNIQUE%(email)%'",
        rows: [['1']],
      },
    ],
  ),
  change(
    SHOP,
    2,
    '배송 완료 처리',
    '3월 2일에 결제(paid)된 주문을 모두 shipped 로 바꿔 주세요.',
    "UPDATE … WHERE status = 'paid' AND ordered = '2026-03-02'",
    "UPDATE daily_orders SET status = 'shipped' WHERE status = 'paid' AND ordered = '2026-03-02';",
    [
      {
        sql: "SELECT count(*) FROM daily_orders WHERE status = 'shipped'",
        rows: [[String(ORDERS.filter((o) => o[4] === 'shipped' || (o[4] === 'paid' && o[5] === '2026-03-02')).length)]],
      },
      {
        sql: "SELECT count(*) FROM daily_orders WHERE status = 'paid'",
        rows: [[String(ORDERS.filter((o) => o[4] === 'paid' && o[5] !== '2026-03-02').length)]],
      },
    ],
  ),
  change(
    SHOP,
    3,
    '단종 상품과 주문',
    "'마스크 10입' 이 단종됐어요. 그 상품의 주문을 먼저 지우고 상품도 지워 주세요.",
    '주문(daily_orders)을 먼저 지우고 상품(daily_products)을 지워요. 순서를 바꾸면 남은 주문이 엉뚱한 상품을 가리켜요.',
    'DELETE FROM daily_orders WHERE product_id = 7; DELETE FROM daily_products WHERE id = 7;',
    [
      { sql: 'SELECT count(*) FROM daily_products', rows: [[String(PRODUCTS.length - 1)]] },
      { sql: 'SELECT count(*) FROM daily_orders', rows: [[String(ORDERS.filter((o) => o[2] !== 7).length)]] },
    ],
  ),
  change(
    SHOP,
    3,
    '주문 금액 열 만들기',
    'daily_orders 에 amount int 열을 추가하고, 각 주문의 qty × 상품 가격으로 채워 주세요.',
    'ALTER TABLE … ADD COLUMN, 그다음 UPDATE … SET amount = qty * p.price FROM daily_products p WHERE p.id = product_id',
    'ALTER TABLE daily_orders ADD COLUMN amount int; UPDATE daily_orders o SET amount = o.qty * p.price FROM daily_products p WHERE p.id = o.product_id;',
    [
      {
        sql: 'SELECT sum(amount) FROM daily_orders',
        rows: [[String(ORDERS.reduce((a, o) => a + o[3] * PRODUCTS[o[2] - 1]![3], 0))]],
      },
    ],
  ),
  change(
    OFFICE,
    1,
    '팀 이동',
    '박지훈(id 9)이 data 팀으로 옮겼어요. team 을 바꿔 주세요.',
    'UPDATE … SET team = … WHERE id = 9',
    "UPDATE daily_employees SET team = 'data' WHERE id = 9;",
    [
      {
        sql: 'SELECT id, team FROM daily_employees ORDER BY id',
        rows: EMPLOYEES.map((e) => [String(e[0]), e[0] === 9 ? 'data' : e[2]]),
      },
    ],
  ),
  change(
    OFFICE,
    2,
    '새 입사자',
    "id 10 '한유나' 를 dataplatform 팀, 상사 문재현(id 6)으로 넣어 주세요.",
    'INSERT INTO daily_employees VALUES (…)',
    "INSERT INTO daily_employees VALUES (10, '한유나', 'dataplatform', 6);",
    [
      {
        sql: 'SELECT name, team, manager_id FROM daily_employees WHERE id = 10',
        rows: [['한유나', 'dataplatform', '6']],
      },
    ],
  ),
  change(
    OFFICE,
    2,
    '출근 기록에 인덱스',
    'daily_attendance 를 (employee_id, day) 로 자주 찾아요. 두 열 인덱스를 만들어 주세요.',
    'CREATE INDEX 이름 ON 표 (열1, 열2)',
    'CREATE INDEX daily_attendance_emp_day_idx ON daily_attendance (employee_id, day);',
    [
      {
        sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'daily_attendance' AND indexdef LIKE '%(employee_id, day)%'",
        rows: [['1']],
      },
    ],
  ),
  change(
    OFFICE,
    3,
    '상사 퇴사 처리',
    '윤성호(id 3)가 퇴사했어요. 그를 상사로 둔 직원의 상사를 윤성호의 상사(id 1)로 바꾸고, 윤성호의 출근 기록과 직원 행을 지워 주세요.',
    '순서: 부하의 manager_id 를 바꾸고 → 출근 기록 → 직원 행.',
    'UPDATE daily_employees SET manager_id = 1 WHERE manager_id = 3; DELETE FROM daily_attendance WHERE employee_id = 3; DELETE FROM daily_employees WHERE id = 3;',
    [
      {
        sql: 'SELECT id, manager_id FROM daily_employees ORDER BY id',
        rows: EMPLOYEES.filter((e) => e[0] !== 3).map((e) => [
          String(e[0]),
          e[3] === null ? null : String(e[3] === 3 ? 1 : e[3]),
        ]),
      },
      { sql: 'SELECT count(*) FROM daily_attendance WHERE employee_id = 3', rows: [['0']] },
    ],
  ),
  change(
    OFFICE,
    2,
    '열 이름 바꾸기',
    'daily_attendance 의 left_at 열 이름을 went 로 바꿔 주세요.',
    'ALTER TABLE … RENAME COLUMN 옛이름 TO 새이름',
    'ALTER TABLE daily_attendance RENAME COLUMN left_at TO went;',
    [
      {
        sql: "SELECT column_name FROM information_schema.columns WHERE table_name = 'daily_attendance' AND column_name IN ('left_at', 'went')",
        rows: [['went']],
      },
      ...intact({ daily_attendance: ATTEND.length }),
    ],
  ),
]

/** SQL 심화 (교과서 책 "SQL 심화"): windows, WITH and recursion. Last in the bank, so older ids stay. */
const advancedViews: Spec[] = [
  subway(
    2,
    '회원별 몇 번째 이용',
    '이용 기록마다 그 회원의 몇 번째 이용인지 번호를 붙여 id 순으로 (열: id, rider_id, nth). 번호는 id 순으로 매겨요.',
    'row_number() OVER (PARTITION BY rider_id ORDER BY id)',
    'SELECT id, rider_id, row_number() OVER (PARTITION BY rider_id ORDER BY id) AS nth FROM daily_trips ORDER BY id',
  ),
  subway(
    3,
    '역마다 가장 비싼 이용',
    '출발역마다 요금이 가장 비싼 이용 하나씩을 역 이름순으로 (열: name, id, fare). 요금이 같으면 id 가 작은 것.',
    'row_number() OVER (PARTITION BY from_station ORDER BY fare DESC, id) 를 붙이고 바깥에서 1 만 남겨요.',
    'SELECT s.name, t.id, t.fare FROM (SELECT id, from_station, fare, row_number() OVER (PARTITION BY from_station ORDER BY fare DESC, id) AS rn FROM daily_trips) t JOIN daily_stations s ON s.id = t.from_station WHERE t.rn = 1 ORDER BY s.name',
  ),
  subway(
    3,
    '어제보다 얼마나 늘었나',
    '날짜별 요금 합계와 전날 합계와의 차이를 날짜순으로 (열: day, total, diff). 첫날의 차이는 NULL.',
    'WITH 로 날짜별 합계를 만든 뒤 total - lag(total) OVER (ORDER BY day)',
    'WITH d AS (SELECT day, sum(fare) AS total FROM daily_trips GROUP BY day) SELECT day, total, total - lag(total) OVER (ORDER BY day) AS diff FROM d ORDER BY day',
  ),
  subway(
    3,
    '최근 3일 평균',
    '날짜별 이용 건수와, 그날까지 최근 3일의 평균 건수 (소수 첫째 자리 반올림) 를 날짜순으로 (열: day, trips, avg3). 앞날이 모자라면 있는 날만으로.',
    'avg(trips) OVER (ORDER BY day ROWS 2 PRECEDING)',
    'WITH d AS (SELECT day, count(*) AS trips FROM daily_trips GROUP BY day) SELECT day, trips, round(avg(trips) OVER (ORDER BY day ROWS 2 PRECEDING), 1) AS avg3 FROM d ORDER BY day',
  ),
  subway(
    3,
    '평균보다 많이 쓴 회원',
    '회원별로 쓴 돈을 구하고, 그 평균보다 많이 쓴 회원의 이름과 금액을 많은 순(같으면 이름순)으로. 이용 기록이 없는 회원은 평균에 넣지 않아요.',
    'WITH spent AS (회원별 합계) … WHERE total > (SELECT avg(total) FROM spent)',
    'WITH spent AS (SELECT r.name, sum(t.fare) AS total FROM daily_trips t JOIN daily_riders r ON r.id = t.rider_id GROUP BY r.id, r.name) SELECT name, total FROM spent WHERE total > (SELECT avg(total) FROM spent) ORDER BY total DESC, name',
  ),
  shop(
    3,
    '카테고리마다 매출 1위 상품',
    '취소 · 환불을 뺀 주문으로, 카테고리마다 매출(qty × price)이 1위인 상품을 카테고리 이름순으로 (열: category, name, revenue). 공동 1위면 모두 상품 이름순으로.',
    '공동 1위까지 남겨야 하니 row_number() 가 아니라 rank() 예요. WITH 로 상품별 매출부터 만들어요.',
    "WITH s AS (SELECT p.category, p.name, sum(o.qty * p.price) AS revenue FROM daily_orders o JOIN daily_products p ON p.id = o.product_id WHERE o.status NOT IN ('cancelled', 'refunded') GROUP BY p.category, p.name) SELECT category, name, revenue FROM (SELECT s.*, rank() OVER (PARTITION BY category ORDER BY revenue DESC) AS rnk FROM s) t WHERE rnk = 1 ORDER BY category, name",
  ),
  shop(
    3,
    '빈 날도 0 으로',
    '2026-03-01 부터 2026-03-08 까지 하루도 빠짐없이 날짜와 주문 건수를 날짜순으로 (열: day, orders). 주문이 없는 날은 0. 취소된 주문도 세요.',
    'WITH RECURSIVE 로 날짜를 만들거나 generate_series 를 써요. 그다음 LEFT JOIN 하고 count(o.id).',
    "WITH RECURSIVE d AS (SELECT date '2026-03-01' AS day UNION ALL SELECT day + 1 FROM d WHERE day < date '2026-03-08') SELECT d.day, count(o.id) AS orders FROM d LEFT JOIN daily_orders o ON o.ordered = d.day GROUP BY d.day ORDER BY d.day",
  ),
  shop(
    3,
    '매출의 80% 를 만드는 상품',
    '취소 · 환불을 뺀 상품별 매출을 큰 순서로 쌓을 때, 바로 앞까지의 누적이 전체의 80% 미만인 상품을 매출 큰 순으로 (열: name, revenue). 매출이 같으면 이름순으로 쌓아요.',
    '누적 합(ROWS UNBOUNDED PRECEDING)에서 자기 매출을 빼면 "바로 앞까지" 예요. 전체 합은 sum(revenue) OVER ().',
    "WITH s AS (SELECT p.name, sum(o.qty * p.price) AS revenue FROM daily_orders o JOIN daily_products p ON p.id = o.product_id WHERE o.status NOT IN ('cancelled', 'refunded') GROUP BY p.name), r AS (SELECT name, revenue, sum(revenue) OVER (ORDER BY revenue DESC, name ROWS UNBOUNDED PRECEDING) - revenue AS before, sum(revenue) OVER () AS total FROM s) SELECT name, revenue FROM r WHERE before < total * 0.8 ORDER BY revenue DESC, name",
  ),
  office(
    3,
    '조직도 단계 세기',
    '맨 위(상사가 없는 사람)를 1단계로, 직원마다 몇 단계인지를 단계순, id 순으로 (열: name, depth).',
    'WITH RECURSIVE t AS (상사 없는 사람, 1 UNION ALL 부하, depth + 1)',
    'WITH RECURSIVE t AS (SELECT id, name, 1 AS depth FROM daily_employees WHERE manager_id IS NULL UNION ALL SELECT e.id, e.name, t.depth + 1 FROM daily_employees e JOIN t ON t.id = e.manager_id) SELECT name, depth FROM t ORDER BY depth, id',
  ),
  office(
    3,
    '며칠 연속 출근했나',
    '직원마다 가장 길게 이어진 연속 출근 일수를, 긴 순(같으면 id 순)으로 (열: name, days).',
    '날짜에서 순번을 빼면 이어진 날끼리 같은 값이 돼요: day - row_number() OVER (PARTITION BY employee_id ORDER BY day)::int',
    'WITH g AS (SELECT employee_id, day - row_number() OVER (PARTITION BY employee_id ORDER BY day)::int AS grp FROM daily_attendance), c AS (SELECT employee_id, count(*) AS days FROM g GROUP BY employee_id, grp) SELECT e.name, max(c.days) AS days FROM c JOIN daily_employees e ON e.id = c.employee_id GROUP BY e.id, e.name ORDER BY days DESC, e.id',
  ),
  office(
    2,
    '팀에서 가장 먼저 온 사람',
    '3월 2일에 팀마다 가장 일찍 온 직원을 팀 이름순으로 (열: team, name, came). 시각이 같으면 id 가 작은 사람.',
    'row_number() OVER (PARTITION BY team ORDER BY came, e.id) 를 붙이고 바깥에서 1 만.',
    "SELECT team, name, came FROM (SELECT e.team, e.name, a.came, row_number() OVER (PARTITION BY e.team ORDER BY a.came, e.id) AS rn FROM daily_attendance a JOIN daily_employees e ON e.id = a.employee_id WHERE a.day = '2026-03-02') t WHERE rn = 1 ORDER BY team",
  ),
  change(
    SUBWAY,
    3,
    '회원마다 최근 3건만 남기기',
    '회원마다 id 가 큰 순서로 최근 이용 3건만 남기고 daily_trips 의 나머지를 지워 주세요.',
    'DELETE … WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY rider_id ORDER BY id DESC) AS rn FROM daily_trips) t WHERE rn > 3)',
    'DELETE FROM daily_trips WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY rider_id ORDER BY id DESC) AS rn FROM daily_trips) t WHERE rn > 3);',
    [
      {
        sql: 'SELECT id FROM daily_trips ORDER BY id',
        rows: TRIPS.filter((t) => TRIPS.filter((o) => o[1] === t[1] && o[0] > t[0]).length < 3).map((t) => [
          String(t[0]),
        ]),
      },
    ],
  ),
]

export const sqlBank = numbered('sql', [
  ...subwayViews,
  ...shopViews,
  ...officeViews,
  ...changes,
  ...advancedViews,
  ...sqlTheory,
])
