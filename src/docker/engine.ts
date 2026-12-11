import { runPython } from '../python/runner'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'

/**
 * A small Docker for the work PC: images built from a real Dockerfile (layers, build cache,
 * .dockerignore), containers that really run the image's Python program in the browser's Python
 * (with ENV, -e and -v), a company registry to push to. The terminal (`docker …`) and the Docker
 * app both call `docker()` below, so they always agree. State lives in one JSON file on the disk.
 *
 * Simplifications: containers run to the end at once (batch jobs, no servers or ports), only the
 * company mirror's base images and Python packages exist (the work PC has no internet), sizes are
 * file sizes × SCALE like `ls -l`, and a container's own folders must be top-level (/app, /data).
 */
export const DOCKER_VERSION = '27.4.1'
export const STATE_FILE = '/var/lib/docker/mc-state.json'
export const REGISTRY = 'registry.corp.local'
const SCALE = 1000

/** Base images on the company mirror (already pulled on the work PC). */
export const BASES: Record<string, { size: number; pip: boolean; id: string }> = {
  'python:3.12': { size: 1_020_000_000, pip: true, id: '9c1f0e2a7b44' },
  'python:3.12-slim': { size: 125_000_000, pip: true, id: '4e8d2b6c1a90' },
  'ubuntu:24.04': { size: 78_100_000, pip: false, id: 'b1d22a8f0c37' },
}

/** Packages on the company PyPI mirror, with the size they add to an image. */
export const PACKAGES: Record<string, number> = {
  requests: 4_200_000,
  'python-dateutil': 1_100_000,
  pyyaml: 2_300_000,
  psycopg2: 6_800_000,
  'psycopg2-binary': 9_100_000,
  numpy: 36_000_000,
  pandas: 72_000_000,
  pyarrow: 120_000_000,
  boto3: 86_000_000,
  sqlalchemy: 10_500_000,
  pytest: 3_400_000,
}

export interface Layer {
  key: string
  createdBy: string
  size: number
  created: number
}

export interface Image {
  id: string
  tags: string[]
  created: number
  layers: Layer[]
  workdir: string
  env: Record<string, string>
  cmd: string[]
  /** The image's own files: container path → text. */
  files: Record<string, string>
  packages: string[]
}

export interface Container {
  id: string
  name: string
  image: string
  imageId: string
  cmd: string[]
  env: Record<string, string>
  volumes: [string, string][]
  created: number
  finished: number
  exitCode: number
  logs: string
}

export interface DockerState {
  images: Image[]
  containers: Container[]
  /** Layer keys built before: the build cache. */
  cache: string[]
  /** `registry.corp.local/…:tag` → image id. */
  registry: Record<string, string>
  seq: number
  /** Every run, also --rm ones (for missions): newest last, at most 60. */
  runs: RunRecord[]
}

export interface RunRecord {
  image: string
  imageId: string
  exitCode: number
  env: Record<string, string>
  volumes: [string, string][]
  at: number
}

export interface DockerOut {
  out: string
  code: number
}

const empty = (): DockerState => ({ images: [], containers: [], cache: [], registry: {}, seq: 0, runs: [] })

export async function readState(disk: Disk): Promise<DockerState> {
  if (!(await disk.exists(STATE_FILE))) return empty()
  try {
    return { ...empty(), ...(JSON.parse(await disk.readText(STATE_FILE)) as DockerState) }
  } catch {
    return empty()
  }
}

async function save(disk: Disk, s: DockerState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

/** FNV-1a, as 12 or 64 hex characters (ids look like Docker's). */
export function hex(text: string, len = 12): string {
  let out = ''
  let seed = 0
  while (out.length < len) {
    let h = 0x811c9dc5 ^ seed
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
    out += (h >>> 0).toString(16).padStart(8, '0')
    seed++
  }
  return out.slice(0, len)
}

/** "edu" → "edu:latest", "registry.corp.local/data/x" → "…/x:latest". */
export function normRef(ref: string): string {
  const slash = ref.lastIndexOf('/')
  return ref.slice(slash + 1).includes(':') ? ref : `${ref}:latest`
}

export function sizeText(bytes: number): string {
  if (bytes < 1000) return `${Math.round(bytes)}B`
  const units = ['kB', 'MB', 'GB']
  let n = bytes / 1000
  let u = 0
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000
    u++
  }
  return `${n < 10 ? n.toFixed(2).replace(/\.?0+$/, '') : n < 100 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)}${units[u]}`
}

export function ago(then: number, now: number): string {
  const s = Math.max(0, Math.round((now - then) / 1000))
  if (s < 60) return s <= 1 ? 'Less than a second ago' : `${s} seconds ago`
  const m = Math.round(s / 60)
  if (m < 60) return m === 1 ? 'About a minute ago' : `${m} minutes ago`
  const h = Math.round(m / 60)
  if (h < 48) return h === 1 ? 'About an hour ago' : `${h} hours ago`
  return `${Math.round(h / 24)} days ago`
}

export const imageSize = (img: Image) => img.layers.reduce((n, l) => n + l.size, 0)

export function findImage(s: DockerState, ref: string): Image | undefined {
  const r = normRef(ref)
  return (
    s.images.find((i) => i.tags.includes(r)) ??
    (ref.length >= 4 ? s.images.find((i) => i.id.startsWith(ref)) : undefined)
  )
}

export function findContainer(s: DockerState, ref: string): Container | undefined {
  return (
    s.containers.find((c) => c.name === ref) ??
    (ref.length >= 3 ? s.containers.find((c) => c.id.startsWith(ref)) : undefined)
  )
}

/** The base images are there from the start (pulled from the mirror when the PC was set up). */
function withBases(s: DockerState) {
  for (const [ref, b] of Object.entries(BASES)) {
    if (s.images.some((i) => i.id === b.id)) continue
    s.images.push({
      id: b.id,
      tags: [ref],
      created: Date.UTC(2026, 1, 4),
      layers: [
        {
          key: `base:${ref}`,
          createdBy: `/bin/sh -c #(nop) ADD file:${hex(ref, 16)} in /`,
          size: b.size,
          created: Date.UTC(2026, 1, 4),
        },
      ],
      workdir: '/',
      env: ref.startsWith('python')
        ? {
            PATH: '/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin',
            PYTHON_VERSION: '3.12.8',
            LANG: 'C.UTF-8',
          }
        : { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' },
      cmd: ref.startsWith('python') ? ['python3'] : ['/bin/bash'],
      files: {},
      packages: [],
    })
  }
}

// ─── Dockerfile ──────────────────────────────────────────────────────────────────────────────

export interface Instruction {
  op: string
  args: string
  line: number
}

export function parseDockerfile(text: string): Instruction[] {
  const out: Instruction[] = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]!.trim()
    const at = i + 1
    if (!line || line.startsWith('#')) continue
    while (line.endsWith('\\') && i + 1 < lines.length) line = line.slice(0, -1).trim() + ' ' + lines[++i]!.trim()
    const m = /^(\S+)\s*(.*)$/.exec(line)!
    out.push({ op: m[1]!.toUpperCase(), args: m[2]!.trim(), line: at })
  }
  return out
}

/** CMD ["python", "app.py"] or CMD python app.py (shell form runs through /bin/sh -c). */
export function parseCmd(args: string): string[] {
  if (args.startsWith('[')) {
    try {
      const v = JSON.parse(args) as unknown
      if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v as string[]
    } catch {
      /* falls through to the shell form */
    }
  }
  return ['/bin/sh', '-c', args]
}

const cmdText = (cmd: string[]) => (cmd[0] === '/bin/sh' && cmd[1] === '-c' ? cmd.slice(2).join(' ') : cmd.join(' '))

/** .dockerignore: a path is left out if it or a folder above it matches a line. */
export function ignoreMatcher(text: string): (rel: string) => boolean {
  const pats = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) =>
      l
        .replace(/^\.\//, '')
        .replace(/^\//, '')
        .replace(/\/+$/, '')
        .replace(/^\*\*\//, ''),
    )
  const res = pats.map(
    (p) =>
      new RegExp(
        '^' +
          p
            .replace(/[.+^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '[^/]*')
            .replace(/\?/g, '.') +
          '$',
      ),
  )
  return (rel) => {
    const parts = rel.split('/')
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join('/')
      const last = parts[i - 1]!
      if (res.some((r) => r.test(prefix) || r.test(last))) return true
    }
    return false
  }
}

async function listFiles(disk: Disk, dir: string, out: string[] = [], base = dir): Promise<string[]> {
  if (!(await disk.isDir(dir))) return out
  for (const name of (await disk.pfs.readdir(dir)).sort()) {
    const p = `${dir}/${name}`
    if (await disk.isDir(p)) await listFiles(disk, p, out, base)
    else out.push(p.slice(base.length + 1))
  }
  return out
}

const joinPath = (dir: string, rel: string) =>
  rel.startsWith('/')
    ? rel
    : ('/' + [...dir.split('/'), ...rel.split('/')].filter((x) => x && x !== '.').join('/')).replace(/\/+$/, '') || '/'

/** The top folder of a container path ("/app/src/x.py" → "/app"). */
const topOf = (p: string) => '/' + (p.split('/').filter(Boolean)[0] ?? '')

const SYSTEM_TOPS = [
  '/',
  '/bin',
  '/dev',
  '/etc',
  '/lib',
  '/opt',
  '/proc',
  '/sbin',
  '/sys',
  '/tmp',
  '/usr',
  '/home',
  '/srv',
  '/var',
  '/root',
]

/** Requirements: one package per line, `name==1.2.3` or `name>=…`. */
function reqNames(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map((l) => l.split(/[=<>!~\s[;]/)[0]!.toLowerCase())
}

interface BuildOpts {
  tag: string | null
  context: string
  file: string
  noCache: boolean
}

async function build(disk: Disk, s: DockerState, o: BuildOpts, now: number): Promise<DockerOut> {
  const lines: string[] = []
  const fail = (msg: string) => ({ out: [...lines, `ERROR: ${msg}`].join('\n'), code: 1 })
  if (!(await disk.isDir(o.context))) return fail(`unable to prepare context: path "${o.context}" not found`)
  if (!(await disk.exists(o.file)))
    return fail(`failed to solve: failed to read dockerfile: open Dockerfile: no such file or directory`)
  const steps = parseDockerfile(await disk.readText(o.file))
  const ignoreFile = `${o.context}/.dockerignore`
  const ignored = (await disk.exists(ignoreFile)) ? ignoreMatcher(await disk.readText(ignoreFile)) : () => false
  const all = await listFiles(disk, o.context)
  const ctx = all.filter((f) => !ignored(f))
  let ctxBytes = 0
  const ctxText: Record<string, string> = {}
  for (const f of ctx) {
    ctxText[f] = await disk.readText(`${o.context}/${f}`)
    ctxBytes += ctxText[f]!.length * SCALE
  }

  const from = steps.find((x) => x.op !== 'ARG')
  if (!from || from.op !== 'FROM') return fail('failed to solve: dockerfile parse error: 첫 명령은 FROM 이어야 해요')
  const total = steps.length
  let secs = 0.4
  lines.push(` => [internal] load build definition from ${o.file.slice(o.file.lastIndexOf('/') + 1)}`)
  lines.push(` => [internal] load .dockerignore${(await disk.exists(ignoreFile)) ? '' : ' (없음)'}`)
  lines.push(` => [internal] load build context`)
  lines.push(
    ` => => transferring context: ${sizeText(ctxBytes)} (파일 ${ctx.length}개${all.length > ctx.length ? `, .dockerignore 로 ${all.length - ctx.length}개 뺌` : ''})`,
  )
  secs += ctxBytes / 150_000_000

  let workdir = '/'
  let env: Record<string, string> = {}
  let cmd: string[] = []
  let files: Record<string, string> = {}
  let packages: string[] = []
  let layers: Layer[] = []
  let parent = ''
  let pip = false
  const cache = new Set(o.noCache ? [] : s.cache)
  const fresh: string[] = []

  for (const [i, st] of steps.entries()) {
    const n = `[${i + 1}/${total}]`
    const head = `${st.op} ${st.args}`
    if (st.op === 'FROM') {
      if (i > 0)
        return fail(`Dockerfile:${st.line}: 이 연습용 Docker 는 FROM 을 한 번만 써요 (멀티 스테이지 빌드 없음)`)
      const ref = normRef(st.args.split(/\s+/)[0]!)
      const base = BASES[ref] ?? BASES[st.args.split(/\s+/)[0]!]
      const known = s.images.find((im) => im.tags.includes(ref))
      if (!base && !known)
        return fail(
          `failed to solve: ${ref}: failed to resolve source metadata for docker.io/library/${ref}: pull access denied\n` +
            `hint: 회사 PC 는 인터넷이 막혀 있어요. 사내 미러에 있는 베이스 이미지만 써요: ${Object.keys(BASES).join(', ')}`,
        )
      const img = known!
      layers = img.layers.map((l) => ({ ...l }))
      workdir = img.workdir
      env = { ...img.env }
      cmd = [...img.cmd]
      files = { ...img.files }
      packages = [...img.packages]
      pip = base ? base.pip : true
      parent = layers.map((l) => l.key).join('|')
      lines.push(` => ${n} FROM docker.io/library/${ref}`)
      continue
    }
    let size = 0
    let took = 0.1
    let detail: string | null = null
    let keyExtra = ''
    if (st.op === 'WORKDIR') {
      workdir = joinPath(workdir, st.args)
      if (SYSTEM_TOPS.includes(topOf(workdir)))
        return fail(
          `Dockerfile:${st.line}: 이 연습용 Docker 는 /app 처럼 맨 위 새 폴더를 작업 폴더로 써요 (지금: ${workdir})`,
        )
    } else if (st.op === 'ENV') {
      const m = /^(\S+?)(?:=|\s+)(.*)$/.exec(st.args)
      if (!m) return fail(`Dockerfile:${st.line}: ENV 이름=값`)
      env[m[1]!] = m[2]!.replace(/^"(.*)"$/, '$1')
    } else if (st.op === 'CMD' || st.op === 'ENTRYPOINT') {
      cmd = parseCmd(st.args)
    } else if (st.op === 'EXPOSE' || st.op === 'LABEL' || st.op === 'ARG' || st.op === 'USER') {
      // Kept in the history only.
    } else if (st.op === 'COPY' || st.op === 'ADD') {
      const parts = st.args.split(/\s+/).filter((p) => !p.startsWith('--'))
      if (parts.length < 2) return fail(`Dockerfile:${st.line}: COPY <원본>... <대상>`)
      const dest = parts[parts.length - 1]!
      const srcs = parts.slice(0, -1)
      const target = joinPath(workdir, dest)
      if (SYSTEM_TOPS.includes(topOf(target)))
        return fail(`Dockerfile:${st.line}: 이 연습용 Docker 는 /app 처럼 맨 위 새 폴더에만 복사해요 (지금: ${target})`)
      const intoDir = dest.endsWith('/') || dest === '.' || srcs.length > 1
      const copied: [string, string][] = []
      for (const src of srcs) {
        const rel = src.replace(/^\.\//, '').replace(/\/+$/, '')
        if (rel === '.' || rel === '') {
          for (const f of ctx) copied.push([joinPath(target, f), ctxText[f]!])
        } else if (ctxText[rel] !== undefined) {
          copied.push([intoDir ? joinPath(target, rel.slice(rel.lastIndexOf('/') + 1)) : target, ctxText[rel]!])
        } else {
          const inside = ctx.filter((f) => f.startsWith(rel + '/'))
          if (!inside.length) {
            const why =
              all.includes(rel) || all.some((f) => f.startsWith(rel + '/')) ? ' (.dockerignore 에 걸려 빠졌어요)' : ''
            return fail(`failed to solve: failed to compute cache key: "/${rel}": not found${why}`)
          }
          for (const f of inside) copied.push([joinPath(target, f.slice(rel.length + 1)), ctxText[f]!])
        }
      }
      for (const [p, t] of copied) {
        files[p] = t
        size += t.length * SCALE
      }
      keyExtra = hex(copied.map(([p, t]) => p + '\0' + t).join('\0'), 16)
      took = 0.1 + size / 400_000_000
    } else if (st.op === 'RUN') {
      const r = st.args
      const pipM = /\bpip3?\s+install\b(.*)/.exec(r)
      if (pipM) {
        if (!pip)
          return fail(
            `process "/bin/sh -c ${r}" did not complete successfully: exit code: 127\n/bin/sh: 1: pip: not found`,
          )
        const words = pipM[1]!.split(/\s+/).filter(Boolean)
        const names: string[] = []
        for (let k = 0; k < words.length; k++) {
          const w = words[k]!
          if (w === '-r' || w === '--requirement') {
            const reqPath = joinPath(workdir, words[++k] ?? '')
            if (files[reqPath] === undefined)
              return fail(
                `process "/bin/sh -c ${r}" did not complete successfully: exit code: 1\nERROR: Could not open requirements file: [Errno 2] No such file or directory: '${words[k]}'`,
              )
            names.push(...reqNames(files[reqPath]!))
            keyExtra += hex(files[reqPath]!, 16)
          } else if (!w.startsWith('-') && !w.startsWith('&&')) names.push(w.split(/[=<>]/)[0]!.toLowerCase())
          else if (w === '&&') break
        }
        for (const p of names)
          if (PACKAGES[p] === undefined)
            return fail(
              `process "/bin/sh -c ${r}" did not complete successfully: exit code: 1\n` +
                `ERROR: Could not find a version that satisfies the requirement ${p} (from versions: none)\nERROR: No matching distribution found for ${p}\n` +
                `hint: 사내 PyPI 미러에 있는 패키지: ${Object.keys(PACKAGES).join(', ')}`,
            )
        const cacheDir = !/--no-cache-dir/.test(r)
        size = names.reduce((a, p) => a + PACKAGES[p]!, 0) * (cacheDir ? 1.35 : 1)
        took = 2 + names.length * 3.1
        packages = [...new Set([...packages, ...names])]
        detail = `Successfully installed ${names.join(' ')}${cacheDir ? '  (pip 캐시까지 이미지에 남음: --no-cache-dir 로 줄여요)' : ''}`
      } else if (/apt-get\s+install/.test(r)) {
        size = 48_000_000
        took = 9
      } else {
        took = 0.3
      }
    } else {
      return fail(`Dockerfile:${st.line}: unknown instruction: ${st.op}`)
    }
    const key = hex(parent + '\n' + head + '\n' + keyExtra, 24)
    parent = key
    const hit = cache.has(key)
    if (!hit) {
      fresh.push(key)
      secs += took
    }
    const createdBy =
      st.op === 'RUN'
        ? `RUN /bin/sh -c ${st.args} # buildkit`
        : st.op === 'COPY' || st.op === 'ADD'
          ? `${head} # buildkit`
          : head
    layers.push({
      key,
      createdBy,
      size: st.op === 'RUN' || st.op === 'COPY' || st.op === 'ADD' ? size : 0,
      created: now,
    })
    lines.push(` => ${hit ? 'CACHED ' : ''}${n} ${head}${hit ? '' : took >= 1 ? `   ${took.toFixed(1)}s` : ''}`)
    if (!hit && detail) lines.push(` => => ${detail}`)
  }
  lines.push(' => exporting to image')
  const id = hex(layers.map((l) => l.key).join('|') + JSON.stringify(cmd) + JSON.stringify(env) + workdir, 12)
  const tag = o.tag ? normRef(o.tag) : null
  if (tag) lines.push(` => => naming to docker.io/library/${tag}`)
  for (const im of s.images) im.tags = im.tags.filter((t) => t !== tag)
  const old = s.images.find((im) => im.id === id)
  if (old) {
    if (tag && !old.tags.includes(tag)) old.tags.push(tag)
  } else s.images.push({ id, tags: tag ? [tag] : [], created: now, layers, workdir, env, cmd, files, packages })
  s.cache = [...new Set([...s.cache, ...fresh])].slice(-400)
  lines.unshift(`[+] Building ${secs.toFixed(1)}s (${total + 3}/${total + 3}) FINISHED`)
  if (!tag) lines.push(` => => writing image sha256:${hex(id, 64)}`)
  return { out: lines.join('\n'), code: 0 }
}

// ─── Running a container ─────────────────────────────────────────────────────────────────────

const NAMES_A = ['brave', 'calm', 'eager', 'happy', 'jolly', 'keen', 'lucid', 'quirky', 'sharp', 'vivid']
const NAMES_B = [
  'turing',
  'hopper',
  'lovelace',
  'knuth',
  'ritchie',
  'torvalds',
  'liskov',
  'dijkstra',
  'hamilton',
  'shannon',
]

interface RunOpts {
  rm: boolean
  detach: boolean
  name: string | null
  env: Record<string, string>
  volumes: string[]
  workdir: string | null
  image: string
  cmd: string[]
}

async function hostFiles(disk: Disk, host: string, ctr: string, out: { path: string; text: string }[]) {
  for (const f of await listFiles(disk, host))
    out.push({ path: `${ctr}/${f}`, text: await disk.readText(`${host}/${f}`) })
}

/** Run one command in the container's files; returns its output and exit code. */
async function exec(
  disk: Disk,
  img: Image,
  cmd: string[],
  env: Record<string, string>,
  volumes: [string, string][],
  workdir: string,
): Promise<{ out: string; code: number }> {
  const files: Record<string, string> = { ...img.files }
  const vfiles: { path: string; text: string }[] = []
  for (const [host, ctr] of volumes) await hostFiles(disk, host, ctr, vfiles)
  for (const f of vfiles) files[f.path] = f.text
  let argv = cmd
  if (argv[0] === '/bin/sh' && argv[1] === '-c') argv = (argv[2] ?? '').split(/\s+/).filter(Boolean)
  const [prog, ...rest] = argv
  const dirOf = (p: string) => p.replace(/\/+$/, '') || '/'
  if (!prog) return { out: '', code: 0 }
  if (prog === 'echo')
    return { out: rest.join(' ').replace(/\$(\w+)/g, (_, k: string) => env[k] ?? '') + '\n', code: 0 }
  if (prog === 'pwd') return { out: workdir + '\n', code: 0 }
  if (prog === 'env' || prog === 'printenv')
    return {
      out:
        Object.entries({ HOSTNAME: hex(JSON.stringify(cmd), 12), HOME: '/root', ...env })
          .map(([k, v]) => `${k}=${v}`)
          .join('\n') + '\n',
      code: 0,
    }
  if (prog === 'ls') {
    const all = rest.includes('-a') || rest.includes('-la') || rest.includes('-al')
    const target = joinPath(workdir, rest.find((a) => !a.startsWith('-')) ?? '.')
    const names = new Set<string>()
    for (const p of Object.keys(files))
      if (p.startsWith(dirOf(target) + '/')) names.add(p.slice(dirOf(target).length + 1).split('/')[0]!)
    if (files[target] !== undefined) return { out: target + '\n', code: 0 }
    if (!names.size && !Object.keys(files).some((p) => p.startsWith(target + '/')))
      return { out: `ls: cannot access '${target}': No such file or directory\n`, code: 2 }
    const shown = [...names].filter((n) => all || !n.startsWith('.')).sort()
    return { out: (all ? ['.', '..', ...shown] : shown).join('\n') + '\n', code: 0 }
  }
  if (prog === 'cat') {
    let out = ''
    for (const a of rest) {
      const p = joinPath(workdir, a)
      if (files[p] === undefined) return { out: out + `cat: ${a}: No such file or directory\n`, code: 1 }
      out += files[p]
    }
    return { out, code: 0 }
  }
  if (prog === 'python' || prog === 'python3') {
    if (!img.env.PYTHON_VERSION) return { out: `exec: "${prog}": executable file not found in $PATH\n`, code: 127 }
    if (!rest.length) return { out: '', code: 0 }
    const script = rest[0] === '-c' || rest[0] === '-m' ? null : joinPath(workdir, rest[0]!)
    if (script && files[script] === undefined)
      return { out: `${prog}: can't open file '${script}': [Errno 2] No such file or directory\n`, code: 2 }
    const roots = [
      ...new Set([topOf(workdir), ...Object.keys(img.files).map(topOf), ...volumes.map(([, c]) => topOf(c))]),
    ].filter((r) => r !== '/')
    const extra = Object.entries(img.files).map(([path, text]) => ({ path, text }))
    const r = await runPython(disk, {
      argv: script ? [script, ...rest.slice(1)] : rest,
      cwd: workdir,
      env: { HOSTNAME: hex(JSON.stringify(cmd), 12), HOME: '/root', ...env },
      roots,
      extraFiles: [...extra, ...vfiles],
      timeoutMs: 20_000,
    })
    // What the program wrote into a volume is on the host now; the rest stays in the container.
    for (const f of r.changed)
      for (const [host, ctr] of volumes)
        if (f.path.startsWith(ctr + '/')) {
          const hp = host + f.path.slice(ctr.length)
          await disk.mkdirp(hp.slice(0, hp.lastIndexOf('/')))
          await disk.writeText(hp, f.text)
        }
    for (const p of r.removed ?? [])
      for (const [host, ctr] of volumes)
        if (p.startsWith(ctr + '/')) await disk.pfs.unlink(host + p.slice(ctr.length)).catch(() => {})
    return { out: r.stdout + r.stderr, code: r.timedOut ? 137 : r.exitCode }
  }
  return {
    out: `docker: Error response from daemon: failed to create task for container: exec: "${prog}": executable file not found in $PATH: unknown.\n`,
    code: 127,
  }
}

const expandHome = (p: string) => (p === '~' ? HOME : p.startsWith('~/') ? HOME + p.slice(1) : p)

async function run(disk: Disk, s: DockerState, o: RunOpts, cwd: string, now: number): Promise<DockerOut> {
  const img = findImage(s, o.image)
  if (!img)
    return {
      out: `Unable to find image '${normRef(o.image)}' locally\ndocker: Error response from daemon: pull access denied for ${o.image.split(':')[0]}, repository does not exist or may require 'docker login'.`,
      code: 125,
    }
  if (o.name && s.containers.some((c) => c.name === o.name))
    return {
      out: `docker: Error response from daemon: Conflict. The container name "/${o.name}" is already in use by container "${findContainer(s, o.name)!.id}". You have to remove (or rename) that container to be able to reuse that name.`,
      code: 125,
    }
  const volumes: [string, string][] = []
  for (const v of o.volumes) {
    const [h, c] = v.split(':')
    if (!h || !c) return { out: `docker: invalid spec: ${v}: 호스트경로:컨테이너경로 로 써요.`, code: 125 }
    const host = expandHome(h).startsWith('/') ? expandHome(h) : null
    if (!host)
      return {
        out: `docker: Error response from daemon: create ${h}: "${h}" includes invalid characters for a local volume name.\nhint: 폴더를 붙이려면 절대 경로로 써요 (-v ~/data:/data 또는 -v $(pwd)/data:/data 대신 전체 경로)`,
        code: 125,
      }
    if (SYSTEM_TOPS.includes(topOf(c)) || c.split('/').filter(Boolean).length !== 1)
      return { out: `docker: 이 연습용 Docker 는 /data 처럼 맨 위 새 폴더 하나에만 붙여요 (지금: ${c})`, code: 125 }
    await disk.mkdirp(host)
    volumes.push([host.replace(/\/+$/, ''), c])
  }
  void cwd
  const id = hex(`${img.id}:${now}:${s.seq}`, 64)
  s.seq++
  const name = o.name ?? `${NAMES_A[s.seq % 10]}_${NAMES_B[Math.floor(s.seq / 10) % 10]}${s.seq >= 100 ? s.seq : ''}`
  const env = { ...img.env, ...o.env }
  const cmd = o.cmd.length ? o.cmd : img.cmd
  const workdir = o.workdir ?? img.workdir
  const r = await exec(disk, img, cmd, env, volumes, workdir)
  const c: Container = {
    id,
    name,
    image: o.image,
    imageId: img.id,
    cmd,
    env: o.env,
    volumes,
    created: now,
    finished: now + 1000,
    exitCode: r.code,
    logs: r.out,
  }
  s.containers.push(c)
  s.runs = [
    ...s.runs,
    { image: normRef(o.image), imageId: img.id, exitCode: r.code, env: o.env, volumes, at: now },
  ].slice(-60)
  if (o.rm) s.containers = s.containers.filter((x) => x !== c)
  return { out: o.detach ? id : r.out.replace(/\n$/, ''), code: r.code }
}

// ─── The command line ────────────────────────────────────────────────────────────────────────

/** Columns as wide as their longest cell plus three spaces, like the docker CLI's tables. */
function table(head: string[], rows: string[][]): string {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)) + 3)
  const line = (r: string[]) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]!))).join('')
  return [head, ...rows].map(line).join('\n')
}

function imagesTable(s: DockerState, now: number, all: boolean): string {
  const rows: string[][] = []
  for (const im of [...s.images].sort((a, b) => b.created - a.created)) {
    const tags = im.tags.length ? im.tags : all ? ['<none>:<none>'] : []
    for (const t of tags) {
      const at = t.lastIndexOf(':')
      rows.push([t.slice(0, at), t.slice(at + 1), im.id, ago(im.created, now), sizeText(imageSize(im))])
    }
  }
  return table(['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE'], rows)
}

function psTable(s: DockerState, now: number, all: boolean): string {
  // Every container here is a batch job that has already ended: plain `docker ps` shows none.
  const list = all ? [...s.containers].reverse() : []
  const rows = list.map((c) => {
    const cmd = `"${cmdText(c.cmd)}"`
    return [
      c.id.slice(0, 12),
      c.image,
      cmd.length > 22 ? cmd.slice(0, 20) + '…"' : cmd,
      ago(c.created, now),
      `Exited (${c.exitCode}) ${ago(c.finished, now)}`,
      c.name,
    ]
  })
  return table(['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'NAMES'], rows)
}

function history(img: Image, now: number): string {
  const rows = [...img.layers].reverse().map((l, i) => {
    const by = l.createdBy.length > 50 ? l.createdBy.slice(0, 49) + '…' : l.createdBy
    return [i === 0 ? img.id : '<missing>', ago(l.created, now), by, sizeText(l.size)]
  })
  return table(['IMAGE', 'CREATED', 'CREATED BY', 'SIZE'], rows)
}

const USAGE = `Usage:  docker [OPTIONS] COMMAND

이 PC 의 연습용 Docker 가 아는 명령:
  build -t 이름:태그 .        Dockerfile 로 이미지 만들기 (--no-cache, -f 파일)
  images                      이미지 목록 (image ls)
  history 이미지              이미지의 층과 크기
  run [--rm] [--name 이름] [-e 키=값] [-v 호스트경로:/data] 이미지 [명령]
  ps -a                       컨테이너 목록 (끝난 것까지)
  logs 컨테이너               컨테이너 출력
  rm 컨테이너 · rmi 이미지    지우기
  tag 원본 대상 · push 대상   사내 레지스트리(${REGISTRY})에 올리기
  inspect 이미지|컨테이너     설정 보기 (JSON)
  --version`

/**
 * `docker <args>` against the disk: what the terminal prints and the exit code. The Docker app
 * calls this too. `cwd` resolves `.` and relative paths.
 */
export async function docker(disk: Disk, args: string[], cwd: string, now = Date.now()): Promise<DockerOut> {
  const s = await readState(disk)
  withBases(s)
  const abs = (p: string) => {
    const e = expandHome(p)
    if (e.startsWith('/')) return e.replace(/\/+$/, '') || '/'
    return joinPath(cwd, e)
  }
  let [sub, ...rest] = args
  if (sub === 'image' || sub === 'container') {
    const map: Record<string, string> = {
      ls: sub === 'image' ? 'images' : 'ps',
      list: 'ps',
      rm: sub === 'image' ? 'rmi' : 'rm',
    }
    const inner = rest.shift() ?? 'ls'
    sub = map[inner] ?? inner
    if (sub === 'ps' && args[0] === 'container' && !rest.includes('-a')) rest = rest.filter((x) => x !== '-a')
  }
  let res: DockerOut
  switch (sub) {
    case undefined:
    case 'help':
    case '--help':
      return { out: USAGE, code: 0 }
    case '--version':
    case '-v':
      return { out: `Docker version ${DOCKER_VERSION}, build b9d17ea`, code: 0 }
    case 'version':
      return {
        out: `Client:\n Version:           ${DOCKER_VERSION}\n API version:       1.47\n\nServer: Docker Engine - Community\n Engine:\n  Version:          ${DOCKER_VERSION}`,
        code: 0,
      }
    case 'images':
      res = { out: imagesTable(s, now, rest.includes('-a')), code: 0 }
      break
    case 'ps':
      res = { out: psTable(s, now, rest.includes('-a') || rest.includes('--all')), code: 0 }
      break
    case 'build':
    case 'buildx': {
      if (sub === 'buildx') rest = rest.slice(rest[0] === 'build' ? 1 : 0)
      let tag: string | null = null
      let file: string | null = null
      let noCache = false
      let ctx: string | null = null
      for (let i = 0; i < rest.length; i++) {
        const a = rest[i]!
        if (a === '-t' || a === '--tag') tag = rest[++i] ?? null
        else if (a.startsWith('--tag=')) tag = a.slice(6)
        else if (a === '-f' || a === '--file') file = rest[++i] ?? null
        else if (a === '--no-cache') noCache = true
        else if (!a.startsWith('-')) ctx = a
      }
      if (!ctx)
        return {
          out: 'ERROR: "docker buildx build" requires exactly 1 argument.\nUsage:  docker build [OPTIONS] PATH\n예: docker build -t 이름:태그 .',
          code: 1,
        }
      const context = abs(ctx)
      res = await build(disk, s, { tag, context, file: file ? abs(file) : `${context}/Dockerfile`, noCache }, now)
      break
    }
    case 'history': {
      const img = rest[0] ? findImage(s, rest[0]) : undefined
      if (!img) return { out: `Error response from daemon: No such image: ${rest[0] ?? ''}`, code: 1 }
      res = { out: history(img, now), code: 0 }
      break
    }
    case 'run': {
      const o: RunOpts = {
        rm: false,
        detach: false,
        name: null,
        env: {},
        volumes: [],
        workdir: null,
        image: '',
        cmd: [],
      }
      const envFiles: string[] = []
      let i = 0
      for (; i < rest.length; i++) {
        const a = rest[i]!
        if (!a.startsWith('-')) break
        if (a === '--rm') o.rm = true
        else if (a === '-d' || a === '--detach') o.detach = true
        else if (a === '-it' || a === '-ti' || a === '-i' || a === '-t') continue
        else if (a === '--name') o.name = rest[++i] ?? null
        else if (a.startsWith('--name=')) o.name = a.slice(7)
        else if (a === '-e' || a === '--env') {
          const kv = rest[++i] ?? ''
          const eq = kv.indexOf('=')
          if (eq > 0) o.env[kv.slice(0, eq)] = kv.slice(eq + 1)
        } else if (a === '--env-file') envFiles.push(rest[++i] ?? '')
        else if (a === '-v' || a === '--volume') o.volumes.push(rest[++i] ?? '')
        else if (a === '-w' || a === '--workdir') o.workdir = rest[++i] ?? null
        else if (
          a === '-m' ||
          a === '--memory' ||
          a === '-p' ||
          a === '--publish' ||
          a === '--network' ||
          a === '--cpus'
        )
          i++
        else return { out: `unknown flag: ${a}\nSee 'docker run --help'.`, code: 125 }
      }
      for (const f of envFiles) {
        const path = abs(f)
        if (!(await disk.exists(path))) return { out: `docker: open ${f}: no such file or directory.`, code: 125 }
        for (const l of (await disk.readText(path)).split('\n')) {
          const t = l.trim()
          const eq = t.indexOf('=')
          if (t && !t.startsWith('#') && eq > 0) o.env[t.slice(0, eq)] ??= t.slice(eq + 1)
        }
      }
      o.image = rest[i] ?? ''
      o.cmd = rest.slice(i + 1)
      if (!o.image)
        return { out: '"docker run" requires at least 1 argument.\n예: docker run --rm 이름:태그', code: 125 }
      res = await run(disk, s, o, cwd, now)
      break
    }
    case 'logs': {
      const c = rest.find((a) => !a.startsWith('-'))
      const ct = c ? findContainer(s, c) : undefined
      if (!ct) return { out: `Error response from daemon: No such container: ${c ?? ''}`, code: 1 }
      res = { out: ct.logs.replace(/\n$/, ''), code: 0 }
      break
    }
    case 'rm': {
      const out: string[] = []
      let code = 0
      for (const r of rest.filter((a) => !a.startsWith('-'))) {
        const c = findContainer(s, r)
        if (!c) {
          out.push(`Error response from daemon: No such container: ${r}`)
          code = 1
        } else {
          s.containers = s.containers.filter((x) => x !== c)
          out.push(r)
        }
      }
      res = { out: out.join('\n'), code }
      break
    }
    case 'rmi': {
      const out: string[] = []
      let code = 0
      const force = rest.includes('-f') || rest.includes('--force')
      for (const r of rest.filter((a) => !a.startsWith('-'))) {
        const img = findImage(s, r)
        if (!img) {
          out.push(`Error response from daemon: No such image: ${r}`)
          code = 1
          continue
        }
        const user = s.containers.find((c) => c.imageId === img.id)
        if (user && !force && img.tags.length <= 1) {
          out.push(
            `Error response from daemon: conflict: unable to remove repository reference "${r}" (must force) - container ${user.id.slice(0, 12)} is using its referenced image ${img.id}`,
          )
          code = 1
          continue
        }
        const ref = normRef(r)
        if (img.tags.includes(ref) && img.tags.length > 1) {
          img.tags = img.tags.filter((t) => t !== ref)
          out.push(`Untagged: ${ref}`)
        } else {
          s.images = s.images.filter((x) => x !== img)
          for (const t of img.tags) out.push(`Untagged: ${t}`)
          out.push(`Deleted: sha256:${hex(img.id, 64)}`)
        }
      }
      res = { out: out.join('\n'), code }
      break
    }
    case 'tag': {
      const [src, dst] = rest
      const img = src ? findImage(s, src) : undefined
      if (!img || !dst) return { out: `Error response from daemon: No such image: ${src ?? ''}`, code: 1 }
      const ref = normRef(dst)
      for (const im of s.images) im.tags = im.tags.filter((t) => t !== ref)
      img.tags.push(ref)
      res = { out: '', code: 0 }
      break
    }
    case 'push': {
      const ref = rest[0] ? normRef(rest[0]) : ''
      const img = ref ? findImage(s, ref) : undefined
      if (!img) return { out: `An image does not exist locally with the tag: ${rest[0] ?? ''}`, code: 1 }
      if (!ref.startsWith(REGISTRY + '/'))
        return {
          out: `The push refers to repository [docker.io/library/${ref.split(':')[0]}]\ndenied: requested access to the resource is denied\nhint: 회사 이미지는 사내 레지스트리에 올려요: docker tag ${ref} ${REGISTRY}/data/${ref}`,
          code: 1,
        }
      const pushed = new Set(
        Object.values(s.registry).flatMap((id) => s.images.find((i) => i.id === id)?.layers.map((l) => l.key) ?? []),
      )
      const lines = [`The push refers to repository [${ref.slice(0, ref.lastIndexOf(':'))}]`]
      for (const l of [...img.layers].reverse().filter((x) => x.size > 0 || /^WORKDIR/.test(x.createdBy)))
        lines.push(
          `${hex(l.key, 12)}: ${pushed.has(l.key) || l.key.startsWith('base:') ? 'Layer already exists' : 'Pushed'}`,
        )
      lines.push(
        `${ref.slice(ref.lastIndexOf(':') + 1)}: digest: sha256:${hex(img.id + ref, 64)} size: ${1200 + img.layers.length * 160}`,
      )
      s.registry[ref] = img.id
      res = { out: lines.join('\n'), code: 0 }
      break
    }
    case 'pull': {
      const ref = rest[0] ? normRef(rest[0]) : ''
      if (BASES[ref])
        res = {
          out: `${ref.split(':')[1]}: Pulling from library/${ref.split(':')[0]}\nStatus: Image is up to date for ${ref}`,
          code: 0,
        }
      else if (s.registry[ref] && s.images.some((i) => i.id === s.registry[ref])) {
        const img = s.images.find((i) => i.id === s.registry[ref])!
        if (!img.tags.includes(ref)) img.tags.push(ref)
        res = { out: `Status: Image is up to date for ${ref}`, code: 0 }
      } else
        return {
          out: `Error response from daemon: pull access denied for ${ref}, repository does not exist or may require 'docker login'`,
          code: 1,
        }
      break
    }
    case 'inspect': {
      const r = rest.find((a) => !a.startsWith('-')) ?? ''
      const c = findContainer(s, r)
      const img = c ? undefined : findImage(s, r)
      if (c)
        res = {
          out: JSON.stringify(
            [
              {
                Id: c.id,
                Name: '/' + c.name,
                Image: c.imageId,
                State: { Status: 'exited', ExitCode: c.exitCode },
                Config: { Env: Object.entries(c.env).map(([k, v]) => `${k}=${v}`), Cmd: c.cmd },
                Mounts: c.volumes.map(([h, d]) => ({ Type: 'bind', Source: h, Destination: d })),
              },
            ],
            null,
            4,
          ),
          code: 0,
        }
      else if (img)
        res = {
          out: JSON.stringify(
            [
              {
                Id: `sha256:${hex(img.id, 64)}`,
                RepoTags: img.tags,
                Size: imageSize(img),
                Config: {
                  Env: Object.entries(img.env).map(([k, v]) => `${k}=${v}`),
                  Cmd: img.cmd,
                  WorkingDir: img.workdir,
                },
                RootFS: { Layers: img.layers.length },
              },
            ],
            null,
            4,
          ),
          code: 0,
        }
      else return { out: `[]\nError: No such object: ${r}`, code: 1 }
      break
    }
    case 'exec':
    case 'stop':
    case 'start': {
      const c = rest.find((a) => !a.startsWith('-'))
      const ct = c ? findContainer(s, c) : undefined
      if (!ct) return { out: `Error response from daemon: No such container: ${c ?? ''}`, code: 1 }
      return {
        out:
          sub === 'stop'
            ? ct.name
            : `Error response from daemon: container ${ct.id.slice(0, 12)} is not running\nhint: 이 PC 의 컨테이너는 배치 작업이라 끝나면 멈춰요. 다시 돌리려면 docker run`,
        code: sub === 'stop' ? 0 : 1,
      }
    }
    default:
      return { out: `docker: '${sub}' is not a docker command.\nSee 'docker --help'`, code: 1 }
  }
  await save(disk, s)
  return res
}

/** The containers that ran from an image tag (newest last). */
export async function containersOf(disk: Disk, ref: string): Promise<Container[]> {
  const s = await readState(disk)
  const img = findImage(s, ref)
  return s.containers.filter((c) => normRef(c.image) === normRef(ref) || (img && c.imageId === img.id))
}

/** Forget images (and their containers, runs and registry tags): a mission taken again starts clean. */
export async function forgetImages(disk: Disk, refs: string[]) {
  const s = await readState(disk)
  const ids = new Set<string>()
  const names = new Set(refs.map(normRef))
  for (const im of s.images) if (im.tags.some((t) => names.has(t))) ids.add(im.id)
  s.images = s.images.filter((im) => !ids.has(im.id))
  s.containers = s.containers.filter((c) => !ids.has(c.imageId) && !names.has(normRef(c.image)))
  s.runs = s.runs.filter((r) => !ids.has(r.imageId) && !names.has(r.image))
  for (const [ref, id] of Object.entries(s.registry)) if (ids.has(id) || names.has(ref)) delete s.registry[ref]
  await save(disk, s)
}
