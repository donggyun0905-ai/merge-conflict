import { beforeEach, describe, expect, it } from 'vitest'
import { duckBackend } from '../duck/backend'
import type { DuckResult } from '../duck/backend'
import { formatResult } from '../duck/format'
import { LAKE, LAKE_DAYS, ensureLake, hotUser, ordersCsv } from '../duck/lake'
import { DuckSession, appSession, splitStatements } from '../duck/session'
import { isAttempt } from '../game/help'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

// The real DuckDB (duckdb-wasm, from node_modules). Expected outputs are what the duckdb 1.x CLI prints.

const result = (columns: [string, string][], rows: (string | null)[][], numeric: boolean[]): DuckResult => ({
  columns: columns.map(([name, type]) => ({ name, type })),
  rows,
  numeric,
})

describe('출력 모양 (duckdb CLI 와 같게)', () => {
  it('duckbox: 이름 · 타입, 숫자는 오른쪽, NULL', () => {
    const r = result(
      [
        ['user', 'varchar'],
        ['n', 'int64'],
      ],
      [
        ['a', '15'],
        [null, '2'],
      ],
      [false, true],
    )
    expect(formatResult(r, 'duckbox')).toEqual([
      '┌─────────┬───────┐',
      '│  user   │   n   │',
      '│ varchar │ int64 │',
      '├─────────┼───────┤',
      '│ a       │    15 │',
      '│ NULL    │     2 │',
      '└─────────┴───────┘',
    ])
  })

  it('40행이 넘으면 앞뒤 20행 + 점 + 행 수, 0행이면 0 rows', () => {
    const many = result(
      [['i', 'int32']],
      Array.from({ length: 1000 }, (_, i) => [String(i)]),
      [true],
    )
    const lines = formatResult(many, 'duckbox')
    expect(lines).toHaveLength(4 + 20 + 3 + 20 + 3)
    expect(lines[24]!.trim()).toMatch(/^│ +· +│$/)
    expect(lines.at(-2)).toBe('│ 1,000 rows (40 shown) │')
    // The column widens so the row count fits inside the table.
    expect(new Set(lines.map((l) => l.length)).size).toBe(1)
    expect(formatResult(result([['a', 'int32']], [], [true]), 'duckbox')).toEqual([
      '┌────────┐',
      '│   a    │',
      '│ int32  │',
      '├────────┤',
      '│ 0 rows │',
      '└────────┘',
    ])
  })

  it('한글은 두 칸으로 맞춤', () => {
    const lines = formatResult(result([['이름', 'varchar']], [['가나'], ['ab']], [false]), 'duckbox')
    expect(lines[4]).toBe('│ 가나    │')
    expect(lines[5]).toBe('│ ab      │')
  })

  it('csv · json · markdown · line', () => {
    const r = result(
      [
        ['a', 'int32'],
        ['b', 'varchar'],
      ],
      [
        ['1', 'x,y'],
        ['2', null],
      ],
      [true, false],
    )
    expect(formatResult(r, 'csv')).toEqual(['a,b', '1,"x,y"', '2,'])
    expect(formatResult(r, 'csv', false)).toEqual(['1,"x,y"', '2,'])
    expect(formatResult(r, 'json')).toEqual(['[{"a":1,"b":"x,y"},', '{"a":2,"b":null}]'])
    expect(formatResult(r, 'markdown')).toEqual(['|   a | b   |', '|----:|-----|', '|   1 | x,y |', '|   2 |     |'])
    expect(formatResult(r, 'line')).toEqual(['a = 1', 'b = x,y', '', 'a = 2', 'b = NULL'])
  })

  it('문장 나누기는 따옴표 · 주석 안의 ; 를 건너뜀', () => {
    expect(splitStatements("SELECT ';' AS a; -- x; y\nSELECT 2 /* ; */;\n")).toEqual(["SELECT ';' AS a", 'SELECT 2'])
  })
})

describe('DuckDB 분석 SQL (진짜 엔진)', () => {
  let t: ReturnType<typeof testWorkspace>
  let s: DuckSession
  beforeEach(async () => {
    t = testWorkspace(freshDisk())
    await t.ws.disk.mkdirp(HOME)
    s = await DuckSession.open(t.ws.disk, HOME, true)
    return () => s.close()
  })
  const one = async (sql: string) => (await s.exec(sql)).at(-1)!.result.rows

  it('데이터 레이크가 깔리고, 매번 같은 데이터', async () => {
    expect(await t.ws.disk.exists(`${LAKE}/README.md`)).toBe(true)
    expect(await t.ws.disk.readText(`${LAKE}/orders.csv`)).toBe(ordersCsv())
    for (const d of LAKE_DAYS) expect(await t.ws.disk.exists(`${LAKE}/events/dt=${d}/part-0.csv`)).toBe(true)
    await ensureLake(t.ws.disk) // second time: nothing changes
    expect(s.version).toMatch(/^v1\.\d+\.\d+/)
  })

  it('파일을 바로 SQL 로: CSV 타입 추론 · 집계', async () => {
    expect(await one(`SELECT count(*), count(DISTINCT user_id) FROM '${LAKE}/orders.csv'`)).toEqual([['3000', '300']])
    const [r] = await s.exec(`DESCRIBE SELECT * FROM '${LAKE}/orders.csv'`)
    expect(r!.result.rows.map((x) => `${x[0]} ${x[1]}`)).toEqual([
      'order_id BIGINT',
      'user_id BIGINT',
      'ordered_at TIMESTAMP',
      'category VARCHAR',
      'amount BIGINT',
      'status VARCHAR',
    ])
  })

  it('하이브 파티션 폴더를 한 번에 읽고, 쏠린 사용자를 찾음', async () => {
    const byDay = await one(
      `SELECT dt::VARCHAR, count(*) FROM read_csv('${LAKE}/events/*/*.csv', hive_partitioning = true) GROUP BY 1 ORDER BY 1`,
    )
    expect(byDay).toEqual(LAKE_DAYS.map((d) => [d, '2000']))
    const top = await one(
      `SELECT user_id, round(100.0 * count(*) / sum(count(*)) OVER (), 0) FROM '${LAKE}/events/**/*.csv' GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`,
    )
    expect(top[0]![0]).toBe(String(hotUser()))
    expect(Number(top[0]![1])).toBeGreaterThan(25)
  })

  it('COPY … TO 는 디스크에 Parquet 을 쓰고, 상대 경로는 지금 폴더 기준', async () => {
    await s.exec(`COPY (FROM '${LAKE}/orders.csv') TO 'orders.parquet' (FORMAT parquet)`)
    const bytes = (await t.ws.disk.pfs.readFile(`${HOME}/orders.parquet`)) as Uint8Array
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('PAR1')
    expect(bytes.length).toBeLessThan((await t.ws.disk.readText(`${LAKE}/orders.csv`)).length)
    expect(await one("SELECT count(*), sum(amount) FROM 'orders.parquet'")).toEqual(
      await one(`SELECT count(*), sum(amount) FROM '${LAKE}/orders.csv'`),
    )
    // CSV out, then read by the terminal
    await s.exec(`COPY (SELECT 1 AS a, 'x' AS b) TO '${HOME}/tiny.csv'`)
    expect(await t.ws.disk.readText(`${HOME}/tiny.csv`)).toBe('a,b\n1,x\n')
  })

  it('오류는 엔진 그대로 (입력한 경로로)', async () => {
    await expect(s.exec("SELECT * FROM 'nope.csv'")).rejects.toThrow(
      'IO Error: No files found that match the pattern "nope.csv"',
    )
    await expect(s.exec("COPY (SELECT 1) TO 'no/dir/x.csv'")).rejects.toThrow(
      'IO Error: Cannot open file "no/dir/x.csv": No such file or directory',
    )
    await expect(s.exec('SELECT * FROM nope')).rejects.toThrow(/^Catalog Error: Table with name nope does not exist!/)
    await expect(s.exec('selec 1')).rejects.toThrow(/^Parser Error: syntax error at or near "selec"/)
  })

  it('지원하지 않는 것은 안내 (파일 DB · 확장 · 폴더째 파티션 쓰기)', async () => {
    await expect(s.exec("ATTACH 'shop.duckdb'")).rejects.toThrow(/ATTACH 는 지원하지 않아요/)
    await expect(s.exec('INSTALL httpfs')).rejects.toThrow(/INSTALL 은 지원하지 않아요/)
    await expect(
      s.exec(`COPY (FROM '${LAKE}/orders.csv') TO 'out' (FORMAT parquet, PARTITION_BY (status))`),
    ).rejects.toThrow(/PARTITION_BY/)
  })

  it('CLI: 바꾸는 문장은 조용히, 점 명령, EXPLAIN 은 계획 그대로', async () => {
    expect(await s.run(`CREATE TABLE o AS FROM '${LAKE}/orders.csv';`)).toEqual([])
    expect(await s.run('.tables')).toEqual(['o'])
    expect(await s.run('.schema o')).toEqual([
      'CREATE TABLE o(order_id BIGINT, user_id BIGINT, ordered_at TIMESTAMP, category VARCHAR, amount BIGINT, status VARCHAR);',
    ])
    expect(await s.run('.mode csv')).toEqual([])
    expect(await s.run('SELECT status, count(*) AS n FROM o GROUP BY 1 ORDER BY n DESC;')).toEqual([
      'status,n',
      'paid,2025',
      'cancelled,511',
      'refunded,464',
    ])
    expect(await s.run('.mode nope')).toEqual(['Error: mode should be one of: duckbox box csv markdown json line list'])
    expect(await s.run('.foo')).toEqual(['Error: unknown command or invalid arguments:  "foo". Enter ".help" for help'])
    const plan = await s.run('EXPLAIN SELECT count(*) FROM o;')
    expect(plan[2]).toBe('││       Physical Plan       ││')
    expect(plan.join('\n')).toMatch(/SEQ_SCAN/)
    expect(plan.join('\n')).toMatch(/memory_\d+\.main\.o/)
  })

  it('duckdb -c 마다 빈 메모리 DB, 앱(노트북 · CLI)은 디스크마다 하나를 같이 씀', async () => {
    await s.exec('CREATE TABLE mine AS SELECT 1')
    const other = await DuckSession.open(t.ws.disk, HOME, true)
    expect((await other.tables()).map((x) => x.name)).toEqual([])
    await other.close()
    const a = await appSession(t.ws.disk, HOME)
    expect(await appSession(t.ws.disk, HOME)).toBe(a)
    expect(await appSession(freshDisk(), HOME)).not.toBe(a)
    expect((await duckBackend()).version).toBe(s.version)
  })

  it('filename 칸은 친 경로 그대로 (실제 duckdb 처럼 폴더가 앞에 안 붙는다)', async () => {
    await t.ws.disk.writeText(`${HOME}/one.csv`, 'n\n1\n')
    const sql = "SELECT filename FROM read_csv('one*.csv', filename = true)"
    expect((await s.exec(sql))[0]!.result.rows).toEqual([['one.csv']])
  })

  it('터미널 duckdb: -c · 출력 모드 · 파이프 · 안내', async () => {
    const term = async (line: string) => {
      const from = t.output.length
      await t.shell.run(line)
      return plainText(t.output.slice(from).join('')).trimEnd()
    }
    expect(await term(`duckdb -csv -c "SELECT count(*) AS n FROM '${LAKE}/users.csv'"`)).toBe('n\n300')
    expect(await term(`duckdb -c "SELECT 1 AS a"`)).toBe(
      ['┌───────┐', '│   a   │', '│ int32 │', '├───────┤', '│     1 │', '└───────┘'].join('\n'),
    )
    await t.ws.disk.writeText(`${HOME}/q.sql`, "SELECT 'hi' AS w;\n")
    expect(await term('cat q.sql | duckdb -list')).toBe('w\nhi')
    expect(await term('duckdb')).toMatch(/대화형 모드는 지원하지 않아요/)
    expect(await term('duckdb -x')).toMatch(/-x 옵션은 지원하지 않아요/)
    expect(await term('duckdb -c "CREATE TABLE t AS SELECT 1; SELECT count(*) AS n FROM t" -line')).toBe('n = 1')
    expect(await term(`duckdb -c "SELECT * FROM t"`)).toMatch(/Catalog Error/) // a fresh database each run
  })

  it('DuckDB 는 만들거나 바꾸는 SQL 만 헛손질로 세고, 앱은 주니어부터', () => {
    expect(isAttempt('DROP TABLE o', 'duck')).toBe(true)
    expect(isAttempt("COPY (SELECT 1) TO 'a.csv'", 'duck')).toBe(true)
    expect(isAttempt("SELECT * FROM 'orders.csv' WHERE amount > 1", 'duck')).toBe(false)
    expect(isAttempt('.tables', 'duck')).toBe(false)
    expect(isAttempt(`duckdb -c "SELECT count(*) FROM 'a.csv' HAVING count(*) > 1"`, 'shell')).toBe(false)
    expect(isAttempt(`duckdb -c "COPY (SELECT 1) TO 'a.csv'"`, 'shell')).toBe(true)
    expect(isAttempt(`duckdb -csv -c "SELECT 1" > out.txt`, 'shell')).toBe(true)
    expect(appsFor('intern').map((a) => a.id)).not.toContain('duck')
    expect(appsFor('junior').map((a) => a.id)).toContain('duck')
  })
})
