import { PYTEST_DIR } from './pytestShim'

/**
 * Structured Streaming for the small PySpark (docs/GAPS_PLAN.md G-6b): `spark.readStream` from the
 * game's Kafka (a snapshot of the topics at `/tmp/kafka/topics.json`, written by spark-submit), the
 * usual stateless operations replayed on each micro-batch, `groupBy(window(...), ...)` aggregations
 * kept as state between batches, `withWatermark` (late rows dropped, old windows evicted), output
 * modes append · update · complete, sinks console · csv · json · foreachBatch, and a checkpoint folder
 * (offsets · commits · state) that a restarted query resumes from. A query processes what is in the
 * topics now and stops (`trigger(availableNow=True)` is what it really does; other triggers say so).
 * Plain Python kept readable here; it runs in the browser's Python next to the rest of the shim.
 */

const STREAMING = String.raw`"""Structured Streaming on micro-batches (see the TS file for what is real and what is not)."""
import datetime
import json
import os
import time
import uuid

from pyspark.sql.column import AnalysisException, Column, _col
from pyspark.sql.dataframe import DataFrame
from pyspark.sql.types import Row

KAFKA_SNAPSHOT = '/tmp/kafka/topics.json'
KAFKA_HOSTS = ('kafka-1:9092', 'kafka-2:9092', 'kafka-3:9092', 'localhost:9092', '127.0.0.1:9092')
KAFKA_COLS = ['key', 'value', 'topic', 'partition', 'offset', 'timestamp']


def _seconds(text):
    """'10 minutes' · '30 seconds' · '1 hour' → seconds."""
    parts = str(text).strip().split()
    if len(parts) != 2:
        raise ValueError("시간 길이는 '10 minutes' 처럼 숫자와 단위로 써요: %s" % text)
    n = float(parts[0])
    unit = parts[1].lower().rstrip('s')
    mult = {'second': 1, 'sec': 1, 'minute': 60, 'min': 60, 'hour': 3600, 'day': 86400}.get(unit)
    if mult is None:
        raise ValueError('시간 단위는 seconds · minutes · hours · days 예요: %s' % text)
    return n * mult


def _fmt(v):
    if isinstance(v, datetime.datetime):
        return v.strftime('%Y-%m-%d %H:%M:%S')
    return v


class WindowValue(tuple):
    """A time window: (start, end), shown as Spark shows the struct."""

    @property
    def start(self):
        return self[0]

    @property
    def end(self):
        return self[1]

    def __str__(self):
        return '{%s, %s}' % (_fmt(self[0]), _fmt(self[1]))

    __repr__ = __str__


def _ts(v):
    if v is None or isinstance(v, datetime.datetime):
        return v
    if isinstance(v, (int, float)):
        return datetime.datetime.utcfromtimestamp(v)
    s = str(v).replace('T', ' ')
    for f in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M', '%Y-%m-%d'):
        try:
            return datetime.datetime.strptime(s[:19], f)
        except ValueError:
            pass
    return None


def window(timeColumn, windowDuration, slideDuration=None):
    """Tumbling windows (slideDuration is not supported): each row to the window its time falls in."""
    if slideDuration is not None and _seconds(slideDuration) != _seconds(windowDuration):
        raise NotImplementedError('미끄러지는 창 (slideDuration) 은 이 연습용 Spark 에 없어요. 겹치지 않는 창만 써요.')
    c = _col(timeColumn)
    size = _seconds(windowDuration)

    def fn(r):
        t = _ts(c._eval(r))
        if t is None:
            return None
        epoch = (t - datetime.datetime(1970, 1, 1)).total_seconds()
        start = epoch - epoch % size
        s = datetime.datetime(1970, 1, 1) + datetime.timedelta(seconds=start)
        return WindowValue((s, s + datetime.timedelta(seconds=size)))

    col = Column(fn, 'window')
    col._window = (c._name, size)
    return col


def to_timestamp(c, fmt=None):
    c = _col(c)
    return Column(lambda r: _ts(c._eval(r)), 'to_timestamp(%s)' % c._name)


def current_timestamp():
    return Column(lambda r: datetime.datetime.utcnow().replace(microsecond=0), 'current_timestamp()')


_TYPES = {
    'string': str, 'int': int, 'integer': int, 'bigint': int, 'long': int,
    'double': float, 'float': float, 'boolean': bool, 'timestamp': _ts,
}


def _schema(schema):
    """'station STRING, pm10 INT' (or a StructType-like list of (name, type)) → [(name, conv)]."""
    if isinstance(schema, str):
        out = []
        for part in schema.split(','):
            bits = part.strip().split()
            if len(bits) < 2:
                raise ValueError("from_json 스키마는 'station STRING, pm10 INT, ts TIMESTAMP' 처럼 써요")
            conv = _TYPES.get(bits[1].lower())
            if conv is None:
                raise ValueError('from_json: %s 형은 지원하지 않아요 (STRING · INT · DOUBLE · BOOLEAN · TIMESTAMP)' % bits[1])
            out.append((bits[0], conv))
        return out
    return [(n, _TYPES.get(str(t).lower(), str)) for n, t in schema]


def from_json(c, schema, options=None):
    """A JSON string → a struct (Row); a field that is missing or of the wrong type is null."""
    c = _col(c)
    fields = _schema(schema)

    def fn(r):
        v = c._eval(r)
        if v is None:
            return None
        try:
            d = json.loads(v)
        except ValueError:
            return None
        if not isinstance(d, dict):
            return None
        out = []
        for name, conv in fields:
            x = d.get(name)
            try:
                x = None if x is None else conv(x)
            except (TypeError, ValueError):
                x = None
            out.append((name, x))
        return Row(out)

    col = Column(fn, 'from_json(%s)' % c._name)
    col._fields = [n for n, _ in fields]
    return col


# ── source ─────────────────────────────────────────────────────────────────────────

def _snapshot():
    try:
        with open(KAFKA_SNAPSHOT) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {'topics': {}}


class DataStreamReader:
    def __init__(self, session):
        self._s = session
        self._fmt = None
        self._opts = {}

    def format(self, f):
        self._fmt = f
        return self

    def option(self, k, v):
        self._opts[k] = str(v)
        return self

    def options(self, **kw):
        for k, v in kw.items():
            self._opts[k] = str(v)
        return self

    def load(self, path=None):
        if self._fmt != 'kafka':
            raise NotImplementedError('이 연습용 Spark 의 스트리밍 소스는 kafka 하나예요: .format("kafka")')
        servers = self._opts.get('kafka.bootstrap.servers')
        if not servers:
            raise AnalysisException('Option \'kafka.bootstrap.servers\' must be specified for configuring Kafka consumer')
        if not any(h.strip() in KAFKA_HOSTS for h in servers.split(',')):
            raise AnalysisException('org.apache.kafka.common.config.ConfigException: No resolvable bootstrap urls given in bootstrap.servers: %s (회사 Kafka 는 kafka-1:9092)' % servers)
        topic = self._opts.get('subscribe')
        if not topic:
            raise AnalysisException('One of the following options must be specified for Kafka source: subscribe, subscribePattern, assign.')
        topics = _snapshot()['topics']
        if topic not in topics:
            raise AnalysisException('org.apache.kafka.common.errors.UnknownTopicOrPartitionException: This server does not host this topic-partition: %s' % topic)
        start = self._opts.get('startingOffsets', 'latest')
        if start not in ('earliest', 'latest'):
            raise NotImplementedError("startingOffsets 는 'earliest' · 'latest' 만 돼요")
        limit = self._opts.get('maxOffsetsPerTrigger')
        return StreamingDataFrame(self._s, {'topic': topic, 'start': start, 'limit': int(limit) if limit else None},
                                  list(KAFKA_COLS), [], None, None)


# ── the streaming DataFrame ────────────────────────────────────────────────────────

_NOT_ON_STREAMS = ('count', 'collect', 'show', 'take', 'head', 'first', 'toPandas')


class StreamingDataFrame:
    """A plan, not data: operations are kept and replayed on every micro-batch."""

    isStreaming = True

    def __init__(self, session, source, cols, ops, watermark, agg):
        self._s = session
        self._src = source
        self._cols = cols
        self._ops = ops
        self._wm = watermark  # (column name, seconds)
        self._agg = agg  # (key Columns, agg Columns)
        self._post = []  # operations on the aggregated rows (select · withColumn · filter after groupBy)

    def _then(self, name, *args, **kw):
        if self._agg:
            # After the aggregation the operations run on each batch's output rows.
            keys, exprs = self._agg
            post = self._post + [(name, args, kw)]
            names = [k._name for k in keys] + [e._name for e in exprs]
            probe = self._apply(DataFrame(self._s, [[]], names, [], ['StateStoreSave']), post)
            out = StreamingDataFrame(self._s, self._src, probe._cols, self._ops, self._wm, self._agg)
            out._post = post
            return out
        # Replay the whole plan on no rows: it checks the columns and keeps struct fields (from_json) known.
        probe = self._apply(DataFrame(self._s, [[]], list(KAFKA_COLS), [], ['Scan kafka']), self._ops + [(name, args, kw)])
        return StreamingDataFrame(self._s, self._src, probe._cols, self._ops + [(name, args, kw)], self._wm, None)

    def _empty(self):
        return DataFrame(self._s, [[]], self._cols, [], ['Scan kafka'])

    @staticmethod
    def _apply(df, ops):
        for name, args, kw in ops:
            df = getattr(df, name)(*args, **kw)
        return df

    def __getattr__(self, name):
        if name in _NOT_ON_STREAMS:
            def fail(*a, **k):
                raise AnalysisException('Queries with streaming sources must be executed with writeStream.start(); kafka')
            return fail
        raise AttributeError(name)

    @property
    def columns(self):
        return list(self._cols)

    def printSchema(self):
        print('root')
        for c in self._cols:
            print(' |-- %s: %s (nullable = true)' % (c, 'timestamp' if c == 'timestamp' else 'integer' if c in ('partition',) else 'long' if c == 'offset' else 'string'))

    def select(self, *cols):
        return self._then('select', *cols)

    def selectExpr(self, *exprs):
        return self._then('selectExpr', *exprs)

    def filter(self, cond):
        return self._then('filter', cond)

    where = filter

    def withColumn(self, name, c):
        return self._then('withColumn', name, c)

    def withColumnRenamed(self, a, b):
        return self._then('withColumnRenamed', a, b)

    def drop(self, *names):
        return self._then('drop', *names)

    def withWatermark(self, eventTime, delayThreshold):
        if eventTime not in self._cols:
            raise AnalysisException('[UNRESOLVED_COLUMN] withWatermark: "%s" 열이 없어요 (%s)' % (eventTime, ', '.join(self._cols)))
        return StreamingDataFrame(self._s, self._src, self._cols, self._ops, (eventTime, _seconds(delayThreshold)), self._agg)

    def groupBy(self, *cols):
        if self._agg:
            raise AnalysisException('Multiple streaming aggregations are not supported with streaming DataFrames/Datasets')
        if len(cols) == 1 and isinstance(cols[0], (list, tuple)):
            cols = cols[0]
        return StreamingGrouped(self, [_col(c) for c in cols])

    groupby = groupBy

    def dropDuplicates(self, subset=None):
        raise NotImplementedError('스트리밍 중복 제거 (상태가 필요해요) 는 이 연습용 Spark 에 없어요.')

    def join(self, *a, **k):
        raise NotImplementedError('스트리밍 조인은 이 연습용 Spark 에 없어요.')

    @property
    def writeStream(self):
        return DataStreamWriter(self)


class StreamingGrouped:
    def __init__(self, sdf, keys):
        self._sdf = sdf
        self._keys = keys

    def agg(self, *exprs):
        for e in exprs:
            if not e._agg:
                raise AnalysisException('agg 안에는 F.sum · F.count 같은 집계 함수만 써요: %s' % e._name)
            if e._name.startswith(('count(DISTINCT', 'collect_list')):
                raise AnalysisException('스트리밍 집계에서 %s 는 지원하지 않아요 (count · sum · avg · min · max)' % e._name)
        s = self._sdf
        for k in self._keys:
            if not getattr(k, '_window', None) and k._name not in s._cols:
                raise AnalysisException('[UNRESOLVED_COLUMN] "%s" 열이 없어요 (%s)' % (k._name, ', '.join(s._cols)))
        out = StreamingDataFrame(s._s, s._src, [k._name for k in self._keys] + [e._name for e in exprs], s._ops, s._wm,
                                 (self._keys, list(exprs)))
        return out

    def count(self):
        from pyspark.sql import functions as F
        return self.agg(F.count('*').alias('count'))

    def sum(self, *cols):
        from pyspark.sql import functions as F
        return self.agg(*[F.sum(c) for c in cols])

    def avg(self, *cols):
        from pyspark.sql import functions as F
        return self.agg(*[F.avg(c) for c in cols])

    def max(self, *cols):
        from pyspark.sql import functions as F
        return self.agg(*[F.max(c) for c in cols])

    def min(self, *cols):
        from pyspark.sql import functions as F
        return self.agg(*[F.min(c) for c in cols])


# ── checkpoint ─────────────────────────────────────────────────────────────────────

def _enc(v):
    if isinstance(v, WindowValue):
        return {'$w': [_fmt(v[0]), _fmt(v[1])]}
    if isinstance(v, datetime.datetime):
        return {'$t': _fmt(v)}
    if isinstance(v, tuple):
        return {'$p': [_enc(x) for x in v]}
    if isinstance(v, list):
        return [_enc(x) for x in v]
    return v


def _dec(v):
    if isinstance(v, dict) and '$w' in v:
        return WindowValue((_ts(v['$w'][0]), _ts(v['$w'][1])))
    if isinstance(v, dict) and '$t' in v:
        return _ts(v['$t'])
    if isinstance(v, dict) and '$p' in v:
        return tuple(_dec(x) for x in v['$p'])
    if isinstance(v, list):
        return [_dec(x) for x in v]
    return v


class Checkpoint:
    """Spark's layout: metadata, offsets/<batch>, commits/<batch>, state/0/<batch>.json."""

    def __init__(self, path):
        self.path = path

    def _p(self, *parts):
        return os.path.join(self.path, *parts)

    def open(self):
        os.makedirs(self._p('offsets'), exist_ok=True)
        os.makedirs(self._p('commits'), exist_ok=True)
        os.makedirs(self._p('state', '0'), exist_ok=True)
        if not os.path.exists(self._p('metadata')):
            with open(self._p('metadata'), 'w') as f:
                f.write(json.dumps({'id': str(uuid.uuid4())}) + '\n')
        with open(self._p('metadata')) as f:
            return json.loads(f.read())['id']

    def last(self):
        """The last committed batch: (batch id, end offsets, watermark seconds, state) or None."""
        done = sorted(int(n) for n in os.listdir(self._p('commits')) if n.isdigit())
        if not done:
            return None
        b = done[-1]
        with open(self._p('offsets', str(b))) as f:
            offsets = json.loads(f.read().split('\n')[2])
        with open(self._p('commits', str(b))) as f:
            commit = json.loads(f.read().split('\n')[1])
        state = {}
        sp = self._p('state', '0', '%d.json' % b)
        if os.path.exists(sp):
            with open(sp) as f:
                state = {json.dumps(k): v for k, v in json.load(f)}
        return b, offsets, commit.get('watermark', 0), commit.get('maxEventTime'), state

    def write_offsets(self, batch, offsets, watermark):
        with open(self._p('offsets', str(batch)), 'w') as f:
            f.write('v1\n' + json.dumps({'batchWatermarkMs': int(watermark * 1000), 'batchTimestampMs': int(time.time() * 1000)})
                    + '\n' + json.dumps(offsets) + '\n')

    def commit(self, batch, watermark, max_event, state):
        with open(self._p('state', '0', '%d.json' % batch), 'w') as f:
            json.dump([[json.loads(k), v] for k, v in state.items()], f)
        with open(self._p('commits', str(batch)), 'w') as f:
            f.write('v1\n' + json.dumps({'nextBatchWatermarkMs': int(watermark * 1000), 'watermark': watermark,
                                         'maxEventTime': max_event}) + '\n')


# ── the query ──────────────────────────────────────────────────────────────────────

class DataStreamWriter:
    def __init__(self, sdf):
        self._sdf = sdf
        self._mode = 'append'
        self._fmt = 'console'
        self._opts = {}
        self._trigger = None
        self._name = None
        self._fn = None

    def outputMode(self, m):
        if m not in ('append', 'update', 'complete'):
            raise ValueError('outputMode 는 append · update · complete 중 하나예요')
        self._mode = m
        return self

    def format(self, f):
        if f not in ('console', 'csv', 'json', 'memory'):
            raise NotImplementedError('스트리밍 출력은 console · csv · json · foreachBatch 만 돼요: %s' % f)
        self._fmt = f
        return self

    def option(self, k, v):
        self._opts[k] = str(v)
        return self

    def options(self, **kw):
        for k, v in kw.items():
            self._opts[k] = str(v)
        return self

    def queryName(self, name):
        self._name = name
        return self

    def trigger(self, processingTime=None, once=None, availableNow=None, continuous=None):
        if continuous:
            raise NotImplementedError('continuous 트리거는 없어요. 마이크로 배치로 해요.')
        self._trigger = 'availableNow' if availableNow else 'once' if once else ('processingTime=%s' % processingTime if processingTime else None)
        return self

    def foreachBatch(self, fn):
        self._fn = fn
        self._fmt = 'foreachBatch'
        return self

    def start(self, path=None):
        if path:
            self._opts['path'] = path
        sdf = self._sdf
        if sdf._agg and self._mode == 'append' and not sdf._wm:
            raise AnalysisException('Append output mode not supported when there are streaming aggregations on streaming DataFrames/DataSets without watermark;')
        if not sdf._agg and self._mode == 'complete':
            raise AnalysisException('Complete output mode not supported when there are no streaming aggregations on streaming DataFrames/Datasets;')
        if self._fmt in ('csv', 'json') and self._mode != 'append':
            raise AnalysisException('Data source %s does not support %s output mode.' % (self._fmt, self._mode))
        if self._fmt in ('csv', 'json') and not self._opts.get('path'):
            raise ValueError("'path' is not specified")
        cp = self._opts.get('checkpointLocation') or sdf._s.conf.get('spark.sql.streaming.checkpointLocation')
        if not cp:
            if self._fmt in ('console', 'memory'):
                cp = '/tmp/temporary-%s' % uuid.uuid4()
            else:
                raise AnalysisException('checkpointLocation must be specified either through option("checkpointLocation", ...) or SparkSession.conf.set("spark.sql.streaming.checkpointLocation", ...)')
        q = StreamingQuery(self, cp)
        q._run()
        return q


class StreamingQuery:
    def __init__(self, writer, checkpoint):
        self._w = writer
        self._cp = Checkpoint(checkpoint)
        self.name = writer._name
        self.runId = str(uuid.uuid4())
        self.id = None
        self.isActive = True
        self.recentProgress = []
        self.exception = lambda: None

    @property
    def lastProgress(self):
        return self.recentProgress[-1] if self.recentProgress else None

    @property
    def status(self):
        return {'message': 'Stopped' if not self.isActive else 'Waiting for data to arrive',
                'isDataAvailable': False, 'isTriggerActive': False}

    def awaitTermination(self, timeout=None):
        return True

    def processAllAvailable(self):
        pass

    def stop(self):
        self.isActive = False

    # ── micro-batches ──
    def _run(self):
        w = self._w
        sdf = w._sdf
        src = sdf._src
        self.id = self._cp.open()
        topic = _snapshot()['topics'][src['topic']]
        parts = topic['parts']
        ends = {str(p): parts[p]['start'] + len(parts[p]['recs']) for p in range(len(parts))}
        last = self._cp.last()
        if last:
            batch, offsets, wm, max_event, state = last
            batch += 1
            pos = {p: offsets.get(src['topic'], {}).get(p, parts[int(p)]['start']) for p in ends}
            max_event = _ts(max_event) if max_event else None
        else:
            batch, wm, max_event, state = 0, 0, None, {}
            pos = {str(p): (parts[p]['start'] if src['start'] == 'earliest' else ends[str(p)]) for p in range(len(parts))}
        keys = sdf._agg[0] if sdf._agg else []
        # What the query is, for the Spark UI and for missions that judge a streaming job.
        sdf._s._log({'event': 'streamStart', 'query': self.name or self.id, 'topic': src['topic'],
                     'checkpoint': os.path.abspath(self._cp.path), 'resumed': last[0] if last else None,
                     'watermark': [sdf._wm[0], sdf._wm[1]] if sdf._wm else None,
                     'window': next((k._window[1] for k in keys if getattr(k, '_window', None)), None),
                     'agg': bool(sdf._agg), 'mode': w._mode, 'sink': w._fmt,
                     'path': os.path.abspath(w._opts['path']) if w._opts.get('path') else None,
                     'available': sum(ends[p] - parts[int(p)]['start'] for p in ends), 'time': time.time()})
        ran = 0
        while True:
            todo = {p: ends[p] - pos[p] for p in ends}
            if sum(todo.values()) <= 0:
                break
            take = dict(todo)
            limit = src['limit']
            if limit:
                # Split the limit over partitions like Spark: in proportion to what each has left.
                total = sum(todo.values())
                take = {p: min(todo[p], max(1, -(-todo[p] * limit // total))) if todo[p] else 0 for p in todo}
                while sum(take.values()) > limit:
                    big = max(take, key=lambda k: take[k])
                    take[big] -= 1
            rows = []
            for p in sorted(take, key=int):
                part = parts[int(p)]
                for off in range(pos[p], pos[p] + take[p]):
                    rec = part['recs'][off - part['start']]
                    rows.append(Row([('key', rec.get('k')), ('value', rec.get('v')), ('topic', src['topic']),
                                     ('partition', int(p)), ('offset', off),
                                     ('timestamp', datetime.datetime.utcfromtimestamp(rec['t'] / 1000.0).replace(microsecond=0))]))
            end = {p: pos[p] + take[p] for p in pos}
            self._cp.write_offsets(batch, {src['topic']: end}, wm)
            wm, max_event, state, out, dropped = self._batch(batch, rows, wm, max_event, state)
            self._emit(batch, out)
            self._cp.commit(batch, wm, _fmt(max_event) if max_event else None, state)
            self.recentProgress.append({
                'id': self.id, 'runId': self.runId, 'name': self.name, 'batchId': batch,
                'numInputRows': len(rows),
                'eventTime': {'watermark': _fmt(datetime.datetime(1970, 1, 1) + datetime.timedelta(seconds=wm)) if wm else '1970-01-01 00:00:00'},
                'stateOperators': [{'numRowsTotal': len(state), 'numRowsDroppedByWatermark': dropped}] if sdf._agg else [],
                'sources': [{'description': 'KafkaV2[Subscribe[%s]]' % src['topic'], 'startOffset': {src['topic']: pos},
                             'endOffset': {src['topic']: end}, 'numInputRows': len(rows)}],
                'sink': {'description': w._fmt},
            })
            sdf._s._log({'event': 'stream', 'query': self.name or self.id, 'batch': batch, 'rows': len(rows),
                         'dropped': dropped, 'state': len(state), 'time': time.time()})
            pos = end
            batch += 1
            ran += 1
            if w._trigger == 'once':
                break
        self.isActive = False
        if w._trigger not in ('availableNow', 'once'):
            print('(연습용 Spark: 토픽에 있는 데이터를 다 처리하고 멈췄어요. 진짜 스트리밍 잡은 새 데이터를 계속 기다려요.)')

    def _batch(self, batch, rows, wm, max_event, state):
        """Run one micro-batch: (new watermark, max event time, state, rows to output, rows dropped)."""
        sdf = self._w._sdf
        df = DataFrame(sdf._s, [rows], list(KAFKA_COLS), [], ['Scan kafka'])
        df = StreamingDataFrame._apply(df, sdf._ops)
        data = df._rows()
        dropped = 0
        col = None
        if sdf._wm:
            col, delay = sdf._wm
            times = [_ts(r.get(col)) for r in data]
            if sdf._agg and wm:
                keep = []
                for r, t in zip(data, times):
                    if t is not None and (t - datetime.datetime(1970, 1, 1)).total_seconds() < wm:
                        dropped += 1
                    else:
                        keep.append(r)
                data = keep
            seen = [t for t in times if t is not None]
            if seen:
                top = max(seen)
                max_event = top if max_event is None or top > max_event else max_event
        if not sdf._agg:
            new_wm = wm
            if sdf._wm and max_event is not None:
                new_wm = max(wm, (max_event - datetime.datetime(1970, 1, 1)).total_seconds() - sdf._wm[1])
            return new_wm, max_event, state, (df._cols, data), 0
        keys, exprs = sdf._agg
        changed = set()
        for r in data:
            k = tuple(c._eval(r) for c in keys)
            sk = json.dumps(_enc(list(k)))
            acc = state.get(sk)
            acc = [_dec(a) for a in acc] if acc is not None else [e._agg[0]() for e in exprs]
            for i, e in enumerate(exprs):
                acc[i] = e._agg[1](acc[i], e._eval(r))
            state[sk] = [_enc(a) for a in acc]
            changed.add(sk)
        new_wm = wm
        if sdf._wm and max_event is not None:
            new_wm = max(wm, (max_event - datetime.datetime(1970, 1, 1)).total_seconds() - sdf._wm[1])
        names = [k._name for k in keys] + [e._name for e in exprs]
        wi = next((i for i, k in enumerate(keys) if getattr(k, '_window', None)), None)

        def ended(sk):
            if wi is None or not sdf._wm:
                return False
            end = _dec(json.loads(sk))[wi][1]
            return end is not None and (end - datetime.datetime(1970, 1, 1)).total_seconds() <= new_wm

        def row(sk):
            k = _dec(json.loads(sk))
            acc = [_dec(a) for a in state[sk]]
            return Row(list(zip(names, list(k) + [e._agg[2](a if not isinstance(a, list) else tuple(a)) for e, a in zip(exprs, acc)])))

        mode = self._w._mode
        if mode == 'complete':
            out = [row(sk) for sk in sorted(state)]
        elif mode == 'update':
            out = [row(sk) for sk in sorted(changed)]
            for sk in [s for s in state if ended(s)]:
                del state[sk]
        else:
            done = sorted(s for s in state if ended(s))
            out = [row(sk) for sk in done]
            for sk in done:
                del state[sk]
        if sdf._post:
            df = StreamingDataFrame._apply(DataFrame(sdf._s, [out], names, [], ['StateStoreSave']), sdf._post)
            return new_wm, max_event, state, (df._cols, df._rows()), dropped
        return new_wm, max_event, state, (names, out), dropped

    def _emit(self, batch, out):
        w = self._w
        cols, rows = out
        df = DataFrame(w._sdf._s, [rows], cols, [], ['Scan batch'])
        if w._fmt == 'foreachBatch':
            w._fn(df, batch)
        elif w._fmt in ('console', 'memory'):
            print('-------------------------------------------')
            print('Batch: %d' % batch)
            print('-------------------------------------------')
            truncate = str(w._opts.get('truncate', 'true')).lower() != 'false'
            df.show(int(w._opts.get('numRows', 20)), truncate=truncate)
            print('')
        else:
            path = w._opts['path']
            os.makedirs(path, exist_ok=True)
            os.makedirs(os.path.join(path, '_spark_metadata'), exist_ok=True)
            meta = os.path.join(path, '_spark_metadata', str(batch))
            if os.path.exists(meta):
                # The sink already has this batch (a restarted query): skip it, as Spark's file sink does.
                return
            files = []
            if rows:
                name = 'part-%05d-%s.c000.%s' % (batch, self.runId[:8], w._fmt)
                with open(os.path.join(path, name), 'w') as f:
                    if w._fmt == 'csv':
                        head = str(w._opts.get('header', 'false')).lower() == 'true'
                        if head:
                            f.write(','.join(cols) + '\n')
                        for r in rows:
                            f.write(','.join('' if r.get(c) is None else str(_fmt(r.get(c))) for c in cols) + '\n')
                    else:
                        for r in rows:
                            f.write(json.dumps({c: (str(r.get(c)) if isinstance(r.get(c), WindowValue) else _fmt(r.get(c))) for c in cols}, ensure_ascii=False) + '\n')
                files.append(name)
            with open(meta, 'w') as f:
                f.write('v1\n' + '\n'.join(json.dumps({'path': n, 'action': 'add'}) for n in files) + '\n')
`

export const STREAMING_FILES = [{ path: `${PYTEST_DIR}/pyspark/sql/streaming.py`, text: STREAMING }]
