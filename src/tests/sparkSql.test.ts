import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import {
  DAILY_DONE,
  DAILY_PY,
  DAILY_TODO,
  LATEST_DONE,
  LATEST_PY,
  LATEST_TODO,
  LINE_DONE,
  LINE_PY,
  LINE_TODO,
  latestRides,
  rideRows,
  sparkSqlTraining as edu,
} from '../missions/training/sparkSql'
import { readSparkApps } from '../spark/history'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

/** Spark SQL on the small PySpark: one app asks many queries and prints each answer on a line. */
async function answers(queries: string[], extra = '') {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  t.ws.cwd = HOME
  await t.ws.disk.writeText(
    `${HOME}/q.py`,
    `from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.appName("q").config("spark.sql.shuffle.partitions", "4").getOrCreate()
orders = spark.createDataFrame([(1, '서울', 100, 1, '2026-01-03'), (2, '서울', 300, 2, '2026-01-04'), (3, '부산', 50, 1, '2026-02-01'),
                                (4, None, 70, 9, '2026-02-02'), (5, '부산', 50, 3, '2026-02-02')], ['id', 'city', 'amount', 'user_id', 'day'])
users = spark.createDataFrame([(1, '김'), (2, '이'), (3, '박'), (4, '최')], ['user_id', 'name'])
orders.createOrReplaceTempView('orders')
users.createOrReplaceTempView('users')
for q in ${JSON.stringify(queries)}:
    try:
        print('>', [tuple(r.values()) for r in spark.sql(q).collect()])
    except Exception as e:
        print('>', type(e).__name__, str(e).strip().split('\\n')[0])
${extra}
`,
  )
  t.output.length = 0
  await t.shell.run('spark-submit q.py')
  const out = plainText(t.output.join(''))
  return {
    ...t,
    out,
    lines: out
      .split('\n')
      .filter((l) => l.startsWith('> '))
      .map((l) => l.slice(2).trim()),
  }
}

describe('Spark SQL', { timeout: 120_000 }, () => {
  it('묶기 · 조인 · 서브쿼리 · 윈도 · NULL 이 Spark 처럼 나온다', async () => {
    const cases: [string, string][] = [
      [
        'SELECT city, sum(amount) AS total, count(*) n FROM orders GROUP BY city ORDER BY total DESC',
        "[('서울', 400, 2), ('부산', 100, 2), (None, 70, 1)]",
      ],
      [
        'select city, round(avg(amount), 1) from orders where city is not null group by 1 having count(*) > 1 order by 1',
        "[('부산', 50.0), ('서울', 200.0)]",
      ],
      // LEFT JOIN … IS NULL: the right key is NULL where nothing matched.
      ['SELECT o.id FROM orders o LEFT JOIN users u ON o.user_id = u.user_id WHERE u.user_id IS NULL', '[(4,)]'],
      [
        'SELECT u.name, count(o.id) c FROM orders o RIGHT JOIN users u ON o.user_id = u.user_id GROUP BY u.name ORDER BY c DESC, u.name',
        "[('김', 2), ('박', 1), ('이', 1), ('최', 0)]",
      ],
      [
        'SELECT o.user_id a, u.user_id b FROM orders o FULL JOIN users u ON o.user_id = u.user_id ORDER BY a, b',
        '[(None, 4), (1, 1), (1, 1), (2, 2), (3, 3), (9, None)]',
      ],
      ['SELECT id FROM orders WHERE user_id NOT IN (SELECT user_id FROM users)', '[(4,)]'],
      ['SELECT id FROM orders WHERE amount > (SELECT avg(amount) FROM orders)', '[(2,)]'],
      ["SELECT id FROM orders WHERE city NOT IN ('서울')", '[(3,), (5,)]'],
      [
        'SELECT city, rank() OVER (ORDER BY sum(amount) DESC) r FROM orders GROUP BY city ORDER BY r',
        "[('서울', 1), ('부산', 2), (None, 3)]",
      ],
      [
        'SELECT id, amount - lag(amount) OVER (ORDER BY id) d FROM orders ORDER BY id',
        '[(1, None), (2, 200), (3, -250), (4, 20), (5, -20)]',
      ],
      [
        'WITH m AS (SELECT month(day) mm, sum(amount) t FROM orders GROUP BY month(day)) SELECT mm, t FROM m ORDER BY mm;',
        '[(1, 400), (2, 170)]',
      ],
      [
        "SELECT CASE WHEN amount >= 100 THEN 'big' ELSE 'small' END size, count(*) FROM orders GROUP BY size ORDER BY size",
        "[('big', 2), ('small', 3)]",
      ],
      ["SELECT DISTINCT city FROM orders WHERE city LIKE '서%' UNION ALL SELECT 'x'", "[('서울',), ('x',)]"],
      ['SELECT city FROM orders ORDER BY amount DESC LIMIT 1', "[('서울',)]"],
    ]
    const { lines } = await answers(cases.map(([q]) => q))
    expect(lines).toEqual(cases.map(([, want]) => want))
  })

  it('틀린 쿼리는 Spark 의 오류 이름과 다음에 할 일을 말한다', async () => {
    const { lines } = await answers([
      'SELECT city, amount FROM orders GROUP BY city',
      'SELECT city FROM orders WHERE sum(amount) > 1',
      'SELECT price FROM orders',
      'SELECT * FROM nope',
      'SELECT city FROM orders oder by city',
      'SELECT user_id FROM orders o JOIN users u ON o.user_id = u.user_id',
      'SELECT * FROM orders, users',
      'SELECT row_number() FROM orders',
    ])
    const want = [
      'MISSING_AGGREGATION',
      'HAVING',
      'UNRESOLVED_COLUMN',
      'createOrReplaceTempView("nope")',
      "near 'by'.(line 1, pos 29)",
      'AMBIGUOUS_REFERENCE',
      'JOIN b ON',
      'WITHOUT_OVER_CLAUSE',
    ]
    // The syntax error starts with its class on the first line.
    want.forEach((w, i) => expect(lines[i]).toContain(w))
  })

  it('SQL 과 DataFrame 은 스테이지가 같고, F.col · F.round(F.avg) · filter("…") 도 된다', async () => {
    const { out, ws } = await answers(
      [],
      `spark.sql("SELECT city, sum(amount) AS t FROM orders GROUP BY city").count()
orders.groupBy("city").agg(F.sum(F.col("amount")).alias("t")).count()
print(orders.groupBy("city").agg(F.round(F.avg("amount"), 1).alias("a"), (F.sum("amount") / F.count("*")).alias("b")).filter("city = '서울'").collect())
print(orders.selectExpr("id", "amount * 2 AS d").filter("d > 500").collect())`,
    )
    expect(out).toContain("[Row(city='서울', a=200.0, b=200.0)]")
    expect(out).toContain('[Row(id=2, d=600)]')
    const [app] = await readSparkApps(ws.disk)
    const names = app!.jobs.filter((j) => j.action === 'count').map((j) => j.stages.map((s) => s.name))
    expect(names).toHaveLength(2)
    expect(names[0]![0]).toBe(names[1]![0])
  })
})

describe('기초 교육: Spark SQL', { timeout: 120_000 }, () => {
  it('ride_id 가 가장 큰 승차가 늘 최근인 것은 아니다', () => {
    const biggest = new Map<number, number>()
    for (const r of rideRows()) biggest.set(r.user_id, Math.max(biggest.get(r.user_id) ?? 0, r.ride_id))
    const latest = latestRides()
    expect([...latest].filter(([u, id]) => biggest.get(u) !== id).length).toBeGreaterThan(20)
    expect(trainingBefore['csv-to-parquet']).toEqual([edu.id])
  })

  it('TODO 를 채우면 한 단계씩, 덜 채우면 이유를 말한다', async () => {
    const t = testWorkspace(freshDisk())
    await edu.setup(t.ws.disk)
    const edit = async (file: string, find: string, to: string) => {
      const text = await t.ws.disk.readText(file)
      expect(text).toContain(find)
      await t.ws.disk.writeText(file, text.replace(find, to))
    }
    await t.shell.run('cd ~/edu-spark-sql')
    await t.shell.run('spark-submit by_line.py')
    expect(await passedSteps(edu, t.ws)).toBe(0)
    expect(await edu.steps[0]!.stuck!(t.ws)).toContain('GROUP BY line')
    await edit(LINE_PY, LINE_TODO, LINE_DONE)
    await t.shell.run('spark-submit by_line.py')
    expect(await passedSteps(edu, t.ws)).toBe(1)

    await t.shell.run('spark-submit latest.py')
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('rn = 1')
    await edit(LATEST_PY, '-- TODO: 번호가 1 인 줄만', 'WHERE rn = 1')
    await t.shell.run('spark-submit latest.py')
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('ts DESC')
    await edit(LATEST_PY, LATEST_TODO, LATEST_DONE)
    await t.shell.run('spark-submit latest.py')
    expect(await passedSteps(edu, t.ws)).toBe(2)

    await t.shell.run('spark-submit daily.py')
    expect(await edu.steps[2]!.stuck!(t.ws)).toContain('diff')
    await edit(DAILY_PY, DAILY_TODO, DAILY_DONE)
    await t.shell.run('spark-submit daily.py')
    expect(await passedSteps(edu, t.ws)).toBe(3)
  })
})
