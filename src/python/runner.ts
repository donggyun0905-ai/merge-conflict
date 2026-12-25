import type { PyodideAPI } from 'pyodide'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { execute } from './execute'
import type { PyFile, PyResult } from './execute'

/** What Python can see of the disk: the home folder and the server's folders, without Git internals. */
const MOUNTS = [HOME, '/srv', '/var/log', '/tmp']
const MAX_FILE = 1_000_000

async function collect(disk: Disk, dir: string, out: PyFile[], dirs: string[]) {
  if (!(await disk.isDir(dir))) return
  const names = await disk.pfs.readdir(dir)
  if (!names.length) dirs.push(dir)
  for (const name of names) {
    if (name === '.git' || name === 'node_modules') continue
    const path = `${dir}/${name}`
    if (await disk.isDir(path)) await collect(disk, path, out, dirs)
    else if ((await disk.pfs.stat(path)).size <= MAX_FILE) {
      // A file whose contents can't be read (the browser disk can lose them) is left out rather than failing the run.
      const text: unknown = await disk.readText(path).catch(() => null)
      if (typeof text === 'string') out.push({ path, text })
    }
  }
}

/** Where CI jobs check a commit out (CI_DIR in ci/engine.ts). */
const CI_WORK = '/var/lib/mc/ci/work/'

const mounted = (path: string) => MOUNTS.some((m) => path === m || path.startsWith(m + '/'))

export interface RunOptions {
  argv: string[]
  cwd: string
  stdin?: string
  /** Files only Python sees (outside the mirrored folders, e.g. under /tmp); never written back. */
  extraFiles?: PyFile[]
  /** Called once if the interpreter still has to be downloaded. */
  onLoading?: () => void
  timeoutMs?: number
  /** Environment variables for this run only. */
  env?: Record<string, string>
  /** More top-level folders the run reads and writes, never written back (a container's own files). */
  roots?: string[]
}

// ── Browser: a Web Worker, so an endless loop can be stopped. ──
let worker: Worker | null = null
let workerReady = false

function startWorker(): Worker {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  workerReady = false
  w.addEventListener('message', (e: MessageEvent<{ type: string }>) => {
    if (e.data.type === 'ready') workerReady = true
  })
  return w
}

function inWorker(req: Parameters<typeof execute>[1], opts: RunOptions): Promise<PyResult> {
  if (!worker) worker = startWorker()
  if (!workerReady) opts.onLoading?.()
  const w = worker
  const timeoutMs = opts.timeoutMs ?? 10_000
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const finish = (r: PyResult) => {
      if (timer) clearTimeout(timer)
      w.removeEventListener('message', onMessage)
      resolve(r)
    }
    const onMessage = (
      e: MessageEvent<
        { type: 'ready' } | { type: 'load-error'; message: string } | { type: 'result'; result: PyResult }
      >,
    ) => {
      const d = e.data
      if (d.type === 'ready') {
        // The clock for an endless loop starts once Python is loaded, not while it downloads.
        timer = setTimeout(() => {
          w.terminate()
          worker = null
          finish({
            stdout: '',
            stderr: `시간 초과 (${timeoutMs / 1000}초) — 끝나지 않는 반복문은 아닐까요?`,
            exitCode: 124,
            changed: [],
            timedOut: true,
          })
        }, timeoutMs)
      } else if (d.type === 'load-error') {
        w.terminate()
        worker = null
        finish({ stdout: '', stderr: `Python을 불러오지 못했어요: ${d.message}`, exitCode: 1, changed: [] })
      } else finish(d.result)
    }
    w.addEventListener('message', onMessage)
    // Already loaded: no 'ready' message will come, so start the clock now.
    if (workerReady) onMessage(new MessageEvent('message', { data: { type: 'ready' } }))
    w.postMessage(req)
  })
}

// ── Tests (Node): the interpreter from node_modules, in place. ──
let local: Promise<PyodideAPI> | null = null
async function inPlace(req: Parameters<typeof execute>[1]): Promise<PyResult> {
  local ??= import('pyodide').then((m) => m.loadPyodide())
  return execute(await local, req)
}

/** The browser's Python numbers OS errors its own way (Emscripten); show the numbers Linux uses. */
const LINUX_ERRNO: Record<string, number> = { 2: 13, 20: 17, 31: 21, 44: 2, 54: 20, 55: 39 }
export const linuxErrno = (text: string) =>
  text.replace(/\[Errno (\d+)\]/g, (m, n: string) => (LINUX_ERRNO[n] ? `[Errno ${LINUX_ERRNO[n]}]` : m))

/** Run a Python program against a disk: files go in, what it wrote comes back onto the disk. */
export function runPython(disk: Disk, opts: RunOptions): Promise<PyResult> {
  return run(disk, opts)
}

/**
 * Run a notebook cell (or a line at the interactive prompt) in the kernel, which keeps its variables
 * from cell to cell. Files work like a script run: the disk goes in, what the cell wrote comes back.
 */
export function runCell(
  disk: Disk,
  opts: { code: string; cwd: string; reset?: boolean; onLoading?: () => void; timeoutMs?: number },
): Promise<PyResult> {
  return run(
    disk,
    { argv: [], cwd: opts.cwd, onLoading: opts.onLoading, timeoutMs: opts.timeoutMs },
    {
      code: opts.code,
      reset: !!opts.reset,
    },
  )
}

/** Run a program that needs no disk (the contest judge): stdin in, stdout out. */
export function runProgram(req: { code: string; stdin: string; timeoutMs?: number; onLoading?: () => void }) {
  const r = { argv: ['-c', req.code], cwd: '/tmp', files: [], stdin: req.stdin }
  return typeof Worker === 'undefined'
    ? inPlace(r)
    : inWorker(r, { argv: r.argv, cwd: r.cwd, timeoutMs: req.timeoutMs, onLoading: req.onLoading })
}

async function run(disk: Disk, opts: RunOptions, cell?: { code: string; reset: boolean }): Promise<PyResult> {
  const files: PyFile[] = []
  const dirs: string[] = []
  for (const m of MOUNTS) await collect(disk, m, files, dirs)
  // A CI job runs in its own checkout, outside the mirrored folders (ci/engine.ts); its files stay there.
  if (opts.cwd.startsWith(CI_WORK) && (await disk.isDir(opts.cwd))) await collect(disk, opts.cwd, files, dirs)
  const req = {
    argv: opts.argv,
    cwd: opts.cwd,
    files: [...files, ...(opts.extraFiles ?? [])],
    dirs,
    stdin: opts.stdin ?? '',
    ...(opts.env ? { env: opts.env } : {}),
    ...(opts.roots ? { roots: opts.roots } : {}),
    ...(cell ? { cell } : {}),
  }
  const result = typeof Worker === 'undefined' ? await inPlace(req) : await inWorker(req, opts)
  result.stderr = linuxErrno(result.stderr)
  for (const f of result.changed) {
    if (!mounted(f.path)) continue
    await disk.mkdirp(f.path.slice(0, f.path.lastIndexOf('/')))
    await disk.writeText(f.path, f.text)
  }
  for (const path of result.removed ?? []) if (mounted(path)) await disk.pfs.unlink(path).catch(() => {})
  return result
}
