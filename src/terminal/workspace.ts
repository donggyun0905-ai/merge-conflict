import type { Disk } from './fs'
import type { Db } from '../sql/db'

export interface PushRecord {
  branch: string
  oid: string
}

/**
 * Everything one terminal + editor pair works on: a disk, a current folder and
 * what has been pushed. The real workday and each practice run have their own.
 */
export interface Workspace {
  disk: Disk
  /** The database the SQL console talks to. */
  db: Db
  /** SQL statements run in the console, oldest first. */
  sqlHistory: string[]
  cwd: string
  openFilePath: string | null
  pushes: PushRecord[]
  /** Practice runs never touch the story (no boss messages, no rewards). */
  practice: boolean
  openFile(path: string): void
  /** Called after every command and every editor save. */
  afterChange(): Promise<void>
  /** Called once per command line that was run. */
  onCommand?(): void
  /** Called when a push to the protected main branch is rejected. */
  onMainPushRejected?(): void
}
