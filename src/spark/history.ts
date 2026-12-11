import type { Disk } from '../terminal/fs'
import { SPARK_EVENT_DIR } from '../python/pysparkShim'

/** What the small PySpark writes per action (python/pysparkShim.ts, `_log_job`). */
export interface SparkStage {
  id: number
  name: string
  /** Rows each task (partition) handled. */
  tasks: number[]
  shuffleWrite: number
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
