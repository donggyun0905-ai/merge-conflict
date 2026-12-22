import type { RefEntry } from './types'

/**
 * SQL (PostgreSQL), first batch: the 15 statements and clauses used every day. Examples run on a
 * fresh copy of the company database (members, signup_log, commute_reports).
 */
export const sqlEntries: RefEntry[] = [
  {
    id: 'sql-select',
    name: 'SELECT',
    summary: '테이블에서 데이터 꺼내 보기',
    syntax: ['SELECT 컬럼, 컬럼 FROM 테이블;', 'SELECT * FROM 테이블;'],
    body: '데이터를 읽기만 하는 문장이에요. 무엇을(컬럼) 어디서(FROM 테이블) 가져올지 적어요. `*` 는 모든 컬럼. 아무것도 바꾸지 않으니 운영 DB에서도 안심하고 써도 되지만, 행이 많은 테이블은 `LIMIT` 를 붙이는 습관을.',
    options: [
      ['*', '모든 컬럼'],
      ['AS 별명', '결과에 보일 컬럼 이름 바꾸기'],
      ['count(*)', '행 개수 (집계 함수 항목 참고)'],
    ],
    examples: [
      {
        title: '몇 명인지, 몇 명만 보기',
        steps: [
          { cmd: 'SELECT count(*) FROM members;', out: 'count\n120\n(1행)' },
          {
            cmd: 'SELECT id, name, grade FROM members LIMIT 3;',
            out: 'id | name | grade\n1 | 이지유 | BASIC\n2 | 박도윤 | BASIC\n3 | 최하린 | BASIC\n(3행)',
          },
        ],
      },
      {
        title: '계산한 값에 이름 붙이기',
        steps: [
          {
            cmd: "SELECT name, email AS 메일, grade = 'VIP' AS vip FROM members LIMIT 2;",
            out: 'name | 메일 | vip\n이지유 | user1@mail.example | false\n박도윤 | user2@mail.example | false\n(2행)',
          },
        ],
      },
    ],
    cautions: [
      '`SELECT *` 는 편하지만 코드에서는 필요한 컬럼만 적어요. 테이블에 컬럼이 늘어도 코드가 그대로예요.',
      '문장 끝의 `;` 는 "여기까지 한 문장" 이라는 표시예요.',
    ],
    chapters: ['sql-select'],
    seeAlso: ['sql-where', 'sql-order-by', 'sql-limit'],
    pattern: /\bSELECT\b/i,
  },
  {
    id: 'sql-where',
    name: 'WHERE',
    summary: '조건에 맞는 행만 고르기',
    syntax: ['SELECT … FROM 테이블 WHERE 조건;', 'WHERE a = 1 AND (b > 2 OR c IS NULL)'],
    body: '조건이 참인 행만 남겨요. UPDATE · DELETE 에도 똑같이 붙어서 "어떤 행을 바꿀지" 정해요. 글자는 작은따옴표 `\'…\'` 로 감싸요.',
    options: [
      ['= <> < > <= >=', '같다 · 다르다 · 크기 비교'],
      ['AND · OR · NOT', '조건 묶기 (헷갈리면 괄호)'],
      ['IN (a, b)', '여러 값 중 하나'],
      ['BETWEEN a AND b', 'a 이상 b 이하'],
      ['IS NULL', '값이 비어 있는지 (`= NULL` 은 안 돼요)'],
    ],
    examples: [
      {
        title: 'VIP 회원만',
        steps: [
          {
            cmd: "SELECT id, name FROM members WHERE grade = 'VIP' AND id <= 30;",
            out: 'id | name\n10 | 김주원\n20 | 김시우\n30 | 김예준\n(3행)',
          },
        ],
      },
      {
        title: '미세먼지가 나쁜 강남 제보',
        steps: [
          {
            cmd: "SELECT count(*) FROM commute_reports WHERE station = '강남' AND pm10 >= 150;",
            out: 'count\n5\n(1행)',
          },
          { cmd: "SELECT count(*) FROM commute_reports WHERE station IN ('판교', '잠실');", out: 'count\n120\n(1행)' },
        ],
      },
    ],
    cautions: [
      'UPDATE · DELETE 에서 WHERE 를 빼먹으면 테이블 전체가 바뀌어요. 같은 WHERE 로 먼저 SELECT 해 보고 실행하세요.',
      '`WHERE email = NULL` 은 항상 0행이에요. `IS NULL` 을 써요.',
    ],
    chapters: ['sql-select'],
    seeAlso: ['sql-like', 'sql-update', 'sql-delete'],
    pattern: /\bWHERE\b/i,
  },
  {
    id: 'sql-order-by',
    name: 'ORDER BY',
    summary: '결과를 정렬하기',
    syntax: ['SELECT … ORDER BY 컬럼 [ASC|DESC], 컬럼 …;'],
    body: '정렬하지 않은 SELECT 의 순서는 정해져 있지 않아요(오늘은 id 순이어도 내일은 아닐 수 있어요). 순서가 중요하면 꼭 ORDER BY. 기본은 작은 것부터(ASC).',
    options: [
      ['ASC', '작은 것 → 큰 것 (기본)'],
      ['DESC', '큰 것 → 작은 것'],
      ['컬럼, 컬럼', '앞이 같으면 다음 컬럼으로'],
      ['NULLS LAST', '빈 값을 맨 뒤로'],
    ],
    examples: [
      {
        title: '미세먼지가 가장 심했던 제보',
        steps: [
          {
            cmd: 'SELECT station, pm10, reported_at FROM commute_reports ORDER BY pm10 DESC, reported_at LIMIT 3;',
            out: 'station | pm10 | reported_at\n여의도 | 159 | 2026-11-12 05:00:00\n여의도 | 159 | 2026-11-29 17:00:00\n잠실 | 158 | 2026-11-05 14:00:00\n(3행)',
          },
        ],
      },
      {
        title: '가장 최근 가입자',
        steps: [
          {
            cmd: 'SELECT name, joined_at FROM members ORDER BY joined_at DESC LIMIT 2;',
            out: 'name | joined_at\n김민준 | 2025-08-23 09:00:00\n임수아 | 2025-08-18 09:00:00\n(2행)',
          },
        ],
      },
    ],
    cautions: ['`LIMIT` 는 정렬한 뒤에 잘라요. "상위 N개" 는 ORDER BY 와 LIMIT 를 같이.'],
    chapters: ['sql-select'],
    seeAlso: ['sql-limit', 'sql-select'],
    pattern: /\bORDER BY\b/i,
  },
  {
    id: 'sql-limit',
    name: 'LIMIT · OFFSET',
    summary: '앞에서 몇 행만, 몇 행 건너뛰고',
    syntax: ['SELECT … LIMIT 개수;', 'SELECT … ORDER BY … LIMIT 개수 OFFSET 건너뛸 개수;'],
    body: '결과가 많을 때 앞의 몇 행만 봐요. 처음 보는 테이블은 `SELECT * FROM 테이블 LIMIT 5` 로 생김새부터. OFFSET 은 페이지 넘기기(2페이지 = 앞의 10행 건너뛰기).',
    options: [
      ['LIMIT n', '최대 n행'],
      ['OFFSET n', '앞의 n행 건너뛰기'],
    ],
    examples: [
      {
        title: '한 페이지에 3명씩, 2페이지',
        steps: [
          {
            cmd: 'SELECT id, name FROM members ORDER BY id LIMIT 3 OFFSET 3;',
            out: 'id | name\n4 | 정지호\n5 | 강서윤\n6 | 조예준\n(3행)',
          },
        ],
      },
    ],
    cautions: ['ORDER BY 없이 LIMIT 만 쓰면 "아무" n행이에요. 페이지마다 겹치거나 빠질 수 있어요.'],
    chapters: ['sql-select'],
    seeAlso: ['sql-order-by'],
    pattern: /\bLIMIT\b/i,
  },
  {
    id: 'sql-distinct',
    name: 'DISTINCT',
    summary: '겹치는 값은 한 번만',
    syntax: ['SELECT DISTINCT 컬럼 FROM 테이블;', 'SELECT count(DISTINCT 컬럼) FROM 테이블;'],
    body: '같은 값이 여러 행에 있어도 한 번씩만 보여 줘요. "어떤 값들이 있나" 를 볼 때, 그리고 "몇 종류인가" 를 셀 때.',
    options: [['count(DISTINCT 컬럼)', '서로 다른 값의 개수']],
    examples: [
      {
        title: '어떤 역들이 있나, 제보한 회원은 몇 명',
        steps: [
          {
            cmd: 'SELECT DISTINCT station FROM commute_reports ORDER BY station;',
            out: 'station\n강남\n여의도\n잠실\n판교\n홍대입구\n(5행)',
          },
          {
            cmd: 'SELECT count(DISTINCT member_id) AS 제보한_회원 FROM commute_reports;',
            out: '제보한_회원\n120\n(1행)',
          },
        ],
      },
    ],
    cautions: ['여러 컬럼에 DISTINCT 를 쓰면 "컬럼 조합" 이 겹치지 않는 행이에요.'],
    chapters: ['sql-group'],
    seeAlso: ['sql-group-by', 'sql-aggregate'],
    pattern: /\bDISTINCT\b/i,
  },
  {
    id: 'sql-like',
    name: 'LIKE',
    summary: '글자 일부로 찾기',
    syntax: ["WHERE 컬럼 LIKE '패턴';", "WHERE 컬럼 ILIKE '패턴';"],
    body: '`%` 는 "아무 글자 0개 이상", `_` 는 "아무 글자 하나". 이메일 도메인, 이름 성씨처럼 일부만 알 때 써요. ILIKE 는 대소문자를 가리지 않아요(PostgreSQL).',
    options: [
      ['%', '아무 글자 0개 이상'],
      ['_', '아무 글자 정확히 하나'],
      ['ILIKE', '대소문자 무시'],
      ['NOT LIKE', '패턴에 맞지 않는 것'],
    ],
    examples: [
      {
        title: '김씨 회원, 메일이 user1로 시작하는 회원',
        steps: [
          { cmd: "SELECT count(*) FROM members WHERE name LIKE '김%';", out: 'count\n12\n(1행)' },
          {
            cmd: "SELECT id, email FROM members WHERE email LIKE 'user1_@%' ORDER BY id LIMIT 3;",
            out: 'id | email\n10 | user10@mail.example\n11 | user11@mail.example\n12 | user12@mail.example\n(3행)',
          },
        ],
      },
    ],
    cautions: ["`LIKE '%키워드%'` 는 인덱스를 못 타서 큰 테이블에서 느려요."],
    chapters: ['sql-select'],
    seeAlso: ['sql-where'],
    pattern: /\bI?LIKE\b/i,
  },
  {
    id: 'sql-aggregate',
    name: 'count · sum · avg · min · max',
    summary: '여러 행을 숫자 하나로 (집계 함수)',
    syntax: ['SELECT count(*), avg(컬럼), max(컬럼) FROM 테이블 [WHERE …];'],
    body: '행 여러 개를 모아 숫자 하나로 만들어요. GROUP BY 가 없으면 테이블(WHERE 로 고른 행) 전체가 한 묶음이에요. `round(값, 자리수)` 로 소수점을 정리해요.',
    options: [
      ['count(*)', '행 수'],
      ['count(컬럼)', 'NULL 이 아닌 값 수'],
      ['sum · avg', '합계 · 평균'],
      ['min · max', '가장 작은 · 큰 값'],
      ['round(x, n)', '소수점 n자리로 반올림'],
    ],
    examples: [
      {
        title: '미세먼지 제보 요약',
        steps: [
          {
            cmd: 'SELECT count(*) AS 제보, round(avg(pm10), 1) AS 평균, min(pm10) AS 최저, max(pm10) AS 최고 FROM commute_reports;',
            out: '제보 | 평균 | 최저 | 최고\n300 | 89.3 | 20 | 159\n(1행)',
          },
        ],
      },
    ],
    cautions: ['집계 함수와 보통 컬럼을 같이 SELECT 하려면 그 컬럼으로 GROUP BY 해야 해요.'],
    chapters: ['sql-group'],
    seeAlso: ['sql-group-by', 'sql-having'],
    pattern: /\b(count|sum|avg|min|max)\(/i,
  },
  {
    id: 'sql-group-by',
    name: 'GROUP BY',
    summary: '값이 같은 행끼리 묶어서 세기',
    syntax: ['SELECT 컬럼, count(*) FROM 테이블 GROUP BY 컬럼;'],
    body: '같은 값끼리 묶은 다음, 묶음마다 집계 함수를 계산해요. "등급별 회원 수", "역별 평균 미세먼지" 처럼 "~별" 이 나오면 GROUP BY.',
    options: [
      ['GROUP BY a, b', '두 컬럼 조합마다 한 묶음'],
      ['GROUP BY 1', 'SELECT 의 첫 번째 컬럼으로'],
    ],
    examples: [
      {
        title: '등급별 회원 수',
        steps: [
          {
            cmd: 'SELECT grade, count(*) FROM members GROUP BY grade ORDER BY grade;',
            out: 'grade | count\nBASIC | 108\nVIP | 12\n(2행)',
          },
        ],
      },
      {
        title: '역별 평균 미세먼지',
        steps: [
          {
            cmd: 'SELECT station, count(*) AS 제보, round(avg(pm10)) AS 평균 FROM commute_reports GROUP BY station ORDER BY 평균 DESC;',
            out: 'station | 제보 | 평균\n여의도 | 60 | 92\n판교 | 60 | 90\n잠실 | 60 | 89\n홍대입구 | 60 | 89\n강남 | 60 | 88\n(5행)',
          },
        ],
      },
    ],
    cautions: [
      'SELECT 에 적은 보통 컬럼은 모두 GROUP BY 에도 있어야 해요. 아니면 "must appear in the GROUP BY clause" 에러.',
    ],
    chapters: ['sql-group'],
    seeAlso: ['sql-having', 'sql-aggregate'],
    pattern: /\bGROUP BY\b/i,
  },
  {
    id: 'sql-having',
    name: 'HAVING',
    summary: '묶은 결과에 조건 걸기',
    syntax: ['SELECT … GROUP BY 컬럼 HAVING 집계 조건;'],
    body: 'WHERE 는 묶기 "전" 행을 고르고, HAVING 은 묶은 "뒤" 묶음을 골라요. "제보가 4건 이상인 회원" 처럼 count 같은 집계 결과로 거를 때 HAVING.',
    options: [],
    examples: [
      {
        title: '제보를 3번 한 회원',
        steps: [
          {
            cmd: 'SELECT member_id, count(*) AS 제보 FROM commute_reports GROUP BY member_id HAVING count(*) >= 3 ORDER BY member_id LIMIT 3;',
            out: 'member_id | 제보\n2 | 3\n5 | 3\n8 | 3\n(3행)',
          },
        ],
      },
      {
        title: '중복 가입 찾기 (같은 이메일이 2번 이상)',
        setup: ["INSERT INTO signup_log VALUES (7, '중복', 'user7@mail.example', now());"],
        steps: [
          {
            cmd: 'SELECT email, count(*) FROM signup_log GROUP BY email HAVING count(*) > 1;',
            out: 'email | count\nuser7@mail.example | 2\n(1행)',
          },
        ],
      },
    ],
    cautions: ['집계와 상관없는 조건은 WHERE 에 두는 편이 빨라요 (묶기 전에 줄이니까).'],
    chapters: ['sql-group'],
    seeAlso: ['sql-group-by', 'sql-where'],
    pattern: /\bHAVING\b/i,
  },
  {
    id: 'sql-join',
    name: 'JOIN',
    summary: '두 테이블을 이어서 보기',
    syntax: ['SELECT … FROM a JOIN b ON a.키 = b.키;', 'SELECT … FROM a LEFT JOIN b ON …;'],
    body: '제보(commute_reports)에는 회원 번호만 있어요. 이름이 필요하면 members 와 `member_id = id` 로 이어요. 테이블에 짧은 별명(r, m)을 붙이면 읽기 편해요.',
    options: [
      ['JOIN (INNER)', '양쪽에 짝이 있는 행만'],
      ['LEFT JOIN', '왼쪽은 전부, 짝이 없으면 오른쪽 값은 NULL'],
      ['ON', '무엇으로 짝지을지'],
    ],
    examples: [
      {
        title: '제보에 회원 이름 붙이기',
        steps: [
          {
            cmd: 'SELECT r.id, m.name, r.station, r.pm10 FROM commute_reports r JOIN members m ON m.id = r.member_id ORDER BY r.id LIMIT 3;',
            out: 'id | name | station | pm10\n1 | 정도윤 | 판교 | 57\n2 | 윤하린 | 여의도 | 94\n3 | 김지호 | 홍대입구 | 131\n(3행)',
          },
        ],
      },
      {
        title: '제보를 한 번도 안 한 회원 (LEFT JOIN)',
        setup: [
          "INSERT INTO members (id, name, email, joined_at) VALUES (121, '한지민', 'user121@mail.example', now());",
        ],
        steps: [
          {
            cmd: 'SELECT m.id, m.name, r.id AS report FROM members m LEFT JOIN commute_reports r ON r.member_id = m.id WHERE r.id IS NULL;',
            out: 'id | name | report\n121 | 한지민 | NULL\n(1행)',
          },
        ],
      },
    ],
    cautions: ['ON 을 빼먹거나 잘못 쓰면 행이 곱절로 불어나요 (모든 짝 조합). 결과 행 수가 예상과 맞는지 꼭 확인.'],
    chapters: ['sql-join'],
    seeAlso: ['sql-select', 'sql-group-by'],
    pattern: /\bJOIN\b/i,
  },
  {
    id: 'sql-insert',
    name: 'INSERT',
    summary: '행 추가하기',
    syntax: ['INSERT INTO 테이블 (컬럼, …) VALUES (값, …);', 'INSERT INTO 테이블 SELECT …;'],
    body: '새 행을 넣어요. 컬럼 이름을 적어 두면 테이블 컬럼 순서가 바뀌어도 안전해요. 다른 테이블에서 SELECT 한 결과를 통째로 넣을 수도 있어요(백업에서 되살리기).',
    options: [
      ['VALUES (…), (…)', '여러 행을 한 번에'],
      ['INSERT … SELECT', '조회 결과를 그대로 넣기'],
      ['RETURNING 컬럼', '넣은 행의 값 돌려받기 (id 등)'],
    ],
    examples: [
      {
        title: '회원 한 명 추가하고 확인',
        steps: [
          {
            cmd: "INSERT INTO members (id, name, email, joined_at) VALUES (121, '한지민', 'user121@mail.example', '2026-12-01 09:00');",
            out: '완료 · 1행 영향',
          },
          {
            cmd: 'SELECT id, name, grade FROM members WHERE id = 121;',
            out: 'id | name | grade\n121 | 한지민 | BASIC\n(1행)',
          },
        ],
      },
      {
        title: '같은 이메일은 못 넣어요 (UNIQUE)',
        steps: [
          {
            cmd: "INSERT INTO members (id, name, email, joined_at) VALUES (122, '중복', 'user1@mail.example', now());",
            out: 'ERROR: duplicate key value violates unique constraint "members_email_key"',
          },
        ],
      },
    ],
    cautions: ['적지 않은 컬럼은 DEFAULT 값(grade 는 BASIC)이 들어가요. NOT NULL 인데 기본값도 없으면 에러.'],
    chapters: ['sql-change', 'sql-restore'],
    seeAlso: ['sql-update', 'sql-transaction'],
    pattern: /\bINSERT\b/i,
  },
  {
    id: 'sql-update',
    danger:
      'WHERE 를 빼면 테이블 전체가 바뀌어요. 운영 DB 에서는 먼저 같은 조건으로 SELECT 해 보고, BEGIN 안에서 실행해요.',
    name: 'UPDATE',
    summary: '이미 있는 행의 값 바꾸기',
    syntax: ['UPDATE 테이블 SET 컬럼 = 값, … WHERE 조건;'],
    body: 'WHERE 에 맞는 행의 값을 바꿔요. 몇 행이 바뀌었는지 결과로 꼭 확인하세요. 예상과 다르면 트랜잭션 안에서 ROLLBACK.',
    options: [
      ['SET a = 1, b = 2', '여러 컬럼을 한 번에'],
      ['SET n = n + 1', '지금 값을 이용해서'],
      ['UPDATE … FROM 다른테이블', '다른 테이블 값으로 바꾸기'],
    ],
    examples: [
      {
        title: '한 명을 VIP 로',
        steps: [
          { cmd: "UPDATE members SET grade = 'VIP' WHERE id = 7;", out: '완료 · 1행 영향' },
          { cmd: "SELECT count(*) FROM members WHERE grade = 'VIP';", out: 'count\n13\n(1행)' },
        ],
      },
    ],
    cautions: [
      'WHERE 를 빼면 전체 행이 바뀌어요. 먼저 `SELECT count(*) … WHERE 같은조건` 으로 몇 행인지 보고 실행하세요.',
    ],
    chapters: ['sql-change', 'sql-update-from'],
    seeAlso: ['sql-where', 'sql-transaction'],
    pattern: /\bUPDATE\b/i,
  },
  {
    id: 'sql-delete',
    danger: 'WHERE 없는 DELETE, DROP TABLE 은 서비스를 바로 멈춰요. 지우기 전에 BEGIN, 지운 행 수 확인, 그다음 COMMIT.',
    name: 'DELETE',
    summary: '행 지우기',
    syntax: ['DELETE FROM 테이블 WHERE 조건;'],
    body: 'WHERE 에 맞는 행을 지워요. 지운 행은 백업이나 트랜잭션 없이는 되돌릴 수 없어요. 회사에서는 지우는 대신 상태 컬럼을 바꾸는(soft delete) 경우가 많아요.',
    options: [['RETURNING *', '지운 행을 보여 주기']],
    examples: [
      {
        title: '오래된 제보 지우기',
        steps: [
          { cmd: "DELETE FROM commute_reports WHERE reported_at < '2026-11-05';", out: '완료 · 29행 영향' },
          { cmd: 'SELECT count(*) FROM commute_reports;', out: 'count\n271\n(1행)' },
        ],
      },
    ],
    cautions: [
      '`DELETE FROM members;` 처럼 WHERE 가 없으면 전부 지워져요.',
      '실수에 대비해 `BEGIN;` 으로 시작해서 결과를 확인한 뒤 `COMMIT;`.',
    ],
    chapters: ['sql-change', 'sql-restore'],
    seeAlso: ['sql-transaction', 'sql-where'],
    pattern: /\bDELETE\b/i,
  },
  {
    id: 'sql-create-table',
    name: 'CREATE TABLE',
    summary: '새 테이블 만들기',
    syntax: ['CREATE TABLE 이름 (컬럼 타입 [제약], …);'],
    body: '컬럼마다 이름과 타입(integer, text, timestamp…)을 정해요. PRIMARY KEY 는 행을 구별하는 열쇠, NOT NULL 은 비워 둘 수 없음, DEFAULT 는 안 적었을 때 들어갈 값이에요.',
    options: [
      ['integer · bigint', '정수'],
      ['text', '글자 (길이 제한 없음)'],
      ['timestamp', '날짜 + 시각'],
      ['serial', '자동으로 1씩 늘어나는 번호'],
      ['PRIMARY KEY · NOT NULL · UNIQUE · DEFAULT', '제약'],
    ],
    examples: [
      {
        title: '알림 설정 테이블',
        steps: [
          {
            cmd: "CREATE TABLE alert_settings (member_id integer PRIMARY KEY, threshold integer NOT NULL DEFAULT 80, channel text NOT NULL DEFAULT 'push');",
            out: '완료 · 0행 영향',
          },
          { cmd: 'INSERT INTO alert_settings (member_id) VALUES (1);', out: '완료 · 1행 영향' },
          { cmd: 'SELECT * FROM alert_settings;', out: 'member_id | threshold | channel\n1 | 80 | push\n(1행)' },
        ],
      },
    ],
    cautions: ['운영 DB의 테이블 구조 변경은 마이그레이션 파일로 남기고 리뷰를 받아요. 콘솔에서 바로 만들지 않아요.'],
    chapters: ['sql-index'],
    seeAlso: ['sql-insert'],
    pattern: /\bCREATE TABLE\b/i,
  },
  {
    id: 'sql-transaction',
    name: 'BEGIN · COMMIT · ROLLBACK',
    summary: '여러 변경을 한 묶음으로, 실수하면 취소',
    syntax: ['BEGIN;', '… 바꾸는 문장들 …', 'COMMIT;   또는   ROLLBACK;'],
    body: 'BEGIN 부터 COMMIT 까지는 "전부 되거나 전부 안 되거나". 중간에 결과를 확인하고 이상하면 ROLLBACK 으로 BEGIN 전 상태로 돌아가요. 운영 DB에서 UPDATE · DELETE 할 때의 안전벨트.',
    options: [
      ['BEGIN', '묶음 시작'],
      ['COMMIT', '확정 (다른 사람에게도 보임)'],
      ['ROLLBACK', '취소 (BEGIN 전으로)'],
    ],
    examples: [
      {
        title: '실수로 전부 지웠다가 되돌리기',
        steps: [
          { cmd: 'BEGIN;', out: '완료 · 0행 영향' },
          { cmd: 'DELETE FROM members;', out: '완료 · 120행 영향' },
          { cmd: 'SELECT count(*) FROM members;', out: 'count\n0\n(1행)' },
          { cmd: 'ROLLBACK;', out: '완료 · 0행 영향' },
          { cmd: 'SELECT count(*) FROM members;', out: 'count\n120\n(1행)' },
        ],
      },
    ],
    cautions: [
      'BEGIN 해 놓고 COMMIT 도 ROLLBACK 도 안 하면, 바꾼 행이 잠긴 채로 남아 다른 요청이 기다려요.',
      'CREATE · DROP 도 PostgreSQL 에서는 트랜잭션 안에서 되돌릴 수 있어요.',
    ],
    chapters: ['sql-restore'],
    seeAlso: ['sql-delete', 'sql-update'],
    pattern: /\b(BEGIN|ROLLBACK|COMMIT)\b/i,
  },
  {
    id: 'sql-window',
    name: '윈도 함수 (OVER)',
    summary: '줄을 줄이지 않고 순위 · 이전 값 · 누적 붙이기',
    syntax: ['함수() OVER (PARTITION BY 묶음 ORDER BY 순서)', 'sum(x) OVER (ORDER BY 순서 ROWS UNBOUNDED PRECEDING)'],
    body: 'GROUP BY 는 묶음을 한 줄로 줄이지만 윈도 함수는 줄을 그대로 두고 옆에 값을 붙여요. "묶음마다 1등 한 줄"은 row_number() 를 붙인 뒤 바깥에서 1 만 남겨요.',
    options: [
      ['row_number()', '1 · 2 · 3 · 4 (같아도 번호가 다름)'],
      ['rank() · dense_rank()', '1 · 2 · 2 · 4 와 1 · 2 · 2 · 3'],
      ['lag(x) · lead(x)', '앞줄 · 뒷줄의 값'],
      ['ROWS 2 PRECEDING', '지금 줄까지 최근 3줄만'],
    ],
    examples: [
      {
        title: '역마다 미세먼지가 가장 높은 제보',
        steps: [
          {
            cmd: 'SELECT station, id, pm10 FROM (SELECT station, id, pm10, row_number() OVER (PARTITION BY station ORDER BY pm10 DESC, id) AS rn FROM commute_reports) t WHERE rn = 1 ORDER BY station;',
            out: 'station | id | pm10\n강남 | 15 | 155\n여의도 | 87 | 159\n잠실 | 34 | 158\n판교 | 121 | 157\n홍대입구 | 68 | 156\n(5행)',
          },
        ],
      },
      {
        title: '바로 앞 제보와 비교하기 (lag)',
        steps: [
          {
            cmd: 'SELECT id, pm10, pm10 - lag(pm10) OVER (ORDER BY id) AS diff FROM commute_reports ORDER BY id LIMIT 3;',
            out: 'id | pm10 | diff\n1 | 57 | NULL\n2 | 94 | 37\n3 | 131 | 37\n(3행)',
          },
        ],
      },
    ],
    cautions: [
      'WHERE 에는 윈도 함수를 쓸 수 없어요. WHERE 가 먼저 돌기 때문이에요. 감싸서 바깥에서 걸러요.',
      'ORDER BY 만 쓴 누적 합은 정렬 값이 같은 줄을 한꺼번에 더해요. 한 줄씩은 ROWS 를 적어요.',
    ],
    chapters: ['sql-window'],
    seeAlso: ['sql-group-by', 'sql-with'],
    pattern: /\bOVER\s*\(/i,
  },
  {
    id: 'sql-with',
    name: 'WITH (CTE)',
    summary: '중간 결과에 이름 붙이기, 재귀',
    syntax: ['WITH 이름 AS (SELECT …) SELECT … FROM 이름;', 'WITH RECURSIVE 이름 AS (시작 UNION ALL 다음) SELECT …;'],
    body: '긴 쿼리를 위에서 아래로 읽게 해요. 쉼표로 여러 단계를 이어 쓸 수 있고, 뒤 단계는 앞 단계를 표처럼 읽어요. 몇 번 되풀이할지 모르면 WITH RECURSIVE.',
    options: [
      ['RECURSIVE', '자기 결과를 다시 읽기 (조직도 · 날짜 만들기)'],
      ['AS MATERIALIZED', '따로 계산해 두라고 시키기'],
    ],
    examples: [
      {
        title: '평균보다 공기가 나쁜 역',
        steps: [
          {
            cmd: 'WITH s AS (SELECT station, avg(pm10) AS a FROM commute_reports GROUP BY station) SELECT station, round(a, 1) AS pm10 FROM s WHERE a > (SELECT avg(a) FROM s) ORDER BY a DESC;',
            out: 'station | pm10\n여의도 | 91.5\n판교 | 89.5\n(2행)',
          },
        ],
      },
      {
        title: '재귀로 1 부터 4 까지 만들기',
        steps: [
          {
            cmd: 'WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 4) SELECT i FROM n;',
            out: 'i\n1\n2\n3\n4\n(4행)',
          },
        ],
      },
    ],
    cautions: ['재귀에는 멈추는 조건이 꼭 있어야 해요. 없으면 끝나지 않아요.'],
    chapters: ['sql-cte'],
    seeAlso: ['sql-select', 'sql-window'],
    pattern: /\bWITH\s+(RECURSIVE\s+)?\w+\s+AS\b/i,
  },
  {
    id: 'sql-for-update',
    name: 'SELECT … FOR UPDATE',
    summary: '읽는 순간부터 줄을 잠그기',
    syntax: ['BEGIN; SELECT … WHERE … FOR UPDATE; UPDATE …; COMMIT;', 'SELECT … LIMIT 1 FOR UPDATE SKIP LOCKED;'],
    body: '읽고 판단한 뒤 고칠 때, 그 사이 남이 고치지 못하게 잠가요. 다른 트랜잭션의 FOR UPDATE · UPDATE 는 COMMIT 이나 ROLLBACK 할 때까지 기다려요.',
    options: [
      ['SKIP LOCKED', '남이 잠근 줄은 건너뛰기 (작업 대기열)'],
      ['NOWAIT', '기다리지 않고 바로 오류'],
    ],
    examples: [
      {
        title: '회원 한 줄을 잠그고 고치기',
        steps: [
          { cmd: 'BEGIN;', out: '완료 · 0행 영향' },
          { cmd: 'SELECT id, grade FROM members WHERE id = 3 FOR UPDATE;', out: 'id | grade\n3 | BASIC\n(1행)' },
          { cmd: "UPDATE members SET grade = 'VIP' WHERE id = 3;", out: '완료 · 1행 영향' },
          { cmd: 'COMMIT;', out: '완료 · 0행 영향' },
        ],
      },
    ],
    cautions: [
      '여러 줄을 잠글 때는 늘 같은 순서로 (번호가 작은 것부터). 순서가 다르면 서로 기다리는 교착이 나요.',
      '잠근 채로 외부 API 를 부르거나 자리를 비우지 않아요.',
    ],
    chapters: ['sql-locks', 'sql-isolation'],
    seeAlso: ['sql-transaction', 'sql-update'],
    pattern: /\bFOR UPDATE\b/i,
  },
]
