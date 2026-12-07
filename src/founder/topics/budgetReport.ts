import type { SqlTopic } from '../types'

const reference = `-- 가계부 분석기: 분류와 거래, 그리고 월별 요약과 분류별 지출 리포트

CREATE TABLE categories (
  name TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'spending'))
);

CREATE TABLE transactions (
  id INT PRIMARY KEY,
  day DATE NOT NULL,
  amount INT NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL REFERENCES categories (name),
  memo TEXT
);

-- 달은 'YYYY-MM' 글자로: 어느 데이터베이스에서나 같은 모양이 되게
CREATE VIEW monthly_summary AS
SELECT
  SUBSTR(CAST(t.day AS TEXT), 1, 7) AS month,
  COALESCE(SUM(CASE WHEN c.kind = 'income' THEN t.amount END), 0) AS income,
  COALESCE(SUM(CASE WHEN c.kind = 'spending' THEN t.amount END), 0) AS spending,
  SUM(CASE WHEN c.kind = 'income' THEN t.amount ELSE -t.amount END) AS net
FROM transactions t
JOIN categories c ON c.name = t.category
GROUP BY SUBSTR(CAST(t.day AS TEXT), 1, 7)
ORDER BY month;

-- 지출만, 그 달 지출 합계에서 차지하는 몫(반올림한 %)
CREATE VIEW category_report AS
SELECT
  month,
  category,
  spent,
  ROUND(100.0 * spent / SUM(spent) OVER (PARTITION BY month)) AS share
FROM (
  SELECT SUBSTR(CAST(t.day AS TEXT), 1, 7) AS month, t.category, SUM(t.amount) AS spent
  FROM transactions t
  JOIN categories c ON c.name = t.category
  WHERE c.kind = 'spending'
  GROUP BY SUBSTR(CAST(t.day AS TEXT), 1, 7), t.category
) monthly
ORDER BY month, spent DESC, category;
`

const CATEGORIES =
  "INSERT INTO categories VALUES ('월급', 'income'), ('용돈', 'income'), ('식비', 'spending'), ('교통', 'spending'), ('카페', 'spending')"
/** 3월: 월급 300만 · 식비 2만 · 교통 1450 · 카페 4500 / 4월: 식비 2만 · 용돈 5만. */
const DATA = [
  CATEGORIES,
  `INSERT INTO transactions (id, day, amount, category) VALUES
  (1, '2026-03-02', 3000000, '월급'), (2, '2026-03-03', 12000, '식비'), (3, '2026-03-05', 1450, '교통'),
  (4, '2026-03-05', 4500, '카페'), (5, '2026-03-10', 8000, '식비'),
  (6, '2026-04-01', 20000, '식비'), (7, '2026-04-02', 50000, '용돈')`,
]
const MONTHLY = 'SELECT month, income, spending, net FROM monthly_summary'
const REPORT = 'SELECT month, category, spent, share FROM category_report'

export const budgetReport: SqlTopic = {
  id: 'budget-report',
  lang: 'sql',
  title: '가계부 분석기',
  summary: '분류와 거래 표를 설계하고, 월별 수입 · 지출 요약과 분류별 지출 리포트를 뷰로 내주는 SQL 분석기.',
  like: '새 주제',
  tag: '가계부',
  views: ['monthly_summary', 'category_report'],
  codeFile: 'schema.sql',
  testsFile: 'tests.sql',
  readme: '# 가계부 분석기\n',
  spec: `# SPEC: 가계부 분석기

\`schema.sql\` 에 표 둘과 뷰 둘을 만들어요. 이름과 열 이름은 바꾸지 마세요(채점이 이 이름으로 데이터를 넣고 읽어요).
쿼리는 표준 SQL 로 써요.

## 표

| 표 | 열 | 규칙 |
| --- | --- | --- |
| categories | name TEXT, kind TEXT | name 이 기본 키, kind 는 \`'income'\` 이나 \`'spending'\` 만 |
| transactions | id INT, day DATE, amount INT, category TEXT, memo TEXT | id 가 기본 키, day · amount · category 는 비면 안 됨, amount 는 0 보다 커야 함, category 는 있는 분류만 |

규칙을 어기는 INSERT 는 데이터베이스가 **거절**해야 해요(제약 조건). 금액은 언제나 양수이고, 수입인지 지출인지는 분류의 kind 가 정해요.

## 뷰 monthly_summary (month, income, spending, net)

- 거래가 있는 달마다 한 줄. month 는 \`'YYYY-MM'\` 글자예요.
- income 은 수입 합계, spending 은 지출 합계(없으면 **0**), net = income − spending.
- 순서: month 순.

## 뷰 category_report (month, category, spent, share)

- **지출만**, 달과 분류마다 한 줄. spent 는 그 분류의 지출 합계.
- share 는 \`100 × spent / 그 달 지출 합계\` 를 **반올림**한 정수.
- 순서: month 순, 같은 달에서는 spent 큰 순, 같으면 분류 이름 순.

## 예시

\`\`\`sql
${DATA.join(';\n')};

SELECT month, income, spending, net FROM monthly_summary;
-- 2026-03 3000000 25950 2974050 / 2026-04 50000 20000 30000
SELECT month, category, spent, share FROM category_report;
-- 2026-03 식비 20000 77 / 2026-03 카페 4500 17 / 2026-03 교통 1450 6 / 2026-04 식비 20000 100
\`\`\`

## 테스트 (tests.sql)

- \`tests.sql\` 은 위에서부터 차례로 실행해요.
- **SELECT 는 잘못된 행을 찾는 검사**예요. 0 행이면 통과예요(dbt 의 데이터 테스트와 같은 방식).
- 거절돼야 하는 문장은 바로 위 줄에 \`-- expect error\` 를 붙여요. 그 문장이 성공하면 실패예요.
`,
  kitCode: `-- 가계부 분석기: 분류와 거래, 그리고 월별 요약과 분류별 지출 리포트
-- SPEC.md 를 보고 표 둘(categories · transactions)과 뷰 둘(monthly_summary · category_report)을 만들어요.
`,
  kitTests: `-- 가계부 검사: SELECT 는 잘못된 행을 찾는 쿼리예요. 0 행이면 통과.
${DATA.join(';\n')};

-- 3월 수입은 월급 300만
SELECT month FROM monthly_summary WHERE month = '2026-03' AND income <> 3000000;
`,
  reference,
  referenceTests: `-- 가계부 검사: SELECT 는 잘못된 행을 찾는 쿼리예요. 0 행이면 통과.
${CATEGORIES};
INSERT INTO transactions (id, day, amount, category) VALUES
  (1, '2026-03-02', 3000000, '월급'), (2, '2026-03-03', 2000, '식비'), (3, '2026-03-04', 1000, '카페'),
  (4, '2026-04-02', 50000, '용돈'), (5, '2026-05-02', 9000, '카페');

-- 지출이 없는 달도 spending 은 0 (비어 있으면 안 돼요)
SELECT month FROM monthly_summary WHERE month = '2026-04' AND (spending IS NULL OR spending <> 0);

-- 몫은 그 달 지출로 나눠요: 5월 카페는 혼자라 100
SELECT category FROM category_report WHERE month = '2026-05' AND share <> 100;

-- 3월 식비는 3월 지출 3000 의 67% (반올림)
SELECT category FROM category_report WHERE month = '2026-03' AND category = '식비' AND share <> 67;

-- 리포트에는 지출만
SELECT category FROM category_report WHERE category IN ('월급', '용돈');

-- 0원 거래는 넣을 수 없어요
-- expect error
INSERT INTO transactions (id, day, amount, category) VALUES (9, '2026-03-09', 0, '식비');

-- 없는 분류는 넣을 수 없어요
-- expect error
INSERT INTO transactions (id, day, amount, category) VALUES (10, '2026-03-09', 500, '간식');
`,
  scenarios: [
    {
      id: 'b1',
      group: 'basic',
      setup: DATA,
      query: MONTHLY,
      rows: [
        ['2026-03', '3000000', '25950', '2974050'],
        ['2026-04', '50000', '20000', '30000'],
      ],
    },
    {
      id: 'b2',
      group: 'basic',
      setup: DATA,
      query: REPORT,
      rows: [
        ['2026-03', '식비', '20000', '77'],
        ['2026-03', '카페', '4500', '17'],
        ['2026-03', '교통', '1450', '6'],
        ['2026-04', '식비', '20000', '100'],
      ],
    },
    {
      id: 'b3',
      group: 'basic',
      setup: [...DATA, "INSERT INTO transactions (id, day, amount, category) VALUES (8, '2026-04-20', 20000, '교통')"],
      query: "SELECT category, spent, share FROM category_report WHERE month = '2026-04'",
      rows: [
        ['교통', '20000', '50'],
        ['식비', '20000', '50'],
      ],
    },
    {
      id: 'b4',
      group: 'basic',
      setup: [...DATA, "INSERT INTO transactions (id, day, amount, category) VALUES (8, '2026-05-01', 7000, '카페')"],
      query: "SELECT month, income, spending, net FROM monthly_summary WHERE month = '2026-05'",
      rows: [['2026-05', '0', '7000', '-7000']],
    },
    {
      id: 'b5',
      group: 'basic',
      setup: DATA,
      query: 'SELECT COUNT(*) FROM monthly_summary',
      rows: [['2']],
    },
    {
      id: 'b6',
      group: 'basic',
      setup: [
        ...DATA,
        "INSERT INTO transactions (id, day, amount, category, memo) VALUES (8, '2026-03-31', 550, '교통', '막차')",
      ],
      query: "SELECT category, spent FROM category_report WHERE month = '2026-03' AND category = '교통'",
      rows: [['교통', '2000']],
    },
    {
      id: 'e1',
      group: 'edge',
      setup: [
        CATEGORIES,
        "INSERT INTO transactions (id, day, amount, category) VALUES (1, '2026-06-25', 3000000, '월급')",
      ],
      query: MONTHLY,
      rows: [['2026-06', '3000000', '0', '3000000']],
    },
    {
      id: 'e2',
      group: 'edge',
      setup: [
        CATEGORIES,
        "INSERT INTO transactions (id, day, amount, category) VALUES (1, '2026-06-25', 3000000, '월급')",
      ],
      query: REPORT,
      rows: [],
    },
    { id: 'e3', group: 'edge', setup: [CATEGORIES], query: MONTHLY, rows: [] },
    {
      id: 'e4',
      group: 'edge',
      setup: [
        CATEGORIES,
        "INSERT INTO transactions (id, day, amount, category) VALUES (1, '2026-12-31', 1000, '식비'), (2, '2027-01-01', 3000, '식비')",
      ],
      query: REPORT,
      rows: [
        ['2026-12', '식비', '1000', '100'],
        ['2027-01', '식비', '3000', '100'],
      ],
    },
    {
      id: 'f1',
      group: 'failure',
      setup: [CATEGORIES, "INSERT INTO transactions (id, day, amount, category) VALUES (1, '2026-03-02', 0, '식비')"],
      fails: true,
    },
    {
      id: 'f2',
      group: 'failure',
      setup: [CATEGORIES, "INSERT INTO transactions (id, day, amount, category) VALUES (1, '2026-03-02', 500, '간식')"],
      fails: true,
    },
    { id: 'f3', group: 'failure', setup: [CATEGORIES, "INSERT INTO categories VALUES ('복권', 'luck')"], fails: true },
    {
      id: 'f4',
      group: 'failure',
      setup: [CATEGORIES, "INSERT INTO transactions (id, day, amount, category) VALUES (1, NULL, 500, '식비')"],
      fails: true,
    },
  ],
  mutants: [
    {
      id: 'null-spending',
      desc: '지출이 없는 달의 spending 이 0 이 아니라 비어 있어요',
      find: "COALESCE(SUM(CASE WHEN c.kind = 'spending' THEN t.amount END), 0) AS spending",
      replace: "SUM(CASE WHEN c.kind = 'spending' THEN t.amount END) AS spending",
    },
    {
      id: 'share-all-months',
      desc: '몫을 그 달이 아니라 전체 기간 지출로 나눠요',
      find: 'OVER (PARTITION BY month)',
      replace: 'OVER ()',
    },
    { id: 'no-check', desc: '0원 거래가 들어가요', find: ' CHECK (amount > 0)', replace: '' },
    {
      id: 'with-income',
      desc: '분류별 리포트에 수입까지 들어가요',
      find: "  WHERE c.kind = 'spending'\n",
      replace: '',
    },
    { id: 'trunc', desc: '몫을 반올림하지 않고 버려요 (66.7 → 66)', find: 'ROUND(100.0', replace: 'TRUNC(100.0' },
    {
      id: 'no-fk',
      desc: '없는 분류의 거래가 들어가요',
      find: ' REFERENCES categories (name)',
      replace: '',
    },
  ],
}
