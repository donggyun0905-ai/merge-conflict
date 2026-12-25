import { PYTEST_DIR } from './pytestShim'

/**
 * Spark SQL for the small PySpark (docs/STATUS.md 보완점 2): `spark.sql`, temp views, `F.expr`,
 * `filter("…")` and `selectExpr`. A query becomes the same DataFrame steps, so stages and shuffles in
 * the Spark UI app match the DataFrame code. What it does not know says so in Korean and names what to
 * write instead (comma joins, EXISTS, ROLLUP, QUALIFY, writes).
 * Plain Python kept readable here; it runs in the browser's Python next to the rest of the shim.
 * No backticks in the Python (it is a raw template): the character is BQ there.
 */
const SQL = String.raw`"""Spark SQL for the small PySpark: spark.sql("SELECT …"), F.expr, filter("…") and selectExpr.
A query is parsed and turned into the same DataFrame steps (filter, join, groupBy, window, orderBy),
so the Spark UI shows the stages it would show for the DataFrame code."""
import re

from pyspark.sql.column import AnalysisException, Column, _col
from pyspark.sql.types import Row

BQ = chr(96)
TOKEN = re.compile(
    r"\s+|--[^\n]*|/\*.*?\*/"
    r"|(?P<num>\d+\.\d*|\.\d+|\d+)"
    r"|(?P<str>'(?:[^'\\]|\\.|'')*'|\"(?:[^\"\\]|\\.)*\")"
    r"|(?P<quoted>" + BQ + r"[^" + BQ + r"]+" + BQ + r")"
    r"|(?P<name>[^\W\d]\w*)"
    r"|(?P<op><=>|<>|!=|==|<=|>=|\|\||[-+*/%()<>=,.;!])", re.S)
RESERVED = set('select from where group having order limit union join inner left right full cross semi anti on using as and or not '
               'case when then else end distinct by over is in like between null with asc desc'.split())


class ParseException(AnalysisException):
    pass


def _unsupported(what, instead):
    return NotImplementedError('%s 은(는) 이 연습용 Spark SQL 에 없어요. %s' % (what, instead))


def _tokens(sql):
    out, i = [], 0
    while i < len(sql):
        m = TOKEN.match(sql, i)
        if not m:
            raise _syntax(sql, i, sql[i])
        if m.lastgroup:
            text = m.group()
            if m.lastgroup == 'str':
                q = text[0]
                text = re.sub(r"\\(.)", lambda x: {'n': '\n', 't': '\t', '%': '\\%', '_': '\\_'}.get(x.group(1), x.group(1)),
                              text[1:-1].replace("''", "'") if q == "'" else text[1:-1])
            elif m.lastgroup == 'quoted':
                text = text[1:-1]
            out.append((m.lastgroup, text, i))
        i = m.end()
    out.append(('end', '', len(sql.rstrip())))
    return out


def _syntax(sql, at, word, hint=''):
    line = sql.count('\n', 0, at) + 1
    pos = at - (sql.rfind('\n', 0, at) + 1)
    near = "'%s'" % word if word else 'end of input'
    return ParseException(
        '\n[PARSE_SYNTAX_ERROR] Syntax error at or near %s.%s(line %d, pos %d)\n\n== SQL ==\n%s\n%s^^^'
        % (near, ' ' + hint + ' ' if hint else '', line, pos, '\n'.join(sql.split('\n')[:line]), '-' * pos))


# ── parsing: a query becomes nested tuples ──
class _Parser:
    def __init__(self, sql):
        self.sql, self.t, self.i = sql, _tokens(sql), 0

    def kw(self, *words):
        """The next tokens are these keywords: take them."""
        for k, w in enumerate(words):
            if self.i + k >= len(self.t):
                return False
            kind, text, _ = self.t[self.i + k]
            if kind != 'name' or text.lower() != w:
                return False
        self.i += len(words)
        return True

    def peek(self, *words):
        at = self.i
        ok = self.kw(*words)
        self.i = at
        return ok

    def op(self, *ops):
        kind, text, _ = self.t[self.i]
        if kind == 'op' and text in ops:
            self.i += 1
            return text
        return None

    def need(self, what):
        if not (self.kw(what) if what.isalpha() else self.op(what)):
            raise self.bad()

    def bad(self, hint=''):
        _, text, at = self.t[self.i]
        return _syntax(self.sql, at, text, hint)

    def name(self):
        kind, text, _ = self.t[self.i]
        if kind == 'quoted' or (kind == 'name' and text.lower() not in RESERVED):
            self.i += 1
            return text
        raise self.bad()

    def alias(self):
        if self.kw('as'):
            return self.name()
        kind, text, _ = self.t[self.i]
        return self.name() if kind == 'quoted' or (kind == 'name' and text.lower() not in RESERVED) else None

    def end(self):
        while self.op(';'):
            pass
        if self.t[self.i][0] != 'end':
            raise self.bad()

    # query := [WITH …] select [UNION [ALL] select]… [ORDER BY …] [LIMIT n]
    def query(self):
        ctes = []
        if self.kw('with'):
            while True:
                n = self.name()
                self.kw('as')
                self.need('(')
                ctes.append((n, self.query()))
                self.need(')')
                if not self.op(','):
                    break
        body = self.block()
        while self.kw('union'):
            every = self.kw('all')
            if not every:
                self.kw('distinct')
            body = ('union', body, self.block(), every)
        for word in ('intersect', 'except', 'minus'):
            if self.peek(word):
                raise _unsupported(word.upper(), 'LEFT SEMI JOIN · LEFT ANTI JOIN 으로 바꿔 써요.')
        order, limit = [], None
        if self.kw('order', 'by'):
            order = self.orders()
        if self.kw('limit'):
            kind, text, _ = self.t[self.i]
            if kind != 'num':
                raise self.bad()
            self.i += 1
            limit = int(text)
        return ('query', ctes, body, order, limit)

    def block(self):
        if self.op('('):
            q = self.query()
            self.need(')')
            return q
        self.need('select')
        distinct = self.kw('distinct')
        items = [self.item()]
        while self.op(','):
            items.append(self.item())
        source = where = having = None
        groups = []
        if self.kw('from'):
            source = self.source()
        if self.kw('where'):
            where = self.expr()
        if self.kw('group', 'by'):
            if self.peek('rollup') or self.peek('cube') or self.peek('grouping'):
                raise _unsupported('GROUP BY ROLLUP · CUBE', '묶음마다 쿼리를 쓰고 UNION ALL 로 합쳐요.')
            groups.append(self.expr())
            while self.op(','):
                groups.append(self.expr())
        if self.kw('having'):
            having = self.expr()
        if self.peek('qualify'):
            raise self.bad('QUALIFY 는 오픈소스 Spark 3.5 에 없어요. 서브쿼리로 감싸고 WHERE rn = 1 로 걸러요.')
        return ('select', distinct, items, source, where, groups, having)

    def item(self):
        if self.op('*'):
            return ('star', None), None
        at = self.i
        if self.t[at][0] in ('name', 'quoted') and self.t[at + 1][1] == '.' and self.t[at + 2][:2] == ('op', '*'):
            self.i += 3
            return ('star', self.t[at][1]), None
        e = self.expr()
        return e, self.alias()

    def source(self):
        left = self.table()
        while True:
            if self.op(','):
                raise _unsupported('FROM a, b (쉼표 조인)', 'FROM a JOIN b ON a.열 = b.열 로 써요.')
            if self.kw('cross', 'join'):
                raise _unsupported('CROSS JOIN', '줄이 곱해져요. JOIN … ON 으로 이을 열을 줘요.')
            how = None
            for words, h in ((('inner', 'join'), 'inner'), (('join',), 'inner'),
                             (('left', 'semi', 'join'), 'left_semi'), (('left', 'anti', 'join'), 'left_anti'),
                             (('semi', 'join'), 'left_semi'), (('anti', 'join'), 'left_anti'),
                             (('left', 'outer', 'join'), 'left'), (('left', 'join'), 'left'),
                             (('right', 'outer', 'join'), 'right'), (('right', 'join'), 'right'),
                             (('full', 'outer', 'join'), 'full'), (('full', 'join'), 'full')):
                if self.kw(*words):
                    how = h
                    break
            if how is None:
                return left
            right = self.table()
            if self.kw('using'):
                self.need('(')
                cols = [self.name()]
                while self.op(','):
                    cols.append(self.name())
                self.need(')')
                left = ('join', left, right, how, cols, None)
            else:
                if not self.kw('on'):
                    raise self.bad('JOIN 뒤에는 ON a.열 = b.열 이 있어야 해요.')
                left = ('join', left, right, how, None, self.expr())

    def table(self):
        if self.op('('):
            q = self.query()
            self.need(')')
            return ('sub', q, self.alias())
        n = self.name()
        path = None
        if self.op('.'):
            path = self.name()
        return ('table', n, path, self.alias() or (n if path is None else None))

    def orders(self):
        out = []
        while True:
            e = self.expr()
            way = 'desc' if self.kw('desc') else 'asc'
            self.kw('asc')
            nulls = 'first' if self.kw('nulls', 'first') else 'last' if self.kw('nulls', 'last') else None
            out.append((e, way, nulls))
            if not self.op(','):
                return out

    # expressions, loosest binding first
    def expr(self):
        a = self.both()
        while self.kw('or'):
            a = ('bin', 'OR', a, self.both())
        return a

    def both(self):
        a = self.no()
        while self.kw('and'):
            a = ('bin', 'AND', a, self.no())
        return a

    def no(self):
        if self.kw('not') or self.op('!'):
            return ('not', self.no())
        return self.compare()

    def compare(self):
        a = self.add()
        while True:
            o = self.op('=', '==', '!=', '<>', '<', '<=', '>', '>=', '<=>')
            if o:
                a = ('bin', {'==': '=', '<>': '!='}.get(o, o), a, self.add())
                continue
            if self.kw('is'):
                neg = self.kw('not')
                self.need('null')
                a = ('isnull', a, neg)
                continue
            at = self.i
            neg = self.kw('not')
            if self.kw('in'):
                self.need('(')
                if self.peek('select') or self.peek('with'):
                    e = ('insub', a, self.query(), neg)
                else:
                    vals = [self.expr()]
                    while self.op(','):
                        vals.append(self.expr())
                    e = ('in', a, vals)
                self.need(')')
            elif self.kw('between'):
                lo = self.add()
                self.need('and')
                e = ('bin', 'AND', ('bin', '>=', a, lo), ('bin', '<=', a, self.add()))
            elif self.kw('like'):
                e = ('like', a, self.add(), False)
            elif self.kw('rlike') or self.kw('regexp'):
                e = ('like', a, self.add(), True)
            else:
                self.i = at
                return a
            a = ('not', e) if neg and e[0] != 'insub' else e

    def add(self):
        a = self.mul()
        while True:
            o = self.op('+', '-', '||')
            if not o:
                return a
            a = ('call', 'concat', [a, self.mul()], False) if o == '||' else ('bin', o, a, self.mul())

    def mul(self):
        a = self.unary()
        while True:
            o = self.op('*', '/', '%')
            if not o:
                return a
            a = ('bin', o, a, self.unary())

    def unary(self):
        if self.op('-'):
            e = self.unary()
            return ('lit', -e[1]) if e[0] == 'lit' and isinstance(e[1], (int, float)) else ('bin', '-', ('lit', 0), e)
        self.op('+')
        return self.atom()

    def atom(self):
        kind, text, _ = self.t[self.i]
        if kind == 'num':
            self.i += 1
            return ('lit', float(text) if '.' in text else int(text))
        if kind == 'str':
            self.i += 1
            return ('lit', text)
        if self.op('('):
            if self.peek('select') or self.peek('with'):
                e = ('scalar', self.query())
            else:
                e = self.expr()
            self.need(')')
            return e
        for word, v in (('null', None), ('true', True), ('false', False)):
            if self.kw(word):
                return ('lit', v)
        if self.kw('case'):
            return self.case()
        if self.peek('exists'):
            raise _unsupported('EXISTS (…)', 'LEFT SEMI JOIN (있는 것) · LEFT ANTI JOIN (없는 것) 으로 써요.')
        if self.peek('interval'):
            raise _unsupported('INTERVAL', '날짜 글자를 substring · to_date 로 다뤄요.')
        if kind == 'name' and self.t[self.i + 1][:2] == ('op', '('):
            return self.call()
        n = self.name()
        if self.op('.'):
            return ('col', n, self.name())
        return ('col', None, n)

    def case(self):
        base = None if self.peek('when') else self.expr()
        branches = []
        while self.kw('when'):
            c = self.expr()
            self.need('then')
            branches.append((c if base is None else ('bin', '=', base, c), self.expr()))
        other = self.expr() if self.kw('else') else None
        if not branches:
            raise self.bad()
        self.need('end')
        return ('case', branches, other)

    def call(self):
        fn = self.t[self.i][1].lower()
        self.i += 2
        if fn == 'cast':
            e = self.expr()
            self.need('as')
            to = self.name()
            self.need(')')
            return ('cast', e, to.lower())
        distinct, args = self.kw('distinct'), []
        if self.op('*'):
            args = ['*']
        elif not (self.t[self.i][:2] == ('op', ')')):
            args.append(self.expr())
            while self.op(','):
                args.append(self.expr())
        self.need(')')
        if self.kw('filter'):
            self.need('(')
            self.need('where')
            cond = self.expr()
            self.need(')')
            args = [('case', [(cond, ('lit', 1) if args == ['*'] else args[0])], None)]
        e = ('call', fn, args, distinct)
        if not self.kw('over'):
            return e
        self.need('(')
        part, order, frame = [], [], None
        if self.kw('partition', 'by'):
            part.append(self.expr())
            while self.op(','):
                part.append(self.expr())
        if self.kw('order', 'by'):
            order = self.orders()
        for kind in ('rows', 'range'):
            if self.kw(kind):
                if self.kw('between'):
                    lo = self.bound()
                    self.need('and')
                    frame = (kind, lo, self.bound())
                else:
                    frame = (kind, self.bound(), 0)
        self.need(')')
        return ('win', e, part, order, frame)

    def bound(self):
        from pyspark.sql.window import Window
        if self.kw('current', 'row'):
            return 0
        n = None
        if not self.kw('unbounded'):
            kind, text, _ = self.t[self.i]
            if kind != 'num':
                raise self.bad()
            self.i += 1
            n = int(text)
        if self.kw('preceding'):
            return Window.unboundedPreceding if n is None else -n
        self.need('following')
        return Window.unboundedFollowing if n is None else n


# ── names: which column of the DataFrame a name in the query means ──
def _raw(key, label):
    """A column by its exact key (after a join a key can be 'u.user_id')."""
    if '.' not in key:
        return _col(key).alias(label) if label != key else _col(key)
    return Column(lambda r: r[key], label)


class _Scope:
    def __init__(self, entries, twins=()):
        self.entries = entries  # [(table alias, column, key in the rows)]
        self.twins = set(twins)  # keys that repeat a join key of the same name: SELECT * shows it once

    @staticmethod
    def of(df, alias=None):
        return _Scope([(alias, c, c) for c in df._cols])

    def find(self, table, name):
        hits = [e for e in self.entries if e[1].lower() == name.lower()
                and (table is None or (e[0] or '').lower() == table.lower())]
        if not hits:
            full = '%s%s%s.%s%s%s' % (BQ, table, BQ, BQ, name, BQ) if table else '%s%s%s' % (BQ, name, BQ)
            have = ', '.join('%s%s%s' % (BQ, c if t is None else '%s%s.%s%s' % (t, BQ, BQ, c), BQ) for t, c, _ in self.entries)
            raise AnalysisException('[UNRESOLVED_COLUMN.WITH_SUGGESTION] A column or function parameter with name %s cannot be '
                                    'resolved. Did you mean one of the following? [%s].' % (full, have))
        if len({k for _, _, k in hits}) > 1:
            raise AnalysisException('[AMBIGUOUS_REFERENCE] Reference %s%s%s is ambiguous, could be: [%s].'
                                    % (BQ, name, BQ, ', '.join('%s%s%s.%s%s%s' % (BQ, t, BQ, BQ, c, BQ) for t, c, _ in hits)))
        return hits[0]


# ── expressions → Column ──
AGGS = {'count', 'sum', 'avg', 'mean', 'min', 'max', 'collect_list', 'first', 'last', 'first_value', 'last_value'}
RANKS = {'row_number', 'rank', 'dense_rank', 'percent_rank', 'ntile', 'lag', 'lead'}


def _null_safe(name, cols, f):
    def fn(r):
        vals = [c._eval(r) for c in cols]
        return None if any(v is None for v in vals) else f(*vals)
    return Column(fn, '%s(%s)' % (name, ', '.join(c._name for c in cols)))


def _pick(name, cols, best):
    def fn(r):
        vals = [v for v in (c._eval(r) for c in cols) if v is not None]
        return best(vals) if vals else None
    return Column(fn, '%s(%s)' % (name, ', '.join(c._name for c in cols)))


def _days(a, b):
    import datetime
    d = [datetime.date.fromisoformat(str(x)[:10]) for x in (a, b)]
    return (d[0] - d[1]).days


SCALARS = {
    'year': lambda v: int(str(v)[:4]), 'month': lambda v: int(str(v)[5:7]), 'day': lambda v: int(str(v)[8:10]),
    'dayofmonth': lambda v: int(str(v)[8:10]), 'hour': lambda v: int(str(v)[11:13]), 'minute': lambda v: int(str(v)[14:16]),
    'to_date': lambda v: str(v)[:10], 'date': lambda v: str(v)[:10],
    'replace': lambda v, a, b='': str(v).replace(a, b), 'datediff': _days,
}


class _Exprs:
    """Compiles expressions for one DataFrame: 'scope' finds columns (None: by plain name), 'known' are
    expressions already worked out as columns (GROUP BY keys and aggregates)."""

    def __init__(self, scope=None, known=None, session=None, ctes=None):
        self.scope, self.known, self.session, self.ctes = scope, known or {}, session, ctes or {}

    def column(self, e):
        from pyspark.sql import functions as F
        if repr(e) in self.known:
            return self.known[repr(e)]
        kind = e[0]
        if kind == 'lit':
            v = e[1]
            return Column(lambda r: v, 'NULL' if v is None else str(v).lower() if isinstance(v, bool) else str(v))
        if kind == 'col':
            if self.known is not None and self.scope is None and e[1]:
                return _col('%s.%s' % (e[1], e[2]))
            if self.scope is None:
                return _col(e[2])
            _, name, key = self.scope.find(e[1], e[2])
            return _raw(key, name)
        if kind == 'bin':
            return self.binary(*e[1:])
        if kind == 'not':
            return ~self.column(e[1])
        if kind == 'isnull':
            c = self.column(e[1])
            return c.isNotNull() if e[2] else c.isNull()
        if kind == 'in':
            c = self.column(e[1])
            if all(v[0] == 'lit' and v[1] is not None for v in e[2]):
                return c.isin([v[1] for v in e[2]])
            out = self.column(('bin', '=', e[1], e[2][0]))
            for v in e[2][1:]:
                out = out | self.column(('bin', '=', e[1], v))
            return out
        if kind == 'like':
            return self.like(*e[1:])
        if kind == 'case':
            out = None
            for cond, val in e[1]:
                c, v = self.column(cond), self.column(val)
                out = F.when(c, v) if out is None else out.when(c, v)
            return out if e[2] is None else out.otherwise(self.column(e[2]))
        if kind == 'cast':
            if e[2] in ('date', 'timestamp'):
                return self.column(e[1]) if e[2] == 'timestamp' else self.column(('call', 'to_date', [e[1]], False))
            return self.column(e[1]).cast({'bigint': 'long', 'decimal': 'double'}.get(e[2], e[2]))
        if kind == 'scalar':
            v = self.scalar(e[1])
            return Column(lambda r: v, 'scalarsubquery()')
        if kind == 'insub':
            raise _unsupported('이 자리의 IN (SELECT …)', 'WHERE 에서 AND 로 이어 쓰거나 LEFT SEMI JOIN 으로 써요.')
        if kind == 'win':
            return self.window(*e[1:])
        return self.call(*e[1:])

    def scalar(self, query):
        if self.session is None:
            raise _unsupported('식 안의 (SELECT …)', 'spark.sql 로 써요.')
        df = _Run(self.session, self.ctes).query(query)
        rows = df._rows()
        if len(df._cols) != 1:
            raise AnalysisException('[INVALID_SUBQUERY_EXPRESSION.SCALAR_SUBQUERY_RETURN_MORE_THAN_ONE_OUTPUT_COLUMN] Scalar subquery must return only one column, but returned %d.' % len(df._cols))
        if len(rows) > 1:
            raise AnalysisException('[SCALAR_SUBQUERY_TOO_MANY_ROWS] More than one row returned by a subquery used as an expression.')
        return rows[0][df._cols[0]] if rows else None

    def binary(self, op, a, b):
        x, y = self.column(a), self.column(b)
        if op == '<=>':
            return Column(lambda r: x._eval(r) == y._eval(r), '(%s <=> %s)' % (x._name, y._name))
        # A literal goes in as a plain value: that is what a file scan can push down.
        if op in ('=', '!=', '<', '<=', '>', '>=') and b[0] == 'lit' and b[1] is not None:
            y = b[1]
        elif op in ('=', '!=', '<', '<=', '>', '>=') and a[0] == 'lit' and a[1] is not None:
            x, y, op = y, a[1], {'<': '>', '<=': '>=', '>': '<', '>=': '<='}.get(op, op)
        if op == 'AND':
            return x & y
        if op == 'OR':
            return x | y
        out = {'=': lambda: x == y, '!=': lambda: x != y, '<': lambda: x < y, '<=': lambda: x <= y, '>': lambda: x > y,
               '>=': lambda: x >= y, '+': lambda: x + y, '-': lambda: x - y, '*': lambda: x * y, '/': lambda: x / y,
               '%': lambda: x % y}[op]()
        return out

    def like(self, a, pattern, regex):
        c, p = self.column(a), self.column(pattern)

        def rx(text):
            if regex:
                return re.compile(text)
            body = re.sub(r'\\?.', lambda m: {'%': '.*', '_': '.'}.get(m.group(), re.escape(m.group()[-1])), text, flags=re.S)
            return re.compile('^%s$' % body, re.S)
        return _null_safe('RLIKE' if regex else 'LIKE', [c, p], lambda v, t: bool(rx(t).search(str(v)))).alias(
            '%s%s%s' % (c._name, ' RLIKE ' if regex else ' LIKE ', p._name))

    def call(self, fn, args, distinct):
        from pyspark.sql import functions as F
        if fn in RANKS and fn != 'ntile':
            raise AnalysisException('[WINDOW_FUNCTION_WITHOUT_OVER_CLAUSE] Window function %s() requires an OVER clause.' % fn)
        if fn in AGGS:
            if args != ['*'] and len(args) != 1:
                raise self.wrong(fn, 1, len(args))
            if fn == 'count' and distinct:
                c = self.column(args[0])
                return F.countDistinct(c).alias('count(DISTINCT %s)' % c._name)
            if args == ['*']:
                if fn != 'count':
                    raise AnalysisException('[INVALID_USAGE_OF_STAR_OR_REGEX] Invalid usage of \'*\' in function %s%s%s.' % (BQ, fn, BQ))
                return F.count('*')
            if distinct:
                raise _unsupported('%s(DISTINCT …)' % fn, '먼저 SELECT DISTINCT 로 중복을 없앤 서브쿼리를 써요.')
            return getattr(F, fn.replace('_value', ''))(self.column(args[0]))
        cols = [self.column(a) for a in args]
        plain = [a[1] if a[0] == 'lit' else None for a in args]
        if fn in ('upper', 'lower', 'trim', 'length', 'floor', 'ceil', 'abs'):
            if len(cols) != 1:
                raise self.wrong(fn, 1, len(cols))
            return getattr(F, fn)(cols[0])
        if fn in ('ceiling', 'len', 'char_length', 'ucase', 'lcase'):
            return self.call({'ceiling': 'ceil', 'ucase': 'upper', 'lcase': 'lower'}.get(fn, 'length'), args, False)
        if fn == 'round':
            n = plain[1] if len(args) > 1 else 0
            return F.round(cols[0], n).alias('round(%s, %d)' % (cols[0]._name, n))
        if fn in ('substring', 'substr', 'left'):
            pos, n = (1, plain[1]) if fn == 'left' else (plain[1], plain[2] if len(args) > 2 else 10**9)
            return F.substring(cols[0], pos, n).alias('%s(%s)' % (fn, ', '.join(c._name for c in cols)))
        if fn == 'concat':
            return F.concat(*cols)
        if fn == 'concat_ws':
            return F.concat_ws(plain[0], *cols[1:])
        if fn in ('coalesce', 'nvl', 'ifnull'):
            return F.coalesce(*cols).alias('%s(%s)' % (fn, ', '.join(c._name for c in cols)))
        if fn == 'nullif':
            return Column(lambda r: None if cols[0]._eval(r) == cols[1]._eval(r) else cols[0]._eval(r),
                          'nullif(%s, %s)' % (cols[0]._name, cols[1]._name))
        if fn in ('if', 'iff'):
            return F.when(cols[0], cols[1]).otherwise(cols[2])
        if fn in ('greatest', 'least'):
            return _pick(fn, cols, max if fn == 'greatest' else min)
        if fn in SCALARS:
            return _null_safe(fn, cols, SCALARS[fn])
        raise AnalysisException(
            '[UNRESOLVED_ROUTINE] Cannot resolve routine %s%s%s. 이 연습용 Spark SQL 에 있는 함수: %s' % (
                BQ, fn, BQ, ' · '.join(sorted(AGGS | RANKS | set(SCALARS) | set(
                    'upper lower trim length floor ceil abs round substring concat concat_ws coalesce nvl nullif if greatest least'.split())))))

    @staticmethod
    def wrong(fn, want, got):
        return AnalysisException('[WRONG_NUM_ARGS.WITHOUT_SUGGESTION] The %s%s%s requires %d parameters but the actual number is %d.' % (BQ, fn, BQ, want, got))

    def window(self, inner, part, order, frame):
        from pyspark.sql import functions as F
        from pyspark.sql.window import WindowSpec
        spec = WindowSpec([self.column(p) for p in part], self.sort_keys(order), frame)
        _, fn, args, distinct = inner
        if fn in RANKS:
            plain = [a[1] if a[0] == 'lit' else None for a in args]
            if fn == 'ntile':
                c = F.ntile(plain[0])
            elif fn in ('lag', 'lead'):
                c = getattr(F, fn)(self.column(args[0]), *plain[1:])
            else:
                c = getattr(F, fn)()
            return c.over(spec)
        if distinct:
            raise AnalysisException('[DISTINCT_WINDOW_FUNCTION_UNSUPPORTED] Distinct window functions are not supported.')
        return self.call(fn, args, distinct).over(spec)

    def sort_keys(self, order):
        out = []
        for e, way, nulls in order:
            c = self.column(e)
            if nulls and (nulls == 'first') != (way == 'asc'):
                empty = c.isNull()
                out.append(empty.asc() if nulls == 'last' else empty.desc())
            out.append(c.desc() if way == 'desc' else c.asc())
        return out


def _walk(e, found):
    """The aggregate calls in an expression (not those that are window functions themselves)."""
    if isinstance(e, tuple) and e and e[0] == 'win':
        for x in list(e[1][2]) + list(e[2]) + [o[0] for o in e[3]]:
            _walk(x, found)
    elif isinstance(e, tuple) and e and e[0] == 'call' and e[1] in AGGS:
        found.setdefault(repr(e), e)
    elif isinstance(e, tuple) and e and e[0] in ('scalar', 'insub'):
        if e[0] == 'insub':
            _walk(e[1], found)
    elif isinstance(e, (tuple, list)):
        for x in e:
            _walk(x, found)


def _ands(e):
    return _ands(e[2]) + _ands(e[3]) if e and e[0] == 'bin' and e[1] == 'AND' else [e]


def _all(parts):
    out = parts[0]
    for p in parts[1:]:
        out = ('bin', 'AND', out, p)
    return out


def _with(df, extra):
    """The same rows with more keys (join bookkeeping, not a step of the plan)."""
    if not extra:
        return df
    parts = [[Row({**r, **{new: r.get(old) for new, old in extra}}) for r in p] for p in df._parts]
    return df._copy(parts, df._cols + [new for new, _ in extra])


def _only(df, cols, names=None):
    names = names or cols
    return df._copy([[Row(zip(names, [r.get(c) for c in cols])) for r in p] for p in df._parts], names)


class _Run:
    def __init__(self, session, ctes=None):
        self.s, self.ctes = session, dict(ctes or {})

    def query(self, q):
        if q[0] == 'select':
            return self.select(q, [], None)
        if q[0] == 'union':
            out = self.query(q[1]).union(self.query(q[2]))
            return out if q[3] else out.distinct()
        _, ctes, body, order, limit = q
        run = _Run(self.s, self.ctes)
        for n, sub in ctes:
            run.ctes[n.lower()] = run.query(sub)
        if body[0] == 'select':
            return run.select(body, order, limit)
        df = run.query(body)
        if order:
            df = df.orderBy(*_Exprs(_Scope.of(df), None, self.s, run.ctes).sort_keys(self.numbered(order, [('col', None, c) for c in df._cols])))
        return df if limit is None else df.limit(limit)

    def table(self, t):
        if t[0] == 'sub':
            df = self.query(t[1])
            return df, _Scope.of(df, t[2])
        if t[0] == 'join':
            return self.join(*t[1:])
        _, name, path, alias = t
        if path is not None:
            if name.lower() not in ('csv', 'json', 'parquet'):
                raise AnalysisException('[TABLE_OR_VIEW_NOT_FOUND] The table or view %s%s%s.%s%s%s cannot be found.' % (BQ, name, BQ, BQ, path, BQ))
            df = getattr(self.s.read, name.lower())(path)
        else:
            df = self.ctes.get(name.lower()) or self.s.table(name)
        return df, _Scope.of(df, alias)

    def join(self, left, right, how, using, on):
        ldf, ls = self.table(left)
        rdf, rs = self.table(right)
        rest = []
        if using:
            pairs = [(ls.find(None, c), rs.find(None, c)) for c in using]
        else:
            pairs = []
            for e in _ands(on):
                pair = self.pair(e, ls, rs)
                if pair:
                    pairs.append(pair)
                else:
                    rest.append(e)
            if not pairs:
                raise _unsupported('같은 열끼리 (=) 잇지 않는 JOIN', '줄이 곱해져요. ON a.열 = b.열 을 하나는 넣어요.')
        if rest and how != 'inner':
            # A condition on the right table alone picks its rows before the join; WHERE would drop the unmatched ones.
            if how not in ('left', 'left_semi', 'left_anti'):
                raise _unsupported('%s JOIN 의 ON 에 = 말고 다른 조건' % how.upper(), '서브쿼리에서 먼저 걸러요.')
            try:
                rdf = rdf.filter(_Exprs(rs, None, self.s, self.ctes).column(_all(rest)))
            except AnalysisException:
                raise _unsupported('ON 에서 왼쪽 테이블을 거르는 조건', '왼쪽을 서브쿼리에서 먼저 걸러요.') from None
            rest = []
        # Every column needs its own key in the joined rows: the right side's keys get their table's name when taken.
        taken = {k for _, _, k in ls.entries}
        keys, lextra, entries = [], [], list(ls.entries)
        for i, (l, _) in enumerate(pairs):
            k = l[2] if l[2] not in keys else '%s.%d' % (l[2], i)
            if k != l[2]:
                lextra.append((k, l[2]))
            keys.append(k)
        if how in ('right', 'full'):
            for (l, r) in pairs:
                own = '%s.%s.' % (l[0] or 'l', l[2])
                if not using:
                    lextra.append((own, l[2]))
                    entries = [(t, c, own if k == l[2] else k) for t, c, k in entries]
        names, olds, rentries = [], [], []
        for k, (_, r) in zip(keys, pairs):
            names.append(k)
            olds.append(r[2])
        for t, c, k in rs.entries:
            if using and any(r[2] == k for _, r in pairs):
                rentries.append((t, c, next(x for x, (_, r) in zip(keys, pairs) if r[2] == k)))
                continue
            new = k if k not in taken and k not in names else '%s.%s' % (t or 'r', k)
            while new in taken or new in names:
                new += '.'
            names.append(new)
            olds.append(k)
            rentries.append((t, c, new))
        broadcast = rdf._broadcast
        rdf = _only(rdf, olds, names)
        rdf._broadcast = broadcast
        out = _with(ldf, lextra).join(rdf, keys, how)
        twins = {new for (_, c, new), (_, _, k) in zip(rentries, rs.entries)
                 for l, r in pairs if r[2] == k and l[1].lower() == c.lower() and new not in keys}
        scope = _Scope(entries if how in ('left_semi', 'left_anti') else entries + rentries,
                       set() if how in ('right', 'full') else twins | ls.twins)
        if rest:
            out = out.filter(_Exprs(scope, None, self.s, self.ctes).column(_all(rest)))
        return out, scope

    @staticmethod
    def pair(e, ls, rs):
        """'a.x = b.y' across the two tables, as (left column, right column)."""
        if not e or e[0] != 'bin' or e[1] != '=' or e[2][0] != 'col' or e[3][0] != 'col':
            return None

        def side(c):
            hits = []
            for s in (ls, rs):
                try:
                    hits.append(s.find(c[1], c[2]))
                except AnalysisException as err:
                    if 'AMBIGUOUS' in str(err):
                        raise
                    hits.append(None)
            if not any(hits):
                _Scope(ls.entries + rs.entries).find(c[1], c[2])
            if all(hits):
                raise AnalysisException('[AMBIGUOUS_REFERENCE] Reference %s%s%s is ambiguous. 두 테이블에 다 있어요: 테이블 별명을 붙여요 (o.%s).' % (BQ, c[2], BQ, c[2]))
            return hits
        a, b = side(e[2]), side(e[3])
        if a[0] and b[1]:
            return a[0], b[1]
        if a[1] and b[0]:
            return b[0], a[1]
        return None

    @staticmethod
    def numbered(order, items):
        """ORDER BY 2: the second column of the SELECT."""
        out = []
        for e, way, nulls in order:
            if e[0] == 'lit' and isinstance(e[1], int) and not isinstance(e[1], bool):
                if not 1 <= e[1] <= len(items):
                    raise AnalysisException('[ORDER_BY_POS_OUT_OF_RANGE] ORDER BY position %d is not in select list (valid range is [1, %d]).' % (e[1], len(items)))
                e = items[e[1] - 1]
            out.append((e, way, nulls))
        return out

    def where(self, df, scope, cond):
        """The filter; 'col IN (SELECT …)' parts become a left semi join, as Spark plans them."""
        plain = []
        for e in _ands(cond):
            if e[0] != 'insub':
                plain.append(e)
                continue
            if e[1][0] != 'col':
                raise _unsupported('식 IN (SELECT …)', '왼쪽에 열 이름을 써요.')
            sub = self.query(e[2])
            if len(sub._cols) != 1:
                raise AnalysisException('[IN_SUBQUERY_LENGTH_MISMATCH] The number of columns must match: 1 and %d.' % len(sub._cols))
            if e[3] and any(r[sub._cols[0]] is None for r in sub._rows()):
                df = df.limit(0)  # NOT IN a list with NULL is never true (three-valued logic)
                continue
            key = scope.find(e[1][1], e[1][2])[2]
            if e[3]:
                df = df.filter(_raw(key, key).isNotNull())
            cols = list(df._cols)
            df = _only(df.join(_only(sub, sub._cols, [key]), key, 'left_anti' if e[3] else 'left_semi'), cols)
        if plain:
            found = {}
            _walk(plain, found)
            if found:
                raise AnalysisException('[INVALID_WHERE_CONDITION] The WHERE condition contains invalid expressions: %s. 집계한 값은 HAVING 으로 걸러요.'
                                        % ', '.join(e[1] for e in found.values()))
            df = df.filter(_Exprs(scope, None, self.s, self.ctes).column(_all(plain)))
        return df

    def select(self, q, order, limit):
        from pyspark.sql.dataframe import DataFrame
        _, distinct, items, source, where, groups, having = q
        if source is None:
            df, scope = DataFrame(self.s, [[Row()]], [], [], ['Scan OneRowRelation']), _Scope([])
        else:
            df, scope = self.table(source)
        if where is not None:
            df = self.where(df, scope, where)
        # SELECT * : the columns themselves
        flat, seen = [], set()
        for e, alias in items:
            if e[0] != 'star':
                flat.append((e, alias))
                continue
            hits = [x for x in scope.entries if e[1] is None or (x[0] or '').lower() == e[1].lower()]
            if not hits:
                raise AnalysisException("[CANNOT_RESOLVE_STAR_EXPAND] Cannot resolve %s%s%s.* given input columns." % (BQ, e[1], BQ))
            for t, c, key in hits:
                if (key, c) not in seen and not (e[1] is None and key in scope.twins):
                    seen.add((key, c))
                    flat.append((('col', t, c), None))
        aliases = {a.lower(): e for e, a in flat if a}
        order = self.numbered(order, [e for e, _ in flat])

        def named(e):
            """An alias of the SELECT used in GROUP BY · HAVING · ORDER BY; a real column of that name wins in GROUP BY."""
            return aliases.get(e[2].lower(), e) if e[0] == 'col' and e[1] is None else e

        def swap(e):
            if isinstance(e, tuple) and e and e[0] == 'col':
                return named(e)
            if isinstance(e, tuple):
                return tuple(swap(x) for x in e)
            return [swap(x) for x in e] if isinstance(e, list) else e

        def is_col(e):
            return e[0] == 'col' and any(c.lower() == e[2].lower() for _, c, _ in scope.entries)

        order = [(swap(e), way, nulls) for e, way, nulls in order]
        having = swap(having) if having is not None else None
        ex = _Exprs(scope, None, self.s, self.ctes)
        aggs = {}
        for e in [e for e, _ in flat] + ([having] if having is not None else []) + [o[0] for o in order]:
            _walk(e, aggs)
        if groups or aggs:
            keys = [e for e, _, _ in self.numbered([(g, 'asc', None) for g in groups], [e for e, _ in flat])]
            keys = [k if is_col(k) else named(k) for k in keys]
            df, ex = self.grouped(df, ex, keys, aggs)
        elif having is not None:
            raise AnalysisException('[UNSUPPORTED_FEATURE] HAVING 은 GROUP BY 나 집계와 함께 써요. 줄을 거르려면 WHERE 를 써요.')
        if having is not None:
            df = df.filter(ex.column(having))
        cols = [ex.column(e) if a is None else ex.column(e).alias(a) for e, a in flat]
        names = [c._name for c in cols]
        twice = next((n for n in names if names.count(n) > 1), None)
        if twice:
            raise _unsupported('이름이 같은 열 두 개 (%s)' % twice, 'AS 로 다른 이름을 붙여요.')
        # ORDER BY something that is not in the SELECT: carried along and dropped after the sort.
        out_names = {repr(e): c._name for (e, _), c in zip(flat, cols)}
        extra, sort = [], []
        for e, way, nulls in order:
            n = out_names.get(repr(e))
            if n is None:
                n = '__order%d' % len(extra)
                extra.append(ex.column(e).alias(n))
            sort.append((('col', None, n), way, nulls))
        if extra and distinct:
            raise AnalysisException('[UNRESOLVED_COLUMN] SELECT DISTINCT 에서는 SELECT 에 있는 열로만 ORDER BY 해요.')
        same = [c._ref for c in cols] == df._cols and names == df._cols and not extra
        if not same:
            df = df.select(*(cols + extra))
        if distinct:
            df = df.distinct()
        if sort:
            df = df.orderBy(*_Exprs(_Scope.of(df)).sort_keys(sort))
        if extra:
            df = _only(df, names)
        return df if limit is None else df.limit(limit)

    def grouped(self, df, ex, keys, aggs):
        kcols = [ex.column(k) for k in keys]
        for k, c in zip(keys, kcols):
            found = {}
            _walk(k, found)
            if found:
                raise AnalysisException('[GROUP_BY_AGGREGATE] Aggregate functions are not allowed in GROUP BY, but found %s.' % c._name)
        labels = []
        for c in kcols:
            n = c._name
            while n in labels:
                n += ' '
            labels.append(n)
        acols = [ex.column(e) for e in aggs.values()]
        anames = []
        for c in acols:
            n = c._name
            while n in labels or n in anames:
                n += ' '
            anames.append(n)
        gdf = df.groupBy(*[_as(c, n) for c, n in zip(kcols, labels)])
        plain = acols or [_count()]
        gdf = gdf.agg(*[c.alias(n) for c, n in zip(plain, anames or ['count(1)'])])
        known = {repr(k): _exact(n, c._name) for k, c, n in zip(keys, kcols, labels)}
        known.update({repr(e): _exact(n, c._name) for e, c, n in zip(aggs.values(), acols, anames)})
        return gdf, _Grouped(ex.scope, known, self.s, self.ctes, keys)


def _as(c, name):
    return c if c._name == name else c.alias(name)


def _count():
    from pyspark.sql import functions as F
    return F.count('*')


def _exact(key, label):
    c = Column(lambda r: r[key], label.rstrip())
    c._ref = key
    return c


class _Grouped(_Exprs):
    """After GROUP BY only the keys and the aggregates are left."""

    def __init__(self, scope, known, session, ctes, keys):
        super().__init__(scope, known, session, ctes)
        # 'city' and 'o.city' are the same key.
        self.keys = {}
        for k in keys:
            if k[0] == 'col':
                self.keys[scope.find(k[1], k[2])[2]] = known[repr(k)]

    def column(self, e):
        if e[0] == 'col' and repr(e) not in self.known:
            key = self.scope.find(e[1], e[2])[2]
            if key in self.keys:
                return self.keys[key]
            raise AnalysisException('[MISSING_AGGREGATION] The non-aggregating expression "%s" is based on columns which are not '
                                    'participating in the GROUP BY clause. GROUP BY 에 넣거나 sum(…) · max(…) 로 감싸요.' % e[2])
        return super().column(e)


# ── the ways in ──
def run_sql(session, text):
    p = _Parser(text)
    if p.kw('show', 'tables') or p.kw('show', 'views'):
        p.end()
        return session.createDataFrame([('', n, True) for n in sorted(session._views)], ['namespace', 'tableName', 'isTemporary'])
    m = re.match(r'(?is)^\s*set\s+([\w.]+)\s*=\s*(.+?)\s*;*\s*$', text)
    if m:
        session.conf.set(m.group(1), m.group(2))
        return session.createDataFrame([(m.group(1), m.group(2))], ['key', 'value'])
    if p.kw('create'):
        replace = p.kw('or', 'replace')
        if not (p.kw('temp', 'view') or p.kw('temporary', 'view')):
            raise _unsupported('CREATE TABLE', '결과는 df.write 로 폴더에 쓰고, 이름은 CREATE OR REPLACE TEMP VIEW 로 붙여요.')
        n = p.name()
        p.need('as')
        q = p.query()
        p.end()
        df = _Run(session).query(q)
        df.createOrReplaceTempView(n) if replace else df.createTempView(n)
        return session.createDataFrame([], [])
    for word in ('insert', 'update', 'delete', 'merge', 'drop', 'alter'):
        if p.peek(word):
            raise _unsupported(word.upper(), '이 Spark SQL 은 읽기만 해요. 결과는 df.write 로 써요.')
    q = p.query()
    p.end()
    return _Run(session).query(q)


def expr(text):
    """F.expr("amount * 2"), and what filter("…") · selectExpr("…") use."""
    p = _Parser(text)
    e = p.expr()
    name = p.alias()
    p.end()
    c = _Exprs().column(e)
    return c.alias(name) if name else c
`

export const SQL_FILES: { path: string; text: string }[] = [
  { path: `${PYTEST_DIR}/pyspark/sql/sqlparser.py`, text: SQL },
]
