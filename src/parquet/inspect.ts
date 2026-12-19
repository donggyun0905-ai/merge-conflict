import type { Disk } from '../terminal/fs'
import { resolvePath } from '../terminal/io'

/**
 * The game's Parquet files (written by the practice Spark, python/pysparkShim.ts `pyspark/sql/parquet.py`):
 * `PAR1`, one JSON line of metadata and data by column, `PAR1`. This reads them like parquet-cli does:
 * `parquet meta` (row groups, per-column statistics and sizes), `parquet schema`, `parquet head`.
 * The terminal command and any app use these same functions.
 */

export interface ParquetColumnChunk {
  name: string
  min: unknown
  max: unknown
  nulls: number
  size: number
}

export interface ParquetRowGroup {
  num_rows: number
  columns: ParquetColumnChunk[]
  /** Values by column; a dictionary-encoded column keeps each distinct value once and small ids. */
  data: Record<string, unknown[] | { dict: unknown[]; ids: number[] }>
}

export interface ParquetFile {
  version: number
  created_by: string
  codec: string
  num_rows: number
  schema: { name: string; type: string }[]
  row_groups: ParquetRowGroup[]
}

const PHYSICAL: Record<string, string> = {
  integer: 'INT32',
  long: 'INT64',
  double: 'DOUBLE',
  boolean: 'BOOLEAN',
  string: 'BINARY (STRING)',
}

/** The metadata of a game Parquet file, or why it isn't one. */
export function parseParquet(text: string): ParquetFile | string {
  const lines = text.split('\n')
  if (lines[0] !== 'PAR1' || lines[2] !== 'PAR1')
    return text.startsWith('PAR1')
      ? '진짜 Parquet (바이너리) 이거나 깨진 파일이에요. 이 도구는 연습용 Spark 가 쓴 파일만 읽어요. 진짜 Parquet 은 duckdb 로 읽어요.'
      : 'Parquet 파일이 아니에요 (맨 앞 4바이트가 PAR1 이어야 해요).'
  try {
    return JSON.parse(lines[1]!) as ParquetFile
  } catch {
    return '메타데이터를 읽지 못했어요 (파일이 깨졌어요).'
  }
}

const show = (v: unknown) => (v === null || v === undefined ? '-' : typeof v === 'string' ? v : JSON.stringify(v))

/** Bytes as parquet-cli prints them (1.2 kB, 3.4 MB). */
export function sizeText(n: number): string {
  if (n < 1000) return `${n} B`
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)} kB`
  return `${(n / 1_000_000).toFixed(1)} MB`
}

export function metaText(path: string, f: ParquetFile): string {
  const total = f.row_groups.reduce((a, g) => a + g.columns.reduce((b, c) => b + c.size, 0), 0)
  const out = [
    `File path:  ${path}`,
    `Created by: ${f.created_by}`,
    `Rows:       ${f.num_rows}`,
    `Codec:      ${f.codec.toUpperCase()}`,
    `Size:       ${sizeText(total)} (압축 후, 열 데이터)`,
    '',
    'Schema:',
    ...f.schema.map((c) => `  ${c.name}: ${PHYSICAL[c.type] ?? c.type} (${c.type})`),
  ]
  f.row_groups.forEach((g, i) => {
    out.push('', `Row group ${i}:  count: ${g.num_rows}`)
    out.push(`  ${'열'.padEnd(14)}${'크기'.padStart(10)}  ${'널'.padStart(5)}  min / max`)
    for (const c of g.columns)
      out.push(
        `  ${c.name.padEnd(14)}${sizeText(c.size).padStart(10)}  ${String(c.nulls).padStart(5)}  ${show(c.min)} / ${show(c.max)}`,
      )
  })
  return out.join('\n')
}

export function schemaText(f: ParquetFile): string {
  return [
    'message spark_schema {',
    ...f.schema.map((c) => `  optional ${(PHYSICAL[c.type] ?? c.type).split(' ')[0]!.toLowerCase()} ${c.name};`),
    '}',
  ].join('\n')
}

/** A column's values in a row group, dictionary ids expanded. */
export function columnValues(g: ParquetRowGroup, name: string): unknown[] {
  const d = g.data[name]
  if (!d) return Array.from({ length: g.num_rows }, () => null)
  return Array.isArray(d) ? d : d.ids.map((i) => d.dict[i])
}

/** Every row of a file as objects, in schema order (`limit` rows at most). */
export function parquetRows(f: ParquetFile, limit = Infinity): Record<string, unknown>[] {
  const names = f.schema.map((c) => c.name)
  const rows: Record<string, unknown>[] = []
  for (const g of f.row_groups) {
    const cols = names.map((c) => columnValues(g, c))
    for (let i = 0; i < g.num_rows && rows.length < limit; i++)
      rows.push(Object.fromEntries(names.map((c, j) => [c, cols[j]![i] ?? null])))
  }
  return rows
}

export function headText(f: ParquetFile, n: number): string {
  return parquetRows(f, n)
    .map((r) => JSON.stringify(r))
    .join('\n')
}

/** The .parquet files of a path (a folder is walked, partition folders included). */
export async function parquetFiles(disk: Disk, path: string): Promise<string[]> {
  if (!(await disk.isDir(path))) return [path]
  const out: string[] = []
  for (const name of (await disk.pfs.readdir(path)).sort()) {
    if (name.startsWith('_') || name.startsWith('.')) continue
    const full = `${path}/${name}`
    if (await disk.isDir(full)) out.push(...(await parquetFiles(disk, full)))
    else if (name.endsWith('.parquet')) out.push(full)
  }
  return out
}

const USAGE = `사용법: parquet meta <파일|폴더> · parquet schema <파일> · parquet head [-n 5] <파일>
  meta    행 그룹 · 열마다 크기 · 널 수 · min/max (폴더면 파일마다 요약)
  schema  열 이름과 형
  head    앞 몇 줄 (JSON) · cat 은 전부`

/** `parquet meta|schema|head`. */
export async function parquetCli(
  disk: Disk,
  args: string[],
  cwd: string,
): Promise<{ out: string; err: string; code: number }> {
  const [sub, ...rest] = args
  let n = 5
  const paths: string[] = []
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!
    if (a === '-n' || a === '--num-records') n = Number(rest[++i]) || 5
    else if (/^-n\d+$/.test(a)) n = Number(a.slice(2))
    else paths.push(a)
  }
  if (!sub || sub === 'help' || sub === '--help' || !['meta', 'schema', 'head', 'cat'].includes(sub))
    return { out: '', err: USAGE, code: sub === 'help' || sub === '--help' ? 0 : 1 }
  if (!paths.length) return { out: '', err: `parquet ${sub}: 파일을 주세요.\n${USAGE}`, code: 1 }
  const path = resolvePath(paths[0]!, cwd)
  if (!(await disk.exists(path))) return { out: '', err: `parquet: ${paths[0]}: 파일이 없어요`, code: 1 }
  const files = await parquetFiles(disk, path)
  if (!files.length) return { out: '', err: `parquet: ${paths[0]}: .parquet 파일이 없어요`, code: 1 }
  const read = async (p: string) => parseParquet(await disk.readText(p))
  if (files.length > 1) {
    if (sub !== 'meta') return { out: '', err: `parquet ${sub}: 파일 하나를 주세요 (폴더는 meta 만).`, code: 1 }
    const out: string[] = []
    let rows = 0
    let size = 0
    for (const p of files) {
      const f = await read(p)
      if (typeof f === 'string') return { out: '', err: `parquet: ${p}: ${f}`, code: 1 }
      const s = f.row_groups.reduce((a, g) => a + g.columns.reduce((b, c) => b + c.size, 0), 0)
      rows += f.num_rows
      size += s
      out.push(`${p.slice(path.length + 1)}  ${f.num_rows}줄  행 그룹 ${f.row_groups.length}  ${sizeText(s)}`)
    }
    out.push(
      '',
      `파일 ${files.length}개 · ${rows}줄 · ${sizeText(size)} · 파일 평균 ${sizeText(Math.round(size / files.length))}`,
    )
    return { out: out.join('\n'), err: '', code: 0 }
  }
  const f = await read(files[0]!)
  if (typeof f === 'string') return { out: '', err: `parquet: ${paths[0]}: ${f}`, code: 1 }
  const out =
    sub === 'meta'
      ? metaText(paths[0]!, f)
      : sub === 'schema'
        ? schemaText(f)
        : headText(f, sub === 'cat' ? Infinity : n)
  return { out, err: '', code: 0 }
}
