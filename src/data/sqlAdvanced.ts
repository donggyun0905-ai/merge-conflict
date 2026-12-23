import type { Book } from './textbook'

/**
 * SQL 심화: what comes after JOIN and one index. The plans and results shown were taken from
 * PostgreSQL itself (the plans from a copy with 50,000 members and 200,000 reports).
 */
export const sqlAdvancedBook: Book = {
  id: 'sql-advanced',
  title: 'SQL 심화',
  subtitle: '미들부터: 분석 쿼리 · 실행 계획 · 동시성',
  skill: 'sql',
  chapters: [
    {
      id: 'sql-window',
      title: '윈도 함수: 줄을 줄이지 않고 계산하기',
      blocks: [
        { video: 'sql-window' },
        {
          p: '`GROUP BY` 는 여러 줄을 **한 줄로 합쳐요**. 그래서 "역마다 최고치"는 알아도 "그게 어느 제보였는지"는 사라져요. **윈도 함수**는 줄을 그대로 두고, 옆 칸에 순위 · 이전 값 · 누적 합을 붙여요.',
        },
        { anim: 'sql-window' },
        {
          code: '-- 역마다 미세먼지가 가장 높은 제보 하나씩\nSELECT station, id, pm10\nFROM (\n  SELECT station, id, pm10,\n         row_number() OVER (PARTITION BY station ORDER BY pm10 DESC, id) AS rn\n  FROM commute_reports\n) t\nWHERE rn = 1;',
        },
        {
          table: [
            ['`PARTITION BY station`', '어디까지가 한 묶음인가 (없으면 표 전체)'],
            ['`ORDER BY pm10 DESC`', '묶음 안에서 어떤 순서로 보나'],
            ['`row_number()`', '1 · 2 · 3 · 4: 같은 값이어도 번호가 달라요'],
            ['`rank()`', '1 · 2 · 2 · 4: 같은 값은 같은 등수, 다음 등수를 건너뛰어요'],
            ['`dense_rank()`', '1 · 2 · 2 · 3: 건너뛰지 않아요'],
            ['`lag(x)` · `lead(x)`', '묶음 안에서 바로 앞줄 · 뒷줄의 값'],
            ['`sum(x) OVER (… ORDER BY …)`', '처음부터 지금 줄까지 누적'],
          ],
        },
        {
          p: '**왜 `WHERE rn = 1` 을 바깥에 쓰나요?** `WHERE` 는 윈도 함수보다 **먼저** 돌아요. 아직 번호가 없으니 안쪽에 쓰면 `window functions are not allowed in WHERE` 오류가 나요. 번호를 붙인 결과를 한 번 감싸고 바깥에서 걸러요.',
        },
        {
          p: '**다른 방법과 비교:** 최고치만 필요하면 `GROUP BY` + `max()` 가 제일 짧아요. 그 줄의 다른 열도 필요하면 윈도 함수예요. `max()` 결과를 원래 표에 다시 `JOIN` 해도 되지만, 표를 두 번 읽고 최고치가 같은 줄이 둘이면 두 줄이 나와요.',
        },
        {
          code: '-- 누적 합: 같은 날이 여러 줄이면 ROWS 를 적어요\nsum(amount) OVER (ORDER BY day)                           -- 같은 날끼리 한꺼번에 더해져요\nsum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING)   -- 한 줄씩\navg(amount) OVER (ORDER BY day ROWS 2 PRECEDING)          -- 지금 줄까지 최근 3줄 평균',
        },
        {
          warn: '`ORDER BY` 만 쓴 누적 합은 **정렬 값이 같은 줄을 한 덩어리**로 더해요 (기본 범위가 `RANGE`). 80 이 두 줄이면 둘 다 160 이 나와요. 한 줄씩 쌓으려면 `ROWS` 를 적거나 `id` 까지 정렬해요.',
        },
        {
          tip: '연습: 문제 은행 SQL 의 "역마다 가장 비싼 이용", "어제보다 얼마나 늘었나", "며칠 연속 출근했나" 를 풀어 보세요.',
        },
      ],
      check: {
        question: '점수가 90 · 80 · 80 · 70 이다. `dense_rank() OVER (ORDER BY 점수 DESC)` 의 결과는?',
        choices: ['1 · 2 · 3 · 4', '1 · 2 · 2 · 4', '1 · 2 · 2 · 3', '4 · 3 · 3 · 1'],
        answer: 2,
        explain:
          'dense_rank 는 같은 값에 같은 등수를 주고 다음 등수를 건너뛰지 않아요. 1 · 2 · 2 · 4 는 rank, 1 · 2 · 3 · 4 는 row_number 예요.',
      },
    },
    {
      id: 'sql-cte',
      title: 'WITH 절: 긴 쿼리를 단계로 나누기',
      blocks: [
        { video: 'sql-cte' },
        {
          p: '서브쿼리를 세 겹 쌓으면 **안쪽부터 거꾸로** 읽어야 해요. `WITH 이름 AS (…)` 는 중간 결과에 이름을 붙여서 위에서 아래로 읽게 해요. **CTE** (common table expression) 라고 불러요.',
        },
        { anim: 'sql-cte' },
        {
          code: '-- 하루 평균이 전체 평균보다 나쁜 날\nWITH daily AS (\n  SELECT reported_at::date AS day, avg(pm10) AS pm10\n  FROM commute_reports\n  GROUP BY day\n),\noverall AS (\n  SELECT avg(pm10) AS pm10 FROM daily\n)\nSELECT d.day, round(d.pm10, 1) AS pm10\nFROM daily d CROSS JOIN overall o\nWHERE d.pm10 > o.pm10\nORDER BY d.day;',
        },
        {
          table: [
            ['서브쿼리', '한 번만 쓰고 짧을 때'],
            ['`WITH`', '단계가 둘 이상이거나 같은 중간 결과를 두 번 쓸 때'],
            ['뷰 (`CREATE VIEW`)', '여러 사람이 계속 같은 정의를 쓸 때'],
            ['임시 표 (`CREATE TEMP TABLE`)', '중간 결과가 크고 여러 쿼리가 쓸 때. 인덱스도 만들 수 있어요'],
          ],
        },
        {
          p: '**빨라지나요?** `WITH` 는 읽기 좋게 하는 도구예요. PostgreSQL 12 부터 한 번만 쓴 CTE 는 본문에 합쳐서 계획을 세우니 서브쿼리와 속도가 거의 같아요. 두 번 이상 쓰면 한 번 계산해서 다시 써요. `AS MATERIALIZED` · `AS NOT MATERIALIZED` 로 직접 고를 수도 있어요.',
        },
        {
          p: '**`WITH RECURSIVE`** 는 자기 결과를 다시 읽어요. 조직도, 댓글의 답글, 빈 날짜 만들기처럼 **몇 단계인지 미리 모르는 것**에 써요. 시작 줄, `UNION ALL`, 다음 줄을 만드는 규칙 순서예요.',
        },
        {
          code: "-- 제보가 없는 날도 0 으로 나오게\nWITH RECURSIVE days AS (\n  SELECT date '2026-11-01' AS day          -- 시작\n  UNION ALL\n  SELECT day + 1 FROM days                 -- 하루씩 더하기\n  WHERE day < date '2026-11-07'            -- 멈추는 조건\n)\nSELECT d.day, count(r.id) AS reports\nFROM days d\nLEFT JOIN commute_reports r ON r.reported_at::date = d.day\nGROUP BY d.day\nORDER BY d.day;",
        },
        {
          warn: '재귀에는 **멈추는 조건**이 꼭 있어야 해요. 조직도에서 서로가 서로의 상사로 잘못 들어가 있으면 끝나지 않아요. 단계 번호를 같이 세서 `WHERE depth < 20` 처럼 막아 두면 안전해요.',
        },
      ],
      check: {
        question: '조직도에서 한 사람의 부하, 부하의 부하까지 몇 단계인지 모르고 모두 찾으려면?',
        choices: ['`JOIN` 을 두 번 쓴다', '`WITH RECURSIVE`', '`GROUP BY manager_id`', '`ORDER BY manager_id`'],
        answer: 1,
        explain:
          'JOIN 두 번이면 두 단계까지만 찾아요. 단계 수를 모르면 자기 결과를 다시 읽는 WITH RECURSIVE 가 맞아요.',
      },
    },
    {
      id: 'sql-plan',
      title: '실행 계획 읽기: 조인 방식 세 가지',
      blocks: [
        { video: 'sql-plan' },
        {
          p: '같은 `JOIN` 도 DB 는 세 가지 방식 중 하나로 실행해요. SQL 에는 **무엇**을 원하는지만 쓰고, **어떻게** 할지는 DB 가 표의 크기 · 인덱스 · 통계를 보고 골라요. 어떻게 골랐는지 보여 주는 것이 `EXPLAIN` 이에요.',
        },
        { anim: 'sql-plan' },
        {
          table: [
            ['Nested Loop', '한쪽 줄마다 다른 쪽을 찾아가요. **한쪽이 몇 줄뿐이고 다른 쪽에 인덱스가 있을 때** 빨라요'],
            ['Hash Join', '작은 쪽으로 해시 표를 만들고 큰 쪽을 한 번 훑어요. **큰 표끼리 `=` 로 이을 때**'],
            [
              'Merge Join',
              '양쪽을 같은 순서로 놓고 지퍼처럼 맞춰요. **이미 정렬돼 있거나 (인덱스) 결과도 정렬해야 할 때**',
            ],
          ],
        },
        {
          code: '-- 회원 5만 명, 제보 20만 건. 회원 한 명만 볼 때\nNested Loop  (cost=4.74..28.22 rows=4)\n  ->  Index Scan using members_pkey on members m\n  ->  Bitmap Heap Scan on commute_reports r\n        Recheck Cond: (member_id = 10)\n\n-- 전부 이을 때: 같은 JOIN 인데 방식이 바뀌어요\nHash Join  (cost=1439.00..5435.04 rows=200000)\n  Hash Cond: (r.member_id = m.id)\n  ->  Seq Scan on commute_reports r\n  ->  Hash\n        ->  Seq Scan on members m',
        },
        {
          list: [
            '**안쪽 (가장 들여 쓴 줄) 부터** 읽어요. 안쪽 결과가 바깥으로 올라가요.',
            '`cost` 는 시간이 아니라 DB 의 **예상 비용**이에요. 뒤 숫자가 끝까지 드는 비용이에요.',
            '`EXPLAIN ANALYZE` 는 **진짜로 실행**하고 실제 시간 · 줄 수를 같이 보여 줘요.',
            '예상 `rows` 와 실제 `rows` 가 크게 다르면 통계가 낡은 거예요. `ANALYZE 표` 로 새로 모아요.',
          ],
          ordered: true,
        },
        {
          p: '**왜 틀린 예상이 느린 쿼리가 되나요?** DB 가 "4줄이겠지" 하고 Nested Loop 를 골랐는데 실제로 40만 줄이면, 인덱스를 40만 번 찾아가요. 힌트로 방식을 강제하기 전에 **예상 줄 수가 왜 틀렸는지** 먼저 봐요.',
        },
        {
          warn: '`EXPLAIN ANALYZE` 는 쿼리를 정말 실행해요. `UPDATE` · `DELETE` 를 볼 때는 `BEGIN` 과 `ROLLBACK` 으로 감싸요.',
        },
        {
          tip: 'Seq Scan 이 늘 나쁜 건 아니에요. 표의 많은 부분을 읽어야 하면 인덱스로 왔다 갔다 하는 것보다 처음부터 훑는 게 빨라요.',
        },
      ],
      check: {
        question: '회원 5만 줄과 제보 20만 줄을 `member_id = id` 로 전부 잇는다. DB 가 고를 만한 방식과 이유는?',
        choices: [
          'Nested Loop: 줄마다 인덱스를 찾아가니까',
          'Hash Join: 작은 쪽으로 해시 표를 만들면 양쪽을 한 번씩만 읽으니까',
          'Index Scan: 조인은 늘 인덱스로 하니까',
          'Seq Scan: 조인 방식의 하나니까',
        ],
        answer: 1,
        explain:
          '전부 이을 때 줄마다 찾아가면 20만 번이에요. 해시 표를 한 번 만들면 양쪽을 한 번씩 읽고 끝나요. Seq Scan 은 표를 읽는 방식이지 조인 방식이 아니에요.',
      },
    },
    {
      id: 'sql-isolation',
      title: '격리 수준: 동시에 일할 때 무엇이 보이나',
      blocks: [
        { video: 'sql-isolation' },
        {
          p: '트랜잭션 둘이 동시에 돌면, 한쪽이 바꾼 것이 다른 쪽에 **언제 보이는지** 정해야 해요. 그 약속이 **격리 수준**이에요. 엄격할수록 이상한 일이 줄지만, 기다리거나 다시 해야 하는 일이 늘어요.',
        },
        { anim: 'sql-isolation' },
        {
          table: [
            ['더티 리드', '남이 아직 확정하지 않은 값을 읽어요'],
            ['반복 불가능한 읽기', '같은 줄을 두 번 읽었는데 값이 달라요'],
            ['팬텀 리드', '같은 조건으로 두 번 셌는데 줄 수가 달라요'],
            ['갱신 손실', '둘이 같은 값을 읽고 각자 써서, 한쪽이 바꾼 것이 사라져요'],
          ],
        },
        {
          table: [
            ['`READ COMMITTED`', '확정된 것만, **문장마다** 새로 봐요. PostgreSQL 의 기본'],
            ['`REPEATABLE READ`', '트랜잭션이 **처음 본 순간의 사진**을 끝까지 봐요. MySQL (InnoDB) 의 기본'],
            ['`SERIALIZABLE`', '하나씩 차례로 돌린 것과 같은 결과만 허락해요. 아니면 한쪽을 실패시켜요'],
          ],
        },
        {
          p: '**어떻게 사진을 보나요?** PostgreSQL 은 줄을 고칠 때 덮어쓰지 않고 **새 판을 하나 더** 만들어요 (MVCC). 읽는 쪽은 자기 시점의 판을 보니까, 읽기와 쓰기가 서로 기다리지 않아요. 아무도 안 보는 옛 판은 `VACUUM` 이 치워요.',
        },
        {
          code: '-- 갱신 손실: 앱이 읽고, 계산해서, 쓰면 둘이 겹칠 때 하나가 사라져요\nSELECT stock FROM items WHERE id = 1;          -- 둘 다 10 을 읽음\nUPDATE items SET stock = 9 WHERE id = 1;       -- 둘 다 9 를 씀. 두 개 팔았는데 9\n\n-- 고치기 1: 계산을 DB 에 맡기기 (가장 간단)\nUPDATE items SET stock = stock - 1 WHERE id = 1 AND stock > 0;\n\n-- 고치기 2: 사진을 고정하고, 부딪히면 다시 하기\nBEGIN ISOLATION LEVEL REPEATABLE READ;\n-- … 읽고 쓰기 …\nCOMMIT;',
        },
        {
          warn: '`REPEATABLE READ` 이상에서는 `could not serialize access due to concurrent update` 로 실패할 수 있어요. 고장이 아니라 약속대로 막은 거예요. **앱이 트랜잭션을 처음부터 다시** 해야 해요.',
        },
        {
          p: '**무엇을 고르나요?** 대부분은 기본값에 원자적 `UPDATE` 면 충분해요. 한 리포트 안에서 여러 표의 숫자가 맞아야 하면 `REPEATABLE READ`, 여러 줄을 보고 판단하는 규칙 (당직자가 한 명은 남아야 한다) 이면 `SERIALIZABLE` 이나 잠금을 써요.',
        },
      ],
      check: {
        question:
          '정산 리포트가 `READ COMMITTED` 트랜잭션에서 합계와 명세를 차례로 읽는데, 그 사이 주문이 확정돼 숫자가 안 맞는다. 알맞은 해결은?',
        choices: [
          '두 쿼리 사이에 1초 기다린다',
          '`REPEATABLE READ` 로 시작해 두 쿼리가 같은 시점을 보게 한다',
          '합계 쿼리를 두 번 돌린다',
          '인덱스를 만든다',
        ],
        answer: 1,
        explain:
          'READ COMMITTED 는 문장마다 새로 봐요. REPEATABLE READ 는 처음 본 순간의 사진을 끝까지 보니까 합계와 명세가 맞아요.',
      },
    },
    {
      id: 'sql-locks',
      title: '잠금과 교착: FOR UPDATE · SKIP LOCKED',
      blocks: [
        { video: 'sql-locks' },
        {
          p: '`UPDATE` · `DELETE` 는 고치는 줄을 **잠가요**. 다른 트랜잭션이 같은 줄을 고치려면 앞사람이 `COMMIT` 이나 `ROLLBACK` 할 때까지 기다려요. 보통의 `SELECT` 는 기다리지 않아요.',
        },
        {
          code: '-- 읽는 순간부터 잠그기: 읽고 판단한 뒤 고칠 때\nBEGIN;\nSELECT stock FROM items WHERE id = 1 FOR UPDATE;   -- 다른 사람은 여기서 기다려요\nUPDATE items SET stock = stock - 1 WHERE id = 1;\nCOMMIT;',
        },
        { anim: 'sql-locks' },
        {
          p: '**교착 (deadlock)** 은 둘이 서로 상대의 줄을 기다려서 영원히 못 끝나는 상태예요. PostgreSQL 은 기다린 지 1초가 지나면 (`deadlock_timeout`) 확인해서 한쪽을 `deadlock detected` 오류로 취소해요. 취소된 쪽은 다시 하면 돼요.',
        },
        {
          list: [
            '**잠그는 순서를 똑같이** 맞춰요. 송금이면 늘 번호가 작은 계좌부터. 가장 확실한 예방이에요.',
            '트랜잭션을 **짧게** 해요. 잠근 채로 외부 API 를 부르지 않아요.',
            "오래 기다리지 않게 `SET lock_timeout = '3s'` 를 걸어요.",
            '그래도 날 수 있으니 앱에 **다시 하기**를 넣어요.',
          ],
          ordered: true,
        },
        {
          p: '**비관적 잠금과 낙관적 잠금:** 자주 부딪히면 `FOR UPDATE` 로 먼저 잠가요 (비관적). 드물게 부딪히면 잠그지 않고 `version` 열을 확인하며 고쳐요 (낙관적). `UPDATE … WHERE id = 1 AND version = 7` 이 0행이면 그사이 누가 고친 것이니 다시 읽어요.',
        },
        {
          code: "-- 표를 작업 대기열로: 워커 여러 개가 서로 다른 일을 집어 가요\nBEGIN;\nSELECT id FROM jobs\nWHERE status = 'ready'\nORDER BY id\nLIMIT 1\nFOR UPDATE SKIP LOCKED;     -- 남이 잡은 줄은 건너뛰기\n-- … 일하고 status = 'done' …\nCOMMIT;",
        },
        {
          warn: "`BEGIN` 만 하고 자리를 비우면 잠근 줄이 그대로 남아요. 누가 막고 있는지는 `pg_stat_activity` 에서 `state = 'idle in transaction'` 인 세션을 찾아요.",
        },
        {
          tip: '이 게임의 DB 는 접속이 하나라서 두 사람이 부딪히는 장면은 그림으로만 봐요. `FOR UPDATE` 같은 문장은 DB 클라이언트에서 직접 쳐 볼 수 있어요.',
        },
      ],
      check: {
        question:
          'A 는 1번 → 2번 계좌, B 는 2번 → 1번 계좌 순서로 잠근다. 가끔 `deadlock detected` 가 난다. 근본적인 예방은?',
        choices: [
          'deadlock_timeout 을 1분으로 늘린다',
          '둘 다 번호가 작은 계좌부터 잠그게 순서를 맞춘다',
          '트랜잭션을 쓰지 않는다',
          '계좌 표에 인덱스를 더한다',
        ],
        answer: 1,
        explain:
          '순서가 같으면 뒤에 온 쪽이 첫 줄에서 기다릴 뿐, 서로를 기다리는 고리가 생기지 않아요. 시간을 늘리면 더 오래 멈춰 있을 뿐이에요.',
      },
    },
    {
      id: 'sql-normalize',
      title: '정규화와 반정규화',
      blocks: [
        { video: 'sql-normalize' },
        {
          p: '**정규화**는 한 사실을 **한 곳에만** 적는 거예요. 주문 줄마다 상품 이름과 고객 주소를 적어 두면, 주소가 바뀔 때 수백 줄을 고쳐야 하고 하나라도 빠뜨리면 서로 다른 주소가 남아요.',
        },
        { anim: 'sql-normalize' },
        {
          table: [
            ['1NF', '한 칸에 값 하나. `"우산, 텀블러"` 처럼 여러 개를 넣지 않아요'],
            [
              '2NF',
              '키가 두 열이면, **키 전체**로 정해지는 것만. (주문, 상품) 표에 상품 이름은 상품만으로 정해지니 떼어 내요',
            ],
            ['3NF', '키가 아닌 열이 **다른 열을 정하지** 않게. 주문 표의 고객 주소는 고객이 정하니 고객 표로'],
          ],
        },
        {
          p: '외우는 말: 모든 열은 **키에 대해서만, 키 전체에 대해서, 키 말고는 아무것도 아닌 것**에 대해 말해야 해요. 실무의 서비스 DB 는 보통 3NF 까지 나눠요.',
        },
        {
          p: '**반정규화**는 일부러 겹쳐 적는 거예요. 매번 표 다섯 개를 이어야 하는 화면이라면 합계나 이름을 미리 적어 둬요. 읽기는 빨라지지만, **원본이 바뀔 때 같이 고칠 책임**이 생겨요.',
        },
        {
          table: [
            ['서비스 DB (쓰기가 많음)', '정규화. 고칠 곳이 한 곳이라 안전해요'],
            ['분석 DW (읽기가 많음)', '스타 스키마처럼 넓게. 밤마다 다시 만드니 어긋날 걱정이 적어요'],
            ['서비스인데 읽기가 느림', '인덱스 → 캐시 → 구체화된 뷰 → 반정규화 순서로 생각해요'],
          ],
        },
        {
          warn: '주문 당시 **가격**은 겹쳐 적은 게 아니에요. 상품 가격은 나중에 바뀌지만 "그때 얼마에 팔았나" 는 다른 사실이에요. 주문 줄에 꼭 남겨요.',
        },
      ],
      check: {
        question: '주문 상세 표 (주문 번호, 상품 번호, 상품 이름, 수량, 판매 가격) 에서 상품 표로 옮길 열은?',
        choices: ['수량', '상품 이름', '판매 가격', '주문 번호'],
        answer: 1,
        explain:
          '상품 이름은 상품 번호만으로 정해져요 (2NF). 수량은 주문과 상품이 함께 정하고, 판매 가격은 "그때의 가격" 이라 주문에 남겨야 해요.',
      },
    },
  ],
}
