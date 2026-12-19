import type { Workspace } from './workspace'
import { resolvePath } from './io'

/**
 * tar · gzip · gunzip · zcat (docs/GAPS_PLAN.md G-7c). The bytes are real: gzip uses the platform's
 * CompressionStream (browser and Node), tar writes POSIX ustar blocks, so a `.tar.gz` made here is
 * a real one. Options and messages follow GNU tar 1.35 and gzip 1.12.
 */

type Out = { out: string; err: string; code: number }
const fail = (err: string, code = 1, out = ''): Out => ({ out, err, code })

const enc = new TextEncoder()
const dec = new TextDecoder()

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream))
  return new Uint8Array(await out.arrayBuffer())
}
export const gzipBytes = (data: Uint8Array) => through(data, new CompressionStream('gzip'))
export const gunzipBytes = (data: Uint8Array) => through(data, new DecompressionStream('gzip'))
export const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b

// ---- ustar ---------------------------------------------------------------------------------

export interface TarEntry {
  /** Path inside the archive (folders end with /). */
  name: string
  dir: boolean
  data: Uint8Array
  mode: number
  mtime: number
}

function header(e: TarEntry): Uint8Array {
  const h = new Uint8Array(512)
  const put = (text: string, at: number, len: number) => h.set(enc.encode(text).slice(0, len), at)
  const octal = (n: number, len: number) => n.toString(8).padStart(len - 1, '0') + '\0'
  let name = e.name
  let prefix = ''
  if (enc.encode(name).length > 100) {
    const cut = name.lastIndexOf('/', 154)
    prefix = name.slice(0, cut)
    name = name.slice(cut + 1)
  }
  put(name, 0, 100)
  put(octal(e.mode & 0o7777, 8), 100, 8)
  put(octal(1000, 8), 108, 8)
  put(octal(1000, 8), 116, 8)
  put(octal(e.dir ? 0 : e.data.length, 12), 124, 12)
  put(octal(Math.floor(e.mtime / 1000), 12), 136, 12)
  put('        ', 148, 8)
  put(e.dir ? '5' : '0', 156, 1)
  put('ustar\0', 257, 6)
  put('00', 263, 2)
  put('dev', 265, 32)
  put('dev', 297, 32)
  put(prefix, 345, 155)
  let sum = 0
  for (const b of h) sum += b
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8)
  return h
}

export function packTar(entries: TarEntry[]): Uint8Array {
  const parts: Uint8Array[] = []
  for (const e of entries) {
    parts.push(header(e))
    if (!e.dir && e.data.length) {
      const padded = new Uint8Array(Math.ceil(e.data.length / 512) * 512)
      padded.set(e.data)
      parts.push(padded)
    }
  }
  parts.push(new Uint8Array(1024))
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** The entries of a ustar archive, or null when it is not one. */
export function unpackTar(b: Uint8Array): TarEntry[] | null {
  const entries: TarEntry[] = []
  const str = (at: number, len: number) => dec.decode(b.slice(at, at + len)).replace(/\0.*$/s, '')
  const num = (at: number, len: number) => parseInt(str(at, len).trim() || '0', 8)
  for (let at = 0; at + 512 <= b.length;) {
    if (b.slice(at, at + 512).every((x) => x === 0)) return entries
    if (str(at + 257, 5) !== 'ustar') return null
    const prefix = str(at + 345, 155)
    const name = (prefix ? `${prefix}/` : '') + str(at, 100)
    const size = num(at + 124, 12)
    const dir = str(at + 156, 1) === '5'
    entries.push({
      name,
      dir,
      data: b.slice(at + 512, at + 512 + size),
      mode: num(at + 100, 8),
      mtime: num(at + 136, 12) * 1000,
    })
    at += 512 + Math.ceil(size / 512) * 512
  }
  return entries.length ? entries : null
}

// ---- commands ------------------------------------------------------------------------------

const readBytes = async (ws: Workspace, path: string) => (await ws.disk.pfs.readFile(path)) as Uint8Array
const writeBytes = (ws: Workspace, path: string, data: Uint8Array) => ws.disk.pfs.writeFile(path, data, { mode: 0o644 })

function lsDate(ms: number) {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const modeText = (e: TarEntry) =>
  (e.dir ? 'd' : '-') +
  [6, 3, 0].map((s) => ['r', 'w', 'x'].map((c, i) => ((e.mode >> (s + 2 - i)) & 1 ? c : '-')).join('')).join('')

const TAR_USAGE = [
  'tar: 사용법: tar -czf 묶음.tar.gz 파일·폴더…   (c 만들기 · z gzip · f 파일 이름)',
  '            tar -tzf 묶음.tar.gz              (t 목록)',
  '            tar -xzf 묶음.tar.gz [-C 폴더]    (x 풀기)',
].join('\n')

/** `tar` with c · x · t, z, v, f, C (old style `czf`, dashed `-czf` and long --create … too). */
export async function tar(ws: Workspace, args: string[]): Promise<Out> {
  const flags = new Set<string>()
  const words: string[] = []
  let file: string | null = null
  let dirC: string | null = null
  const long: Record<string, string> = {
    '--create': 'c',
    '--extract': 'x',
    '--get': 'x',
    '--list': 't',
    '--gzip': 'z',
    '--verbose': 'v',
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (long[a]) flags.add(long[a])
    else if (a.startsWith('--file=')) file = a.slice(7)
    else if (a === '--file') file = args[++i] ?? null
    else if (a.startsWith('--directory=')) dirC = a.slice(12)
    else if (a === '-C' || a === '--directory') dirC = args[++i] ?? null
    else if ((a.startsWith('-') && a.length > 1) || (i === 0 && /^[cxtzvf]+$/.test(a))) {
      const letters = a.replace(/^-/, '')
      for (let j = 0; j < letters.length; j++) {
        const ch = letters[j]!
        if (ch === 'f') {
          // f takes the rest of the cluster or the next word as the file name
          file = letters.slice(j + 1) || args[++i] || null
          break
        }
        if (!'cxtzv'.includes(ch)) return fail(`tar: invalid option -- '${ch}'\n${TAR_USAGE}`, 2)
        flags.add(ch)
      }
    } else words.push(a)
  }
  const modes = ['c', 'x', 't'].filter((m) => flags.has(m))
  if (modes.length !== 1)
    return fail(
      modes.length
        ? "tar: You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option"
        : "tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options",
      2,
    )
  if (!file) return fail('tar: 묶음 파일 이름이 없어요 (f 다음에 써요)\n' + TAR_USAGE, 2)
  const archive = resolvePath(file, ws.cwd)
  const verbose = flags.has('v')
  const base = dirC ? resolvePath(dirC, ws.cwd) : ws.cwd
  if (dirC && !(await ws.disk.isDir(base))) return fail(`tar: ${dirC}: Cannot open: No such file or directory`, 2)

  if (flags.has('c')) {
    if (!words.length) return fail('tar: Cowardly refusing to create an empty archive', 2)
    const entries: TarEntry[] = []
    const lines: string[] = []
    const errors: string[] = []
    const walk = async (abs: string, name: string) => {
      const st = await ws.disk.pfs.stat(abs)
      if (abs === archive) return
      if (st.type === 'dir') {
        entries.push({ name: `${name}/`, dir: true, data: new Uint8Array(), mode: st.mode, mtime: st.mtimeMs })
        lines.push(`${name}/`)
        for (const child of (await ws.disk.pfs.readdir(abs)).sort()) await walk(`${abs}/${child}`, `${name}/${child}`)
      } else {
        entries.push({ name, dir: false, data: await readBytes(ws, abs), mode: st.mode, mtime: st.mtimeMs })
        lines.push(name)
      }
    }
    for (const w of words) {
      const abs = resolvePath(w, base)
      if (!(await ws.disk.exists(abs))) {
        errors.push(`tar: ${w}: Cannot stat: No such file or directory`)
        continue
      }
      // GNU tar drops a leading / and keeps the name as typed otherwise
      const name = w.replace(/\/+$/, '').replace(/^\/+/, '')
      if (w.startsWith('/')) errors.unshift("tar: Removing leading `/' from member names")
      await walk(abs, name)
    }
    const dir = archive.slice(0, archive.lastIndexOf('/')) || '/'
    if (!(await ws.disk.isDir(dir)))
      return fail(`tar: ${file}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`, 2)
    let bytes = packTar(entries)
    if (flags.has('z')) bytes = await gzipBytes(bytes)
    await writeBytes(ws, archive, bytes)
    const failed = errors.some((e) => e.includes('Cannot stat'))
    if (failed) errors.push('tar: Exiting with failure status due to previous errors')
    return { out: verbose ? lines.join('\n') : '', err: errors.join('\n'), code: failed ? 2 : 0 }
  }

  if (!(await ws.disk.exists(archive)) || (await ws.disk.isDir(archive)))
    return fail(`tar: ${file}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`, 2)
  let bytes = await readBytes(ws, archive)
  // GNU tar notices gzip by itself when reading, z or not
  if (isGzip(bytes)) {
    try {
      bytes = await gunzipBytes(bytes)
    } catch {
      return fail(
        'gzip: stdin: unexpected end of file\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now',
        2,
      )
    }
  } else if (flags.has('z'))
    return fail(
      'gzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now',
      2,
    )
  const entries = unpackTar(bytes)
  if (!entries)
    return fail(
      'tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors',
      2,
    )
  const wanted = words.map((w) => w.replace(/\/+$/, ''))
  const pick = entries.filter(
    (e) => !wanted.length || wanted.some((w) => e.name.replace(/\/$/, '') === w || e.name.startsWith(`${w}/`)),
  )
  const missing = wanted.filter((w) => !pick.some((e) => e.name.replace(/\/$/, '') === w || e.name.startsWith(`${w}/`)))
  const notFound = missing.map((w) => `tar: ${w}: Not found in archive`)
  if (notFound.length) notFound.push('tar: Exiting with failure status due to previous errors')

  if (flags.has('t')) {
    const lines = pick.map((e) =>
      verbose
        ? `${modeText(e)} dev/dev ${String(e.dir ? 0 : e.data.length).padStart(8)} ${lsDate(e.mtime)} ${e.name}`
        : e.name,
    )
    return { out: lines.join('\n'), err: notFound.join('\n'), code: notFound.length ? 2 : 0 }
  }

  const lines: string[] = []
  for (const e of pick) {
    const abs = resolvePath(e.name.replace(/\/$/, ''), base)
    if (e.dir) await ws.disk.mkdirp(abs)
    else {
      await ws.disk.mkdirp(abs.slice(0, abs.lastIndexOf('/')) || '/')
      if (await ws.disk.isDir(abs)) continue
      await writeBytes(ws, abs, e.data)
    }
    lines.push(e.name)
  }
  return { out: verbose ? lines.join('\n') : '', err: notFound.join('\n'), code: notFound.length ? 2 : 0 }
}

/** gzip [-d] [-k] [-c] [-f] [-l] 파일… · gunzip … · zcat … */
export async function gzip(ws: Workspace, args: string[], as: 'gzip' | 'gunzip' | 'zcat'): Promise<Out> {
  const flags = new Set<string>()
  const files: string[] = []
  for (const a of args) {
    if (a === '--decompress' || a === '--uncompress') flags.add('d')
    else if (a === '--keep') flags.add('k')
    else if (a === '--stdout' || a === '--to-stdout') flags.add('c')
    else if (a === '--force') flags.add('f')
    else if (a === '--list') flags.add('l')
    else if (/^-[dkcflv1-9]+$/.test(a)) for (const ch of a.slice(1)) flags.add(ch)
    else if (a.startsWith('-') && a !== '-') return fail(`${as}: invalid option -- '${a.replace(/^-+/, '')[0]}'`)
    else files.push(a)
  }
  const unzip = as !== 'gzip' || flags.has('d')
  const toOut = as === 'zcat' || flags.has('c')
  if (!files.length) return fail(`${as}: 파일 이름을 입력하세요 (이 터미널은 파이프 입력을 압축하지 않아요)`)
  const outs: string[] = []
  const errs: string[] = []
  let code = 0
  const listRows: string[] = []
  for (const f of files) {
    const abs = resolvePath(f, ws.cwd)
    if (!(await ws.disk.exists(abs))) {
      errs.push(`${as}: ${f}: No such file or directory`)
      code = 1
      continue
    }
    if (await ws.disk.isDir(abs)) {
      errs.push(`${as}: ${f} is a directory -- ignored`)
      code = 2
      continue
    }
    const bytes = await readBytes(ws, abs)
    if (flags.has('l')) {
      if (!isGzip(bytes)) {
        errs.push(`${as}: ${f}: not in gzip format`)
        code = 1
        continue
      }
      const raw = await gunzipBytes(bytes)
      const ratio = raw.length ? ((1 - bytes.length / raw.length) * 100).toFixed(1) : '0.0'
      listRows.push(
        `${String(bytes.length).padStart(19)} ${String(raw.length).padStart(19)} ${`${ratio}%`.padStart(6)} ${f.replace(/\.gz$/, '')}`,
      )
      continue
    }
    if (unzip) {
      if (!/\.(gz|tgz)$/.test(abs) && !toOut) {
        errs.push(`${as}: ${f}: unknown suffix -- ignored`)
        code = 2
        continue
      }
      if (!isGzip(bytes)) {
        errs.push(`${as}: ${f}: not in gzip format`)
        code = 1
        continue
      }
      const raw = await gunzipBytes(bytes)
      if (toOut) {
        outs.push(dec.decode(raw).replace(/\n$/, ''))
        continue
      }
      const target = abs.replace(/\.tgz$/, '.tar').replace(/\.gz$/, '')
      if ((await ws.disk.exists(target)) && !flags.has('f')) {
        errs.push(`${as}: ${displayName(target, f)} already exists; not overwritten`)
        code = 2
        continue
      }
      await writeBytes(ws, target, raw)
      if (!flags.has('k')) await ws.disk.pfs.unlink(abs)
      continue
    }
    if (/\.gz$/.test(abs) && !flags.has('f') && !toOut) {
      errs.push(`${as}: ${f} already has .gz suffix -- unchanged`)
      code = 2
      continue
    }
    const packed = await gzipBytes(bytes)
    if (toOut) {
      errs.push(
        `${as}: compressed data not written to a terminal. (이 터미널은 압축한 바이트를 > 로 보내지 못해요. 원본을 두려면 gzip -k ${f})`,
      )
      code = 1
      continue
    }
    const target = `${abs}.gz`
    if ((await ws.disk.exists(target)) && !flags.has('f')) {
      errs.push(`${as}: ${f}.gz already exists; not overwritten`)
      code = 2
      continue
    }
    await writeBytes(ws, target, packed)
    if (!flags.has('k')) await ws.disk.pfs.unlink(abs)
  }
  if (listRows.length)
    outs.push(`         compressed        uncompressed  ratio uncompressed_name\n${listRows.join('\n')}`)
  return { out: outs.join('\n'), err: errs.join('\n'), code }
}

const displayName = (abs: string, typed: string) => (typed.includes('/') ? abs : abs.split('/').pop()!)
