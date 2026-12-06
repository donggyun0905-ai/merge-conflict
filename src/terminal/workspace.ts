import type { Disk } from './fs'
import type { Db } from '../sql/db'

/** One `python3` run: which program (absolute path, or `-c`) and how it ended. */
export interface PythonRun {
  script: string
  exitCode: number
}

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
  /** Python programs run in the terminal, oldest first. */
  pythonRuns: PythonRun[]
  cwd: string
  openFilePath: string | null
  pushes: PushRecord[]
  /** Practice runs never touch the story (no boss messages, no rewards). */
  practice: boolean
  openFile(path: string): void
  /** Called after every command and every editor save. */
  afterChange(): Promise<void>
  /** Called once per command line (terminal) or statement batch (SQL console) that was run. */
  onCommand?(input: string, kind: 'shell' | 'sql' | 'redis' | 'mongo' | 'duck' | 'kafka'): void
  /** Called around each SQL batch run in the console (the work PC watches for accidents). */
  beforeSql?(): Promise<void>
  afterSql?(): Promise<void>
  /** Called when the player saves a file in the editor. */
  onSave?(): void
  /** Called when a push to the protected main branch is rejected. */
  onMainPushRejected?(): void
}
