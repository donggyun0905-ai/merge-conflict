import type { SqlTopic } from '../types'

const reference = `-- 스터디 출석부: 사람 · 회차 · 출석, 그리고 출석률과 연속 출석

CREATE TABLE members (
  id INT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE sessions (
  id INT PRIMARY KEY,
  week INT NOT NULL UNIQUE
);

CREATE TABLE attendance (
  member_id INT NOT NULL REFERENCES members (id),
  session_id INT NOT NULL REFERENCES sessions (id),
  PRIMARY KEY (member_id, session_id)
);

-- 한 번도 안 온 사람도 0 으로 나와야 해서 LEFT JOIN
CREATE VIEW attendance_rate AS
SELECT
  m.name,
  COUNT(a.session_id) AS attended,
  (SELECT COUNT(*) FROM sessions) AS total,
  ROUND(100.0 * COUNT(a.session_id) / NULLIF((SELECT COUNT(*) FROM sessions), 0)) AS rate
FROM members m
LEFT JOIN attendance a ON a.member_id = m.id
GROUP BY m.id, m.name
ORDER BY rate DESC, m.name;

-- 마지막으로 빠진 회차 뒤로 몇 번 이어서 왔는지 (안 빠졌으면 전부)
CREATE VIEW current_streak AS
SELECT
  m.name,
  (
    SELECT COUNT(*)
    FROM sessions s
    WHERE s.week > COALESCE(
      (
        SELECT MAX(s2.week)
        FROM sessions s2
        WHERE NOT EXISTS (
          SELECT 1 FROM attendance a WHERE a.member_id = m.id AND a.session_id = s2.id
        )
      ),
      -1
    )
  ) AS streak
FROM members m
ORDER BY streak DESC, m.name;
`

/** 가온 3/3 · 나래 2/3 (2주차 빠짐) · 다솜 1/3 (1 · 3주차 빠짐). */
const DATA = [
  "INSERT INTO members VALUES (1, '가온'), (2, '나래'), (3, '다솜')",
  'INSERT INTO sessions VALUES (1, 1), (2, 2), (3, 3)',
  'INSERT INTO attendance VALUES (1, 1), (1, 2), (1, 3), (2, 1), (2, 3), (3, 2)',
]
const RATE = 'SELECT name, attended, total, rate FROM attendance_rate'
const STREAK = 'SELECT name, streak FROM current_streak'

export const studyAttendance: SqlTopic = {
  id: 'study-attendance',
  lang: 'sql',
  title: '스터디 출석부 백엔드',
  summary: '사람 · 회차 · 출석 표를 설계하고, 출석률과 연속 출석을 뷰로 내주는 SQL 백엔드.',
  like: '새 주제',
  tag: '출석부',
  views: ['attendance_rate', 'current_streak'],
  codeFile: 'schema.sql',
  testsFile: 'tests.sql',
  readme: '# 스터디 출석부 백엔드\n',
  spec: `# SPEC: 스터디 출석부 백엔드

\`schema.sql\` 에 표 셋과 뷰 둘을 만들어요. 이름과 열 이름은 바꾸지 마세요(채점이 이 이름으로 데이터를 넣고 읽어요).

## 표

| 표 | 열 | 규칙 |
| --- | --- | --- |
| members | id INT, name TEXT | id 가 기본 키, 이름은 비면 안 되고 겹치면 안 됨 |
| sessions | id INT, week INT | id 가 기본 키, 회차(week)는 겹치면 안 됨 |
| attendance | member_id INT, session_id INT | 있는 사람 · 있는 회차만, 같은 출석은 한 번만 |

규칙을 어기는 INSERT 는 데이터베이스가 **거절**해야 해요(제약 조건).

## 뷰 attendance_rate (name, attended, total, rate)

- 모든 사람이 한 줄씩 나와요. 한 번도 안 온 사람도 attended 0 으로.
- total 은 전체 회차 수, rate 는 \`100 × attended / total\` 을 **반올림**한 정수(회차가 없으면 NULL).
- 순서: rate 높은 순, 같으면 이름 순.

## 뷰 current_streak (name, streak)

- 가장 최근 회차부터 거꾸로 세어, **빠지지 않고 이어서** 온 회차 수.
- 한 번도 안 빠졌으면 전체 회차 수, 마지막 회차를 빠졌으면 0.
- 순서: streak 큰 순, 같으면 이름 순.

## 예시

\`\`\`sql
${DATA.join(';\n')};

SELECT * FROM attendance_rate;
-- 가온 3 3 100 / 나래 2 3 67 / 다솜 1 3 33
SELECT * FROM current_streak;
-- 가온 3 / 나래 1 / 다솜 0
\`\`\`

## 테스트 (tests.sql)

- \`tests.sql\` 은 위에서부터 차례로 실행해요.
- **SELECT 는 잘못된 행을 찾는 검사**예요. 0 행이면 통과예요(dbt 의 데이터 테스트와 같은 방식).
- 거절돼야 하는 문장은 바로 위 줄에 \`-- expect error\` 를 붙여요. 그 문장이 성공하면 실패예요.
`,
  kitCode: `-- 스터디 출석부: 사람 · 회차 · 출석, 그리고 출석률과 연속 출석
-- SPEC.md 를 보고 표 셋(members · sessions · attendance)과 뷰 둘(attendance_rate · current_streak)을 만들어요.
`,
  kitTests: `-- 출석부 검사: SELECT 는 잘못된 행을 찾는 쿼리예요. 0 행이면 통과.
${DATA.join(';\n')};

-- 가온은 세 번 다 왔으니 100
SELECT name FROM attendance_rate WHERE name = '가온' AND rate <> 100;
`,
  reference,
  referenceTests: `-- 출석부 검사: SELECT 는 잘못된 행을 찾는 쿼리예요. 0 행이면 통과.
INSERT INTO members VALUES (1, '가온'), (2, '나래'), (3, '라온');
INSERT INTO sessions VALUES (1, 1), (2, 2), (3, 3);
INSERT INTO attendance VALUES (1, 1), (1, 2), (1, 3), (2, 1), (2, 3);

-- 2/3 은 반올림해서 67
SELECT name FROM attendance_rate WHERE name = '나래' AND rate <> 67;

-- 한 번도 안 온 사람도 0 으로 나와야 해요
SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM attendance_rate WHERE name = '라온' AND attended = 0);

-- 나래는 2주차를 빠져서 연속 1
SELECT name FROM current_streak WHERE name = '나래' AND streak <> 1;

-- 같은 출석은 두 번 넣을 수 없어요
-- expect error
INSERT INTO attendance VALUES (1, 1);

-- 없는 사람의 출석은 넣을 수 없어요
-- expect error
INSERT INTO attendance VALUES (9, 1);
`,
  scenarios: [
    {
      id: 'b1',
      group: 'basic',
      setup: DATA,
      query: RATE,
      rows: [
        ['가온', '3', '3', '100'],
        ['나래', '2', '3', '67'],
        ['다솜', '1', '3', '33'],
      ],
    },
    {
      id: 'b2',
      group: 'basic',
      setup: DATA,
      query: STREAK,
      rows: [
        ['가온', '3'],
        ['나래', '1'],
        ['다솜', '0'],
      ],
    },
    {
      id: 'b3',
      group: 'basic',
      setup: [...DATA, 'INSERT INTO attendance VALUES (3, 3)'],
      query: 'SELECT name, rate FROM attendance_rate',
      rows: [
        ['가온', '100'],
        ['나래', '67'],
        ['다솜', '67'],
      ],
    },
    {
      id: 'b4',
      group: 'basic',
      setup: [...DATA, 'INSERT INTO attendance VALUES (3, 3)'],
      query: STREAK,
      rows: [
        ['가온', '3'],
        ['다솜', '2'],
        ['나래', '1'],
      ],
    },
    { id: 'b5', group: 'basic', setup: DATA, query: 'SELECT DISTINCT total FROM attendance_rate', rows: [['3']] },
    {
      id: 'b6',
      group: 'basic',
      setup: [...DATA, 'INSERT INTO sessions VALUES (4, 4)', 'INSERT INTO attendance VALUES (1, 4)'],
      query: STREAK,
      rows: [
        ['가온', '4'],
        ['나래', '0'],
        ['다솜', '0'],
      ],
    },
    {
      id: 'e1',
      group: 'edge',
      setup: [...DATA, "INSERT INTO members VALUES (4, '라온')"],
      query: "SELECT name, attended, rate FROM attendance_rate WHERE name = '라온'",
      rows: [['라온', '0', '0']],
    },
    {
      id: 'e2',
      group: 'edge',
      setup: [...DATA, "INSERT INTO members VALUES (4, '라온')"],
      query: "SELECT name, streak FROM current_streak WHERE name = '라온'",
      rows: [['라온', '0']],
    },
    {
      id: 'e3',
      group: 'edge',
      setup: ["INSERT INTO members VALUES (1, '가온')"],
      query: RATE,
      rows: [['가온', '0', '0', null]],
    },
    {
      id: 'e4',
      group: 'edge',
      setup: ["INSERT INTO members VALUES (1, '가온')"],
      query: STREAK,
      rows: [['가온', '0']],
    },
    { id: 'f1', group: 'failure', setup: [...DATA, 'INSERT INTO attendance VALUES (1, 1)'], fails: true },
    { id: 'f2', group: 'failure', setup: [...DATA, 'INSERT INTO attendance VALUES (9, 1)'], fails: true },
    { id: 'f3', group: 'failure', setup: [...DATA, 'INSERT INTO members VALUES (5, NULL)'], fails: true },
  ],
  mutants: [
    {
      id: 'inner-join',
      desc: '한 번도 안 온 사람이 출석률에서 빠져요',
      find: 'LEFT JOIN attendance a',
      replace: 'JOIN attendance a',
    },
    { id: 'no-pk', desc: '같은 출석이 두 번 들어가요', find: ',\n  PRIMARY KEY (member_id, session_id)', replace: '' },
    { id: 'trunc', desc: '출석률을 반올림하지 않고 버려요 (67 → 66)', find: 'ROUND(100.0', replace: 'TRUNC(100.0' },
    {
      id: 'off-by-one',
      desc: '연속 출석을 하나 더 세요',
      find: 'WHERE s.week > COALESCE(',
      replace: 'WHERE s.week >= COALESCE(',
    },
    {
      id: 'no-fk',
      desc: '없는 사람의 출석이 들어가요',
      find: 'member_id INT NOT NULL REFERENCES members (id)',
      replace: 'member_id INT NOT NULL',
    },
  ],
}
