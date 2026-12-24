import git from 'isomorphic-git'
import { withKafka } from '../../kafka/engine'
import { withMongo } from '../../mongo/shell'
import { formatReply, withRedis } from '../../redis/cli'
import { MONGO_DB } from '../daily/data'
import { answerIs, readOr } from '../daily/types'
import type { DailyCtx, DailyProblem, DailyTemplate } from '../daily/types'
import type { BankCheck, BankCommit, BankProblem, BankSetup } from './types'

/** Carries out a bank problem's declarative setup and checks on a workspace. */
const AUTHOR = { name: '최유나', email: 'yuna@commute.dev' }

/** HEAD's reflog as it would be had the overwritten commits been made on main and then reset away. */
function reflogOf(commits: BankCommit[], oids: string[], overwritten: string): string {
  const lines: string[] = []
  let head = '0'.repeat(40)
  let base = head
  const move = (to: string, message: string) => {
    lines.push(
      `${head} ${to} ${AUTHOR.name} <${AUTHOR.email}> ${1772150400 + (lines.length + 1) * 60} +0900\t${message}\n`,
    )
    head = to
  }
  commits.forEach((commit, i) => {
    const lost = commit.branch === overwritten
    if (!lost && head !== base) move(base, `reset: moving to ${base.slice(0, 7)}`)
    move(oids[i]!, `commit: ${commit.message}`)
    if (!lost) base = head
  })
  return lines.join('')
}

async function setupGit(c: DailyCtx, g: Extract<BankSetup, { git: unknown }>['git']) {
  const fs = c.ws.disk.fs
  const dir = c.dir
  await git.init({ fs, dir, defaultBranch: 'main' })
  let tick = 0
  const oids: string[] = []
  for (const commit of g.commits) {
    if (commit.branch) {
      const branches = await git.listBranches({ fs, dir }).catch(() => [] as string[])
      const head = await git.resolveRef({ fs, dir, ref: 'HEAD' }).catch(() => null)
      if (!branches.includes(commit.branch) && head) await git.branch({ fs, dir, ref: commit.branch })
      if (head) await git.checkout({ fs, dir, ref: commit.branch })
      else
        await git.writeRef({ fs, dir, ref: 'HEAD', value: `refs/heads/${commit.branch}`, symbolic: true, force: true })
    }
    for (const [path, text] of Object.entries(commit.files)) {
      const full = `${dir}/${path}`
      await c.ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
      await c.ws.disk.writeText(full, text)
      await git.add({ fs, dir, filepath: path })
    }
    oids.push(
      await git.commit({
        fs,
        dir,
        message: commit.message,
        author: { ...AUTHOR, timestamp: 1772150400 + ++tick * 60, timezoneOffset: -540 },
      }),
    )
  }
  if (g.overwritten) {
    await git.deleteBranch({ fs, dir, ref: g.overwritten })
    await c.ws.disk.mkdirp(`${dir}/.git/logs`)
    await c.ws.disk.writeText(`${dir}/.git/logs/HEAD`, reflogOf(g.commits, oids, g.overwritten))
  }
  for (const [tag, i] of Object.entries(g.tags ?? {})) await git.tag({ fs, dir, ref: tag, object: oids[i] })
  if (g.checkout) await git.checkout({ fs, dir, ref: g.checkout })
  for (const [path, text] of Object.entries(g.dirty ?? {})) await c.ws.disk.writeText(`${dir}/${path}`, text)
}

export async function runSetup(c: DailyCtx, s: BankSetup) {
  if ('git' in s) return setupGit(c, s.git)
  if ('sql' in s) return void (await c.ws.db.exec(s.sql))
  if ('redis' in s)
    return withRedis(c.ws.disk, (r) => {
      for (const cmd of s.redis) r.run(cmd)
    })
  if ('prepare' in s) return s.prepare(c.ws.disk, c.dir)
  if ('mongo' in s) return withMongo(c.ws.disk, (m) => m.seed(c.mongoDb ?? MONGO_DB, s.mongo.coll, s.mongo.docs))
  return withKafka(c.ws.disk, (k) => {
    const { topic, partitions, records, configs, groups } = s.kafka
    k.createTopic(topic, partitions, 3, configs)
    if (records?.length) k.produce(topic, records)
    for (const g of groups ?? [])
      k.applyReset(
        g.id,
        g.offsets.map((offset, partition) => ({ topic, partition, offset })),
      )
  })
}

const text = (v: unknown): string | null =>
  v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v)

async function fileAt(c: DailyCtx, ref: string, filepath: string): Promise<string | null> {
  const fs = c.ws.disk.fs
  try {
    const oid = await git.resolveRef({ fs, dir: c.dir, ref })
    const { blob } = await git.readBlob({ fs, dir: c.dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

/**
 * Same lines, apart from spaces at the ends and blank lines. Indentation counts only where it
 * means something (YAML, Python); elsewhere a hand fix in the editor may indent its own way.
 */
function sameCode(file: string, a: string, b: string) {
  const keepIndent = /\.(ya?ml|py)$/.test(file)
  const lines = (t: string) =>
    t
      .split('\n')
      .map((l) => (keepIndent ? l.trimEnd() : l.trim()))
      .filter((l) => l.trim())
      .join('\n')
  return lines(a) === lines(b)
}

/** The text has the part in it. Spaces are the player's own: `확인:내용` counts for `확인: `. */
const mentions = (text: string, part: string) =>
  text.includes(part) || text.replace(/\s+/g, '').includes(part.replace(/\s+/g, ''))

/** The same cells; a number is its value, so 2079000.00 (numeric) is 2079000 (int). */
function sameCells(a: (string | null)[][], b: (string | null)[][]) {
  const plain = (v: string | null) => (v !== null && /^-?\d+\.\d*0$/.test(v) ? v.replace(/\.?0*$/, '') : v)
  const flat = (rows: (string | null)[][]) => JSON.stringify(rows.map((r) => r.map(plain)))
  return flat(a) === flat(b)
}

async function holds(c: DailyCtx, k: BankCheck): Promise<boolean> {
  if ('answer' in k) return answerIs(c, k.answer, k.file)
  if ('lines' in k) {
    const got = await readOr(c, k.lines.file)
    if (got === null) return false
    // `grep -rl x .` writes ./dir/file: the same file as dir/file.
    const have = got
      .split('\n')
      .map((l) => l.trim().replace(/\s+/g, ' ').replace(/^\.\//, ''))
      .filter(Boolean)
      .sort()
    return JSON.stringify(have) === JSON.stringify([...k.lines.equals].sort())
  }
  if ('file' in k) {
    const got = await readOr(c, k.file)
    if (k.missing) return got === null && !(await c.ws.disk.exists(`${c.dir}/${k.file}`))
    if (got === null) return false
    if (k.equals !== undefined && got !== k.equals) return false
    if (k.contains !== undefined && !mentions(got, k.contains)) return false
    return true
  }
  if ('sql' in k) {
    let rows: Record<string, unknown>[]
    try {
      rows = await c.ws.db.query(k.sql)
    } catch {
      return false
    }
    return sameCells(
      rows.map((r) => Object.values(r).map(text)),
      k.rows,
    )
  }
  if ('sqlSame' in k) {
    try {
      const a = (await c.ws.db.query(k.sqlSame.sql)).map((r) => Object.values(r).map(text))
      const b = (await c.ws.db.query(k.sqlSame.expected)).map((r) => Object.values(r).map(text))
      return sameCells(a, b)
    } catch {
      return false
    }
  }
  if ('git' in k) {
    // A file fixed by hand in the editor: indentation and blank lines are the player's own.
    const got = await fileAt(c, k.git.ref, k.git.file)
    if (got === null || k.git.equals === null) return got === k.git.equals
    return sameCode(k.git.file, got, k.git.equals)
  }
  if ('gitFile' in k) {
    const got = await fileAt(c, k.gitFile.ref, k.gitFile.file)
    return got !== null && k.gitFile.contains.every((t) => mentions(got, t))
  }
  if ('gitSame' in k) {
    const got = await fileAt(c, k.gitSame.ref, k.gitSame.file)
    return got !== null && got === (await readOr(c, k.gitSame.file))
  }
  if ('gitRef' in k) {
    const fs = c.ws.disk.fs
    const q = k.gitRef
    const oid = await git.resolveRef({ fs, dir: c.dir, ref: q.ref }).catch(() => null)
    if (q.absent) return !oid
    if (!oid) return false
    const log = await git.log({ fs, dir: c.dir, ref: oid }).catch(() => [])
    const has = (m: string) => log.some((e) => e.commit.message.trim().startsWith(m))
    if (q.contains && !has(q.contains)) return false
    if (q.lacks && has(q.lacks)) return false
    if (q.commits !== undefined && log.length !== q.commits) return false
    return true
  }
  if ('redis' in k) {
    const q = k.redis
    return withRedis(c.ws.disk, (r) => {
      const v = r.run(['GET', q.key])
      const exists = v.t !== 'nil'
      if (q.exists !== undefined && exists !== q.exists) return false
      if (q.value !== undefined && !(v.t === 'bulk' && v.v === q.value)) return false
      const t = r.run(['TTL', q.key])
      const ttl = t.t === 'int' ? Number(t.v) : -2
      if (q.ttlMax !== undefined && !(ttl > 0 && ttl <= q.ttlMax)) return false
      if (q.persist && ttl !== -1) return false
      return true
    })
  }
  if ('redisCmd' in k)
    return withRedis(c.ws.disk, (r) => formatReply(r.run(k.redisCmd.cmd), true).join('\n') === k.redisCmd.reply)
  if ('mongo' in k)
    return withMongo(
      c.ws.disk,
      (m) => m.findDocs(c.mongoDb ?? MONGO_DB, k.mongo.coll, { filter: k.mongo.filter }).length === k.mongo.count,
    )
  if ('mongoIndex' in k)
    return withMongo(c.ws.disk, (m) =>
      m
        .indexes(c.mongoDb ?? MONGO_DB, k.mongoIndex.coll)
        .some(
          (i) =>
            i.key.map(([f]) => f).join(',') === k.mongoIndex.fields.join(',') && (!k.mongoIndex.unique || !!i.unique),
        ),
    )
  if ('kafka' in k) {
    const q = k.kafka
    return withKafka(c.ws.disk, (kf) => {
      const there = kf.topicNames(false).includes(q.topic)
      if (q.absent) return !there
      if (!there) return false
      if (q.partitions !== undefined && kf.topic(q.topic).parts.length !== q.partitions) return false
      if (q.config !== undefined && kf.config(q.topic, q.config) !== q.value) return false
      if (
        q.contains !== undefined &&
        !kf.topic(q.topic).parts.some((p) => p.recs.some((r) => r.v.includes(q.contains!)))
      )
        return false
      return true
    })
  }
  if ('state' in k) return k.state(c.ws, c.dir)
  if ('kafkaGroup' in k) {
    const q = k.kafkaGroup
    return withKafka(c.ws.disk, (kf) => {
      const g = kf.d.groups[q.group]
      if (q.absent || !g) return !!q.absent && !g
      return (q.offsets ?? []).every((o, p) => g.offsets[`${q.topic}:${p}`] === o)
    })
  }
  const script = `${c.dir}/${k.pythonPass}`
  return c.ws.pythonRuns.some((r) => r.script === script && r.exitCode === 0)
}

/** Every check holds. A Python test that must pass also must not have been changed from `files`. */
export async function passes(c: DailyCtx, checks: BankCheck[], files?: Record<string, string>): Promise<boolean> {
  for (const k of checks)
    if (
      'pythonPass' in k &&
      files?.[k.pythonPass] !== undefined &&
      (await readOr(c, k.pythonPass)) !== files[k.pythonPass]
    )
      return false
  for (const k of checks) if (!(await holds(c, k))) return false
  return true
}

export function bankProblem(p: BankProblem): DailyProblem {
  return {
    text: p.text,
    hint: p.hint,
    files: p.files,
    async setup(c) {
      for (const s of p.setup ?? []) await runSetup(c, s)
    },
    check: (c) => passes(c, p.check, p.files),
    solve: p.solve,
  }
}

/** A bank problem as a template (always the same problem, whatever the seed). */
export function bankTemplate(p: BankProblem): DailyTemplate {
  const made = bankProblem(p)
  return {
    id: p.id,
    stack: p.stack,
    level: p.level,
    title: p.title,
    dir: p.id,
    make: () => made,
    bank: true,
    chapter: p.chapter,
  }
}
