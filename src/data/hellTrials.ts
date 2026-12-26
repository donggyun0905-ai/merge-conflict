import { balance } from '../config/balance'
import type { CoworkerId } from './bond'
import type { SceneDef, SceneStep } from '../game/scene'
import type { CutsceneEntry } from './cutscenes/index'
import type { StackId } from './stacks'

/**
 * 염라현의 재판 (지옥회사, game/trial.ts): three pieces of code are called up, each with its owner's plea.
 * The player says guilty or not; the ruling says why. About half are innocent, and look bad on purpose.
 * SQL ones carry a `proof`: the table, and a query that is surely right (the test runs both).
 */
export interface TrialCase {
  id: string
  who: CoworkerId
  title: string
  stack: StackId
  /** What the code was meant to do. */
  meant: string
  code: string
  plea: string
  guilty: boolean
  because: string
  proof?: { setup: string; right: string }
}

const people = `CREATE TABLE trial_people (id integer, name text, team text, boss_id integer);
INSERT INTO trial_people VALUES (1, '강하린', '용암', NULL), (2, '남도윤', '서리', 1), (3, '류세아', NULL, 1), (4, '문지호', '서리', 2);`
const orders = `CREATE TABLE trial_orders (id integer, person_id integer, amount integer, status text, at timestamp);
INSERT INTO trial_orders VALUES (1, 1, 100, 'paid', '2026-09-01 10:00'), (2, 1, 50, 'refund', '2026-09-02 11:00'),
  (3, 2, 70, 'paid', '2026-09-30 23:30'), (4, 4, NULL, 'paid', '2026-10-01 00:00'), (5, 2, 30, 'paid', '2026-09-15 09:00');`

export const trialCases: TrialCase[] = [
  {
    id: 'or-and',
    who: 'park',
    title: '괄호 없는 조건',
    stack: 'sql',
    meant: '강하린 (1) 이나 남도윤 (2) 의 결제된 주문만',
    code: "SELECT id FROM trial_orders\nWHERE person_id = 1 OR person_id = 2\n  AND status = 'paid'\nORDER BY id;",
    plea: '그거 제 허물 아닌데요. 읽히는 대로 도는 건데, 어디가 문제죠?',
    guilty: true,
    because:
      'AND 가 OR 보다 먼저 묶인다. 1번의 환불까지 들어왔다. (person_id = 1 OR person_id = 2) 처럼 괄호가 있어야 했다.',
    proof: {
      setup: orders,
      right: "SELECT id FROM trial_orders WHERE person_id IN (1, 2) AND status = 'paid' ORDER BY id;",
    },
  },
  {
    id: 'count-col',
    who: 'haneul',
    title: '세지 않은 한 건',
    stack: 'sql',
    meant: '모든 주문의 수',
    code: 'SELECT count(amount) FROM trial_orders;',
    plea: '주문을 셌는데 하나 모자란대요. 저 말고 주문이 이상한 거 아닐까요? 다들 그러던데.',
    guilty: true,
    because: 'count(칸) 은 그 칸이 빈 줄을 세지 않는다. 금액이 비어 있는 주문이 빠졌다. 줄을 셀 때는 count(*) 다.',
    proof: { setup: orders, right: 'SELECT count(*) FROM trial_orders;' },
  },
  {
    id: 'self-join',
    who: 'sungho',
    title: '자기와 결혼한 표',
    stack: 'sql',
    meant: '모든 사람과 그 상사의 이름 (상사가 없으면 빈 칸)',
    code: 'SELECT p.name, b.name AS boss\nFROM trial_people p\nLEFT JOIN trial_people b ON b.id = p.boss_id\nORDER BY p.id;',
    plea: '같은 표를 두 번 썼다고 끌려왔어요. 우리 때는 왕도 자기 누이와… 아니, 아무튼 죄가 아니라고.',
    guilty: false,
    because: '한 표를 별명 둘로 불러 붙이는 것은 바른 방법이다. LEFT JOIN 이라 상사 없는 사람도 남았다.',
    proof: {
      setup: people,
      right: 'SELECT name, (SELECT x.name FROM trial_people x WHERE x.id = p.boss_id) FROM trial_people p ORDER BY id;',
    },
  },
  {
    id: 'not-equal-null',
    who: 'seojun',
    title: '팀이 없는 사람',
    stack: 'sql',
    meant: "'서리' 팀이 아닌 모든 사람",
    code: "SELECT name FROM trial_people\nWHERE team <> '서리'\nORDER BY id;",
    plea: '서리팀만 뺐어요. 근데 류세아 님도 없어졌어요. 저 그분 지운 적 없어요! 정말이에요!',
    guilty: true,
    because:
      "빈 칸 (NULL) 은 '서리' 와 다르다고도 하지 않는다. 팀이 없는 사람이 함께 빠졌다. IS DISTINCT FROM 을 썼어야 한다.",
    proof: { setup: people, right: "SELECT name FROM trial_people WHERE team IS DISTINCT FROM '서리' ORDER BY id;" },
  },
  {
    id: 'half-open',
    who: 'eunbi',
    title: '10월이 끼어든 것처럼 보이는 9월',
    stack: 'sql',
    meant: '9월 주문의 금액 합계',
    code: "SELECT sum(amount) FROM trial_orders\nWHERE at >= '2026-09-01'\n  AND at < '2026-10-01';",
    plea: '10월 1일이 적혀 있다고 고발하셨더군요. 계약서는 끝까지 읽으셔야 한답니다. 부등호까지요.',
    guilty: false,
    because:
      '10월 1일보다 "앞" 이니 10월은 들어오지 않고, 30일 밤 11시 30분은 들어온다. 날짜를 자르는 가장 안전한 꼴이다.',
    proof: {
      setup: orders,
      right: "SELECT sum(amount) FROM trial_orders WHERE date_trunc('month', at) = '2026-09-01';",
    },
  },
  {
    id: 'where-window',
    who: 'jiyoon',
    title: '줄어든 뒤에 매긴 순위',
    stack: 'sql',
    meant: '모든 주문 가운데 금액 순위를 매기고, 그중 결제된 것만',
    code: "SELECT id, rank() OVER (ORDER BY amount DESC NULLS LAST) AS place\nFROM trial_orders\nWHERE status = 'paid'\nORDER BY id;",
    plea: 'ㅇㅇ 순위 매김. 거름. 문제 없음.',
    guilty: true,
    because:
      'WHERE 가 창 함수보다 먼저 돈다. 거르고 남은 것끼리 순위를 매겼다. 순위를 먼저 매긴 결과를 감싸고, 바깥에서 걸렀어야 한다.',
    proof: {
      setup: orders,
      right:
        "SELECT id, place FROM (SELECT id, status, rank() OVER (ORDER BY amount DESC NULLS LAST) AS place FROM trial_orders) x WHERE status = 'paid' ORDER BY id;",
    },
  },
  {
    id: 'coalesce-sum',
    who: 'yuna',
    title: '빈 합계를 0 으로',
    stack: 'sql',
    meant: '사람마다 주문 금액의 합계 (주문이 없으면 0)',
    code: 'SELECT p.id, coalesce(sum(o.amount), 0) AS total\nFROM trial_people p\nLEFT JOIN trial_orders o ON o.person_id = p.id\nGROUP BY p.id\nORDER BY p.id;',
    plea: '0 을 지어냈다고요? 문서를 읽고 고발하세요. 차갑게 식었지만 맞는 말만 있어요.',
    guilty: false,
    because: '짝이 없으면 sum 은 NULL 이다. 주문이 없는 사람의 합계를 0 이라고 하는 것은 이 자리에서 사실이다.',
    proof: {
      setup: `${people}\n${orders}`,
      right:
        'SELECT id, (SELECT coalesce(sum(amount), 0) FROM trial_orders o WHERE o.person_id = p.id) FROM trial_people p ORDER BY id;',
    },
  },
  {
    id: 'union',
    who: 'haneul',
    title: '사라진 쌍둥이',
    stack: 'sql',
    meant: '두 지점의 매출을 이어 붙여 합계 내기',
    code: 'SELECT sum(amount) FROM (\n  SELECT amount FROM trial_east\n  UNION\n  SELECT amount FROM trial_west\n) x;',
    plea: '두 지점을 더했을 뿐이에요. 돈이 모자란 건… 서쪽 지점장님께 물어보시는 게 빠를걸요?',
    guilty: true,
    because: 'UNION 은 같은 줄을 하나로 합친다. 금액이 같은 매출이 사라졌다. 이어 붙이기만 할 때는 UNION ALL 이다.',
    proof: {
      setup:
        'CREATE TABLE trial_east (amount integer); CREATE TABLE trial_west (amount integer); INSERT INTO trial_east VALUES (100), (50); INSERT INTO trial_west VALUES (100), (30);',
      right: 'SELECT (SELECT sum(amount) FROM trial_east) + (SELECT sum(amount) FROM trial_west);',
    },
  },
  {
    id: 'exists-one',
    who: 'taesik',
    title: '아무것도 고르지 않은 SELECT 1',
    stack: 'sql',
    meant: '주문이 하나라도 있는 사람',
    code: 'SELECT name FROM trial_people p\nWHERE EXISTS (\n  SELECT 1 FROM trial_orders o WHERE o.person_id = p.id\n)\nORDER BY id;',
    plea: '1 은 어디서 났냐고 묻더군요. 결재 받은 1 입니다. 규정상 문제없어요.',
    guilty: false,
    because: 'EXISTS 는 줄이 있는지만 본다. 무엇을 고르든 상관없다. 주문이 여럿이어도 사람은 한 번만 나온다.',
    proof: {
      setup: `${people}\n${orders}`,
      right: 'SELECT name FROM trial_people WHERE id IN (SELECT person_id FROM trial_orders) ORDER BY id;',
    },
  },
  {
    id: 'like-under',
    who: 'bora',
    title: '아무 글자나 되는 밑줄',
    stack: 'sql',
    meant: "'vip_' 로 시작하는 이름만",
    code: "SELECT name FROM trial_tags\nWHERE name LIKE 'vip_%'\nORDER BY name;",
    plea: '별이 셋 보였는데 넷이 나왔어요. 제 별자리가 틀릴 리 없으니, 이 밑줄이 수상해요.',
    guilty: true,
    because: "LIKE 에서 _ 는 '아무 글자 하나' 다. vipers 까지 들어왔다. 밑줄 그대로를 뜻하려면 \\_ 로 적는다.",
    proof: {
      setup:
        "CREATE TABLE trial_tags (name text); INSERT INTO trial_tags VALUES ('vip_a'), ('vip_b'), ('vipers'), ('old');",
      right: "SELECT name FROM trial_tags WHERE left(name, 4) = 'vip_' ORDER BY name;",
    },
  },
  {
    id: 'float-money',
    who: 'park',
    title: '0.1 을 세 번 더한 돈',
    stack: 'python',
    meant: '수수료 0.1 을 세 번 더해 0.3 인지 확인',
    code: 'fee = 0.1 + 0.1 + 0.1\nif fee == 0.3:\n    close_books()\nelse:\n    call_police()',
    plea: '경찰이 왔는데요. 저는 더하기만 했어요. 0.1 이 세 개면 0.3 이죠, 상식적으로.',
    guilty: true,
    because: '컴퓨터의 0.1 은 딱 0.1 이 아니라 합이 0.30000000000000004 다. 돈은 정수 (원) 나 Decimal 로 센다.',
  },
  {
    id: 'get-default',
    who: 'seojun',
    title: '없는 열쇠를 물어본 죄',
    stack: 'python',
    meant: '단어마다 몇 번 나왔는지 세기',
    code: 'count = {}\nfor word in words:\n    count[word] = count.get(word, 0) + 1',
    plea: '없는 열쇠를 꺼내면 터진다고 해서요… 저 안 터지게 했는데 왜 왔어요? 저 잡혀가요?',
    guilty: false,
    because: 'get 은 없으면 0 을 준다. 처음 보는 단어도 1 부터 바르게 센다. 돌아가서 일하라.',
  },
  {
    id: 'sorted-none',
    who: 'jaehyun',
    title: '정렬했더니 사라진 목록',
    stack: 'python',
    meant: '점수를 정렬해서 첫 번째를 꺼내기',
    code: 'scores = [3, 1, 2]\nscores = scores.sort()\nprint(scores[0])',
    plea: '첫째가 정렬했고, 둘째가 담았고, 셋째가 꺼냈어. 셋 다 자기는 아니래.',
    guilty: true,
    because:
      'sort() 는 그 목록을 직접 바꾸고 None 을 돌려준다. None 을 담아서 터졌다. 새로 받으려면 sorted(scores) 다.',
  },
  {
    id: 'with-open',
    who: 'sungho',
    title: '닫지 않은 석판',
    stack: 'python',
    meant: '파일을 읽고 닫기',
    code: "with open('tablet.txt') as f:\n    lines = f.readlines()\nprint(len(lines))",
    plea: 'close 가 없다고 고발했더군. 요즘 사람들은 with 도 모르나. 무덤 문은 저절로 닫히는 거예요.',
    guilty: false,
    because:
      'with 를 벗어나는 순간 파일은 닫힌다. 가운데에서 에러가 나도 닫힌다. lines 는 이미 읽어 두었으니 밖에서 써도 된다.',
  },
  {
    id: 'json-none',
    who: 'yuna',
    title: '빈 답과 0 을 똑같이 본 죄',
    stack: 'python',
    meant: '할인율이 없을 때만 기본 10 을 쓰기 (0 이면 0)',
    code: "rate = order.get('discount') or 10\nprint(price * (100 - rate) / 100)",
    plea: '제 코드에 실수요? …할인 0% 인 주문이 10% 싸게 나갔다고요. 잠깐, 온도 좀 낮출게요.',
    guilty: true,
    because: '0 도 거짓으로 친다. 그래서 0 or 10 은 10 이다. 없을 때만 바꾸려면 is None 을 물어야 한다.',
  },
  {
    id: 'idempotent',
    who: 'sungho',
    title: '두 번 부어도 넘치지 않는 배치',
    stack: 'sql',
    meant: '그날 것을 다시 돌려도 두 배가 되지 않게 넣기',
    code: "BEGIN;\nDELETE FROM daily WHERE day = '2026-09-03';\nINSERT INTO daily\n  SELECT * FROM raw_daily WHERE day = '2026-09-03';\nCOMMIT;",
    plea: 'DELETE 가 보인다고 바로 잡아 오더군. 천 년 동안 이렇게 돌렸는데 한 번도 안 넘쳤어요.',
    guilty: false,
    because:
      '그날 것만 지우고 그날 것만 넣으며, 한 트랜잭션이라 가운데서 죽어도 되돌아간다. 몇 번을 돌려도 결과가 같다.',
  },
  {
    id: 'grep-count',
    who: 'taesik',
    title: '에러를 두 배로 센 한 줄',
    stack: 'linux',
    meant: '에러가 난 줄의 수',
    code: 'cat app.log app.log.1 app.log | grep -c ERROR',
    plea: '파일 셋을 이어서 셌어요. 결재 서류도 세 장이잖아요. 뭐가 문제죠?',
    guilty: true,
    because: 'app.log 가 두 번 들어 있다. 같은 에러를 두 번 셌다. 숫자가 갑자기 두 배면 입력부터 본다.',
  },
  {
    id: 'and-rm',
    who: 'taesik',
    title: '재로 만들기 전에 확인한 청소',
    stack: 'linux',
    meant: '폴더로 옮겨 가는 데 성공했을 때만 지우기',
    code: 'cd /data/tmp && rm -rf ./cache',
    plea: 'rm -rf 만 보면 다들 저를 불러요. 제가 태운 건 cache 하나예요. 이번엔.',
    guilty: false,
    because:
      '&& 라서 cd 가 실패하면 지우지 않는다. 대상도 그 폴더 안의 cache 하나로 적혀 있다. 불은 났지만 방화는 아니다.',
  },
  {
    id: 'cd-rm',
    who: 'park',
    title: '엉뚱한 방을 비운 청소',
    stack: 'linux',
    meant: '/data/tmp 안을 비우기',
    code: 'cd /data/tmp ; rm -rf ./*',
    plea: '폴더가 없어진 건 제 허물이 아니고요, 저는 두 줄을 한 줄로 줄인 것뿐이에요.',
    guilty: true,
    because:
      '; 는 앞이 실패해도 뒤를 한다. /data/tmp 가 없으면 지금 있던 폴더를 비운다. && 로 잇거나 주소를 다 적어야 한다.',
  },
  {
    id: 'redirect-order',
    who: 'bora',
    title: '파일에 남지 않은 비명',
    stack: 'linux',
    meant: '결과와 에러를 모두 all.log 에 남기기',
    code: 'run.sh 2>&1 > all.log',
    plea: '에러가 로그에 없었어요. 조용한 밤이라고 생각했는데, 별은 다 듣고 있었대요.',
    guilty: true,
    because:
      '왼쪽부터 읽는다. 에러를 "지금의" 화면으로 보낸 다음에 결과만 파일로 돌렸다. > all.log 2>&1 순서여야 둘 다 남는다.',
  },
  {
    id: 'revert-pushed',
    who: 'yuna',
    title: '커밋을 하나 더 쌓은 취소',
    stack: 'git',
    meant: '이미 main 에 올라간 커밋 하나를 취소하기',
    code: 'git switch main\ngit pull\ngit revert a1b2c3d\ngit push',
    plea: '지저분하게 커밋을 늘렸다고요? reset 하고 밀어버리는 쪽을 원하셨나요? 그건 제가 얼려요.',
    guilty: false,
    because: '남들이 이미 받은 커밋은 지우지 않고, 거꾸로 하는 커밋을 쌓는 것이 맞다. 아무의 일도 사라지지 않는다.',
  },
  {
    id: 'amend-pushed',
    who: 'seojun',
    title: '이미 올린 커밋을 고쳐 쓰기',
    stack: 'git',
    meant: '모두가 쓰는 브랜치에서 오타 고치기',
    code: "git switch team-branch\ngit commit --amend -m '오타 고침'\ngit push --force",
    plea: '오타 하나였어요. 밀리길래 --force 를 붙였는데… 다른 분들 커밋이 없어졌대요. 저 이제 뿔 두 개예요?',
    guilty: true,
    because:
      '함께 쓰는 브랜치의 커밋을 새것으로 바꿔 억지로 밀었다. 그사이 올라온 것이 지워진다. 커밋을 하나 더 쌓으면 될 일이었다.',
  },
  {
    id: 'fetch-first',
    who: 'jaehyun',
    title: '가져오기만 하고 합치지 않은 자',
    stack: 'git',
    meant: '합치기 전에 남들이 무엇을 바꿨는지 보기',
    code: 'git fetch\ngit log --oneline HEAD..origin/main',
    plea: '첫째가 가져왔어. 둘째가 읽었어. 셋째는 안 합쳤대. 일을 하다 말았다고 잡혀 왔어.',
    guilty: false,
    because:
      'fetch 는 내 파일을 건드리지 않는다. HEAD..origin/main 은 내게 없는 커밋만 보여 준다. 보고 나서 합치는 것이 옳다.',
  },
  {
    id: 'docker-secret',
    who: 'taesik',
    title: '지웠지만 남아 있는 열쇠',
    stack: 'linux',
    meant: '빌드에만 쓰고 이미지에는 열쇠를 남기지 않기',
    code: 'COPY key.pem /tmp/key.pem\nRUN ./download.sh /tmp/key.pem\nRUN rm /tmp/key.pem',
    plea: '태웠어요. 셋째 줄에서 분명히 태웠다고요. 재도 없는데 왜 열쇠가 나와요?',
    guilty: true,
    because:
      '줄마다 층이 남는다. 셋째 층에서 지워도 첫째 층에는 그대로 있다. 이미지를 받은 누구나 꺼낸다. RUN --mount=type=secret 을 쓴다.',
  },
  {
    id: 'docker-multi',
    who: 'yuna',
    title: '집을 두 번 지은 Dockerfile',
    stack: 'linux',
    meant: '작은 이미지로 내보내기',
    code: 'FROM node:22 AS build\nWORKDIR /app\nCOPY . .\nRUN npm ci && npm run build\n\nFROM nginx:alpine\nCOPY --from=build /app/dist /usr/share/nginx/html',
    plea: 'FROM 이 두 개라 중복이래요. 중복이 아니라 단계예요. 도면도 못 읽는 고발장이네요.',
    guilty: false,
    because:
      '앞에서 만들고, 결과만 뒤의 작은 이미지로 옮겼다. 마지막 FROM 뒤의 것만 나간다. 빌드 도구는 따라오지 않는다.',
  },
  {
    id: 'k8s-latest',
    who: 'taesik',
    title: '어제와 다른 latest',
    stack: 'linux',
    meant: '언제나 같은 버전이 뜨게 하기',
    code: 'spec:\n  containers:\n    - name: api\n      image: hell/api:latest\n      imagePullPolicy: Always',
    plea: '늘 최신으로 하라는 결재를 받았어요. 그런데 다시 뜬 하나만 다르게 답한다더군요.',
    guilty: true,
    because:
      'latest 는 이름표일 뿐, 가리키는 것이 바뀐다. 다시 뜬 것만 새 버전이 되고, 되돌릴 번호도 없다. 버전을 꼭 적어야 한다.',
  },
  {
    id: 'redis-keys',
    who: 'jaehyun',
    title: '문을 통째로 멈춘 질문',
    stack: 'redis',
    meant: '운영 Redis 에서 session: 으로 시작하는 키 찾기',
    code: "redis-cli KEYS 'session:*'",
    plea: '열쇠가 몇 개인지 물어봤을 뿐이야. 3천만 개더라. 다 셀 동안 아무도 못 들어왔고.',
    guilty: true,
    because:
      'KEYS 는 모든 키를 한 번에 훑고, 그동안 Redis 는 다른 일을 못 한다. 운영에서는 조금씩 훑는 SCAN (--scan --pattern) 을 쓴다.',
  },
  {
    id: 'redis-setex',
    who: 'jaehyun',
    title: '한 시간 뒤에 사라지는 캐시',
    stack: 'redis',
    meant: '한 시간 동안만 쓰는 캐시 넣기',
    code: "redis-cli SET cache:rank '[1,2,3]' EX 3600",
    plea: '한 시간 뒤에 없어졌다고 도둑이래. 나갈 시간까지 적어 뒀는데. 셋 다 봤어.',
    guilty: false,
    because:
      'EX 3600 은 3600초 뒤에 스스로 지워지라는 뜻이다. 넣기와 시간을 한 명령에 했으니 시간 없는 키가 남을 틈도 없다.',
  },
  {
    id: 'kafka-many',
    who: 'jiyoon',
    title: '노는 일꾼 다섯',
    stack: 'kafka',
    meant: '밀린 메시지를 더 빨리 처리하기',
    code: 'topic: souls (partitions: 3)\ngroup: judge\nconsumers: 3 -> 8',
    plea: '일꾼 늘림. 안 빨라짐. 이유 모름. 나비도 모름.',
    guilty: true,
    because: '한 그룹에서 파티션 하나는 일꾼 하나만 읽는다. 파티션이 셋이면 다섯은 논다. 파티션을 함께 늘려야 한다.',
  },
  {
    id: 'kafka-two-groups',
    who: 'jiyoon',
    title: '같은 메시지를 둘이 읽음',
    stack: 'kafka',
    meant: '메일과 통계가 각각 모든 메시지를 받기',
    code: "mail  = KafkaConsumer('souls', group_id='mail')\nstats = KafkaConsumer('souls', group_id='stats')",
    plea: 'ㅇㅇ 둘 다 읽음. 일부러. 끝.',
    guilty: false,
    because: '그룹이 다르면 저마다 처음부터 끝까지 받는다. 서로의 자리 (offset) 도 따로다. 뜻한 그대로다.',
  },
  {
    id: 'spark-lazy',
    who: 'haneul',
    title: '세 번 계산한 표',
    stack: 'python',
    meant: '한 번 계산한 큰 표를 세 번 쓰기',
    code: "big = spark.read.parquet('souls').groupBy('sin').count()\nbig.show()\nbig.write.parquet('out/a')\nprint(big.count())",
    plea: '한 번 만들었는데 세 배 걸려요. 서버가 저를 싫어한다는 소문이… 이건 제가 낸 거 아니에요.',
    guilty: true,
    because:
      'Spark 는 결과를 달라고 할 때마다 처음부터 다시 읽고 센다. 여러 번 쓸 것은 cache() 하거나, 써 놓은 out/a 를 읽는다.',
  },
  {
    id: 'spark-broadcast',
    who: 'sungho',
    title: '작은 표를 모두에게 나눠 준 죄',
    stack: 'python',
    meant: '1억 줄 표에 50줄짜리 죄목표 붙이기',
    code: "souls.join(F.broadcast(sins), 'sin_id')",
    plea: '50줄짜리 석판을 일꾼마다 한 장씩 줬어요. 낭비라고? 1억 명을 옮기는 것보다 석판이 가볍지.',
    guilty: false,
    because:
      '작은 표를 나눠 주면 큰 표를 섞지 (shuffle) 않아도 된다. 50줄이면 마땅히 그렇게 한다. 큰 표를 나눠 주면 유죄다.',
  },
  {
    id: 'retry-post',
    who: 'park',
    title: '세 번 결제된 한 번',
    stack: 'python',
    meant: '답이 늦으면 다시 불러서 결제를 끝내기',
    code: "for _ in range(3):\n    try:\n        requests.post('/pay', json=order, timeout=3)\n        break\n    except requests.Timeout:\n        pass",
    plea: '답이 안 와서 다시 부른 거예요. 세 번 다 됐다는 걸 제가 어떻게 알아요. 허물도 아니고요.',
    guilty: true,
    because:
      '답이 늦은 것이지 결제가 안 된 것이 아니다. 다시 부르면 또 결제된다. 같은 요청 번호 (idempotency key) 를 함께 보내야 한다.',
  },
]

export const trialById: Record<string, TrialCase> = Object.fromEntries(trialCases.map((c) => [c.id, c]))
export const TRIAL = 'hell-trial'
export const TRIAL_SIZE = 3

const casesOf = (ids = '') => ids.split(',').flatMap((id) => trialById[id] ?? [])

/** The cases one after another. `hard`: no plea, and only so many seconds for each ruling. */
function hearing(cases: TrialCase[], hard = false): SceneStep[] {
  return cases.flatMap((c, i): SceneStep[] => {
    const ruling = (right: boolean, late = false): SceneStep[] => [
      { sound: right ? 'success' : 'error' },
      ...(right ? [] : [{ effect: 'shake' as const }]),
      {
        say: 'cto',
        text: `${right ? '옳은 판결.' : late ? '시간 끝. 판결을 못 했으니 오판.' : '오판.'} ${c.guilty ? '유죄' : '무죄'}다. ${c.because}`,
      },
      { board: '' },
      { exit: c.who, to: 'left' },
    ]
    return [
      { enter: c.who, at: 'left', from: 'left' },
      { board: c.code, title: `${i + 1}/${cases.length} · ${c.title}`, note: `하려던 일: ${c.meant}` },
      ...(hard ? [] : [{ say: c.who, text: c.plea }]),
      {
        choose: [
          { id: `guilty:${c.id}`, label: '유죄. 하려던 일과 다르게 돈다', then: ruling(c.guilty) },
          { id: `innocent:${c.id}`, label: '무죄. 하려던 대로 돈다', then: ruling(!c.guilty) },
        ],
        ...(hard && {
          seconds: balance.trial.hardSeconds,
          late: { id: `late:${c.id}`, label: '', then: ruling(false, true) },
        }),
      },
    ]
  })
}

/**
 * `arg`: the ids of the cases, by comma; after a `|` the ones from the player's best subjects, offered
 * when the last trials went badly (game/level.ts).
 */
function trialScene(arg?: string): SceneDef {
  const [usual, known] = (arg ?? '').split('|').map(casesOf)
  const cases = usual?.length ? usual : trialCases.slice(0, TRIAL_SIZE)
  const { hardSeconds } = balance.trial
  const steps: SceneStep[] = [
    { place: 'meetingRoom' },
    { enter: 'player', at: 'center' },
    { enter: 'cto', at: 'right', from: 'right' },
    {
      say: 'cto',
      text: `오늘 부를 코드는 ${cases.length}건. 읽고, 유죄인지 무죄인지 말해요. 느낌으로 판결하면 장부에 적습니다.`,
    },
    ...(known?.length
      ? [{ say: 'cto' as const, text: '지난 두 번은 오판이 많았죠. 원하면 손에 익은 분야의 코드로 부를게요.' }]
      : []),
    {
      choose: [
        { id: 'level:normal', label: '보통으로. 변명까지 듣고 천천히 판결할게요', then: hearing(cases) },
        {
          id: 'level:hard',
          label: `어렵게. 변명 없이 한 건에 ${hardSeconds}초, 수당 ${balance.level.hard.pay}배`,
          then: hearing(cases, true),
        },
        ...(known?.length
          ? [{ id: 'level:extra', label: '손에 익은 분야로 불러 주세요. 수당은 같아요', then: hearing(known) }]
          : []),
      ],
    },
    { say: 'cto', text: '폐정. 판결은 장부에 남습니다. 틀린 것은 다시 부를 거예요.' },
  ]
  return { id: TRIAL, title: '염라현의 재판', steps }
}

export const trialCutscenes: CutsceneEntry[] = [
  {
    id: TRIAL,
    group: 'big',
    title: '염라현의 재판',
    place: 'meetingRoom',
    people: ['cto', 'park'],
    make: trialScene,
  },
]
