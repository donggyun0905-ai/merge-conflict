import type { PyodideAPI } from 'pyodide'
import { AIRFLOW_FILES } from './airflowShim'
import { PANDAS_FILES } from './pandasShim'
import { PYSPARK_FILES } from './pysparkShim'
import { PYTEST_DIR, PYTEST_FILES } from './pytestShim'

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
  /** Empty folders to make too (a script may write into an output folder that has no files yet). */
  dirs?: string[]
  stdin: string
  /** A notebook cell or a line typed at the interactive prompt, run in the kernel that keeps its variables. */
  cell?: { code: string; reset: boolean }
  /** Environment variables for this run only (a container's ENV and -e). */
  env?: Record<string, string>
  /** More top-level folders the run reads and writes (a container's /app, its volumes). */
  roots?: string[]
}

/** One variable in the kernel, for the notebook's variable list. */
export interface PyVar {
  name: string
  type: string
  /** len() when it has one. */
  size: number | null
  preview: string
}

export interface CellOutcome {
  /** repr of the last expression, like Jupyter's Out[n] (null when there is none or it is None). */
  result: string | null
  vars: PyVar[]
  /** The cell's number (In [n]). */
  n: number
  /** The kernel started fresh for this cell (its variables were lost: first run, or a restart). */
  fresh: boolean
}

export interface PyResult {
  stdout: string
  stderr: string
  exitCode: number
  /** Files the program created or changed. */
  changed: PyFile[]
  /** Files that were there before the run and are gone after it (os.remove, shutil.rmtree, overwrite modes). */
  removed?: string[]
  timedOut?: boolean
  cell?: CellOutcome
}

// Runs the script like `python3 script.py` would: as __main__, with its folder on the import path.
// Tracebacks skip the frames of this wrapper and runpy so they start at the player's code.
const WRAPPER = `
import sys, io, os, runpy, traceback
class __McKeepOpen(io.TextIOBase):
    # Some programs close sys.stdout when done (python -m json.tool does); the next run still needs it.
    def __init__(self, real):
        self.real = real
    def write(self, s):
        return self.real.write(s)
    def flush(self):
        self.real.flush()
    def close(self):
        self.real.flush()
    def writable(self):
        return True
    @property
    def encoding(self):
        return 'utf-8'
    def isatty(self):
        return False
__mc_out, __mc_err = sys.stdout, sys.stderr
def __mc_streams():
    sys.stdout, sys.stderr = __McKeepOpen(__mc_out), __McKeepOpen(__mc_err)
def __mc_run(argv, stdin_text):
    __mc_streams()
    sys.argv = list(argv)
    sys.stdin = io.StringIO(stdin_text)
    before = set(sys.modules)
    # Folders come and go between runs (they are mirrored again each time): nothing remembered about them holds.
    path = list(sys.path)
    for p in [p for p in sys.path_importer_cache if not p.startswith('/') or p.startswith(('/home', '/srv', '/var', '/tmp'))]:
        del sys.path_importer_cache[p]
    inline = sys.argv[0] == '-c'
    module = sys.argv[0] == '-m'
    sys.path.insert(0, os.getcwd() if inline or module else os.path.dirname(os.path.abspath(sys.argv[0])))
    code = 0
    try:
        if inline:
            sys.argv = ['-c'] + sys.argv[2:]
            exec(compile(argv[1], '<string>', 'exec'), {'__name__': '__main__'})
        elif module:
            sys.argv = [argv[1]] + list(argv[2:])
            runpy.run_module(argv[1], run_name='__main__', alter_sys=True)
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
        # The program may have added its own folders in front (sys.path.insert(0, 'dags')).
        sys.path[:] = path
        for name in set(sys.modules) - before:
            del sys.modules[name]
    return code

# The notebook kernel: one namespace that lives across cells (until a restart).
__mc_ns = None
__mc_count = 0
def __mc_repr(v):
    import pprint
    text = pprint.pformat(v, width=88, sort_dicts=False) if isinstance(v, (dict, list, tuple, set)) else repr(v)
    return text if len(text) <= 5000 else text[:5000] + ' …'
def __mc_vars():
    import types
    out = []
    for k, v in list(__mc_ns.items()):
        if k.startswith('_') or isinstance(v, types.ModuleType):
            continue
        try:
            size = len(v) if hasattr(v, '__len__') and not isinstance(v, type) else None
        except Exception:
            size = None
        try:
            preview = repr(v)
        except Exception:
            preview = '<repr 실패>'
        out.append({'name': k, 'type': type(v).__name__, 'size': size, 'preview': preview[:80]})
    return out[:100]
def __mc_cell(code, reset):
    global __mc_ns, __mc_count
    import ast, json, linecache
    __mc_streams()
    fresh = __mc_ns is None or reset
    if fresh:
        __mc_ns = {'__name__': '__main__', '__builtins__': __builtins__}
        __mc_count = 0
    __mc_count += 1
    name = '<In [%d]>' % __mc_count
    linecache.cache[name] = (len(code), None, code.splitlines(True), name)
    sys.argv = ['']
    sys.stdin = io.StringIO('')
    cwd = os.getcwd()
    if cwd not in sys.path:
        sys.path.insert(0, cwd)
    # The player's own modules are read again, so an edited file is picked up.
    for mod_name, mod in list(sys.modules.items()):
        f = getattr(mod, '__file__', None) or ''
        if f.startswith('/home') or f.startswith('/srv'):
            del sys.modules[mod_name]
    result = None
    code_ = 0
    try:
        tree = ast.parse(code, name, 'exec')
        last = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last = ast.Expression(tree.body.pop().value)
        exec(compile(tree, name, 'exec'), __mc_ns)
        if last is not None:
            v = eval(compile(last, name, 'eval'), __mc_ns)
            if v is not None:
                __mc_ns['_'] = v
                result = __mc_repr(v)
    except SystemExit:
        pass
    except BaseException as e:
        tb = e.__traceback__
        while tb is not None and not (tb.tb_frame.f_code.co_filename.startswith('<In') or tb.tb_frame.f_code.co_filename.startswith('/home')):
            tb = tb.tb_next
        traceback.print_exception(type(e), e, tb)
        code_ = 1
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
    return json.dumps({'code': code_, 'result': result, 'vars': __mc_vars(), 'n': __mc_count, 'fresh': fresh})
`

/** Folders mirrored from the game's disk (everything else in Python's file system is its own). */
const ROOT_DIRS = ['/home', '/srv', '/var', '/tmp']
/** Folders earlier runs added (containers): cleared before every run like the others. */
const extraRoots = new Set<string>()
/** Python's own folders (and the shims') are never a run's folder: they would be wiped. */
const SYSTEM_DIRS = [
  'bin',
  'dev',
  'etc',
  'lib',
  'lib64',
  'opt',
  'proc',
  'sbin',
  'sys',
  'tmp',
  'usr',
  'home',
  'srv',
  'var',
]
export const freeRoot = (root: string) => /^\/[^/]+$/.test(root) && !SYSTEM_DIRS.includes(root.slice(1))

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
    // pytest, pyspark, airflow and pandas are "installed" for every run: import pytest, python3 -m pytest, import pyspark work.
    for (const f of [...PYTEST_FILES, ...PYSPARK_FILES, ...AIRFLOW_FILES, ...PANDAS_FILES]) {
      py.FS.mkdirTree(f.path.slice(0, f.path.lastIndexOf('/')))
      py.FS.writeFile(f.path, f.text)
    }
    py.runPython(`import sys\nif '${PYTEST_DIR}' not in sys.path: sys.path.append('${PYTEST_DIR}')`)
    wrapped.add(py)
  }
  // Out of the previous run's folders first: a folder in use cannot be removed.
  py.FS.chdir('/')
  for (const root of req.roots ?? []) if (freeRoot(root)) extraRoots.add(root)
  for (const root of [...ROOT_DIRS, ...extraRoots]) removeTree(py, root)
  for (const d of req.dirs ?? []) py.FS.mkdirTree(d)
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
  let exitCode: number
  let cell: CellOutcome | undefined
  if (req.cell) {
    const runCell = py.globals.get('__mc_cell') as (code: string, reset: boolean) => string
    const out = JSON.parse(runCell(req.cell.code, req.cell.reset)) as CellOutcome & { code: number }
    exitCode = out.code
    cell = { result: out.result, vars: out.vars, n: out.n, fresh: out.fresh }
  } else {
    if (req.env)
      py.runPython(
        `import os as __mc_os, json as __mc_json\n__mc_saved_env = dict(__mc_os.environ)\n__mc_os.environ.update(__mc_json.loads(${JSON.stringify(JSON.stringify(req.env))}))`,
      )
    const run = py.globals.get('__mc_run') as (argv: string[], stdin: string) => number
    const argv = py.toPy(req.argv)
    try {
      exitCode = run(argv, req.stdin)
    } finally {
      argv.destroy()
      if (req.env) py.runPython('__mc_os.environ.clear()\n__mc_os.environ.update(__mc_saved_env)')
    }
  }

  const before = new Map(req.files.map((f) => [f.path, f.text]))
  const after = new Map<string, string>()
  for (const root of [...ROOT_DIRS, ...(req.roots ?? []).filter(freeRoot)]) walk(py, root, after)
  const changed = [...after].filter(([p, t]) => before.get(p) !== t).map(([path, text]) => ({ path, text }))
  const removed = [...before.keys()].filter((p) => !after.has(p))
  return { stdout, stderr, exitCode, changed, removed, ...(cell ? { cell } : {}) }
}

/** For tests: forget which interpreters already have the wrapper. */
export function resetExecute() {
  wrapped = new WeakSet()
}
