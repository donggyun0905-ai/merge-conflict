import git from 'isomorphic-git'
import { balance } from '../config/balance'
import { MEANINGLESS_COMMIT, SECRET_LINE, accidentDefs } from '../data/accidents'
import type { AccidentKind } from '../data/accidents'
import { incidentById } from '../data/incidents'
import { missionById } from '../missions'
import type { Db } from '../sql/db'
import { PROTECTED_TABLES, tableDdl } from '../sql/seed'
import { author } from '../terminal/account'
import { REPO_DIR } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { emit, on } from './events'
import { note, say, stamp, store } from './store'
import { mainWorkspace } from './workspaces'

/**
 * Accidents at work, judged from what the player's command left behind (a table gone, most rows
 * changed, a file missing, a key in a commit), never from the words typed. Only the work PC counts:
 * practice runs have no hooks here. Each accident is told once a day, by the people who would
 * notice it, and the broken thing can be brought back from the backup taken just before.
 */

let override: Workspace | null = null

/** Use another workspace for recovery (tests). */
export function useAccidentWorkspace(w: Workspace | null) {
  override = w
}
const workspace = () => override ?? mainWorkspace

/** Where the last good copy of each company table is kept (the player can read it too). */
export const BACKUP_SCHEMA = 'backup'
/** A change to this share of a table's rows, outside the work at hand, is an accident. */
const MASS_SHARE = 0.8
/** Tables smaller than this are not watched (nothing much to lose). */
const MIN_ROWS = 10
/** In-game minutes a recovery by another team takes. */
export const RESTORE_MINUTES = { db: 90, file: 60 } as const

/** The current mission's and emergency's solutions and names: what the work at hand touches. */
function scopeText(): string {
  const ids = [store.work.completed ? null : store.work.current]
  if (store.incident) ids.push(incidentById[store.incident.id]?.missionId ?? null)
  return ids
    .map((id) => (id && missionById[id] ? JSON.stringify([missionById[id].solution, missionById[id].names ?? []]) : ''))
    .join('\n')
}

/** The work at hand changes this table on purpose. */
function changesTable(scope: string, table: string): boolean {
  return new RegExp(`\\b(UPDATE|DELETE\\s+FROM|INSERT\\s+INTO|TRUNCATE|ALTER\\s+TABLE)\\s+${table}\\b`, 'i').test(scope)
}

/**
 * Tell the bosses about an accident (once per `key`; by default once a day for the same thing).
 * Returns whether it was new.
 */
export function report(kind: AccidentKind, target: string, key = `${kind}:${target}:${store.career.day}`): boolean {
  const acc = store.accidents
  if (acc.seen.includes(key)) return false
  acc.seen.push(key)
  if (acc.seen.length > 300) acc.seen.splice(0, acc.seen.length - 300)
  const def = accidentDefs[kind]
  let before = acc.log.filter((r) => r.kind === kind).length
  // Saves from before this system: the old main-push warning counts as the first time.
  if (kind === 'main-push') {
    if (store.flags.warnedMain && !before) before = 1
    store.flags.warnedMain = true
  }
  acc.log.push({ kind, target, day: store.career.day, at: `Day ${store.career.day} ${stamp()}` })
  for (const line of before ? def.again : def.first) say(line.from, line.text.replaceAll('{x}', target), line.prompt)
  if (def.recoverable === 'db') {
    say(
      'angel',
      `사고 직전 백업은 ${BACKUP_SCHEMA}.${target} 에 남겨 뒀어요. 직접 되돌릴래요, 아니면 DBA 팀에 복구를 맡길까요?`,
      'accident-restore-db',
    )
  } else if (def.recoverable === 'file') {
    say('angel', '직접 살릴래요, 아니면 인프라팀에 백업 복구를 맡길까요?', 'accident-restore-file')
  }
  emit('accident.happened', { kind, target, weight: def.weight, count: before + 1 })
  return true
}

// ── Database ──

/** A transaction is open (or broken): its changes are not final yet, so nothing is judged. */
async function inTransaction(db: Db): Promise<boolean> {
  // A savepoint only works inside BEGIN … (it is released at once, so the transaction stays as it was).
  try {
    await db.query('SAVEPOINT accident_check')
    await db.query('RELEASE SAVEPOINT accident_check')
    return true
  } catch (e) {
    return !/transaction blocks/i.test(e instanceof Error ? e.message : String(e))
  }
}

async function tableExists(db: Db, name: string): Promise<boolean> {
  const [row] = await db.query<{ t: string | null }>('SELECT to_regclass($1)::text AS t', [name])
  return !!row?.t
}

const SNAPSHOT = `${BACKUP_SCHEMA}._snapshot`

/** Before SQL runs at work: remember each company table as it is (tables waiting for recovery keep their copy). */
export async function snapshotDb(ws: Workspace) {
  if (ws.practice) return
  const db = ws.db
  if (await inTransaction(db)) return
  await db.exec(
    `CREATE SCHEMA IF NOT EXISTS ${BACKUP_SCHEMA};
     CREATE TABLE IF NOT EXISTS ${SNAPSHOT} (tbl text PRIMARY KEY, rows json NOT NULL, n integer NOT NULL);`,
  )
  for (const t of PROTECTED_TABLES) {
    if (store.accidents.pendingDb.includes(t) || !(await tableExists(db, `public.${t}`))) continue
    await db.query(
      `INSERT INTO ${SNAPSHOT} (tbl, rows, n)
       SELECT $1, coalesce(json_agg(x), '[]'::json), count(*) FROM public.${t} x
       ON CONFLICT (tbl) DO UPDATE SET rows = excluded.rows, n = excluded.n`,
      [t],
    )
  }
}

/** Keep the last good copy where the player can see it: `backup.members` … */
async function keepBackup(db: Db, table: string) {
  const ddl = tableDdl(table)
  if (!ddl) return
  await db.exec(
    `DROP TABLE IF EXISTS ${BACKUP_SCHEMA}.${table};
     ${ddl.replace(`CREATE TABLE ${table} (`, `CREATE TABLE ${BACKUP_SCHEMA}.${table} (`)}
     INSERT INTO ${BACKUP_SCHEMA}.${table}
       SELECT * FROM json_populate_recordset(null::${BACKUP_SCHEMA}.${table}, (SELECT rows FROM ${SNAPSHOT} WHERE tbl = '${table}'));`,
  )
}

/** The table holds exactly the rows of its backup again. */
async function matchesBackup(db: Db, table: string): Promise<boolean> {
  try {
    if (!(await tableExists(db, `public.${table}`))) return false
    const [row] = await db.query<{ diff: number }>(
      `SELECT (SELECT count(*) FROM (SELECT * FROM public.${table} EXCEPT ALL SELECT * FROM ${BACKUP_SCHEMA}.${table}) a)
            + (SELECT count(*) FROM (SELECT * FROM ${BACKUP_SCHEMA}.${table} EXCEPT ALL SELECT * FROM public.${table}) b) AS diff`,
    )
    return Number(row?.diff) === 0
  } catch {
    return false
  }
}

/** What happened to one table since the snapshot, if it is an accident. */
async function judgeTable(db: Db, table: string, scope: string): Promise<AccidentKind | null> {
  const [snap] = await db.query<{ n: number }>(`SELECT n FROM ${SNAPSHOT} WHERE tbl = $1`, [table])
  if (!snap || snap.n < MIN_ROWS) return null
  if (!(await tableExists(db, `public.${table}`))) return 'db-drop'
  const [now] = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.${table}`)
  if (!now?.n) return 'db-wipe'
  if (changesTable(scope, table)) return null
  try {
    const [row] = await db.query<{ gone: number }>(
      `SELECT count(*)::int AS gone FROM (
         SELECT * FROM json_populate_recordset(null::public.${table}, (SELECT rows FROM ${SNAPSHOT} WHERE tbl = $1))
         EXCEPT ALL SELECT * FROM public.${table}) d`,
      [table],
    )
    return (row?.gone ?? 0) >= snap.n * MASS_SHARE ? 'db-mass-change' : null
  } catch {
    return null // the table's columns changed: not something to judge row by row
  }
}

/** After SQL runs at work: a company table dropped, emptied or rewritten wholesale is an accident. */
export async function checkDb(ws: Workspace) {
  if (ws.practice) return
  const db = ws.db
  if (await inTransaction(db)) return
  if (!(await tableExists(db, SNAPSHOT))) return
  const scope = scopeText()
  for (const table of PROTECTED_TABLES) {
    const pending = store.accidents.pendingDb
    if (pending.includes(table)) {
      if (await matchesBackup(db, table)) {
        pending.splice(pending.indexOf(table), 1)
        say('angel', `${table} 가 사고 전 그대로 돌아왔어요. 직접 되돌렸네요. 잘했어요.`)
      }
      continue
    }
    const kind = await judgeTable(db, table, scope)
    if (!kind) continue
    await keepBackup(db, table)
    pending.push(table)
    report(kind, table)
  }
}

/** The DBA team puts every broken table back from its backup (takes a while). */
export async function restoreDb(ws: Workspace = workspace()): Promise<string[]> {
  const db = ws.db
  const tables = [...store.accidents.pendingDb]
  if (!tables.length) return []
  // The restore needs the database to itself: an open transaction is ended first.
  if (await inTransaction(db)) await db.exec('ROLLBACK;').catch(() => {})
  for (const table of tables) {
    if (!(await tableExists(db, `${BACKUP_SCHEMA}.${table}`))) continue
    if (!(await tableExists(db, `public.${table}`))) await db.exec(tableDdl(table)!)
    await db.exec(`DELETE FROM public.${table}; INSERT INTO public.${table} SELECT * FROM ${BACKUP_SCHEMA}.${table};`)
    await db
      .query(`SELECT setval(pg_get_serial_sequence('public.${table}', 'id'), (SELECT max(id) FROM public.${table}))`)
      .catch(() => {})
  }
  store.accidents.pendingDb = []
  store.clock = Math.min(balance.lastMinute, store.clock + RESTORE_MINUTES.db)
  note('angel', `DBA 팀 복구 완료: ${tables.join(', ')} (1시간 30분 걸림)`)
  return tables
}

// ── Files and commits ──

const inRepo = (path: string) => `${REPO_DIR}/${path}`

async function filesAt(ws: Workspace, ref: string): Promise<string[]> {
  try {
    return await git.listFiles({ fs: ws.disk.fs, dir: REPO_DIR, ref })
  } catch {
    return []
  }
}

/** Company code (on main and on the checked-out commit) gone from the working tree, outside the work at hand. */
async function checkDeletedFiles(ws: Workspace) {
  const main = await filesAt(ws, 'main')
  if (!main.length) return
  const head = new Set(await filesAt(ws, 'HEAD'))
  const pending = store.accidents.pendingFiles
  for (const f of [...pending]) {
    if (await ws.disk.exists(inRepo(f))) {
      pending.splice(pending.indexOf(f), 1)
      if (!pending.length) say('angel', `${f} 살렸네요. 지우기 전엔 git status 로 한 번 확인해요.`)
    }
  }
  const scope = scopeText()
  const gone: string[] = []
  for (const f of main) {
    if (!head.has(f) || pending.includes(f) || scope.includes(f) || scope.includes(f.split('/').pop()!)) continue
    if (!(await ws.disk.exists(inRepo(f)))) gone.push(f)
  }
  if (!gone.length) return
  pending.push(...gone)
  report('file-delete', gone.length > 1 ? `${gone[0]} 외 ${gone.length - 1}개` : gone[0])
}

/** Lines in `oid` that its first parent did not have, per file. */
async function addedLines(ws: Workspace, oid: string, parent: string): Promise<{ path: string; line: string }[]> {
  const fs = ws.disk.fs
  const read = async (commit: string, filepath: string) => {
    try {
      const { oid: blob, blob: bytes } = await git.readBlob({ fs, dir: REPO_DIR, oid: commit, filepath })
      return { blob, text: new TextDecoder().decode(bytes) }
    } catch {
      return null
    }
  }
  const out: { path: string; line: string }[] = []
  for (const path of await filesAt(ws, oid)) {
    const now = await read(oid, path)
    const was = await read(parent, path)
    if (!now || now.blob === was?.blob) continue
    const old = new Set((was?.text ?? '').split('\n'))
    for (const line of now.text.split('\n')) if (!old.has(line)) out.push({ path, line })
  }
  return out
}

/** A new commit of the player's own: a secret in it, or a message that says nothing. */
async function checkNewCommit(ws: Workspace) {
  const fs = ws.disk.fs
  let oid: string
  try {
    oid = await git.resolveRef({ fs, dir: REPO_DIR, ref: 'HEAD' })
  } catch {
    return
  }
  if (oid === store.accidents.checkedCommit) return
  const { commit } = await git.readCommit({ fs, dir: REPO_DIR, oid })
  const name =
    ((await git.getConfig({ fs, dir: REPO_DIR, path: 'user.email' })) as string | undefined) || author().email
  // Coworkers' commits (a branch the player only checked out) are not the player's doing.
  if (commit.author.email !== name) return
  store.accidents.checkedCommit = oid
  const parent = commit.parent[0]
  if (parent) {
    const secret = (await addedLines(ws, oid, parent)).find((l) => SECRET_LINE.test(l.line))
    if (secret) report('secret-commit', secret.path)
  }
  const subject = commit.message.split('\n')[0].trim()
  if (MEANINGLESS_COMMIT.test(subject)) {
    store.accidents.badCommits++
    if (store.accidents.badCommits >= 2) report('bad-commit-msg', subject)
  }
}

/** After a terminal command at work. */
export async function checkDisk(ws: Workspace, input: string) {
  if (ws.practice || !(await ws.disk.exists(`${REPO_DIR}/.git`))) return
  try {
    await checkDeletedFiles(ws)
    if (/\bgit\s+(commit|merge|cherry-pick|revert)\b/.test(input)) await checkNewCommit(ws)
  } catch (e) {
    console.error('사고 확인 실패', e)
  }
}

/** The infra team puts deleted files back as they are in the last commit (takes a while). */
export async function restoreFiles(ws: Workspace = workspace()): Promise<string[]> {
  const fs = ws.disk.fs
  const files = [...store.accidents.pendingFiles]
  if (!files.length) return []
  for (const filepath of files) {
    if (await ws.disk.exists(inRepo(filepath))) continue
    for (const ref of ['HEAD', 'main']) {
      try {
        const oid = await git.resolveRef({ fs, dir: REPO_DIR, ref })
        const { blob } = await git.readBlob({ fs, dir: REPO_DIR, oid, filepath })
        const dir = inRepo(filepath).split('/').slice(0, -1).join('/')
        await ws.disk.mkdirp(dir)
        await ws.disk.writeText(inRepo(filepath), new TextDecoder().decode(blob))
        await git.add({ fs, dir: REPO_DIR, filepath })
        break
      } catch {
        // not in this commit: try the next
      }
    }
  }
  store.accidents.pendingFiles = []
  store.clock = Math.min(balance.lastMinute, store.clock + RESTORE_MINUTES.file)
  note('angel', `인프라팀 복구 완료: 파일 ${files.length}개 (1시간 걸림)`)
  await ws.afterChange()
  return files
}

// ── Rules ──

/** Install before the incident rules (they end the emergency when the player leaves). */
export function installAccidentRules() {
  on('push.rejected', ({ branch }) => {
    report('main-push', branch)
  })

  on('day.ended', () => {
    if (store.incident) report('left-incident', '장애', `left-incident:${store.incident.id}:${store.career.day}`)
  })

  on('mission.assigned', ({ missionId }) => {
    store.accidents.assignedDay[missionId] = store.career.day
  })

  on('day.started', ({ day }) => {
    const id = store.work.current
    if (!id || store.work.completed || store.work.done.some(Boolean)) return
    const since = store.accidents.assignedDay[id]
    if (since === undefined || day - since < 2) return
    report('ignored-task', missionById[id]?.title ?? id, `ignored-task:${id}`)
  })

  on('reply.sent', ({ promptId, index }) => {
    if (index !== 0) return
    if (promptId === 'accident-restore-db') void restoreDb()
    if (promptId === 'accident-restore-file') void restoreFiles()
  })
}
