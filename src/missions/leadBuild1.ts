import { DAGS_DIR, runsOf } from '../airflow/state'
import { readRuns } from '../ci/engine'
import { findImage, imageSize, readState as readDocker } from '../docker/engine'
import { snapshot } from '../k8s/engine'
import { readStreamRuns, rowsIn } from '../spark/streams'
import type { Workspace } from '../terminal/workspace'
import type { KitPlace } from './black/kit'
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

/**
 * 리드의 큰 개발 업무 (docs/GAPS_PLAN.md "리드 개발"): a tech lead still builds. Each starts from empty
 * functions and a requirement, goes through several tools, and ends with a README a player could talk
 * about in an interview. In the shape of the black kit, handed out at 본사.
 */
export const LEAD_PLACE: KitPlace = { folder: 'lead', service: '맑은 출근길', black: false }
export const leadDir = (id: string) => `/home/intern/lead/${id}`

export const BS = '--bootstrap-server localhost:9092'
export const TODO = `    raise NotImplementedError('여기를 만들어요')
`

/** The last step of every build: what it is, why it was made so, what came of it. */
export const readme = (lines: { problem: string; choice: string; result: string; next: string }) =>
  writeDoc(
    'README.md 에 포트폴리오처럼 정리: 문제 · 선택과 까닭 · 결과 (숫자) · 아쉬운 점',
    'README.md',
    [`문제: ${lines.problem}`, `선택: ${lines.choice}`, `결과: ${lines.result}`, `아쉬운 점: ${lines.next}`],
    ['문제:', '선택:', '결과:', '아쉬운 점:'],
    '네 줄. 면접에서 1분 안에 말한다고 생각하고 써요.',
    '무엇을 썼는지보다 왜 그것을 골랐는지를 묻는다. 버린 방법과 까닭까지 말할 수 있으면 직접 만든 사람이다.',
  )

/** Writes a new file line by line, as a player does in the editor. */
export const heredoc = (file: string, text: string) =>
  text
    .trimEnd()
    .split('\n')
    .map((l, i) => sh(`echo '${l.replaceAll("'", `'"'"'`)}' ${i ? '>>' : '>'} ${file}`))

// ── 1. Kafka → Spark Streaming → DB: 실시간 매출판 ──

const liveSales = job((pick) => {
  const ID = 'lead-build-live-sales'
  const TOPIC = 'lead-orders'
  const TABLE = 'lead_live_sales'
  const stores = pick(
    ['강남', '판교', '홍대'],
    ['서면', '광안', '해운대'],
    ['동성로', '수성', '칠곡'],
    ['둔산', '유성', '중리'],
  )
  const DAY = pick('2026-08-03', '2026-09-07', '2026-10-12', '2026-11-02')
  const from = pick(1001, 2301, 3701, 5201)
  const unit = pick(1500, 1800, 2200, 1300)
  const turn = pick(5, 4, 3, 6)
  const open = pick(9, 11, 10, 13)
  const paid = range(60).map((i) => ({
    order: `o-${from + i}`,
    store: stores[((i * turn) % 7) % 3]!,
    at: `${DAY}T${two(open + Math.floor(i / 20))}:${two((i * 3) % 60)}:00`,
    amount: unit * (2 + ((i * 7) % 5)),
    status: 'paid',
  }))
  const canceled = pick([4, 17, 33, 48], [6, 21, 30, 47], [2, 19, 36, 51], [9, 14, 28, 55]).map((i) => ({
    ...paid[i]!,
    status: 'canceled',
  }))
  const twice = pick([8, 25, 41], [3, 27, 40], [11, 24, 38], [5, 20, 35]).map((i) => paid[i]!)
  const first = [...paid.slice(0, 42), canceled[0]!, canceled[1]!, twice[0]!, twice[1]!, canceled[2]!]
  const second = [...paid.slice(42), twice[2]!, canceled[3]!]
  const net = (events: typeof paid) => {
    const off = new Set(events.filter((e) => e.status === 'canceled').map((e) => e.order))
    const seen = new Map(events.filter((e) => e.status === 'paid' && !off.has(e.order)).map((e) => [e.order, e]))
    const out = new Map<string, { n: number; amount: number }>()
    for (const e of seen.values()) {
      const k = `${e.store}|${e.at.slice(11, 13)}`
      const cur = out.get(k) ?? { n: 0, amount: 0 }
      out.set(k, { n: cur.n + 1, amount: cur.amount + e.amount })
    }
    return [...out]
      .map(([k, v]) => [...k.split('|'), String(v.n), String(v.amount)])
      .sort((a, b) => (a.join() < b.join() ? -1 : 1))
  }
  const all = net([...first, ...second])
  const best = [...stores].sort(
    (a, b) =>
      sum(all.filter((r) => r[0] === b).map((r) => Number(r[3]))) -
      sum(all.filter((r) => r[0] === a).map((r) => Number(r[3]))),
  )[0]!
  const KEYED = (n: number) =>
    `python3 send.py orders-${n}.jsonl | kafka-console-producer.sh ${BS} --topic ${TOPIC} --property parse.key=true --property key.separator="|"`
  const live = async (ws: Workspace, min: number) =>
    sum(
      (await readStreamRuns(ws.disk))
        .filter((r) => r.topic === TOPIC && r.checkpoint === `${leadDir(ID)}/chk`)
        .map(rowsIn),
    ) >= min
  const QUERY = `SELECT store, hour, orders, amount FROM ${TABLE} ORDER BY store COLLATE "C", hour`
  const tableOf = (rows: string[][]) =>
    [...rows].sort((a, b) => (a[0] === b[0] ? (a[1]! < b[1]! ? -1 : 1) : a[0]! < b[0]! ? -1 : 1))
  return {
    id: ID,
    title: '실시간 매출판 처음부터 만들기',
    summary:
      '주문을 Kafka 로 받아 Spark Streaming 으로 옮기고, 매장과 시간별 매출을 DB 에 올린다. 두 번 온 주문과 취소를 바르게 세고, 새 주문이 오면 이어서 돈다. 빈 함수에서 시작한다.',
    rank: 'lead',
    skill: 'Kafka · Spark Streaming · SQL',
    chapter: 'spark-streaming',
    culture: '',
    names: [TOPIC, TABLE, 'out/'],
    order:
      '매장에서 한 시간 안에 매출을 보고 싶다고 한다. 설계부터 네가 해라. 같은 주문이 두 번 올 수 있고, 취소는 나중에 온다. 숫자가 틀리면 안 만드느니만 못하다.',
    advice:
      '한 번에 다 만들지 말고 토픽, 옮기기, 계산, 저장 순으로 하나씩 확인하면서 가요. 계산은 순수한 함수로 떼어 두면 테스트가 쉬워요. 저장은 몇 번을 다시 해도 같은 결과가 되게요.',
    done: [
      '숫자가 맞는다. 다시 돌려도 맞는 게 더 마음에 든다. 매장에 열어 줘라.',
      '리드가 되어도 직접 만드는 힘은 그대로 필요해요. 이 구조는 면접에서 그림으로 그릴 수 있어야 해요.',
    ],
    files: {
      ...ANSWERS,
      'orders-1.jsonl': first.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'orders-2.jsonl': second.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'test_send.py': `"""send.py 테스트. 실행: python3 test_send.py (테스트는 고치지 마세요)"""
import json

from send import message

event = {'order': 'o-1', 'store': '강남', 'at': '2026-08-03T09:00:00', 'amount': 3000, 'status': 'paid'}
line = message(event)
key, value = line.split('|', 1)
assert key == 'o-1', '한 주문의 결제와 취소가 같은 파티션에 차례대로 있어야 해요. 키는 주문 번호'
assert json.loads(value) == event, '값은 이벤트 그대로 JSON'
assert '\\n' not in line, '한 건이 한 줄'
print('OK — send')
`,
      'test_rollup.py': `"""rollup.py 테스트. 실행: python3 test_rollup.py (테스트는 고치지 마세요)"""
from rollup import rollup, upsert


def ev(order, store='강남', at='2026-08-03T09:10:00', amount=1000, status='paid'):
    return {'order': order, 'store': store, 'at': at, 'amount': amount, 'status': status}


assert rollup([]) == []
assert rollup([ev('a'), ev('b', amount=500)]) == [('강남', '09', 2, 1500)]
assert rollup([ev('a'), ev('a')]) == [('강남', '09', 1, 1000)], '같은 주문은 한 번'
assert rollup([ev('a'), ev('b'), ev('a', status='canceled')]) == [('강남', '09', 1, 1000)], '취소된 주문은 빼기'
assert rollup([ev('a', status='canceled'), ev('a'), ev('b')]) == [('강남', '09', 1, 1000)], '취소가 먼저 와도'
got = rollup([ev('a', store='홍대'), ev('b', at='2026-08-03T10:00:00'), ev('c')])
assert got == [('강남', '09', 1, 1000), ('강남', '10', 1, 1000), ('홍대', '09', 1, 1000)], '매장, 시간 순으로'

line = upsert(('강남', '09', 2, 1500))
assert line.startswith("INSERT INTO ${TABLE} (store, hour, orders, amount) VALUES ('강남', '09', 2, 1500)"), line
assert 'ON CONFLICT (store, hour) DO UPDATE' in line and line.endswith(';'), '다시 돌리면 덮어쓰게'
assert 'EXCLUDED.orders' in line and 'EXCLUDED.amount' in line, '주문 수와 금액 둘 다'
print('OK — rollup')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'out/\nchk/\n*.sql\nanswers/\n__pycache__/\n',
        'send.py': `"""주문 이벤트를 Kafka 에 보낼 한 줄 (키|값) 로. 실행: python3 send.py orders-1.jsonl"""
import json
import sys


def message(event):
    """키는 무엇이어야 할까? 한 주문의 결제와 취소는 순서가 지켜져야 해요."""
${TODO}

if __name__ == '__main__':
    for line in open(sys.argv[1], encoding='utf-8'):
        print(message(json.loads(line)))
`,
        'live.py': `"""Kafka ${TOPIC} 의 새 이벤트를 out/batch-N.jsonl 로. 실행: spark-submit live.py"""
import json
import os

from pyspark.sql import SparkSession, functions as F

SCHEMA = "order STRING, store STRING, at STRING, amount INT, status STRING"

spark = SparkSession.builder.appName("lead-live-sales").getOrCreate()
raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${TOPIC}")
       .option("startingOffsets", "earliest")
       .option("maxOffsetsPerTrigger", 20)
       .load())
rows = raw.select(F.from_json(F.col("value").cast("string"), SCHEMA).alias("e")).select("e.*")


def save(df, batch):
    """이 묶음을 out/batch-<번호>.jsonl 로. 같은 묶음이 두 번 와도 한 번만 남게."""
${TODO}

query = (rows.writeStream
         .foreachBatch(save)
         .option("checkpointLocation", "chk")
         .trigger(availableNow=True)
         .start())
query.awaitTermination()
print("묶음", len(query.recentProgress), "개 처리")
`,
        'rollup.py': `"""out/ 의 이벤트로 매장과 시간별 매출을 계산해 DB 문장으로. 실행: python3 rollup.py > load.sql"""
import glob
import json


def rollup(events):
    """[(매장, 시 'HH', 주문 수, 금액)] 매장, 시간 순. 같은 주문은 한 번, 취소된 주문은 빼기."""
${TODO}

def upsert(row):
    """한 줄을 ${TABLE} 에 넣는 SQL. 이미 있으면 덮어쓰기."""
${TODO}

if __name__ == '__main__':
    events = [json.loads(line) for path in sorted(glob.glob('out/*.jsonl')) for line in open(path, encoding='utf-8')]
    for row in rollup(events):
        print(upsert(row))
`,
      }),
      { sql: `DROP TABLE IF EXISTS ${TABLE}` },
    ],
    steps: [
      {
        label: `토픽 ${TOPIC} 만들기: 파티션 6, 복제 3, 7일 보관 (retention.ms=604800000)`,
        hint: `\`kafka-topics.sh ${BS} --create --topic ${TOPIC} --partitions 6 --replication-factor 3 --config retention.ms=604800000\``,
        check: [{ kafka: { topic: TOPIC, partitions: 6, config: 'retention.ms', value: '604800000' } }],
        solve: [
          sh(
            `kafka-topics.sh ${BS} --create --topic ${TOPIC} --partitions 6 --replication-factor 3 --config retention.ms=604800000`,
          ),
        ],
        note: '파티션 수는 나중에 늘리면 키의 자리가 바뀐다. 한 주 동안 다시 읽을 수 있으면 웬만한 사고는 되돌린다.',
      },
      {
        label: `send.py 를 만들고 (test_send.py) orders-1.jsonl 을 ${TOPIC} 에 보내기`,
        hint: `\`return f"{event['order']}|{json.dumps(event, ensure_ascii=False)}"\`. 테스트 뒤 \`${KEYED(1)}\``,
        check: [{ pythonPass: 'test_send.py' }, { kafka: { topic: TOPIC, contains: `"${first.at(-1)!.order}"` } }],
        solve: [
          edit(
            'send.py',
            TODO,
            `    return f"{event['order']}|{json.dumps(event, ensure_ascii=False)}"
`,
          ),
          sh('python3 test_send.py'),
          sh(KEYED(1)),
        ],
        note: '매장을 키로 하면 큰 매장이 한 파티션에 몰린다. 주문 번호는 고르게 퍼지고, 한 주문의 순서도 지켜진다.',
      },
      {
        label: 'live.py 의 save 를 만들어 Spark Streaming 으로 out/ 에 옮기기 (같은 묶음은 같은 파일)',
        hint: '`os.makedirs("out", exist_ok=True)` 다음 `open(f"out/batch-{batch}.jsonl", "w")` 에 `json.dumps(r.asDict(), ensure_ascii=False)` 를 한 줄씩. `spark-submit live.py`',
        check: [
          {
            state: async (ws, dir) => {
              if (!(await live(ws, first.length)) || !(await ws.disk.isDir(`${dir}/out`))) return false
              let n = 0
              for (const f of await ws.disk.pfs.readdir(`${dir}/out`))
                n += (await ws.disk.readText(`${dir}/out/${f}`)).split('\n').filter(Boolean).length
              return n >= first.length
            },
          },
        ],
        solve: [
          edit(
            'live.py',
            TODO,
            `    os.makedirs("out", exist_ok=True)
    with open(f"out/batch-{batch}.jsonl", "w", encoding="utf-8") as f:
        for r in df.collect():
            f.write(json.dumps(r.asDict(), ensure_ascii=False) + "\\n")
`,
          ),
          sh('spark-submit live.py'),
          sh('wc -l out/*.jsonl'),
        ],
        note: '묶음 번호로 파일 이름을 정하고 덮어쓴다. 죽었다 살아나 같은 묶음이 다시 와도 두 번 쌓이지 않는다.',
      },
      {
        label: 'rollup.py 의 rollup 과 upsert 만들기 (test_rollup.py)',
        hint: '취소된 주문 번호를 set 으로 모으고, 남은 결제를 주문 번호로 하는 dict 에 담으면 겹침이 사라져요. 그다음 (매장, at[11:13]) 로 더해 정렬. upsert 는 ⟦`ON CONFLICT (store, hour) DO UPDATE SET orders = EXCLUDED.orders, amount = EXCLUDED.amount;`¦`ON CONFLICT` 로 이미 있는 줄의 두 값을 새 값으로 (다시 돌려도 한 줄)⟧',
        check: [{ pythonPass: 'test_rollup.py' }],
        solve: [
          edit(
            'rollup.py',
            `빼기."""
${TODO}`,
            `빼기."""
    canceled = {e['order'] for e in events if e['status'] == 'canceled'}
    paid = {e['order']: e for e in events if e['status'] == 'paid' and e['order'] not in canceled}
    totals = {}
    for e in paid.values():
        key = (e['store'], e['at'][11:13])
        n, amount = totals.get(key, (0, 0))
        totals[key] = (n + 1, amount + e['amount'])
    return [(*key, *totals[key]) for key in sorted(totals)]
`,
          ),
          edit(
            'rollup.py',
            `덮어쓰기."""
${TODO}`,
            `덮어쓰기."""
    store, hour, orders, amount = row
    return (f"INSERT INTO ${TABLE} (store, hour, orders, amount) VALUES ('{store}', '{hour}', {orders}, {amount}) "
            "ON CONFLICT (store, hour) DO UPDATE SET orders = EXCLUDED.orders, amount = EXCLUDED.amount;")
`,
          ),
          sh('python3 test_rollup.py'),
        ],
        note: '계산에는 Kafka 도 DB 도 없다. 그래서 1초 만에 테스트할 수 있고, 나중에 Flink 로 바꿔도 그대로 쓴다.',
      },
      {
        label: `표 ${TABLE} (store, hour, orders, amount · 매장과 시간이 기본 키) 을 만들고 결과 올리기`,
        hint: `DB 에서 \`CREATE TABLE ${TABLE} (store text, hour text, orders integer, amount integer, PRIMARY KEY (store, hour))\`. 터미널에서 \`python3 rollup.py > load.sql\` 다음 \`psql -f load.sql\``,
        check: [
          {
            state: async (ws) => {
              // The first file's numbers, or already the whole day's (the next step done early).
              const rows = await ws.db.query<Record<string, unknown>>(QUERY).catch(() => [])
              const got = rows.map((r) => [r.store, r.hour, r.orders, r.amount].join('|')).join('\n')
              return [net(first), all].some(
                (want) =>
                  got ===
                  tableOf(want)
                    .map((r) => r.join('|'))
                    .join('\n'),
              )
            },
          },
        ],
        solve: [
          sql(
            `CREATE TABLE ${TABLE} (store text, hour text, orders integer, amount integer, PRIMARY KEY (store, hour))`,
          ),
          sh('python3 rollup.py > load.sql'),
          sh('psql -f load.sql'),
          sql(QUERY),
        ],
        note: '기본 키가 (매장, 시간) 이라 한 칸은 한 줄이다. ON CONFLICT 는 이 키가 있어야 동작한다.',
      },
      {
        label: '새 주문 (orders-2.jsonl) 을 보내고 이어서 돌려 매출판을 새로 고치기 (표를 지우지 않고)',
        hint: `\`${KEYED(2)}\` 다음 앞과 같이 \`spark-submit live.py\`, \`python3 rollup.py > load.sql\`, \`psql -f load.sql\``,
        check: [{ sql: QUERY, rows: tableOf(all) }, { state: (ws) => live(ws, first.length + second.length) }],
        solve: [
          sh(KEYED(2)),
          sh('spark-submit live.py'),
          sh('python3 rollup.py > load.sql'),
          sh('psql -f load.sql'),
          sql(QUERY),
        ],
        note: '취소가 늦게 온 주문은 앞 시간의 매출을 줄였다. 덮어쓰기라서 지난 칸도 저절로 고쳐진다.',
      },
      lookUp(
        '하루 매출이 가장 큰 매장',
        'best.txt',
        [best],
        { sql: `SELECT store, sum(amount) AS total FROM ${TABLE} GROUP BY store ORDER BY total DESC` },
        '매장 담당자가 처음으로 물어볼 숫자다. 질문이 한 줄 SQL 이면 표를 잘 만든 것이다.',
      ),
      readme({
        problem: '매장이 매출을 다음 날에야 봤다',
        choice: 'Kafka + Spark Streaming. 키는 주문 번호, 저장은 덮어쓰기라 다시 돌려도 같다',
        result: `주문 ${paid.length}건, 두 번 온 ${twice.length}건과 취소 ${canceled.length}건을 바르게 셈`,
        next: '날마다 전체를 다시 계산한다. 주문이 백 배가 되면 바뀐 시간만 계산해야 한다',
      }),
      saveWork(
        ['send.py', 'live.py', 'rollup.py', 'README.md'],
        'feat: 실시간 매출판',
        '결과와 체크포인트는 저장소에 넣지 않는다. 다시 만들 수 있는 것은 코드뿐이면 된다.',
      ),
    ],
  }
})

// ── 2. Airflow: 검사하고 격리하는 하루 파이프라인 ──

const dailyPipeline = job((pick) => {
  const ID = 'lead-build-daily-pipeline'
  const DAG = 'lead_trips_daily'
  const DIR = leadDir(ID)
  const days = range(5).map((i) => `2026-09-${two(7 + i)}`)
  const lines = pick(
    ['1호선', '2호선', '9호선'],
    ['3호선', '4호선', '7호선'],
    ['2호선', '5호선', '6호선'],
    ['1호선', '7호선', '8호선'],
  )
  const [noLine, minus, word] = pick([13, 11, 17], [11, 9, 19], [12, 10, 15], [17, 12, 11])
  const [base, turn] = pick([12, 5], [15, 4], [9, 3], [18, 6])
  // [id, line, minutes]: a row now and then is broken in one of three ways.
  const raw = (d: number) =>
    range(16).map((i) => {
      const k = d * 16 + i
      const line = k % noLine === 5 ? '' : lines[((k * turn) % 7) % 3]!
      const min = k % minus === 7 ? '-4' : k % word === 9 ? '모름' : String(base + ((k * 7) % 35))
      return [`t${k + 1}`, line, min] as const
    })
  const ok = (r: readonly [string, string, string]) => !!r[1] && /^\d+$/.test(r[2])
  const good = (d: number) => raw(d).filter(ok)
  const bad = (d: number) => raw(d).filter((r) => !ok(r))
  const report = (d: number) =>
    csv(
      'line,trips,avg_minutes',
      lines
        .map((l) => ({
          l,
          m: good(d)
            .filter((r) => r[1] === l)
            .map((r) => Number(r[2])),
        }))
        .filter((x) => x.m.length)
        .map((x) => [x.l, x.m.length, Math.floor(sum(x.m) / x.m.length)]),
    )
  const EMPTY_DAY = '2026-09-12'
  const DAG_FIX = `with DAG("${DAG}", start_date=datetime(2026, 9, 1), schedule="0 3 * * *", catchup=False,
         default_args={"owner": "data", "retries": 2, "retry_delay": timedelta(minutes=10)}) as dag:
    tasks = [
        PythonOperator(task_id=name, python_callable=getattr(lead_trips, name))
        for name in ("extract", "validate", "load", "report")
    ]
    extract, validate, load, report = tasks
    extract >> validate >> load >> report
`
  const DAG_TODO = `# 여기에 DAG 를 만들어요: ${DAG}, 매일 03:00, catchup 없이, 재시도 2번
`
  return {
    id: ID,
    title: '하루 파이프라인을 빈 파일에서',
    summary:
      '지하철 이동 기록을 매일 새벽 모아 노선별 리포트를 만든다. 이상한 줄은 버리지 말고 까닭과 함께 따로 모은다. 검사 규칙, 다시 돌려도 되는 저장, DAG 까지 직접 쓴다.',
    rank: 'lead',
    skill: 'Airflow · Python · 데이터 품질',
    chapter: 'airflow-dags',
    culture: '',
    names: [DAG, 'dags/lead_trips.py', 'quarantine/', 'reports/'],
    order:
      '이동 기록 리포트를 매일 아침 낸다. 원본이 지저분하다. 이상한 줄을 조용히 버리면 나중에 숫자를 설명할 수 없으니, 버린 줄은 까닭까지 남겨라.',
    advice:
      '작업은 네 개로 나눠요: 가져오기, 검사, 저장, 리포트. 저마다 날짜 (ds) 하나만 보고 그날 파일만 쓰면, 아무 날이나 다시 돌릴 수 있어요. 검사 규칙을 먼저 함수로 만들고 테스트부터 통과시켜요.',
    done: [
      '빠진 줄이 몇 개고 왜 빠졌는지 바로 나온다. 이게 데이터 팀이 할 일이다.',
      '좋은 파이프라인은 잘 도는 날보다 잘못된 날에 티가 나요. 빈 날에 멈춘 게 제일 잘한 거예요.',
    ],
    files: {
      ...ANSWERS,
      ...Object.fromEntries(
        days.map((d, i) => [
          `source/${d}.csv`,
          csv(
            'id,line,minutes',
            raw(i).map((r) => [...r]),
          ),
        ]),
      ),
      [`source/${EMPTY_DAY}.csv`]: 'id,line,minutes\n',
      'test_trips.py': `"""lead_trips.py 테스트. 실행: python3 test_trips.py (테스트는 고치지 마세요)"""
import os
import sys
import tempfile

sys.path.insert(0, 'dags')
import lead_trips as t

assert t.problem({'id': 'a', 'line': '1호선', 'minutes': '12'}) is None
assert t.problem({'id': 'a', 'line': '1호선', 'minutes': '0'}) is None, '0분은 괜찮아요'
assert t.problem({'id': 'a', 'line': '', 'minutes': '12'}) == 'no_line'
assert t.problem({'id': 'a', 'line': '1호선', 'minutes': '모름'}) == 'bad_minutes'
assert t.problem({'id': 'a', 'line': '1호선', 'minutes': '-4'}) == 'bad_minutes'
assert t.problem({'id': 'a', 'line': '', 'minutes': '모름'}) == 'no_line', '첫 번째 까닭 하나만'

t.BASE = tempfile.mkdtemp()
os.makedirs(f'{t.BASE}/source')
os.makedirs(f'{t.BASE}/wh')
open(f'{t.BASE}/wh/trips.csv', 'w', encoding='utf-8').write('2025-12-31,z,9호선,30\\n')
open(f'{t.BASE}/source/2026-01-01.csv', 'w', encoding='utf-8').write(
    'id,line,minutes\\na,1호선,10\\nb,,5\\nc,1호선,21\\nd,2호선,모름\\n')
for _ in range(2):
    t.extract('2026-01-01')
    t.validate('2026-01-01')
    t.load('2026-01-01')
    t.report('2026-01-01')
read = lambda p: open(f'{t.BASE}/{p}', encoding='utf-8').read()
assert read('quarantine/2026-01-01.csv') == 'id,line,minutes,reason\\nb,,5,no_line\\nd,2호선,모름,bad_minutes\\n'
assert sorted(read('wh/trips.csv').split()) == ['2025-12-31,z,9호선,30', '2026-01-01,a,1호선,10', '2026-01-01,c,1호선,21'], \\
    '두 번 돌려도 그날 것은 한 벌, 다른 날은 그대로'
assert read('reports/2026-01-01.csv') == 'line,trips,avg_minutes\\n1호선,2,15\\n', '평균은 소수점 버림'
open(f'{t.BASE}/source/2026-01-02.csv', 'w', encoding='utf-8').write('id,line,minutes\\n')
t.extract('2026-01-02')
try:
    t.validate('2026-01-02')
except ValueError:
    print('OK — trips')
else:
    raise AssertionError('성한 줄이 하나도 없으면 ValueError 로 멈춰요')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'raw/\nclean/\nquarantine/\nwh/\nreports/\nanswers/\n__pycache__/\n',
        'dags/lead_trips_daily.py': `"""이동 기록 하루치: 가져오기 → 검사 → 저장 → 리포트."""
from datetime import datetime, timedelta  # noqa: F401

from airflow import DAG  # noqa: F401
from airflow.operators.python import PythonOperator  # noqa: F401

import lead_trips  # noqa: F401

${DAG_TODO}`,
        'dags/lead_trips.py': `"""이동 기록 파이프라인이 하는 일. 함수마다 ds (YYYY-MM-DD) 하루치만."""
import csv
import os

BASE = "${DIR}"
FIELDS = ["id", "line", "minutes"]


def rows(path):
    return list(csv.DictReader(open(f"{BASE}/{path}", encoding="utf-8")))


def write(path, fields, items):
    os.makedirs(os.path.dirname(f"{BASE}/{path}"), exist_ok=True)
    with open(f"{BASE}/{path}", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fields, lineterminator="\\n")
        w.writeheader()
        w.writerows(items)


def extract(ds):
    write(f"raw/{ds}.csv", FIELDS, rows(f"source/{ds}.csv"))


def problem(row):
    """이 줄이 이상한 까닭 하나: 'no_line' (노선 없음), 'bad_minutes' (0 이상의 정수가 아님). 멀쩡하면 None."""
${TODO}

def validate(ds):
    """raw/ 를 clean/ 과 quarantine/ (reason 칸을 더해) 으로 나누기. 성한 줄이 없으면 ValueError."""
${TODO}

def load(ds):
    """clean/ 을 wh/trips.csv (ds,id,line,minutes · 머리줄 없음) 에. 다시 돌려도 그날 것은 한 벌."""
${TODO}

def report(ds):
    """wh/trips.csv 의 그날 것으로 reports/ (line,trips,avg_minutes · 노선 순, 평균은 소수점 버림)."""
${TODO}`,
      }),
      { prepare: (disk) => disk.mkdirp(DAGS_DIR) },
    ],
    steps: [
      {
        label: 'dags/lead_trips.py 의 빈 함수 넷 (problem · validate · load · report) 만들기 (test_trips.py)',
        hint: 'problem: 노선이 비면 no_line, `minutes.isdigit()` 이 아니면 bad_minutes. validate: 나눠서 write 두 번, clean 이 비면 `raise ValueError`. load: 그날 (`ds,` 로 시작하는) 줄을 뺀 나머지에 새 줄을 붙여 통째로 다시 쓰기. report: 노선마다 모아 ⟦`sum // len`¦평균을 내되 소수점은 버리기⟧. 고친 뒤 `python3 test_trips.py`',
        check: [{ pythonPass: 'test_trips.py' }],
        solve: [
          edit(
            'dags/lead_trips.py',
            `None."""
${TODO}`,
            `None."""
    if not row["line"]:
        return "no_line"
    if not row["minutes"].isdigit():
        return "bad_minutes"
    return None
`,
          ),
          edit(
            'dags/lead_trips.py',
            `ValueError."""
${TODO}`,
            `ValueError."""
    good, bad = [], []
    for row in rows(f"raw/{ds}.csv"):
        why = problem(row)
        if why:
            bad.append({**row, "reason": why})
        else:
            good.append(row)
    write(f"quarantine/{ds}.csv", FIELDS + ["reason"], bad)
    if not good:
        raise ValueError(f"{ds}: 성한 줄이 하나도 없어요")
    write(f"clean/{ds}.csv", FIELDS, good)
    print(ds, "성한 줄", len(good), "격리", len(bad))
`,
          ),
          edit(
            'dags/lead_trips.py',
            `한 벌."""
${TODO}`,
            `한 벌."""
    path = f"{BASE}/wh/trips.csv"
    os.makedirs(f"{BASE}/wh", exist_ok=True)
    old = open(path, encoding="utf-8").read().splitlines() if os.path.exists(path) else []
    keep = [line for line in old if not line.startswith(ds + ",")]
    new = [f"{ds},{r['id']},{r['line']},{r['minutes']}" for r in rows(f"clean/{ds}.csv")]
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(line + "\\n" for line in keep + new)
`,
          ),
          edit(
            'dags/lead_trips.py',
            `버림)."""
${TODO}`,
            `버림)."""
    minutes = {}
    for line in open(f"{BASE}/wh/trips.csv", encoding="utf-8").read().splitlines():
        day, _, name, m = line.split(",")
        if day == ds:
            minutes.setdefault(name, []).append(int(m))
    out = [{"line": k, "trips": len(v), "avg_minutes": sum(v) // len(v)} for k, v in sorted(minutes.items())]
    write(f"reports/{ds}.csv", ["line", "trips", "avg_minutes"], out)
`,
          ),
          sh('python3 test_trips.py'),
        ],
        note: '이상한 줄을 지우지 않고 까닭과 함께 옮겼다. 원본, 성한 것, 격리한 것을 더하면 늘 처음 줄 수가 된다.',
      },
      {
        label: `dags/lead_trips_daily.py 에 DAG ${DAG} 를 쓰고 (매일 03:00, 재시도 2번) ~/airflow/dags 에 놓은 뒤 ${days[0]} 돌리기`,
        hint: `⟦\`with DAG("${DAG}", start_date=datetime(2026, 9, 1), schedule="0 3 * * *", catchup=False, default_args={"retries": 2, "retry_delay": timedelta(minutes=10)}) as dag:\` 안에 PythonOperator 넷, 마지막에 \`extract >> validate >> load >> report\`¦\`with DAG(…)\` 안에 PythonOperator 넷. 시각은 cron 다섯 칸, 재시도는 \`default_args\` 에. 마지막 줄에서 \`>>\` 로 차례를 이어요⟧. \`cp dags/*.py ~/airflow/dags/\` 다음 \`airflow dags test ${DAG} ${days[0]}\``,
        check: [
          {
            state: async (ws) => {
              const run = (await runsOf(ws.disk, DAG))[days[0]!]
              const g = run?.graph
              return (
                run?.state === 'success' &&
                !!g?.validate?.upstream.includes('extract') &&
                !!g.load?.upstream.includes('validate') &&
                !!g.report?.upstream.includes('load') &&
                (g.extract?.retries ?? 0) >= 2
              )
            },
          },
          { file: `reports/${days[0]}.csv`, equals: report(0) },
        ],
        solve: [
          edit('dags/lead_trips_daily.py', DAG_TODO, DAG_FIX),
          sh('cp dags/lead_trips.py dags/lead_trips_daily.py ~/airflow/dags/'),
          sh('airflow dags list'),
          sh(`airflow dags test ${DAG} ${days[0]}`),
          sh(`cat reports/${days[0]}.csv`),
        ],
        note: '검사가 저장보다 앞이다. 이상한 자료가 창고에 들어간 뒤에 찾으면 이미 누가 그 숫자를 봤다.',
      },
      {
        label: `${days[1]} 부터 ${days[4]} 까지 지난 날 채우기 (backfill) → 리포트 다섯 장`,
        hint: `\`airflow dags backfill ${DAG} -s ${days[1]} -e ${days[4]}\``,
        check: days.map((d, i) => ({ file: `reports/${d}.csv`, equals: report(i) })),
        solve: [sh(`airflow dags backfill ${DAG} -s ${days[1]} -e ${days[4]}`), sh('ls reports quarantine')],
        note: '오늘 날짜 대신 ds 만 봤기 때문에 지난주도 어제도 같은 코드로 만든다.',
      },
      {
        label: `빈 파일이 온 날 (${EMPTY_DAY}) 을 돌려, 검사에서 멈추고 리포트가 안 나가는지 보기`,
        hint: `\`airflow dags test ${DAG} ${EMPTY_DAY}\` 다음 \`airflow tasks states-for-dag-run ${DAG} ${EMPTY_DAY}\``,
        check: [
          {
            state: async (ws) => {
              const run = (await runsOf(ws.disk, DAG))[EMPTY_DAY]
              return (
                run?.state === 'failed' &&
                run.tasks.validate?.state === 'failed' &&
                run.tasks.report?.state !== 'success'
              )
            },
          },
          { file: `reports/${EMPTY_DAY}.csv`, missing: true },
        ],
        solve: [
          sh(`airflow dags test ${DAG} ${EMPTY_DAY}`),
          sh(`airflow tasks states-for-dag-run ${DAG} ${EMPTY_DAY}`),
        ],
        note: '실패가 목표인 시험도 해 본다. 멈추는지 확인하지 않은 안전장치는 없는 것과 같다.',
      },
      lookUp(
        '다섯 날 동안 격리된 줄 가운데 bad_minutes 의 수',
        'bad.txt',
        [sum(range(5).map((d) => bad(d).filter((r) => r[1]).length))],
        { sh: ['cat quarantine/*.csv | grep -c bad_minutes'] },
        '까닭별로 세어 보내면, 원본을 만드는 팀이 무엇부터 고칠지 안다.',
      ),
      lookUp(
        '창고 (wh/trips.csv) 에 있는 줄 수',
        'rows.txt',
        [sum(range(5).map((d) => good(d).length))],
        { sh: ['wc -l wh/trips.csv'], hint: '`wc -l wh/trips.csv`' },
        `다섯 날의 원본 ${days.length * 16}줄에서 격리한 줄을 뺀 수와 같아야 한다.`,
      ),
      readme({
        problem: '지저분한 이동 기록에서 매일 믿을 수 있는 리포트가 필요했다',
        choice: 'Airflow DAG 네 단계. 검사를 저장 앞에 두고, 이상한 줄은 까닭과 함께 격리',
        result: '닷새 치를 다시 채워도 중복이 없고, 빈 날은 리포트 대신 실패로 끝남',
        next: '격리된 줄이 갑자기 늘 때의 알림이 없다. 비율로 기준을 정해야 한다',
      }),
      saveWork(
        ['dags/lead_trips.py', 'dags/lead_trips_daily.py', 'README.md'],
        'feat: 이동 기록 하루 파이프라인',
        'Airflow 폴더의 파일은 배포된 사본이다. 원본은 늘 저장소에 둔다.',
      ),
    ],
  }
})

// ── 3. dbt: 스타 스키마 ──

const starModels = job((pick) => {
  const ID = 'lead-build-star-dbt'
  const stores = pick(
    [
      ['s1', '강남', '서울'],
      ['s2', '판교', '경기'],
      ['s3', '해운대', '부산'],
    ],
    [
      ['s1', '수성', '대구'],
      ['s2', '둔산', '대전'],
      ['s3', '송도', '인천'],
    ],
    [
      ['s1', '상무', '광주'],
      ['s2', '삼산', '울산'],
      ['s3', '홍대', '서울'],
    ],
    [
      ['s1', '서면', '부산'],
      ['s2', '성수', '서울'],
      ['s3', '일산', '경기'],
    ],
  ) as [string, string, string][]
  const from = pick(5001, 6201, 7401, 8801)
  const won = pick(1200, 1500, 900, 1700)
  const turn = pick(5, 3, 4, 6)
  const month = pick(7, 1, 4, 9)
  const orders = range(48).map((i) => ({
    id: from + i,
    store: stores[((i * turn) % 7) % 3]![0],
    status: i % 9 === 4 ? 'canceled' : 'paid',
    cents: 100 * won * (1 + ((i * 7) % 6)),
    at: `2026-${two(month + (i % 3))}-${two(1 + ((i * 5) % 27))} 1${i % 9}:20:00`,
  }))
  // The app writes an order again when it changes: the later row is the one that holds.
  const again = pick([6, 19, 31], [2, 16, 37], [9, 24, 42], [11, 28, 34]).map((i) => ({
    ...orders[i]!,
    cents: orders[i]!.cents + 100 * won,
  }))
  const last = orders.map((o) => again.find((a) => a.id === o.id) ?? o).filter((o) => o.status === 'paid')
  const rows = [...orders, ...again].map((o, i) => [i + 1, o.id, o.store, o.status, o.cents, o.at])
  const months = range(3).map((i) => `2026-${two(month + i)}`)
  const regions = [...stores.map((s) => s[2])].sort()
  const mart = months
    .flatMap((m) =>
      regions.map((r) => {
        const st = stores.find((s) => s[2] === r)![0]
        const mine = last.filter((o) => o.store === st && o.at.startsWith(m))
        return [m, r, String(mine.length), String(sum(mine.map((o) => o.cents / 100)))]
      }),
    )
    .filter((r) => r[2] !== '0')
  const top = [...mart].sort((a, b) => Number(b[3]) - Number(a[3]))[0]!
  const M = 'models/marts'
  const rel = (name: string, kind: string) => ({
    sql: `SELECT table_type FROM information_schema.tables WHERE table_schema = 'analytics' AND table_name = '${name}'`,
    rows: [[kind]],
  })
  const STG = `select order_id, store_id, status, amount, ordered_at
from (
    select
        order_id, store_id, status, amount_cents / 100 as amount, ordered_at,
        row_number() over (partition by order_id order by id desc) as rn
    from {{ source('shop', 'lead_raw_orders') }}
) t
where rn = 1
`
  const FCT = `select o.order_id, o.store_id, o.ordered_at::date as order_date, o.amount
from {{ ref('stg_orders') }} o
where o.status = 'paid'
`
  const MART = `select to_char(f.order_date, 'YYYY-MM') as month, d.region, count(*) as orders, sum(f.amount) as amount
from {{ ref('fct_sales') }} f
join {{ ref('dim_store') }} d on d.store_id = f.store_id
group by 1, 2
`
  const TESTS = `version: 2

models:
  - name: dim_store
    columns:
      - name: store_id
        data_tests: [not_null, unique]
  - name: fct_sales
    columns:
      - name: order_id
        data_tests: [not_null, unique]
      - name: store_id
        data_tests:
          - not_null
          - relationships:
              to: ref('dim_store')
              field: store_id
`
  return {
    id: ID,
    title: '매출 창고를 스타 스키마로 설계하기',
    summary:
      '앱의 주문 표를 그대로 쓰던 리포트가 사람마다 다른 매출을 낸다. dbt 로 원본을 다듬고, 사실 표와 차원 표로 나누고, 테스트를 붙여 모두가 같은 숫자를 보게 한다.',
    rank: 'lead',
    skill: 'dbt · SQL · 데이터 모델링',
    chapter: 'dbt',
    culture: '',
    names: ['stg_orders', 'dim_store', 'fct_sales', 'mart_region_month'],
    order:
      '회의에서 매출이 셋 나왔다. 부서마다 다르게 세서다. 매출의 정의를 한 곳에 두고, 모두 거기서 가져가게 만들어라. 정의는 네가 정하고 근거를 적어라.',
    advice:
      '층을 나눠요. staging 은 원본을 다듬기만, 사실 표 (fct) 는 일어난 일 한 건이 한 줄, 차원 표 (dim) 는 그 일을 설명하는 것. 그리고 "한 줄이 무엇인가" 를 정한 다음 unique 테스트로 못을 박아요.',
    done: [
      '세 부서가 같은 숫자를 봤다. 회의가 10분 만에 끝났다. 이런 일이 제일 값지다.',
      '모델링 질문은 면접에서 거의 꼭 나와요. "사실 표 한 줄이 무엇인가" 에 바로 답할 수 있으면 돼요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('chore: dbt 프로젝트', {
        '.gitignore': 'target/\nanswers/\n',
        'dbt_project.yml': `name: lead_shop
version: '1.0.0'
profile: dativus

models:
  lead_shop:
    staging:
      +materialized: view
    marts:
      +materialized: table
`,
        'models/staging/sources.yml': `version: 2

sources:
  - name: shop
    schema: public
    tables:
      - name: lead_raw_orders
      - name: lead_raw_stores
`,
        [`${M}/dim_store.sql`]: `select store_id, name as store_name, region
from {{ source('shop', 'lead_raw_stores') }}
`,
        'DESIGN.md': `# 매출의 정의

- 매출은 결제된 (paid) 주문만. 취소 (canceled) 는 뺀다
- 앱은 주문이 바뀔 때마다 줄을 새로 쓴다. 같은 order_id 는 id 가 가장 큰 줄이 맞다
- amount_cents 는 100분의 1원. 창고에서는 원으로

# 모델

| 모델 | 한 줄은 | 칸 |
| stg_orders | 주문 하나의 마지막 모습 | order_id, store_id, status, amount, ordered_at |
| dim_store | 매장 하나 | store_id, store_name, region |
| fct_sales | 결제된 주문 하나 | order_id, store_id, order_date, amount |
| mart_region_month | 한 달 한 지역 | month (YYYY-MM), region, orders, amount |
`,
      }),
      {
        sql: `DROP SCHEMA IF EXISTS analytics CASCADE; DROP TABLE IF EXISTS lead_raw_orders, lead_raw_stores;
CREATE TABLE lead_raw_stores (store_id text, name text, region text);
INSERT INTO lead_raw_stores VALUES ${values(stores.map((s) => [...s]))};
CREATE TABLE lead_raw_orders (id integer, order_id integer, store_id text, status text, amount_cents integer, ordered_at timestamp);
INSERT INTO lead_raw_orders VALUES ${values(rows)}`,
      },
    ],
    steps: [
      lookUp(
        '두 줄 이상 있는 주문 번호 모두 (lead_raw_orders)',
        'twice.txt',
        again.map((o) => o.id),
        { sql: 'SELECT order_id FROM lead_raw_orders GROUP BY order_id HAVING count(*) > 1 ORDER BY 1' },
        '그냥 더하면 이 주문들은 두 번 들어간다. 부서마다 숫자가 다르던 까닭의 하나다.',
      ),
      {
        label: 'models/staging/stg_orders.sql 만들기: 주문마다 마지막 줄 하나, 금액은 원으로 → dbt run',
        hint: "`row_number() over (partition by order_id order by id desc)` 가 1 인 줄만, `amount_cents / 100 as amount`, 원본은 `{{ source('shop', 'lead_raw_orders') }}`. `dbt run -s stg_orders`",
        check: [
          rel('stg_orders', 'VIEW'),
          {
            sql: 'SELECT count(*) AS n, count(DISTINCT order_id) AS ids, sum(amount) AS total FROM analytics.stg_orders',
            rows: [
              [
                String(orders.length),
                String(orders.length),
                String(sum(orders.map((o) => (again.find((a) => a.id === o.id) ?? o).cents / 100))),
              ],
            ],
          },
        ],
        solve: [...heredoc('models/staging/stg_orders.sql', STG), sh('dbt run -s stg_orders')],
        note: 'staging 에서는 거르지 않고 다듬기만 한다. 취소도 남겨 두어야 나중에 취소율을 물어볼 수 있다.',
      },
      {
        label: `${M}/fct_sales.sql 만들기: 결제된 주문 하나가 한 줄 → dbt run`,
        hint: "`select order_id, store_id, ordered_at::date as order_date, amount from {{ ref('stg_orders') }} where status = 'paid'`. `dbt run`",
        check: [
          rel('fct_sales', 'BASE TABLE'),
          {
            sql: 'SELECT count(*), sum(amount), min(order_date)::text FROM analytics.fct_sales',
            rows: [
              [
                String(last.length),
                String(sum(last.map((o) => o.cents / 100))),
                [...last.map((o) => o.at.slice(0, 10))].sort()[0]!,
              ],
            ],
          },
        ],
        solve: [...heredoc(`${M}/fct_sales.sql`, FCT), sh('dbt run')],
        note: '지역 이름은 사실 표에 넣지 않는다. 매장이 지역을 옮기면 차원 표 한 줄만 고치면 된다.',
      },
      {
        label: `${M}/schema.yml 에 테스트: dim_store.store_id 와 fct_sales.order_id 는 not_null · unique, fct_sales.store_id 는 dim_store 에 있는 것만 → dbt test`,
        hint: "`models:` 아래 모델마다 `columns:` 와 `data_tests: [not_null, unique]`. 관계는 `- relationships:` 아래 `to: ref('dim_store')`, `field: store_id`. `dbt test`",
        check: [
          { file: 'target/run_results.json', contains: 'relationships' },
          { file: 'target/run_results.json', contains: 'unique_fct_sales_order_id' },
          { file: 'target/run_results.json', contains: 'unique_dim_store_store_id' },
          {
            state: async (ws, dir) => {
              const text = (await ws.disk.exists(`${dir}/target/run_results.json`))
                ? await ws.disk.readText(`${dir}/target/run_results.json`)
                : ''
              return !!text && !/"status":\s*"(fail|error)"/.test(text)
            },
          },
        ],
        solve: [...heredoc(`${M}/schema.yml`, TESTS), sh('dbt test')],
        note: '"주문 하나가 한 줄" 이라는 약속을 기계가 매일 확인한다. 깨지면 리포트보다 먼저 안다.',
      },
      {
        label: `${M}/mart_region_month.sql 만들기: 달과 지역별 주문 수와 매출 → dbt build 가 모두 통과`,
        hint: "`fct_sales` 와 `dim_store` 를 ref 로 붙여 `to_char(order_date, 'YYYY-MM') as month, region, count(*) as orders, sum(amount) as amount`. `dbt build`",
        check: [
          {
            sql: 'SELECT month, region, orders, amount FROM analytics.mart_region_month ORDER BY month, region COLLATE "C"',
            rows: mart,
          },
        ],
        solve: [
          ...heredoc(`${M}/mart_region_month.sql`, MART),
          sh('dbt build'),
          sql('SELECT * FROM analytics.mart_region_month ORDER BY month, region'),
        ],
        note: '회의에서 보는 표는 여기 하나다. 다른 질문이 생기면 원본이 아니라 fct 와 dim 에서 새로 만든다.',
      },
      lookUp(
        '매출이 가장 컸던 달과 지역 (예: 2025-12 제주)',
        'top.txt',
        [`${top[0]} ${top[1]}`],
        {
          sql: "SELECT month || ' ' || region AS top, amount FROM analytics.mart_region_month ORDER BY amount DESC LIMIT 1",
        },
        '이제 이 질문에 답이 하나다.',
      ),
      readme({
        problem: '부서마다 매출이 달라 회의에서 숫자를 믿지 못했다',
        choice: 'dbt 스타 스키마. 사실 표 한 줄은 결제된 주문 하나, 지역은 차원 표에',
        result: `원본 ${rows.length}줄에서 결제 ${last.length}건, 테스트 여섯 개가 정의를 지킴`,
        next: '매장이 지역을 옮긴 역사는 남지 않는다. 필요해지면 차원 표를 SCD2 로',
      }),
      saveWork(
        [
          'models/staging/stg_orders.sql',
          `${M}/fct_sales.sql`,
          `${M}/mart_region_month.sql`,
          `${M}/schema.yml`,
          'README.md',
        ],
        'feat: 매출 스타 스키마',
        '매출의 정의가 코드가 됐다. 바꾸려면 리뷰를 받아야 하고, 그래서 믿을 수 있다.',
      ),
    ],
  }
})

// ── 4. Docker · CI · Kubernetes: 코드에서 운영까지 ──

const shipService = job((pick) => {
  const ID = 'lead-build-ship-service'
  const [STEP, WON] = pick([5, 100], [8, 150], [4, 50], [6, 200])
  const BASE = pick(1550, 1400, 1650, 1500)
  const REG = 'registry.corp.local/lead/fare'
  const BRANCH = 'feat/fare-v2'
  const WF = '.github/workflows/ci.yml'
  const DOCKERFILE = `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY fare.py main.py ./
USER app
CMD ["python3", "main.py"]
`
  const CI_TODO = `# 여기에 CI 를 써요: push 마다 test_fare.py 를 돌리기
`
  const CI = `name: CI
on:
  push:
    branches: ['**']
jobs:
  test:
    name: 테스트
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
      - name: 요금 테스트
        run: python3 test_fare.py
`
  const YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fare
  namespace: lead
spec:
  replicas: 3
  selector:
    matchLabels:
      app: fare
  template:
    metadata:
      labels:
        app: fare
    spec:
      containers:
        - name: fare
          image: ${REG}:1.0
          env:
            - name: FARE_KEY
              valueFrom:
                secretKeyRef:
                  name: fare-key
                  key: key
          resources:
            requests:
              memory: 96Mi
            limits:
              memory: 192Mi
`
  const image = async (ws: Workspace, tag: string) => {
    const d = await readDocker(ws.disk)
    const img = findImage(d, `${REG}:${tag}`)
    return img && d.registry[`${REG}:${tag}`] && imageSize(img) < 250_000_000 && !img.files['/app/.env'] ? img : null
  }
  const running = async (ws: Workspace, tag: string) => {
    const pods = (await snapshot(ws.disk)).pods.filter((p) => p.ns === 'lead' && p.owner === 'fare')
    return pods.length >= 3 && pods.every((p) => p.ready && p.spec.image === `${REG}:${tag}`)
  }
  const runs = async (ws: Workspace) => (await readRuns(ws.disk)).filter((r) => r.dir === leadDir(ID))
  const V1 = `    return BASE + max(0, km - 10) // ${STEP} * ${WON}
`
  const V2 = `    extra = max(0, km - 10)
    return BASE + -(-extra // ${STEP}) * ${WON}
`
  return {
    id: ID,
    title: '요금 서비스를 코드에서 운영까지',
    summary:
      '요금 계산 서비스를 이미지로 만들고, CI 로 지키고, 쿠버네티스에 올린다. Dockerfile, CI, 배포 파일을 모두 빈 파일에서 쓰고, 요금 규칙이 바뀐 새 버전을 멈춤 없이 바꿔 올린다.',
    rank: 'lead',
    skill: 'Docker · CI · Kubernetes · Linux',
    chapter: 'k8s-pods',
    culture: '',
    names: [`${REG}:1.0`, `${REG}:1.1`, '네임스페이스 lead', BRANCH],
    order:
      '요금 계산을 서비스 하나로 뗀다. 손으로 서버에 복사하는 배포는 이제 없다. 테스트를 통과한 것만 이미지가 되고, 이미지만 운영에 올라간다. 길을 처음부터 깔아라.',
    advice:
      '순서대로 가요: 이미지, 레지스트리, 배포, 그다음 CI. 비밀값은 이미지에도 YAML 에도 넣지 말고 Secret 으로요. 새 버전은 새 태그로 올려야 되돌릴 곳이 있어요. latest 는 어제의 latest 를 못 찾아요.',
    done: [
      '버튼 하나 없이도 어디서 무엇이 도는지 보인다. 다른 팀도 이 길로 옮기자.',
      '코드에서 운영까지 한 번 깔아 본 사람은 어디서 막혀도 겁이 덜 나요. 그림으로 그려 두면 면접에도 좋아요.',
    ],
    files: {
      ...ANSWERS,
      '.env': 'FARE_KEY=fk-local-only\n',
      'key.txt': 'fk-prod-7721\n',
    },
    setup: [
      repo('feat: 요금 계산', {
        '.gitignore': '.env\nkey.txt\nanswers/\n__pycache__/\n',
        'requirements.txt': 'requests==2.32.3\n',
        'fare.py': `"""지하철 요금: 10km 까지 기본, 그 뒤 ${STEP}km 마다 ${WON}원."""

BASE = ${BASE}


def fare(km):
${V1}`,
        'main.py': `"""요금 서비스. 실행: python3 main.py"""
import os

from fare import fare

if not os.environ.get('FARE_KEY'):
    raise SystemExit('FARE_KEY 가 없어요')
print('fare 준비, 10km =', fare(10))
`,
        'test_fare.py': `from fare import BASE, fare

assert fare(3) == BASE
assert fare(10) == BASE
assert fare(${10 + STEP}) == BASE + ${WON}
assert fare(${10 + 2 * STEP}) == BASE + ${2 * WON}
print('OK — fare')
`,
        [WF]: CI_TODO,
      }),
    ],
    steps: [
      {
        label:
          'Dockerfile 을 쓰고 fare:1.0 으로 만들어 돌려 보기: python:3.12-slim, 패키지 먼저, .env 와 key.txt 는 빼고, root 아닌 USER',
        hint: '`COPY requirements.txt .`, `RUN pip install --no-cache-dir -r requirements.txt`, `COPY fare.py main.py ./`, `USER app`, `CMD ["python3", "main.py"]`. `docker build -t fare:1.0 .` 다음 `docker run --rm --env-file .env fare:1.0`',
        check: [
          {
            state: async (ws) => {
              const img = findImage(await readDocker(ws.disk), 'fare:1.0')
              if (!img || imageSize(img) > 250_000_000) return false
              const at = (re: RegExp) => img.layers.findIndex((l) => re.test(l.createdBy))
              return (
                !img.files['/app/.env'] &&
                !img.files['/app/key.txt'] &&
                !!img.files['/app/main.py'] &&
                at(/pip3? install/) >= 0 &&
                at(/^USER (?!root\b|0\b)/) >= 0
              )
            },
          },
        ],
        solve: [
          ...heredoc('Dockerfile', DOCKERFILE),
          sh('docker build -t fare:1.0 .'),
          sh('docker run --rm --env-file .env fare:1.0'),
        ],
        note: '필요한 파일만 이름을 적어 담았다. COPY . . 은 나중에 생길 비밀까지 담는다.',
      },
      {
        label: `레지스트리에 ${REG}:1.0 으로 올리기`,
        hint: `\`docker tag fare:1.0 ${REG}:1.0\` 다음 \`docker push ${REG}:1.0\``,
        check: [{ state: async (ws) => !!(await image(ws, '1.0')) }],
        solve: [sh(`docker tag fare:1.0 ${REG}:1.0`), sh(`docker push ${REG}:1.0`)],
        note: '클러스터는 내 PC 의 이미지를 모른다. 레지스트리에 있는 것만 받아 간다.',
      },
      {
        label:
          '네임스페이스 lead 와 Secret fare-key (키 이름 key, 값은 key.txt) 를 만들고, deploy.yaml 을 써서 파드 셋 띄우기',
        hint: `\`kubectl create namespace lead\`, \`kubectl -n lead create secret generic fare-key --from-literal=key=$(cat key.txt)\`. deploy.yaml 은 Deployment fare, replicas 3, image ${REG}:1.0, env 의 FARE_KEY 는 \`valueFrom.secretKeyRef\`, 메모리 requests · limits. \`kubectl apply -f deploy.yaml\``,
        check: [
          {
            state: async (ws) => {
              const pods = (await snapshot(ws.disk)).pods.filter((p) => p.ns === 'lead' && p.owner === 'fare')
              return (
                pods.length >= 3 &&
                pods.every(
                  (p) =>
                    p.ready &&
                    p.spec.reqMem > 0 &&
                    p.spec.limMem > 0 &&
                    p.spec.env.some((e) => e.name === 'FARE_KEY' && e.secret?.name === 'fare-key'),
                )
              )
            },
          },
        ],
        solve: [
          sh('kubectl create namespace lead'),
          sh('kubectl -n lead create secret generic fare-key --from-literal=key=$(cat key.txt)'),
          ...heredoc('deploy.yaml', YAML),
          sh('kubectl apply -f deploy.yaml'),
          sh('kubectl -n lead get pods'),
        ],
        note: 'deploy.yaml 에는 키의 이름만 있다. 저장소를 다 보여 줘도 비밀은 새지 않는다.',
      },
      {
        label: `브랜치 ${BRANCH} 에서 CI (${WF}) 를 쓰고 push 해 초록 보기 (Dockerfile · deploy.yaml 도 함께 커밋)`,
        hint: `\`git switch -c ${BRANCH}\`. \`on: push\` 와 job 하나: checkout, setup-python, \`run: python3 test_fare.py\`. \`git add Dockerfile deploy.yaml .github\`, \`git commit -m "ci: 요금 테스트"\`, \`git push origin ${BRANCH}\`, \`gh run view\``,
        check: [
          {
            state: async (ws) =>
              (await runs(ws)).some(
                (r) =>
                  r.branch === BRANCH &&
                  r.status === 'success' &&
                  r.jobs.some((j) => j.steps.some((s) => s.log.includes('test_fare.py'))),
              ),
          },
          { gitSame: { ref: BRANCH, file: 'Dockerfile' } },
        ],
        solve: [
          sh(`git switch -c ${BRANCH}`),
          edit(WF, CI_TODO, CI),
          sh('git add Dockerfile deploy.yaml .github'),
          sh('git commit -m "ci: 요금 테스트"'),
          sh(`git push origin ${BRANCH}`),
          sh('gh run view'),
        ],
        note: '길을 깔았으니 이제 규칙을 바꿔 본다. 테스트가 있어야 규칙을 겁내지 않고 바꾼다.',
      },
      {
        label: `새 규칙 "${STEP}km 를 조금이라도 넘으면 ${WON}원" 을 테스트에 먼저 더해 (fare(11) == BASE + ${WON}, fare(${11 + STEP}) == BASE + ${2 * WON}) push 해서 빨강을 보고, fare.py 를 고쳐 초록 만들기`,
        hint: `test_fare.py 에 두 줄을 더하고 커밋 · push (빨강). ⟦올림은 \`-(-extra // ${STEP})\`¦파이썬의 \`//\` 는 버림이에요. 올림이 되게 바꿔요⟧. 고쳐서 \`python3 test_fare.py\` 가 통과하면 커밋 · push (초록).`,
        check: [
          {
            state: async (ws) => {
              const mine = (await runs(ws)).filter((r) => r.branch === BRANCH)
              return mine.some((r) => r.status === 'failure') && mine.at(-1)?.status === 'success'
            },
          },
          { gitFile: { ref: BRANCH, file: 'test_fare.py', contains: ['fare(11)', `fare(${11 + STEP})`] } },
          { pythonPass: 'test_fare.py' },
        ],
        solve: [
          edit(
            'test_fare.py',
            `assert fare(${10 + STEP}) == BASE + ${WON}\n`,
            `assert fare(11) == BASE + ${WON}\nassert fare(${10 + STEP}) == BASE + ${WON}\nassert fare(${11 + STEP}) == BASE + ${2 * WON}\n`,
          ),
          sh('git commit -am "test: 넘으면 올림"'),
          sh(`git push origin ${BRANCH}`),
          edit('fare.py', V1, V2),
          sh('python3 test_fare.py'),
          sh('git commit -am "feat: 넘으면 올림"'),
          sh(`git push origin ${BRANCH}`),
          sh('gh run list'),
        ],
        note: '빨강을 먼저 봤으니, 초록은 우연이 아니라 고친 덕분이다.',
      },
      {
        label: `새 버전을 ${REG}:1.1 로 만들어 올리고, deploy.yaml 의 태그를 바꿔 멈춤 없이 교체하기`,
        hint: `\`docker build -t ${REG}:1.1 .\`, \`docker push ${REG}:1.1\`, deploy.yaml 의 \`:1.0\` 을 \`:1.1\` 로, \`kubectl apply -f deploy.yaml\`, \`kubectl -n lead rollout status deploy/fare\``,
        check: [
          {
            state: async (ws) => {
              const img = await image(ws, '1.1')
              const old = await image(ws, '1.0')
              return (
                !!img && !!old && img.files['/app/fare.py'] !== old.files['/app/fare.py'] && (await running(ws, '1.1'))
              )
            },
          },
          { file: 'deploy.yaml', contains: `${REG}:1.1` },
        ],
        solve: [
          sh(`docker build -t ${REG}:1.1 .`),
          sh(`docker push ${REG}:1.1`),
          edit('deploy.yaml', `${REG}:1.0`, `${REG}:1.1`),
          sh('kubectl apply -f deploy.yaml'),
          sh('kubectl -n lead rollout status deploy/fare'),
          sh('kubectl -n lead rollout history deploy/fare'),
        ],
        note: '1.0 은 그대로 남아 있다. 잘못되면 태그 하나만 되돌리면 어제로 돌아간다.',
      },
      readme({
        problem: '서버에 손으로 복사해 배포해서, 무엇이 도는지 아무도 몰랐다',
        choice: 'Docker 이미지 + CI + Kubernetes. 테스트를 통과한 것만, 새 태그로, 비밀은 Secret 으로',
        result: '파드 셋으로 멈춤 없이 1.0 에서 1.1 로, 되돌리기는 태그 하나',
        next: '이미지 만들기와 배포는 아직 손으로 한다. 다음은 CI 가 이미지까지 만들게',
      }),
      {
        label: `README.md 와 deploy.yaml 까지 커밋하고 main 에 합치기`,
        hint: `\`git add README.md deploy.yaml\`, \`git commit -m "docs: 배포 길"\`, \`git switch main\`, \`git merge ${BRANCH}\``,
        check: ['Dockerfile', 'deploy.yaml', 'fare.py', 'README.md', WF].map((file) => ({
          gitSame: { ref: 'main', file },
        })),
        solve: [
          sh('git add README.md deploy.yaml'),
          sh('git commit -m "docs: 배포 길"'),
          sh('git switch main'),
          sh(`git merge ${BRANCH}`),
        ],
        note: '운영에 도는 것과 main 에 있는 것이 같다. 이 한 줄이 지켜지면 새벽에 덜 헤맨다.',
      },
    ],
  }
})

// ── 5. Spark → Redis: 랭킹을 미리 계산해 바로 보여 주기 ──

const rankingServe = job((pick) => {
  const ID = 'lead-build-ranking'
  const first = pick(1, 21, 41, 61)
  const [turn, shift, odd] = pick([7, 5, 37], [11, 8, 31], [13, 3, 43], [17, 11, 29])
  const songs = range(12).map((i) => `길-${two(first + i)}`)
  const walks = (day: number) =>
    range(400).map((i) => ({
      member: `m${1 + ((i * turn + day) % 60)}`,
      path: songs[((i * i + day * shift) % 29) % 12]!,
      steps: i % odd === 3 ? 200000 : 900 + ((i * 131 + day * 17) % 4100),
    }))
  const MAX = 50000
  const top = (day: number) => {
    const sets = new Map<string, Set<string>>()
    for (const w of walks(day)) if (w.steps <= MAX) sets.set(w.path, (sets.get(w.path) ?? new Set()).add(w.member))
    return [...sets]
      .map(([path, m]) => ({ path, n: m.size }))
      .sort((a, b) => b.n - a.n || (a.path < b.path ? -1 : 1))
      .slice(0, 5)
  }
  const file = (day: number) =>
    csv(
      'member,path,steps',
      walks(day).map((w) => [w.member, w.path, w.steps]),
    )
  const D = [1, 2].map(top)
  const want = (day: number) =>
    [...D[day - 1]!]
      .sort((a, b) => b.n - a.n || (a.path < b.path ? 1 : -1))
      .flatMap((x) => [x.path, String(x.n)])
      .join('\n')
  const SPARK_TODO = `# 여기에: 이상한 걸음 (steps > ${MAX}) 을 빼고, 길마다 다녀간 사람 수 (members, 겹침 없이) 를 세어 out/ 에 CSV 하나로
`
  const SPARK_FIX = `ranked = (walks.where(F.col("steps") <= ${MAX})
          .groupBy("path")
          .agg(F.countDistinct("member").alias("members"))
          .orderBy(F.desc("members"), "path"))
ranked.show()
ranked.coalesce(1).write.mode("overwrite").csv("out", header=True)
`
  return {
    id: ID,
    title: '산책길 랭킹: 미리 계산해서 바로 보여 주기',
    summary:
      '인기 산책길 화면이 열 때마다 기록 전체를 세느라 4초가 걸린다. Spark 로 밤에 미리 세고 Redis 에 올려 바로 꺼내 준다. 갈아 끼우는 동안 빈 화면이 보이지 않게 한다.',
    rank: 'lead',
    skill: 'Spark · Redis · 설계',
    chapter: 'redis-zset',
    culture: '',
    names: ['rank:paths', 'rank:paths:next', 'job.py', 'serve.py'],
    order:
      '인기 산책길이 4초 걸린다. 사용자는 2초면 나간다. 매번 세지 말고 미리 세어 둬라. 새 랭킹으로 바꾸는 순간에도 화면이 비면 안 된다.',
    advice:
      '읽기가 많고 하루 한 번 바뀌면 미리 계산이 답이에요. Redis 의 정렬된 집합 (ZSET) 은 점수 순으로 바로 꺼내 줘요. 새 키에 다 넣은 다음 RENAME 으로 바꾸면 한순간에 갈아 끼워져요.',
    done: [
      '4초가 2밀리초가 됐다. 밤에 한 번 일하고 낮에 쉬는 구조, 좋다.',
      '"캐시를 어떻게 채우고 언제 지우나" 는 설계 면접의 단골이에요. 갈아 끼우기까지 말하면 확실해요.',
    ],
    files: {
      ...ANSWERS,
      'data/day1.csv': file(1),
      'data/day2.csv': file(2),
      'test_serve.py': `"""serve.py 테스트. 실행: python3 test_serve.py (테스트는 고치지 마세요)"""
from serve import commands

rows = [('길-01', 9), ('길-02', 7), ('길-03', 7), ('길-04', 2)]
got = commands(rows, top=3)
assert got[0] == 'redis-cli DEL rank:paths:next', '지난번에 만들다 만 것부터 치워요'
assert got[1:4] == [
    'redis-cli ZADD rank:paths:next 9 길-01',
    'redis-cli ZADD rank:paths:next 7 길-02',
    'redis-cli ZADD rank:paths:next 7 길-03',
], got
assert got[4] == 'redis-cli EXPIRE rank:paths:next 172800', '이틀 뒤에는 사라지게 (밤 작업이 이틀 넘게 죽으면 옛 랭킹을 안 보여 줘요)'
assert got[5] == 'redis-cli RENAME rank:paths:next rank:paths', '다 채운 다음 한 번에 바꾸기'
assert len(got) == 6
assert commands([], top=3) == [], '셀 것이 없으면 있던 랭킹을 건드리지 않아요'
print('OK — serve')
`,
    },
    setup: [
      repo('chore: 뼈대', {
        '.gitignore': 'data/\nout/\nload.sh\nanswers/\n__pycache__/\n',
        'job.py': `"""길마다 다녀간 사람 수. 실행: spark-submit job.py data/day1.csv"""
import sys

from pyspark.sql import SparkSession, functions as F  # noqa: F401

spark = SparkSession.builder.appName("lead-ranking").getOrCreate()
walks = spark.read.csv(sys.argv[1], header=True, inferSchema=True)
${SPARK_TODO}spark.stop()
`,
        'serve.py': `"""out/ 의 랭킹을 Redis 에 올릴 명령으로. 실행: python3 serve.py > load.sh"""
import csv
import glob


def commands(rows, top=5):
    """rows 는 [(길, 사람 수)] 많은 순. 새 키를 다 채운 뒤 한 번에 바꾸는 redis-cli 명령 목록."""
${TODO}

if __name__ == '__main__':
    path = glob.glob('out/part-*')[0]
    rows = [(r['path'], int(r['members'])) for r in csv.DictReader(open(path, encoding='utf-8'))]
    print('\\n'.join(commands(rows)))
`,
      }),
      { redis: [['DEL', 'rank:paths', 'rank:paths:next']] },
    ],
    steps: [
      lookUp(
        `day1.csv 에서 사람이 하루에 걸을 수 없는 기록 (${MAX}걸음 넘음) 의 수`,
        'odd.txt',
        [walks(1).filter((w) => w.steps > MAX).length],
        { sh: ['cut -d, -f3 data/day1.csv | sort -n | tail -15', 'grep -c ",200000$" data/day1.csv'] },
        '흔들어서 걸음을 채운 기록이다. 넣어도 되는지 정하는 것도 만드는 사람의 일이다.',
      ),
      {
        label: `job.py 를 완성해 day1 의 랭킹을 out/ 에: 이상한 걸음은 빼고, 길마다 다녀간 사람 수 (members)`,
        hint: `\`walks.where(F.col("steps") <= ${MAX}).groupBy("path").agg(F.countDistinct("member").alias("members")).orderBy(F.desc("members"), "path")\`, 쓰기는 \`.coalesce(1).write.mode("overwrite").csv("out", header=True)\`. \`spark-submit job.py data/day1.csv\``,
        check: [
          {
            state: async (ws, dir) => {
              if (!(await ws.disk.isDir(`${dir}/out`))) return false
              const parts = (await ws.disk.pfs.readdir(`${dir}/out`)).filter((f) => f.startsWith('part-'))
              if (parts.length !== 1) return false
              const text = await ws.disk.readText(`${dir}/out/${parts[0]}`)
              return D.some((d) => d.every((x) => text.includes(`${x.path},${x.n}`)))
            },
          },
        ],
        solve: [edit('job.py', SPARK_TODO, SPARK_FIX), sh('spark-submit job.py data/day1.csv'), sh('cat out/part-*')],
        note: '걸음 수가 아니라 사람 수로 센다. 한 사람이 백 번 걸은 길보다 백 사람이 한 번 걸은 길이 인기 길이다.',
      },
      fixCode(
        '⟦새 키를 다 채운 뒤 한 번에 바꾸기¦갈아 끼우는 동안 빈 랭킹이 보인다⟧',
        'serve.py',
        'test_serve.py',
        TODO,
        `    if not rows:
        return []
    out = ['redis-cli DEL rank:paths:next']
    out += [f'redis-cli ZADD rank:paths:next {n} {path}' for path, n in rows[:top]]
    return out + ['redis-cli EXPIRE rank:paths:next 172800', 'redis-cli RENAME rank:paths:next rank:paths']
`,
        '비었으면 `[]`. `DEL rank:paths:next`, 거기에 ZADD 를 top 개, `EXPIRE … 172800`, 마지막에 `RENAME rank:paths:next rank:paths`.',
        '있던 키를 지우고 다시 채우면 그 사이에 빈 랭킹이 보인다. 옆에서 만들어 이름만 바꾼다.',
      ),
      {
        label: 'day1 의 랭킹을 Redis 에 올리고 (load.sh), 위에서부터 다섯 꺼내 보기',
        hint: '`python3 serve.py > load.sh`, `bash load.sh`, `redis-cli ZREVRANGE rank:paths 0 4 WITHSCORES`',
        check: [
          { redis: { key: 'rank:paths:next', exists: false } },
          { redis: { key: 'rank:paths', exists: true, ttlMax: 172800 } },
          {
            state: async (ws) =>
              (await ws.disk.exists(`${leadDir(ID)}/load.sh`)) &&
              (await ws.disk.readText(`${leadDir(ID)}/load.sh`)).includes('RENAME rank:paths:next rank:paths'),
          },
        ],
        solve: [
          sh('python3 serve.py > load.sh'),
          sh('bash load.sh'),
          sh('redis-cli ZREVRANGE rank:paths 0 4 WITHSCORES'),
        ],
        note: '화면은 이제 기록을 세지 않고 다섯 줄만 꺼낸다. 기록이 천만 줄이 되어도 꺼내는 시간은 같다.',
      },
      {
        label: '다음 날 (day2) 것으로 갈아 끼우기',
        hint: '`spark-submit job.py data/day2.csv`, `python3 serve.py > load.sh`, `bash load.sh`',
        check: [{ redisCmd: { cmd: ['ZREVRANGE', 'rank:paths', '0', '-1', 'WITHSCORES'], reply: want(2) } }],
        solve: [
          sh('spark-submit job.py data/day2.csv'),
          sh('python3 serve.py > load.sh'),
          sh('bash load.sh'),
          sh('redis-cli ZREVRANGE rank:paths 0 4 WITHSCORES'),
        ],
        note: 'RENAME 은 한순간이다. 바뀌기 전에 읽은 사람은 어제 것을, 뒤에 읽은 사람은 오늘 것을 본다. 빈 화면은 아무도 못 본다.',
      },
      lookUp(
        'day2 의 1등 길과 다녀간 사람 수 (예: 길-99 12)',
        'first.txt',
        [`${want(2).split('\n')[0]} ${want(2).split('\n')[1]}`],
        { sh: ['redis-cli ZREVRANGE rank:paths 0 0 WITHSCORES'] },
        '점수가 같으면 Redis 는 이름의 역순으로 준다. 동점을 어떻게 보여 줄지도 정해 둔다.',
      ),
      readme({
        problem: '인기 산책길 화면이 열 때마다 전체를 세어 4초 걸렸다',
        choice: '밤에 Spark 로 미리 세고 Redis ZSET 으로 제공. 새 키를 채워 RENAME 으로 교체',
        result: '꺼내는 데 몇 밀리초, 바꾸는 동안에도 빈 화면 없음',
        next: '하루 한 번이라 오늘 갑자기 뜬 길은 내일 보인다. 필요하면 시간마다 돌린다',
      }),
      saveWork(
        ['job.py', 'serve.py', 'README.md'],
        'feat: 산책길 랭킹 미리 계산',
        '이상한 걸음의 기준과 동점 규칙이 코드와 문서에 있다. 물어보면 가리킬 곳이 있다.',
      ),
    ],
  }
})

export const leadBuildSpecs1 = [liveSales, dailyPipeline, starModels, shipService, rankingServe]
