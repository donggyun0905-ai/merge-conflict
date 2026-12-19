import { describe, expect, it } from 'vitest'
import { readCatalog, seedIcebergTable } from '../iceberg/engine'
import { readState } from '../hdfs/engine'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const T0 = Date.parse('2026-03-05T02:00:00+09:00')
const H = 3600_000

async function ready() {
  const t = testWorkspace(freshDisk())
  await seedIcebergTable(
    t.ws.disk,
    {
      schema: 'lake',
      name: 'orders',
      columns: [
        ['order_id', 'bigint'],
        ['dt', 'date'],
        ['amount', 'integer'],
      ],
      partitionBy: ['dt'],
    },
    [
      {
        at: T0,
        rows: [
          [1, '2026-03-04', 100],
          [2, '2026-03-04', 200],
        ],
      },
      { at: T0 + 24 * H, rows: [[3, '2026-03-05', 300]] },
      {
        at: T0 + 25 * H,
        rows: [
          [3, '2026-03-05', 300],
          [4, '2026-03-05', 999],
        ],
      },
    ],
  )
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  const q = (sql: string) =>
    run(`trino --catalog iceberg --schema lake --execute ${sql.includes("'") ? `"${sql}"` : `'${sql}'`}`)
  return { ...t, run, q }
}

describe('Iceberg (G-6e-1)', { timeout: 60_000 }, () => {
  it('스냅샷 · 타임 트래블 · 되돌리기', async () => {
    const t = await ready()
    expect(await t.q('SELECT count(*) FROM orders')).toBe('"5"')
    const snaps = (await t.q('SELECT snapshot_id, operation FROM "orders$snapshots" ORDER BY committed_at')).split('\n')
    expect(snaps).toHaveLength(3)
    const ids = snaps.map((l) => l.split(',')[0]!.replace(/"/g, ''))
    expect(await t.q(`SELECT count(*) FROM orders FOR VERSION AS OF ${ids[1]}`)).toBe('"3"')
    expect(
      await t.q("SELECT count(*) FROM orders FOR TIMESTAMP AS OF TIMESTAMP '2026-03-05 02:30:00 Asia/Seoul'"),
    ).toBe('"2"')
    await t.q(`CALL iceberg.system.rollback_to_snapshot('lake', 'orders', ${ids[1]})`)
    expect(await t.q('SELECT sum(amount) FROM orders')).toBe('"600"')
    const hist = await t.q('SELECT snapshot_id, is_current_ancestor FROM "orders$history"')
    expect(hist.split('\n')).toHaveLength(4)
    expect(hist).toContain(`"${ids[2]}","false"`)
    // Not an ancestor any more: rolling "forward" is refused.
    expect(await t.q(`CALL iceberg.system.rollback_to_snapshot('lake', 'orders', ${ids[2]})`)).toContain(
      'not an ancestor',
    )
  })

  it('INSERT · DELETE 는 새 스냅샷, 파일은 안 바꿈 (copy-on-write)', async () => {
    const t = await ready()
    const before = Object.keys((await readState(t.ws.disk)).files).filter((f) => f.endsWith('.parquet'))
    expect(await t.q('DELETE FROM orders WHERE amount = 999')).toContain('DELETE: 1 row')
    expect(await t.q("INSERT INTO orders VALUES (5, DATE '2026-03-06', 50)")).toContain('INSERT: 1 row')
    const after = Object.keys((await readState(t.ws.disk)).files).filter((f) => f.endsWith('.parquet'))
    for (const f of before) expect(after).toContain(f)
    expect(await t.q('SELECT operation FROM "orders$snapshots" ORDER BY committed_at')).toBe(
      '"append"\n"append"\n"append"\n"delete"\n"append"',
    )
    expect(await t.q('SELECT count(*) FROM orders')).toBe('"5"')
    expect(await t.run('hdfs dfs -ls /warehouse/iceberg/lake.db/orders/data')).toContain('dt=2026-03-06')
  })

  it('열 이름 바꾸기 · 더하기는 파일을 다시 쓰지 않는다', async () => {
    const t = await ready()
    await t.q('ALTER TABLE orders RENAME COLUMN amount TO amount_krw')
    await t.q('ALTER TABLE orders ADD COLUMN channel varchar')
    expect(await t.q('SELECT order_id, amount_krw, channel FROM orders WHERE order_id = 1')).toBe('"1","100",""')
    const c = await readCatalog(t.ws.disk)
    expect(c.tables['lake.orders']!.snapshots).toHaveLength(3)
  })

  it('optimize 는 작은 파일을 합치고, expire 는 최소 보관 7일을 지킨다', async () => {
    const t = await ready()
    const files = async () => (await t.q('SELECT count(*) FROM "orders$files"')).replace(/"/g, '')
    expect(await files()).toBe('3')
    await t.q('ALTER TABLE orders EXECUTE optimize')
    expect(await files()).toBe('2')
    expect(await t.q('SELECT count(*) FROM orders')).toBe('"5"')
    expect(await t.q("ALTER TABLE orders EXECUTE expire_snapshots(retention_threshold => '1d')")).toContain(
      'shorter than the minimum retention',
    )
  })

  it('없는 표 · 카탈로그', async () => {
    const t = await ready()
    expect(await t.q('SELECT * FROM nope')).toContain("Table 'iceberg.lake.nope' does not exist")
    expect(await t.run("trino --catalog delta --execute 'SELECT 1'")).toContain('hive · iceberg')
  })
})
