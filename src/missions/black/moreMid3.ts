import type { Dealt } from './deal'
import {
  ANSWERS,
  csv,
  edit,
  fixCode,
  job,
  josa,
  lookUp,
  range,
  repo,
  saveWork,
  sh,
  sql,
  sum,
  two,
  values,
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 미들 마지막 묶음: 바뀐 응답, 느린 검색, 도는 조직도, 섞인 캐시, 흩어진 로그, 충돌, 설정, 언제부터. */

// ── 1. 말없이 바뀐 API 응답 ──

export const driftedApi = job((pick) => {
  const UNIT = pick('price', 'amount', 'fee', 'total')
  const CUT = pick(8, 6, 11, 9)
  const calls = range(18).map((i) => {
    const won = 1000 * (3 + ((i * pick(5, 7, 3, 11)) % 13))
    const base = { id: `R${101 + i}`, status: i % 4 === 3 ? 'WAIT' : 'DONE' }
    // From the CUT-th answer on: won became 원 단위 → 전 단위 (×100) as text, and a new status came.
    return i < CUT
      ? { won, body: { ...base, [UNIT]: won } }
      : { won, body: { ...base, status: i % 5 === 1 ? 'PARTIAL' : base.status, [UNIT]: `${won * 100}`, unit: 'jeon' } }
  })
  const RAW = calls.map((c) => JSON.stringify(c.body)).join('\n') + '\n'
  const TRUE = sum(calls.filter((c) => c.body.status === 'DONE').map((c) => c.won))
  const NEW = calls.filter((c) => c.body.status === 'PARTIAL').map((c) => c.body.id)
  const BUG = `    return {'id': raw['id'], 'won': int(raw['${UNIT}']), 'done': raw['status'] != 'WAIT'}
`
  const FIX = `    if not isinstance(raw.get('id'), str) or not raw['id']:
        raise Drifted('id')
    if raw.get('status') not in ('DONE', 'WAIT'):
        raise Drifted('status')
    unit = raw.get('unit', 'won')
    if unit not in ('won', 'jeon'):
        raise Drifted('unit')
    value = raw.get('${UNIT}')
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        raise Drifted('${UNIT}')
    try:
        value = int(value)
    except ValueError:
        raise Drifted('${UNIT}') from None
    if unit == 'jeon':
        if value % 100:
            raise Drifted('${UNIT}')
        value //= 100
    return {'id': raw['id'], 'won': value, 'done': raw['status'] == 'DONE'}
`
  return {
    id: 'black-drifted-api',
    title: '말없이 바뀐 API 응답',
    summary:
      '송금 회사의 응답이 어느 날부터 다르다. 에러는 없는데 금액이 백 배다. 언제 무엇이 바뀌었는지 찾고, 모르는 모양은 문 앞에서 멈추게 하고, 다시 셈한다.',
    rank: 'mid',
    skill: 'Python · API · 검증',
    chapter: 'schema-registry',
    culture: '남이 준 데이터는 문 앞에서 확인한다',
    names: ['read.py', 'ASK.md'],
    order: '송금액이 갑자기 백 배래! 대박 아니야? …아니라고? 그럼 다 100으로 나눠.',
    advice:
      '다 나누면 바뀌기 전의 것이 백 분의 일이 돼요. 응답에 새 칸이 생겼는지 봐요. 그리고 처음 보는 상태는 "아마 끝났겠지" 하고 넘기지 말고 멈춰서 물어봐요.',
    done: [
      '백 배가 아니라서 아쉽지만, 백 분의 일이 아닌 게 어디야.',
      '다음에 또 바뀌면 돈이 틀리기 전에 우리 쪽에서 먼저 소리가 나요.',
    ],
    files: {
      ...ANSWERS,
      'responses.jsonl': RAW,
      'test_read.py': `"""read.py 테스트. 실행: python3 test_read.py (테스트는 고치지 마세요)"""
from read import Drifted, read

ok = {'id': 'R1', 'status': 'DONE', '${UNIT}': 5000}
assert read(ok) == {'id': 'R1', 'won': 5000, 'done': True}
assert read({**ok, 'status': 'WAIT'})['done'] is False
assert read({**ok, '${UNIT}': '500000', 'unit': 'jeon'})['won'] == 5000, '전은 100으로 나눠 원으로'
assert read({**ok, '${UNIT}': '5000'})['won'] == 5000, 'unit 이 없으면 원이에요'
assert read({**ok, 'extra': 1})['won'] == 5000, '모르는 칸이 하나 느는 것은 괜찮아요'


def drifts(raw):
    try:
        got = read(raw)
    except Drifted as e:
        return str(e)
    return f'그냥 지나갔어요: {got}'


assert drifts({**ok, 'status': 'PARTIAL'}) == 'status', '처음 보는 상태를 끝난 것으로 치면 안 돼요'
assert drifts({**ok, 'unit': 'usd'}) == 'unit'
assert drifts({**ok, '${UNIT}': None}) == '${UNIT}'
assert drifts({**ok, '${UNIT}': '오천'}) == '${UNIT}'
assert drifts({**ok, '${UNIT}': 5000.5}) == '${UNIT}'
assert drifts({**ok, '${UNIT}': '550', 'unit': 'jeon'}) == '${UNIT}', '원으로 안 떨어지는 전은 이상해요'
assert drifts({'status': 'DONE', '${UNIT}': 1}) == 'id'
assert drifts({'id': 'R1', 'status': 'DONE'}) == '${UNIT}'
print('OK — read')
`,
    },
    setup: [
      repo('feat: 송금 응답 읽기', {
        'read.py': `"""송금 회사의 응답을 우리 모양으로. 실행: python3 read.py (끝난 송금의 합), python3 read.py odd (못 읽은 id)"""
import json
import sys


class Drifted(Exception):
    """약속과 다른 응답. 글자는 이상한 칸의 이름."""


def read(raw):
    """{'id', 'won', 'done'} 으로 바꿔요. won 은 언제나 원 단위 정수.

    status 는 DONE · WAIT 만, unit 은 won (없으면 won) · jeon (100전 = 1원) 만 알아요. 아니면 Drifted(칸 이름).
    """
${BUG}

if __name__ == '__main__':
    total, odd = 0, []
    for line in open('responses.jsonl', encoding='utf-8'):
        raw = json.loads(line)
        try:
            r = read(raw)
        except Drifted:
            odd.append(raw['id'])
            continue
        total += r['won'] if r['done'] else 0
    print('\\n'.join(odd) if sys.argv[1:] == ['odd'] else total)
`,
      }),
    ],
    steps: [
      lookUp(
        '모양이 바뀐 첫 응답의 id',
        'since.txt',
        [calls[CUT]!.body.id],
        {
          sh: ['head -3 responses.jsonl', 'grep -m1 unit responses.jsonl'],
          hint: '`head -3 responses.jsonl` 과 `tail -3 responses.jsonl` 을 견줘요. 새로 생긴 칸은 `grep -m1 unit responses.jsonl`',
        },
        '공지 메일은 스팸함에 있었어요. 응답이 먼저 말해 줬어요.',
      ),
      lookUp(
        '지금 코드가 셈한 (틀린) 합계',
        'wrong.txt',
        [sum(calls.map((c, i) => (c.body.status === 'WAIT' ? 0 : i < CUT ? c.won : c.won * 100)))],
        { sh: ['python3 read.py > answers/wrong.txt', 'cat answers/wrong.txt'] },
        '에러가 하나도 안 났어요. 글자 "500000" 도 int 로는 멀쩡히 바뀌니까요.',
      ),
      fixCode(
        '단위를 알아보고, 모르는 모양이면 Drifted',
        'read.py',
        'test_read.py',
        BUG,
        FIX,
        '칸마다 하나씩 확인하고 이상하면 `raise Drifted(칸 이름)`: id 는 빈 글자가 아닌 글자, status 는 둘 중 하나, unit 은 `raw.get("unit", "won")`. 금액은 int 나 글자만 받고 (`None` · 소수는 안 돼요) `int()` 가 안 되면 Drifted. 전이면 100으로 나누어떨어지는지 보고 나눠요.',
        '모르는 칸이 느는 것은 괜찮고, 아는 칸의 뜻이 바뀌는 것은 안 괜찮아요. 그 둘을 가르는 코드예요.',
      ),
      lookUp(
        '못 읽어서 멈춘 응답의 id',
        'odd.txt',
        NEW,
        { sh: ['python3 read.py odd > answers/odd.txt', 'cat answers/odd.txt', 'grep PARTIAL responses.jsonl'] },
        '"일부만 보냄" 이라는 새 상태예요. 전에는 다 보낸 것으로 쳤어요.',
      ),
      lookUp(
        '다시 셈한 끝난 (DONE) 송금의 합 (원)',
        'right.txt',
        [TRUE],
        { sh: ['python3 read.py > answers/right.txt', 'cat answers/right.txt'] },
        '모두 100으로 나눴다면 바뀌기 전 것이 백 분의 일이 됐을 거예요.',
      ),
      writeDoc(
        'ASK.md: 송금 회사에 물을 것. "PARTIAL" 의 뜻과 "unit" 이 언제부터인지, 그리고 바꾸기 전에 "미리" 알려 달라는 말',
        'ASK.md',
        [
          '1. PARTIAL 은 얼마를 보냈다는 뜻인가요? 나머지는 언제 가나요?',
          `2. unit 칸은 ${calls[CUT]!.body.id} 부터 보였어요. 언제부터 바뀌었나요?`,
          '3. 다음에는 바꾸기 전에 미리 알려 주세요. 새 버전 주소로 나눠 주시면 더 좋아요.',
        ],
        ['PARTIAL', 'unit', '미리'],
        '세 줄이면 돼요.',
        '짐작으로 코드를 쓰면 짐작이 틀린 날 돈이 틀려요.',
      ),
      saveWork(
        ['read.py', 'test_read.py', 'ASK.md'],
        'fix: 응답을 문 앞에서 확인',
        '알림도 걸어 둬요. Drifted 가 하나라도 나면 사람이 봐요.',
      ),
    ],
  }
})

// ── 2. 느린 검색 ──

export const slowSearch = job((pick) => {
  const WORD = pick('mug', 'pen', 'bag', 'cap')
  const STORE = pick(17, 23, 11, 29)
  const N = 6000
  const SETUP = `DROP TABLE IF EXISTS black_find_items;
CREATE TABLE black_find_items (id int PRIMARY KEY, store int NOT NULL, name text NOT NULL, sold_at timestamp NOT NULL, price int NOT NULL);
INSERT INTO black_find_items SELECT g, g % 60, (ARRAY['Mug','Pen','Bag','Cap','Cup'])[1 + (g * 7 + g / 60) % 5] || ' ' || g, timestamp '2026-03-01' + (g % 20) * interval '1 day' + (g % 24) * interval '1 hour', 100 * (g % 90) FROM generate_series(1, ${N}) g;
CREATE INDEX black_find_items_sold ON black_find_items (sold_at);
CREATE INDEX black_find_items_store ON black_find_items (store);
ANALYZE black_find_items;`
  const DAY = `2026-03-${two(pick(9, 12, 6, 15))}`
  const NEXT = `2026-03-${two(pick(10, 13, 7, 16))}`
  const SLOW1 = `SELECT count(*) FROM black_find_items WHERE sold_at::date = date '${DAY}'`
  const FAST1 = `SELECT count(*) FROM black_find_items WHERE sold_at >= timestamp '${DAY}' AND sold_at < timestamp '${NEXT}'`
  const SLOW2 = `SELECT id FROM black_find_items WHERE store = ${STORE} AND lower(name) LIKE '${WORD}%' ORDER BY id`
  const IDX = 'CREATE INDEX black_find_items_store_name ON black_find_items (store, lower(name) text_pattern_ops)'
  return {
    id: 'black-slow-search',
    title: '인덱스가 있는데 느려요',
    summary:
      '인덱스를 세 개나 만들었는데 검색이 표를 처음부터 끝까지 읽는다. 실행 계획을 읽어 인덱스를 못 쓰는 까닭을 찾고, 조회와 인덱스를 서로 맞춘다.',
    rank: 'mid',
    skill: 'SQL · 실행 계획 · 인덱스',
    chapter: 'sql-index',
    culture: '느리다는 말 대신 실행 계획을 본다',
    names: ['black_find_items', 'search.sql'],
    order: '검색이 느리면 인덱스를 만들면 되지! 칸마다 하나씩 다 만들어. 많을수록 빠르겠지?',
    advice:
      '칸을 함수로 감싸면 그 칸의 인덱스는 못 써요. 전화번호부가 이름순인데 "이름의 마지막 글자" 로 찾는 것과 같아요. 그리고 인덱스는 쓸 때마다 고쳐야 해서, 안 쓰는 것은 짐이에요.',
    done: [
      '인덱스를 지웠는데 더 빨라졌다고? 이 세상은 이상해.',
      '필요한 것 하나가 있고 안 쓰는 것이 없어요. 쓰기도 같이 빨라졌어요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 검색', {
        'search.sql': `-- 하루에 팔린 수\n${SLOW1};\n-- 가게 안에서 이름 앞부분으로 찾기\n${SLOW2};\n`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `첫 조회 (${DAY} 하루에 팔린 수) 의 실행 계획에서 표를 읽는 방법 이름 (예: Index Scan)`,
        'plan.txt',
        ['Seq Scan'],
        { sql: `EXPLAIN ${SLOW1}`, hint: `\`EXPLAIN ${SLOW1}\` 에서 \`on black_find_items\` 앞의 두 낱말이에요.` },
        '`sold_at` 인덱스가 있지만 `sold_at::date` 의 인덱스는 아니에요.',
      ),
      lookUp(
        '칸을 감싸지 않고 (그날 0시부터 다음 날 0시 전까지) 다시 쓴 조회가 고른 줄 수',
        'count.txt',
        [range(N).filter((i) => (i + 1) % 20 === Number(DAY.slice(8)) - 1).length],
        { sql: FAST1 },
        '같은 답인데 이제 인덱스에서 하루치만 읽어요. `EXPLAIN` 을 붙여 견줘 봐요.',
      ),
      {
        label: 'search.sql 의 첫 조회를 새것으로 고치기',
        hint: `에디터로 열어 \`sold_at::date = …\` 를 \`sold_at >= timestamp '${DAY}' AND sold_at < timestamp '${NEXT}'\` 로 바꿔요.`,
        check: [
          { file: 'search.sql', contains: 'sold_at >= ' },
          { file: 'search.sql', contains: 'sold_at < ' },
        ],
        solve: [edit('search.sql', SLOW1, FAST1)],
        note: '끝을 `<= 23:59:59` 로 쓰면 마지막 1초의 끝자락이 빠져요. "다음 날보다 작다" 가 안전해요.',
      },
      {
        label: '둘째 조회 (가게 + 소문자 이름의 앞부분) 에 맞는 인덱스 하나 만들기',
        hint: `같다 (store) 가 먼저, 앞부분 찾기 (lower(name)) 가 다음이에요. LIKE 'x%' 에 쓰려면 \`text_pattern_ops\` 가 필요해요: \`${IDX}\``,
        check: [
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_find_items' AND indexdef LIKE '%(store, lower(name) text_pattern_ops)%'",
            rows: [['true']],
          },
        ],
        solve: [sql(IDX), sql(`EXPLAIN ${SLOW2}`)],
        note: '두 칸짜리 인덱스는 순서가 전부예요. 이름을 앞에 두면 가게를 가르지 못하고 다 뒤져요.',
      },
      lookUp(
        `둘째 조회가 고른 상품 수 (가게 ${STORE}, ${WORD} 로 시작)`,
        'found.txt',
        [
          range(N)
            .map((i) => i + 1)
            .filter(
              (g) => g % 60 === STORE && ['mug', 'pen', 'bag', 'cap', 'cup'][(g * 7 + Math.floor(g / 60)) % 5] === WORD,
            ).length,
        ],
        { sql: `SELECT count(*) FROM black_find_items WHERE store = ${STORE} AND lower(name) LIKE '${WORD}%'` },
        '앞부분은 찾을 수 있지만 `%mug%` 처럼 가운데는 이 인덱스로 못 찾아요. 그건 다른 도구의 일이에요.',
      ),
      {
        label: '이제 쓸 일이 없는 인덱스 지우기 (새 인덱스의 앞 칸이 이미 하는 일)',
        hint: '(store) 하나짜리는 (store, …) 가 대신해요: `DROP INDEX black_find_items_store`. `sold_at` 인덱스는 첫 조회가 쓰니 남겨요.',
        check: [
          {
            sql: "SELECT indexname FROM pg_indexes WHERE tablename = 'black_find_items' AND indexname IN ('black_find_items_store', 'black_find_items_sold') ORDER BY 1",
            rows: [['black_find_items_sold']],
          },
        ],
        solve: [sql('DROP INDEX black_find_items_store')],
        note: '줄 하나를 넣을 때마다 모든 인덱스를 고쳐요. 하나 줄면 쓰기가 그만큼 가벼워요.',
      },
      saveWork(['search.sql'], 'perf: 인덱스를 쓰는 검색', '다음에 느린 조회가 오면 EXPLAIN 부터예요.'),
    ],
  }
})

// ── 3. 조직도 무한 루프 ──

export const loopedOrg = job((pick) => {
  const NAMES = pick(
    ['대표', '운영', '개발', '영업', '서버', '화면', '지원', '배송', '기록', '교육'],
    ['대표', '생산', '기획', '홍보', '설계', '검사', '포장', '창고', '문서', '안전'],
    ['대표', '재무', '인사', '제품', '회계', '채용', '디자인', '조사', '자료', '총무'],
    ['대표', '물류', '연구', '판매', '실험', '분석', '상담', '차량', '보관', '법무'],
  )
  /** parent of each team, by index; the last three point at each other. */
  const loop = pick([7, 8, 9], [8, 7, 9], [7, 8, 9], [9, 8, 7])
  const parent: (number | null)[] = [
    null,
    0,
    0,
    0,
    pick(2, 1, 3, 2),
    pick(2, 2, 1, 1),
    pick(1, 3, 3, 3),
    null,
    null,
    null,
  ]
  parent[loop[0]!] = loop[1]!
  parent[loop[1]!] = loop[2]!
  parent[loop[2]!] = loop[0]!
  const people = NAMES.map((_, i) => 3 + ((i * pick(5, 7, 3, 4)) % 8))
  const id = (i: number) => 10 + i
  const SETUP = `DROP TABLE IF EXISTS black_org;
CREATE TABLE black_org (id int PRIMARY KEY, name text NOT NULL, parent int, people int NOT NULL);
INSERT INTO black_org VALUES ${values(NAMES.map((n, i) => [id(i), n, parent[i] === null ? null : id(parent[i]!), people[i]!]))};`
  const under = (t: number): number =>
    people[t]! +
    sum(
      range(10)
        .filter((i) => parent[i] === t)
        .map(under),
    )
  const BIG = [1, 2, 3].map((t) => [t, under(t)] as const)
  const FOUND = `WITH RECURSIVE down AS (
  SELECT id, name FROM black_org WHERE parent IS NULL
  UNION
  SELECT o.id, o.name FROM black_org o JOIN down d ON o.parent = d.id
)`
  const TOPS = `WITH RECURSIVE down AS (
  SELECT id AS top, id, people FROM black_org WHERE parent = ${id(0)}
  UNION ALL
  SELECT d.top, o.id, o.people FROM black_org o JOIN down d ON o.parent = d.id
)
SELECT t.name, sum(d.people) FROM down d JOIN black_org t ON t.id = d.top GROUP BY t.id, t.name ORDER BY t.id`
  const BUG = `    path = [team]
    while parents[path[-1]] is not None:
        path.append(parents[path[-1]])
    return path


def can_move(parents, team, to):
    return team != to
`
  const FIX = `    path, seen = [team], {team}
    while parents[path[-1]] is not None:
        up = parents[path[-1]]
        if up in seen:
            raise Looped(path[path.index(up):])
        seen.add(up)
        path.append(up)
    return path


def can_move(parents, team, to):
    return to is None or team not in path_up(parents, to)
`
  const lost = loop.map((i) => NAMES[i]!)
  return {
    id: 'black-looped-org',
    title: '조직도 무한 루프',
    summary:
      '조직도 화면을 열면 서버가 멈춘다. 세 팀이 서로를 윗팀으로 가리키고 있다. 고리를 찾아 끊고, 팀마다 아랫팀까지 몇 명인지 다시 세고, 고리가 다시 못 생기게 막는다.',
    rank: 'mid',
    skill: 'SQL 재귀 · Python · 트리',
    chapter: 'sql-join',
    culture: '돌고 도는 것은 끝이 있는지 먼저 본다',
    names: ['org.py', 'black_org'],
    order:
      '조직 개편했더니 조직도가 안 떠. 팀 몇 개를 아무 데나 옮기다 보니까… 서버 재시작하면 되겠지. 사람 수나 빨리 세어 줘.',
    advice:
      '재시작해도 데이터가 그대로라 또 멈춰요. 대표부터 내려오며 만날 수 없는 팀이 있으면, 그 팀들은 고리 안에 있는 거예요. 사람 수도 위에서만 세면 그 팀들이 통째로 빠져요.',
    done: [
      '세 팀이 서로 상사였다고? 어쩐지 회의가 안 끝나더라.',
      '옮기기 전에 코드가 먼저 막아 줘요. 이제 개편을 해도 서버는 안 멈춰요.',
    ],
    files: {
      ...ANSWERS,
      'test_org.py': `"""org.py 테스트. 실행: python3 test_org.py (테스트는 고치지 마세요)"""
from org import Looped, can_move, path_up


class Chart(dict):
    looked = 0

    def __getitem__(self, team):
        self.looked += 1
        assert self.looked < 1000, '끝나지 않아요 (고리를 계속 돌고 있어요)'
        return super().__getitem__(team)


good = Chart({'대표': None, '개발': '대표', '서버': '개발', '영업': '대표'})
assert path_up(good, '서버') == ['서버', '개발', '대표']
assert path_up(good, '대표') == ['대표']
bad = Chart({'대표': None, 'a': 'b', 'b': 'c', 'c': 'a', 'd': 'a'})
for start, ring in [('a', {'a', 'b', 'c'}), ('d', {'a', 'b', 'c'})]:
    try:
        path_up(bad, start)
    except Looped as e:
        assert set(e.args[0]) == ring, '고리에 있는 팀만 말해요 (d 는 밖에 있어요)'
    else:
        raise AssertionError('고리를 못 알아챘어요')
assert can_move(good, '서버', '영업') is True
assert can_move(good, '개발', '서버') is False, '자기 아랫팀 밑으로는 못 가요'
assert can_move(good, '개발', '개발') is False
assert can_move(good, '서버', None) is True
print('OK — org')
`,
    },
    setup: [
      repo('feat: 조직도', {
        'org.py': `"""조직도. parents 는 {팀: 윗팀 또는 None}."""


class Looped(Exception):
    """args[0] 은 고리를 이루는 팀들의 목록."""


def path_up(parents, team):
    """team 부터 맨 위까지 [team, 윗팀, …]. 고리를 만나면 Looped(고리의 팀들).

    can_move 는 team 을 to 밑으로 옮겨도 고리가 안 생기면 True (to 가 None 이면 맨 위로).
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '맨 위 (parent 가 없는 팀) 부터 내려와도 닿지 않는 팀 이름',
        'lost.txt',
        lost,
        {
          sql: `${FOUND} SELECT name FROM black_org WHERE id NOT IN (SELECT id FROM down) ORDER BY id`,
          hint: `\`WITH RECURSIVE down AS (맨 위 팀 UNION 그 아랫팀)\` 으로 닿는 팀을 모으고 나머지를 골라요: \`${FOUND.replace(/\s+/g, ' ')} SELECT name FROM black_org WHERE id NOT IN (SELECT id FROM down)\``,
        },
        '셋이 서로를 가리켜서, 셋 중 누구에게도 "위에서" 내려올 길이 없어요.',
      ),
      fixCode(
        '고리를 만나면 알려 주고, 고리가 될 옮기기는 막기',
        'org.py',
        'test_org.py',
        BUG,
        FIX,
        '지나온 팀을 set 에 넣고, 이미 본 윗팀이 나오면 `path[path.index(up):]` 가 고리예요. `can_move` 는 to 에서 위로 올라가는 길에 team 이 있으면 False.',
        '끝을 믿고 도는 while 은 데이터 한 줄에 서버가 멈춰요.',
      ),
      {
        label: `고리 끊기: ⟦${NAMES[loop[0]!]} 팀을¦그 세 팀 중 하나만⟧ 대표 바로 밑으로 (parent = ${id(0)})`,
        hint: `\`UPDATE black_org SET parent = ${id(0)} WHERE name = '${NAMES[loop[0]!]}'\`. 나머지 둘은 그 밑으로 저절로 이어져요.`,
        check: [
          // Any one of the three opens the ring; the other two hang below it.
          {
            sql: `SELECT count(*)::text FROM black_org WHERE parent = ${id(0)} AND id IN (${loop.map(id).join(', ')})`,
            rows: [['1']],
          },
          { sql: `${FOUND} SELECT count(*)::text FROM down`, rows: [['10']] },
        ],
        solve: [sql(`UPDATE black_org SET parent = ${id(0)} WHERE name = '${NAMES[loop[0]!]}'`)],
        note: '세 팀 모두 옮길 필요는 없어요. 한 곳만 끊으면 고리가 줄이 돼요.',
      },
      lookUp(
        `대표 밑 첫 세 팀 (${NAMES.slice(1, 4).join(', ')}) 의 사람 수 (아랫팀까지 모두), 이 순서로`,
        'people.txt',
        BIG.map((b) => b[1]),
        {
          sql: TOPS,
          hint: `내려가면서 맨 위 팀 (top) 을 들고 다녀요: \`${TOPS.replace(/\s+/g, ' ')}\``,
        },
        '재귀에서 처음 고른 값을 끝까지 들고 가면 "누구 밑인지" 로 묶을 수 있어요.',
      ),
      lookUp(
        '회사 전체 사람 수',
        'all.txt',
        [sum(people)],
        { sql: 'SELECT sum(people) FROM black_org' },
        `고리를 안 고치고 위에서부터 셌다면 ${sum(loop.map((i) => people[i]!))}명이 회사에 없는 사람이 됐어요.`,
      ),
      {
        label: '자기 자신을 윗팀으로 못 고르고, 없는 팀도 윗팀이 못 되게 (CHECK 와 REFERENCES)',
        hint: '`ALTER TABLE black_org ADD CHECK (parent <> id), ADD FOREIGN KEY (parent) REFERENCES black_org (id)`',
        check: [
          {
            sql: "SELECT string_agg(DISTINCT contype::text, '' ORDER BY contype::text) FROM pg_constraint WHERE conrelid = 'black_org'::regclass AND contype IN ('c', 'f')",
            rows: [['cf']],
          },
        ],
        solve: [
          sql('ALTER TABLE black_org ADD CHECK (parent <> id), ADD FOREIGN KEY (parent) REFERENCES black_org (id)'),
        ],
        note: '표가 막을 수 있는 것은 여기까지예요. 둘, 셋이 만드는 고리는 can_move 가 막아요.',
      },
      saveWork(['org.py', 'test_org.py'], 'fix: 조직도의 고리', '옮기는 화면은 이제 can_move 를 먼저 물어봐요.'),
    ],
  }
})

// ── 4. 남의 장바구니 ──

export const mixedCache = job((pick) => {
  const PATH = pick('/cart', '/orders', '/points', '/coupons')
  const users = pick(['m31', 'm47', 'm52'], ['m18', 'm63', 'm29'], ['m75', 'm22', 'm40'], ['m56', 'm81', 'm37'])
  const LINES: [string, string, string, string][] = []
  const shop = ['/items', '/items?page=2', '/notice']
  const victims: string[] = []
  range(24).forEach((i) => {
    const who = i % 9 === 4 ? '-' : users[(i + Math.floor(i / 3) * pick(1, 2, 1, 2)) % 3]!
    const path = i % 3 === 1 ? PATH : shop[i % 3 === 0 ? (i / 3) % 3 : 2]!
    const last = [...LINES].reverse().find((l) => l[1] === path)
    const hit = i % 8 >= 3 && !!last
    const from = hit ? last![2] : who
    LINES.push([who, path, from, hit ? 'HIT' : 'MISS'])
    if (path === PATH && hit && from !== who) victims.push(`${i + 1}`)
  })
  const BUG = `    return path


def keepable(path, headers, status):
    return True
`
  const FIX = `    base, _, query = path.partition('?')
    parts = sorted(q for q in query.split('&') if q and not q.startswith('utm_'))
    return '|'.join([base, '&'.join(parts), headers.get('Accept-Language', 'ko')])


def keepable(path, headers, status):
    if status != 200 or headers.get('Cookie') or headers.get('Authorization'):
        return False
    return path.partition('?')[0] in ('/items', '/notice')
`
  return {
    id: 'black-mixed-cache',
    title: '남의 장바구니가 보여요',
    summary:
      '앞단 캐시가 주소만 보고 화면을 기억해서, 로그인한 사람의 화면이 다른 사람에게 나갔다. 누가 누구의 것을 봤는지 세고, 기억해도 되는 것만 기억하게 하고, 이미 기억한 것을 지운다.',
    rank: 'mid',
    skill: '캐시 · Redis · Python',
    chapter: 'redis-cache',
    culture: '사람마다 다른 것은 함께 쓰는 곳에 두지 않는다',
    names: ['cache.py', 'black:page:*'],
    order: '캐시 켰더니 빨라졌는데, 남의 장바구니가 보인다는 신고가 셋이야. 셋뿐이잖아. 캐시는 끄지 마. 빨라서 좋아.',
    advice:
      '셋만 신고한 거지 셋만 본 게 아니에요. 기록을 봐요. 캐시를 다 끌 필요는 없어요. 모두에게 같은 화면만 기억하고, 로그인한 사람의 화면은 절대 기억하지 않으면 돼요.',
    done: [
      '내 장바구니에 악마 뿔 닦는 솔이 있던 걸 누가 봤을까. …아무도 말하지 마.',
      '본 사람과 보인 사람 모두에게 먼저 알렸어요. 숨겼다면 더 큰 일이 됐을 거예요.',
    ],
    files: {
      ...ANSWERS,
      'access.csv': csv(
        'n,user,path,page_of,cache',
        LINES.map((l, i) => [i + 1, ...l]),
      ),
      'test_cache.py': `"""cache.py 테스트. 실행: python3 test_cache.py (테스트는 고치지 마세요)"""
from cache import keepable, key_of

ko, en, login = {}, {'Accept-Language': 'en'}, {'Cookie': 'sid=1'}
assert key_of('/items', ko) != key_of('/items', en), '말이 다르면 화면도 달라요'
assert key_of('/items', ko) == key_of('/items', {'Accept-Language': 'ko'}), '없으면 ko'
assert key_of('/items?b=2&a=1', ko) == key_of('/items?a=1&b=2', ko), '순서만 다른 주소는 같은 화면'
assert key_of('/items?utm_source=ad&a=1', ko) == key_of('/items?a=1', ko), '광고 표시는 화면과 상관없어요'
assert key_of('/items?a=1', ko) != key_of('/items?a=2', ko)
assert key_of('/items', ko) != key_of('/notice', ko)
assert keepable('/items?page=2', ko, 200) and keepable('/notice', en, 200)
assert not keepable('${PATH}', ko, 200), '사람마다 다른 화면'
assert not keepable('/items', login, 200), '로그인한 사람의 화면에는 이름이 들어 있어요'
assert not keepable('/items', {'Authorization': 'x'}, 200)
assert not keepable('/items', ko, 500), '에러를 기억하면 고친 뒤에도 에러예요'
assert not keepable('/new', ko, 200), '모르는 주소는 기억하지 않는 쪽으로'
print('OK — cache')
`,
    },
    setup: [
      repo('feat: 화면 캐시', {
        'cache.py': `"""앞단 화면 캐시."""


def key_of(path, headers):
    """같은 화면이면 같은 열쇠. 말 (Accept-Language, 없으면 ko) 이 다르면 다른 화면.
    물음표 뒤는 순서와 상관없고, utm_ 으로 시작하는 것은 빼요.

    keepable 은 이 답을 모두가 함께 써도 되면 True: 200 이고, 로그인 (Cookie · Authorization) 이 없고, /items 나 /notice.
    """
${BUG}`,
      }),
      {
        redis: [
          ['SET', `black:page:${PATH}`, `${users[0]} 의 화면`],
          ['SET', `black:page:${PATH}?sort=new`, `${users[1]} 의 화면`],
          ['SET', 'black:page:/items', '상품 목록'],
          ['SET', 'black:page:/notice', '공지'],
          ['SET', `black:sess:${users[0]}`, '로그인'],
        ],
      },
    ],
    steps: [
      lookUp(
        `남의 ${PATH} 화면을 받은 요청 번호 (n)`,
        'seen.txt',
        victims,
        {
          sh: [
            `awk -F, '$3 == "${PATH}" && $5 == "HIT" && $2 != $4 {print $1}' access.csv > answers/seen.txt`,
            'cat answers/seen.txt',
          ],
          hint: `\`head access.csv\`: user 는 부른 사람, page_of 는 화면의 주인이에요. \`awk -F, '$3 == "${PATH}" && $5 == "HIT" && $2 != $4 {print $1}' access.csv > answers/seen.txt\``,
        },
        '로그인하지 않은 사람 (-) 에게도 나갔어요. 신고는 본 사람의 일부만 해요.',
      ),
      fixCode(
        '기억해도 되는 화면만, 화면이 다르면 열쇠도 다르게',
        'cache.py',
        'test_cache.py',
        BUG,
        FIX,
        '`path.partition("?")` 로 나누고, 뒤는 `&` 로 잘라 `utm_` 을 빼고 정렬해요. 열쇠에 말도 넣어요. `keepable` 은 되는 것만 적어요 (주소 둘). 나머지는 모두 False.',
        '안 되는 것을 적으면 새 주소가 생길 때마다 새요. 되는 것을 적으면 새 주소는 저절로 안전해요.',
      ),
      {
        label: `Redis 에 남은 ${PATH} 화면 (?로 시작하는 뒤가 붙은 것까지) 지우기. 상품 · 공지 · 로그인은 그대로`,
        hint:
          '`redis-cli KEYS "black:page:*"` 로 보고 둘만 지워요: ' +
          `\`redis-cli DEL "black:page:${PATH}" "black:page:${PATH}?sort=new"\``,
        check: [
          { redis: { key: `black:page:${PATH}`, exists: false } },
          { redis: { key: `black:page:${PATH}?sort=new`, exists: false } },
          { redis: { key: 'black:page:/items', exists: true } },
          { redis: { key: 'black:page:/notice', exists: true } },
          { redis: { key: `black:sess:${users[0]}`, exists: true } },
        ],
        solve: [
          sh('redis-cli KEYS "black:page:*"'),
          sh(`redis-cli DEL "black:page:${PATH}" "black:page:${PATH}?sort=new"`),
        ],
        note: '코드를 고쳐도 이미 기억한 화면은 그대로 나가요. FLUSHALL 이면 모두 로그아웃돼요.',
      },
      {
        label: '남은 두 화면은 5분만 기억하게 (TTL 300초 이하)',
        hint: '`redis-cli EXPIRE black:page:/items 300`, `redis-cli EXPIRE black:page:/notice 300`',
        check: [
          { redis: { key: 'black:page:/items', ttlMax: 300 } },
          { redis: { key: 'black:page:/notice', ttlMax: 300 } },
        ],
        solve: [sh('redis-cli EXPIRE black:page:/items 300'), sh('redis-cli EXPIRE black:page:/notice 300')],
        note: '영영 기억하면 틀린 것도 영영 틀려요. 짧은 끝은 실수의 크기를 줄여 줘요.',
      },
      lookUp(
        '화면이 다른 사람에게 보인 사람 (page_of 에서, 겹치지 않게)',
        'owners.txt',
        [...new Set(victims.map((v) => LINES[Number(v) - 1]![2]))],
        {
          sh: [
            `awk -F, '$3 == "${PATH}" && $5 == "HIT" && $2 != $4 {print $4}' access.csv | sort -u > answers/owners.txt`,
            'cat answers/owners.txt',
          ],
        },
        '신고한 사람은 본 사람이에요. 정작 보인 사람은 아무것도 몰라요. 이분들께 알려야 해요.',
      ),
      writeDoc(
        `NOTICE.md: 보인 사람에게 보낼 글. 무엇이 ("${PATH}"), 언제까지, "사과" 와 무엇을 고쳤는지`,
        'NOTICE.md',
        [
          `${PATH} 화면이 잠시 다른 분께 보였습니다. 깊이 사과드립니다.`,
          '오늘 막았고, 카드 번호와 비밀번호는 보이지 않았습니다.',
          '이제 로그인한 화면은 함께 쓰는 곳에 두지 않습니다.',
        ],
        [PATH, '사과'],
        '짧고 솔직하게 써요.',
        '개인 정보가 샌 날은 알리는 것까지가 고치는 일이에요.',
      ),
      saveWork(
        ['cache.py', 'test_cache.py', 'NOTICE.md'],
        'fix: 함께 써도 되는 화면만 기억',
        '여전히 빨라요. 상품 화면은 모두에게 같으니까요.',
      ),
    ],
  }
})

// ── 5. 요청 하나 따라가기 ──

export const oneTrace = job((pick) => {
  const hex = (n: number) => ((n * 2654435761) % 4294967296).toString(16).padStart(8, '0')
  const seed = pick(11, 47, 83, 129)
  const T = range(14).map((i) => hex(seed + i * 7))
  const BAD = T[pick(9, 4, 11, 6)]!
  const GUEST = pick('m204', 'm377', 'm518', 'm642')
  /** The payment server's clock is behind the others. */
  const SKEW = pick(7, 12, 5, 9)
  const at = (s: number) => `10:${two(Math.floor(s / 60))}:${two(s % 60)}`
  const slow = pick(21, 24, 18, 27)
  const RETRY = pick(3, 2, 4, 5)
  const gate: string[] = [],
    shop: string[] = [],
    pay: string[] = []
  T.forEach((t, i) => {
    const s = 20 + i * 37
    const bad = t === BAD
    const who = bad ? GUEST : `m${100 + i * 3}`
    gate.push(`${at(s)} gate trace=${t} user=${who} POST /pay`)
    shop.push(`${at(s + 1)} shop trace=${t} stock ok`)
    shop.push(`${at(s + 2)} shop trace=${t} call pay`)
    pay.push(`${at(s + 3 - SKEW)} pay trace=${t} start`)
    pay.push(`${at(s + (bad ? slow : 2) + 3 - SKEW)} pay trace=${t} bank ok ${bad ? `retry=${RETRY}` : 'retry=0'}`)
    shop.push(bad ? `${at(s + 12)} shop trace=${t} WARN pay timeout 10s, cancel` : `${at(s + 6)} shop trace=${t} paid`)
    gate.push(`${at(s + (bad ? 13 : 7))} gate trace=${t} ${bad ? 504 : 200}`)
  })
  const LOG = (xs: string[]) => [...xs].sort().join('\n') + '\n'
  const BUG = `    lines = [l for l in lines if trace in l]
    return sorted(lines)
`
  const FIX = `    out = []
    for line in lines:
        clock, server, *words = line.split()
        if f'trace={trace}' not in words:
            continue
        h, m, s = (int(x) for x in clock.split(':'))
        out.append((h * 3600 + m * 60 + s + late.get(server, 0), line))
    out.sort(key=lambda x: x[0])
    first = out[0][0] if out else 0
    return [(t - first, line) for t, line in out]
`
  return {
    id: 'black-one-trace',
    title: '요청 하나 따라가기',
    summary:
      '손님은 결제가 안 됐다는데 돈은 나갔다. 서버 셋의 로그에서 요청 하나를 꿰어 본다. 시계가 어긋난 서버까지 맞춰서, 무엇이 먼저였는지 밝힌다.',
    rank: 'mid',
    skill: '로그 · Python · 추적',
    chapter: 'linux-logs',
    culture: '요청 하나를 처음부터 끝까지 따라간다',
    names: ['trace.py', 'TIMELINE.md'],
    order: `손님 ${GUEST}가 결제 안 됐다고 화내는데, 결제 서버 로그엔 "bank ok" 래. 우리 잘못 아니네. 손님이 잘못 봤다고 해.`,
    advice:
      '결제가 끝난 때와 가게 서버가 포기한 때, 어느 쪽이 먼저인지 봐요. 그런데 결제 서버 시계가 느려서 로그의 시각을 그대로 믿으면 순서가 거꾸로 보여요.',
    done: [
      '손님이 맞았네. …전화 내가 할게. 이런 건 내가 해야지.',
      '손님 눈에는 실패, 은행에는 성공. 둘 다 맞는 말이었어요. 그 사이를 우리가 찾은 거예요.',
    ],
    files: {
      ...ANSWERS,
      'logs/gate.log': LOG(gate),
      'logs/shop.log': LOG(shop),
      'logs/pay.log': LOG(pay),
      'clocks.txt': `gate: 맞음\nshop: 맞음\npay: ${SKEW}초 느림\n`,
      'test_trace.py': `"""trace.py 테스트. 실행: python3 test_trace.py (테스트는 고치지 마세요)"""
from trace import timeline

lines = [
    '10:00:05 shop trace=ab call pay',
    '09:59:59 pay trace=ab start',
    '10:00:01 gate trace=ab POST /pay',
    '10:00:02 gate trace=abc POST /pay',
    '10:00:09 shop trace=ab paid',
    '10:00:03 shop trace=cd note ab',
]
got = timeline(lines, 'ab', {'pay': 7})
assert [w for _, w in got] == [lines[2], lines[0], lines[1], lines[4]], '늦은 시계만큼 더해서 줄을 세워요'
assert [t for t, _ in got] == [0, 4, 5, 8], '첫 줄부터 몇 초 뒤인지'
assert timeline(lines, 'zz', {}) == []
assert len(timeline(lines, 'abc', {})) == 1, 'ab 와 abc 는 다른 요청이에요'
print('OK — trace')
`,
    },
    setup: [
      repo('feat: 로그 꿰기', {
        'trace.py': `"""로그에서 요청 하나를 꿰어요. 실행: python3 trace.py <trace> <pay 가 느린 초>"""
import sys


def timeline(lines, trace, late):
    """[(첫 줄부터 몇 초 뒤, 줄)] 을 시각순으로.

    lines: 여러 서버의 줄 '시:분:초 서버 trace=… 내용'. late: {서버: 시계가 느린 초} (없으면 0).
    """
${BUG}

if __name__ == '__main__':
    every = []
    for name in ('gate', 'shop', 'pay'):
        every += open(f'logs/{name}.log', encoding='utf-8').read().splitlines()
    for t, line in timeline(every, sys.argv[1], {'pay': int(sys.argv[2])}):
        print(t, line)
`,
      }),
    ],
    steps: [
      lookUp(
        `손님 ${GUEST} 의 결제 요청 번호 (trace)`,
        'trace.txt',
        [BAD],
        { sh: [`grep user=${GUEST} logs/gate.log`] },
        '사람이 아니라 요청에 붙은 번호예요. 이 번호가 서버 셋을 모두 지나가요.',
      ),
      lookUp(
        '가게 서버 (shop) 는 그 요청에 뭐라고 했나: 기다리다 포기한 시각 (시:분:초)',
        'gaveup.txt',
        [at(20 + T.indexOf(BAD) * 37 + 12)],
        { sh: [`grep ${BAD} logs/shop.log`] },
        '10초를 기다리다 취소하고 손님께 실패라고 했어요.',
      ),
      fixCode(
        '시계를 맞추고, 그 요청만, 몇 초 뒤인지',
        'trace.py',
        'test_trace.py',
        BUG,
        FIX,
        '줄을 빈칸으로 나눠 `trace=…` 낱말이 꼭 같은 것만 골라요. 시각을 초로 바꿔 그 서버가 느린 만큼 더하고, 그 값으로 정렬한 다음 첫 줄의 시각을 빼요.',
        '글자로 정렬하면 시계가 어긋난 서버의 줄이 엉뚱한 곳에 끼어요.',
      ),
      lookUp(
        '첫 줄부터 "bank ok" 까지 정말 걸린 초 (clocks.txt 의 느린 초를 넣어서)',
        'bank.txt',
        [slow + 3],
        {
          sh: ['cat clocks.txt', `python3 trace.py ${BAD} ${SKEW}`],
          hint: `\`cat clocks.txt\` 로 pay 가 몇 초 느린지 보고 \`python3 trace.py $(cat answers/trace.txt) 초\`. "bank ok" 줄 맨 앞의 숫자예요.`,
        },
        '돈은 가게가 포기하고 한참 뒤에 나갔어요. 취소했다는 말을 결제 서버는 못 들었어요.',
      ),
      lookUp(
        '결제 서버가 그 요청에서 은행을 다시 부른 횟수',
        'retry.txt',
        [RETRY],
        { sh: [`grep ${BAD} logs/pay.log`] },
        '은행이 느려서 세 번 다시 부르는 동안, 앞의 서버는 이미 떠났어요.',
      ),
      writeDoc(
        'TIMELINE.md: "12초: " (가게가 포기), "' +
          `⟦${slow + 3}¦N⟧초: ` +
          '" (은행 성공), "까닭: ", "할 일: " (환불이 들어가게) 네 줄',
        'TIMELINE.md',
        [
          '12초: 가게 서버가 10초를 기다리다 취소하고 손님께 실패라고 함',
          `${slow + 3}초: 은행이 돈을 보냄 (세 번 만에)`,
          '까닭: 기다리는 시간이 안쪽 (결제) 이 바깥쪽 (가게) 보다 길고, 취소를 알리지 않음',
          '할 일: 이 손님은 오늘 환불. 안쪽이 바깥쪽보다 먼저 포기하게 시간을 맞춤',
        ],
        ['12초: ', `${slow + 3}초: `, '까닭: ', '할 일: ', '환불'],
        '앞에서 구한 숫자를 시간 순서로 적어요.',
        '바깥이 10초면 안쪽은 8초. 안쪽이 먼저 포기해야 "실패" 가 진짜 실패예요.',
        { heads: false },
      ),
      saveWork(
        ['trace.py', 'test_trace.py', 'TIMELINE.md'],
        'feat: 요청 하나 꿰기',
        '다음 문의에는 번호 하나면 5분 안에 답해요.',
      ),
    ],
  }
})

// ── 6. 세 갈래 merge ──

export const threeWay = job((pick) => {
  const FREE = pick(30000, 50000, 40000, 35000)
  const FEE = pick(3000, 2500, 3500, 2800)
  const FAR = pick(4000, 5000, 4500, 3800)
  const MAX = pick(10, 20, 15, 12)
  const HEAD = `"""배송비."""


def fee(total, area, count):
    """total 원어치, 지역, 개수. 배송비를 돌려줘요."""
`
  const BASE = `${HEAD}    if total >= ${FREE}:
        return 0
    return ${FEE}
`
  const JEJU = `${HEAD}    if total >= ${FREE}:
        return 0
    if area == '제주':
        return ${FEE} + ${FAR}
    return ${FEE}
`
  const BULKY = `${HEAD}    boxes = (count + ${MAX - 1}) // ${MAX}
    if total >= ${FREE}:
        return 0
    return ${FEE} * boxes
`
  const RIGHT = `${HEAD}    boxes = (count + ${MAX - 1}) // ${MAX}
    far = ${FAR} * boxes if area == '제주' else 0
    if total >= ${FREE}:
        return far
    return ${FEE} * boxes + far
`
  return {
    id: 'black-three-way',
    title: '둘 다 맞는 두 브랜치',
    summary:
      '제주 배송비와 상자 나누기, 두 브랜치가 같은 함수를 고쳤다. 한쪽을 고르면 다른 쪽이 사라진다. 둘의 뜻을 읽고, 아무도 안 정한 경우를 물어 정하고, 하나로 합친다.',
    rank: 'mid',
    skill: 'Git · 충돌 · Python',
    chapter: 'collab-merge',
    culture: '충돌은 어느 쪽이 아니라 무슨 뜻이었는지로 푼다',
    names: ['fee.py', 'feat/jeju', 'feat/boxes'],
    order: '브랜치 두 개 merge 하는데 충돌 났대. 둘 중에 줄 많은 쪽으로 골라. 많은 게 좋은 거지.',
    advice:
      '한쪽만 남기면 다른 사람이 한 주 동안 한 일이 조용히 사라져요. test_fee.py 에 둘이 함께일 때의 약속이 있어요. 무료 배송이어도 제주 추가금은 상자마다 받는다는 것까지요.',
    done: [
      '줄 많은 쪽으로 했으면 제주도 손님이 공짜였다며? …나 제주도 살까.',
      '두 사람 모두 자기 일이 살아 있다고 좋아해요. merge 는 둘의 약속을 하나로 쓰는 일이에요.',
    ],
    files: {
      ...ANSWERS,
      'test_fee.py': `"""fee.py 테스트. 실행: python3 test_fee.py (테스트는 고치지 마세요)"""
from fee import fee

assert fee(1000, '서울', 1) == ${FEE}
assert fee(${FREE}, '서울', 1) == 0
assert fee(1000, '제주', 1) == ${FEE + FAR}, '제주는 더 받아요'
assert fee(1000, '서울', ${MAX}) == ${FEE} and fee(1000, '서울', ${MAX + 1}) == ${FEE * 2}, '${MAX}개마다 한 상자'
assert fee(1000, '제주', ${MAX + 1}) == ${(FEE + FAR) * 2}, '둘이 함께: 상자마다 제주 추가금'
assert fee(${FREE}, '제주', 1) == ${FAR}, '무료 배송이어도 제주 추가금은 받아요'
assert fee(${FREE}, '제주', ${MAX * 2 + 1}) == ${FAR * 3}
print('OK — fee')
`,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 배송비', files: { 'fee.py': BASE } as Record<string, string> },
            { message: 'feat: 제주 추가금', files: { 'fee.py': JEJU }, branch: 'feat/jeju' },
            {
              message: 'docs: 배송 안내',
              files: { 'README.md': '# 배송비\n' } as Record<string, string>,
              branch: 'main',
            },
            { message: 'feat: 상자마다', files: { 'fee.py': BULKY }, branch: 'feat/boxes' },
          ],
          checkout: 'main',
        },
      },
    ],
    steps: [
      lookUp(
        'feat/jeju 가 제주에 더 받는 돈 (원)',
        'jeju.txt',
        [FAR],
        {
          sh: ['git show feat/jeju:fee.py'],
          hint: '`git show feat/jeju:fee.py` 에서 제주일 때 더하는 두 번째 숫자예요.',
        },
        '합치기 전에 저마다 무엇을 하려 했는지부터 읽어요.',
      ),
      lookUp(
        'feat/boxes 는 몇 개마다 한 상자로 세나',
        'box.txt',
        [MAX],
        { sh: ['git show feat/boxes:fee.py'], hint: '`git show feat/boxes:fee.py` 에서 `//` 뒤의 숫자예요.' },
        '`(count + n - 1) // n` 은 올림이에요.',
      ),
      {
        label: 'feat/jeju 를 main 에 merge (충돌 없이 돼요)',
        hint: '`git switch main` 다음 `git merge feat/jeju`',
        check: [{ gitRef: { ref: 'main', contains: 'feat: 제주 추가금' } }],
        solve: [sh('git switch main'), sh('git merge feat/jeju')],
        note: '첫 번째는 언제나 쉬워요. 두 번째가 만나요.',
      },
      {
        label: 'feat/boxes 를 merge 하고 충돌을 풀어 fee.py 가 test_fee.py 를 통과하게',
        hint: `\`git merge feat/boxes\` 가 멈추면 에디터로 \`fee.py\` 를 열어요. \`<<<<<<<\` 부터 \`>>>>>>>\` 까지를 지우고 한 벌로 써요: 상자 수를 먼저 세고, 제주 추가금은 상자마다 (무료 배송이어도), 기본 요금도 상자마다. \`python3 test_fee.py\``,
        check: [{ pythonPass: 'test_fee.py' }],
        solve: [
          sh('git merge feat/boxes'),
          sh('cat fee.py'),
          // The boxes side as it was, then the two meanings put together in it.
          sh('git show feat/boxes:fee.py > fee.py'),
          edit('fee.py', BULKY.slice(BULKY.indexOf('    if total')), RIGHT.slice(RIGHT.indexOf('    far ='))),
          sh('python3 test_fee.py'),
        ],
        note: '두 쪽을 위아래로 붙이기만 해도 충돌 표시는 없어져요. 그런데 "무료인데 제주" 는 어느 브랜치에도 없던 경우예요.',
      },
      {
        label: 'merge 를 커밋으로 끝내기 (두 브랜치의 커밋이 모두 main 에)',
        hint: '`git add fee.py` 다음 `git commit -m "merge: 제주 추가금과 상자"`',
        check: [
          { gitRef: { ref: 'main', contains: 'feat: 상자마다' } },
          { gitFile: { ref: 'main', file: 'fee.py', contains: ['제주', 'boxes'] } },
          { gitSame: { ref: 'main', file: 'fee.py' } },
        ],
        solve: [sh('git add fee.py'), sh('git commit -m "merge: 제주 추가금과 상자"')],
        note: '`git log` 에 두 사람의 커밋이 다 남아 있어요.',
      },
      {
        label: '함께일 때의 약속이 담긴 test_fee.py 도 커밋하고, 다 쓴 두 브랜치 지우기',
        hint: '`git add test_fee.py`, `git commit -m "test: 배송비 약속"`, `git branch -d feat/jeju`, `git branch -d feat/boxes`',
        check: [
          { gitSame: { ref: 'main', file: 'test_fee.py' } },
          { gitRef: { ref: 'feat/jeju', absent: true } },
          { gitRef: { ref: 'feat/boxes', absent: true } },
        ],
        solve: [
          sh('git add test_fee.py'),
          sh('git commit -m "test: 배송비 약속"'),
          sh('git branch -d feat/jeju'),
          sh('git branch -d feat/boxes'),
        ],
        note: '`-d` 는 merge 가 안 된 브랜치면 거절해요. 그래서 `-D` 보다 안전해요.',
      },
    ],
  }
})

// ── 7. 어느 설정이 이기나 ──

export const whichConfig = job((pick) => {
  const WANT = pick(50, 40, 80, 60)
  const OLD = pick(5, 4, 8, 6)
  const HOST = pick('db-main', 'db-new', 'db-east', 'db-one')
  const WRONG = pick('db-old', 'db-test', 'db-west', 'db-two')
  const DEFAULTS = `pool = 10\nhost = ${WRONG}\ntimeout = 30\ndebug = false\n`
  const PROD = `pool = ${WANT}\nhost = ${HOST}\n`
  const ENV = `APP_POOL=${OLD}\nAPP_DEBUG=0\nAPP_HOST=\n`
  const BUG = `    merged = {}
    for layer in (env, prod, defaults):
        for key, value in layer.items():
            merged[key] = value
    return merged
`
  const FIX = `    merged = {}
    for name, layer in (('defaults', defaults), ('prod', prod), ('env', env)):
        for key, value in layer.items():
            if key not in defaults:
                raise UnknownKey(key)
            if value == '':
                continue
            merged[key] = (value, name)
    return merged
`
  return {
    id: 'black-which-config',
    title: '어느 설정이 이기나',
    summary: `prod.conf 에 커넥션을 ${WANT}개로 적었는데 서버는 다른 숫자로 돈다. 세 겹의 설정 중 무엇이 이기는지 밝히고, 어디서 온 값인지 보이게 하고, 숨어 있던 옛 값을 치운다.`,
    rank: 'mid',
    skill: '설정 · Python · 리눅스',
    chapter: 'docker-images',
    culture: '설정은 값과 함께 어디서 왔는지 보여 준다',
    names: ['config.py', 'conf/prod.conf', '.env'],
    order: `커넥션 ${WANT}개로 늘리라고 했잖아. 파일엔 ${josa(WANT, '이라고', '라고')} 돼 있는데 왜 느려? 파일에 두 번 적으면 되나?`,
    advice:
      '설정은 겹겹이 있어요. 뒤의 것이 앞의 것을 덮어요: 기본값, 운영 파일, 환경 변수. 지금 코드는 거꾸로 덮고 있고, 그걸 고쳐도 환경 변수에 잊힌 옛 값이 하나 더 있어요. 까닭이 둘이에요.',
    done: [
      '한 개 고쳤더니 더 느려지고, 두 개 고쳤더니 빨라졌다? 설정이 제일 무섭다.',
      '이제 서버가 켜질 때 값마다 어디서 왔는지 찍어요. 다음에는 1분이면 찾아요.',
    ],
    files: {
      ...ANSWERS,
      'test_config.py': `"""config.py 테스트. 실행: python3 test_config.py (테스트는 고치지 마세요)"""
from config import UnknownKey, load

d = {'pool': '10', 'host': 'a', 'debug': 'false'}
got = load(d, {'pool': '50'}, {'pool': '7'})
assert got['pool'] == ('7', 'env'), '환경 변수가 가장 세요'
assert got['host'] == ('a', 'defaults')
assert load(d, {'pool': '50'}, {})['pool'] == ('50', 'prod')
assert load(d, {'host': 'b'}, {'host': ''})['host'] == ('b', 'prod'), '빈 값은 "안 정함" 이에요. 덮지 않아요'
assert load(d, {}, {'debug': '0'})['debug'] == ('0', 'env'), '0 은 빈 값이 아니에요'
try:
    load(d, {'pol': '50'}, {})
except UnknownKey as e:
    assert str(e) == 'pol'
else:
    raise AssertionError('잘못 쓴 이름 pol 이 조용히 지나갔어요')
print('OK — config')
`,
    },
    setup: [
      repo('feat: 설정', {
        'conf/defaults.conf': DEFAULTS,
        'conf/prod.conf': PROD,
        '.env': ENV,
        'config.py': `"""설정 세 겹을 하나로. 실행: python3 config.py (값과 어디서 왔는지)"""


class UnknownKey(Exception):
    """defaults 에 없는 이름."""


def load(defaults, prod, env):
    """{이름: (값, 어디서)}. 뒤로 갈수록 세요: defaults < prod < env.

    빈 글자는 "안 정함" 이라 덮지 않아요. defaults 에 없는 이름이면 UnknownKey(이름).
    """
${BUG}

def lines_of(path):
    pairs = [l.split('=', 1) for l in open(path, encoding='utf-8').read().splitlines() if '=' in l]
    return {k.strip(): v.strip() for k, v in pairs}


if __name__ == '__main__':
    env = {k[4:].lower(): v for k, v in lines_of('.env').items() if k.startswith('APP_')}
    for key, value in sorted(load(lines_of('conf/defaults.conf'), lines_of('conf/prod.conf'), env).items()):
        print(key, '=', *(value if isinstance(value, tuple) else (value, '어디서 왔는지 몰라요')))
`,
      }),
    ],
    steps: [
      lookUp(
        '지금 서버가 정말 쓰는 pool 값',
        'now.txt',
        [10],
        { sh: ['python3 config.py'] },
        `파일에는 ${WANT} 인데 기본값 10 이 이겼어요. 코드가 센 것부터 읽고 약한 것으로 덮어요.`,
      ),
      lookUp(
        `prod.conf 말고 pool 을 정하고 있는 다른 파일 (conf/defaults.conf 도 빼고)`,
        'other.txt',
        ['.env'],
        {
          sh: ['ls -a', 'grep -i pool conf/defaults.conf conf/prod.conf .env'],
          hint: '점으로 시작하는 파일은 `ls -a` 로 보여요. `grep -i pool conf/*.conf .env`',
        },
        '작년에 급해서 한 번 넣고 잊은 값이에요. 코드를 고치면 이번에는 이게 이겨요.',
      ),
      fixCode(
        '센 것이 이기고, 어디서 왔는지 남고, 빈 값과 잘못 쓴 이름을 가려내기',
        'config.py',
        'test_config.py',
        BUG,
        FIX,
        '⟦약한 것부터 차례로 덮어요: `(("defaults", defaults), ("prod", prod), ("env", env))`. 값을 `(value, name)` 으로 넣고, `""` 이면 `continue`, defaults 에 없는 이름이면 `raise UnknownKey(key)`.¦약한 것부터 차례로 덮어요: defaults, prod, env. 값은 어디서 왔는지와 함께 넣고, 빈 글자면 건너뛰고, defaults 에 없는 이름이면 `UnknownKey` 예요.⟧',
        '`if not value` 로 쓰면 언젠가 0 도 빈 값이 돼요. 빈 글자만 봐요.',
      ),
      lookUp(
        '코드를 고친 뒤 pool 과 어디서 왔는지 (python3 config.py 의 그 줄 그대로)',
        'after.txt',
        [`pool = ${OLD} env`],
        { sh: ['python3 config.py | grep pool > answers/after.txt', 'cat answers/after.txt'] },
        '더 느려졌어요. 까닭 하나를 고치니 다른 까닭이 드러난 거예요. 여기서 되돌리면 영영 못 찾아요.',
      ),
      {
        label: `.env 에서 옛 APP_POOL 줄을 지우기 (다른 줄은 그대로). pool 은 prod 의 ${josa(WANT, '이', '가')} 되어야 해요`,
        hint: '`sed -i "/^APP_POOL/d" .env` 다음 `python3 config.py`',
        check: [
          { lines: { file: '.env', equals: ['APP_DEBUG=0', 'APP_HOST='] } },
          { file: 'conf/prod.conf', contains: `pool = ${WANT}` },
        ],
        solve: [sh('sed -i "/^APP_POOL/d" .env'), sh('python3 config.py')],
        note: `값을 정하는 곳은 하나여야 해요. .env 에도 ${josa(WANT, '을', '를')} 적으면 다음에 또 갈라져요.`,
      },
      lookUp(
        '이제 host 는 무엇이고 어디서 왔나 (그 줄 그대로)',
        'host.txt',
        [`host = ${HOST} prod`],
        { sh: ['python3 config.py | grep host > answers/host.txt', 'cat answers/host.txt'] },
        `덤으로 하나 더 나왔어요. 어제까지 이 서버는 ${WRONG} 에 붙어 있었어요. 기본값이 이겼으니까요.`,
      ),
      saveWork(
        ['config.py', 'test_config.py', '.env'],
        'fix: 설정이 덮이는 순서',
        '켜질 때 이 표를 로그 첫 줄에 찍어 둬요. 비밀번호 칸만 빼고요.',
      ),
    ],
  }
})

// ── 8. 언제부터 틀렸지 ──

export const sinceWhen = job((pick) => {
  const N = 16
  const BAD = pick(6, 11, 4, 9)
  const RATE = pick('0.1', '0.08', '0.12', '0.05')
  const versions = range(N).map((i) => {
    const math = i < BAD ? 'price - price * RATE' : 'price - price * RATE * count'
    return `"""영수증 (판 ${i + 1})."""

RATE = ${RATE}


def total(price, count, member):
    """한 개 값, 개수, 회원인지. 회원은 ${Number(RATE) * 100}% 깎아요."""
    one = ${math} if member else price
    return round(one * count)
`
  })
  const words = ['영수증 글꼴', '줄 간격', '로고', '도장', '바닥글', '날짜 모양', '가게 이름', '빈 줄']
  const MADE = pick('refactor: 할인 셈 정리', 'feat: 회원 등급 이름', 'refactor: 함수 줄이기', 'fix: 반올림 한 번만')
  const SAY = (i: number) => (i === BAD ? MADE : `style: ${words[i % 8]} ${Math.floor(i / 8) + 1}`)
  const price = 10000
  const RIGHT = Math.round((price - price * Number(RATE)) * 3)
  const STEPS = Math.ceil(Math.log2(N - 1))
  return {
    id: 'black-since-when',
    title: '언제부터 틀렸지',
    summary: `회원이 세 개를 사면 값이 틀린다. 지난달에는 맞았다. 커밋 ${N}개를 반씩 잘라 가며 틀리기 시작한 하나를 찾고, 그것만 되돌리고, 틀린 영수증을 셈한다.`,
    rank: 'mid',
    skill: 'Git · 이분 탐색 · Python',
    chapter: 'git-bugfix',
    culture: '언제부터인지 알면 무엇 때문인지 안다',
    names: ['receipt.py', 'answers/first.txt'],
    order: '회원 영수증이 틀렸대. 지난달 버전으로 통째로 되돌려. 그동안 만든 거? 글꼴이 뭐가 중요해.',
    advice: `한 달 치를 버리지 않아도 돼요. 커밋이 ${N}개면 반씩 잘라 ${STEPS}번이면 찾아요. 맞는 것과 틀린 것을 가르는 시험 하나를 먼저 만들어요.`,
    done: [
      `${N}개를 다 안 보고 ${STEPS}번에 찾았다고? 나는 숫자 맞히기도 못 하는데.`,
      '메시지는 "정리" 였어요. 커밋 메시지가 아니라 시험이 범인을 말해 줬어요.',
    ],
    files: {
      ...ANSWERS,
      'check.py': `"""지금 폴더의 receipt.py 가 맞는지. 실행: python3 check.py"""
from receipt import total

ok = total(${price}, 3, True) == ${RIGHT} and total(${price}, 1, True) == ${Math.round(price - price * Number(RATE))} and total(${price}, 3, False) == ${price * 3}
print('맞음' if ok else '틀림')
`,
    },
    setup: [
      {
        git: {
          commits: versions.map((v, i) => ({ message: SAY(i), files: { 'receipt.py': v } })),
          tags: Object.fromEntries(range(N).map((i) => [`v${i + 1}`, i])),
        },
      },
    ],
    steps: [
      lookUp(
        `main 의 receipt.py 가 셈한 total(${price}, 3, True)`,
        'now.txt',
        [Math.round((price - price * Number(RATE) * 3) * 3)],
        {
          sh: [
            `python3 -c "from receipt import total; print(total(${price}, 3, True))" > answers/now.txt`,
            'python3 check.py',
          ],
        },
        `맞는 값은 ${RIGHT} 이에요. 한 개만 사면 맞아서 아무도 몰랐어요.`,
      ),
      lookUp(
        `반씩 자르기: 가운데인 v${josa(N / 2, '은', '는')} 맞나 틀리나 ("맞음" 또는 "틀림")`,
        'half.txt',
        [N / 2 - 1 < BAD ? '맞음' : '틀림'],
        {
          sh: [
            `git checkout v${N / 2} -- receipt.py`,
            'python3 check.py > answers/half.txt',
            'cat answers/half.txt',
            'git checkout main -- receipt.py',
          ],
        },
        '이 한 번으로 볼 것이 반으로 줄어요.',
      ),
      lookUp(
        '틀리기 시작한 첫 태그 (v…)',
        'first.txt',
        [`v${BAD + 1}`],
        {
          sh: [
            `git checkout v${BAD} -- receipt.py`,
            'python3 check.py',
            `git checkout v${BAD + 1} -- receipt.py`,
            'python3 check.py',
            'git checkout main -- receipt.py',
          ],
          hint: '맞음이면 뒤쪽 반, 틀림이면 앞쪽 반을 다시 갈라요. `git checkout v숫자 -- receipt.py` (그 파일만 그때 것으로), `python3 check.py` 를 되풀이해서, 바로 앞은 맞고 자기는 틀린 태그를 찾아요. 끝나면 `git checkout main -- receipt.py` 로 되돌려요',
        },
        '바로 앞은 맞고 여기는 틀려요. 둘 다 확인해야 "첫" 이라고 말할 수 있어요.',
      ),
      lookUp(
        '그 커밋의 메시지 (첫 줄 그대로)',
        'message.txt',
        [SAY(BAD)],
        { sh: [`git log --oneline v${BAD}..v${BAD + 1}`, `git diff v${BAD} v${BAD + 1}`] },
        '"정리" 라서 아무도 리뷰에서 안 봤어요. 셈이 바뀌는 정리는 정리가 아니에요.',
      ),
      {
        label:
          'main 에서 receipt.py 의 셈만 바로잡아 check.py 가 "맞음" 이 되게 (맨 위 판 번호는 그대로), check.py 와 함께 커밋',
        hint: `\`git diff v앞 v첫\` 에서 뺀 부분 (\`* count\`) 만 지워요. 나머지 새 커밋은 살아 있어야 해요. \`python3 check.py\`, \`git add receipt.py check.py\`, \`git commit -m "fix: 회원 할인은 한 개마다 한 번"\``,
        check: [
          { gitFile: { ref: 'main', file: 'receipt.py', contains: [`판 ${N}`, 'price - price * RATE if'] } },
          { gitSame: { ref: 'main', file: 'receipt.py' } },
          { gitSame: { ref: 'main', file: 'check.py' } },
        ],
        solve: [
          edit('receipt.py', 'RATE * count', 'RATE'),
          sh('python3 check.py'),
          sh('git add receipt.py check.py'),
          sh('git commit -m "fix: 회원 할인은 한 개마다 한 번"'),
        ],
        note: '한 달 치 다른 일은 그대로 두고 한 줄만 고쳤어요. 시험도 함께 남겨서 다음에는 바로 걸려요.',
      },
      lookUp(
        `${price}원짜리를 세 개 산 회원이 덜 낸 돈 (원)`,
        'less.txt',
        [RIGHT - Math.round((price - price * Number(RATE) * 3) * 3)],
        {
          sh: [`python3 -c "from receipt import total; print(total(${price}, 3, True))"`, 'cat answers/now.txt'],
          hint: '고친 뒤의 값에서 `cat answers/now.txt` 의 값을 빼요.',
        },
        '손님이 덜 낸 것은 우리 잘못이라 다시 받지 않아요. 대신 얼마인지는 알고 있어야 해요.',
      ),
    ],
  }
})

export const moreMid3: Dealt[] = [
  driftedApi,
  slowSearch,
  loopedOrg,
  mixedCache,
  oneTrace,
  threeWay,
  whichConfig,
  sinceWhen,
]
