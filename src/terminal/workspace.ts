import type { Disk } from './fs'
import type { Db } from '../sql/db'
import type { TermIO } from './io'

/** One `python3` run: which program (absolute path, or `-c`) and how it ended. */
export interface PythonRun {
  script: string
  exitCode: number
  /** The end of what it printed (stdout then stderr), for judging a run by its result. */
  output?: string
}

/** How much of a run's output is kept. */
export const RUN_OUTPUT_MAX = 2000

/** Where a command was typed: the terminal or one of the database consoles. */
/** `python`: code run in the Python app (notebook cell or python3 prompt). */
export type CommandKind = 'shell' | 'sql' | 'redis' | 'mongo' | 'duck' | 'kafka' | 'python'

/** One command line (or console line) as typed. */
export interface CommandRecord {
  input: string
  kind: CommandKind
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
  onCommand?(input: string, kind: CommandKind): void
  /** Commands run here lately, oldest first (kept in memory only; checks for commands that change nothing). */
  commandLog?: CommandRecord[]
  /** The company DB is closed to this workspace for now (no DB 권한 yet): psql refuses to connect. */
  dbLocked?(): boolean
  /** Called around each SQL batch run in the console (the work PC watches for accidents). */
  beforeSql?(): Promise<void>
  afterSql?(): Promise<void>
  /** Called when the player saves a file in the editor. */
  onSave?(): void
  /** Called when a push to the protected main branch is rejected. */
  onMainPushRejected?(): void
  /** HTTP requests sent from here (curl · the API client app), oldest first, in memory only. */
  httpLog?: HttpRecord[]
  /** A server reached with ssh (net/ssh.ts): its name, and the PC's whole disk under it. */
  host?: { name: string; base: Disk }
  /** The team board (`board` command, game/team.ts), on the work PC only. */
  board?(args: string[], io: TermIO): Promise<boolean>
  /** Teaching the intern (`teach` command, game/teach.ts), on the work PC only. */
  teach?(args: string[], io: TermIO): Promise<boolean>
  /** The case book (`case` command, game/side.ts), on the work PC only. */
  case?(args: string[], io: TermIO): Promise<boolean>
  /** Where the player got stuck (`stuck` command, game/stuckSpots.ts), on the work PC only. */
  stuck?(args: string[], io: TermIO): boolean
  /** The music app's player (`music` command, game/player.ts), on the work PC only. */
  music?(args: string[], io: TermIO): boolean
  /** The boss fight (`boss` command, game/boss.ts), on the work PC only. */
  boss?(args: string[], io: TermIO): Promise<boolean>
}

const LOG_SIZE = 300

/** One HTTP request and what came back (null status: no answer, curlCode says why). */
export interface HttpRecord {
  method: string
  url: string
  headers: Record<string, string>
  body: string
  status: number | null
  curlCode: number | null
  /** The answer's body (cut to 4 KB). */
  response: string
}

/** Remember the requests one curl (or one press of Send) made. */
export function noteHttp(
  ws: Workspace,
  exchanges: {
    req: {
      method: string
      scheme: string
      host: string
      port: number
      path: string
      query: URLSearchParams
      headers: Record<string, string>
      body: string
    }
    res: { status: number; body: string } | null
    fail: { curlCode: number } | null
  }[],
) {
  if (!ws.httpLog) ws.httpLog = []
  for (const { req, res, fail } of exchanges) {
    const q = req.query.toString()
    const port = req.port === (req.scheme === 'https' ? 443 : 80) ? '' : `:${req.port}`
    ws.httpLog.push({
      method: req.method,
      url: `${req.scheme}://${req.host}${port}${req.path}${q ? `?${q}` : ''}`,
      headers: req.headers,
      body: req.body,
      status: res?.status ?? null,
      curlCode: fail?.curlCode ?? null,
      response: (res?.body ?? '').slice(0, 4096),
    })
  }
  if (ws.httpLog.length > LOG_SIZE) ws.httpLog.splice(0, ws.httpLog.length - LOG_SIZE)
}

/** Remember a command in the workspace's log (the last LOG_SIZE). */
export function logCommand(ws: Workspace, input: string, kind: CommandKind) {
  if (!ws.commandLog) return
  ws.commandLog.push({ input, kind })
  if (ws.commandLog.length > LOG_SIZE) ws.commandLog.splice(0, ws.commandLog.length - LOG_SIZE)
}

/** A command of one of these kinds matching `pattern` was run here. */
export const ranCommand = (ws: Workspace, kinds: CommandKind[], pattern: RegExp) =>
  (ws.commandLog ?? []).some((c) => kinds.includes(c.kind) && pattern.test(c.input))

/** A Python file was run here (the terminal's `python3 file.py`, or the notebook running a file as it is). */
export function notePythonRun(ws: Workspace, script: string, exitCode: number, output = '') {
  ws.pythonRuns.push({ script, exitCode, output: output.slice(-RUN_OUTPUT_MAX) })
  if (ws.pythonRuns.length > 50) ws.pythonRuns.splice(0, ws.pythonRuns.length - 50)
}
