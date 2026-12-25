import { describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { APP_EVENTS, EVENT_DAYS, prune, readQueryLog, runHive, seedAppEvents } from '../hive/engine'
import type { HiveTable } from '../hive/engine'
import { freshDisk, testWorkspace } from './helpers'

const CREATE = `CREATE EXTERNAL TABLE app_events (user_id INT, event STRING, station STRING, ts TIMESTAMP)
PARTITIONED BY (dt STRING)
ROW FORMAT DELIMITED FIELDS TERMINATED BY ','
LOCATION 'hdfs:///warehouse/app_events'
TBLPROPERTIES ('skip.header.line.count'='1')`

async function term() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  await seedAppEvents(t.ws.disk)
  const say = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, say }
}

describe('Hive · Trino (G-6a)', () => {
  it('파티션 조건만 가지치기에 쓰고, 함수를 씌우거나 OR 면 다 읽는다', () => {
    const t = {
      partitionKeys: [{ name: 'dt', type: 'string' }],
      partitions: EVENT_DAYS.map((d) => `dt=${d}`),
    } as HiveTable
    expect(prune("SELECT * FROM t WHERE dt = '2026-03-04'", t)).toEqual(['dt=2026-03-04'])
    expect(prune("SELECT * FROM t e WHERE e.dt >= '2026-03-05' AND event = 'open'", t)).toHaveLength(2)
    expect(prune("SELECT * FROM t WHERE dt BETWEEN '2026-03-03' AND '2026-03-04'", t)).toHaveLength(2)
    expect(prune("SELECT * FROM t WHERE dt IN ('2026-03-02', '2026-03-06')", t)).toHaveLength(2)
    expect(prune("SELECT * FROM t WHERE substr(dt, 1, 7) = '2026-03'", t)).toHaveLength(5)
    expect(prune("SELECT * FROM t WHERE dt = '2026-03-02' OR event = 'open'", t)).toHaveLength(5)
  })

  it('외부 표 → 파티션 0개 → MSCK REPAIR → 조건 하나면 파티션 하나만 읽는다', async () => {
    const disk = freshDisk()
    await seedAppEvents(disk)
    await runHive(disk, CREATE)
    expect((await runHive(disk, 'SELECT count(*) FROM app_events')).rows).toEqual([['0']])
    const repaired = await runHive(disk, 'MSCK REPAIR TABLE app_events')
    expect(repaired.lines.at(-1)).toBe('Repair: Added partition to metastore app_events:dt=2026-03-06')
    expect((await runHive(disk, 'SHOW PARTITIONS app_events')).rows).toHaveLength(5)
    const all = await runHive(disk, 'SELECT count(*) FROM app_events')
    expect(all.rows).toEqual([['120']])
    expect(all.scans[0]).toMatchObject({ partitions: 5, total: 5, files: 5, rows: 120 })
    const one = await runHive(
      disk,
      "SELECT event, count(*) AS n FROM app_events WHERE dt = '2026-03-04' GROUP BY event ORDER BY event",
    )
    expect(one.scans[0]).toMatchObject({ partitions: 1, files: 1, rows: 24 })
    expect(one.rows.reduce((a, r) => a + Number(r[1]), 0)).toBe(24)
    const ex = await runHive(disk, "EXPLAIN SELECT * FROM app_events WHERE dt = '2026-03-04'")
    expect(ex.lines).toContain('          partitions: 1 of 5')
    expect((await readQueryLog(disk)).at(-1)!.scans[0]!.partitions).toBe(1)
    await expect(runHive(disk, 'SELECT * FROM nope')).rejects.toThrow("Table not found 'nope'")
    await expect(runHive(disk, CREATE, 'trino')).rejects.toThrow('Hive 문법')
  })

  it('beeline -e 는 +--+ 표와 rows selected, 오류는 state=…', async () => {
    const { say, shell } = await term()
    const url = 'jdbc:hive2://hive:10000'
    await say(`beeline -u ${url} -e "${CREATE.replace(/\n/g, ' ').replace(/"/g, '\\"')}"`)
    expect(await say(`beeline -u ${url} -e 'MSCK REPAIR TABLE app_events'`)).toContain('Repair: Added partition')
    const out = await say(
      `beeline -u ${url} -e "SELECT dt, count(*) FROM app_events WHERE dt >= '2026-03-05' GROUP BY dt ORDER BY dt"`,
    )
    expect(out).toContain('|     dt     | _c1 |')
    expect(out).toContain('| 2026-03-05 | 24  |')
    expect(out).toMatch(/2 rows selected \(/)
    expect(out).toContain('파티션 2/5')
    expect(await say(`beeline -u ${url} -e 'SELECT * FROM nope'`)).toContain('SemanticException [Error 10001]')
    await shell.run('echo $?')
    expect(
      await say(`beeline -u ${url} --silent=true --outputformat=csv2 -e "SELECT count(*) AS n FROM app_events"`),
    ).toBe('n\n120\n')
    expect(await say('beeline -e "SELECT 1"')).toContain('No current connection')
  })

  it('trino: 스키마 없이 표 이름만 쓰면 오류, --execute 는 따옴표 CSV, 대화형은 표와 통계', async () => {
    const { say, ws, shell } = await term()
    await runHive(ws.disk, CREATE)
    await runHive(ws.disk, 'MSCK REPAIR TABLE app_events')
    expect(await say('trino --execute "SELECT count(*) FROM app_events"')).toContain('Schema must be specified')
    expect(await say('trino --execute "SELECT count(*) FROM hive.default.app_events"')).toBe('"120"\n')
    expect(await say('trino --execute "SHOW CATALOGS"')).toBe('"hive"\n"iceberg"\n')
    expect(await say('trino --execute "SHOW SCHEMAS FROM iceberg"')).toContain('information_schema')
    const s = 'trino --server trino:8080 --catalog hive --schema default'
    expect(await say(`${s} --execute "SELECT * FROM nope"`)).toContain("Table 'hive.default.nope' does not exist")
    await say(s)
    expect(await shell.prompt()).toBe('trino:default> ')
    const out = await say("SELECT count(*) AS n FROM app_events WHERE dt = '2026-03-02';")
    expect(out).toMatch(/ n\s*\n-+\n 24\n\(1 row\)/)
    expect(out).toMatch(/\[24 rows, [\d.]+MB\]/)
    expect(ws.commandLog!.some((c) => c.input.startsWith('[trino] SELECT'))).toBe(true)
    await say('quit')
    expect(await shell.prompt()).toContain('$ ')
    expect(APP_EVENTS).toBe('/warehouse/app_events')
  })

  it('MSCK 는 더하기만 한다: 폴더가 없어진 파티션은 이름만 알려 주고, 빼는 것은 DROP PARTITION', async () => {
    const { ws, say } = await term()
    await runHive(ws.disk, CREATE)
    await runHive(ws.disk, 'MSCK REPAIR TABLE app_events')
    const [first] = EVENT_DAYS
    await say(`hdfs dfs -mv /warehouse/app_events/dt=${first} /warehouse/app_events/dt=2020-01-01`)
    const out = await say("beeline -u jdbc:hive2://hive:10000 -e 'MSCK REPAIR TABLE app_events'")
    expect(out).toContain(`Partitions missing from filesystem:\tapp_events:dt=${first}`)
    expect(out).toContain('dt=2020-01-01')
    expect(await say("beeline -u jdbc:hive2://hive:10000 -e 'SHOW PARTITIONS app_events'")).toContain(`dt=${first}`)
  })
})
