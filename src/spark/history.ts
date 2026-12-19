import type { Disk } from '../terminal/fs'
import { SPARK_EVENT_DIR } from '../python/pysparkShim'

/** What the small PySpark writes per action (python/pysparkShim.ts, `_log_job`). */
export interface SparkStage {
  id: number
  name: string
  /** Rows each task (partition) handled. */
  tasks: number[]
  shuffleWrite: number
  /** Bytes a file scan read, after skipping folders (partition pruning), row groups (min · max) and columns. */
  input?: number
  /** Files opened, of the files under the path. */
  files?: number
  filesTotal?: number
  /** Parquet row groups read, of the row groups in the opened files. */
  rowGroups?: number
  rowGroupsTotal?: number
}

export interface SparkJob {
  job: number
  action: string
  time: number
  stages: SparkStage[]
}

export interface SparkAppLog {
  id: string
  name: string
  time: number
  jobs: SparkJob[]
}

/** Every app in the event log folder, newest first. Lines that don't parse are skipped. */
export async function readSparkApps(disk: Disk): Promise<SparkAppLog[]> {
  if (!(await disk.isDir(SPARK_EVENT_DIR))) return []
  const apps: SparkAppLog[] = []
  for (const name of await disk.pfs.readdir(SPARK_EVENT_DIR)) {
    if (!name.endsWith('.jsonl')) continue
    const text: unknown = await disk.readText(`${SPARK_EVENT_DIR}/${name}`).catch(() => null)
    if (typeof text !== 'string') continue
    const app: SparkAppLog = { id: name.replace(/\.jsonl$/, ''), name: '?', time: 0, jobs: [] }
    for (const line of text.split('\n')) {
      try {
        const e = JSON.parse(line) as { event: string; app?: string; time?: number } & Partial<SparkJob>
        if (e.event === 'app') Object.assign(app, { name: e.app ?? '?', time: e.time ?? 0 })
        else if (e.event === 'job' && Array.isArray(e.stages)) app.jobs.push(e as SparkJob)
      } catch {
        // a half-written line
      }
    }
    apps.push(app)
  }
  return apps.sort((a, b) => b.time - a.time)
}

/** Task sizes of a stage, and whether one task is far bigger than the rest (skew). */
export function stageStats(s: Pick<SparkStage, 'tasks'>) {
  const sorted = [...s.tasks].sort((a, b) => a - b)
  const busy = sorted.filter((n) => n > 0)
  const median = busy.length ? busy[Math.floor((busy.length - 1) / 2)]! : 0
  const max = sorted.at(-1) ?? 0
  const ratio = median ? Math.round((max / median) * 10) / 10 : 0
  return {
    min: sorted[0] ?? 0,
    median,
    max,
    empty: sorted.length - busy.length,
    ratio,
    /** Spark's own rule of thumb for a skewed partition: 5× the median and big enough to matter. */
    skewed: busy.length > 1 && max >= 5 * median && max >= 1000,
  }
}

/** The app's runs by name, newest first. */
export const appsNamed = async (disk: Disk, name: string) => (await readSparkApps(disk)).filter((a) => a.name === name)

/** Every stage name of an app (all its jobs). */
export const stageNames = (app: SparkAppLog) => app.jobs.flatMap((j) => j.stages.map((s) => s.name))

/** Forget the runs of the apps named `names` (a training taken again starts from nothing). */
export async function forgetApps(disk: Disk, names: string[]) {
  for (const app of await readSparkApps(disk))
    if (names.includes(app.name)) await disk.pfs.unlink(`${SPARK_EVENT_DIR}/${app.id}.jsonl`).catch(() => {})
}

/**
 * A folder Spark wrote with `write.csv(dir, header=True)`: how many part files, and their rows
 * together (one header per file). Null when there is no such folder.
 */
export async function readCsvOutput(
  disk: Disk,
  dir: string,
): Promise<{ files: number; rows: Record<string, string>[] } | null> {
  if (!(await disk.isDir(dir))) return null
  const names = (await disk.pfs.readdir(dir)).filter((f) => /^part-.*\.csv$/.test(f)).sort()
  const rows: Record<string, string>[] = []
  for (const name of names) {
    const [head, ...lines] = (await disk.readText(`${dir}/${name}`)).trim().split('\n')
    if (!head) continue
    const cols = head.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    for (const l of lines)
      if (l.trim()) {
        const cells = l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
        rows.push(Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ''])))
      }
  }
  return { files: names.length, rows }
}
