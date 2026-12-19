/**
 * A small pytest for the browser's Python (Pyodide ships no pytest). It collects test_*.py and
 * *_test.py, runs test functions and Test classes, supports fixtures (tmp_path, capsys, monkeypatch,
 * conftest.py and @pytest.fixture with yield), @pytest.mark.parametrize / skip / skipif / xfail,
 * pytest.raises / approx / fail / skip, the -q -v -x -k options, file::name selection and pytest-randomly
 * (`-p randomly --randomly-seed=N`, files then tests ordered by the `fnv` hash in ci/engine.ts), and prints
 * results the way pytest 8 does, including `assert 3 == 4` for a failed comparison.
 */
export const PYTEST_DIR = '/opt/mc'
export const PYTEST_VERSION = '8.3.4'

const INIT = String.raw`
import sys, os, io, re, time, inspect, traceback, importlib.util, ast, math, contextlib, shutil, tempfile, pathlib

__version__ = '${PYTEST_VERSION}'


class _Outcome(BaseException):
    def __init__(self, msg=''):
        super().__init__(msg)
        self.msg = msg


class Skipped(_Outcome):
    pass


class Failed(_Outcome):
    pass


class XFailed(_Outcome):
    pass


def skip(reason=''):
    raise Skipped(reason)


def fail(reason='', pytrace=True):
    raise Failed(reason)


def xfail(reason=''):
    raise XFailed(reason)


class RaisesContext:
    def __init__(self, expected, match=None):
        self.expected = expected
        self.match = match
        self.value = None
        self.type = None

    def __enter__(self):
        return self

    def __exit__(self, kind, value, tb):
        if kind is None:
            names = self.expected.__name__ if isinstance(self.expected, type) else ', '.join(e.__name__ for e in self.expected)
            raise Failed('DID NOT RAISE ' + names)
        if not issubclass(kind, self.expected):
            return False
        self.value = value
        self.type = kind
        if self.match is not None and not re.search(self.match, str(value)):
            raise Failed("Regex pattern did not match.\n Regex: %r\n Input: %r" % (self.match, str(value)))
        return True


def raises(expected, *args, match=None, **kwargs):
    ctx = RaisesContext(expected, match)
    if args:
        with ctx:
            args[0](*args[1:], **kwargs)
        return ctx
    return ctx


class _Approx:
    def __init__(self, expected, rel=None, abs=None):
        self.expected = expected
        self.rel = 1e-6 if rel is None else rel
        self.abs = 1e-12 if abs is None else abs

    def _close(self, a, b):
        if isinstance(a, (list, tuple)):
            return isinstance(b, (list, tuple)) and len(a) == len(b) and all(self._close(x, y) for x, y in zip(a, b))
        if isinstance(a, dict):
            return isinstance(b, dict) and a.keys() == b.keys() and all(self._close(a[k], b[k]) for k in a)
        try:
            return math.isclose(a, b, rel_tol=self.rel, abs_tol=self.abs)
        except TypeError:
            return a == b

    def __eq__(self, other):
        return self._close(self.expected, other)

    def __repr__(self):
        return 'approx(%r)' % (self.expected,)


def approx(expected, rel=None, abs=None):
    return _Approx(expected, rel, abs)


class _Mark:
    def __init__(self, name, args=(), kwargs=None):
        self.name = name
        self.args = args
        self.kwargs = kwargs or {}

    def __call__(self, *args, **kwargs):
        configured = bool(self.args or self.kwargs)
        if len(args) == 1 and callable(args[0]) and not kwargs and (configured or self.name != 'parametrize'):
            fn = args[0]
            fn.__dict__.setdefault('pytestmark', []).append(self)
            return fn
        return _Mark(self.name, args, kwargs)


class _MarkGen:
    def __getattr__(self, name):
        return _Mark(name)


mark = _MarkGen()


def _marks(fn, cls=None):
    out = list(getattr(fn, 'pytestmark', []))
    if cls is not None:
        out += list(getattr(cls, 'pytestmark', []))
    return out


def fixture(fn=None, *, scope='function', autouse=False, params=None, name=None):
    def wrap(f):
        f._pytest_fixture = {'scope': scope, 'autouse': autouse, 'name': name or f.__name__}
        return f
    return wrap(fn) if fn is not None else wrap


class CaptureResult(tuple):
    @property
    def out(self):
        return self[0]

    @property
    def err(self):
        return self[1]


class CaptureFixture:
    def __init__(self):
        self._out = io.StringIO()
        self._err = io.StringIO()
        self._saved = (sys.stdout, sys.stderr)
        sys.stdout, sys.stderr = self._out, self._err

    def readouterr(self):
        r = CaptureResult((self._out.getvalue(), self._err.getvalue()))
        self._out.seek(0)
        self._out.truncate()
        self._err.seek(0)
        self._err.truncate()
        return r

    def _close(self):
        sys.stdout, sys.stderr = self._saved


class MonkeyPatch:
    def __init__(self):
        self._undo = []

    def setattr(self, target, name, value=None, raising=True):
        if isinstance(target, str):
            mod, _, attr = target.rpartition('.')
            value = name
            target = importlib.import_module(mod)
            name = attr
        old = getattr(target, name, None)
        self._undo.append(lambda: setattr(target, name, old))
        setattr(target, name, value)

    def setitem(self, d, key, value):
        had = key in d
        old = d.get(key)
        self._undo.append(lambda: d.__setitem__(key, old) if had else d.pop(key, None))
        d[key] = value

    def setenv(self, name, value):
        self.setitem(os.environ, name, str(value))

    def delenv(self, name, raising=True):
        if name in os.environ:
            old = os.environ[name]
            self._undo.append(lambda: os.environ.__setitem__(name, old))
            del os.environ[name]

    def chdir(self, path):
        old = os.getcwd()
        self._undo.append(lambda: os.chdir(old))
        os.chdir(path)

    def undo(self):
        for f in reversed(self._undo):
            f()
        self._undo = []


import importlib
W = 80


def _line(text='', ch='='):
    if not text:
        return ch * W
    return (' ' + text + ' ').center(W, ch)


def _rel(path):
    try:
        return os.path.relpath(path)
    except ValueError:
        return path


def _collect_files(args):
    targets = args or ['.']
    out = []
    for t in targets:
        path, _, name = t.partition('::')
        if os.path.isdir(path):
            for root, dirs, files in os.walk(path):
                dirs[:] = sorted(d for d in dirs if not d.startswith('.') and d != '__pycache__')
                for f in sorted(files):
                    if f.endswith('.py') and (f.startswith('test_') or f.endswith('_test.py')):
                        out.append((os.path.join(root, f), None))
        elif os.path.isfile(path):
            out.append((path, name or None))
        else:
            out.append((path, 'missing'))
    return out


def _conftest_fixtures(path):
    found = {}
    d = os.path.dirname(os.path.abspath(path))
    chain = []
    while True:
        c = os.path.join(d, 'conftest.py')
        if os.path.isfile(c):
            chain.append(c)
        parent = os.path.dirname(d)
        if parent == d or not d.startswith(os.path.abspath(os.getcwd())):
            break
        d = parent
    for c in reversed(chain):
        mod = _load(c)
        found.update(_fixtures_in(mod))
    return found


def _fixtures_in(mod):
    return {f._pytest_fixture['name']: f for f in vars(mod).values() if callable(f) and hasattr(f, '_pytest_fixture')}


_loaded = {}


def _load(path):
    path = os.path.abspath(path)
    if path in _loaded:
        return _loaded[path]
    name = 'mc_test_' + re.sub(r'\W', '_', path)
    folder = os.path.dirname(path)
    if folder not in sys.path:
        sys.path.insert(0, folder)
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    _loaded[path] = mod
    return mod


class Item:
    def __init__(self, file, name, fn, cls=None, params=None, fixtures=None):
        self.file = file
        self.name = name
        self.fn = fn
        self.cls = cls
        self.params = params or {}
        self.fixtures = fixtures or {}

    @property
    def nodeid(self):
        cls = self.cls.__name__ + '::' if self.cls else ''
        return _rel(self.file) + '::' + cls + self.name


def _expand(file, fn, cls, fixtures):
    items = [Item(file, fn.__name__, fn, cls, {}, fixtures)]
    for m in reversed([m for m in _marks(fn) if m.name == 'parametrize']):
        names, values = m.args[0], m.args[1]
        names = [n.strip() for n in names.split(',')] if isinstance(names, str) else list(names)
        ids = m.kwargs.get('ids')
        nxt = []
        for it in items:
            for i, v in enumerate(values):
                vals = v if len(names) > 1 else (v,)
                label = ids[i] if ids else '-'.join(_id(x, n, i) for x, n in zip(vals, names))
                base = it.name if '[' not in it.name else it.name[: it.name.index('[')]
                prev = it.name[len(base) + 1 : -1] if '[' in it.name else ''
                name = '%s[%s]' % (base, label + ('-' + prev if prev else ''))
                nxt.append(Item(file, name, fn, cls, {**it.params, **dict(zip(names, vals))}, fixtures))
        items = nxt
    return items


def _id(v, name, i):
    if isinstance(v, (int, float, bool)) or v is None:
        return str(v)
    if isinstance(v, str):
        return v if v.isprintable() and len(v) <= 20 else name + str(i)
    return name + str(i)


def _items_in(path, only):
    mod = _load(path)
    fixtures = {**_conftest_fixtures(path), **_fixtures_in(mod)}
    out = []
    for name, obj in list(vars(mod).items()):
        if name.startswith('test') and inspect.isfunction(obj) and obj.__module__ == mod.__name__:
            out += _expand(path, obj, None, fixtures)
        elif name.startswith('Test') and inspect.isclass(obj) and '__init__' not in vars(obj):
            for mname, m in vars(obj).items():
                if mname.startswith('test') and inspect.isfunction(m):
                    out += _expand(path, m, obj, fixtures)
    if only:
        out = [i for i in out if i.name == only or i.name.startswith(only + '[') or (i.cls and only.startswith(i.cls.__name__) and (only == i.cls.__name__ or only.endswith('::' + i.name)))]
    return out


def _keyword_match(expr, item):
    words = set(re.findall(r'[A-Za-z_][\w]*', item.nodeid))
    text = item.nodeid

    def has(word):
        return word in text

    py = re.sub(r'[A-Za-z_][\w\[\]-]*', lambda m: m.group(0) if m.group(0) in ('and', 'or', 'not') else 'has(%r)' % m.group(0), expr)
    try:
        return bool(eval(py, {'has': has}))
    except Exception:
        return expr in text


class _Ctx:
    def __init__(self, fixtures):
        self.fixtures = fixtures
        self.values = {}
        self.finalizers = []
        self.tmp = None

    def get(self, name, item):
        if name in self.values:
            return self.values[name]
        if name in item.params:
            return item.params[name]
        if name == 'tmp_path':
            self.tmp = tempfile.mkdtemp(prefix='pytest-')
            v = pathlib.Path(self.tmp)
        elif name == 'tmpdir':
            v = self.get('tmp_path', item)
        elif name == 'capsys':
            v = CaptureFixture()
            self.finalizers.append(v._close)
        elif name == 'monkeypatch':
            v = MonkeyPatch()
            self.finalizers.append(v.undo)
        elif name == 'request':
            v = item
        elif name in self.fixtures:
            f = self.fixtures[name]
            args = [self.get(a, item) for a in inspect.signature(f).parameters]
            r = f(*args)
            if inspect.isgenerator(r):
                v = next(r)

                def done(g=r):
                    try:
                        next(g)
                    except StopIteration:
                        pass
                self.finalizers.append(done)
            else:
                v = r
        else:
            raise LookupError("fixture '%s' not found" % name)
        self.values[name] = v
        return v

    def close(self):
        for f in reversed(self.finalizers):
            f()
        if self.tmp:
            shutil.rmtree(self.tmp, ignore_errors=True)


def _explain(exc, tb):
    """pytest's assertion message: the comparison with its values, from the failing assert line."""
    frame_tb = tb
    while frame_tb and frame_tb.tb_next:
        frame_tb = frame_tb.tb_next
    if not frame_tb:
        return None
    frame = frame_tb.tb_frame
    try:
        lines = open(frame.f_code.co_filename).read().splitlines()
        src = lines[frame_tb.tb_lineno - 1].strip()
        node = ast.parse(src).body[0]
    except Exception:
        return None
    if not isinstance(node, ast.Assert):
        return None
    test = node.test
    env = dict(frame.f_globals)
    env.update(frame.f_locals)
    if isinstance(test, ast.Compare) and len(test.ops) == 1:
        try:
            left = eval(compile(ast.Expression(test.left), '<assert>', 'eval'), env)
            right = eval(compile(ast.Expression(test.comparators[0]), '<assert>', 'eval'), env)
        except Exception:
            return None
        ops = {ast.Eq: '==', ast.NotEq: '!=', ast.Lt: '<', ast.LtE: '<=', ast.Gt: '>', ast.GtE: '>=', ast.In: 'in', ast.NotIn: 'not in', ast.Is: 'is', ast.IsNot: 'is not'}
        msg = ['assert %r %s %r' % (left, ops.get(type(test.ops[0]), '?'), right)]
        for side, val in ((test.left, left), (test.comparators[0], right)):
            if isinstance(side, ast.Call):
                msg.append(' +  where %r = %s' % (val, ast.unparse(side)))
        return msg
    try:
        val = eval(compile(ast.Expression(test), '<assert>', 'eval'), env)
    except Exception:
        return None
    text = ast.unparse(test)
    if isinstance(test, ast.Call):
        return ['assert %r' % (val,), ' +  where %r = %s' % (val, text)]
    return ['assert %s' % (text if repr(val) == text else repr(val),)]


def _failure_text(item, exc):
    tb = exc.__traceback__
    while tb and tb.tb_frame.f_code.co_filename == __file__:
        tb = tb.tb_next
    out = []
    frames = traceback.extract_tb(tb)
    user = [f for f in frames if not f.filename.startswith('${PYTEST_DIR}')]
    for i, fr in enumerate(user):
        last = i == len(user) - 1
        try:
            lines = open(fr.filename).read().splitlines()
        except Exception:
            lines = []
        if i == 0 and lines:
            start = fr.lineno - 1
            while start > 0 and not lines[start].lstrip().startswith('def '):
                start -= 1
            for n in range(start, fr.lineno - 1):
                out.append('    ' + lines[n])
        pad = ''
        if lines:
            src = lines[fr.lineno - 1]
            out.append('>   ' + src)
            pad = ' ' * (len(src) - len(src.lstrip()))
        if last:
            if isinstance(exc, AssertionError):
                why = None if str(exc) else _explain(exc, tb)
                if str(exc):
                    out.append('E   ' + pad + 'AssertionError: ' + str(exc))
                for w in why or ([] if str(exc) else ['AssertionError']):
                    out.append('E   ' + pad + w)
            elif isinstance(exc, Failed):
                out.append('E   ' + pad + 'Failed: ' + exc.msg)
            else:
                for l in traceback.format_exception_only(type(exc), exc):
                    for ll in l.rstrip().splitlines():
                        out.append('E   ' + pad + ll)
        out.append('')
        out.append('%s:%d: %s' % (_rel(fr.filename), fr.lineno, type(exc).__name__ if last else 'in ' + fr.name))
        if not last:
            out.append('')
    return out


def _short(exc):
    if isinstance(exc, AssertionError):
        why = _explain(exc, exc.__traceback__) if not str(exc) else None
        return 'AssertionError: ' + str(exc) if str(exc) else (why[0] if why else 'AssertionError')
    if isinstance(exc, Failed):
        return 'Failed: ' + exc.msg
    return '%s: %s' % (type(exc).__name__, exc)


def _fnv(text):
    h = 0x811C9DC5
    for b in text.encode('utf-8'):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def _shuffled(items, seed):
    # pytest-randomly: test files in a seeded order, then the tests inside each file (same seed, same order).
    files = []
    for it in items:
        if it.file not in files:
            files.append(it.file)
    files.sort(key=lambda f: _fnv('%d:%s' % (seed, _rel(f))))
    out = []
    for f in files:
        out += sorted((it for it in items if it.file == f), key=lambda it: _fnv('%d:%s' % (seed, it.nodeid)))
    return out


def main(args=None):
    args = list(sys.argv[1:] if args is None else args)
    quiet = verbose = 0
    exitfirst = False
    keyword = None
    randomly = False
    seed = None
    paths = []
    i = 0
    while i < len(args):
        a = args[i]
        if a in ('-q', '--quiet'):
            quiet += 1
        elif a in ('-v', '--verbose'):
            verbose += 1
        elif a in ('-x', '--exitfirst'):
            exitfirst = True
        elif a == '-k':
            i += 1
            keyword = args[i] if i < len(args) else ''
        elif a.startswith('-k') and len(a) > 2:
            keyword = a[2:]
        elif a == '-p':
            i += 1
            plugin = args[i] if i < len(args) else ''
            if plugin == 'randomly':
                randomly = True
            elif plugin == 'no:randomly':
                randomly = False
        elif a == '--randomly-seed':
            i += 1
            seed = args[i] if i < len(args) else ''
        elif a.startswith('--randomly-seed='):
            seed = a.split('=', 1)[1]
        elif a in ('--version', '-V'):
            print('pytest ' + __version__)
            return 0
        elif a.startswith('-'):
            print('ERROR: usage: pytest [options] [file_or_dir] [file_or_dir] [...]', file=sys.stderr)
            print('pytest: error: unrecognized arguments: ' + a, file=sys.stderr)
            return 4
        else:
            paths.append(a)
        i += 1

    started = time.time()
    items, errors = [], []
    for path, only in _collect_files(paths):
        if only == 'missing':
            print('ERROR: file or directory not found: ' + path)
            print()
            print(_line('no tests ran in %.2fs' % (time.time() - started)))
            return 4
        try:
            items += _items_in(path, only)
        except BaseException as e:
            errors.append((path, e))
    if keyword:
        deselected = [it for it in items if not _keyword_match(keyword, it)]
        items = [it for it in items if _keyword_match(keyword, it)]
    else:
        deselected = []
    if randomly:
        if seed is None or not str(seed).isdigit():
            print('ERROR: --randomly-seed 는 숫자예요 (예: --randomly-seed=1307)', file=sys.stderr)
            return 4
        seed = int(seed)
        items = _shuffled(items, seed)

    if quiet == 0:
        print(_line('test session starts'))
        print('platform emscripten -- Python %s, pytest-%s' % (sys.version.split()[0], __version__))
        print('rootdir: ' + os.getcwd())
        if randomly:
            print('Using --randomly-seed=%d' % seed)
        msg = 'collected %d item%s' % (len(items) + len(deselected), '' if len(items) + len(deselected) == 1 else 's')
        if deselected:
            msg += ' / %d deselected / %d selected' % (len(deselected), len(items))
        if errors:
            msg += ' / %d error%s' % (len(errors), '' if len(errors) == 1 else 's')
        print(msg)
        print()

    if errors:
        print(_line('ERRORS'))
        for path, e in errors:
            print(_line('ERROR collecting ' + _rel(path), '_'))
            for l in traceback.format_exception_only(type(e), e):
                for ll in l.rstrip().splitlines():
                    print('E   ' + ll)
        print(_line('short test summary info'))
        for path, e in errors:
            print('ERROR %s - %s' % (_rel(path), _short(e)))
        print(_line('Interrupted: %d error%s during collection' % (len(errors), '' if len(errors) == 1 else 's'), '!'))
        print(_line('%d error%s in %.2fs' % (len(errors), '' if len(errors) == 1 else 's', time.time() - started)))
        return 2

    results = []
    line_file, line_text = None, ''

    def flush_line(done):
        nonlocal line_text
        if line_file is not None and not verbose:
            pct = '[%3d%%]' % (100 * done // max(1, len(items)))
            label = '' if quiet else _rel(line_file) + ' '
            print((label + line_text).ljust(W - len(pct)) + pct)
        line_text = ''

    stop = False
    for n, item in enumerate(items):
        if item.file != line_file:
            flush_line(n)
            line_file = item.file
        outcome, exc, reason = 'passed', None, ''
        marks = _marks(item.fn, item.cls)
        ctx = _Ctx(item.fixtures)
        try:
            for m in marks:
                if m.name == 'skip':
                    raise Skipped(m.kwargs.get('reason', m.args[0] if m.args else 'unconditional skip'))
                if m.name == 'skipif' and m.args and m.args[0]:
                    raise Skipped(m.kwargs.get('reason', ''))
            for name, f in item.fixtures.items():
                if f._pytest_fixture['autouse']:
                    ctx.get(name, item)
            target = item.fn
            names = list(inspect.signature(target).parameters)
            if item.cls is not None:
                names = names[1:]
            kwargs = {nm: ctx.get(nm, item) for nm in names}
            if item.cls is not None:
                target(item.cls(), **kwargs)
            else:
                target(**kwargs)
            if any(m.name == 'xfail' for m in marks):
                outcome = 'xpassed'
        except Skipped as e:
            outcome, reason = 'skipped', e.msg
        except XFailed as e:
            outcome, reason = 'xfailed', e.msg
        except BaseException as e:
            if any(m.name == 'xfail' for m in marks):
                outcome, reason = 'xfailed', ''
            else:
                outcome, exc = 'failed', e
        finally:
            try:
                ctx.close()
            except BaseException:
                pass
        results.append((item, outcome, exc, reason))
        if verbose:
            word = {'passed': 'PASSED', 'failed': 'FAILED', 'skipped': 'SKIPPED', 'xfailed': 'XFAIL', 'xpassed': 'XPASS'}[outcome]
            pct = '[%3d%%]' % (100 * (n + 1) // len(items))
            print((item.nodeid + ' ' + word).ljust(W - len(pct)) + pct)
        else:
            line_text += {'passed': '.', 'failed': 'F', 'skipped': 's', 'xfailed': 'x', 'xpassed': 'X'}[outcome]
        if outcome == 'failed' and exitfirst:
            stop = True
            flush_line(n + 1)
            line_file = None
            break
    if not stop:
        flush_line(len(items))

    failed = [r for r in results if r[1] == 'failed']
    if failed:
        print()
        print(_line('FAILURES'))
        for item, _, exc, _ in failed:
            print(_line((item.cls.__name__ + '.' if item.cls else '') + item.name, '_'))
            print()
            for l in _failure_text(item, exc):
                print(l)
    counts = {}
    for _, outcome, _, _ in results:
        counts[outcome] = counts.get(outcome, 0) + 1
    if failed or (quiet == 0 and any(r[1] == 'skipped' for r in results)):
        print(_line('short test summary info'))
        for item, _, exc, _ in failed:
            print('FAILED %s - %s' % (item.nodeid, _short(exc)))
        if stop:
            print(_line('stopping after 1 failures', '!'))
    order = ['failed', 'passed', 'skipped', 'xfailed', 'xpassed']
    words = {'xfailed': 'xfailed', 'xpassed': 'xpassed'}
    parts = ['%d %s' % (counts[k], words.get(k, k)) for k in order if counts.get(k)]
    if deselected:
        parts.append('%d deselected' % len(deselected))
    elapsed = time.time() - started
    if not results:
        print(_line('no tests ran in %.2fs' % elapsed) if quiet == 0 else 'no tests ran in %.2fs' % elapsed)
        return 5
    summary = '%s in %.2fs' % (', '.join(parts), elapsed)
    print(summary if quiet else _line(summary))
    return 1 if failed else 0
`

const MAIN = `import sys
from pytest import main
sys.exit(main())
`

/** The files that make \`import pytest\` and \`python3 -m pytest\` work. */
export const PYTEST_FILES = [
  { path: `${PYTEST_DIR}/pytest/__init__.py`, text: INIT.trimStart() },
  { path: `${PYTEST_DIR}/pytest/__main__.py`, text: MAIN },
]
