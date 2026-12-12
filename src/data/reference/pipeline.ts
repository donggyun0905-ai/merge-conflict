import type { RefEntry } from './types'

/**
 * Data pipelines: the patterns a batch job is built from (lake layout, idempotent loads, backfill,
 * incremental loads, dedupe, quality checks, skew), each shown with the shell and DuckDB on the
 * company lake. Every example starts from a fresh home folder and the same lake.
 */
const q = (sql: string, mode = '') => `duckdb ${mode ? `-${mode} ` : ''}-c "${sql}"`
const ORDERS = "'/srv/lake/orders.csv'"
const EVENTS = "read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true)"
const dayMart = (dt: string) =>
  q(
    `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM ${ORDERS} WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '${dt}' GROUP BY category ORDER BY category) TO 'mart/dt=${dt}/part-0.csv'`,
  )
const MART_SUM = q(
  "SELECT dt, sum(revenue) AS revenue FROM read_csv('mart/*/*.csv', hive_partitioning = true) GROUP BY dt ORDER BY dt",
)

/** A small click log with problems in it, for the dedupe and quality examples. */
const DIRTY = {
  'clicks.csv':
    [
      'event_id,user_id,event,ms',
      '1,7,view,120',
      '2,7,click,80',
      '2,7,click,80',
      '3,12,view,',
      '4,12,purchase,-5',
      '5,31,scroll,40',
      '5,31,scroll,40',
      '6,31,view,95',
    ].join('\n') + '\n',
}

const BEE = 'beeline -u jdbc:hive2://hive:10000 --silent=true'
const TRINO = 'trino --catalog hive --schema default'
/** Two days of a tiny visits table in HDFS, and its Hive table (no partitions yet). */
const HIVE_SETUP = [
  "echo 'page,n' > v.csv",
  "echo '/home,10' >> v.csv",
  "echo '/cart,3' >> v.csv",
  'hdfs dfs -mkdir -p /warehouse/visits/dt=2026-03-05',
  'hdfs dfs -mkdir -p /warehouse/visits/dt=2026-03-06',
  'hdfs dfs -put v.csv /warehouse/visits/dt=2026-03-05/',
  'hdfs dfs -put v.csv /warehouse/visits/dt=2026-03-06/',
  `${BEE} -e "CREATE EXTERNAL TABLE visits (page STRING, n INT) PARTITIONED BY (dt STRING) ROW FORMAT DELIMITED FIELDS TERMINATED BY ',' LOCATION 'hdfs:///warehouse/visits' TBLPROPERTIES ('skip.header.line.count'='1')"`,
]

export const pipelineEntries: RefEntry[] = [
  {
    id: 'pipe-layout',
    name: '레이크 폴더 구조',
    summary: '원천 파일 · 날짜 파티션 · 마트가 어디에 있나',
    syntax: ['ls /srv/lake', 'ls /srv/lake/events', 'head -3 파일'],
    body: '데이터 레이크는 그냥 폴더예요. 원천(orders.csv · users.csv)은 손대지 않고, 이벤트처럼 매일 쌓이는 건 `dt=날짜/` 폴더로 나눠요(하이브 파티션). 배치는 원천을 읽어서 마트(요약 결과)를 따로 써요. 원천을 고치는 배치는 없어요.',
    options: [
      ['dt=YYYY-MM-DD/', '날짜 파티션. 하루를 다시 만들 땐 이 폴더 하나만 바꿔요'],
      ['part-0.csv', '파티션 안의 파일 (클수록 여러 개로 나뉨)'],
      ['원천 · 마트', '원천은 읽기만, 마트는 배치가 다시 만들어도 되는 결과'],
    ],
    examples: [
      {
        title: '레이크 둘러보기',
        steps: [
          { cmd: 'ls /srv/lake', out: 'README.md  events/  orders.csv  users.csv' },
          {
            cmd: 'ls /srv/lake/events',
            out: 'dt=2026-03-02/  dt=2026-03-03/  dt=2026-03-04/  dt=2026-03-05/  dt=2026-03-06/',
          },
          {
            cmd: 'head -3 /srv/lake/events/dt=2026-03-02/part-0.csv',
            out: 'event_id,user_id,event,ms\n10001,227,click,195\n10002,109,view,524',
          },
        ],
      },
    ],
    cautions: ['파티션 폴더 이름은 `열=값` 모양을 지켜요. 그래야 `hive_partitioning` 이 열로 읽어요.'],
    chapters: ['backfill', 'batch-skew'],
    seeAlso: ['pipe-idempotent', 'duck-hive'],
    pattern: /ls \/srv\/lake/,
  },
  {
    id: 'pipe-idempotent',
    name: '멱등 적재 (파티션 덮어쓰기)',
    summary: '몇 번을 다시 돌려도 결과가 같은 배치',
    syntax: ["COPY (… WHERE 날짜 = 'D') TO 'mart/dt=D/part-0.csv'", '같은 명령을 다시 → 그 파일만 통째로 바뀜'],
    body: '배치는 언젠가 실패하고, 실패하면 다시 돌려요. 그래서 다시 돌려도 안전해야 해요(멱등). 가장 쉬운 방법은 "날짜 하나 = 파일 하나" 를 정하고 그 파일을 통째로 덮어쓰는 거예요. 기존 파일 끝에 덧붙이면(append) 다시 돌린 날이 두 번 들어가요.',
    options: [
      ['덮어쓰기 (overwrite)', '같은 입력 → 같은 파일. 다시 돌려도 안전'],
      ['덧붙이기 (append)', '다시 돌리면 중복. 정말 새 줄만 들어오는 로그에만'],
    ],
    examples: [
      {
        title: '두 번 돌려도 같다',
        setup: ['mkdir -p mart/dt=2026-03-04'],
        steps: [
          { cmd: dayMart('2026-03-04'), out: '' },
          {
            cmd: MART_SUM,
            out: '┌────────────┬──────────┐\n│     dt     │ revenue  │\n│    date    │  int128  │\n├────────────┼──────────┤\n│ 2026-03-04 │ 12661500 │\n└────────────┴──────────┘',
          },
          { cmd: dayMart('2026-03-04'), out: '' },
          {
            cmd: MART_SUM,
            out: '┌────────────┬──────────┐\n│     dt     │ revenue  │\n│    date    │  int128  │\n├────────────┼──────────┤\n│ 2026-03-04 │ 12661500 │\n└────────────┴──────────┘',
          },
        ],
      },
      {
        title: '덧붙이기는 두 번 들어간다 (머리줄까지)',
        setup: [
          `${q(`SELECT category, count(*) AS orders FROM ${ORDERS} WHERE CAST(ordered_at AS DATE) = DATE '2026-03-04' GROUP BY category ORDER BY category`, 'csv')} > day.csv`,
        ],
        steps: [
          { cmd: 'cat day.csv >> mart.csv', out: '' },
          { cmd: 'cat day.csv >> mart.csv', out: '' },
          { cmd: 'wc -l mart.csv', out: '12 mart.csv' },
        ],
      },
    ],
    cautions: [
      '"이미 했으면 건너뛰기" 는 멱등이 아니에요. 입력이 고쳐진 날 다시 돌려도 안 바뀌어요.',
      '파티션 폴더를 지우고 다시 만드는 것도 덮어쓰기예요. 다른 날짜 폴더는 건드리지 않아요.',
    ],
    chapters: ['backfill', 'exactly-once'],
    seeAlso: ['pipe-backfill', 'duck-copy'],
    pattern: /COPY \(.*\) TO '[^']*dt=/,
  },
  {
    id: 'pipe-backfill',
    name: '백필 (지난 날짜 다시 만들기)',
    summary: '날짜 목록을 하나씩 같은 배치에 넘기기',
    syntax: ['mkdir -p mart/dt=D1 mart/dt=D2 …', 'cat days.txt | xargs -I{} duckdb -c "… \'{}\' …"'],
    body: '로직을 고쳤거나 원천이 늦게 들어왔으면 지난 날짜를 다시 만들어요(백필). 배치가 멱등이면 백필은 그냥 "날짜를 바꿔 가며 같은 명령" 이에요. 날짜 목록을 파일로 두고 `xargs -I{}` 로 하나씩 넘기면 빠뜨리지 않아요.',
    options: [
      ['xargs -I{}', '줄마다 {} 자리에 넣어 명령을 한 번씩'],
      ['날짜 목록 파일', '어떤 날을 다시 만들었는지 기록으로도 남아요'],
    ],
    examples: [
      {
        title: '사흘 다시 만들기',
        files: { 'days.txt': '2026-03-02\n2026-03-03\n2026-03-04\n' },
        setup: ['mkdir -p mart/dt=2026-03-02 mart/dt=2026-03-03 mart/dt=2026-03-04'],
        steps: [
          {
            cmd: `cat days.txt | xargs -I{} ${dayMart('{}')}`,
            out: '',
          },
          {
            cmd: MART_SUM,
            out: '┌────────────┬──────────┐\n│     dt     │ revenue  │\n│    date    │  int128  │\n├────────────┼──────────┤\n│ 2026-03-02 │ 12574000 │\n│ 2026-03-03 │ 12004000 │\n│ 2026-03-04 │ 12661500 │\n└────────────┴──────────┘',
          },
        ],
      },
    ],
    cautions: [
      '한 번에 전부 돌리기 전에 하루만 먼저 돌려서 결과를 확인해요.',
      '백필 중에 매일 배치가 같은 날짜를 쓰면 서로 덮어써요. 겹치지 않게 시간을 나눠요.',
    ],
    chapters: ['backfill'],
    seeAlso: ['pipe-idempotent', 'pipe-reconcile'],
    pattern: /xargs -I\{\} duckdb/,
  },
  {
    id: 'pipe-incremental',
    name: '증분 적재 (워터마크)',
    summary: '지난번 이후에 새로 생긴 줄만 가져오기',
    syntax: ['SELECT max(시각) FROM 적재된_것  → 워터마크', 'WHERE 시각 > 워터마크'],
    body: '매번 원천 전체를 다시 읽기엔 크면, "어디까지 가져왔나" 를 기억해 두고 그 뒤만 가져와요. 그 기준 시각을 워터마크라고 해요. 적재된 결과의 `max(시각)` 을 쓰면 따로 기록하지 않아도 돼요.',
    options: [
      ['워터마크', '마지막으로 가져온 줄의 시각 (또는 id)'],
      ['> 워터마크', '같은 시각을 두 번 가져오지 않게 초과(>)로'],
      ['늦게 도착한 데이터', '워터마크보다 이른 시각으로 늦게 들어온 줄은 놓쳐요 → 주기적 백필로 보완'],
    ],
    examples: [
      {
        title: '3월 4일까지 적재된 상태에서 나머지만',
        setup: [q(`COPY (SELECT * FROM ${ORDERS} WHERE ordered_at < TIMESTAMP '2026-03-05 00:00:00') TO 'loaded.csv'`)],
        steps: [
          {
            cmd: q("SELECT max(ordered_at) AS watermark, count(*) AS loaded FROM 'loaded.csv'"),
            out: '┌─────────────────────┬────────┐\n│      watermark      │ loaded │\n│      timestamp      │ int64  │\n├─────────────────────┼────────┤\n│ 2026-03-04 21:57:57 │   1809 │\n└─────────────────────┴────────┘',
          },
          {
            cmd: q(
              `COPY (SELECT * FROM ${ORDERS} WHERE ordered_at > (SELECT max(ordered_at) FROM 'loaded.csv')) TO 'batch-2.csv'`,
            ),
            out: '',
          },
          {
            cmd: q("SELECT count(*) AS rows, min(ordered_at) AS first FROM 'batch-2.csv'"),
            out: '┌───────┬─────────────────────┐\n│ rows  │        first        │\n│ int64 │      timestamp      │\n├───────┼─────────────────────┤\n│  1191 │ 2026-03-05 08:04:03 │\n└───────┴─────────────────────┘',
          },
        ],
      },
    ],
    cautions: [
      '`>=` 로 쓰면 워터마크와 같은 시각의 줄이 두 번 들어와요.',
      '시각이 같은 줄이 많으면 시각만으로는 모자라요. (시각, id) 를 같이 기준으로 써요.',
    ],
    chapters: ['backfill', 'streaming-design'],
    seeAlso: ['pipe-dedupe', 'pipe-idempotent'],
    pattern: /max\(\w+\) FROM/,
  },
  {
    id: 'pipe-dedupe',
    name: '중복 제거',
    summary: '같은 이벤트가 두 번 들어왔을 때 한 줄만 남기기',
    syntax: ['QUALIFY row_number() OVER (PARTITION BY 키 ORDER BY …) = 1', 'SELECT DISTINCT *'],
    body: '재시도 · 다시 보내기 때문에 같은 이벤트가 두 번 오는 건 흔해요. 이벤트마다 유일한 키(event_id)가 있으면 키마다 한 줄만 남겨요. 줄 전체가 똑같으면 `DISTINCT` 로도 되지만, 키는 같은데 값이 다른 경우까지 다루려면 `QUALIFY` 를 써요.',
    options: [
      ['PARTITION BY 키', '중복을 판단하는 기준'],
      ['ORDER BY', '그중 어느 줄을 남길지 (가장 최근 · 가장 먼저)'],
      ['DISTINCT', '모든 열이 같은 줄만 합침'],
    ],
    examples: [
      {
        title: '키가 겹치는 줄 찾고 지우기',
        files: DIRTY,
        steps: [
          {
            cmd: q(
              "SELECT event_id, count(*) AS n FROM 'clicks.csv' GROUP BY event_id HAVING count(*) > 1 ORDER BY event_id",
            ),
            out: '┌──────────┬───────┐\n│ event_id │   n   │\n│  int64   │ int64 │\n├──────────┼───────┤\n│        2 │     2 │\n│        5 │     2 │\n└──────────┴───────┘',
          },
          {
            cmd: q(
              "COPY (SELECT * FROM 'clicks.csv' QUALIFY row_number() OVER (PARTITION BY event_id ORDER BY event_id) = 1) TO 'clicks-dedup.csv'",
            ),
            out: '',
          },
          { cmd: 'wc -l clicks.csv clicks-dedup.csv', out: '9 clicks.csv\n7 clicks-dedup.csv\n16 total' },
        ],
      },
    ],
    cautions: ['키가 없는 데이터는 중복을 알 방법이 없어요. 보내는 쪽에서 이벤트 id 를 붙이게 하는 게 먼저예요.'],
    chapters: ['exactly-once', 'data-quality'],
    seeAlso: ['duck-window', 'pipe-quality'],
    pattern: /QUALIFY row_number\(\)/i,
  },
  {
    id: 'pipe-quality',
    name: '품질 검사',
    summary: '빈 값 · 범위 밖 · 모르는 값 · 중복 키를 한 번에 세기',
    syntax: [
      'count(*) FILTER (WHERE 열 IS NULL)',
      'count(*) FILTER (WHERE 열 NOT IN (…))',
      'count(*) - count(DISTINCT 키)',
    ],
    body: '마트를 쓰기 전에 원천이 멀쩡한지 숫자로 확인해요. 검사 하나가 결과 열 하나가 되게 쓰면 한 줄로 전부 보여요. 0 이 아닌 열이 있으면 배치를 멈추고 알려요. 잘못된 데이터로 마트를 덮어쓰는 것보다 늦는 게 나아요.',
    options: [
      ['IS NULL', '빈 값'],
      ['< 0 · > 상한', '범위 밖'],
      ['NOT IN (…)', '정해진 값 목록 밖 (오타 · 새 값)'],
      ['count(*) - count(DISTINCT 키)', '중복 키 수'],
    ],
    examples: [
      {
        title: '검사 네 개를 한 줄로',
        files: DIRTY,
        steps: [
          {
            cmd: q(
              "SELECT count(*) AS rows, count(*) FILTER (WHERE ms IS NULL) AS null_ms, count(*) FILTER (WHERE ms < 0) AS negative_ms, count(*) FILTER (WHERE event NOT IN ('view', 'click', 'purchase')) AS unknown_event, count(*) - count(DISTINCT event_id) AS dup_ids FROM 'clicks.csv'",
              'line',
            ),
            out: '         rows = 8\n      null_ms = 1\n  negative_ms = 1\nunknown_event = 2\n      dup_ids = 2',
          },
        ],
      },
      {
        title: '레이크의 주문은 깨끗한가',
        steps: [
          {
            cmd: q(
              `SELECT count(*) FILTER (WHERE amount <= 0) AS bad_amount, count(*) FILTER (WHERE status NOT IN ('paid', 'refunded', 'cancelled')) AS bad_status, count(*) - count(DISTINCT order_id) AS dup_ids FROM ${ORDERS}`,
            ),
            out: '┌────────────┬────────────┬─────────┐\n│ bad_amount │ bad_status │ dup_ids │\n│   int64    │   int64    │  int64  │\n├────────────┼────────────┼─────────┤\n│          0 │          0 │       0 │\n└────────────┴────────────┴─────────┘',
          },
        ],
      },
    ],
    cautions: [
      '"이상한 줄을 빼고 계속" 은 조용히 숫자를 틀리게 만들어요. 몇 줄을 뺐는지라도 남겨요.',
      '검사 기준(허용 값 목록 · 범위)은 코드 밖 문서에도 적어 둬요. 새 값이 생기면 같이 고쳐요.',
    ],
    chapters: ['data-quality'],
    seeAlso: ['duck-describe', 'pipe-dedupe', 'pipe-reconcile'],
    pattern: /FILTER \(WHERE \w+ (IS NULL|NOT IN|<)/i,
  },
  {
    id: 'pipe-reconcile',
    name: '대사 (원천과 결과 맞춰 보기)',
    summary: '마트 합계가 원천 합계와 같은지',
    syntax: ['SELECT 원천 합계, 마트 합계, 차이', '날짜별로 나란히 놓고 다른 날만'],
    body: '배치가 끝나면 결과가 원천과 맞는지 확인해요(대사, reconciliation). 같은 기준(결제 완료 · 같은 날짜)으로 원천을 직접 더한 값과 마트 합계를 나란히 놓고, 다른 날만 골라요. 결과가 비면 맞는 거예요.',
    options: [
      ['FULL JOIN … USING (dt)', '한쪽에만 있는 날짜도 보이게'],
      ['IS DISTINCT FROM', 'NULL 까지 비교 (한쪽이 없으면 다르다)'],
    ],
    examples: [
      {
        title: '이틀만 만들었다면: 빠진 날이 드러난다',
        setup: ['mkdir -p mart/dt=2026-03-02 mart/dt=2026-03-03', dayMart('2026-03-02'), dayMart('2026-03-03')],
        steps: [
          {
            cmd: q(
              `WITH src AS (SELECT CAST(ordered_at AS DATE) AS dt, sum(amount) AS revenue FROM ${ORDERS} WHERE status = 'paid' GROUP BY dt), mart AS (SELECT dt, sum(revenue) AS revenue FROM read_csv('mart/*/*.csv', hive_partitioning = true) GROUP BY dt) SELECT dt, src.revenue AS source, mart.revenue AS mart FROM src FULL JOIN mart USING (dt) WHERE src.revenue IS DISTINCT FROM mart.revenue ORDER BY dt`,
            ),
            out: '┌────────────┬──────────┬────────┐\n│     dt     │  source  │  mart  │\n│    date    │  int128  │ int128 │\n├────────────┼──────────┼────────┤\n│ 2026-03-05 │ 11410000 │   NULL │\n│ 2026-03-06 │ 12339000 │   NULL │\n└────────────┴──────────┴────────┘',
          },
        ],
      },
    ],
    cautions: ['합계만 맞고 줄이 틀릴 수도 있어요. 줄 수(count)도 같이 비교해요.'],
    chapters: ['backfill', 'data-quality'],
    seeAlso: ['pipe-backfill', 'pipe-quality'],
    pattern: /IS DISTINCT FROM/i,
  },
  {
    id: 'pipe-skew',
    name: '쏠림 확인 (data skew)',
    summary: '키 하나에 일이 몰렸는지, 태스크마다 몇 줄인지',
    syntax: ['GROUP BY 키 ORDER BY count(*) DESC LIMIT n', '키 % 태스크_수 로 나눠 보기'],
    body: '배치는 키(user_id 등)로 일을 나눠 여러 태스크가 동시에 처리해요. 키 하나가 너무 많으면 그 키를 맡은 태스크만 오래 걸리고, 전체는 가장 느린 태스크를 기다려요. 상위 키의 비율과, 실제로 나눴을 때 태스크마다 몇 줄인지 보면 바로 보여요.',
    options: [
      ['상위 키 비율', '한 키가 전체의 몇 %인지'],
      ['hash(키) % N', '실제 배치가 나누는 방식과 같게 흉내'],
      ['max / avg', '가장 큰 태스크가 평균의 몇 배인지'],
    ],
    examples: [
      {
        title: '이벤트가 가장 많은 회원',
        steps: [
          {
            cmd: q(
              `SELECT user_id, count(*) AS events, round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct FROM ${EVENTS} GROUP BY user_id ORDER BY events DESC LIMIT 3`,
            ),
            out: '┌─────────┬────────┬────────┐\n│ user_id │ events │  pct   │\n│  int64  │ int64  │ double │\n├─────────┼────────┼────────┤\n│       7 │   3299 │   33.0 │\n│     280 │     51 │    0.5 │\n│      36 │     42 │    0.4 │\n└─────────┴────────┴────────┘',
          },
        ],
      },
      {
        title: '네 태스크로 나누면',
        steps: [
          {
            cmd: q(`SELECT user_id % 4 AS task, count(*) AS rows FROM ${EVENTS} GROUP BY task ORDER BY task`),
            out: '┌───────┬───────┐\n│ task  │ rows  │\n│ int64 │ int64 │\n├───────┼───────┤\n│     0 │  1782 │\n│     1 │  1780 │\n│     2 │  1603 │\n│     3 │  4835 │\n└───────┴───────┘',
          },
        ],
      },
    ],
    cautions: ['태스크 수를 늘려도 쏠림은 안 풀려요. 한 키는 여전히 한 태스크로 가요.'],
    chapters: ['batch-skew'],
    seeAlso: ['pipe-salting', 'duck-hive'],
    pattern: /% \d+ AS task/,
  },
  {
    id: 'pipe-salting',
    name: '소금 치기 (salting, 두 단계 집계)',
    summary: '뜨거운 키를 여러 조각으로 나눠 세고 다시 합치기',
    syntax: ['1단계: GROUP BY 키, 소금(= id % S)', '2단계: GROUP BY 키 로 1단계 결과를 합침'],
    body: '쏠린 키를 여러 태스크가 나눠 세게 하려면 키 옆에 소금(0 ~ S-1 의 값)을 붙여 "키+소금" 으로 나눠요. 1단계에서 조각마다 세고, 2단계에서 키마다 다시 더하면 결과는 소금 없이 센 것과 같아요. 합칠 수 있는 집계(count · sum · max)에만 써요.',
    options: [
      ['소금 = id % S', '같은 키가 S 조각으로 나뉨'],
      ['1단계 count → 2단계 sum', '조각별 개수를 더해 원래 개수로'],
      ['avg', '그대로는 안 합쳐져요: sum 과 count 를 따로 모아 마지막에 나눠요'],
    ],
    examples: [
      {
        title: '두 단계로 세도 결과가 같다',
        steps: [
          {
            cmd: q(
              `WITH stage1 AS (SELECT user_id, event_id % 8 AS salt, count(*) AS n FROM ${EVENTS} GROUP BY user_id, salt) SELECT user_id, sum(n) AS events, count(*) AS pieces FROM stage1 GROUP BY user_id ORDER BY events DESC LIMIT 3`,
            ),
            out: '┌─────────┬────────┬────────┐\n│ user_id │ events │ pieces │\n│  int64  │ int128 │ int64  │\n├─────────┼────────┼────────┤\n│       7 │   3299 │      8 │\n│     280 │     51 │      8 │\n│      36 │     42 │      8 │\n└─────────┴────────┴────────┘',
          },
          {
            cmd: q(
              `SELECT (user_id * 8 + event_id % 8) % 4 AS task, count(*) AS rows FROM ${EVENTS} GROUP BY task ORDER BY task`,
            ),
            out: '┌───────┬───────┐\n│ task  │ rows  │\n│ int64 │ int64 │\n├───────┼───────┤\n│     0 │  2500 │\n│     1 │  2500 │\n│     2 │  2500 │\n│     3 │  2500 │\n└───────┴───────┘',
          },
        ],
      },
    ],
    cautions: [
      '소금 수(S)는 쏠림 정도에 맞춰요. 너무 크면 2단계에서 합칠 조각만 늘어요.',
      '`count(DISTINCT …)` 는 조각끼리 더하면 겹친 값이 두 번 세져요. 소금으로 나누면 안 돼요.',
    ],
    chapters: ['batch-skew'],
    seeAlso: ['pipe-skew', 'duck-group'],
    pattern: /AS salt\b/,
  },
  {
    id: 'pipe-hive',
    name: 'beeline (Hive)',
    summary: 'HDFS 폴더 위에 표 · 파티션 등록 · 하루치만 읽기',
    syntax: [
      'beeline -u jdbc:hive2://hive:10000 -e "SQL"',
      'beeline -u … -f 파일.sql',
      "CREATE EXTERNAL TABLE 표 (…) PARTITIONED BY (dt STRING) … LOCATION 'hdfs:///…'",
      'MSCK REPAIR TABLE 표',
    ],
    body: 'Hive 는 HDFS 의 파일 위에 표 설명 (스키마) 을 붙여 SQL 로 읽어요. **외부 표** 는 데이터를 옮기지 않고 폴더를 가리켜요. `dt=…/` 폴더가 **파티션** 이고, 새 폴더는 `MSCK REPAIR TABLE` (또는 `ALTER TABLE … ADD PARTITION`) 로 등록해야 조회돼요. `WHERE dt = …` 처럼 파티션 열을 그대로 비교하면 그 폴더만 읽어요 (가지치기). 결과 위 `INFO` 줄에 읽은 파티션 수가 나와요.',
    options: [
      ['-u jdbc:hive2://hive:10000', '회사 Hive 에 붙기 (없으면 대화형 `beeline>` 에서 `!connect`)'],
      ['-e SQL · -f 파일', '한 번 실행하고 끝 (없으면 대화형, `!quit` 로 나가기)'],
      ['--silent=true', '접속 안내 · INFO · rows selected 줄 빼기'],
      ['--outputformat=csv2 · tsv2', '표 대신 쉼표 · 탭 (파일로 남길 때)'],
      ['EXPLAIN SELECT …', '몇 개 파티션 · 파일을 읽을지 미리 보기'],
    ],
    examples: [
      {
        title: '폴더를 파티션으로 등록하고 하루치만',
        setup: HIVE_SETUP,
        steps: [
          {
            cmd: `${BEE} -e 'MSCK REPAIR TABLE visits'`,
            out: 'Partitions not in metastore:\tvisits:dt=2026-03-05\tvisits:dt=2026-03-06\nRepair: Added partition to metastore visits:dt=2026-03-05\nRepair: Added partition to metastore visits:dt=2026-03-06',
          },
          {
            cmd: `${BEE} -e "SELECT page, n FROM visits WHERE dt = '2026-03-06'"`,
            out: '+-------+----+\n| page  | n  |\n+-------+----+\n| /home | 10 |\n| /cart | 3  |\n+-------+----+',
          },
        ],
      },
      {
        title: 'EXPLAIN 으로 읽을 양 보기',
        setup: [...HIVE_SETUP, `${BEE} -e 'MSCK REPAIR TABLE visits'`],
        steps: [
          {
            cmd: `${BEE} -e "EXPLAIN SELECT * FROM visits WHERE dt = '2026-03-06'"`,
            out: 'STAGE DEPENDENCIES:\n  Stage-0 is a root stage\n\nSTAGE PLANS:\n  Stage: Stage-0\n    Fetch Operator\n        TableScan\n          alias: visits\n          partitions: 1 of 2\n          Statistics: Num files: 1 Data size: 25165824 Basic stats: COMPLETE',
          },
          {
            cmd: `${BEE} --outputformat=csv2 -e "SELECT dt, sum(n) AS n FROM visits GROUP BY dt ORDER BY dt"`,
            out: 'dt,n\n2026-03-05,13\n2026-03-06,13',
          },
        ],
      },
    ],
    cautions: [
      "파티션 열에 함수를 씌우면 (`substr(dt, 1, 7) = '2026-03'`) 전부 읽어요. `dt BETWEEN '2026-03-01' AND '2026-03-31'` 로 써요.",
      '외부 표의 DROP TABLE 은 설명만 지워요. HDFS 의 파일은 남아요.',
      '적재 배치 끝에 MSCK REPAIR 가 빠지면 새 날짜가 조회에 안 나와요 (숫자가 0).',
    ],
    chapters: ['hive-partitions'],
    seeAlso: ['pipe-trino', 'duck-hive', 'pipe-layout'],
    anim: 'hive-partitions',
    pattern: /\bbeeline\b|MSCK REPAIR/i,
  },
  {
    id: 'pipe-trino',
    name: 'trino',
    summary: '같은 Hive 표를 Trino 로 빠르게 조회',
    syntax: [
      'trino --catalog hive --schema default --execute "SQL"',
      'trino … --output-format ALIGNED --execute "SQL"',
      'trino --catalog hive --schema default   (대화형)',
    ],
    body: 'Trino 는 Hive 메타스토어의 표를 그대로 읽는 대화형 SQL 엔진이에요. 큰 배치는 Hive, 사람이 기다리는 분석은 Trino 로 많이 나눠 써요. `--catalog hive --schema default` 를 주면 표 이름만 써도 되고, 아니면 `hive.default.표` 로 써요. `--execute` 의 기본 출력은 따옴표 CSV 예요.',
    options: [
      ['--catalog · --schema', '기본 카탈로그 · 스키마 (없으면 hive.default.표)'],
      ['--execute SQL · -f 파일', '한 번 실행 (없으면 `trino:default>` 대화형, quit 로 나가기)'],
      ['--output-format', 'CSV (기본) · CSV_HEADER · TSV · ALIGNED (표)'],
      ["CALL system.sync_partition_metadata('default', '표', 'ADD')", 'Trino 에서 파티션 등록 (MSCK 와 같음)'],
    ],
    examples: [
      {
        title: '따옴표 CSV 와 표',
        setup: [...HIVE_SETUP, `${BEE} -e 'MSCK REPAIR TABLE visits'`],
        steps: [
          {
            cmd: `${TRINO} --execute "SELECT dt, sum(n) FROM visits GROUP BY dt ORDER BY dt"`,
            out: '"2026-03-05","13"\n"2026-03-06","13"',
          },
          {
            cmd: `${TRINO} --output-format ALIGNED --execute "SELECT count(*) AS n FROM visits WHERE dt = '2026-03-06'"`,
            out: ' n\n---\n 2\n(1 row)',
          },
        ],
      },
    ],
    cautions: [
      '스키마 없이 표 이름만 쓰면 `Schema must be specified when session schema is not set`.',
      '표 만들기 · MSCK 는 Hive 문법이에요. 이 연습에서는 beeline 에서 해요.',
    ],
    chapters: ['hive-partitions'],
    seeAlso: ['pipe-hive'],
    pattern: /\btrino\b/,
  },
]
