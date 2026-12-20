import { box, edge, rowY } from './helpers'
import type { DiagramDef, DNode } from './types'

const csvRow = (id: string, i: number, label: string): DNode => box(id, 28, rowY(48, i, 30, 8), 266, label, { h: 30 })
const column = (id: string, i: number, label: string): DNode => box(id, 342 + i * 70, 48, 64, label, { h: 150 })

/** Row storage reads every column; Parquet keeps columns together and reads only the ones asked for. */
const columnarStorage: DiagramDef = {
  id: 'columnar-storage',
  title: '행 저장 (CSV) 과 열 저장 (Parquet)',
  width: 640,
  height: 290,
  nodes: [
    box('csv', 16, 16, 290, 'orders.csv (행)', { h: 200, top: true }),
    csvRow('r1', 0, '1001, 17, 책, 12000, …'),
    csvRow('r2', 1, '1002, 9, 옷, 30000, …'),
    csvRow('r3', 2, '1003, 17, 책, 8000, …'),
  ],
  steps: [
    { say: 'CSV 는 **한 줄에 한 건**. 주문 하나를 통째로 읽고 쓰기 좋아요.', glow: ['r1'] },
    {
      cmd: "SELECT sum(amount) FROM 'orders.csv';",
      say: '"금액 합계" 만 필요해도 CSV 는 **모든 열**을 다 읽어요.',
      add: [{ id: 'read', kind: 'bar', x: 16, y: 256, w: 240, value: 100, max: 100, label: '읽는 양 (%)' }],
      token: { along: ['r1', 'r2', 'r3'] },
      glow: ['r1', 'r2', 'r3', 'read'],
    },
    {
      cmd: "COPY (SELECT * FROM 'orders.csv') TO 'orders.parquet' (FORMAT parquet);",
      say: '**Parquet** 는 같은 열의 값끼리 모아 적어요 (열 저장).',
      add: [
        box('pq', 330, 16, 294, 'orders.parquet (열)', { h: 200, top: true }),
        column('c1', 0, 'order_id'),
        column('c2', 1, 'user'),
        column('c3', 2, 'category'),
        column('c4', 3, 'amount'),
        edge('e', 'csv', 'pq'),
      ],
      token: { along: ['csv', 'pq'], count: 3 },
    },
    {
      cmd: "SELECT category, sum(amount) FROM 'orders.parquet' GROUP BY category;",
      say: '필요한 **두 열만** 읽어요. 나머지 열은 열지도 않아요.',
      bars: [{ id: 'read', value: 20 }],
      tone: [
        { id: 'c3', tone: 'sky' },
        { id: 'c4', tone: 'sky' },
      ],
      dim: ['c1', 'c2', 'csv', 'r1', 'r2', 'r3'],
      glow: ['read'],
    },
    {
      say: '비슷한 값끼리 모여 **압축**이 잘 되고, 조각마다 최솟값 · 최댓값을 적어 둬요.',
      add: [box('stat', 330, 230, 294, 'amount 조각: min 8000 · max 30000', { h: 36, tone: 'sky' })],
      glow: ['stat'],
    },
    {
      say: '원천은 받은 그대로 보관하고, 분석용 **사본**을 Parquet 로 만들어요.',
      relabel: [{ id: 'csv', label: 'orders.csv (원천 보관)' }],
      tone: [{ id: 'csv', tone: 'muted' }],
      glow: ['csv', 'pq'],
    },
  ],
}

const folder = (id: string, i: number, label: string): DNode => box(id, 28, rowY(48, i, 36, 10), 376, label, { h: 36 })

/** Date folders let a query skip other days; high-cardinality keys and tiny files make listing the slow part. */
const partitioning: DiagramDef = {
  id: 'partitioning',
  title: '날짜 폴더 · 가지치기 · 작은 파일',
  width: 640,
  height: 270,
  nodes: [
    box('lake', 16, 16, 400, 'events/', { h: 238, top: true }),
    folder('f1', 0, 'dt=2026-03-02/'),
    folder('f2', 1, 'dt=2026-03-03/'),
    folder('f3', 2, 'dt=2026-03-04/'),
    folder('f4', 3, 'dt=2026-03-05/'),
  ],
  steps: [
    { say: '매일 쌓이는 데이터는 **날짜 폴더**로 나눠요.', glow: ['lake'] },
    {
      cmd: "SELECT dt, count(*) FROM read_csv(…, hive_partitioning = true) WHERE dt = '2026-03-04'",
      say: "`dt = '2026-03-04'` 면 다른 날 폴더는 **열지도 않아요** (가지치기).",
      add: [box('q', 440, 48, 184, "WHERE dt = '03-04'", { tone: 'dark' }), edge('e-q', 'q', 'f3')],
      token: { along: ['q', 'f3'] },
      glow: ['f3'],
      dim: ['f1', 'f2', 'f4'],
    },
    {
      say: 'user_id 로 나누면? 값이 수십만 개라 폴더도 **수십만 개**가 생겨요.',
      relabel: [
        { id: 'f1', label: 'user_id=1/' },
        { id: 'f2', label: 'user_id=2/' },
        { id: 'f3', label: 'user_id=3/' },
        { id: 'f4', label: '… user_id=310000/' },
      ],
      tone: [{ id: 'f4', tone: 'warn' }],
      remove: ['q', 'e-q'],
    },
    {
      say: '날짜로 돌아와도, 몇 초마다 파일을 쓰면 **작은 파일**이 잔뜩 생겨요.',
      relabel: [
        { id: 'f1', label: 'dt=2026-03-02/' },
        { id: 'f2', label: 'dt=2026-03-03/' },
        { id: 'f3', label: 'dt=2026-03-04/  파일 8,640개 (각 40KB)' },
        { id: 'f4', label: 'dt=2026-03-05/' },
      ],
      tone: [
        { id: 'f3', tone: 'warn' },
        { id: 'f4', tone: 'plain' },
      ],
      add: [
        { id: 'open', kind: 'bar', x: 440, y: 130, w: 130, value: 90, max: 100, label: '파일 여는 시간' },
        { id: 'read', kind: 'bar', x: 440, y: 190, w: 130, value: 10, max: 100, label: '데이터 읽는 시간' },
      ],
      glow: ['f3'],
    },
    {
      say: '주기적으로 모아 큰 파일로 다시 써요 (**compaction**). 수십 MB ~ 1GB 가 무난해요.',
      relabel: [{ id: 'f3', label: 'dt=2026-03-04/  파일 4개 (각 90MB)' }],
      tone: [{ id: 'f3', tone: 'sky' }],
      bars: [
        { id: 'open', value: 5 },
        { id: 'read', value: 40 },
      ],
      glow: ['f3'],
    },
  ],
}

const SX = [16, 225, 434]
const server = (id: string, i: number, label: string, y: number, h: number): DNode =>
  box(id, SX[i]!, y, 190, label, { h, top: true })
const chip = (id: string, i: number, y: number, label: string): DNode => box(id, SX[i]! + 12, y, 166, label, { h: 28 })

/** Row-wise work stays local; GROUP BY moves every row with the same key to one place (the shuffle). */
const shuffle: DiagramDef = {
  id: 'shuffle',
  title: '셔플: 같은 키를 한 곳으로',
  width: 640,
  height: 300,
  nodes: [
    server('s1', 0, '서버 1', 16, 110),
    server('s2', 1, '서버 2', 16, 110),
    server('s3', 2, '서버 3', 16, 110),
    chip('a1', 0, 48, 'user 7'),
    chip('a2', 0, 82, 'user 9'),
    chip('b1', 1, 48, 'user 9'),
    chip('b2', 1, 82, 'user 7'),
    chip('c1', 2, 48, 'user 7'),
    chip('c2', 2, 82, 'user 5'),
  ],
  steps: [
    { say: '데이터는 조각으로 나뉘어 서버 여럿이 **동시에** 처리해요.', glow: ['s1', 's2', 's3'] },
    {
      cmd: 'WHERE amount > 0',
      say: '거르기 · 열 계산은 줄마다 따로 해요. 서버끼리 **안 기다려요**.',
      glow: ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'],
    },
    {
      cmd: 'GROUP BY user_id',
      say: '`GROUP BY` 는 같은 키를 **한 곳에 모아야** 해요. 모든 서버가 주고받아요.',
      add: [
        server('g1', 0, '모으는 곳: user 7', 150, 140),
        server('g2', 1, '모으는 곳: user 9', 150, 140),
        server('g3', 2, '모으는 곳: user 5', 150, 140),
      ],
      move: [
        { id: 'a1', y: 182 },
        { id: 'b2', x: SX[0]! + 12, y: 216 },
        { id: 'c1', x: SX[0]! + 12, y: 250 },
        { id: 'a2', x: SX[1]! + 12, y: 182 },
        { id: 'b1', y: 216 },
        { id: 'c2', y: 182 },
      ],
    },
    {
      say: '이게 **셔플**. 네트워크 · 디스크를 가장 많이 써서, 느린 작업은 대개 여기서 느려요.',
      glow: ['g1', 'g2', 'g3'],
    },
    {
      say: 'user 7 이 몰리면 그 키를 받은 곳만 오래 걸려요 (쏠림 → 소금 치기).',
      tone: [{ id: 'g1', tone: 'warn' }],
      glow: ['g1'],
    },
    {
      say: '셔플 전에 거르고 열을 줄여요. 작은 표는 모든 서버에 복사 (**broadcast join**).',
      tone: [
        { id: 'g1', tone: 'plain' },
        { id: 's1', tone: 'sky' },
        { id: 's2', tone: 'sky' },
        { id: 's3', tone: 'sky' },
      ],
    },
  ],
}

const sparkPart = (n: number) => box(`p${n}`, 16, 40 + (n - 1) * 52, 150, `파티션 ${n} → 태스크`, { h: 36 })
const sparkTask = (n: number, value: number) => ({
  id: `t${n}`,
  kind: 'bar' as const,
  x: 466,
  y: 30 + (n - 1) * 46,
  w: 120,
  value,
  max: 40,
  label: `셔플 뒤 태스크 ${n}`,
})

/** Partitions and tasks, a stage ending at the Exchange, a skewed join task, broadcast, one file per partition. */
const sparkJobs: DiagramDef = {
  id: 'spark-jobs',
  title: 'Spark 잡: 파티션 · 스테이지 · 쏠림',
  width: 640,
  height: 300,
  nodes: [sparkPart(1), sparkPart(2), sparkPart(3)],
  steps: [
    { say: '읽은 데이터는 **파티션**으로 나뉘고, 파티션마다 **태스크** 하나가 돌아요.', glow: ['p1', 'p2', 'p3'] },
    {
      cmd: 'filter · withColumn · select',
      say: '거르기 · 열 계산은 파티션 안에서 끝나요. 셔플 없이 같은 **스테이지**예요.',
      add: [box('narrow', 190, 92, 120, 'filter · select', { h: 36 })],
      glow: ['narrow'],
    },
    {
      cmd: 'clicks.join(users, "user_id")',
      say: '조인 · groupBy 는 같은 키를 모아요. **Exchange**(셔플)에서 스테이지가 끊겨요.',
      add: [
        box('ex', 330, 92, 120, 'Exchange (셔플)', { h: 36, tone: 'warn' }),
        sparkTask(1, 3),
        sparkTask(2, 2),
        sparkTask(3, 40),
        sparkTask(4, 3),
      ],
      glow: ['ex'],
    },
    {
      say: 'user 7 의 줄이 모두 태스크 3 으로. Spark UI 에서 **중앙값의 5배**가 넘으면 쏠림이에요.',
      glow: ['t3'],
    },
    {
      cmd: 'clicks.join(F.broadcast(users), "user_id")',
      say: '작은 표는 태스크마다 복사 (**broadcast**). 큰 쪽은 제자리, Exchange 가 없어져요.',
      relabel: [{ id: 'ex', label: 'BroadcastHashJoin' }],
      tone: [{ id: 'ex', tone: 'sky' }],
      bars: [
        { id: 't1', value: 12 },
        { id: 't2', value: 12 },
        { id: 't3', value: 12 },
        { id: 't4', value: 12 },
      ],
    },
    {
      cmd: 'df.coalesce(1).write.csv("out")',
      say: '파일은 **파티션마다 하나**. 작은 결과는 coalesce 로 모아서 써요.',
      add: [box('out', 190, 230, 260, 'out/part-00000.csv (파일 1개)', { h: 36, tone: 'sky' })],
      glow: ['out'],
    },
  ],
}

/** A wide export split into dimensions and a fact; the star; a type 2 dimension keeps history. */
const dwStar: DiagramDef = {
  id: 'dw-star',
  title: '스타 스키마와 SCD 2형',
  width: 640,
  height: 290,
  nodes: [box('raw', 16, 120, 200, 'sales_raw (넓은 표)', { h: 44 })],
  steps: [
    { say: '원본은 주문마다 고객 이름 · 도시 · 상품명이 **반복**돼요.', glow: ['raw'] },
    {
      cmd: 'SELECT DISTINCT customer_id, customer_name, city',
      say: '설명은 **차원 테이블**에 한 번만: 고객마다 한 줄, 상품마다 한 줄.',
      add: [
        box('dc', 16, 24, 190, 'dim_customer (고객)', { h: 40 }),
        box('dp', 434, 24, 190, 'dim_product (상품)', { h: 40 }),
        edge('e-rc', 'raw', 'dc'),
        edge('e-rp', 'raw', 'dp'),
      ],
      glow: ['dc', 'dp'],
    },
    {
      say: '**사실 테이블**엔 키와 숫자만. 한 줄 = 주문 한 건 (grain).',
      add: [box('fact', 250, 124, 160, 'fact_sales', { h: 44, tone: 'sky' }), edge('e-rf', 'raw', 'fact')],
      glow: ['fact'],
    },
    {
      say: '사실을 가운데, 차원을 둘레에 두면 **스타 스키마**예요.',
      remove: ['raw', 'e-rc', 'e-rp', 'e-rf'],
      add: [
        box('dd', 434, 230, 190, 'dim_date (날짜)', { h: 40 }),
        edge('e-fc', 'fact', 'dc'),
        edge('e-fp', 'fact', 'dp'),
        edge('e-fd', 'fact', 'dd'),
      ],
      glow: ['fact', 'dc', 'dp', 'dd'],
    },
    {
      cmd: 'FROM fact_sales JOIN dim_product USING (product_id)',
      say: '분석은 사실에 **필요한 차원만** 조인해서 묶고 더해요.',
      glow: ['fact', 'dp'],
    },
    {
      say: '차원 값이 바뀌면 줄을 닫고 새로 더해요 (**SCD 2형**). 그때 값으로 셀 수 있어요.',
      add: [
        box('h1', 16, 196, 300, 'member 3 · gold · ~03-09 (닫힘)', { h: 36, tone: 'muted' }),
        box('h2', 16, 240, 300, 'member 3 · vip · 03-10~ (지금)', { h: 36, tone: 'sky' }),
      ],
      glow: ['h2'],
    },
  ],
}

const afTask = (id: string, i: number, label: string) => box(id, 16, 46 + i * 56, 170, label, { h: 36 })
const afCell = (id: string, col: number, row: number, label: string, tone: 'sky' | 'dark' | 'muted' | 'plain') =>
  box(id, 220 + col * 104, 46 + row * 56, 92, label, { h: 36, tone })

/** A DAG's order, a grid of runs by date, a retry, clear, and backfill. */
const airflowGrid: DiagramDef = {
  id: 'airflow-grid',
  title: 'Airflow 그리드: 날짜 × 작업',
  width: 640,
  height: 230,
  nodes: [
    afTask('fetch', 0, 'fetch_payments'),
    afTask('build', 1, 'build_daily'),
    afTask('notify', 2, 'notify_finance'),
    edge('e-fb', 'fetch', 'build'),
    edge('e-bn', 'build', 'notify'),
  ],
  steps: [
    {
      say: 'DAG 는 작업과 순서예요. `fetch >> build >> notify`: 앞이 성공해야 뒤가 돌아요.',
      glow: ['fetch', 'build', 'notify'],
    },
    {
      say: '날짜 (logical date, ds) 마다 실행이 하나. 그리드는 열이 날짜, 칸이 작업 하나예요.',
      add: [
        afCell('a6', 0, 0, '03-06 성공', 'sky'),
        afCell('b6', 0, 1, '성공', 'sky'),
        afCell('c6', 0, 2, '성공', 'sky'),
        afCell('a7', 1, 0, '03-07 실패', 'dark'),
        afCell('b7', 1, 1, '앞 실패', 'muted'),
        afCell('c7', 1, 2, '앞 실패', 'muted'),
      ],
      glow: ['a7'],
    },
    {
      cmd: 'default_args = {"retries": 2}',
      say: '외부 API 처럼 가끔 끊기는 작업은 **재시도**. 두 번째 시도에 되면 성공이에요.',
      glow: ['fetch'],
    },
    {
      cmd: 'airflow tasks clear daily_settlement -s 2026-03-07 -e 2026-03-07 -y',
      say: '고친 뒤 그 날짜를 **clear** 하면 그 칸부터 다시 돌아요.',
      relabel: [
        { id: 'a7', label: '03-07 성공' },
        { id: 'b7', label: '성공' },
        { id: 'c7', label: '성공' },
      ],
      tone: [
        { id: 'a7', tone: 'sky' },
        { id: 'b7', tone: 'sky' },
        { id: 'c7', tone: 'sky' },
      ],
    },
    {
      cmd: 'airflow dags backfill daily_settlement -s 2026-03-08 -e 2026-03-09',
      say: '밀린 날짜는 **backfill**. 작업이 ds 로 덮어쓰면 몇 번 돌려도 같아요.',
      add: [
        afCell('a8', 2, 0, '03-08 성공', 'sky'),
        afCell('b8', 2, 1, '성공', 'sky'),
        afCell('c8', 2, 2, '성공', 'sky'),
      ],
      glow: ['a8', 'b8', 'c8'],
    },
  ],
}

const job = (id: string, x: number, w: number): DNode => box(id, x, 110, w, id)

/** A DAG of tasks; run date; retries; a failed check stops the rest; overwrite the run date's partition; backfill. */
const orchestration: DiagramDef = {
  id: 'orchestration',
  title: 'DAG: 순서 · 재시도 · 백필',
  width: 640,
  height: 260,
  nodes: [
    job('extract', 16, 120),
    job('quality_check', 160, 130),
    job('build_mart', 314, 120),
    job('refresh_dashboard', 458, 166),
    edge('e1', 'extract', 'quality_check'),
    edge('e2', 'quality_check', 'build_mart'),
    edge('e3', 'build_mart', 'refresh_dashboard'),
  ],
  steps: [
    {
      cmd: 'extract >> quality_check >> build_mart >> refresh_dashboard',
      say: '파이프라인은 순서가 있는 작업들. 이 순서를 **DAG** 로 적어요.',
      token: { along: ['extract', 'quality_check', 'build_mart', 'refresh_dashboard'] },
    },
    {
      say: 'Airflow 가 시간마다 돌려요. "3월 4일 치" 는 언제 돌든 4일 데이터만.',
      add: [box('ds', 16, 20, 300, '실행 날짜 ds = 2026-03-04', { tone: 'dark' })],
      glow: ['ds'],
    },
    {
      say: '네트워크 같은 일시적 실패는 몇 분 뒤 **자동 재시도**해요.',
      relabel: [{ id: 'extract', label: 'extract: 재시도 1' }],
      tone: [{ id: 'extract', tone: 'warn' }],
      glow: ['extract'],
    },
    {
      say: '품질 검사가 실패하면 뒤 작업은 **돌지 않아요**. 나쁜 데이터가 안 퍼져요.',
      relabel: [{ id: 'extract', label: 'extract' }],
      tone: [
        { id: 'extract', tone: 'sky' },
        { id: 'quality_check', tone: 'warn' },
      ],
      token: { along: ['extract', 'quality_check'] },
      dim: ['build_mart', 'refresh_dashboard'],
    },
    {
      cmd: "COPY (… WHERE dt = '{{ ds }}') TO 'mart/dt={{ ds }}/part-0.parquet'",
      say: '작업은 실행 날짜의 파티션을 **통째로 덮어써요**. 다시 돌려도 같아요 (멱등).',
      tone: [
        { id: 'quality_check', tone: 'sky' },
        { id: 'build_mart', tone: 'sky' },
      ],
      add: [box('out', 314, 200, 310, 'mart/dt=2026-03-04/part-0.parquet'), edge('e4', 'build_mart', 'out')],
      token: { along: ['quality_check', 'build_mart', 'out'] },
    },
    {
      say: '**백필**: 지난 날짜들을 같은 DAG 로. 검사를 건너뛰는 수동 실행은 사고의 단골.',
      relabel: [{ id: 'ds', label: '백필: ds = 03-01 ~ 03-04' }],
      token: { along: ['extract', 'quality_check', 'build_mart', 'refresh_dashboard'], count: 4 },
      glow: ['ds'],
    },
  ],
}

const part = (n: number): DNode => box(`p${n}`, 16, 20 + n * 54, 120, `파티션 ${n}`, { h: 36 })
const reads = (p: number, c: number, id = `r${p}`): DNode => edge(id, `p${p}`, `c${c}`)

/** Debezium reads the database's change log and sends each row change to a Kafka topic. */
const cdcFlow: DiagramDef = {
  id: 'cdc-flow',
  title: 'CDC: 바뀐 줄이 이벤트가 되기까지',
  width: 640,
  height: 300,
  nodes: [
    box('db', 16, 30, 170, 'PostgreSQL (db-01)', { h: 140, top: true }),
    box('tbl', 30, 70, 142, 'members', { h: 34 }),
    box('wal', 30, 120, 142, 'WAL (변경 기록)', { h: 34 }),
    box('dbz', 236, 70, 160, 'Debezium (Connect)', { tone: 'sky' }),
    box('topic', 446, 70, 180, 'dtv.public.members', { h: 60 }),
    box('dw', 446, 200, 180, '웨어하우스 · 검색 색인'),
    edge('e1', 'wal', 'dbz'),
    edge('e2', 'dbz', 'topic'),
    edge('e3', 'topic', 'dw'),
  ],
  steps: [
    {
      cmd: 'POST /connectors',
      say: '커넥터를 만들면 먼저 지금 있는 줄을 모두 보내요 (**스냅샷**, op r).',
      token: { along: ['tbl', 'dbz', 'topic'], label: 'r', count: 3 },
    },
    {
      cmd: "UPDATE members SET grade = 'VIP' WHERE id = 7",
      say: '바뀐 줄은 **WAL** 에 남고, Debezium 이 읽어 이벤트 하나로 보내요 (op u).',
      token: { along: ['tbl', 'wal', 'dbz', 'topic'], label: 'u' },
      glow: ['wal'],
    },
    {
      say: '기본 설정이면 UPDATE 의 **before 가 null**. 무엇에서 바뀌었는지 몰라요.',
      relabel: [{ id: 'topic', label: 'before: null' }],
      tone: [{ id: 'topic', tone: 'warn' }],
    },
    {
      cmd: 'ALTER TABLE members REPLICA IDENTITY FULL',
      say: '**REPLICA IDENTITY FULL** 이면 옛 줄 전체가 before 에 와요.',
      relabel: [{ id: 'topic', label: 'before: BASIC → after: VIP' }],
      tone: [{ id: 'topic', tone: 'sky' }],
      token: { along: ['wal', 'dbz', 'topic'], label: 'u' },
    },
    {
      say: '받는 쪽은 밤 덤프를 기다리지 않고 **바로** 따라가요. 지운 줄도 놓치지 않아요.',
      token: { along: ['topic', 'dw'], count: 2 },
      glow: ['dw'],
    },
  ],
}

/** An Iceberg table is a chain of snapshots; a rollback moves "current" back, a later commit is left aside. */
const icebergSnapshots: DiagramDef = {
  id: 'iceberg-snapshots',
  title: 'Iceberg: 스냅샷과 되돌리기',
  width: 680,
  height: 280,
  nodes: [
    box('s1', 16, 40, 140, '스냅샷 1: 3/4'),
    box('s2', 186, 40, 140, '스냅샷 2: 3/5'),
    box('s3', 356, 40, 140, '스냅샷 3: 3/5 또'),
    box('s4', 526, 40, 140, '스냅샷 4: 3/6 아침'),
    box('cur', 526, 150, 140, '현재 → 스냅샷 4', { tone: 'sky' }),
    box('files', 186, 200, 310, 'data/ 파일 (절대 안 고침)'),
    edge('e1', 's1', 's2'),
    edge('e2', 's2', 's3'),
    edge('e3', 's3', 's4'),
  ],
  steps: [
    {
      cmd: 'INSERT … (매일 새벽 적재)',
      say: '커밋마다 **스냅샷** 하나. 스냅샷은 그때 표를 이루던 **파일 목록 전체**예요. 파일은 더하기만 해요.',
      token: { along: ['s1', 's2', 's3', 's4'] },
    },
    {
      cmd: 'SELECT … FROM "t$snapshots"',
      say: '재시도가 3/5 를 **또** 넣었어요 (스냅샷 3). 대시보드 매출이 두 배.',
      tone: [{ id: 's3', tone: 'warn' }],
    },
    {
      cmd: 'SELECT … FOR VERSION AS OF <스냅샷 2>',
      say: '**타임 트래블**: 옛 목록을 읽으면 그때 표가 그대로 나와요. 비교해서 확인.',
      glow: ['s2'],
    },
    {
      cmd: "CALL iceberg.system.rollback_to_snapshot('lake', 't', <스냅샷 2>)",
      say: '되돌리기는 **현재 표시만** 스냅샷 2 로 옮겨요. 새 파일도, 지운 파일도 없어요.',
      relabel: [{ id: 'cur', label: '현재 → 스냅샷 2' }],
      tone: [
        { id: 's3', tone: 'warn' },
        { id: 's4', tone: 'warn' },
      ],
    },
    {
      cmd: 'INSERT … SELECT … FOR VERSION AS OF <스냅샷 4> WHERE dt = 3/6',
      say: '그 뒤에 들어온 3/6 아침도 줄기에서 빠졌어요. 옛 스냅샷에서 **그 날짜만** 다시 넣어요.',
      token: { along: ['s4', 'files'] },
      tone: [{ id: 's4', tone: 'sky' }],
    },
  ],
}

/** dbt builds models in ref order; a source change breaks everything downstream, dashboards included. */
const dbtLineage: DiagramDef = {
  id: 'dbt-lineage',
  title: 'dbt 리니지: 원천 열 하나가 어디까지 가나',
  width: 680,
  height: 300,
  nodes: [
    box('src', 16, 110, 130, 'trip_logs (원천)'),
    box('stg', 186, 110, 130, 'stg_trips', { tone: 'sky' }),
    box('st2', 186, 220, 130, 'stg_stations', { tone: 'sky' }),
    box('f1', 356, 40, 150, 'fct_daily_distance'),
    box('f2', 356, 150, 150, 'fct_station_trips'),
    box('d1', 356, 240, 150, 'dim_stations'),
    box('e1', 546, 40, 120, '걸음 KPI'),
    box('e2', 546, 150, 120, '역 운영'),
    box('e3', 546, 240, 120, '노선 지도'),
    edge('a1', 'src', 'stg'),
    edge('a2', 'stg', 'f1'),
    edge('a3', 'stg', 'f2'),
    edge('a4', 'st2', 'f2'),
    edge('a5', 'st2', 'd1'),
    edge('a6', 'f1', 'e1'),
    edge('a7', 'f2', 'e2'),
    edge('a8', 'd1', 'e3'),
  ],
  steps: [
    {
      cmd: 'dbt run',
      say: '모델은 **ref()** 로 서로를 읽어요. dbt 는 그걸 보고 원천 → staging → marts 순서로 만들어요.',
      token: { along: ['src', 'stg', 'f1'], count: 2 },
    },
    {
      cmd: 'ALTER TABLE trip_logs RENAME COLUMN dist_m TO distance_m',
      say: '원천 열 이름이 바뀌면 그 열을 읽는 **stg_trips** 가 먼저 실패해요.',
      tone: [{ id: 'stg', tone: 'warn' }],
      glow: ['src'],
    },
    {
      cmd: 'dbt ls -s source:app.trip_logs+',
      say: '실패한 모델 **아래는 모두 SKIP**. 거리를 안 쓰는 역 운영 대시보드도 어제 숫자에 멈춰요.',
      tone: [
        { id: 'f1', tone: 'warn' },
        { id: 'f2', tone: 'warn' },
        { id: 'e1', tone: 'warn' },
        { id: 'e2', tone: 'warn' },
      ],
    },
    {
      say: '노선 지도는 stg_stations 만 읽어서 **상관없어요**. + 로 아래를 따라가면 영향 범위가 정확히 나와요.',
      glow: ['e3'],
    },
    {
      cmd: 'distance_m as dist_m',
      say: 'staging 한 곳에서 새 이름을 받아 옛 이름으로 내보내면, 아래 모델과 대시보드는 손댈 필요가 없어요.',
      tone: [
        { id: 'stg', tone: 'sky' },
        { id: 'f1', tone: 'sky' },
        { id: 'f2', tone: 'sky' },
        { id: 'e1', tone: 'sky' },
        { id: 'e2', tone: 'sky' },
      ],
      token: { along: ['src', 'stg', 'f2', 'e2'] },
    },
  ],
}

/** Producers register a schema and send its id; the registry refuses a change old data can't be read with. */
const schemaRegistry: DiagramDef = {
  id: 'schema-registry',
  title: '스키마 레지스트리와 호환성',
  width: 640,
  height: 300,
  nodes: [
    box('app', 16, 40, 140, '앱 (프로듀서)', { tone: 'sky' }),
    box('reg', 236, 20, 170, 'Schema Registry'),
    box('v1', 246, 60, 150, 'v1 (id 2)', { h: 30 }),
    box('topic', 236, 180, 170, 'app-events', { h: 60 }),
    box('stats', 476, 150, 150, 'app-stats (v1)'),
    box('ml', 476, 220, 150, 'ml-features (v1)'),
    edge('e-app-reg', 'app', 'reg'),
    edge('e-app-topic', 'app', 'topic'),
    edge('e-topic-stats', 'topic', 'stats'),
    edge('e-topic-ml', 'topic', 'ml'),
  ],
  steps: [
    {
      say: 'Avro 메시지에는 스키마 대신 **스키마 id** 만 붙어요. 스키마는 레지스트리에.',
      token: { along: ['app', 'topic', 'stats'], label: 'id 2' },
      glow: ['v1'],
    },
    {
      cmd: 'PUT /config/app-events-value {"compatibility": "FULL"}',
      say: '컨슈머가 여럿인 주제는 **FULL**: 새 스키마로 옛 데이터, 옛 스키마로 새 데이터 둘 다.',
      relabel: [{ id: 'reg', label: 'Schema Registry · FULL' }],
      glow: ['reg'],
    },
    {
      cmd: '{"name": "device", "type": "string"}',
      say: '기본값 없이 더하면 **409**. 옛 메시지엔 device 가 없어 새 스키마로 못 읽어요.',
      token: { along: ['app', 'reg'], label: '409' },
      tone: [{ id: 'app', tone: 'warn' }],
    },
    {
      cmd: '{"name": "device", "type": ["null", "string"], "default": null}',
      say: '**기본값**을 두면 통과. 새 버전 v2 (id 3) 가 생겨요.',
      add: [box('v2', 246, 100, 150, 'v2 (id 3)', { h: 30, tone: 'sky' })],
      tone: [{ id: 'app', tone: 'sky' }],
      glow: ['v2'],
    },
    {
      say: '옛 컨슈머는 v2 메시지에서 **모르는 필드 device 를 건너뛰고** 읽어요.',
      token: { along: ['app', 'topic', 'stats'], label: 'id 3', count: 2 },
      glow: ['stats', 'ml'],
    },
  ],
}

/** A batch longer than max.poll.interval.ms gets a live consumer kicked out again and again. */
const consumerRebalance: DiagramDef = {
  id: 'consumer-rebalance',
  title: '리밸런스 폭주',
  width: 640,
  height: 300,
  nodes: [
    part(0),
    part(1),
    part(2),
    part(3),
    box('c1', 300, 30, 170, 'c1: 처리 중', { tone: 'sky' }),
    box('c2', 300, 120, 170, 'c2: 처리 중', { tone: 'sky' }),
    box('state', 490, 30, 134, 'Stable'),
    reads(0, 1),
    reads(1, 1),
    reads(2, 2),
    reads(3, 2),
    {
      id: 'batch',
      kind: 'chart',
      x: 486,
      y: 86,
      w: 146,
      h: 170,
      title: '배치 하나 (초)',
      type: 'column',
      values: [500, 100],
      labels: ['전', '후'],
      min: 0,
      max: 600,
      show: 0,
      lines: [{ value: 300, label: '한도 300', tone: 'warn' }],
    },
  ],
  steps: [
    {
      say: '같은 그룹의 컨슈머가 파티션을 나눠 맡아요. 들고 나면 다시 나눠요 (**리밸런스**).',
      token: { along: ['p0', 'c1'] },
    },
    {
      cmd: 'max.poll.records=500 · 한 건 1초',
      say: '500건 × 1초 = **500초**. `max.poll.interval.ms` 300초를 넘어요.',
      chart: [{ id: 'batch', show: 1, mark: [0] }],
      glow: ['batch', 'c1'],
    },
    {
      say: '그룹은 c1 이 멈췄다고 보고 **내보내요**. 파티션을 다시 나눠요.',
      remove: ['r0', 'r1'],
      add: [reads(0, 2, 'r0b'), reads(1, 2, 'r1b')],
      relabel: [
        { id: 'c1', label: 'c1: 쫓겨남' },
        { id: 'state', label: 'PreparingRebalance' },
      ],
      tone: [
        { id: 'c1', tone: 'muted' },
        { id: 'state', tone: 'warn' },
      ],
    },
    {
      cmd: 'kafka-consumer-groups.sh … --describe --group point-settler --state',
      say: '다시 들어오면 또 리밸런스, 또 같은 배치, 또 초과. 커밋은 **한 번도** 못 해요.',
      remove: ['r0b', 'r1b'],
      add: [reads(0, 1), reads(1, 1)],
      relabel: [{ id: 'c1', label: 'c1: 다시 들어옴' }],
      tone: [{ id: 'c1', tone: 'warn' }],
      glow: ['state'],
    },
    {
      cmd: 'max.poll.records=100',
      say: '먼저 한 번에 가져오는 양을 줄여요. 100 × 1초 = 100초, 300초의 절반 안.',
      chart: [{ id: 'batch', show: 2 }],
      relabel: [
        { id: 'c1', label: 'c1: 처리 중' },
        { id: 'state', label: 'Stable' },
      ],
      tone: [
        { id: 'c1', tone: 'sky' },
        { id: 'state', tone: 'sky' },
      ],
      glow: ['batch'],
    },
    {
      say: '**CooperativeSticky** 는 주인이 바뀌는 파티션만 넘겨요. 나머지는 계속 읽어요.',
      add: [box('c3', 300, 210, 170, 'c3: 새로 들어옴', { tone: 'sky' }), reads(3, 3, 'r3c')],
      remove: ['r3'],
      token: { along: ['p0', 'c1'], count: 2 },
      glow: ['c3'],
    },
  ],
}

const file = (id: string, i: number, label: string, tone?: 'sky' | 'warn'): DNode =>
  box(id, 28, rowY(48, i, 32, 10), 276, label, { h: 32, ...(tone ? { tone } : {}) })

/** A table format keeps a list of files beside them and swaps it in one step; old lists give time travel. */
const lakehouse: DiagramDef = {
  id: 'lakehouse',
  title: '테이블 포맷: 파일 목록을 한 번에 바꾸기',
  width: 640,
  height: 260,
  nodes: [
    box('dir', 16, 16, 300, '폴더 (Parquet 파일)', { h: 228, top: true }),
    file('f1', 0, 'part-0.parquet (새로 쓰는 중)', 'warn'),
    file('f2', 1, 'part-1.parquet (옛것)'),
    box('reader', 360, 110, 264, '읽는 쪽', { tone: 'dark' }),
    edge('e-r', 'reader', 'dir'),
  ],
  steps: [
    {
      say: '레이크는 폴더 + 파일. 덮어쓰는 **도중**에 읽으면 반쯤 바뀐 데이터를 봐요.',
      token: { along: ['reader', 'f1', 'f2'] },
      glow: ['f1'],
    },
    {
      say: '**Iceberg · Delta**: 파일 옆에 "지금 테이블은 이 파일들" 이라는 목록을 둬요.',
      relabel: [
        { id: 'f1', label: 'part-0.parquet' },
        { id: 'f2', label: 'part-1.parquet' },
      ],
      tone: [{ id: 'f1', tone: 'plain' }],
      remove: ['e-r'],
      add: [
        box('meta', 360, 30, 264, '목록 v1: part-0, part-1'),
        edge('m1', 'meta', 'f1'),
        edge('m2', 'meta', 'f2'),
        edge('e-r2', 'reader', 'meta'),
      ],
      glow: ['meta'],
    },
    {
      say: '새 파일을 쓰는 동안에도 읽는 쪽은 목록 v1 의 파일만 봐요.',
      add: [file('f3', 2, 'part-2.parquet (쓰는 중)', 'sky'), file('f4', 3, 'part-3.parquet (쓰는 중)', 'sky')],
      token: { along: ['reader', 'meta', 'f1'] },
    },
    {
      say: '다 쓰면 **목록만 한 번에** 바꿔요. 읽는 쪽은 바뀌기 전 또는 후 하나만 봐요.',
      relabel: [
        { id: 'meta', label: '목록 v2: part-2, part-3' },
        { id: 'f3', label: 'part-2.parquet' },
        { id: 'f4', label: 'part-3.parquet' },
      ],
      tone: [{ id: 'meta', tone: 'sky' }],
      move: [{ id: 'meta', y: 200 }],
      remove: ['m1', 'm2'],
      add: [edge('m3', 'meta', 'f3'), edge('m4', 'meta', 'f4')],
      token: { along: ['reader', 'meta', 'f3'] },
    },
    {
      say: '어제 목록 (v1) 으로 읽으면 어제 테이블 그대로 (**타임 트래블**). 사고 복구에 써요.',
      add: [
        box('v1', 360, 30, 264, '목록 v1 (어제)', { tone: 'muted' }),
        edge('o1', 'v1', 'f1', { dashed: true }),
        edge('o2', 'v1', 'f2', { dashed: true }),
      ],
      glow: ['v1'],
    },
    {
      say: '작은 팀은 날짜 폴더 + 파티션 덮어쓰기로 충분할 때가 많아요.',
      glow: ['dir'],
    },
  ],
}

const dkLayer = (id: string, row: number, label: string, tone: 'sky' | 'dark' | 'muted' | 'plain' = 'plain') =>
  box(id, 16, 206 - row * 40, 300, label, { h: 32, tone })

/** A Dockerfile as layers, the build cache, .dockerignore, a container with -v and -e, a push. */
const dockerLayers: DiagramDef = {
  id: 'docker-layers',
  title: 'Docker: 층 · 캐시 · 컨테이너',
  width: 640,
  height: 250,
  nodes: [
    dkLayer('base', 0, 'FROM python:3.12-slim  125MB', 'muted'),
    dkLayer('req', 1, 'COPY requirements.txt  1kB'),
    dkLayer('pip', 2, 'RUN pip install  14MB'),
    dkLayer('code', 3, 'COPY . .  (코드)  20kB'),
    dkLayer('cmd', 4, 'CMD ["python", "batch.py"]'),
  ],
  steps: [
    {
      cmd: 'docker build -t visits-batch:1.4.0 .',
      say: 'Dockerfile 한 줄이 **층** 하나. 아래 (베이스) 부터 쌓여 이미지가 돼요.',
      glow: ['base', 'req', 'pip', 'code', 'cmd'],
    },
    {
      say: '코드만 고쳐 다시 빌드하면 바뀐 층부터 위로만 다시 만들어요. 아래는 **CACHED**.',
      tone: [
        { id: 'base', tone: 'sky' },
        { id: 'req', tone: 'sky' },
        { id: 'pip', tone: 'sky' },
        { id: 'code', tone: 'dark' },
      ],
      glow: ['code'],
    },
    {
      say: '그래서 자주 바뀌는 코드는 **위로**, 드물게 바뀌는 패키지는 아래로. .dockerignore 로 data/ · .env 는 아예 빼요.',
      add: [box('ign', 360, 46, 240, '.dockerignore: data/  .env', { h: 32, tone: 'muted' })],
      glow: ['ign'],
    },
    {
      cmd: 'docker run --rm -v ~/data:/data -e RUN_DATE=2026-03-09 visits-batch:1.4.0',
      say: '이미지로 **컨테이너**를 하나 띄워 CMD 를 돌려요. 데이터는 -v 로 붙이고, 바뀌는 값은 -e 로.',
      add: [
        box('ctr', 360, 126, 240, '컨테이너: python batch.py', { h: 32, tone: 'sky' }),
        box('vol', 360, 186, 240, '-v ~/data → /data (PC 에 남음)', { h: 32 }),
        edge('e-cv', 'ctr', 'vol'),
      ],
      glow: ['ctr', 'vol'],
    },
    {
      cmd: 'docker push registry.corp.local/data/visits-batch:1.4.0',
      say: '사내 레지스트리에 **버전 태그**로 올리면 어느 서버든 같은 이미지를 받아 똑같이 돌아요.',
      relabel: [{ id: 'ign', label: 'registry.corp.local … :1.4.0' }],
      tone: [{ id: 'ign', tone: 'dark' }],
      glow: ['ign'],
    },
  ],
}

const k8sNode = (id: string, col: number, label: string) =>
  box(id, 16 + col * 206, 84, 190, label, { h: 30, tone: 'muted' })
const k8sPod = (
  id: string,
  col: number,
  row: number,
  label: string,
  tone: 'sky' | 'dark' | 'muted' | 'plain' = 'sky',
) => box(id, 16 + col * 206, 130 + row * 38, 190, label, { h: 30, tone })

/** A Deployment's pods on nodes, scheduling by requests, self-healing, OOMKilled at the limit. */
const k8sPods: DiagramDef = {
  id: 'k8s-pods',
  title: 'Kubernetes: 파드 · 노드 · 메모리',
  width: 640,
  height: 250,
  nodes: [
    box('yaml', 16, 20, 300, 'Deployment edu-web: replicas 3', { h: 36, tone: 'dark' }),
    k8sNode('n1', 0, 'worker-1 (7Gi)'),
    k8sNode('n2', 1, 'worker-2 (7Gi)'),
    k8sNode('n3', 2, 'worker-3 (7Gi)'),
  ],
  steps: [
    {
      cmd: 'kubectl apply -f web.yaml',
      say: 'YAML 에 **원하는 상태**를 적어 apply 하면, 클러스터가 파드를 만들어 노드에 앉혀요.',
      add: [
        k8sPod('p1', 0, 0, 'edu-web-…-qx2k9'),
        k8sPod('p2', 1, 0, 'edu-web-…-b7mtz'),
        k8sPod('p3', 2, 0, 'edu-web-…-d4hnc'),
      ],
      glow: ['yaml', 'p1', 'p2', 'p3'],
    },
    {
      cmd: 'kubectl delete pod edu-web-…-b7mtz',
      say: '파드가 죽거나 지워지면 Deployment 가 **새 이름으로 다시** 띄워 3개를 지켜요.',
      relabel: [{ id: 'p2', label: 'edu-web-…-r9wfp (새로)' }],
      glow: ['p2'],
    },
    {
      say: '노드에 앉힐 때는 **requests** 를 봐요. 7Gi 노드에 16Gi 를 요청하면 어디에도 못 앉아 Pending.',
      add: [box('pend', 340, 20, 280, 'batch: requests 16Gi → Pending', { h: 36, tone: 'muted' })],
      glow: ['pend'],
    },
    {
      say: '**limits** 를 넘게 쓰면 커널이 죽여요: OOMKilled, Exit Code 137.',
      relabel: [{ id: 'pend', label: 'batch: 1.4Gi 사용 > limit 512Mi → OOMKilled' }],
      tone: [{ id: 'pend', tone: 'dark' }],
      glow: ['pend'],
    },
    {
      cmd: 'kubectl describe pod … → Last State: OOMKilled (137)',
      say: 'describe 로 이유를 보고, requests 는 실제 사용량, limits 는 조금 여유 있게 고쳐 다시 돌려요.',
      relabel: [{ id: 'pend', label: 'requests 1.5Gi · limits 2Gi → Completed' }],
      tone: [{ id: 'pend', tone: 'sky' }],
      glow: ['pend'],
    },
  ],
}

/** The control chart's points: 25 in the baseline, then nine climbing above the centre line, then one past UCL. */
const SPC_VALUES = [
  99.6, 100.4, 99.1, 100.8, 100.2, 99.4, 100.9, 99.8, 100.3, 98.9, 100.6, 99.7, 100.1, 101.2, 99.3, 100.5, 99.9, 98.8,
  100.7, 100.0, 99.5, 101.0, 99.6, 100.2, 99.8, 100.4, 100.7, 101.0, 101.3, 101.6, 101.9, 102.2, 102.5, 102.8, 103.6,
]
const SPC_RISE = Array.from({ length: 9 }, (_, i) => 25 + i)

/** A control chart (G-6 spc): baseline limits, rule 2 (nine on one side), rule 1 (past 3σ), where the pattern starts, the cause. */
const spcChart: DiagramDef = {
  id: 'spc-chart',
  title: '관리도: 기준 구간 · 3σ · 규칙 · 원인',
  width: 640,
  height: 240,
  nodes: [
    {
      id: 'cc',
      kind: 'chart',
      x: 16,
      y: 12,
      w: 608,
      h: 166,
      title: '막 두께 (nm), 로트 순서대로',
      type: 'line',
      values: SPC_VALUES,
      min: 96,
      max: 104.4,
      show: 25,
      lines: [
        { value: 103, label: 'UCL +3σ', tone: 'warn' },
        { value: 100, label: 'CL 중심', tone: 'dark' },
        { value: 97, label: 'LCL −3σ', tone: 'warn' },
      ],
    },
  ],
  steps: [
    {
      cmd: 'spc thickness.csv thickness --where chamber=B',
      say: '처음 (괜찮던) 25점으로 중심선 CL 과 σ 를 정하고, ±3σ 를 관리 한계로 그어요.',
      glow: ['cc'],
    },
    {
      say: '그다음 점이 9개 연속 중심선 위에 있으면 규칙 2. 3σ 안이어도 이상이에요.',
      chart: [{ id: 'cc', show: 34, mark: SPC_RISE }],
    },
    {
      say: '3σ 를 넘는 점 (규칙 1) 은 마지막 경보예요. 그때는 이미 여러 개가 두꺼워요.',
      chart: [{ id: 'cc', show: 35, mark: [...SPC_RISE, 34] }],
      add: [box('r1', 16, 192, 290, '규칙 1: 3σ 밖 → 늦은 경보', { h: 36, tone: 'muted' })],
      glow: ['r1'],
    },
    {
      say: '멈출 범위는 규칙이 울린 점이 아니라 패턴이 시작된 점 (26번째) 부터예요.',
      chart: [{ id: 'cc', split: { at: 25, label: '여기부터 멈춤' } }],
      relabel: [{ id: 'r1', label: '멈출 범위: 26번째 로트부터' }],
      tone: [{ id: 'r1', tone: 'dark' }],
      glow: ['cc', 'r1'],
    },
    {
      cmd: "bad['defects'].cov(bad['temp']) / bad['temp'].var()",
      say: '원인은 그 챔버 안에서 corr 로 찾고, 기울기 (cov / var) 로 크기를 말해요.',
      add: [box('reg', 330, 192, 294, '불량 ≈ a + 1.7 × 온도 (r 0.96)', { h: 36, tone: 'sky' })],
      glow: ['reg'],
    },
  ],
}

const hdfsBlock = (id: string, x: number, y: number, label: string, tone: 'sky' | 'dark' | 'muted' | 'plain' = 'sky') =>
  box(id, x, y, 92, label, { h: 26, tone })

/** A file cut into blocks, three copies across racks, a DataNode dying, re-replication and the replication-1 file that is lost. */
const hdfsBlocks: DiagramDef = {
  id: 'hdfs-blocks',
  title: 'HDFS: 블록 · 복제 · 데이터노드 고장',
  width: 640,
  height: 250,
  nodes: [
    box('file', 16, 16, 290, 'orders.csv 300MB → 블록 3개 (128MB)', { h: 34, tone: 'dark' }),
    box('ra', 16, 70, 296, 'rack-a: dn1 · dn2 · dn3', { h: 30, tone: 'muted' }),
    box('rb', 328, 70, 296, 'rack-b: dn4 · dn5 · dn6', { h: 30, tone: 'muted' }),
  ],
  steps: [
    {
      cmd: 'hdfs dfs -put orders.csv /data/raw/',
      say: '파일은 128MB 블록으로 잘려요. 블록마다 3벌: 한 벌은 한 랙, 두 벌은 다른 랙에.',
      add: [
        hdfsBlock('a1', 16, 112, 'blk1 dn1'),
        hdfsBlock('a2', 116, 112, 'blk2 dn2'),
        hdfsBlock('a3', 216, 112, 'blk3 dn3'),
        hdfsBlock('b1', 328, 112, 'blk1 dn4'),
        hdfsBlock('b2', 428, 112, 'blk2 dn5'),
        hdfsBlock('b3', 528, 112, 'blk3 dn6'),
        hdfsBlock('c1', 328, 146, 'blk1 dn5'),
        hdfsBlock('c2', 428, 146, 'blk2 dn6'),
        hdfsBlock('c3', 528, 146, 'blk3 dn4'),
      ],
      glow: ['file'],
    },
    {
      say: 'dn3 디스크가 고장. 10분 30초 동안 연락이 없으면 NameNode 가 죽은 노드로 봐요.',
      tone: [{ id: 'a3', tone: 'plain' }],
      relabel: [{ id: 'a3', label: 'blk3 dn3 X' }],
      glow: ['a3'],
    },
    {
      say: '남은 복제본에서 다른 노드로 다시 복제해서 3벌을 맞춰요. 사람이 할 일은 없어요.',
      relabel: [{ id: 'a3', label: 'blk3 dn1 (새로)' }],
      tone: [{ id: 'a3', tone: 'sky' }],
      glow: ['a3'],
    },
    {
      cmd: 'hdfs dfs -D dfs.replication=1 -put …',
      say: '복제 1 로 올린 파일은 한 벌뿐. 그 노드가 죽으면 블록을 잃어요: fsck 가 CORRUPT.',
      add: [box('one', 16, 196, 296, 'tmp.csv 복제 1: dn3 에만 → MISSING', { h: 34, tone: 'dark' })],
      glow: ['one'],
    },
    {
      cmd: 'hdfs dfs -setrep -w 3 /data',
      say: '원천에서 다시 올리고, 복제 수를 3 으로. 작은 파일이 많으면 NameNode 메모리가 차요.',
      add: [box('fix', 328, 196, 296, '다시 put · setrep 3 → HEALTHY', { h: 34, tone: 'sky' })],
      glow: ['fix'],
    },
  ],
}

/** An access-log bucket's age line: hot days in STANDARD, older ones moved to GLACIER_IR, temp output expired, the bill falling. */
const cloudLifecycle: DiagramDef = {
  id: 'cloud-lifecycle',
  title: 'S3 수명 주기: 옮기고 지우기',
  width: 640,
  height: 250,
  nodes: [
    box('bucket', 16, 16, 300, 's3://mc-access-logs (2년 Object Lock)', { h: 34, tone: 'dark' }),
    box('bill', 332, 16, 292, '청구: 월 1,100달러 (예산 300)', { h: 34, tone: 'muted' }),
    box('hot', 16, 76, 140, 'access 0~29일', { h: 30, tone: 'sky' }),
    box('cold', 166, 76, 300, 'access 30~799일 STANDARD', { h: 30, tone: 'sky' }),
    box('tmp', 476, 76, 148, 'tmp/spark 60일', { h: 30, tone: 'sky' }),
  ],
  steps: [
    {
      cmd: 'aws ce get-cost-and-usage --group-by Type=DIMENSION,Key=USAGE_TYPE',
      say: '거의 다 STANDARD 저장 요금. 아무도 안 읽는 오래된 로그와 임시 결과가 돈을 먹어요.',
      glow: ['cold', 'tmp', 'bill'],
    },
    {
      cmd: '{"Filter":{"Prefix":"tmp/spark/"},"Expiration":{"Days":7}}',
      say: '임시 결과는 7일 뒤 지워요. 다시 만들 수 있는 데이터예요.',
      relabel: [{ id: 'tmp', label: 'tmp 7일만' }],
      tone: [{ id: 'tmp', tone: 'muted' }],
      glow: ['tmp'],
    },
    {
      cmd: '{"Filter":{"Prefix":"access/"},"Transitions":[{"Days":30,"StorageClass":"GLACIER_IR"}]}',
      say: '접속 기록은 2년 보관. 지우지 않고, 분석팀이 매일 읽는 30일이 지나면 싼 등급으로 옮겨요.',
      relabel: [{ id: 'cold', label: 'access 30~730일 GLACIER_IR' }],
      tone: [{ id: 'cold', tone: 'plain' }],
      glow: ['cold', 'hot'],
    },
    {
      cmd: 'aws ce get-cost-forecast',
      say: '다음 달 예상이 예산 아래로. 넣을 때 언제 옮기고 언제 지울지도 같이 정해요.',
      relabel: [{ id: 'bill', label: '다음 달 예상: 월 약 210달러' }],
      tone: [{ id: 'bill', tone: 'sky' }],
      glow: ['bill'],
    },
    {
      say: '데이터 등급 태그: team 은 비용을, data-class 는 무엇이 들었는지 (personal = 개인정보) 를 알려 줘요.',
      add: [box('tags', 16, 140, 608, 'tags: team=platform · data-class=personal', { h: 30, tone: 'muted' })],
      glow: ['tags', 'bucket'],
    },
  ],
}

/** Hive external table over HDFS folders (docs/GAPS_PLAN.md G-6a): metastore, MSCK, pruning. */
const hivePartitions: DiagramDef = {
  id: 'hive-partitions',
  title: '외부 표 · 파티션 · 가지치기',
  width: 640,
  height: 280,
  nodes: [
    { id: 'meta', kind: 'box', x: 20, y: 30, w: 180, h: 44, label: '메타스토어' },
    { id: 'p2', kind: 'box', x: 420, y: 20, w: 200, h: 34, label: 'dt=2026-03-02/', tone: 'plain' },
    { id: 'p3', kind: 'box', x: 420, y: 64, w: 200, h: 34, label: 'dt=2026-03-03/', tone: 'plain' },
    { id: 'p4', kind: 'box', x: 420, y: 108, w: 200, h: 34, label: 'dt=2026-03-04/', tone: 'plain' },
    { id: 'p5', kind: 'box', x: 420, y: 152, w: 200, h: 34, label: 'dt=2026-03-05/', tone: 'plain' },
    { id: 'p6', kind: 'box', x: 420, y: 196, w: 200, h: 34, label: 'dt=2026-03-06/', tone: 'plain' },
  ],
  steps: [
    {
      cmd: 'CREATE EXTERNAL TABLE app_events … LOCATION …',
      say: '외부 표는 메타스토어에 "이 폴더는 이런 열" 이라는 설명만 적어요. HDFS 의 파일은 그대로예요.',
      add: [{ id: 'm1', kind: 'code', x: 20, y: 90, lines: ['app_events', '  열 4개 + dt', '  파티션: 0개'] }],
      glow: ['meta'],
    },
    {
      cmd: 'MSCK REPAIR TABLE app_events',
      say: 'dt=… 폴더를 찾아 파티션으로 등록해요. 등록하기 전에는 조회해도 0 줄이에요.',
      add: [{ id: 'm2', kind: 'code', x: 20, y: 160, lines: ['파티션: 5개', 'dt=2026-03-02 …'] }],
      tone: ['p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({ id, tone: 'sky' as const })),
    },
    {
      cmd: "SELECT … WHERE dt = '2026-03-04'",
      say: '파티션 열을 그대로 비교하면 그 폴더만 읽어요. 이게 파티션 가지치기예요.',
      tone: [
        ...['p2', 'p3', 'p5', 'p6'].map((id) => ({ id, tone: 'muted' as const })),
        { id: 'p4', tone: 'sky' as const },
      ],
      glow: ['p4'],
    },
    {
      cmd: "SELECT … WHERE substr(dt, 1, 7) = '2026-03'",
      say: '열에 함수를 씌우면 어느 폴더가 맞는지 미리 알 수 없어서 전부 읽어요.',
      tone: ['p2', 'p3', 'p4', 'p5', 'p6'].map((id) => ({ id, tone: 'warn' as const })),
      glow: ['p2', 'p3', 'p4', 'p5', 'p6'],
    },
  ],
}

/** Structured Streaming (docs/GAPS_PLAN.md G-6b): micro-batches, event-time windows, the watermark. */
const sparkStreaming: DiagramDef = {
  id: 'spark-streaming',
  title: '마이크로 배치 · 창 · 워터마크',
  width: 640,
  height: 280,
  nodes: [
    box('topic', 16, 20, 150, 'dust-readings', { h: 40 }),
    box('w0', 220, 20, 120, '09:00–09:10', { h: 34, tone: 'plain' }),
    box('w1', 360, 20, 120, '09:10–09:20', { h: 34, tone: 'plain' }),
    box('w2', 500, 20, 120, '09:20–09:30', { h: 34, tone: 'plain' }),
    box('late', 16, 200, 150, '08:47 늦게 도착', { h: 34, tone: 'muted' }),
  ],
  steps: [
    {
      cmd: 'spark.readStream.format("kafka")…load()',
      say: '토픽을 끝없는 표처럼 읽어요. 새로 온 줄만 다음 **마이크로 배치** 가 처리해요.',
      glow: ['topic'],
    },
    {
      cmd: 'groupBy(window("ts", "10 minutes"), "station")',
      say: '이벤트 시각 (ts) 으로 10분 창에 나눠 세요. 세던 값은 배치 사이에 **상태** 로 남아요.',
      tone: ['w0', 'w1', 'w2'].map((id) => ({ id, tone: 'sky' as const })),
    },
    {
      cmd: 'withWatermark("ts", "10 minutes")',
      say: '본 것 중 가장 늦은 09:29 − 10분 = 워터마크 09:19. 그 전에 끝난 창은 확정돼서 상태에서 빠지고 append 로 한 번 써요.',
      add: [box('wm', 220, 80, 260, '워터마크 09:19', { h: 30, tone: 'dark' })],
      tone: [
        { id: 'w0', tone: 'dark' as const },
        { id: 'w1', tone: 'dark' as const },
      ],
      glow: ['wm'],
    },
    {
      say: '워터마크보다 이른 08:47 데이터는 버려요 (numRowsDroppedByWatermark). 더 기다려 주려면 지연을 늘려요.',
      tone: [{ id: 'late', tone: 'warn' as const }],
      glow: ['late'],
    },
    {
      cmd: '.option("checkpointLocation", "chk/dust")',
      say: '어디까지 읽었는지 (offsets) · 끝난 배치 (commits) · 상태를 체크포인트에 적어요. 다시 켜면 이어서 해요.',
      add: [
        {
          id: 'cp',
          kind: 'code',
          x: 220,
          y: 140,
          lines: ['chk/dust/offsets/0 1 2 3', 'chk/dust/commits/0 1 2 3', 'chk/dust/state/0/…'],
        },
      ],
      glow: ['cp'],
    },
  ],
}

/** YARN (G-11c): a queue's cores, a container's memory = heap + overhead, killed past the limit, ACCEPTED while the queue is full. */
const yarnContainers: DiagramDef = {
  id: 'yarn-containers',
  title: 'YARN: 큐 몫 · 컨테이너 메모리 · ACCEPTED',
  width: 640,
  height: 300,
  nodes: [
    box('rm', 16, 16, 170, 'ResourceManager', { tone: 'dark' }),
    { id: 'q', kind: 'bar', x: 440, y: 32, w: 130, value: 0, max: 32, label: '큐 dataplatform 코어 (32)' },
  ],
  steps: [
    {
      cmd: 'spark-submit --master yarn --queue dataplatform --num-executors 8 --executor-memory 4g job.py',
      say: '큐 몫 안에서 자리를 받아요: 익스큐터 8개 × 코어 2 + 드라이버 1 = 코어 17개.',
      add: [box('app', 220, 16, 190, 'station-hourly: RUNNING', { tone: 'sky' }), edge('e1', 'rm', 'app')],
      bars: [{ id: 'q', value: 17 }],
      token: { along: ['rm', 'app'] },
    },
    {
      say: '컨테이너 한도 = 힙 4g + overhead 409MB (10%) = 4.4GB. 대부분은 한참 밑이에요.',
      add: [
        {
          id: 'mem',
          kind: 'chart',
          x: 16,
          y: 80,
          w: 400,
          h: 200,
          title: '익스큐터별 컨테이너 메모리 (MB)',
          type: 'column',
          values: [2100, 2300, 2200, 4720, 2150, 2250, 2050, 2300],
          labels: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'],
          min: 0,
          max: 6600,
          lines: [{ value: 4505, label: '한도 4.4G', tone: 'warn' }],
        },
      ],
      glow: ['mem'],
    },
    {
      say: '몰린 측정소를 맡은 e4 만 힙 밖 메모리가 커져 한도를 넘어요. YARN 이 컨테이너를 죽여요.',
      chart: [{ id: 'mem', mark: [3] }],
      add: [box('why', 432, 96, 192, 'Container killed: memory', { tone: 'warn' })],
      relabel: [{ id: 'app', label: 'station-hourly: FAILED' }],
      tone: [{ id: 'app', tone: 'warn' }],
      bars: [{ id: 'q', value: 0 }],
    },
    {
      cmd: '--conf spark.executor.memoryOverhead=2g',
      say: '힙이 아니라 **overhead** 를 늘려요. 한도가 6.1GB 로 올라 e4 도 들어가요.',
      chart: [{ id: 'mem', lines: [{ value: 6144, label: '한도 6.1G', tone: 'sky' }], mark: [] }],
      add: [box('fix', 432, 150, 192, 'overhead 2g', { tone: 'sky' })],
      glow: ['fix'],
    },
    {
      say: '다시 돌리면 ACCEPTED: 금요일에 켜 둔 내 노트북 세션이 큐 코어 20개를 잡고 있어요.',
      add: [box('wait', 432, 204, 192, 'ACCEPTED (자리 없음)', { h: 34, tone: 'warn' })],
      relabel: [{ id: 'app', label: 'station-hourly: ACCEPTED' }],
      tone: [{ id: 'app', tone: 'muted' }],
      bars: [{ id: 'q', value: 20 }],
      glow: ['q', 'wait'],
    },
    {
      cmd: 'yarn application -kill application_…_0007',
      say: '**내 앱인지** 보고 끄면 자리가 나요. 배치가 RUNNING 을 거쳐 끝나요.',
      relabel: [
        { id: 'wait', label: '노트북 KILLED → 자리 남' },
        { id: 'app', label: 'station-hourly: FINISHED' },
      ],
      tone: [
        { id: 'wait', tone: 'plain' },
        { id: 'app', tone: 'sky' },
      ],
      bars: [{ id: 'q', value: 17 }],
      glow: ['app'],
    },
  ],
}

export const bigdataDiagrams: DiagramDef[] = [
  yarnContainers,
  columnarStorage,
  partitioning,
  shuffle,
  sparkJobs,
  sparkStreaming,
  orchestration,
  airflowGrid,
  dockerLayers,
  k8sPods,
  spcChart,
  hdfsBlocks,
  hivePartitions,
  cloudLifecycle,
  consumerRebalance,
  schemaRegistry,
  cdcFlow,
  dbtLineage,
  icebergSnapshots,
  lakehouse,
  dwStar,
]
