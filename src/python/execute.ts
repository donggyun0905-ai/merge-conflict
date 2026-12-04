import type { PyodideAPI } from 'pyodide'

/** The Pyodide release the game runs; the browser loads it from the CDN, tests from node_modules. */
export const PYODIDE_VERSION = '314.0.8'
export const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

export interface PyFile {
  path: string
  text: string
}

export interface PyRequest {
  /** `['script.py', ...args]`, or `['-c', code]`. */
  argv: string[]
  cwd: string
  /** Text files copied into Python's file system before the run. */
  files: PyFile[]
  stdin: string
}

export interface PyResult {
  stdout: string
  stderr: string
  exitCode: number
  /** Files the program created or changed. */
  changed: PyFile[]
  timedOut?: boolean
}

// Runs the script like `python3 script.py` would: as __main__, with its folder on the import path.
// Tracebacks skip the frames of this wrapper and runpy so they start at the player's code.
const WRAPPER = `
import sys, io, os, runpy, traceback
def __mc_run(argv, stdin_text):
    sys.argv = list(argv)
    sys.stdin = io.StringIO(stdin_text)
    before = set(sys.modules)
    inline = sys.argv[0] == '-c'
    sys.path.insert(0, os.getcwd() if inline else os.path.dirname(os.path.abspath(sys.argv[0])))
    code = 0
    try:
        if inline:
            sys.argv = ['-c'] + sys.argv[2:]
            exec(compile(argv[1], '<string>', 'exec'), {'__name__': '__main__'})
        else:
            runpy.run_path(sys.argv[0], run_name='__main__')
    except SystemExit as e:
        if e.code is None:
            code = 0
        elif isinstance(e.code, int):
            code = e.code
        else:
            print(e.code, file=sys.stderr)
            code = 1
    except BaseException as e:
        tb = e.__traceback__
        while tb is not None and not (tb.tb_frame.f_code.co_filename.startswith('/home') or tb.tb_frame.f_code.co_filename == '<string>'):
            tb = tb.tb_next
        traceback.print_exception(type(e), e, tb)
        code = 1
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        sys.path.pop(0)
        for name in set(sys.modules) - before:
            del sys.modules[name]
    return code
`

/** Folders mirrored from the game's disk (everything else in Python's file system is its own). */
const ROOT_DIRS = ['/home', '/srv', '/var']

function walk(py: PyodideAPI, dir: string, out: Map<string, string>) {
  let names: string[]
  try {
    names = py.FS.readdir(dir) as string[]
  } catch {
    return
  }
  for (const name of names) {
    if (name === '.' || name === '..' || name === '__pycache__') continue
    const path = `${dir}/${name}`
    const { mode } = py.FS.stat(path)
    if (py.FS.isDir(mode)) walk(py, path, out)
    else out.set(path, py.FS.readFile(path, { encoding: 'utf8' }) as string)
  }
}

function removeTree(py: PyodideAPI, dir: string) {
  let names: string[]
  try {
    names = py.FS.readdir(dir) as string[]
  } catch {
    return
  }
  for (const name of names) {
    if (name === '.' || name === '..') continue
    const path = `${dir}/${name}`
    if (py.FS.isDir(py.FS.stat(path).mode)) {
      removeTree(py, path)
      py.FS.rmdir(path)
    } else py.FS.unlink(path)
  }
}

let wrapped = new WeakSet<PyodideAPI>()

/** One run of a Python program in a loaded interpreter. Leaves no files behind for the next run. */
export async function execute(py: PyodideAPI, req: PyRequest): Promise<PyResult> {
  if (!wrapped.has(py)) {
    py.runPython(WRAPPER)
    wrapped.add(py)
  }
  // Out of the previous run's folders first: a folder in use cannot be removed.
  py.FS.chdir('/')
  for (const root of ROOT_DIRS) removeTree(py, root)
  for (const f of req.files) {
    py.FS.mkdirTree(f.path.slice(0, f.path.lastIndexOf('/')) || '/')
    py.FS.writeFile(f.path, f.text)
  }
  py.FS.mkdirTree(req.cwd)
  py.FS.chdir(req.cwd)

  let stdout = ''
  let stderr = ''
  py.setStdout({ write: (b: Uint8Array) => ((stdout += new TextDecoder().decode(b)), b.length) })
  py.setStderr({ write: (b: Uint8Array) => ((stderr += new TextDecoder().decode(b)), b.length) })
  const run = py.globals.get('__mc_run') as (argv: string[], stdin: string) => number
  const argv = py.toPy(req.argv)
  let exitCode: number
  try {
    exitCode = run(argv, req.stdin)
  } finally {
    argv.destroy()
  }

  const before = new Map(req.files.map((f) => [f.path, f.text]))
  const after = new Map<string, string>()
  for (const root of ROOT_DIRS) walk(py, root, after)
  const changed = [...after].filter(([p, t]) => before.get(p) !== t).map(([path, text]) => ({ path, text }))
  return { stdout, stderr, exitCode, changed }
}

/** For tests: forget which interpreters already have the wrapper. */
export function resetExecute() {
  wrapped = new WeakSet()
}
