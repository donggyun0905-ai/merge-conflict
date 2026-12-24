import { readConnect, saveConnect } from '../cdc/engine'
import { readState as readHdfs, saveState as saveHdfs } from '../hdfs/engine'
import { forgetTable, keyOf, readMetastore } from '../hive/engine'
import { withKafka } from '../kafka/engine'
import { parseAm, receiversFor } from '../metrics/alertmanager'
import { RULES_DIR, evalRule, readLoaded } from '../metrics/rules'
import { allSeries, nowSec } from '../metrics/series'
import type { Workspace } from '../terminal/workspace'
import {
  ANSWERS,
  csv,
  edit,
  fixCode,
  job,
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
} from './black/parts'
import { BS, TODO, readme } from './leadBuild1'

/** 리드의 큰 개발 업무, 뒤의 다섯: 이력 · 품질 문지기 · 한 번만 주는 쿠폰 · SLO 알림 · 늦게 온 자료. */

// ── 6. CDC → 이력 표 (SCD2) ──

const memberHistory = job((pick) => {
  const TABLE = 'lead_members'
  const HIST = 'lead_member_history'
  const CONN = 'lead-members'
  const TOPIC = `lead.public.${TABLE}`
  const C = 'http://connect:8083'
  const [m, askDay] = pick([8, 13], [5, 10], [10, 19], [3, 16])
  const on = (d: number) => `2026-${two(m)}-${two(d)}`
  const FIRST = on(1)
  const shift = pick(0, 1, 2, 3)
  const members = range(12).map((i) => ({ id: i + 1, grade: (i + 4 - shift) % 4 === 2 ? 'GOLD' : 'BASIC' }))
  const changes = [
    { id: 3 + shift, grade: 'VIP', status: 'active', on: on(5) },
    { id: 7 + shift, grade: 'BASIC', status: 'active', on: on(9) },
    { id: 5 + shift, grade: 'GOLD', status: 'active', on: on(11) },
    { id: 3 + shift, grade: 'VIP', status: 'left', on: on(14) },
    { id: 7 + shift, grade: 'VIP', status: 'active', on: on(18) },
    { id: 9 + shift, grade: 'GOLD', status: 'active', on: on(20) },
    { id: 5 + shift, grade: 'BASIC', status: 'left', on: on(22) },
  ]
  const history = members.flatMap((m) => {
    const out: { id: number; grade: string; from: string; to: string }[] = [
      { id: m.id, grade: m.grade, from: FIRST, to: '9999-12-31' },
    ]
    for (const c of changes.filter((x) => x.id === m.id)) {
      out.at(-1)!.to = c.on
      if (c.status === 'active') out.push({ id: m.id, grade: c.grade, from: c.on, to: '9999-12-31' })
    }
    return out
  })
  const vipOn = (day: string) => history.filter((h) => h.grade !== 'BASIC' && h.from <= day && day < h.to).length
  const ASK = on(askDay)
  const CREATE = `curl -s -X POST ${C}/connectors -H 'Content-Type: application/json' -d @connector.json`
  const JSON_FIX = `    "topic.prefix": "lead",
    "table.include.list": "public.${TABLE}",
    "column.exclude.list": "public.${TABLE}.email"
`
  const JSON_TODO = `    "topic.prefix": "lead"
`
  const events = (ws: Workspace) =>
    withKafka(ws.disk, (k) =>
      (k.d.topics[TOPIC]?.parts ?? []).flatMap((p) =>
        p.recs.map((r) => JSON.parse(r.v) as { op: string; before: unknown; after: Record<string, unknown> | null }),
      ),
    )
  return {
    id: 'lead-build-member-history',
    title: '회원 등급의 역사 만들기',
    summary: `"${m}월 ${askDay}일에 GOLD 이상이 몇 명이었지?" 에 아무도 답하지 못한다. 표에는 지금 모습만 있어서다. 변경을 CDC 로 흘려 받아, 언제부터 언제까지 어떤 등급이었는지 남는 이력 표를 만든다.`,
    rank: 'lead',
    skill: 'Kafka · CDC · SQL · Python',
    chapter: 'cdc',
    culture: '',
    names: [CONN, TOPIC, HIST],
    order:
      '마케팅이 지난달 등급별 숫자를 물었는데 못 줬다. 지금 값만 덮어쓰니 그렇다. 앞으로는 지난 어느 날이든 물으면 답이 나오게 만들어라. 이메일은 밖으로 내보내지 마라.',
    advice:
      '한 줄에 "언제부터, 언제까지" 를 두는 방식 (SCD2) 이에요. 끝나는 날은 그날을 포함하지 않게 정하면 기간이 겹치거나 비지 않아요. 등급이 그대로인 변경에는 줄을 새로 만들지 말고요.',
    done: [
      '지난달 숫자를 1초 만에 줬다. 앞으로도 계속 답할 수 있다는 게 크다.',
      'SCD2 와 CDC 는 데이터 엔지니어 면접에서 나란히 나와요. 둘을 이어 본 경험은 귀해요.',
    ],
    files: {
      ...ANSWERS,
      'test_history.py': `"""history.py 테스트. 실행: python3 test_history.py (테스트는 고치지 마세요)"""
from history import END, build


def ev(op, id, grade, on, status='active'):
    return {'op': op, 'before': None, 'after': {'id': id, 'grade': grade, 'status': status, 'changed_on': on}}


assert build([]) == []
assert build([ev('r', 1, 'BASIC', '2026-01-01')]) == [(1, 'BASIC', '2026-01-01', END)]
assert build([ev('r', 1, 'BASIC', '2026-01-01'), ev('u', 1, 'VIP', '2026-01-05')]) == [
    (1, 'BASIC', '2026-01-01', '2026-01-05'), (1, 'VIP', '2026-01-05', END)], '앞 기간이 끝나는 날에 새 기간이 시작'
assert build([ev('r', 1, 'BASIC', '2026-01-01'), ev('u', 1, 'BASIC', '2026-01-05')]) == [
    (1, 'BASIC', '2026-01-01', END)], '등급이 그대로면 줄을 늘리지 않아요'
assert build([ev('r', 1, 'VIP', '2026-01-01'), ev('u', 1, 'VIP', '2026-01-09', 'left')]) == [
    (1, 'VIP', '2026-01-01', '2026-01-09')], '탈퇴하면 기간을 닫기만'
one = [ev('r', 1, 'BASIC', '2026-01-01'), ev('u', 1, 'VIP', '2026-01-05')]
assert build(one + one[1:]) == build(one), '같은 이벤트가 두 번 와도 같아요'
got = build([ev('r', 2, 'GOLD', '2026-01-01'), ev('r', 1, 'BASIC', '2026-01-01'), ev('u', 2, 'VIP', '2026-01-03')])
assert [r[0] for r in got] == [1, 2, 2], '회원 번호, 시작한 날 순서로'
print('OK — history')
`,
      'changes.sql': `-- ${m}월에 앱에서 일어난 일 (연습용으로 한 번에)
${changes.map((c) => `UPDATE ${TABLE} SET grade = '${c.grade}', status = '${c.status}', changed_on = '${c.on}' WHERE id = ${c.id};`).join('\n')}
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'events.jsonl\nhistory.sql\nchanges.sql\nanswers/\n__pycache__/\n',
        'connector.json': `{
  "name": "${CONN}",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "db-01",
    "database.port": "5432",
    "database.user": "debezium",
    "database.password": "dbz",
    "database.dbname": "postgres",
${JSON_TODO}  }
}
`,
        'history.py': `"""CDC 이벤트로 등급 이력 (SCD2) 만들기. 실행: python3 history.py > history.sql"""
import json

END = '9999-12-31'


def build(events):
    """[(id, grade, valid_from, valid_to)]. valid_to 는 그날을 포함하지 않고, 지금도 그대로면 END."""
${TODO}

if __name__ == '__main__':
    events = [json.loads(line) for line in open('events.jsonl', encoding='utf-8') if line.startswith('{')]
    print('DELETE FROM ${HIST};')
    for id, grade, start, end in build(events):
        print(f"INSERT INTO ${HIST} VALUES ({id}, '{grade}', '{start}', '{end}');")
`,
      }),
      {
        prepare: async (disk) => {
          const s = await readConnect(disk)
          delete s.connectors[CONN]
          await saveConnect(disk, s)
          await withKafka(disk, (k) => {
            if (k.d.topics[TOPIC]) k.deleteTopic(TOPIC)
          })
        },
      },
      {
        sql: `DROP TABLE IF EXISTS ${TABLE}, ${HIST};
CREATE TABLE ${TABLE} (id integer PRIMARY KEY, email text, grade text NOT NULL, status text NOT NULL, changed_on text NOT NULL);
INSERT INTO ${TABLE} VALUES ${values(members.map((m) => [m.id, `m${m.id}@example.com`, m.grade, 'active', FIRST]))}`,
      },
    ],
    steps: [
      {
        label: `${TABLE} 에 REPLICA IDENTITY FULL 을 주고, connector.json 을 채워 (이 표만, email 은 빼고) 커넥터 ${CONN} 만들기 (Kafka Connect 는 ${C})`,
        hint: `\`psql -c "ALTER TABLE ${TABLE} REPLICA IDENTITY FULL"\`. connector.json 에 \`"table.include.list": "public.${TABLE}"\`, \`"column.exclude.list": "public.${TABLE}.email"\`. \`${CREATE}\``,
        check: [
          { sql: `SELECT relreplident::text AS r FROM pg_class WHERE relname = '${TABLE}'`, rows: [['f']] },
          {
            state: async (ws) => {
              const conn = (await readConnect(ws.disk)).connectors[CONN]
              const got = (await events(ws)).filter((e) => e.op === 'r')
              return (
                conn?.state === 'RUNNING' && got.length === members.length && got.every((e) => !('email' in e.after!))
              )
            },
          },
        ],
        solve: [
          sh(`psql -c "ALTER TABLE ${TABLE} REPLICA IDENTITY FULL"`),
          edit('connector.json', JSON_TODO, JSON_FIX),
          sh(CREATE),
          sh(`curl -s ${C}/connectors/${CONN}/status`),
        ],
        note: '만들자마자 지금 모습 (스냅샷, op r) 이 먼저 온다. 이력의 첫 줄은 여기서 나온다.',
      },
      {
        label: `${m}월의 변경 (changes.sql) 을 일으키고, 토픽의 이벤트를 처음부터 events.jsonl 로 받기`,
        hint: `\`psql -f changes.sql\` 다음 \`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 > events.jsonl\``,
        check: [
          {
            state: async (ws, dir) => {
              if (!(await ws.disk.exists(`${dir}/events.jsonl`))) return false
              const lines = (await ws.disk.readText(`${dir}/events.jsonl`)).split('\n').filter((l) => l.startsWith('{'))
              return (
                lines.length >= members.length + changes.length && lines.some((l) => l.includes(changes.at(-1)!.on))
              )
            },
          },
        ],
        solve: [
          sh('psql -f changes.sql'),
          sh(`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 > events.jsonl`),
          sh('tail -2 events.jsonl'),
        ],
        note: '표에는 마지막 모습만 남았지만, 토픽에는 바뀐 순간이 모두 있다.',
      },
      fixCode(
        '⟦이벤트를 기간으로 바꾸기¦등급이 언제부터 언제까지였는지 모른다⟧',
        'history.py',
        'test_history.py',
        TODO,
        `    rows = {}
    for e in events:
        now = e['after']
        mine = rows.setdefault(now['id'], [])
        open_ = mine[-1] if mine and mine[-1][3] == END else None
        if open_ and (now['status'] == 'left' or open_[1] != now['grade']):
            open_[3] = now['changed_on']
            open_ = None
        elif open_:
            continue
        if now['status'] != 'left':
            mine.append([now['id'], now['grade'], now['changed_on'], END])
    return [tuple(r) for id in sorted(rows) for r in rows[id]]
`,
        '회원마다 목록을 두고, 마지막 줄이 열려 있으면 (END) 등급이 바뀌거나 탈퇴할 때 그날로 닫아요. 탈퇴가 아니면 새 줄을 열어요.',
        '끝나는 날과 시작하는 날이 같고, 끝나는 날은 포함하지 않는다. 그래서 어느 날을 물어도 한 회원은 많아야 한 줄이다.',
      ),
      {
        label: `표 ${HIST} (id, grade, valid_from, valid_to) 를 만들고 이력 올리기`,
        hint: `DB 에서 \`CREATE TABLE ${HIST} (id integer, grade text, valid_from date, valid_to date, PRIMARY KEY (id, valid_from))\`. 터미널에서 \`python3 history.py > history.sql\`, \`psql -f history.sql\``,
        check: [
          {
            sql: `SELECT id, grade, valid_from::text AS a, valid_to::text AS b FROM ${HIST} ORDER BY id, valid_from`,
            rows: history.map((h) => [String(h.id), h.grade, h.from, h.to]),
          },
        ],
        solve: [
          sql(
            `CREATE TABLE ${HIST} (id integer, grade text, valid_from date, valid_to date, PRIMARY KEY (id, valid_from))`,
          ),
          sh('python3 history.py > history.sql'),
          sh('psql -f history.sql'),
          sql(`SELECT * FROM ${HIST} WHERE id IN (${3 + shift}, ${5 + shift}, ${7 + shift}) ORDER BY id, valid_from`),
        ],
        note: '이벤트에서 언제든 다시 만들 수 있다. 계산을 고치면 지우고 새로 만들면 된다.',
      },
      lookUp(
        `${ASK} 에 GOLD 이상 (GOLD · VIP) 이던 회원 수`,
        'then.txt',
        [vipOn(ASK)],
        {
          sql: `SELECT count(*) AS n FROM ${HIST} WHERE grade IN ('GOLD', 'VIP') AND valid_from <= '${ASK}' AND '${ASK}' < valid_to`,
        },
        `지금 표에 물었다면 ${
          members.filter((m) => {
            const c = changes.filter((x) => x.id === m.id).at(-1)
            return (c?.status ?? 'active') === 'active' && (c?.grade ?? m.grade) !== 'BASIC'
          }).length
        }명이라고 했을 것이다. 지난 일을 지금 표에 물으면 안 된다.`,
      ),
      readme({
        problem: '지난 어느 날의 등급별 회원 수에 답할 수 없었다',
        choice: 'Debezium 으로 변경을 받아 SCD2 이력 표로. 이메일은 토픽에 나가지 않게',
        result: `회원 ${members.length}명, 변경 ${changes.length}번이 이력 ${history.length}줄로. 같은 이벤트가 두 번 와도 같다`,
        next: '날마다 전체를 다시 만든다. 이벤트가 많아지면 새 이벤트만 이어 붙여야 한다',
      }),
      saveWork(
        ['connector.json', 'history.py', 'README.md'],
        'feat: 회원 등급 이력',
        '이벤트 파일은 넣지 않는다. 회원 자료는 저장소에 있을 것이 아니다.',
      ),
    ],
  }
})

// ── 7. DuckDB: 틀린 파일을 막는 문지기 ──

const qualityGate = job((pick) => {
  const BAD = '2026-09-14'
  const GOOD = '2026-09-15'
  const stores = pick(
    ['S01', 'S02', 'S03', 'S04'],
    ['A11', 'A12', 'A13', 'A14'],
    ['K21', 'K22', 'K23', 'K24'],
    ['P05', 'P06', 'P07', 'P08'],
  )
  const WHO = pick('S99', 'B12', 'K99', 'Q05')
  const [gone, odd, minus, again] = pick(
    [
      [3, 9, 22, 30],
      [5, 17],
      [7, 13, 28],
      [2, 20],
    ],
    [
      [4, 12, 31],
      [8, 15, 26, 33],
      [6, 19],
      [1, 23, 35],
    ],
    [[2, 10, 18, 25, 37], [7, 29, 34], [5, 14, 21, 32], [0]],
    [[6, 16, 27, 38], [3], [9, 11, 24, 30, 36], [4, 19, 28, 33]],
  )
  const rows = (k: number) =>
    range(40).map(
      (i) =>
        [`${k}-${i + 1}`, stores[(i * 3 + k) % 4]!, 1000 * (1 + ((i * 7 + k) % 9))] as [
          string,
          string,
          number | string,
        ],
    )
  const good = rows(2)
  good[11]![1] = ''
  const bad = rows(1)
  for (const i of gone!) bad[i]![1] = ''
  for (const i of odd!) bad[i]![1] = WHO
  for (const i of minus!) bad[i]![2] = -500
  for (const i of again!) bad.push([...bad[i]!])
  const found = {
    duplicate_id: again!.length,
    no_store: gone!.length,
    unknown_store: odd!.length,
    bad_amount: minus!.length,
  }
  const CHECKS_TODO = `-- today.csv 를 검사해 result.csv (rule,n) 로. 규칙마다 한 줄, 0건이어도 한 줄
-- duplicate_id: 겹친 줄 수 (전체 - 서로 다른 id) · no_store: 매장이 빈 줄
-- unknown_store: 매장은 적혀 있는데 stores.csv 에 없는 줄 · bad_amount: 0 이하
`
  const CHECKS = `COPY (
  WITH t AS (SELECT * FROM read_csv('today.csv', header = true, all_varchar = true))
  SELECT 'duplicate_id' AS rule, count(*) - count(DISTINCT id) AS n FROM t
  UNION ALL
  SELECT 'no_store', count(*) FROM t WHERE COALESCE(store, '') = ''
  UNION ALL
  SELECT 'unknown_store', count(*) FROM t WHERE store <> '' AND store NOT IN (SELECT store FROM read_csv('stores.csv', header = true))
  UNION ALL
  SELECT 'bad_amount', count(*) FROM t WHERE CAST(amount AS INTEGER) <= 0
) TO 'result.csv' (HEADER);
`
  const PUBLISH_TODO = `# 쓰기: bash publish.sh 2026-09-14
# in/날짜.csv → today.csv → 검사 (checks.sql) → 문지기 (gate.py) → published/날짜.csv. 하나라도 지면 멈추기
`
  return {
    id: 'lead-build-quality-gate',
    title: '틀린 파일을 막는 문지기',
    summary:
      '제휴 매장의 주문 파일이 매일 오는데 겹친 줄, 없는 매장, 마이너스 금액이 섞여 온다. 내보내기 전에 DuckDB 로 검사하고, 정한 선을 넘으면 스스로 멈추는 문지기를 만든다.',
    rank: 'lead',
    skill: 'DuckDB · Python · 셸 스크립트',
    chapter: 'data-quality',
    culture: '',
    names: ['checks.sql', 'gate.py', 'publish.sh', 'published/'],
    order:
      '틀린 숫자가 나간 다음에 고치는 일이 이번 달만 세 번이다. 나가기 전에 막아라. 그렇다고 한 줄 비었다고 하루 치를 다 막으면 그것도 일이 안 된다. 선을 정해라.',
    advice:
      '검사 (세는 일) 와 판단 (막을지 정하는 일) 을 나눠요. 세는 건 SQL 이, 선은 표로 두면 숫자 하나로 바꿀 수 있어요. 마지막은 종료 코드예요. 문지기가 1 로 끝나야 스크립트가 멈춰요.',
    done: [
      '오늘 하나 막았다. 고객이 아니라 우리가 먼저 안 건 처음이다.',
      '"데이터 품질을 어떻게 지켰나요" 라는 질문에 이 문지기 이야기를 하면 돼요. 어디에 선을 그었는지까지요.',
    ],
    files: {
      ...ANSWERS,
      [`in/${BAD}.csv`]: csv('id,store,amount', bad),
      [`in/${GOOD}.csv`]: csv('id,store,amount', good),
      'stores.csv': csv(
        'store,name',
        stores.map((s, i) => [s, ['강남', '판교', '홍대', '성수'][i]!]),
      ),
      'limits.csv': 'rule,max\nduplicate_id,0\nno_store,2\nunknown_store,0\nbad_amount,0\n',
      'test_gate.py': `"""gate.py 테스트. 실행: python3 test_gate.py (테스트는 고치지 마세요)"""
from gate import blocked

limits = {'a': 0, 'b': 2}
assert blocked({'a': 0, 'b': 0}, limits) == []
assert blocked({'a': 0, 'b': 2}, limits) == [], '딱 선까지는 돼요'
assert blocked({'a': 1, 'b': 3}, limits) == ['a: 1건 (0건까지)', 'b: 3건 (2건까지)']
assert blocked({'b': 0}, limits) == ['a: 검사 결과가 없어요'], '검사를 안 했는데 통과시키면 안 돼요'
assert blocked({'a': 0, 'b': 0, 'c': 9}, limits) == ['c: 선이 정해지지 않았어요']
print('OK — gate')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'in/\ntoday.csv\nresult.csv\npublished/\nanswers/\n__pycache__/\n',
        'checks.sql': CHECKS_TODO,
        'publish.sh': PUBLISH_TODO,
        'gate.py': `"""result.csv 를 limits.csv 와 견주어, 선을 넘으면 까닭을 적고 종료 코드 1."""
import csv
import sys


def blocked(counts, limits):
    """막는 까닭의 목록. limits 의 차례대로, 다음에 선이 없는 규칙. 다 괜찮으면 []."""
${TODO}

if __name__ == '__main__':
    counts = {r['rule']: int(r['n']) for r in csv.DictReader(open('result.csv', encoding='utf-8'))}
    limits = {r['rule']: int(r['max']) for r in csv.DictReader(open('limits.csv', encoding='utf-8'))}
    why = blocked(counts, limits)
    print('\\n'.join(why) or '통과')
    sys.exit(1 if why else 0)
`,
      }),
    ],
    steps: [
      lookUp(
        `${BAD} 파일에서 stores.csv 에 없는 매장 번호`,
        'who.txt',
        [WHO],
        {
          sh: [
            `duckdb -c "SELECT store, count(*) AS n FROM read_csv('in/${BAD}.csv') WHERE store NOT IN (SELECT store FROM read_csv('stores.csv')) GROUP BY store"`,
          ],
        },
        '규칙을 쓰기 전에 자료부터 본다. 본 적 없는 잘못은 규칙으로 쓸 수 없다.',
      ),
      {
        label: `checks.sql 을 써서 규칙 넷 (duplicate_id · no_store · unknown_store · bad_amount) 의 건수를 result.csv 로 (${BAD} 파일로)`,
        hint: `\`cp in/${BAD}.csv today.csv\`. \`COPY (SELECT 'duplicate_id' AS rule, count(*) - count(DISTINCT id) AS n FROM … UNION ALL …) TO 'result.csv' (HEADER);\` 를 쓰고 \`cat checks.sql | duckdb\``,
        check: [
          {
            state: async (ws, dir) => {
              const sqlText = await ws.disk.readText(`${dir}/checks.sql`)
              if (!Object.keys(found).every((r) => new RegExp(`^[^-].*'${r}'`, 'm').test(sqlText))) return false
              if (!(await ws.disk.exists(`${dir}/result.csv`))) return false
              const got = await ws.disk.readText(`${dir}/result.csv`)
              // Of either day: the later steps run the checks again.
              return [found, { duplicate_id: 0, no_store: 1, unknown_store: 0, bad_amount: 0 }].some((day) =>
                Object.entries(day).every(([r, n]) => got.includes(`${r},${n}\n`)),
              )
            },
          },
        ],
        solve: [
          sh(`cp in/${BAD}.csv today.csv`),
          edit('checks.sql', CHECKS_TODO, CHECKS),
          sh('cat checks.sql | duckdb'),
          sh('cat result.csv'),
        ],
        note: '0건인 규칙도 한 줄을 남긴다. 줄이 없으면 괜찮은 것인지 안 본 것인지 알 수 없다.',
      },
      fixCode(
        '⟦선을 넘은 규칙과 까닭 모으기¦틀린 파일도 지나간다⟧',
        'gate.py',
        'test_gate.py',
        TODO,
        `    why = []
    for rule, most in limits.items():
        if rule not in counts:
            why.append(f'{rule}: 검사 결과가 없어요')
        elif counts[rule] > most:
            why.append(f'{rule}: {counts[rule]}건 ({most}건까지)')
    return why + [f'{rule}: 선이 정해지지 않았어요' for rule in counts if rule not in limits]
`,
        'limits 를 차례로 돌며 counts 에 없으면 "검사 결과가 없어요", 넘으면 "a: 1건 (0건까지)". 마지막에 limits 에 없는 규칙.',
        '모르는 것은 통과시키지 않는다. 검사가 조용히 빠졌을 때 가장 위험하다.',
      ),
      {
        label: `publish.sh 를 쓰고 ${BAD} 와 ${GOOD} 를 내보내기: 앞의 것은 막히고 뒤의 것만 published/ 에`,
        hint: `\`set -e\`, \`cp in/$1.csv today.csv\`, \`cat checks.sql | duckdb\`, \`python3 gate.py\`, \`mkdir -p published\`, \`cp today.csv published/$1.csv\`. \`bash publish.sh ${BAD}\` 와 \`bash publish.sh ${GOOD}\``,
        check: [
          { file: 'publish.sh', contains: 'gate.py' },
          { file: `published/${BAD}.csv`, missing: true },
          { file: `published/${GOOD}.csv`, equals: csv('id,store,amount', good) },
        ],
        solve: [
          edit(
            'publish.sh',
            PUBLISH_TODO,
            `# 쓰기: bash publish.sh 2026-09-14
set -e
cp in/$1.csv today.csv
cat checks.sql | duckdb
python3 gate.py
mkdir -p published
cp today.csv published/$1.csv
echo "$1 내보냄"
`,
          ),
          sh(`bash publish.sh ${BAD}`),
          sh(`bash publish.sh ${GOOD}`),
          sh('ls published'),
        ],
        note: '좋은 날에도 매장이 빈 줄이 하나 있었다. 두 줄까지는 봐주기로 정했으니 나간다. 선이 표에 있어서 누구나 볼 수 있다.',
      },
      writeDoc(
        `REJECT.md 에 제휴 매장에 보낼 말: 날짜 · 까닭 (규칙마다 건수, 모르는 매장은 번호까지) · 부탁`,
        'REJECT.md',
        [
          `날짜: ${BAD}`,
          `까닭: 겹친 줄 ${found.duplicate_id}건, 매장 없음 ${found.no_store}건, 모르는 매장 ${WHO} ${found.unknown_store}건, 0원 이하 ${found.bad_amount}건`,
          '부탁: 고친 파일을 같은 이름으로 다시 보내 주세요',
        ],
        [`날짜: ${BAD}`, '까닭:', WHO, '부탁:'],
        '세 줄. 건수는 bash publish.sh 가 말해 준 것 그대로요.',
        '막기만 하면 내일도 막는다. 만드는 쪽이 고칠 수 있게 줄 수까지 알려 준다.',
      ),
      readme({
        problem: '틀린 제휴 자료가 그대로 나가 한 달에 세 번 고쳐 보냈다',
        choice: 'DuckDB 로 세고, 선은 limits.csv 로, 넘으면 종료 코드 1 로 멈춤',
        result: '규칙 네 개로 틀린 하루를 막고, 멀쩡한 하루는 그대로 내보냄',
        next: '평소보다 줄 수가 확 줄어든 날은 못 잡는다. 지난주와 견주는 규칙이 필요하다',
      }),
      saveWork(
        ['checks.sql', 'gate.py', 'publish.sh', 'REJECT.md', 'README.md'],
        'feat: 내보내기 전 문지기',
        '다음에 새 잘못을 만나면 규칙 한 줄과 선 한 줄을 더한다.',
      ),
    ],
  }
})

// ── 8. PostgreSQL · Python: 눌러도 눌러도 한 장 ──

const couponOnce = job((pick) => {
  const CAMP = pick('autumn', 'spring', 'winter', 'summer')
  const SEASON = pick('가을', '봄', '겨울', '여름')
  const LIMIT = pick(15, 12, 14, 10)
  const [turn, twiceAt] = pick([7, 1], [3, 2], [9, 0], [11, 3])
  // [request, member]: the app sends a request again when the answer is late.
  const first = range(26).map((i) => ({ req: `r-${101 + i}`, member: 1 + ((i * turn) % 20) }))
  const calls = first.flatMap((c, i) => (i % 5 === twiceAt ? [c, c] : [c])).concat(first[3]!, first[8]!)
  const run = (() => {
    const seen = new Map<string, string>()
    const has = new Set<number>()
    for (const c of calls) {
      if (seen.has(c.req)) continue
      const r = has.has(c.member) ? 'already' : has.size >= LIMIT ? 'soldout' : 'ok'
      if (r === 'ok') has.add(c.member)
      seen.set(c.req, r)
    }
    return { seen, has }
  })()
  const SCHEMA_TODO = `-- 표 셋: lead_coupon_stock (campaign, left_n) · lead_coupon_issued (campaign, member) · lead_coupon_requests (req, result)
`
  const SCHEMA = `CREATE TABLE lead_coupon_stock (campaign text PRIMARY KEY, left_n integer NOT NULL CHECK (left_n >= 0));
CREATE TABLE lead_coupon_issued (campaign text, member integer, PRIMARY KEY (campaign, member));
CREATE TABLE lead_coupon_requests (req text PRIMARY KEY, result text NOT NULL);
INSERT INTO lead_coupon_stock VALUES ('${CAMP}', ${LIMIT});
`
  const ISSUE_TODO = `-- lead_issue(p_campaign text, p_member integer, p_req text) returns text
-- 같은 p_req 가 또 오면 지난번 답을 그대로 · 이미 받은 회원은 'already' · 남은 게 없으면 'soldout' · 주면 'ok'
`
  const ISSUE = `CREATE OR REPLACE FUNCTION lead_issue(p_campaign text, p_member integer, p_req text) RETURNS text AS $$
DECLARE r text;
BEGIN
  SELECT result INTO r FROM lead_coupon_requests WHERE req = p_req;
  IF FOUND THEN RETURN r; END IF;
  IF EXISTS (SELECT 1 FROM lead_coupon_issued WHERE campaign = p_campaign AND member = p_member) THEN
    r := 'already';
  ELSE
    UPDATE lead_coupon_stock SET left_n = left_n - 1 WHERE campaign = p_campaign AND left_n > 0;
    IF FOUND THEN
      INSERT INTO lead_coupon_issued VALUES (p_campaign, p_member);
      r := 'ok';
    ELSE
      r := 'soldout';
    END IF;
  END IF;
  INSERT INTO lead_coupon_requests VALUES (p_req, r);
  RETURN r;
END $$ LANGUAGE plpgsql;
`
  const tries: [number, string, string][] = [
    [1, 'try-1', 'ok'],
    [1, 'try-1', 'ok'],
    [1, 'try-2', 'already'],
    [2, 'try-3', 'ok'],
    [3, 'try-4', 'soldout'],
    [2, 'try-3', 'ok'],
    [3, 'try-4', 'soldout'],
  ]
  return {
    id: 'lead-build-coupon-once',
    title: '눌러도 눌러도 한 장만 나가는 쿠폰',
    summary: `선착순 ${LIMIT}장 쿠폰. 앱은 답이 늦으면 같은 요청을 다시 보내고, 사람은 버튼을 두 번 누른다. 그래도 한 사람에 한 장, 모두 ${LIMIT}장만 나가게 표와 발급 함수, 다시 보내는 앱 코드까지 만든다.`,
    rank: 'lead',
    skill: 'PostgreSQL · SQL · Python',
    chapter: 'exactly-once',
    culture: '',
    names: ['lead_issue', 'lead_coupon_stock', 'lead_coupon_issued', 'lead_coupon_requests'],
    order: `${SEASON} 쿠폰, 선착순 ${LIMIT}장이다. 지난번엔 스무 장이 나갔고 한 사람이 세 장을 받았다. 이번에는 네트워크가 끊겨도, 버튼을 연타해도 정확히 나가야 한다.`,
    advice:
      '요청마다 번호를 붙이고, 처리한 번호와 답을 적어 둬요. 같은 번호가 또 오면 일은 하지 않고 지난번 답을 돌려주는 거예요 (멱등). 재고는 읽고 나서 빼지 말고, 남았을 때만 빼는 UPDATE 하나로요.',
    done: [
      `딱 ${LIMIT}장 나갔다. 두 장 받은 사람 없고, 못 받았다는 문의에는 요청 번호로 답하면 된다.`,
      '멱등 키, 유일 제약, 조건 있는 UPDATE. 이 셋이면 결제 설계 질문에도 답할 수 있어요.',
    ],
    files: {
      ...ANSWERS,
      'try.sql': `-- 시험: 두 장뿐인 캠페인 try 로 일곱 번. 결과는 lead_try 에
DROP TABLE IF EXISTS lead_try;
CREATE TABLE lead_try (n integer, result text);
DELETE FROM lead_coupon_issued WHERE campaign = 'try';
DELETE FROM lead_coupon_requests WHERE req LIKE 'try-%';
DELETE FROM lead_coupon_stock WHERE campaign = 'try';
INSERT INTO lead_coupon_stock VALUES ('try', 2);
${tries.map(([m, r], i) => `INSERT INTO lead_try SELECT ${i + 1}, lead_issue('try', ${m}, '${r}');`).join('\n')}
SELECT * FROM lead_try ORDER BY n;
`,
      'calls.sql': `-- 여는 날 1분 동안 온 요청 ${calls.length}건 (다시 보낸 것까지)
${calls.map((c) => `SELECT lead_issue('${CAMP}', ${c.member}, '${c.req}');`).join('\n')}
`,
      'test_client.py': `"""client.py 테스트. 실행: python3 test_client.py (테스트는 고치지 마세요)"""
from client import request

def server(fails):
    seen, waits = [], []

    def post(member, req):
        seen.append(req)
        if len(seen) <= fails:
            raise TimeoutError
        return 'ok'

    return post, waits.append, seen, waits


post, sleep, seen, waits = server(0)
assert request(7, post, sleep) == 'ok' and len(seen) == 1 and waits == []
post, sleep, seen, waits = server(2)
assert request(7, post, sleep) == 'ok'
assert len(seen) == 3 and len(set(seen)) == 1, '다시 보낼 때는 같은 요청 번호로'
assert waits == [1, 2], f'1초, 2초 … 점점 길게 쉬기: {waits}'
post2, sleep2, seen2, _ = server(0)
request(7, post2, sleep2)
assert seen2[0] != seen[0], '새로 누른 것은 새 번호'
post, sleep, seen, waits = server(99)
try:
    request(7, post, sleep)
except TimeoutError:
    assert len(seen) == 4 and waits == [1, 2, 4], '네 번까지만, 마지막 뒤에는 쉬지 않고 알리기'
else:
    raise AssertionError('끝내 안 되면 TimeoutError 를 그대로')
print('OK — client')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'answers/\n__pycache__/\n',
        'schema.sql': SCHEMA_TODO,
        'issue.sql': ISSUE_TODO,
        'client.py': `"""앱이 쿠폰을 청하는 곳. 답이 없으면 (TimeoutError) 다시 보낸다."""
import uuid  # noqa: F401

TRIES = 4


def request(member, post, sleep):
    """post(member, req) 를 TRIES 번까지. 요청 번호는 한 번 정해 계속 쓰고, 사이에 1, 2, 4초 쉰다 (sleep)."""
${TODO}`,
      }),
      {
        sql: 'DROP FUNCTION IF EXISTS lead_issue(text, integer, text); DROP TABLE IF EXISTS lead_try, lead_coupon_stock, lead_coupon_issued, lead_coupon_requests',
      },
    ],
    steps: [
      {
        label: `schema.sql 에 표 셋을 쓰고 만들기: 남은 수는 0 밑으로 못 가고, 한 회원은 캠페인마다 한 장, 요청 번호는 하나. ${CAMP} 재고 ${LIMIT}장도 넣기`,
        hint: `\`lead_coupon_stock (campaign text PRIMARY KEY, left_n integer NOT NULL CHECK (left_n >= 0))\`, \`lead_coupon_issued (campaign text, member integer, PRIMARY KEY (campaign, member))\`, \`lead_coupon_requests (req text PRIMARY KEY, result text)\`. \`psql -f schema.sql\``,
        check: [
          {
            sql: `SELECT conrelid::regclass::text AS t, contype::text AS c FROM pg_constraint WHERE conrelid::regclass::text LIKE 'lead_coupon_%' AND contype IN ('p', 'u', 'c') ORDER BY 1, 2`,
            rows: [
              ['lead_coupon_issued', 'p'],
              ['lead_coupon_requests', 'p'],
              ['lead_coupon_stock', 'c'],
              ['lead_coupon_stock', 'p'],
            ],
          },
          { sql: `SELECT count(*) AS n FROM lead_coupon_stock WHERE campaign = '${CAMP}'`, rows: [['1']] },
        ],
        solve: [edit('schema.sql', SCHEMA_TODO, SCHEMA), sh('psql -f schema.sql')],
        note: '코드가 틀려도 DB 가 마지막에 막는다. 한 사람에 한 장은 부탁이 아니라 제약이다.',
      },
      {
        label:
          'issue.sql 에 발급 함수 lead_issue 를 쓰고, try.sql 로 시험하기 (ok · ok · already · ok · soldout · ok · soldout)',
        hint: '요청 번호를 먼저 찾아 있으면 그 답을 RETURN. 이미 받았으면 already. `UPDATE lead_coupon_stock SET left_n = left_n - 1 WHERE campaign = p_campaign AND left_n > 0` 다음 `IF FOUND` 면 발급하고 ok, 아니면 soldout. 끝에 요청 번호와 답을 저장. `psql -f issue.sql`, `psql -f try.sql`',
        check: [{ sql: 'SELECT result FROM lead_try ORDER BY n', rows: tries.map((t) => [t[2]]) }],
        solve: [edit('issue.sql', ISSUE_TODO, ISSUE), sh('psql -f issue.sql'), sh('psql -f try.sql')],
        note: '남은 수를 읽고 나서 빼면, 둘이 동시에 1을 보고 둘 다 뺀다. 조건을 단 UPDATE 하나는 그럴 틈이 없다.',
      },
      fixCode(
        '⟦같은 요청 번호로, 점점 길게 쉬며 네 번까지¦답이 늦으면 포기하거나 두 장을 받는다⟧',
        'client.py',
        'test_client.py',
        TODO,
        `    req = str(uuid.uuid4())
    for n in range(TRIES):
        try:
            return post(member, req)
        except TimeoutError:
            if n == TRIES - 1:
                raise
            sleep(2 ** n)
`,
        'req 는 반복문 밖에서 한 번 만들어요. 마지막 시도에서 진 것은 그대로 raise.',
        '답을 못 받았다고 일이 안 된 것은 아니다. 새 번호로 보내면 서버는 새 부탁으로 안다.',
      ),
      {
        label: `여는 날의 요청 ${calls.length}건 (calls.sql) 을 흘려 넣기: 딱 ${LIMIT}장만 나가야 해요`,
        hint: '`psql -f calls.sql`. 두 번 돌려도 결과가 같아야 정상이에요.',
        check: [
          {
            sql: `SELECT count(*) AS n FROM lead_coupon_issued WHERE campaign = '${CAMP}'`,
            rows: [[String(run.has.size)]],
          },
          {
            sql: `SELECT left_n FROM lead_coupon_stock WHERE campaign = '${CAMP}'`,
            rows: [[String(LIMIT - run.has.size)]],
          },
          {
            sql: "SELECT count(*) AS n FROM lead_coupon_requests WHERE req LIKE 'r-%'",
            rows: [[String(first.length)]],
          },
        ],
        solve: [
          sh('psql -f calls.sql'),
          sh('psql -f calls.sql'),
          sql("SELECT result, count(*) AS n FROM lead_coupon_requests WHERE req LIKE 'r-%' GROUP BY result"),
        ],
        note: '일부러 두 번 돌려 봤다. 요청이 통째로 다시 와도 한 장도 더 나가지 않는다.',
      },
      lookUp(
        '늦어서 못 받은 (soldout) 요청의 수',
        'soldout.txt',
        [[...run.seen.values()].filter((r) => r === 'soldout').length],
        { sql: "SELECT count(*) AS n FROM lead_coupon_requests WHERE req LIKE 'r-%' AND result = 'soldout'" },
        '모든 요청의 답이 남아 있다. "왜 나만 못 받았나요" 에 번호로 답할 수 있다.',
      ),
      readme({
        problem: '선착순 쿠폰이 정한 수보다 많이, 한 사람에게 여러 장 나갔다',
        choice: '요청 번호로 멱등하게, 유일 제약으로 한 장만, 조건 있는 UPDATE 로 재고 차감',
        result: `요청 ${calls.length}건에 정확히 ${run.has.size}장, 통째로 다시 보내도 그대로`,
        next: '한 줄에 모두가 몰려 줄을 선다. 수만 명이면 Redis 로 먼저 걸러야 한다',
      }),
      saveWork(
        ['schema.sql', 'issue.sql', 'client.py', 'README.md'],
        'feat: 한 장만 나가는 쿠폰',
        '표, 함수, 앱 코드가 한 약속을 나눠 지킨다. 한 저장소에 같이 둔다.',
      ),
    ],
  }
})

// ── 9. Prometheus · Python: 약속 (SLO) 을 정하고 지키기 ──

const sloAlert = job((pick) => {
  const FILE = `${RULES_DIR}/lead.yml`
  const TARGET = pick(95, 90, 96, 92)
  const FAIL = 100 - TARGET
  const FAST = pick(10, 6, 12, 8)
  const [worst, share, step] = pick([9, 0.21, 3700], [4, 0.34, 2900], [11, 0.17, 4100], [6, 0.27, 3300])
  const days = range(14).map((i) => `2026-${pick('08', '06', '10', '03')}-${two(i + 1)}`)
  const week = days.map((d, i) => {
    const total = 20000 + ((i * step) % 9000)
    return { d, total, bad: i === worst ? Math.floor(total * share) : Math.floor(total * (0.012 + (i % 4) * 0.004)) }
  })
  const total = sum(week.map((w) => w.total))
  const badN = sum(week.map((w) => w.bad))
  const used = Math.floor((badN * 100) / (total * (1 - TARGET / 100)) + 1e-9)
  const burn = (w: (typeof week)[number]) => (w.bad / w.total / (1 - TARGET / 100)).toFixed(1)
  // The bus route fails 2% as usual and 85% while the public API is slow (metrics/series.ts).
  const [calmBurn, slowBurn] = [2, 85].map((x) => (x / FAIL).toFixed(1))
  const ERR =
    'sum(rate(http_requests_total{route="/api/bus",status=~"5.."}[5m])) / sum(rate(http_requests_total{route="/api/bus"}[5m]))'
  const RULE_TODO = `# 여기에 규칙 BusErrorBudgetBurn 을: 버스 API 의 실패 비율이 허용치 (${FAIL}%) 의 ${FAST}배를 5분 넘게
`
  const RULE = `groups:
  - name: lead-slo
    rules:
      - alert: BusErrorBudgetBurn
        expr: (${ERR}) / ${FAIL / 100} > ${FAST}
        for: 5m
        labels:
          severity: page
          team: traffic
        annotations:
          summary: "버스 API 가 실패 예산을 ${FAST}배 빠르게 쓰고 있어요"
`
  const AM_TODO = `route:
  receiver: chat
`
  const AM = `route:
  receiver: chat
  routes:
    - matchers: ['severity="page"', 'team="traffic"']
      receiver: traffic-pager
`
  const good = async (ws: Workspace) => {
    const now = nowSec()
    return (await readLoaded(ws.disk)).rules
      .filter((r) => r.file === FILE)
      .some((r) => {
        const calm = evalRule(allSeries({ apiUp: true, busSlow: false }), now, r)
        const slow = evalRule(allSeries({ apiUp: true, busSlow: true }), now, r)
        return (
          !calm.error &&
          calm.state === 'inactive' &&
          calm.firings === 0 &&
          slow.state === 'firing' &&
          r.for >= 300 &&
          r.labels.severity === 'page' &&
          r.labels.team === 'traffic'
        )
      })
  }
  return {
    id: 'lead-build-slo-alert',
    title: '약속을 정하고, 깨지기 전에 알기',
    summary:
      '버스 API 가 "가끔 느리다" 는데 얼마나면 문제인지 정한 적이 없다. 성공률 약속 (SLO) 을 정하고, 실패 예산이 얼마나 남았는지 계산하고, 빨리 닳을 때만 사람을 깨우는 알림을 만든다.',
    rank: 'lead',
    skill: 'Prometheus · Python · SRE',
    chapter: 'incident-metrics',
    culture: '',
    names: ['lead.yml', 'alertmanager.yml', 'slo.py'],
    order: `버스 API, 성공률 ${TARGET}% 로 약속한다. 지금 얼마나 지키고 있는지 보고, 어길 것 같으면 먼저 알게 해라. 실패 한 번마다 울리는 알림은 필요 없다.`,
    advice: `${TARGET}% 를 약속했으면 ${FAIL}% 는 실패해도 되는 예산이에요. 하루 실패율을 ${FAIL}% 로 나누면 예산을 몇 배로 쓰는지 나와요 (번 레이트). 1 이면 딱 맞게, 2 면 두 배 빠르게요. 알림은 그 숫자에 걸어요.`,
    done: [
      '이제 "가끔 느리다" 대신 예산이 얼마 남았다고 말한다. 새 기능을 낼지 말지도 이걸로 정하자.',
      '알림은 원인이 아니라 사용자가 겪는 일에 걸어요. SLO 를 직접 정해 본 사람은 이 말을 알아요.',
    ],
    files: {
      ...ANSWERS,
      'daily.csv': csv(
        'day,total,bad',
        week.map((w) => [w.d, w.total, w.bad]),
      ),
      'test_slo.py': `"""slo.py 테스트. 실행: python3 test_slo.py (테스트는 고치지 마세요)"""
from slo import budget_used, burn_rate

assert burn_rate(95, 1000, 50) == 1.0, '딱 5% 실패면 1배'
assert burn_rate(95, 1000, 500) == 10.0
assert burn_rate(99, 1000, 5) == 0.5
assert burn_rate(95, 0, 0) == 0.0, '요청이 없으면 0'
assert budget_used(95, [(1000, 50), (1000, 0)]) == 50, '기간 전체로 보면 반만 썼어요'
assert budget_used(95, [(100, 20), (900, 0)]) == 40, '날마다의 비율을 평균하지 말고 건수를 더해서'
assert budget_used(95, [(1000, 100)]) == 200, '넘게 쓰면 100 을 넘어요'
assert budget_used(95, []) == 0
print('OK — slo')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'report.csv\nanswers/\n__pycache__/\n',
        'slo.py': `"""성공률 약속 (%) 과 실패 예산. 실행: python3 slo.py > report.csv"""
import csv

TARGET = ${TARGET}


def burn_rate(target, total, bad):
    """실패 비율이 허용치의 몇 배인가 (소수 첫째 자리까지)."""
${TODO}

def budget_used(target, days):
    """days = [(total, bad)]. 기간 전체의 실패 예산을 몇 % 썼나 (소수점 버림)."""
${TODO}

if __name__ == '__main__':
    rows = [(r['day'], int(r['total']), int(r['bad'])) for r in csv.DictReader(open('daily.csv', encoding='utf-8'))]
    print('day,burn')
    for day, total, bad in rows:
        print(f'{day},{burn_rate(TARGET, total, bad)}')
    print(f'used,{budget_used(TARGET, [(t, b) for _, t, b in rows])}')
`,
        'lead.yml': RULE_TODO,
        'alertmanager.yml': `# 시험: amtool config routes test --config.file=alertmanager.yml severity=page team=traffic
${AM_TODO}
receivers:
  - name: chat
  - name: traffic-pager
`,
      }),
      {
        prepare: async (disk) => {
          await disk.mkdirp(RULES_DIR)
        },
      },
    ],
    steps: [
      lookUp(
        '지금 버스 API (/api/bus) 의 실패 (5xx) 비율은 몇 % (정수, 최근 5분)',
        'now.txt',
        [2],
        { sh: [`promtool query instant http://prometheus:9090 '100 * ${ERR}'`] },
        '평소에도 2% 는 실패한다. 100% 를 약속하면 매일 어기는 약속이 된다.',
      ),
      {
        label: 'slo.py 의 burn_rate 와 budget_used 만들기 (test_slo.py)',
        hint: '⟦`allowed = (100 - target) / 100`. burn_rate 는 `round(bad / total / allowed, 1)`, budget_used 는 bad 와 total 을 모두 더해 `sum(bad) * 100 / (sum(total) * allowed)` 를 버림. 부동소수점 때문에 `int(x + 1e-9)`.¦먼저 틀려도 되는 비율 (100% 에서 목표를 뺀 것) 을 구해요. burn_rate 는 지금 틀리는 비율이 그 몇 배인지 (소수 한 자리), budget_used 는 bad 와 total 을 모두 더해 예산의 몇 % 를 썼는지 (버림) 예요. 딱 떨어질 값이 부동소수점 때문에 1 작아지지 않게 해요.⟧',
        check: [{ pythonPass: 'test_slo.py' }],
        solve: [
          edit(
            'slo.py',
            `첫째 자리까지)."""
${TODO}`,
            `첫째 자리까지)."""
    if not total:
        return 0.0
    return round(bad / total / ((100 - target) / 100), 1)
`,
          ),
          edit(
            'slo.py',
            `(소수점 버림)."""
${TODO}`,
            `(소수점 버림)."""
    total = sum(t for t, _ in days)
    if not total:
        return 0
    return int(sum(b for _, b in days) * 100 / (total * (100 - target) / 100) + 1e-9)
`,
          ),
          sh('python3 test_slo.py'),
        ],
        note: '비율의 평균은 평균의 비율이 아니다. 요청이 적은 새벽의 실패가 부풀지 않게 건수로 더한다.',
      },
      lookUp(
        '두 주 동안 (daily.csv) 예산을 가장 빨리 쓴 날과 그날의 번 레이트 (예: 2025-12-01 1.2)',
        'worst.txt',
        [`${week[worst]!.d} ${burn(week[worst]!)}`],
        {
          sh: ['python3 slo.py > report.csv', 'cat report.csv'],
          hint: '`python3 slo.py > report.csv` 다음 `sort -t, -k2 -n report.csv`',
        },
        `두 주 예산의 ${used}% 를 썼다. 그 가운데 큰 몫이 이 하루다.`,
      ),
      {
        label: `lead.yml 에 규칙 BusErrorBudgetBurn 을 쓰고 Prometheus 가 읽게: 번 레이트가 ${FAST}배를 5분 넘게 넘으면 severity: page, team: traffic`,
        hint: `\`expr: (${ERR}) / ${FAIL / 100} > ${FAST}\`, \`for: 5m\`. \`promtool check rules lead.yml\`, \`cp lead.yml ${FILE}\`, \`curl -X POST http://prometheus:9090/-/reload\``,
        check: [{ state: good }],
        solve: [
          edit('lead.yml', RULE_TODO, RULE),
          sh('promtool check rules lead.yml'),
          sh(`cp lead.yml ${FILE}`),
          sh('curl -X POST http://prometheus:9090/-/reload'),
        ],
        note: `실패 2% 인 평소에는 ${calmBurn}배라 조용하고, 버스 공공 API 가 멈추면 ${slowBurn}배라 바로 울린다.`,
      },
      {
        label: 'alertmanager.yml: traffic 팀의 page 는 traffic-pager 로, 나머지는 그대로 chat',
        hint: '`routes:` 아래 `- matchers: [\'severity="page"\', \'team="traffic"\']` 와 `receiver: traffic-pager`. `amtool config routes test --config.file=alertmanager.yml severity=page team=traffic`',
        check: [
          {
            state: async (ws, dir) => {
              try {
                const c = parseAm(await ws.disk.readText(`${dir}/alertmanager.yml`))
                const to = (l: Record<string, string>) => receiversFor(c, l).join()
                return (
                  to({ severity: 'page', team: 'traffic' }) === 'traffic-pager' &&
                  to({ severity: 'warning', team: 'traffic' }) === 'chat' &&
                  to({ severity: 'page', team: 'pay' }) === 'chat'
                )
              } catch {
                return false
              }
            },
          },
        ],
        solve: [
          edit('alertmanager.yml', AM_TODO, AM),
          sh('amtool check-config alertmanager.yml'),
          sh('amtool config routes test --config.file=alertmanager.yml severity=page team=traffic'),
          sh('amtool config routes test --config.file=alertmanager.yml severity=warning team=traffic'),
        ],
        note: '사람을 깨우는 길은 좁게, 기록하는 길은 넓게.',
      },
      writeDoc(
        'POLICY.md 에 예산을 다 쓰면 무엇을 멈출지: 약속 · 남았을 때 · 다 썼을 때',
        'POLICY.md',
        [
          `약속: 버스 API 성공률 ${TARGET}%, 두 주마다 본다`,
          '남았을 때: 평소처럼 배포한다',
          '다 썼을 때: 새 기능을 멈추고 안정시키는 일부터 한다',
        ],
        ['약속:', `${TARGET}%`, '남았을 때:', '다 썼을 때:'],
        '세 줄.',
        '숫자만 있고 약속이 없으면 다음 장애 때 또 목소리 큰 사람이 정한다.',
      ),
      readme({
        problem: '"가끔 느리다" 는 말뿐, 얼마나면 문제인지 정한 적이 없었다',
        choice: `성공률 ${TARGET}% 를 약속하고 실패 예산의 번 레이트에 알림. 실패 한 건마다 알리지 않음`,
        result: `두 주 예산의 ${used}% 사용. 평소 ${calmBurn}배는 조용, 공공 API 장애 ${slowBurn}배는 5분 안에 알림`,
        next: '천천히 새는 실패는 늦게 안다. 6시간 창의 느린 알림을 더하고 싶다',
      }),
      saveWork(
        ['slo.py', 'lead.yml', 'alertmanager.yml', 'POLICY.md', 'README.md'],
        'feat: 버스 API SLO 와 알림',
        '약속, 계산, 알림이 한곳에 있다. 약속을 바꾸면 셋을 같이 바꾼다.',
      ),
    ],
  }
})

// ── 10. HDFS · Hive · Trino: 늦게 온 자료까지 맞는 창고 ──

const lateArrival = job((pick) => {
  const TABLE = 'lead_visits'
  const LOC = `/warehouse/${TABLE}`
  const BEE = 'beeline -u jdbc:hive2://hive:10000'
  const places = pick(
    ['남산', '북촌', '서울숲', '여의도'],
    ['광안리', '남포동', '송도', '태종대'],
    ['성산', '우도', '중문', '한라산'],
    ['경포대', '속초', '오죽헌', '정동진'],
  )
  const [turn, more] = pick([11, 25], [7, 19], [13, 31], [5, 22])
  const days = range(5).map((i) => `2026-08-${two(17 + i)}`)
  const raw = (d: number, from: number, to: number) =>
    range(to - from).map((k) => {
      const i = from + k
      return { member: `m${1 + ((i * turn + d * 3) % 23)}`, place: places[((i * i + d * (turn - 4)) % 11) % 4]! }
    })
  const base = days.map((_, d) => raw(d, 0, 60))
  const LATE = pick(2, 1, 3, 0)
  const late = raw(LATE, 60, 60 + more)
  const roll = (rows: { member: string; place: string }[]) =>
    csv(
      'place,visits,members',
      places
        .map((p) => ({ p, mine: rows.filter((r) => r.place === p) }))
        .filter((x) => x.mine.length)
        .map((x) => [x.p, x.mine.length, new Set(x.mine.map((r) => r.member)).size]),
    )
  const text = (rows: { member: string; place: string }[]) =>
    csv(
      'member,place',
      rows.map((r) => [r.member, r.place]),
    )
  const full = days.map((_, d) => (d === LATE ? [...base[d]!, ...late] : base[d]!))
  const visits = (p: string) => sum(full.map((rows) => rows.filter((r) => r.place === p).length))
  const best = [...places].sort((a, b) => visits(b) - visits(a))[0]!
  const TABLE_TODO = `-- 외부 표 ${TABLE}: place string, visits int, members int · dt 로 나누고 · ${LOC} 의 CSV (머리줄 있음)
`
  const TABLE_SQL = `CREATE EXTERNAL TABLE ${TABLE} (place string, visits int, members int)
PARTITIONED BY (dt string)
ROW FORMAT DELIMITED FIELDS TERMINATED BY ','
LOCATION 'hdfs://${LOC}'
TBLPROPERTIES ('skip.header.line.count'='1');
`
  const LOAD_TODO = `# 쓰기: bash load.sh 2026-08-17  (하루치를 계산해 HDFS 에 올리고 등록. 몇 번을 돌려도 같게)
`
  const files = async (ws: Workspace) => {
    const all = (await readHdfs(ws.disk)).files
    const known = (await readMetastore(ws.disk)).tables[keyOf(TABLE)]?.partitions ?? []
    return days.map((d) => ({
      known: known.includes(`dt=${d}`),
      texts: Object.keys(all)
        .filter((f) => f.startsWith(`${LOC}/dt=${d}/`))
        .map((f) => all[f]!.text),
    }))
  }
  const REPORT = csv(
    'place,visits',
    [...places].sort().map((p) => [p, visits(p)]),
  )
  const Q = `SELECT place, sum(visits) AS visits FROM ${TABLE} WHERE dt BETWEEN '${days[0]}' AND '${days[4]}' GROUP BY place ORDER BY place`
  return {
    id: 'lead-build-late-data',
    title: '늦게 온 자료까지 맞는 창고',
    summary:
      '방문 기록이 하루 늦게 더 오는 날이 있다. 그때마다 전체를 다시 만들거나, 그냥 틀린 채로 둔다. 날짜 하나만 갈아 끼울 수 있는 창고를 HDFS 와 Hive 로 처음부터 만든다.',
    rank: 'lead',
    skill: 'Hive · HDFS · Trino · Python · SQL',
    chapter: 'backfill',
    culture: '',
    names: [TABLE, 'rollup.py', 'load.sh', 'table.sql'],
    order:
      '관광지 방문 수가 어제 본 것과 오늘 본 것이 다르다. 늦게 온 기록이 어떤 때는 들어가고 어떤 때는 안 들어가서다. 늦게 와도 그날만 다시 만들면 맞게 해라.',
    advice:
      '하루를 폴더 하나로 두고, 하루치를 언제나 통째로 다시 만들어 덮어써요. 덧붙이기로 하면 두 번 돌린 날이 두 배가 돼요. 사람 수는 특히 더하면 안 돼요. 같은 사람이 겹치니까요.',
    done: [
      '늦게 온 날만 한 줄로 다시 돌렸다. 이제 왜 숫자가 바뀌었는지 설명할 수 있다.',
      '"늦게 도착한 데이터는 어떻게 하나요" 는 데이터 면접 단골이에요. 하루 단위 덮어쓰기라고 답하고, 사람 수 이야기를 덧붙여요.',
    ],
    files: {
      ...ANSWERS,
      ...Object.fromEntries(days.map((d, i) => [`raw/${d}.csv`, text(base[i]!)])),
      'test_rollup.py': `"""rollup.py 테스트. 실행: python3 test_rollup.py (테스트는 고치지 마세요)"""
from rollup import rollup

a = [('m1', '남산'), ('m2', '남산'), ('m1', '남산'), ('m1', '북촌')]
assert rollup([a]) == [('남산', 3, 2), ('북촌', 1, 1)], '방문 수와 서로 다른 사람 수'
late = [('m1', '남산'), ('m3', '북촌')]
assert rollup([a, late]) == [('남산', 4, 2), ('북촌', 2, 2)], '늦게 온 파일까지 모아 한 번에. 사람 수는 더하면 안 돼요'
assert rollup([]) == []
print('OK — rollup')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'raw/\nlate/\nout/\nreport.csv\nanswers/\n__pycache__/\n',
        'table.sql': TABLE_TODO,
        'load.sh': LOAD_TODO,
        'rollup.py': `"""하루치 방문 기록 (raw/ 와 late/) 을 장소별로. 실행: python3 rollup.py 2026-08-17"""
import csv
import os
import sys


def rollup(files):
    """files = [[(member, place)]]. [(장소, 방문 수, 사람 수)] 장소 순."""
${TODO}

def read(path):
    return [(r['member'], r['place']) for r in csv.DictReader(open(path, encoding='utf-8'))]


if __name__ == '__main__':
    ds = sys.argv[1]
    files = [read(f'raw/{ds}.csv')]  # 파일이 없는 날은 여기서 멈춘다
    if os.path.exists(f'late/{ds}.csv'):
        files.append(read(f'late/{ds}.csv'))
    os.makedirs(f'out/{ds}', exist_ok=True)
    with open(f'out/{ds}/part-00000.csv', 'w', encoding='utf-8') as f:
        f.write('place,visits,members\\n')
        for row in rollup(files):
            f.write(','.join(map(str, row)) + '\\n')
    print(ds, '파일', len(files), '개')
`,
      }),
      {
        prepare: async (disk) => {
          const s = await readHdfs(disk)
          for (const p of Object.keys(s.files)) if (p.startsWith(`${LOC}/`)) delete s.files[p]
          s.dirs = s.dirs.filter((d) => d !== LOC && !d.startsWith(`${LOC}/`))
          await saveHdfs(disk, s)
          await forgetTable(disk, TABLE)
          // Not one of `files`: it is moved away on the day it comes.
          await disk.writeText('/home/intern/lead/lead-build-late-data/arrived-late.csv', text(late))
        },
      },
    ],
    steps: [
      fixCode(
        '장소별 방문 수와 사람 수',
        'rollup.py',
        'test_rollup.py',
        TODO,
        `    visits, members = {}, {}
    for rows in files:
        for member, place in rows:
            visits[place] = visits.get(place, 0) + 1
            members.setdefault(place, set()).add(member)
    return [(p, visits[p], len(members[p])) for p in sorted(visits)]
`,
        '장소마다 수와 set 을 하나씩. 파일이 여럿이어도 같은 set 에 모아요.',
        '방문 수는 더해도 맞지만 사람 수는 더하면 틀린다. 그래서 하루를 통째로 다시 계산한다.',
      ),
      {
        label: `HDFS 폴더 ${LOC} 를 만들고, table.sql 에 외부 표 ${TABLE} (place, visits, members · dt 로 나눔) 을 써서 만들기`,
        hint: `\`hdfs dfs -mkdir -p ${LOC}\`. \`CREATE EXTERNAL TABLE ${TABLE} (place string, visits int, members int) PARTITIONED BY (dt string) ROW FORMAT DELIMITED FIELDS TERMINATED BY ',' LOCATION 'hdfs://${LOC}' TBLPROPERTIES ('skip.header.line.count'='1');\`. \`${BEE} -f table.sql\``,
        check: [
          {
            state: async (ws) => {
              const t = (await readMetastore(ws.disk)).tables[keyOf(TABLE)]
              return (
                !!t &&
                t.location === LOC &&
                t.header &&
                t.partitionKeys.map((k) => k.name).join() === 'dt' &&
                t.columns.map((c) => c.name).join() === 'place,visits,members'
              )
            },
          },
        ],
        solve: [sh(`hdfs dfs -mkdir -p ${LOC}`), edit('table.sql', TABLE_TODO, TABLE_SQL), sh(`${BEE} -f table.sql`)],
        note: '외부 표는 폴더를 가리키는 이름표다. 표를 지워도 파일은 남는다.',
      },
      {
        label: `load.sh 를 쓰고 (날짜 하나를 받아 계산 · 올리기 · 등록) ${days[0]} 부터 ${days[4]} 까지 싣기`,
        hint: `\`set -e\`, \`python3 rollup.py $1\`, \`hdfs dfs -mkdir -p ${LOC}/dt=$1\`, \`hdfs dfs -put -f out/$1/part-00000.csv ${LOC}/dt=$1/part-00000.csv\`, \`${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'\`. \`bash load.sh ${days[0]}\` 처럼 닷새`,
        check: [
          {
            state: async (ws) =>
              (await files(ws)).every(
                (f, d) => f.known && f.texts.length === 1 && [roll(base[d]!), roll(full[d]!)].includes(f.texts[0]!),
              ),
          },
        ],
        solve: [
          edit(
            'load.sh',
            LOAD_TODO,
            `# 쓰기: bash load.sh 2026-08-17
set -e
python3 rollup.py $1
hdfs dfs -mkdir -p ${LOC}/dt=$1
hdfs dfs -put -f out/$1/part-00000.csv ${LOC}/dt=$1/part-00000.csv
${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'
`,
          ),
          ...days.map((d) => sh(`bash load.sh ${d}`)),
          sh(`hdfs dfs -ls ${LOC}`),
        ],
        note: '파일 이름을 늘 같게 하고 -f 로 덮어쓴다. 이름에 시각을 넣으면 다시 돌릴 때마다 파일이 늘어 두 배가 된다.',
      },
      {
        label: `${days[LATE]} 의 기록이 늦게 더 왔다 (arrived-late.csv). late/${days[LATE]}.csv 로 놓고 그날만 다시 싣기`,
        hint: `\`mv arrived-late.csv late/${days[LATE]}.csv\` 다음 \`bash load.sh ${days[LATE]}\``,
        check: [
          {
            state: async (ws) => {
              const f = await files(ws)
              return f.every((x, d) => x.texts.length === 1 && x.texts[0] === roll(full[d]!))
            },
          },
        ],
        solve: [
          sh('mkdir -p late'),
          sh(`mv arrived-late.csv late/${days[LATE]}.csv`),
          sh(`bash load.sh ${days[LATE]}`),
          sh(`hdfs dfs -cat ${LOC}/dt=${days[LATE]}/part-00000.csv`),
        ],
        note: '나머지 나흘은 건드리지 않았다. 한 해가 쌓여도 다시 만드는 것은 하루다.',
      },
      {
        label: 'Hive 로 닷새 동안의 장소별 방문 수를 report.csv 로 (place,visits · 장소 순)',
        hint: `\`${BEE} --silent=true --outputformat=csv2 -e "${Q}" > report.csv\``,
        check: [{ file: 'report.csv', equals: REPORT }],
        solve: [sh(`${BEE} --silent=true --outputformat=csv2 -e "${Q}" > report.csv`), sh('cat report.csv')],
        note: '날짜 범위로 물어서 다섯 폴더만 읽는다. 사람 수는 날마다 겹치므로 이 표로 더해서 답하면 안 된다.',
      },
      lookUp(
        '닷새 동안 방문이 가장 많은 장소',
        'best.txt',
        [best],
        {
          sh: [
            `trino --catalog hive --schema default --execute "SELECT place, sum(visits) AS visits FROM ${TABLE} GROUP BY place ORDER BY visits DESC LIMIT 1"`,
          ],
        },
        'Trino 도 같은 표를 읽는다. 늦게 온 기록까지 넣은 순위다. 처음 낸 숫자와 다르면 까닭도 함께 알린다.',
      ),
      readme({
        problem: '늦게 온 기록 때문에 볼 때마다 방문 수가 달랐다',
        choice: '날짜를 파티션으로, 하루를 통째로 다시 계산해 덮어쓰기',
        result: `늦은 기록 ${late.length}건이 와도 하루만 다시 실어 닷새가 모두 맞음`,
        next: '늦은 파일이 온 것을 사람이 봐야 안다. 파일이 오면 그날을 스스로 다시 돌리게 하고 싶다',
      }),
      saveWork(
        ['rollup.py', 'load.sh', 'table.sql', 'README.md'],
        'feat: 하루씩 갈아 끼우는 방문 창고',
        '표를 만드는 문장까지 저장소에 있으니, 창고가 통째로 없어져도 다시 만든다.',
      ),
    ],
  }
})

export const leadBuildSpecs2 = [memberHistory, qualityGate, couponOnce, sloAlert, lateArrival]
