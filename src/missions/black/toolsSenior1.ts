import { readState as readK8s, saveState as saveK8s, snapshot } from '../../k8s/engine'
import type { Deployment, PodSpec } from '../../k8s/engine'
import { appsNamed, readCsvOutput, stageNames } from '../../spark/history'
import { readStreamRuns, rowsIn } from '../../spark/streams'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ANSWERS, csv, edit, fixCode, job, lookUp, range, repo, saveWork, sh, sum, writeDoc } from './parts'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 시니어 첫 묶음: Spark · Spark Streaming · Kubernetes. */

const BS = '--bootstrap-server localhost:9092'

// ── 1. Spark: 조인했더니 매출이 늘었다 ──

export const fanOutJoin = job((pick) => {
  const grades = pick(['A', 'B', 'C'], ['골드', '실버', '일반'], ['S', 'M', 'L'], ['직영', '가맹', '제휴'])
  const NONE = '미정'
  const base = pick(100, 300, 500, 700)
  const unit = pick(1100, 1300, 1700, 1900)
  const moved = pick([2, 7, 11], [4, 9], [1, 6, 8, 13], [3, 5, 12])
  const lost = pick([15], [10, 14], [17], [0, 16])
  const shops = range(18).map((i) => ({
    shop: `m${base + i}`,
    now: grades[(i * 5) % 3]!,
    before: grades[(i * 5 + 1) % 3]!,
  }))
  const orders = range(900).map((i) => ({
    id: i + 1,
    shop: shops[i % 5 < 3 ? (i >> 2) % 6 : (i * 7) % 18]!.shop,
    amount: unit * (1 + ((i * 11) % 23)),
  }))
  const gradeOf = (shop: string) => {
    const i = shops.findIndex((s) => s.shop === shop)
    return lost.includes(i) ? NONE : shops[i]!.now
  }
  const all = [...grades, NONE]
  const total = (g: string) => sum(orders.filter((o) => gradeOf(o.shop) === g).map((o) => o.amount))
  const ASK = grades[pick(0, 1, 2, 0)]!
  const history = shops.flatMap((s, i) =>
    lost.includes(i)
      ? []
      : moved.includes(i)
        ? [
            [s.shop, s.before, `2025-0${1 + (i % 9)}-01`],
            [s.shop, s.now, `2026-0${1 + (i % 4)}-15`],
          ]
        : [[s.shop, s.now, `2025-0${1 + (i % 9)}-01`]],
  )
  const APP = 'black-grade-sales'
  const JOIN_BUG = `joined = orders.join(shops, "shop")
`
  const JOIN_FIX = `newest = shops.groupBy("shop").agg(F.max("since").alias("since"))
latest = shops.join(newest, ["shop", "since"]).select("shop", "grade")
joined = orders.join(F.broadcast(latest), "shop", "left").withColumn("grade", F.coalesce("grade", F.lit("${NONE}")))
same_rows(orders.count(), joined.count())
`
  const GUARD_BUG = `    print(before, after)
`
  const GUARD_FIX = `    if before != after:
        raise SystemExit(f'조인 앞 {before}줄, 뒤 {after}줄: 줄이 늘거나 줄었어요')
`
  const right = async (ws: Workspace, dir: string) => {
    const out = await readCsvOutput(ws.disk, `${dir}/out/by_grade`)
    return !!out && out.rows.length === all.length && out.rows.every((r) => Number(r.total) === total(String(r.grade)))
  }
  return {
    id: 'black-join-grows',
    title: '조인했더니 매출이 늘었다',
    summary:
      '주문에 매장 등급을 붙이는 Spark 잡을 돌리면 매출이 늘어난다. ⟦등급이 바뀐 매장은 줄이 둘이고, 등급이 없는 매장의 주문은 사라진다. 한 줄은 한 줄로 남게 고치고, 어긋나면 멈추게 한다.¦느는 매장도, 사라지는 매장도 있다. 까닭을 찾아 고치고, 또 어긋나면 멈추게 한다.⟧',
    rank: 'senior',
    skill: 'Spark · Python',
    chapter: 'shuffle',
    culture: '조인 앞뒤의 줄 수를 세고, 다르면 결과를 내지 않는다',
    names: ['job.py', 'guard.py', 'out/by_grade'],
    order: '등급 붙였더니 매출이 늘었어. 등급 제도의 힘이야. 주간 보고 1면에 넣었으니까 그런 줄 알아.',
    advice:
      '조인은 짝이 둘이면 줄을 둘로 만들고, 짝이 없으면 (inner) 줄을 버려요. 둘 다 오류가 아니라서 숫자만 조용히 달라져요. 매장마다 마지막 등급 한 줄만 남긴 다음 붙이고, 없는 매장은 left 로 살려요.',
    done: [
      '매출이 도로 줄었네. 1면은 이미 인쇄됐는데. 정정 보도는 몇 면이 좋을까, 맨 뒤?',
      '작은 표를 broadcast 하면 큰 표를 섞지 않아도 돼요. 빠른 것과 맞는 것, 둘 다 가져갔네요.',
    ],
    files: {
      ...ANSWERS,
      'data/orders.csv': csv(
        'id,shop,amount',
        orders.map((o) => [o.id, o.shop, o.amount]),
      ),
      'data/shops.csv': csv('shop,grade,since', history),
      'test_guard.py': `"""guard.py 테스트. 실행: python3 test_guard.py (테스트는 고치지 마세요)"""
from guard import same_rows

same_rows(10, 10)
for before, after in ((10, 12), (10, 9), (0, 1)):
    try:
        same_rows(before, after)
    except SystemExit as e:
        assert e.code not in (0, None), '실패로 끝나야 다음 일이 안 돌아요'
    else:
        raise AssertionError(f'{before}줄이 {after}줄이 됐는데 지나갔어요')
print('OK — guard')
`,
    },
    setup: [
      repo('feat: 등급별 매출', {
        '.gitignore': 'data/\nout/\nanswers/\n__pycache__/\n',
        'guard.py': `"""조인이 줄 수를 바꾸지 않았는지."""


def same_rows(before, after):
${GUARD_BUG}`,
        'job.py': `"""등급별 매출. 실행: spark-submit job.py"""
from pyspark.sql import SparkSession, functions as F

from guard import same_rows

spark = SparkSession.builder.appName("${APP}").getOrCreate()
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
shops = spark.read.csv("data/shops.csv", header=True, inferSchema=True)

${JOIN_BUG}
print("주문", orders.count(), "줄, 조인 뒤", joined.count(), "줄")
by_grade = joined.groupBy("grade").agg(F.sum("amount").alias("total")).orderBy("grade")
by_grade.show()
by_grade.write.mode("overwrite").csv("out/by_grade", header=True)
spark.stop()
`,
      }),
    ],
    steps: [
      lookUp(
        '잡을 돌려 조인 앞뒤 줄 수를 보고, shops.csv 에 두 줄 이상 있는 매장 모두',
        'twice.txt',
        moved.map((i) => shops[i]!.shop),
        { sh: ['spark-submit job.py', 'cut -d, -f1 data/shops.csv | sort | uniq -d'] },
        '등급이 바뀐 매장은 옛 등급과 새 등급이 함께 있다. 그 매장의 주문은 두 번씩 더해진다.',
      ),
      lookUp(
        '주문은 있는데 shops.csv 에 없는 매장 모두',
        'missing.txt',
        lost.map((i) => shops[i]!.shop),
        {
          sh: [
            'cut -d, -f2 data/orders.csv | sort -u > has-orders.txt',
            'cut -d, -f1 data/shops.csv | sort -u > has-grade.txt',
            'sort has-orders.txt has-grade.txt has-grade.txt | uniq -u',
          ],
        },
        '등급표를 두 번 넣고 한 번만 나온 것을 고르면 주문에만 있는 매장이다. inner 조인은 짝 없는 주문을 말없이 버린다.',
      ),
      fixCode(
        '⟦줄 수가 달라지면 실패로 끝내기¦줄 수가 달라도 찍기만 하고 지나간다⟧',
        'guard.py',
        'test_guard.py',
        GUARD_BUG,
        GUARD_FIX,
        '`if before != after:` 면 `raise SystemExit("…")`.',
        '틀린 숫자를 내는 것보다 아무것도 안 내는 편이 낫다. 실패하면 누군가 본다.',
      ),
      {
        label: `job.py 고치기: ⟦매장마다 마지막 (since) 등급만, 등급 없는 매장은 ${NONE} 으로 남기고, same_rows 로 확인¦조인해도 주문 한 줄은 한 줄로. 등급은 지금 (since 가 마지막인) 것, 없으면 ${NONE}. 끝에 guard.py 의 same_rows 로 확인⟧ → out/by_grade`,
        hint: `\`shops.groupBy("shop").agg(F.max("since").alias("since"))\` 를 다시 shops 와 ["shop", "since"] 로 붙이면 마지막 줄만 남아요. 주문에는 \`"left"\` 로 붙이고 \`F.coalesce("grade", F.lit("${NONE}"))\`. 고친 뒤 \`spark-submit job.py\``,
        check: [{ state: right }, { file: 'job.py', contains: 'same_rows(' }],
        solve: [edit('job.py', JOIN_BUG, JOIN_FIX), sh('spark-submit job.py'), sh('ls out/by_grade | head -5')],
        note: '등급표를 매장마다 한 줄로 만든 다음 붙인다. 조인하기 전에 짝의 열쇠가 하나뿐인지 보는 것이 순서다.',
      },
      {
        label:
          '⟦작은 등급표는 broadcast 로 붙이고, 결과는 파일 하나로 (coalesce(1)) 쓰기¦작은 등급표 하나 때문에 주문 전체가 섞이고 (shuffle) 결과는 잔 파일로 쪼개진다: 섞지 않고, 파일은 하나로⟧',
        hint: '`orders.join(F.broadcast(latest), …)`, 쓰기 전에 `by_grade.coalesce(1).write…`. 돌린 뒤 `ls out/by_grade` 와 Spark UI 의 스테이지 이름 (BroadcastHashJoin)',
        check: [
          {
            state: async (ws, dir) => {
              const files = (await ws.disk.isDir(`${dir}/out/by_grade`))
                ? (await ws.disk.pfs.readdir(`${dir}/out/by_grade`)).filter((f) => f.startsWith('part-'))
                : []
              const [last] = await appsNamed(ws.disk, APP)
              return (
                files.length === 1 &&
                (await right(ws, dir)) &&
                !!last &&
                stageNames(last).some((n) => n.includes('BroadcastHashJoin'))
              )
            },
          },
        ],
        solve: [
          edit('job.py', 'by_grade.write.mode', 'by_grade.coalesce(1).write.mode'),
          sh('spark-submit job.py'),
          sh('ls out/by_grade'),
          sh('cat out/by_grade/part-*'),
        ],
        note: '작은 표를 모든 태스크에 나눠 주면 주문 900줄을 섞지 않는다. 결과 네 줄에 파일 네 개는 필요 없다.',
      },
      lookUp(
        `${ASK} 등급의 진짜 매출`,
        'grade.txt',
        [total(ASK)],
        { sh: [`cat out/by_grade/part-* | grep ${ASK}`] },
        '처음 돌렸을 때의 값과 비교해 보면 얼마나 부풀었는지 보인다.',
      ),
      saveWork(
        ['job.py', 'guard.py'],
        'fix: 조인이 줄 수를 바꾸지 않게',
        '확인이 코드 안에 있으니 다음 사람이 잊어도 돈다.',
      ),
    ],
  }
})

// ── 2. Kafka → Spark Streaming: 재시작할 때마다 느는 입장객 ──

export const crashedStream = job((pick) => {
  const TOPIC = 'black-gate'
  const gates = pick(['동문', '서문'], ['남문', '북문'], ['1문', '2문'], ['정문', '후문'])
  const n = pick(46, 52, 49, 55)
  const badAt = pick(27, 33, 24, 38)
  const base = pick(5100, 6200, 7300, 8400)
  const events = range(n).map((i) => ({ id: base + i, gate: gates[(i * 3) % 5 < 3 ? 0 : 1]!, n: 1 + ((i * 7) % 4) }))
  const BAD = `{"id": ${base + badAt}, "gate": "${events[badAt]!.gate}", "n": "세 명"}`
  const good = events.filter((_, i) => i !== badAt)
  const LAST = { id: base + n, gate: gates[1]!, n: 3 }
  const entered = (g: string) => sum(good.filter((e) => e.gate === g).map((e) => e.n))
  const APP = 'black-gate-live'
  const SAVE_BUG = `    with open(f'{folder}/all.csv', 'a', encoding='utf-8') as f:
        for r in rows:
            f.write(f"{r['id']},{r['gate']},{int(r['n'])}\\n")
`
  const SAVE_FIX = `    good, bad = [], []
    for r in rows:
        try:
            good.append(f"{r['id']},{r['gate']},{int(r['n'])}\\n")
        except (TypeError, ValueError, KeyError):
            bad.append(json.dumps(r, ensure_ascii=False) + '\\n')
    with open(f'{folder}/batch-{batch}.csv', 'w', encoding='utf-8') as f:
        f.writelines(good)
    if bad:
        with open(f'{folder}/bad-{batch}.jsonl', 'w', encoding='utf-8') as f:
            f.writelines(bad)
`
  const saved = async (disk: Disk, dir: string) => {
    if (!(await disk.isDir(`${dir}/out2`))) return []
    const lines: string[] = []
    for (const f of await disk.pfs.readdir(`${dir}/out2`))
      if (/^batch-\d+\.csv$/.test(f))
        lines.push(...(await disk.readText(`${dir}/out2/${f}`)).split('\n').filter(Boolean))
    return lines
  }
  const has = (lines: string[], want: { id: number; gate: string; n: number }[]) =>
    want.every((e) => lines.filter((l) => l === `${e.id},${e.gate},${e.n}`).length === 1)
  return {
    id: 'black-crashed-stream',
    title: '재시작할 때마다 느는 입장객',
    summary:
      'Kafka 의 입장 기록을 Spark Streaming 이 파일로 옮기는데, 이상한 기록 하나에서 죽는다. 다시 켤 때마다 앞의 기록이 또 쓰여 입장객이 는다. 다시 돌아도 한 번만 쓰이게 하고, 이상한 기록은 옆으로 뺀다.',
    rank: 'senior',
    skill: 'Spark Streaming · Kafka',
    chapter: 'spark-streaming',
    culture: '같은 묶음이 두 번 와도 결과가 한 번이 되게 쓴다',
    names: ['live.py', 'sink.py', 'out2', 'chk2'],
    order: '죽으면 다시 켜면 되지. 켤 때마다 입장객이 늘어. 이거 성장 전략 아니야? 하루에 열 번씩 껐다 켜.',
    advice:
      '스트리밍은 묶음 (배치) 을 쓰고 나서 "여기까지 했다" 를 적어요. 쓰다가 죽으면 그 묶음은 다시 와요. 그래서 파일 이름을 묶음 번호로 하고 덮어쓰면, 두 번 와도 한 번이에요.',
    done: [
      '입장객이 반으로 줄었다고? 아무도 안 나갔는데? …원래 그만큼이었다고. 성장 전략 취소.',
      '정확히 한 번은 보내는 쪽 마법이 아니라, 두 번 받아도 괜찮게 쓰는 쪽의 습관이에요.',
    ],
    files: {
      ...ANSWERS,
      'test_sink.py': `"""sink.py 테스트. 실행: python3 test_sink.py (테스트는 고치지 마세요)"""
import os
import tempfile

from sink import save

d = tempfile.mkdtemp()
rows = [{'id': 1, 'gate': 'x', 'n': '2'}, {'id': 2, 'gate': 'x', 'n': '세 명'}, {'id': 3, 'gate': 'y', 'n': '1'}]
save(rows, 0, d)
save(rows, 0, d)
save([{'id': 4, 'gate': 'y', 'n': '4'}], 1, d)
good = [line for f in sorted(os.listdir(d)) if f.endswith('.csv') for line in open(f'{d}/{f}').read().split()]
assert good == ['1,x,2', '3,y,1', '4,y,4'], f'같은 묶음은 두 번 와도 한 번만: {good}'
bad = [line for f in os.listdir(d) if f.startswith('bad-') for line in open(f'{d}/{f}').read().splitlines()]
assert len(bad) == 1 and '세 명' in bad[0], '못 읽은 기록은 버리지 말고 bad-<묶음>.jsonl 에'
print('OK — sink')
`,
    },
    setup: [
      repo('feat: 입장 기록 옮기기', {
        '.gitignore': 'out/\nout2/\nchk/\nchk2/\nanswers/\n__pycache__/\n',
        'sink.py': `"""한 묶음을 파일로. rows 는 {'id', 'gate', 'n'} 의 목록, batch 는 묶음 번호."""
import json  # noqa: F401
import os


def save(rows, batch, folder):
    os.makedirs(folder, exist_ok=True)
${SAVE_BUG}`,
        'live.py': `"""입장 기록 (Kafka ${TOPIC}) 을 파일로. 실행: spark-submit live.py"""
from pyspark.sql import SparkSession, functions as F

from sink import save

OUT, CHK = "out", "chk"

spark = SparkSession.builder.appName("${APP}").getOrCreate()
raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${TOPIC}")
       .option("startingOffsets", "earliest")
       .option("maxOffsetsPerTrigger", 10)
       .load())
rows = raw.select(F.from_json(F.col("value").cast("string"), "id INT, gate STRING, n STRING").alias("e")).select("e.*")
query = (rows.writeStream
         .foreachBatch(lambda df, batch: save([r.asDict() for r in df.collect()], batch, OUT))
         .option("checkpointLocation", CHK)
         .trigger(availableNow=True)
         .start())
query.awaitTermination()
print("묶음", len(query.recentProgress), "개 처리")
`,
      }),
      {
        kafka: {
          topic: TOPIC,
          partitions: 1,
          records: events.map((e, i) => ({ key: null, value: i === badAt ? BAD : JSON.stringify(e), partition: 0 })),
        },
      },
    ],
    steps: [
      lookUp(
        '잡이 죽게 만든 기록의 Kafka 오프셋',
        'offset.txt',
        [badAt],
        {
          sh: [
            'spark-submit live.py',
            `kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 --property print.offset=true > all.txt`,
            'grep -v -E ".n.: ?[0-9]" all.txt',
          ],
          hint: `\`spark-submit live.py\` 로 죽는 이유를 보고, \`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 --property print.offset=true\` 에서 n 이 숫자가 아닌 줄을 찾아요.`,
        },
        '한 건 때문에 그 뒤의 모든 입장 기록이 못 들어온다. 다시 켜도 같은 자리에서 죽는다.',
      ),
      lookUp(
        '한 번 더 켜고, out/all.csv 에 두 번 이상 쓰인 기록의 수 (id 기준)',
        'twice.txt',
        [badAt % 10],
        { sh: ['spark-submit live.py', 'cut -d, -f1 out/all.csv | sort | uniq -d | wc -l'] },
        '죽은 묶음의 앞부분은 이미 썼는데 끝났다는 표시 (커밋) 가 없다. 다시 켜면 그 묶음을 처음부터 다시 쓴다.',
      ),
      fixCode(
        '⟦묶음마다 한 파일에 덮어쓰고, 못 읽은 기록은 bad 파일로¦이상한 기록 하나에 죽고, 다시 켜면 앞의 것을 또 쓴다⟧',
        'sink.py',
        'test_sink.py',
        SAVE_BUG,
        SAVE_FIX,
        '파일 이름에 묶음 번호를 넣고 (`batch-{batch}.csv`) "w" 로 열어요. int(…) 가 안 되는 기록은 `bad-{batch}.jsonl` 에 모아요.',
        '덧붙이기 ("a") 는 두 번 돌면 두 배다. 이름이 정해진 파일을 덮어쓰면 몇 번 돌아도 같다.',
      ),
      {
        label: 'live.py 의 OUT · CHK 를 out2 · chk2 로 바꿔 처음부터 다시 옮기기 (끝까지, 기록마다 한 번씩)',
        hint: '이미 두 번 쓰인 out/ 은 고치기보다 새로 만들어요. 체크포인트를 새로 두면 처음 (earliest) 부터 읽어요: `OUT, CHK = "out2", "chk2"` 다음 `spark-submit live.py`',
        check: [
          {
            state: async (ws, dir) => {
              const runs = (await readStreamRuns(ws.disk)).filter(
                (r) => r.topic === TOPIC && r.checkpoint === `${dir}/chk2`,
              )
              return runs.some((r) => r.resumed === null && rowsIn(r) >= n) && has(await saved(ws.disk, dir), good)
            },
          },
        ],
        solve: [
          edit('live.py', 'OUT, CHK = "out", "chk"', 'OUT, CHK = "out2", "chk2"'),
          sh('spark-submit live.py'),
          sh('ls out2'),
          sh('cat out2/bad-*'),
        ],
        note: '체크포인트는 어디까지 읽었는지의 기억이다. 결과를 새로 만들 때는 기억도 새로 시작한다.',
      },
      {
        label: `새 입장 기록을 하나 보내고 (${JSON.stringify(LAST).replaceAll('"', '')}) 이어서 돌려, 그것만 더해지는지 보기`,
        hint: `\`echo '${JSON.stringify(LAST)}' | kafka-console-producer.sh ${BS} --topic ${TOPIC}\` 다음 \`spark-submit live.py\``,
        check: [
          {
            state: async (ws, dir) => {
              const runs = (await readStreamRuns(ws.disk)).filter(
                (r) => r.topic === TOPIC && r.checkpoint === `${dir}/chk2`,
              )
              return (
                runs.some((r) => r.resumed !== null && rowsIn(r) > 0) && has(await saved(ws.disk, dir), [...good, LAST])
              )
            },
          },
        ],
        solve: [
          sh(`echo '${JSON.stringify(LAST)}' | kafka-console-producer.sh ${BS} --topic ${TOPIC}`),
          sh('spark-submit live.py'),
          sh('cat out2/batch-*.csv | wc -l'),
        ],
        note: '체크포인트에 이어서 새 기록 한 건만 읽었다. 이제 껐다 켜도 늘지 않는다.',
      },
      lookUp(
        `새로 보낸 것까지 ${gates[1]} 으로 들어온 사람 수 (n 의 합)`,
        'entered.txt',
        [entered(gates[1]!) + LAST.n],
        { sh: [`cat out2/batch-*.csv | grep ${gates[1]} | cut -d, -f3 | jq -s add`] },
        '이상한 기록 한 건은 들어 있지 않다. bad 파일을 들고 게이트 담당에게 몇 명이었는지 묻는다.',
      ),
      saveWork(['live.py', 'sink.py'], 'fix: 다시 켜도 한 번만 쓰기', '결과 폴더와 체크포인트는 커밋하지 않는다.'),
    ],
  }
})

// ── 3. Kubernetes: 하나 고치면 다음 이유로 안 뜬다 ──

export const HELL_NS = 'hell'
const IMAGE = 'registry.corp.local/black/pay-api'

export const spec = (
  container: string,
  image: string,
  reqMem: number,
  limMem: number,
  env: PodSpec['env'] = [],
): PodSpec => ({
  container,
  image,
  env,
  reqMem,
  limMem,
  reqCpu: '',
  limCpu: '',
  restartPolicy: 'Always',
})

/** The subsidiary's namespace, laid out anew: everything else in the cluster stays as it is. */
export async function seedHell(
  disk: Disk,
  apps: { name: string; replicas: number; history: { spec: PodSpec; cause: string }[]; label?: string }[],
) {
  const s = await readK8s(disk)
  const keep = <T extends { ns: string }>(list: T[]) => list.filter((x) => x.ns !== HELL_NS)
  s.deployments = keep(s.deployments)
  s.pods = keep(s.pods)
  s.secrets = keep(s.secrets)
  s.configmaps = keep(s.configmaps)
  s.jobs = keep(s.jobs)
  s.cronjobs = keep(s.cronjobs)
  if (!s.namespaces.includes(HELL_NS)) s.namespaces.push(HELL_NS)
  const now = Date.now()
  for (const [k, a] of apps.entries()) {
    const history = a.history.map((h, i) => ({ revision: i + 1, ...h }))
    const last = history.at(-1)!
    const d: Deployment = {
      ns: HELL_NS,
      name: a.name,
      created: now - 86_400_000 * 9,
      labels: { app: a.name, ...(a.label ? { team: a.label } : {}) },
      replicas: a.replicas,
      spec: last.spec,
      revision: last.revision,
      history,
    }
    s.deployments.push(d)
    for (const i of range(a.replicas))
      s.pods.push({
        ns: HELL_NS,
        name: `${a.name}-7c9d4b6f8${k}-${'bcdfghjklmnp'[(k * 5 + i) % 12]}${2 + i}x${k}q`,
        owner: a.name,
        revision: last.revision,
        created: now - 7_200_000 + k * 1000 + i * 100,
      })
  }
  await saveK8s(disk, s)
}

const podsOf = async (ws: Workspace, name: string) =>
  (await snapshot(ws.disk)).pods.filter((p) => p.ns === HELL_NS && p.owner === name)

/** Why the new pods are not up: the state they are in, and where to read more. */
const whyDown = async (ws: Workspace, isNew: (spec: PodSpec) => boolean) => {
  const down = (await podsOf(ws, 'pay-api')).find((p) => !p.ready && isNew(p.spec))
  return down
    ? `pay-api 파드가 아직 ${down.status} 예요. \`kubectl -n ${HELL_NS} describe pod pay-api\` 맨 아래 Events 에 까닭이 있어요.`
    : null
}

const K = `kubectl -n ${HELL_NS}`

export const podChain = job((pick) => {
  const TYPO = pick('3.2.O', '3.2,0', 'v3.2.0', '3.20')
  const KEY = pick('pk-hell-41c7', 'pk-hell-9e02', 'pk-hell-d35a', 'pk-hell-60bf')
  const CACHE = pick(420, 500, 640, 380)
  const hog = pick('old-report', 'demo-board', 'ai-chatbot', 'event-2024')
  const need = 140 + CACHE
  const LIM = pick(768, 768, 1024, 640)
  const BAD_YAML = (image: string) => `          image: ${image}
          env:
            - name: CACHE_MB
              value: "${CACHE}"
            - name: PAY_KEY
              value: "${KEY}"
          resources:
            requests:
              memory: 128Mi
            limits:
              memory: 256Mi
`
  const yaml = (body: string, replicas: number) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: pay-api
  namespace: ${HELL_NS}
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: pay-api
  template:
    metadata:
      labels:
        app: pay-api
    spec:
      containers:
        - name: api
${body}`
  const GOOD_BODY = `          image: ${IMAGE}:3.2.0
          env:
            - name: CACHE_MB
              value: "${CACHE}"
            - name: PAY_KEY
              valueFrom:
                secretKeyRef:
                  name: pay-key
                  key: key
          resources:
            requests:
              memory: ${need}Mi
            limits:
              memory: ${LIM}Mi
`
  const onNew = (sp: PodSpec) =>
    sp.image === `${IMAGE}:3.2.0` &&
    sp.env.some((e) => e.name === 'PAY_KEY' && e.secret?.name === 'pay-key') &&
    sp.env.some((e) => e.name === 'CACHE_MB' && e.value === String(CACHE)) &&
    sp.limMem >= need &&
    sp.limMem <= 1024 &&
    sp.reqMem >= need / 2
  return {
    id: 'black-pod-chain',
    title: '하나 고치면 다음 이유로 안 뜬다',
    summary:
      '결제 API 새 버전을 올렸더니 하나도 안 뜬다. ⟦이미지 이름이 틀렸고, 그걸 고치면 키가, 그다음엔 메모리가 막는다. 먼저 옛 버전으로 살리고, 막는 것을 차례로 치운 뒤 다시 올린다.¦하나를 고치면 다른 까닭이 나온다. 손님부터 살리고, 막는 것을 끝까지 찾는다.⟧',
    rank: 'senior',
    skill: 'Kubernetes · Linux',
    chapter: 'k8s-pods',
    culture: '안 뜨면 먼저 되돌리고, 이유는 파드에게 묻는다',
    names: ['pay-api', 'pay-key', 'deploy.yaml'],
    order: '파드가 안 떠? 한 서른 개로 늘려. 그중에 하나는 뜨겠지. 확률이라는 게 있잖아.',
    advice:
      '안 뜨는 버전을 서른 개 띄우면 안 뜨는 파드가 서른 개예요. 결제가 멈춰 있으니 먼저 rollout undo 로 살려요. 이유는 kubectl describe pod 맨 아래 Events 에 적혀 있고요. 하나를 고치면 다음 이유가 나올 거예요.',
    done: [
      '하나도 안 늘렸는데 떴네. 확률이 아니었어? 나 그거로 확률 강의도 했는데.',
      'Pending 은 자리, ImagePull 은 이름, ConfigError 는 설정, OOMKilled 는 메모리. 상태가 곧 이유예요.',
    ],
    files: { ...ANSWERS, 'key.txt': `${KEY}\n` },
    setup: [
      repo('feat: 결제 API 3.2', {
        '.gitignore': 'key.txt\nanswers/\n',
        'deploy.yaml': yaml(BAD_YAML(`${IMAGE}:${TYPO}`), 3),
      }),
      {
        prepare: (disk) =>
          seedHell(disk, [
            {
              name: hog,
              replicas: 3,
              history: [{ spec: spec('app', 'registry.corp.local/black/sleepy:1.0', 5632, 6144), cause: '첫 배포' }],
            },
            {
              name: 'pay-api',
              replicas: 3,
              history: [
                { spec: spec('api', `${IMAGE}:3.1.0`, 128, 512, [{ name: 'CACHE_MB', value: '64' }]), cause: '3.1.0' },
                {
                  spec: spec('api', `${IMAGE}:${TYPO}`, 128, 256, [
                    { name: 'CACHE_MB', value: String(CACHE) },
                    { name: 'PAY_KEY', value: KEY },
                  ]),
                  cause: 'kubectl apply',
                },
              ],
            },
          ]),
      },
    ],
    steps: [
      lookUp(
        '파드가 받아 오지 못하는 이미지의 태그 (콜론 뒤)',
        'tag.txt',
        [TYPO],
        {
          sh: [`${K} get pods`, `${K} describe deploy pay-api | grep -i image`],
          hint: `\`${K} get pods\` 로 상태를, \`${K} describe pod <파드>\` 의 Events 로 이유를 봐요.`,
        },
        'ImagePullBackOff: 그런 이미지가 없다. 레지스트리에 있는 태그는 3.2.0 이다.',
      ),
      {
        label: '결제부터 살리기: pay-api 를 바로 앞 버전으로 되돌리기 (rollout undo)',
        hint: `\`${K} rollout history deploy/pay-api\` 로 보고 \`${K} rollout undo deploy/pay-api\``,
        check: [
          {
            state: async (ws) => {
              const d = (await readK8s(ws.disk)).deployments.find((x) => x.ns === HELL_NS && x.name === 'pay-api')
              return !!d && (d.history.some((h) => h.cause.startsWith('rollout undo')) || onNew(d.spec))
            },
          },
        ],
        solve: [sh(`${K} rollout history deploy/pay-api`), sh(`${K} rollout undo deploy/pay-api`), sh(`${K} get pods`)],
        note: '원인을 찾는 동안 손님은 기다리지 않는다. 되돌리기는 지는 게 아니라 시간을 버는 일이다.',
      },
      {
        label: 'key.txt 의 결제 키를 Secret pay-key (키 이름 key) 로 넣기',
        hint: `\`${K} create secret generic pay-key --from-literal=key=$(cat key.txt)\``,
        check: [
          {
            state: async (ws) =>
              (await readK8s(ws.disk)).secrets.some(
                (x) => x.ns === HELL_NS && x.name === 'pay-key' && x.data.key === KEY,
              ),
          },
        ],
        solve: [sh(`${K} create secret generic pay-key --from-literal=key=$(cat key.txt)`), sh(`${K} get secrets`)],
        note: 'YAML 에 적힌 키는 저장소를 보는 모두의 것이 된다. 키는 클러스터에만 두고 이름으로 가리킨다.',
      },
      {
        label: `deploy.yaml 을 고쳐 3.2.0 을 다시 올리기: ⟦맞는 태그, 키는 Secret 으로, 메모리는 넉넉히 (한도 1Gi 이하) → 파드 셋 모두 Running¦키는 파일에 적지 않고, 메모리 한도는 1Gi 이하 → 파드 셋 모두 Running⟧`,
        hint: `캐시 (CACHE_MB) 는 ${CACHE}MB 그대로 필요해요. 거기에 앱이 쓰는 140MB 쯤을 더해 limits 를 정하고 requests 도 실제 쓰는 만큼. 키는 \`valueFrom.secretKeyRef\`. \`kubectl apply -f deploy.yaml\` 다음 \`${K} get pods\`, 안 뜨면 \`${K} describe pod …\``,
        check: [
          {
            state: async (ws) => {
              const mine = await podsOf(ws, 'pay-api')
              return mine.filter((p) => p.ready && onNew(p.spec)).length >= 3
            },
            say: (ws) => whyDown(ws, (spec) => spec.image !== `${IMAGE}:3.1.0`),
          },
        ],
        solve: [
          edit('deploy.yaml', BAD_YAML(`${IMAGE}:${TYPO}`), GOOD_BODY),
          sh('kubectl apply -f deploy.yaml'),
          sh(`${K} get pods`),
          sh(`${K} rollout status deploy/pay-api`),
          sh(`${K} top pods`),
        ],
        note: '한도가 실제 쓰는 것보다 작으면 떴다가 죽기를 되풀이한다 (OOMKilled, 137). 태그만 고쳤다면 다음은 이것이었다.',
      },
      lookUp(
        `노드 자리를 가장 많이 잡아 두고 거의 안 쓰는 앱 (deployment) 이름`,
        'hog.txt',
        [hog],
        {
          sh: ['kubectl describe nodes', `${K} top pods`, `${K} get deploy`],
          hint: `\`kubectl describe nodes\` 의 파드별 requests 와 \`${K} top pods\` 의 실제 사용량을 견줘요.`,
        },
        '파드 하나가 5.5Gi 를 달라고 해 놓고 48Mi 를 쓴다. 자리는 쓰는 만큼이 아니라 달라는 만큼 잡힌다.',
      ),
      {
        label:
          '행사 대비 pay-api 를 여섯으로 늘리고 (deploy.yaml 의 replicas 도), 자리가 모자라면 그 앱의 requests 를 256Mi 로 줄이기 → 여섯 모두 Running',
        hint: `deploy.yaml 의 \`replicas: 6\` 다음 \`kubectl apply -f deploy.yaml\`. Pending 이 있으면 \`${K} set resources deploy/${hog} --requests=memory=256Mi --limits=memory=512Mi\``,
        check: [
          { file: 'deploy.yaml', contains: 'replicas: 6' },
          {
            state: async (ws) =>
              (await podsOf(ws, 'pay-api')).filter((p) => p.ready && onNew(p.spec)).length === 6 &&
              (await podsOf(ws, hog)).every((p) => p.ready && p.spec.reqMem <= 256),
            say: (ws) => whyDown(ws, () => true),
          },
        ],
        solve: [
          edit('deploy.yaml', 'replicas: 3', 'replicas: 6'),
          sh('kubectl apply -f deploy.yaml'),
          sh(`${K} get pods`),
          sh(`${K} set resources deploy/${hog} --requests=memory=256Mi --limits=memory=512Mi`),
          sh(`${K} get pods -o wide`),
        ],
        note: '노드를 사기 전에 잡아만 둔 자리를 돌려받는다. kubectl scale 로만 늘리면 다음 apply 때 셋으로 돌아간다.',
      },
      saveWork(
        ['deploy.yaml'],
        'fix: 결제 API 3.2 를 뜨게',
        '클러스터에서 손으로 고친 것도 결국 이 파일에 있어야 한다. 키는 여기 없다.',
      ),
      writeDoc(
        'WHY.md 에 다음 사람이 볼 표: Pending · ImagePullBackOff · CreateContainerConfigError · OOMKilled 가 뜻하는 것',
        'WHY.md',
        [
          'Pending: 노드에 자리 (requests) 가 없다',
          'ImagePullBackOff: 이미지 이름이나 태그가 없다',
          'CreateContainerConfigError: 가리킨 Secret 이나 ConfigMap 이 없다',
          'OOMKilled: 메모리 한도 (limits) 를 넘었다 (137)',
        ],
        ['Pending:', 'ImagePullBackOff:', 'CreateContainerConfigError:', 'OOMKilled:'],
        '한 줄에 하나씩.',
        '새벽에 부른 사람이 이 넷만 알아도 절반은 스스로 푼다.',
      ),
    ],
  }
})

export const toolsSenior1 = [fanOutJoin, crashedStream, podChain]
