import type { Disk } from '../terminal/fs'
import { SPARK_EVENT_DIR } from '../python/pysparkShim'

/** One `writeStream.start()` as the small PySpark logs it (python/pysparkStreaming.ts). */
export interface StreamRun {
  app: string
  time: number
  topic: string
  /** Absolute path of the checkpoint folder. */
  checkpoint: string
  /** The batch it resumed after, or null for a new checkpoint. */
  resumed: number | null
  /** [event-time column, delay in seconds]. */
  watermark: [string, number] | null
  /** Window size in seconds. */
  window: number | null
  agg: boolean
  mode: string
  sink: string
  path: string | null
  /** Records in the topic when it started. */
  available: number
  batches: { batch: number; rows: number; dropped: number; state: number }[]
}

export const droppedIn = (r: StreamRun) => r.batches.reduce((n, b) => n + b.dropped, 0)
export const rowsIn = (r: StreamRun) => r.batches.reduce((n, b) => n + b.rows, 0)

/** Every streaming query run in the event log, newest first. */
export async function readStreamRuns(disk: Disk): Promise<StreamRun[]> {
  if (!(await disk.isDir(SPARK_EVENT_DIR))) return []
  const runs: StreamRun[] = []
  for (const name of await disk.pfs.readdir(SPARK_EVENT_DIR)) {
    if (!name.endsWith('.jsonl')) continue
    const text: unknown = await disk.readText(`${SPARK_EVENT_DIR}/${name}`).catch(() => null)
    if (typeof text !== 'string') continue
    let cur: StreamRun | null = null
    for (const line of text.split('\n')) {
      let e: Record<string, unknown>
      try {
        e = JSON.parse(line) as Record<string, unknown>
      } catch {
        continue
      }
      if (e.event === 'streamStart') {
        cur = { ...(e as unknown as StreamRun), app: name.replace(/\.jsonl$/, ''), batches: [] }
        runs.push(cur)
      } else if (e.event === 'stream' && cur)
        cur.batches.push({
          batch: Number(e.batch),
          rows: Number(e.rows),
          dropped: Number(e.dropped),
          state: Number(e.state),
        })
    }
  }
  return runs.sort((a, b) => b.time - a.time)
}
