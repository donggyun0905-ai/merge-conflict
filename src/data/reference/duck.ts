import type { RefEntry } from './types'

/**
 * Analysis SQL: DuckDB reading the files of the data lake (/srv/lake) as they are, run with
 * `duckdb -c "…"` in the terminal (the 분석 SQL app takes the same SQL without the wrapper).
 * Every run is a fresh in-memory database, so each example reads the files again.
 */
const q = (sql: string, mode = '') => `duckdb ${mode ? `-${mode} ` : ''}-c "${sql}"`
const ORDERS = "'/srv/lake/orders.csv'"
const EVENTS = "read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true)"

export const duckEntries: RefEntry[] = [
  {
    id: 'duck-read-csv',
    name: "FROM '파일.csv'",
    summary: 'CSV 파일을 테이블처럼 바로 읽기',
    syntax: ["SELECT … FROM '경로.csv'", "SELECT … FROM read_csv('경로', 옵션 = 값)", "FROM '경로.csv' LIMIT n"],
    body: 'DuckDB 는 서버에 올리지 않고 파일째 SQL 을 써요. 따옴표로 감싼 파일 경로가 곧 테이블이에요. 열 이름과 타입은 첫 줄과 값을 보고 알아서 정해요. `SELECT *` 는 줄여서 `FROM` 만 써도 돼요.',
    options: [
      ["FROM '경로.csv'", '확장자를 보고 CSV · Parquet · JSON 을 알아서 읽음'],
      ['read_csv(…, header = true)', '첫 줄이 열 이름인지 (기본은 자동)'],
      ["read_csv(…, delim = ';')", '구분자 지정'],
      ['LIMIT n', '앞의 n줄만 (큰 파일은 먼저 이걸로 모양부터 봐요)'],
    ],
    examples: [
      {
        title: '앞의 세 줄 보기',
        steps: [
          {
            cmd: q(`FROM ${ORDERS} LIMIT 3`),
            out: '┌──────────┬─────────┬─────────────────────┬──────────┬────────┬───────────┐\n│ order_id │ user_id │     ordered_at      │ category │ amount │  status   │\n│  int64   │  int64  │      timestamp      │ varchar  │ int64  │  varchar  │\n├──────────┼─────────┼─────────────────────┼──────────┼────────┼───────────┤\n│        1 │     282 │ 2026-03-06 16:09:02 │ digital  │  27000 │ paid      │\n│        2 │      27 │ 2026-03-03 18:29:12 │ book     │   7000 │ cancelled │\n│        3 │     120 │ 2026-03-04 10:29:45 │ digital  │  25000 │ refunded  │\n└──────────┴─────────┴─────────────────────┴──────────┴────────┴───────────┘',
          },
        ],
      },
      {
        title: '몇 줄인지',
        steps: [
          {
            cmd: q(`SELECT count(*) AS orders FROM ${ORDERS}`),
            out: '┌────────┐\n│ orders │\n│ int64  │\n├────────┤\n│   3000 │\n└────────┘',
          },
        ],
      },
    ],
    cautions: [
      '셸에서 `-c "…"` 로 감싸니 SQL 안의 파일 경로 · 문자열은 작은따옴표로 써요.',
      '같은 파일을 여러 번 읽어도 원본은 바뀌지 않아요. 쓰는 건 `COPY … TO` 뿐이에요.',
    ],
    chapters: ['data-quality'],
    seeAlso: ['duck-describe', 'duck-copy', 'duck-hive'],
    pattern: /FROM '[^']+\.csv'|read_csv\(/,
  },
  {
    id: 'duck-describe',
    name: 'DESCRIBE · SUMMARIZE',
    summary: '열 이름 · 타입, 열마다 최소 · 최대 · 빈 값 비율',
    syntax: ["DESCRIBE SELECT * FROM '파일'", "SUMMARIZE SELECT * FROM '파일'"],
    body: '처음 보는 파일은 `DESCRIBE` 로 열과 타입을 보고, `SUMMARIZE` 로 값이 어떻게 퍼져 있는지 봐요. 품질 검사의 첫 단계예요. 빈 값 비율(null_percentage)과 서로 다른 값 수(approx_unique)를 보면 이상한 열이 바로 보여요.',
    options: [
      ['DESCRIBE', 'column_name · column_type · null 허용 여부'],
      ['SUMMARIZE', 'min · max · approx_unique · avg · q25/q50/q75 · count · null_percentage'],
    ],
    examples: [
      {
        title: '열과 타입',
        steps: [
          {
            cmd: q(`DESCRIBE SELECT * FROM ${ORDERS}`),
            out: '┌─────────────┬─────────────┬─────────┬─────────┬─────────┬─────────┐\n│ column_name │ column_type │  null   │   key   │ default │  extra  │\n│   varchar   │   varchar   │ varchar │ varchar │ varchar │ varchar │\n├─────────────┼─────────────┼─────────┼─────────┼─────────┼─────────┤\n│ order_id    │ BIGINT      │ YES     │ NULL    │ NULL    │ NULL    │\n│ user_id     │ BIGINT      │ YES     │ NULL    │ NULL    │ NULL    │\n│ ordered_at  │ TIMESTAMP   │ YES     │ NULL    │ NULL    │ NULL    │\n│ category    │ VARCHAR     │ YES     │ NULL    │ NULL    │ NULL    │\n│ amount      │ BIGINT      │ YES     │ NULL    │ NULL    │ NULL    │\n│ status      │ VARCHAR     │ YES     │ NULL    │ NULL    │ NULL    │\n└─────────────┴─────────────┴─────────┴─────────┴─────────┴─────────┘',
          },
        ],
      },
      {
        title: '값의 범위 (줄 모드로 한 열씩)',
        steps: [
          {
            cmd: q(
              `SELECT column_name, min, max, approx_unique, null_percentage FROM (SUMMARIZE SELECT amount, status FROM ${ORDERS})`,
              'line',
            ),
            out: '    column_name = amount\n            min = 500\n            max = 60000\n  approx_unique = 94\nnull_percentage = 0.00\n\n    column_name = status\n            min = cancelled\n            max = refunded\n  approx_unique = 3\nnull_percentage = 0.00',
          },
        ],
      },
    ],
    cautions: ['`approx_unique` 는 근삿값이에요. 정확한 수는 `count(DISTINCT 열)`.'],
    chapters: ['data-quality'],
    seeAlso: ['duck-read-csv', 'pipe-quality'],
    pattern: /\b(DESCRIBE|SUMMARIZE)\b/i,
  },
  {
    id: 'duck-group',
    name: 'GROUP BY · 집계',
    summary: '묶어서 세고 더하기 (count · sum · avg · FILTER)',
    syntax: ['SELECT 열, count(*), sum(열) FROM … GROUP BY 열', 'count(*) FILTER (WHERE 조건)', 'GROUP BY ALL'],
    body: '분석 SQL 의 대부분은 묶어서 세는 일이에요. DuckDB 는 `GROUP BY ALL`(집계 아닌 열 전부로 묶기)과 `FILTER`(조건에 맞는 줄만 세기)가 있어서 짧게 써져요.',
    options: [
      ['count(*) · sum · avg · min · max', '기본 집계'],
      ['FILTER (WHERE …)', '집계마다 다른 조건 (CASE WHEN 없이)'],
      ['GROUP BY ALL', '집계가 아닌 SELECT 열 전부로 묶기'],
      ['HAVING', '묶은 뒤의 결과로 거르기'],
    ],
    examples: [
      {
        title: '상태별 주문 수와 금액',
        steps: [
          {
            cmd: q(
              `SELECT status, count(*) AS orders, sum(amount) AS amount FROM ${ORDERS} GROUP BY ALL ORDER BY orders DESC`,
            ),
            out: '┌───────────┬────────┬──────────┐\n│  status   │ orders │  amount  │\n│  varchar  │ int64  │  int128  │\n├───────────┼────────┼──────────┤\n│ paid      │   2025 │ 60988500 │\n│ cancelled │    511 │ 15359000 │\n│ refunded  │    464 │ 13994500 │\n└───────────┴────────┴──────────┘',
          },
        ],
      },
      {
        title: '카테고리별 환불률',
        steps: [
          {
            cmd: q(
              `SELECT category, count(*) AS orders, round(100.0 * count(*) FILTER (WHERE status = 'refunded') / count(*), 1) AS refund_pct FROM ${ORDERS} GROUP BY ALL ORDER BY refund_pct DESC`,
            ),
            out: '┌──────────┬────────┬────────────┐\n│ category │ orders │ refund_pct │\n│ varchar  │ int64  │   double   │\n├──────────┼────────┼────────────┤\n│ home     │    626 │       16.5 │\n│ book     │    591 │       15.9 │\n│ digital  │    594 │       15.5 │\n│ food     │    628 │       15.1 │\n│ beauty   │    561 │       14.3 │\n└──────────┴────────┴────────────┘',
          },
        ],
      },
    ],
    cautions: ['`round(100 * a / b)` 처럼 정수끼리 나누면 소수점이 날아갈 수 있어요. `100.0` 처럼 실수로 시작해요.'],
    chapters: ['data-quality', 'backfill'],
    seeAlso: ['duck-window', 'duck-dates'],
    pattern: /GROUP BY/i,
  },
  {
    id: 'duck-dates',
    name: '날짜 · 시간',
    summary: 'CAST · date_trunc · strftime · 날짜 범위',
    syntax: ['CAST(열 AS DATE)', "date_trunc('hour', 열)", "strftime(열, '%H')", "열 >= DATE '2026-03-04'"],
    body: "주문 시각(ordered_at)은 timestamp 로 읽혀요. 날짜별로 묶으려면 `CAST(… AS DATE)`, 시간대별은 `date_trunc('hour', …)` 나 `hour(…)`. 날짜 상수는 `DATE '2026-03-04'` 처럼 적어요.",
    options: [
      ['CAST(x AS DATE)', '날짜만 (시각 버림)'],
      ["date_trunc('hour' | 'day' | 'month', x)", '그 단위의 시작으로 내림'],
      ['hour(x) · dayname(x)', '시 · 요일'],
      ["strftime(x, '%Y-%m-%d %H')", '원하는 모양의 글자로'],
    ],
    examples: [
      {
        title: '날짜별 결제 매출',
        steps: [
          {
            cmd: q(
              `SELECT CAST(ordered_at AS DATE) AS dt, count(*) AS orders, sum(amount) AS revenue FROM ${ORDERS} WHERE status = 'paid' GROUP BY dt ORDER BY dt`,
            ),
            out: '┌────────────┬────────┬──────────┐\n│     dt     │ orders │ revenue  │\n│    date    │ int64  │  int128  │\n├────────────┼────────┼──────────┤\n│ 2026-03-02 │    416 │ 12574000 │\n│ 2026-03-03 │    408 │ 12004000 │\n│ 2026-03-04 │    411 │ 12661500 │\n│ 2026-03-05 │    392 │ 11410000 │\n│ 2026-03-06 │    398 │ 12339000 │\n└────────────┴────────┴──────────┘',
          },
        ],
      },
      {
        title: '하루 중 주문이 많은 시간대',
        steps: [
          {
            cmd: q(
              `SELECT hour(ordered_at) AS h, count(*) AS orders FROM ${ORDERS} GROUP BY h ORDER BY orders DESC LIMIT 3`,
            ),
            out: '┌───────┬────────┐\n│   h   │ orders │\n│ int64 │ int64  │\n├───────┼────────┤\n│    12 │    238 │\n│    10 │    233 │\n│     8 │    225 │\n└───────┴────────┘',
          },
        ],
      },
    ],
    cautions: [
      "`WHERE ordered_at = DATE '2026-03-04'` 는 자정 정각만 맞아요. 하루 전체는 `CAST(ordered_at AS DATE) = DATE '…'`.",
    ],
    chapters: ['backfill'],
    seeAlso: ['duck-group', 'duck-copy'],
    pattern: /CAST\([^)]*AS DATE\)|date_trunc|strftime/i,
  },
  {
    id: 'duck-hive',
    name: '파티션 폴더 읽기 (hive_partitioning)',
    summary: 'dt=날짜/ 폴더 여러 개를 한 테이블로',
    syntax: ["read_csv('경로/*/*.csv', hive_partitioning = true)", "WHERE dt = '…'  (그 폴더만 읽음)"],
    body: '레이크의 이벤트는 `events/dt=2026-03-02/part-0.csv` 처럼 날짜 폴더마다 나뉘어 있어요(하이브 방식). 글롭(`*`)으로 전부 읽고 `hive_partitioning = true` 를 주면 폴더 이름의 `dt` 가 열이 돼요.',
    options: [
      ["'events/*/*.csv'", '폴더 하나 아래 파일 전부'],
      ['hive_partitioning = true', '폴더 이름 key=value 를 열로'],
      ['filename = true', '줄마다 어느 파일에서 왔는지 열로'],
    ],
    examples: [
      {
        title: '날짜별 이벤트 수',
        steps: [
          {
            cmd: q(`SELECT dt, count(*) AS events FROM ${EVENTS} GROUP BY dt ORDER BY dt`),
            out: '┌────────────┬────────┐\n│     dt     │ events │\n│    date    │ int64  │\n├────────────┼────────┤\n│ 2026-03-02 │   2000 │\n│ 2026-03-03 │   2000 │\n│ 2026-03-04 │   2000 │\n│ 2026-03-05 │   2000 │\n│ 2026-03-06 │   2000 │\n└────────────┴────────┘',
          },
        ],
      },
      {
        title: '파일 목록과 비교',
        steps: [
          {
            cmd: 'ls /srv/lake/events',
            out: 'dt=2026-03-02/  dt=2026-03-03/  dt=2026-03-04/  dt=2026-03-05/  dt=2026-03-06/',
          },
        ],
      },
    ],
    cautions: [
      '`hive_partitioning` 을 빼면 `dt` 열이 없어요. 날짜를 거를 수도, 묶을 수도 없어요.',
      '폴더 이름의 값은 글자 · 날짜로 추측돼요. 비교가 이상하면 `CAST(dt AS DATE)`.',
    ],
    chapters: ['batch-skew', 'backfill'],
    seeAlso: ['duck-copy', 'duck-read-csv'],
    pattern: /hive_partitioning/,
  },
  {
    id: 'duck-copy',
    name: 'COPY … TO',
    summary: '결과를 CSV · Parquet 파일로 쓰기',
    syntax: ["COPY (SELECT …) TO '경로.csv'", "COPY (SELECT …) TO '경로.parquet' (FORMAT parquet)"],
    body: '분석 결과를 파일로 남기는 유일한 방법이에요. 같은 경로에 다시 쓰면 통째로 덮어써요. 그래서 날짜마다 파일 하나를 쓰는 배치는 몇 번을 다시 돌려도 결과가 같아요(멱등).',
    options: [
      ['(FORMAT parquet)', '열 단위로 압축된 Parquet (다시 읽을 때 빠르고 타입이 그대로)'],
      ['(HEADER false)', 'CSV 첫 줄에 열 이름을 빼기'],
      ['상대 경로', '지금 셸 폴더 기준'],
    ],
    examples: [
      {
        title: '하루 치 마트를 파일로',
        setup: ['mkdir -p mart/dt=2026-03-04'],
        steps: [
          {
            cmd: q(
              `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM ${ORDERS} WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-04' GROUP BY category ORDER BY category) TO 'mart/dt=2026-03-04/part-0.csv'`,
            ),
            out: '',
          },
          {
            cmd: 'cat mart/dt=2026-03-04/part-0.csv',
            out: 'category,orders,revenue\nbeauty,88,2847500\nbook,72,2276500\ndigital,74,2408000\nfood,95,2857500\nhome,82,2272000',
          },
        ],
      },
      {
        title: 'Parquet 로 쓰고 다시 읽기',
        steps: [
          { cmd: q(`COPY (SELECT * FROM ${ORDERS}) TO 'orders.parquet' (FORMAT parquet)`), out: '' },
          {
            cmd: q("SELECT count(*) AS orders, max(ordered_at) AS last FROM 'orders.parquet'"),
            out: '┌────────┬─────────────────────┐\n│ orders │        last         │\n│ int64  │      timestamp      │\n├────────┼─────────────────────┤\n│   3000 │ 2026-03-06 21:59:55 │\n└────────┴─────────────────────┘',
          },
        ],
      },
    ],
    cautions: [
      '폴더는 먼저 만들어 둬요 (`mkdir -p`). 없는 폴더에 쓰면 오류예요.',
      '기존 파일 끝에 덧붙이는(append) 방식은 다시 돌리면 같은 날이 두 번 들어가요.',
    ],
    danger: '`TO` 경로를 원본 파일(orders.csv)로 잘못 적으면 원본이 덮어써져요. 쓰기 전에 경로를 한 번 더 확인!',
    chapters: ['backfill', 'batch-skew'],
    seeAlso: ['duck-hive', 'duck-modes'],
    pattern: /COPY \(/i,
  },
  {
    id: 'duck-join',
    name: 'JOIN 파일끼리',
    summary: '주문 파일과 회원 파일 이어 붙이기',
    syntax: ["SELECT … FROM 'a.csv' o JOIN 'b.csv' u USING (열)", 'LEFT JOIN … ON o.x = u.y'],
    body: '파일 두 개도 테이블처럼 이어요. 열 이름이 같으면 `USING (user_id)` 로 짧게 써요. 짝이 없는 줄까지 보려면 `LEFT JOIN` 후 오른쪽 열이 NULL 인지 봐요 (고아 데이터 찾기).',
    options: [
      ['JOIN … USING (열)', '같은 이름 열로 잇기'],
      ['LEFT JOIN', '왼쪽은 전부, 짝 없으면 NULL'],
      ['ANTI JOIN', '짝이 없는 왼쪽 줄만'],
    ],
    examples: [
      {
        title: '지역별 결제 매출',
        steps: [
          {
            cmd: q(
              `SELECT u.region, count(*) AS orders, sum(o.amount) AS revenue FROM ${ORDERS} o JOIN '/srv/lake/users.csv' u USING (user_id) WHERE o.status = 'paid' GROUP BY u.region ORDER BY revenue DESC`,
            ),
            out: '┌─────────┬────────┬──────────┐\n│ region  │ orders │ revenue  │\n│ varchar │ int64  │  int128  │\n├─────────┼────────┼──────────┤\n│ gwangju │    464 │ 13873500 │\n│ seoul   │    447 │ 13399500 │\n│ incheon │    405 │ 12176500 │\n│ daegu   │    370 │ 11391500 │\n│ busan   │    339 │ 10147500 │\n└─────────┴────────┴──────────┘',
          },
        ],
      },
      {
        title: '회원 정보가 없는 주문',
        steps: [
          {
            cmd: q(`SELECT count(*) AS orphans FROM ${ORDERS} o ANTI JOIN '/srv/lake/users.csv' u USING (user_id)`),
            out: '┌─────────┐\n│ orphans │\n│  int64  │\n├─────────┤\n│       0 │\n└─────────┘',
          },
        ],
      },
    ],
    cautions: ['한쪽에 같은 키가 여러 줄이면 결과 줄 수가 불어나요. 이으기 전후로 `count(*)` 를 비교해요.'],
    chapters: ['data-quality'],
    seeAlso: ['duck-group', 'pipe-quality'],
    pattern: /\bJOIN\b/i,
  },
  {
    id: 'duck-window',
    name: '윈도 함수 · QUALIFY',
    summary: '순위 · 누적합 · 그룹마다 첫 줄만 (중복 제거)',
    syntax: ['row_number() OVER (PARTITION BY 열 ORDER BY 열)', 'sum(x) OVER (ORDER BY 열)', 'QUALIFY 조건'],
    body: '윈도 함수는 줄을 묶지 않고 옆에 계산값을 붙여요. `QUALIFY` 는 윈도 함수 결과로 거르는 WHERE 예요. "회원마다 마지막 주문 한 줄", "날짜마다 1등" 같은 걸 하위 쿼리 없이 써요. 중복 제거에도 같은 모양을 써요.',
    options: [
      ['row_number() · rank()', '그룹 안의 순서 (동점 처리만 다름)'],
      ['PARTITION BY', '이 열마다 따로 계산'],
      ['sum(x) OVER (ORDER BY …)', '누적합'],
      ['QUALIFY', '윈도 결과로 거르기'],
    ],
    examples: [
      {
        title: '날짜마다 가장 큰 결제 한 건',
        steps: [
          {
            cmd: q(
              `SELECT CAST(ordered_at AS DATE) AS dt, order_id, amount FROM ${ORDERS} WHERE status = 'paid' QUALIFY row_number() OVER (PARTITION BY dt ORDER BY amount DESC, order_id) = 1 ORDER BY dt`,
            ),
            out: '┌────────────┬──────────┬────────┐\n│     dt     │ order_id │ amount │\n│    date    │  int64   │ int64  │\n├────────────┼──────────┼────────┤\n│ 2026-03-02 │      322 │  60000 │\n│ 2026-03-03 │     2312 │  60000 │\n│ 2026-03-04 │      380 │  60000 │\n│ 2026-03-05 │     1023 │  60000 │\n│ 2026-03-06 │      235 │  60000 │\n└────────────┴──────────┴────────┘',
          },
        ],
      },
      {
        title: '날짜별 매출 누적',
        steps: [
          {
            cmd: q(
              `SELECT dt, revenue, sum(revenue) OVER (ORDER BY dt) AS running FROM (SELECT CAST(ordered_at AS DATE) AS dt, sum(amount) AS revenue FROM ${ORDERS} WHERE status = 'paid' GROUP BY dt) ORDER BY dt`,
            ),
            out: '┌────────────┬──────────┬──────────┐\n│     dt     │ revenue  │ running  │\n│    date    │  int128  │  int128  │\n├────────────┼──────────┼──────────┤\n│ 2026-03-02 │ 12574000 │ 12574000 │\n│ 2026-03-03 │ 12004000 │ 24578000 │\n│ 2026-03-04 │ 12661500 │ 37239500 │\n│ 2026-03-05 │ 11410000 │ 48649500 │\n│ 2026-03-06 │ 12339000 │ 60988500 │\n└────────────┴──────────┴──────────┘',
          },
        ],
      },
    ],
    cautions: ['`ORDER BY` 에 동점이 있으면 1등이 매번 다를 수 있어요. 끝에 id 같은 유일한 열을 하나 더 붙여요.'],
    chapters: ['data-quality', 'exactly-once'],
    seeAlso: ['duck-group', 'pipe-quality'],
    pattern: /\bOVER\s*\(|\bQUALIFY\b/i,
  },
  {
    id: 'duck-modes',
    name: '출력 모양 (-csv · -json · -markdown · -line)',
    summary: '결과를 표 대신 CSV · JSON · 마크다운으로',
    syntax: ['duckdb -csv -c "…"', 'duckdb -json -c "…"', 'duckdb -markdown -c "…"', 'duckdb -c "…" > 파일'],
    body: '기본은 사람이 보는 상자 모양 표예요. 다른 명령이나 파일로 넘길 땐 `-csv`, 프로그램에 넘길 땐 `-json`, 보고서 · PR 에 붙일 땐 `-markdown`. 분석 SQL 앱에서는 `.mode csv` 처럼 바꿔요.',
    options: [
      ['-csv', '쉼표로 구분 (첫 줄이 열 이름)'],
      ['-json', '줄마다 객체 하나인 배열'],
      ['-markdown', '마크다운 표'],
      ['-line', '열마다 한 줄 (넓은 결과를 볼 때)'],
    ],
    examples: [
      {
        title: '같은 결과, 세 가지 모양',
        steps: [
          {
            cmd: q(`SELECT plan, count(*) AS users FROM '/srv/lake/users.csv' GROUP BY plan ORDER BY plan`, 'csv'),
            out: 'plan,users\nfree,183\npro,55\nteam,62',
          },
          {
            cmd: q(`SELECT plan, count(*) AS users FROM '/srv/lake/users.csv' GROUP BY plan ORDER BY plan`, 'json'),
            out: '[{"plan":"free","users":183},\n{"plan":"pro","users":55},\n{"plan":"team","users":62}]',
          },
          {
            cmd: q(`SELECT plan, count(*) AS users FROM '/srv/lake/users.csv' GROUP BY plan ORDER BY plan`, 'markdown'),
            out: '| plan | users |\n|------|------:|\n| free |   183 |\n| pro  |    55 |\n| team |    62 |',
          },
        ],
      },
      {
        title: '결과를 파일로 넘기기',
        steps: [
          { cmd: `${q(`SELECT DISTINCT category FROM ${ORDERS} ORDER BY 1`, 'csv')} > categories.csv`, out: '' },
          { cmd: 'cat categories.csv', out: 'category\nbeauty\nbook\ndigital\nfood\nhome' },
        ],
      },
    ],
    cautions: ['`>` 로 넘길 땐 `-csv` 를 꼭 붙여요. 상자 모양 표가 그대로 파일에 들어가요.'],
    chapters: ['backfill'],
    seeAlso: ['duck-copy'],
    pattern: /duckdb -(csv|json|markdown|line)\b/,
  },
  {
    id: 'duck-explain',
    name: 'EXPLAIN',
    summary: '쿼리가 어떻게 실행되는지 (어떤 파일을 어떻게 읽나)',
    syntax: ['EXPLAIN SELECT …'],
    body: '쿼리를 실제로 돌리지 않고 실행 계획만 보여줘요. 아래에서 위로 읽어요: 파일을 읽고(READ_CSV · SEQ_SCAN) → 거르고(FILTER) → 묶고(HASH_GROUP_BY) → 결과. 거르는 조건이 읽기 단계로 내려가 있으면(Filters) 필요 없는 줄을 일찍 버리는 거예요.',
    options: [
      ['EXPLAIN', '계획만 (실행 안 함)'],
      ['EXPLAIN ANALYZE', '실제로 돌리고 단계마다 걸린 시간 · 줄 수'],
    ],
    examples: [
      {
        title: '날짜를 거르는 집계의 계획',
        steps: [
          {
            cmd: q(`EXPLAIN SELECT category, sum(amount) FROM ${ORDERS} WHERE status = 'paid' GROUP BY category`),
            out: "┌─────────────────────────────┐\n│┌───────────────────────────┐│\n││       Physical Plan       ││\n│└───────────────────────────┘│\n└─────────────────────────────┘\n┌───────────────────────────┐\n│       HASH_GROUP_BY       │\n│    ────────────────────   │\n│         Groups: #0        │\n│    Aggregates: sum(#1)    │\n│                           │\n│         ~842 rows         │\n└─────────────┬─────────────┘\n┌─────────────┴─────────────┐\n│         PROJECTION        │\n│    ────────────────────   │\n│          category         │\n│           amount          │\n│                           │\n│         ~930 rows         │\n└─────────────┬─────────────┘\n┌─────────────┴─────────────┐\n│         PROJECTION        │\n│    ────────────────────   │\n│             #1            │\n│             #2            │\n│                           │\n│         ~930 rows         │\n└─────────────┬─────────────┘\n┌─────────────┴─────────────┐\n│           FILTER          │\n│    ────────────────────   │\n│     (status = 'paid')     │\n│                           │\n│         ~930 rows         │\n└─────────────┬─────────────┘\n┌─────────────┴─────────────┐\n│       READ_CSV_AUTO       │\n│    ────────────────────   │\n│         Function:         │\n│       READ_CSV_AUTO       │\n│                           │\n│        Projections:       │\n│           status          │\n│          category         │\n│           amount          │\n│                           │\n│        ~4,653 rows        │\n└───────────────────────────┘",
          },
        ],
      },
    ],
    cautions: ['계획 모양은 버전마다 조금씩 달라요. 단계 이름(FILTER · GROUP BY)과 순서를 보면 돼요.'],
    chapters: ['batch-skew'],
    seeAlso: ['duck-hive', 'duck-group'],
    pattern: /\bEXPLAIN\b/i,
  },
]
