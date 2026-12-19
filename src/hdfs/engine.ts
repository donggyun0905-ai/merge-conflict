import type { Disk } from '../terminal/fs'
import { globRegex, resolvePath } from '../terminal/io'

/**
 * A small HDFS (Hadoop 3.3): one NameNode and six DataNodes on two racks. Files keep their text (so
 * -cat works) and a size of one megabyte per character, so a CSV of a few hundred characters fills
 * several 128 MB blocks and a one-line log is a "small file". Each block has replicas on DataNodes,
 * placed like HDFS does (first node, then another rack, then a second node on that rack). A DataNode
 * that stops is noticed after 10m30s; then blocks that still have a copy are copied again elsewhere and
 * blocks whose only copies were there are missing. Trash, setrep, fsck and dfsadmin -report work
 * the way an engineer reads them. The terminal `hdfs` and the HDFS app both call `hdfs()`.
 */
export const HADOOP_VERSION = '3.3.6'
export const STATE_FILE = '/var/lib/mc/hdfs.json'
export const MB = 1024 * 1024
export const BLOCK = 128 * MB
export const DEFAULT_REP = 3
/** dfs.namenode.heartbeat.recheck-interval × 2 + 10 × heartbeat: when a silent DataNode is declared dead. */
export const DEAD_AFTER = 630_000
export const HDFS_HOME = '/user/intern'
export const TRASH = `${HDFS_HOME}/.Trash/Current`
/** NameNode heap per namespace object (file, directory or block): the usual rule of thumb. */
export const BYTES_PER_OBJECT = 150

export interface DataNode {
  name: string
  ip: string
  rack: string
  capacity: number
  /** When it stopped sending heartbeats (null: alive). */
  downAt: number | null
}

export interface Block {
  id: number
  len: number
  locs: string[]
}

export interface HFile {
  text: string
  rep: number
  mtime: number
  blocks: Block[]
}

export interface HdfsState {
  nextBlock: number
  dirs: string[]
  files: Record<string, HFile>
  nodes: DataNode[]
}

export const NODES: DataNode[] = [1, 2, 3, 4, 5, 6].map((i) => ({
  name: `dn${i}`,
  ip: `10.0.${i <= 3 ? 1 : 2}.${20 + i}`,
  rack: i <= 3 ? '/rack-a' : '/rack-b',
  capacity: 4 * 1024 ** 4,
  downAt: null,
}))

export function freshState(): HdfsState {
  return {
    nextBlock: 1073741825,
    dirs: ['/', '/user', HDFS_HOME, '/data', '/tmp'],
    files: {},
    nodes: NODES.map((n) => ({ ...n })),
  }
}

export async function readState(disk: Disk): Promise<HdfsState> {
  try {
    return JSON.parse(await disk.readText(STATE_FILE)) as HdfsState
  } catch {
    return freshState()
  }
}

export async function saveState(disk: Disk, s: HdfsState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

// ── paths ───────────────────────────────────────────────────────────────────────────

export function hpath(p: string) {
  const abs = p.startsWith('hdfs://') ? p.replace(/^hdfs:\/\/[^/]*/, '') || '/' : p
  const parts = (abs.startsWith('/') ? [] : HDFS_HOME.split('/').filter(Boolean)) as string[]
  for (const seg of abs.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return '/' + parts.join('/')
}

const parent = (p: string) => (p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/')
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const under = (p: string, dir: string) => (dir === '/' ? p !== '/' : p.startsWith(dir + '/'))
const isDir = (s: HdfsState, p: string) => s.dirs.includes(p)
const isFile = (s: HdfsState, p: string) => p in s.files

/** Children of a directory (names), sorted. */
function children(s: HdfsState, dir: string) {
  const names = new Set<string>()
  for (const p of [...s.dirs, ...Object.keys(s.files)]) if (p !== dir && parent(p) === dir) names.add(base(p))
  return [...names].sort()
}

/** A path with * or ? in any part: the existing paths it matches. Without, the path itself. */
export function globH(s: HdfsState, pattern: string): string[] {
  const abs = hpath(pattern)
  if (!/[*?[]/.test(abs)) return [abs]
  let paths = ['/']
  for (const part of abs.split('/').filter(Boolean)) {
    if (!/[*?[]/.test(part)) {
      paths = paths.map((p) => (p === '/' ? `/${part}` : `${p}/${part}`))
      continue
    }
    const re = globRegex(part)
    paths = paths.flatMap((p) =>
      isDir(s, p)
        ? children(s, p)
            .filter((n) => re.test(n) && !n.startsWith('.'))
            .map((n) => (p === '/' ? `/${n}` : `${p}/${n}`))
        : [],
    )
  }
  return paths.filter((p) => isDir(s, p) || isFile(s, p))
}

// ── blocks ──────────────────────────────────────────────────────────────────────────

export const fileSize = (f: HFile) => new TextEncoder().encode(f.text).length * MB

const live = (s: HdfsState, now: number) => s.nodes.filter((n) => n.downAt === null || n.downAt > now)
/** Nodes the NameNode has declared dead (silent for longer than DEAD_AFTER). */
const declaredDead = (s: HdfsState, now: number) =>
  new Set(s.nodes.filter((n) => n.downAt !== null && now - n.downAt >= DEAD_AFTER).map((n) => n.name))

function hash(n: number) {
  let h = n >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

/** Where `want` more copies of a block go, avoiding the nodes that hold it: rack-aware like HDFS. */
function place(s: HdfsState, id: number, have: string[], want: number, now: number): string[] {
  const alive = live(s, now).filter((n) => !have.includes(n.name))
  const out: string[] = []
  const pick = (from: DataNode[]) => {
    const c = from.filter((n) => !out.includes(n.name))
    if (!c.length) return
    out.push(c[hash(id + out.length * 7919) % c.length]!.name)
  }
  const rackOf = (name: string) => s.nodes.find((n) => n.name === name)!.rack
  for (let k = 0; k < want; k++) {
    const held = [...have, ...out]
    const racks = new Set(held.map(rackOf))
    if (!held.length) pick(alive)
    else if (racks.size === 1)
      pick(alive.filter((n) => !racks.has(n.rack)).length ? alive.filter((n) => !racks.has(n.rack)) : alive)
    else {
      // Third copy: another node on a rack that already has one (the remote rack, by HDFS's rule).
      const second = rackOf(held[held.length - 1]!)
      const same = alive.filter((n) => n.rack === second && !out.includes(n.name))
      pick(same.length ? same : alive)
    }
  }
  return out
}

function makeBlocks(s: HdfsState, text: string, rep: number, now: number): Block[] {
  const size = new TextEncoder().encode(text).length * MB
  const n = Math.max(1, Math.ceil(size / BLOCK))
  if (!size) return []
  return Array.from({ length: n }, (_, i) => {
    const id = s.nextBlock++
    const len = i < n - 1 ? BLOCK : size - BLOCK * (n - 1)
    return { id, len, locs: place(s, id, [], Math.min(rep, live(s, now).length), now) }
  })
}

/**
 * What the NameNode does on its own as time passes: once a DataNode is declared dead its replicas are
 * forgotten and blocks that still have a live copy are copied again up to their replication.
 */
export function heal(s: HdfsState, now: number) {
  const dead = declaredDead(s, now)
  for (const f of Object.values(s.files))
    for (const b of f.blocks) {
      const ok = b.locs.filter((l) => !dead.has(l))
      if (!dead.size || ok.length === b.locs.length) continue
      if (!ok.length) continue // missing: keep the old locations for the report
      b.locs = [...ok, ...place(s, b.id, ok, f.rep - ok.length, now)]
    }
}

export interface BlockHealth {
  path: string
  block: Block
  liveRepl: number
  missing: boolean
  under: boolean
}

/** Each block as fsck sees it (after `heal`). */
export function blockHealth(s: HdfsState, path: string, now: number): BlockHealth[] {
  const dead = declaredDead(s, now)
  const f = s.files[path]!
  return f.blocks.map((b) => {
    const liveRepl = b.locs.filter((l) => !dead.has(l)).length
    return { path, block: b, liveRepl, missing: liveRepl === 0, under: liveRepl > 0 && liveRepl < f.rep }
  })
}

export function filesUnder(s: HdfsState, p: string) {
  return Object.keys(s.files)
    .filter((f) => f === p || under(f, p))
    .sort()
}

// ── formatting ─────────────────────────────────────────────────────────────────────

export function hsize(bytes: number) {
  const units = ['', ' K', ' M', ' G', ' T', ' P']
  let n = bytes
  let u = 0
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024
    u++
  }
  if (!u) return String(n)
  return `${n >= 100 ? Math.round(n) : (Math.round(n * 10) / 10).toString()}${units[u]}`
}

const two = (n: number) => String(n).padStart(2, '0')
function stamp(t: number) {
  const d = new Date(t)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

function lsLine(s: HdfsState, p: string, human: boolean) {
  if (isDir(s, p)) return `drwxr-xr-x   - intern supergroup ${'0'.padStart(10)} 2026-03-02 09:00 ${p}`
  const f = s.files[p]!
  const size = human ? hsize(fileSize(f)) : String(fileSize(f))
  return `-rw-r--r--   ${f.rep} intern supergroup ${size.padStart(10)} ${stamp(f.mtime)} ${p}`
}

// ── the command ────────────────────────────────────────────────────────────────────

export interface HdfsOut {
  /** Normal output (goes into a pipe). */
  out: string
  /** Errors and notes (always to the screen). */
  err: string
  code: number
}

export const USAGE = `Usage: hdfs [--config confdir] COMMAND
  dfs          파일 시스템 명령: -ls -mkdir -put -get -cat -rm -du -setrep …
  fsck         파일 · 블록 상태 검사 (fsck <경로> -files -blocks -locations)
  dfsadmin     관리자 명령 (dfsadmin -report)
  version      버전`

const DFS_USAGE = `Usage: hadoop fs [generic options]
	[-cat <src> ...]
	[-count [-h] <path> ...]
	[-cp <src> ... <dst>]
	[-df [-h] [<path> ...]]
	[-du [-s] [-h] <path> ...]
	[-expunge]
	[-get <src> ... <localdst>]
	[-getmerge <src> <localdst>]
	[-head <file>]
	[-ls [-R] [-h] [<path> ...]]
	[-mkdir [-p] <path> ...]
	[-mv <src> ... <dst>]
	[-put [-f] <localsrc> ... <dst>]   (<localsrc> 가 - 이면 표준 입력)
	[-rm [-f] [-r|-R] [-skipTrash] <src> ...]
	[-rmdir <dir> ...]
	[-setrep [-R] [-w] <rep> <path> ...]
	[-stat <path> ...]
	[-tail <file>]
	[-test -[defz] <path>]
	[-touchz <path> ...]

Generic options:
	-D <property=value>   예: -D dfs.replication=2`

interface Ctx {
  disk: Disk
  s: HdfsState
  cwd: string
  now: number
  stdin: string | null
  out: string[]
  err: string[]
  code: number
  dirty: boolean
}

const noSuch = (p: string) => `\`${p}': No such file or directory`

function mkdirs(s: HdfsState, p: string) {
  const parts = p.split('/').filter(Boolean)
  let cur = ''
  for (const part of parts) {
    cur += '/' + part
    if (!s.dirs.includes(cur)) s.dirs.push(cur)
  }
}

function writeFile(c: Ctx, p: string, text: string, rep: number) {
  c.s.files[p] = { text, rep, mtime: c.now, blocks: makeBlocks(c.s, text, rep, c.now) }
  c.dirty = true
}

function removePath(s: HdfsState, p: string) {
  for (const f of filesUnder(s, p)) delete s.files[f]
  s.dirs = s.dirs.filter((d) => d !== p && !under(d, p))
}

/** Read a file whose blocks are all readable; otherwise an HDFS-style BlockMissingException. */
function readable(c: Ctx, p: string): string | null {
  const bad = blockHealth(c.s, p, c.now).find((h) => h.missing)
  if (!bad) return c.s.files[p]!.text
  c.err.push(
    `cat: Could not obtain block: BP-1847263-10.0.0.10-1709251200000:blk_${bad.block.id}_${bad.block.id - 1073740824} file=${p}\n` +
      `No live nodes contain current block. Block locations: ${bad.block.locs.map((l) => nodeAddr(c.s, l)).join(' ')} Dead nodes: ${bad.block.locs.map((l) => nodeAddr(c.s, l)).join(' ')}`,
  )
  c.code = 1
  return null
}

const nodeAddr = (s: HdfsState, name: string) => {
  const n = s.nodes.find((x) => x.name === name)!
  return `DatanodeInfoWithStorage[${n.ip}:9866,DS-${name},DISK]`
}

function dfs(c: Ctx, args: string[]) {
  const s = c.s
  let rep = DEFAULT_REP
  while (args[0] === '-D') {
    const [k, v] = (args[1] ?? '').split('=')
    if (k === 'dfs.replication') rep = Number(v)
    args = args.slice(2)
  }
  const [cmd, ...rest] = args
  const flags = new Set(rest.filter((a) => /^-[A-Za-z]+$/.test(a) && a !== '-'))
  const pos = rest.filter((a) => !flags.has(a))
  const fail = (msg: string) => {
    c.err.push(msg)
    c.code = 1
  }
  const expand = (ps: string[]) => {
    const out: string[] = []
    for (const p of ps) {
      const m = globH(s, p)
      if (!m.length || (!/[*?[]/.test(p) && !isDir(s, m[0]!) && !isFile(s, m[0]!))) {
        fail(`${cmd!.slice(1)}: ${noSuch(p)}`)
        continue
      }
      out.push(...m)
    }
    return out
  }

  switch (cmd) {
    case undefined:
    case '-help':
    case '-usage':
      c.out.push(DFS_USAGE)
      return
    case '-ls': {
      const human = flags.has('-h')
      const rec = flags.has('-R')
      for (const p of expand(pos.length ? pos : [HDFS_HOME])) {
        if (isFile(s, p)) {
          c.out.push(lsLine(s, p, human))
          continue
        }
        const items = rec
          ? [...s.dirs, ...Object.keys(s.files)]
              .filter((x) => under(x, p) && (p.includes('/.Trash') || !x.includes('/.Trash')))
              .sort()
          : children(s, p)
              .filter((n) => !n.startsWith('.'))
              .map((n) => (p === '/' ? `/${n}` : `${p}/${n}`))
        if (!rec) c.out.push(`Found ${items.length} items`)
        for (const x of items) c.out.push(lsLine(s, x, human))
      }
      return
    }
    case '-mkdir':
      for (const raw of pos) {
        const p = hpath(raw)
        if (isDir(s, p) || isFile(s, p)) {
          if (!flags.has('-p')) fail(`mkdir: \`${raw}': File exists`)
          continue
        }
        if (!flags.has('-p') && !isDir(s, parent(p))) {
          fail(`mkdir: \`${raw}': No such file or directory`)
          continue
        }
        mkdirs(s, p)
        c.dirty = true
      }
      return
    case '-touchz':
      for (const raw of pos) {
        const p = hpath(raw)
        if (!isDir(s, parent(p))) fail(`touchz: ${noSuch(raw)}`)
        else if (!isFile(s, p)) writeFile(c, p, '', rep)
      }
      return
    case '-put':
    case '-copyFromLocal': {
      if (pos.length < 2) return fail(`-put: Not enough arguments: expected 1 but got 0\n${DFS_USAGE.split('\n')[0]}`)
      const dst = hpath(pos[pos.length - 1]!)
      const srcs = pos.slice(0, -1)
      const many = srcs.length > 1
      if (many && !isDir(s, dst)) return fail(`put: \`${pos[pos.length - 1]}': Is not a directory`)
      return void putAll(c, srcs, dst, rep, flags.has('-f'))
    }
    case '-get':
    case '-copyToLocal':
    case '-getmerge':
      return // handled async in hdfs()
    case '-cat':
    case '-text':
      for (const p of expand(pos)) {
        if (isDir(s, p)) {
          fail(`cat: \`${p}': Is a directory`)
          continue
        }
        const t = readable(c, p)
        if (t !== null) c.out.push(t.replace(/\n$/, ''))
      }
      return
    case '-head':
    case '-tail':
      for (const p of expand(pos)) {
        const t = readable(c, p)
        if (t === null) continue
        // The first or last kilobyte, as hdfs does (here: about 10 lines).
        const lines = t.replace(/\n$/, '').split('\n')
        c.out.push((cmd === '-head' ? lines.slice(0, 10) : lines.slice(-10)).join('\n'))
      }
      return
    case '-rm':
    case '-rmdir': {
      const r = flags.has('-r') || flags.has('-R')
      for (const p of cmd === '-rm' && flags.has('-f') ? pos.flatMap((x) => globH(s, x)) : expand(pos)) {
        if (!isFile(s, p) && !isDir(s, p)) continue
        if (cmd === '-rmdir') {
          if (!isDir(s, p)) fail(`rmdir: \`${p}': Is not a directory`)
          else if (children(s, p).length) fail(`rmdir: \`${p}': Directory is not empty`)
          else removePath(s, p)
          c.dirty = true
          continue
        }
        if (isDir(s, p) && !r) {
          fail(`rm: \`${p}': Is a directory`)
          continue
        }
        if (p === '/' || p === HDFS_HOME) {
          fail(`rm: Cannot delete ${p}`)
          continue
        }
        if (!flags.has('-skipTrash') && !under(p, `${HDFS_HOME}/.Trash`)) {
          const to = TRASH + p
          mkdirs(s, parent(to))
          for (const f of filesUnder(s, p)) s.files[TRASH + f] = s.files[f]!
          for (const d of s.dirs.filter((d) => d === p || under(d, p))) mkdirs(s, TRASH + d)
          removePath(s, p)
          c.err.push(
            `INFO fs.TrashPolicyDefault: Moved: 'hdfs://namenode:8020${p}' to trash at: hdfs://namenode:8020${to}`,
          )
        } else {
          removePath(s, p)
          c.out.push(`Deleted ${p}`)
        }
        c.dirty = true
      }
      return
    }
    case '-expunge': {
      const n = Object.keys(s.files).filter((f) => under(f, `${HDFS_HOME}/.Trash`)).length
      removePath(s, `${HDFS_HOME}/.Trash`)
      c.err.push(`INFO fs.TrashPolicyDefault: Deleted trash checkpoint (${n} files)`)
      c.dirty = true
      return
    }
    case '-mv':
    case '-cp': {
      if (pos.length < 2) return fail(`${cmd}: Not enough arguments`)
      const dst = hpath(pos[pos.length - 1]!)
      const srcs = expand(pos.slice(0, -1))
      for (const src of srcs) {
        const to = isDir(s, dst) ? (dst === '/' ? `/${base(src)}` : `${dst}/${base(src)}`) : dst
        if (!isDir(s, parent(to))) {
          fail(`${cmd.slice(1)}: \`${parent(to)}': No such file or directory`)
          continue
        }
        if (isFile(s, to) || (isDir(s, to) && to !== dst)) {
          fail(`${cmd.slice(1)}: \`${to}': File exists`)
          continue
        }
        for (const f of filesUnder(s, src)) {
          const nf = to + f.slice(src.length)
          s.files[nf] =
            cmd === '-mv'
              ? s.files[f]!
              : { ...s.files[f]!, mtime: c.now, blocks: makeBlocks(s, s.files[f]!.text, s.files[f]!.rep, c.now) }
        }
        for (const d of s.dirs.filter((d) => d === src || under(d, src))) mkdirs(s, to + d.slice(src.length))
        if (cmd === '-mv') removePath(s, src)
        c.dirty = true
      }
      return
    }
    case '-du': {
      const human = flags.has('-h')
      const f = (n: number) => (human ? hsize(n) : String(n))
      for (const p of expand(pos.length ? pos : [HDFS_HOME])) {
        const items =
          flags.has('-s') || isFile(s, p) ? [p] : children(s, p).map((n) => (p === '/' ? `/${n}` : `${p}/${n}`))
        for (const it of items) {
          const fs = filesUnder(s, it).filter((x) => !x.includes('/.Trash/') || it.includes('/.Trash'))
          const size = fs.reduce((a, x) => a + fileSize(s.files[x]!), 0)
          const raw = fs.reduce((a, x) => a + fileSize(s.files[x]!) * s.files[x]!.rep, 0)
          c.out.push(`${f(size).padEnd(10)} ${f(raw).padEnd(10)} ${it}`)
        }
      }
      return
    }
    case '-count':
      for (const p of expand(pos.length ? pos : [HDFS_HOME])) {
        const dirs = s.dirs.filter((d) => d === p || under(d, p)).length
        const fs = filesUnder(s, p)
        const size = fs.reduce((a, x) => a + fileSize(s.files[x]!), 0)
        const n = (v: number) => (flags.has('-h') ? hsize(v) : String(v))
        c.out.push(`${String(dirs).padStart(12)} ${String(fs.length).padStart(12)} ${n(size).padStart(18)} ${p}`)
      }
      return
    case '-df': {
      const cap = s.nodes.length * NODES[0]!.capacity
      const used = Object.values(s.files).reduce((a, f) => a + fileSize(f) * f.rep, 0)
      const f = (n: number) => (flags.has('-h') ? hsize(n) : String(n))
      c.out.push(
        `Filesystem                 Size     Used  Available  Use%\nhdfs://namenode:8020 ${f(cap).padStart(10)} ${f(used).padStart(8)} ${f(cap - used).padStart(10)} ${Math.round((used / cap) * 100)}%`,
      )
      return
    }
    case '-setrep': {
      const n = Number(pos[0])
      if (!Number.isInteger(n) || n < 1) return fail(`setrep: Illegal replication, a positive integer expected`)
      for (const p of expand(pos.slice(1))) {
        for (const f of filesUnder(s, p)) {
          const file = s.files[f]!
          file.rep = n
          for (const b of file.blocks) {
            const dead = declaredDead(s, c.now)
            const ok = b.locs.filter((l) => !dead.has(l))
            if (!ok.length) continue
            b.locs = ok.length >= n ? ok.slice(0, n) : [...ok, ...place(s, b.id, ok, n - ok.length, c.now)]
          }
          c.out.push(`Replication ${n} set: ${f}`)
        }
        c.dirty = true
      }
      if (flags.has('-w')) c.out.push('Waiting for ' + pos.slice(1).join(' ') + ' ... done')
      return
    }
    case '-stat':
      for (const p of expand(pos)) {
        if (isDir(s, p)) c.out.push(`2026-03-02 00:00:00`)
        else {
          const f = s.files[p]!
          c.out.push(`${new Date(f.mtime).toISOString().slice(0, 19).replace('T', ' ')}`)
        }
      }
      return
    case '-test': {
      const p = hpath(pos[0] ?? '')
      const ok = flags.has('-d')
        ? isDir(s, p)
        : flags.has('-f')
          ? isFile(s, p)
          : flags.has('-z')
            ? isFile(s, p) && !s.files[p]!.text
            : isDir(s, p) || isFile(s, p)
      c.code = ok ? 0 : 1
      return
    }
    default:
      fail(`${cmd}: Unknown command\n${DFS_USAGE}`)
  }
}

function putAll(c: Ctx, srcs: string[], dst: string, rep: number, force: boolean) {
  // Local reads are async; queue them on the context and let hdfs() finish them.
  pending.push({ c, srcs, dst, rep, force })
}

let pending: { c: Ctx; srcs: string[]; dst: string; rep: number; force: boolean }[] = []

async function finishPuts(c: Ctx) {
  const mine = pending.filter((p) => p.c === c)
  pending = pending.filter((p) => p.c !== c)
  for (const { srcs, dst, rep, force } of mine) {
    for (const src of srcs) {
      let text: string
      let name: string
      if (src === '-') {
        text = c.stdin ?? ''
        name = ''
      } else {
        const local = resolvePath(src, c.cwd)
        if (!(await c.disk.exists(local))) {
          c.err.push(`put: \`${src}': No such file or directory`)
          c.code = 1
          continue
        }
        if (await c.disk.isDir(local)) {
          // A folder goes up whole (into dst/name when dst is a folder, else as dst), as hdfs does.
          const base = local.slice(local.lastIndexOf('/') + 1)
          const top = isDir(c.s, dst) ? (dst === '/' ? `/${base}` : `${dst}/${base}`) : dst
          if (!isDir(c.s, parent(top))) {
            c.err.push(`put: \`${parent(top)}': No such file or directory: \`hdfs://namenode:8020${parent(top)}'`)
            c.code = 1
            continue
          }
          if ((isDir(c.s, top) || isFile(c.s, top)) && !force) {
            c.err.push(`put: \`${top}': File exists`)
            c.code = 1
            continue
          }
          const walk = async (from: string, to: string) => {
            mkdirs(c.s, to)
            for (const name of (await c.disk.pfs.readdir(from)).sort()) {
              const f = `${from}/${name}`
              if (await c.disk.isDir(f)) await walk(f, `${to}/${name}`)
              else writeFile(c, `${to}/${name}`, await c.disk.readText(f), rep)
            }
          }
          await walk(local, top)
          c.dirty = true
          continue
        }
        text = await c.disk.readText(local)
        name = local.slice(local.lastIndexOf('/') + 1)
      }
      const to = isDir(c.s, dst) && name ? (dst === '/' ? `/${name}` : `${dst}/${name}`) : dst
      if (isDir(c.s, to)) {
        c.err.push(`put: \`${to}': Is a directory`)
        c.code = 1
        continue
      }
      if (!isDir(c.s, parent(to))) {
        c.err.push(`put: \`${parent(to)}': No such file or directory: \`hdfs://namenode:8020${parent(to)}'`)
        c.code = 1
        continue
      }
      if (isFile(c.s, to) && !force) {
        c.err.push(`put: \`${to}': File exists`)
        c.code = 1
        continue
      }
      writeFile(c, to, text, rep)
    }
  }
}

async function getLocal(c: Ctx, cmd: string, pos: string[]) {
  const s = c.s
  if (pos.length < 2) {
    c.err.push(`${cmd}: Not enough arguments`)
    c.code = 1
    return
  }
  const local = resolvePath(pos[pos.length - 1]!, c.cwd)
  if (cmd === '-getmerge') {
    const src = hpath(pos[0]!)
    const files = isDir(s, src)
      ? children(s, src)
          .map((n) => (src === '/' ? `/${n}` : `${src}/${n}`))
          .filter((p) => isFile(s, p))
      : globH(s, pos[0]!).filter((p) => isFile(s, p))
    if (!files.length) {
      c.err.push(`getmerge: ${noSuch(pos[0]!)}`)
      c.code = 1
      return
    }
    let text = ''
    for (const f of files) {
      const t = readable(c, f)
      if (t === null) return
      text += t.endsWith('\n') || !t ? t : t + '\n'
    }
    await c.disk.writeText(local, text)
    return
  }
  for (const p of pos.slice(0, -1).flatMap((x) => globH(s, x))) {
    if (isDir(s, p)) {
      // A folder comes down whole: into local/name when local is a folder, else as local.
      const top = (await c.disk.isDir(local)) ? `${local}/${base(p)}` : local
      if ((await c.disk.exists(top)) && !pos.includes('-f')) {
        c.err.push(`get: \`${top}': File exists`)
        c.code = 1
        continue
      }
      await c.disk.mkdirp(top)
      for (const d of s.dirs.filter((x) => under(x, p))) await c.disk.mkdirp(top + d.slice(p.length))
      for (const f of Object.keys(s.files).filter((x) => under(x, p))) {
        const t = readable(c, f)
        if (t !== null) await c.disk.writeText(top + f.slice(p.length), t)
      }
      continue
    }
    if (!isFile(s, p)) {
      c.err.push(`get: ${noSuch(p)}`)
      c.code = 1
      continue
    }
    const t = readable(c, p)
    if (t === null) continue
    const to = (await c.disk.isDir(local)) ? `${local}/${base(p)}` : local
    if ((await c.disk.exists(to)) && !pos.includes('-f')) {
      c.err.push(`get: \`${to}': File exists`)
      c.code = 1
      continue
    }
    await c.disk.writeText(to, t)
  }
}

// ── fsck and dfsadmin ─────────────────────────────────────────────────────────────

export interface FsckSummary {
  status: 'HEALTHY' | 'CORRUPT'
  files: number
  dirs: number
  blocks: number
  missing: number
  under: number
  corruptFiles: string[]
  lowRep: string[]
}

export function fsckSummary(s: HdfsState, path: string, now: number): FsckSummary {
  const files = filesUnder(s, path).filter((f) => !f.includes('/.Trash/'))
  const health = files.flatMap((f) => blockHealth(s, f, now))
  const corruptFiles = files.filter((f) => blockHealth(s, f, now).some((h) => h.missing))
  return {
    status: corruptFiles.length ? 'CORRUPT' : 'HEALTHY',
    files: files.length,
    dirs: s.dirs.filter((d) => d === path || under(d, path)).length,
    blocks: health.length,
    missing: health.filter((h) => h.missing).length,
    under: health.filter((h) => h.under).length,
    corruptFiles,
    lowRep: files.filter((f) => s.files[f]!.rep < DEFAULT_REP),
  }
}

function fsck(c: Ctx, args: string[]) {
  const s = c.s
  const flags = new Set(args.filter((a) => a.startsWith('-')))
  const raw = args.find((a) => !a.startsWith('-')) ?? '/'
  const path = hpath(raw)
  if (!isDir(s, path) && !isFile(s, path)) {
    c.out.push(
      `FSCK started by intern (auth:SIMPLE) from /10.0.0.15 for path ${path}\nFSCK ended\n\nPath '${path}' does not exist`,
    )
    c.code = 1
    return
  }
  if (flags.has('-delete')) {
    for (const f of fsckSummary(s, path, c.now).corruptFiles) delete s.files[f]
    c.dirty = true
  }
  const sum = fsckSummary(s, path, c.now)
  const L = [
    `Connecting to namenode via http://namenode:9870/fsck?ugi=intern&path=${encodeURIComponent(path)}`,
    `FSCK started by intern (auth:SIMPLE) from /10.0.0.15 for path ${path}`,
  ]
  const showFiles = flags.has('-files')
  const dead = declaredDead(s, c.now)
  for (const f of filesUnder(s, path).filter((x) => !x.includes('/.Trash/'))) {
    const hs = blockHealth(s, f, c.now)
    const file = s.files[f]!
    const bad = hs.filter((h) => h.missing)
    if (showFiles) {
      L.push(
        `${f} ${fileSize(file)} bytes, replicated: replication=${file.rep}, ${hs.length} block(s):  ${bad.length ? 'MISSING ' + bad.length + ' blocks' : hs.some((h) => h.under) ? 'Under replicated' : 'OK'}`,
      )
      if (flags.has('-blocks'))
        hs.forEach((h, i) => {
          const locs = flags.has('-locations')
            ? ' [' +
              h.block.locs
                .filter((l) => h.missing || !dead.has(l))
                .map((l) => nodeAddr(s, l))
                .join(', ') +
              ']'
            : ''
          L.push(
            `${i}. BP-1847263-10.0.0.10-1709251200000:blk_${h.block.id}_${h.block.id - 1073740824} len=${h.block.len} ${h.missing ? 'MISSING!' : `Live_repl=${h.liveRepl}`}${locs}`,
          )
        })
      if (flags.has('-blocks')) L.push('')
    } else if (bad.length) {
      for (const h of bad) L.push(`${f}: CORRUPT blockpool BP-1847263-10.0.0.10-1709251200000 block blk_${h.block.id}`)
      L.push(`${f}: MISSING ${bad.length} blocks of total size ${bad.reduce((a, h) => a + h.block.len, 0)} B.`)
    } else if (hs.some((h) => h.under))
      L.push(
        `${f}:  Under replicated. Target Replicas is ${file.rep} but found ${Math.min(...hs.map((h) => h.liveRepl))} live replica(s).`,
      )
  }
  const avg = sum.blocks
    ? filesUnder(s, path)
        .filter((x) => !x.includes('/.Trash/'))
        .flatMap((f) => blockHealth(s, f, c.now))
        .reduce((a, h) => a + h.liveRepl, 0) / sum.blocks
    : 0
  const liveNodes = s.nodes.filter((n) => !dead.has(n.name)).length
  L.push(
    '',
    `Status: ${sum.status}`,
    ` Number of data-nodes:\t${liveNodes}`,
    ` Number of racks:\t\t2`,
    ` Total dirs:\t\t\t${sum.dirs}`,
    ` Total files:\t${sum.files}`,
    ` Total blocks (validated):\t${sum.blocks}`,
  )
  if (sum.missing)
    L.push(
      '  ********************************',
      `  UNDER MIN REPL'D BLOCKS:\t${sum.missing}`,
      `  CORRUPT FILES:\t${sum.corruptFiles.length}`,
      `  MISSING BLOCKS:\t${sum.missing}`,
      '  ********************************',
    )
  L.push(
    ` Under-replicated blocks:\t${sum.under}`,
    ` Default replication factor:\t${DEFAULT_REP}`,
    ` Average block replication:\t${avg.toFixed(1)}`,
    ` Missing blocks:\t\t${sum.missing}`,
    `FSCK ended at ${new Date(c.now).toUTCString()}`,
    '',
    `The filesystem under path '${path}' is ${sum.status}`,
  )
  c.out.push(L.join('\n'))
  if (sum.status === 'CORRUPT') c.code = 1
}

function report(c: Ctx) {
  const s = c.s
  const dead = declaredDead(s, c.now)
  const used = (name: string) =>
    Object.values(s.files).reduce(
      (a, f) => a + f.blocks.filter((b) => b.locs.includes(name)).reduce((x, b) => x + b.len, 0),
      0,
    )
  const cap = NODES[0]!.capacity
  const all = filesUnder(s, '/')
  const health = all.flatMap((f) => blockHealth(s, f, c.now))
  const liveN = s.nodes.filter((n) => !dead.has(n.name))
  const deadN = s.nodes.filter((n) => dead.has(n.name))
  const totalUsed = liveN.reduce((a, n) => a + used(n.name), 0)
  const L = [
    `Configured Capacity: ${cap * liveN.length} (${hsize(cap * liveN.length)})`,
    `DFS Used: ${totalUsed} (${hsize(totalUsed)})`,
    `Under replicated blocks: ${health.filter((h) => h.under).length}`,
    `Missing blocks: ${health.filter((h) => h.missing).length}`,
    `Namespace objects: ${all.length + s.dirs.length + health.length} (files + directories + blocks, NameNode heap about ${hsize((all.length + s.dirs.length + health.length) * BYTES_PER_OBJECT)})`,
    '',
    '-------------------------------------------------',
    `Live datanodes (${liveN.length}):`,
    '',
  ]
  const node = (n: DataNode, state: string) => {
    const u = used(n.name)
    const last = n.downAt !== null && n.downAt <= c.now ? Math.round((c.now - n.downAt) / 1000) : 1
    L.push(
      `Name: ${n.ip}:9866 (${n.name})`,
      `Rack: ${n.rack}`,
      `Decommission Status : ${state}`,
      `Configured Capacity: ${cap} (${hsize(cap)})`,
      `DFS Used: ${u} (${hsize(u)})`,
      `Last contact: ${last} seconds ago`,
      '',
    )
  }
  for (const n of liveN) node(n, 'Normal')
  L.push(`Dead datanodes (${deadN.length}):`, '')
  for (const n of deadN) node(n, 'Normal')
  c.out.push(L.join('\n'))
}

// ── entry ──────────────────────────────────────────────────────────────────────────

/** `hdfs …` (or `hadoop fs …`) against the disk. */
export async function hdfs(
  disk: Disk,
  args: string[],
  cwd: string,
  now = Date.now(),
  stdin: string | null = null,
): Promise<HdfsOut> {
  const s = await readState(disk)
  const c: Ctx = { disk, s, cwd, now, stdin, out: [], err: [], code: 0, dirty: false }
  const before = JSON.stringify(s.files)
  heal(s, now)
  if (JSON.stringify(s.files) !== before) c.dirty = true
  const [sub, ...rest] = args
  switch (sub) {
    case 'dfs':
    case 'fs': {
      dfs(c, rest)
      await finishPuts(c)
      const op = rest.find((a) => a.startsWith('-') && a !== '-D' && !a.includes('='))
      if (op === '-get' || op === '-copyToLocal' || op === '-getmerge') {
        const pos = rest.slice(rest.indexOf(op) + 1).filter((a) => !/^-[a-z]$/.test(a))
        await getLocal(c, op, pos)
      }
      break
    }
    case 'fsck':
      fsck(c, rest)
      break
    case 'dfsadmin':
      if (rest[0] === '-report') report(c)
      else if (rest[0] === '-safemode') c.out.push('Safe mode is OFF')
      else {
        c.err.push('Usage: hdfs dfsadmin [-report] [-safemode get]')
        c.code = 1
      }
      break
    case 'version':
      c.out.push(`Hadoop ${HADOOP_VERSION}\n(게임 안 연습용 HDFS: NameNode 1대 · DataNode 6대, 글자 1개 = 1MB)`)
      break
    default:
      c.out.push(USAGE)
      c.code = sub ? 1 : 0
  }
  if (c.dirty) await saveState(disk, s)
  return { out: c.out.join('\n'), err: c.err.join('\n'), code: c.code }
}

/** For setups: put text straight into HDFS (mkdir -p included). */
export function seedFile(s: HdfsState, path: string, text: string, rep: number, now: number) {
  mkdirs(s, parent(path))
  s.files[path] = { text, rep, mtime: now, blocks: makeBlocks(s, text, rep, now) }
}

export { mkdirs as seedDirs, removePath }
