import { HOSTS, ensureHost, hostRoot } from '../net/hosts'
import type { Disk } from '../terminal/fs'

/**
 * The company's log search (docs/GAPS_PLAN.md G-5c-2), like Grafana Loki: every server's
 * `/var/log/**.log` is one stream per file, labelled `host` · `job` (the folder: nginx, commute-api,
 * batch, postgresql) · `filename`. A small LogQL: a stream selector `{host="web-01", job=~"nginx|batch"}`,
 * line filters `|= "x"` `!= "x"` `|~ "re"` `!~ "re"`, and the metric queries
 * `count_over_time(… [5m])` · `rate(… [5m])`, optionally inside `sum(…)` / `sum by (host) (…)`.
 *
 * Time: the servers' logs are a recorded day, so "now" is the newest line in the store (the log
 * clock), and `--since` counts back from it. `logcli` and the 문서 작업실 로그 tab share this engine and
 * the query log the missions read.
 */

export const LOKI_URL = 'http://loki:3100'
export const LOG_QUERIES = '/var/lib/mc/logs/queries.json'

export type Labels = Record<string, string>
export interface LogLine {
  ts: number
  line: string
}
export interface Stream {
  labels: Labels
  lines: LogLine[]
}

export class LogQLError extends Error {}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The time a log line was written (KST), or null when it carries none. */
export function lineTime(line: string): number | null {
  let m = /\[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})\]/.exec(line)
  if (m) {
    const month = MONTHS.indexOf(m[2]!) + 1
    if (!month) return null
    const zone = `${m[7]!.slice(0, 3)}:${m[7]!.slice(3)}`
    return Date.parse(`${m[3]}-${String(month).padStart(2, '0')}-${m[1]}T${m[4]}:${m[5]}:${m[6]}${zone}`)
  }
  m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?/.exec(line)
  if (m) return Date.parse(`${m[1]}T${m[2]}${(m[3] ?? '').slice(0, 4)}+09:00`)
  return null
}

async function logFiles(disk: Disk, dir: string, out: string[] = []): Promise<string[]> {
  if (!(await disk.isDir(dir))) return out
  for (const name of (await disk.pfs.readdir(dir)).sort()) {
    const p = `${dir}/${name}`
    if (await disk.isDir(p)) await logFiles(disk, p, out)
    else if (/\.log$/.test(name)) out.push(p)
  }
  return out
}

/** Every server's log files as streams (servers nobody has logged in to yet are laid out first). */
export async function readStreams(disk: Disk): Promise<Stream[]> {
  const streams: Stream[] = []
  for (const h of HOSTS) {
    await ensureHost(disk, h)
    const root = hostRoot(h.name)
    for (const file of await logFiles(disk, `${root}/var/log`)) {
      const path = file.slice(root.length)
      const job = path.split('/')[3] ?? 'syslog'
      const lines: LogLine[] = []
      let last = 0
      for (const line of (await disk.readText(file)).split('\n')) {
        if (!line.trim()) continue
        last = lineTime(line) ?? last
        lines.push({ ts: last, line })
      }
      streams.push({ labels: { filename: path, host: h.name, job: job.endsWith('.log') ? 'syslog' : job }, lines })
    }
  }
  return streams
}

export const logClock = (streams: Stream[]) => Math.max(0, ...streams.flatMap((s) => s.lines.map((l) => l.ts)))

// ---------- LogQL ----------

type Matcher = { name: string; op: '=' | '!=' | '=~' | '!~'; value: string }
type Filter = { op: '|=' | '!=' | '|~' | '!~'; value: string }
export interface LogQuery {
  matchers: Matcher[]
  filters: Filter[]
}
export interface MetricQuery {
  fn: 'count_over_time' | 'rate'
  log: LogQuery
  /** Seconds. */
  range: number
  /** sum / sum by (…): the labels kept, or null for no sum. */
  by: string[] | null
}
export type Query = { kind: 'log'; q: LogQuery } | { kind: 'metric'; q: MetricQuery }

const DUR = /^(\d+)(ms|s|m|h|d)$/
export function duration(text: string): number {
  const m = DUR.exec(text.trim())
  if (!m) throw new LogQLError(`잘못된 기간: ${text} (예: 5m · 1h)`)
  return (Number(m[1]) * { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's']) as number
}

function str(src: string, at: number): [string, number] {
  const q = src[at]
  if (q !== '"' && q !== '`') throw new LogQLError(`${at + 1}번째 글자: 따옴표 문자열이 와야 해요`)
  let out = ''
  let i = at + 1
  for (; i < src.length && src[i] !== q; i++) {
    if (q === '"' && src[i] === '\\' && i + 1 < src.length) out += src[++i]
    else out += src[i]
  }
  if (i >= src.length) throw new LogQLError('따옴표가 닫히지 않았어요')
  return [out, i + 1]
}

function parseLog(src: string): LogQuery {
  let i = 0
  const ws = () => {
    while (/\s/.test(src[i] ?? '')) i++
  }
  ws()
  if (src[i] !== '{') throw new LogQLError('로그 쿼리는 {job="…"} 같은 스트림 선택으로 시작해요')
  i++
  const matchers: Matcher[] = []
  for (;;) {
    ws()
    if (src[i] === '}') {
      i++
      break
    }
    const name = /^[a-zA-Z_]\w*/.exec(src.slice(i))?.[0]
    if (!name) throw new LogQLError(`${i + 1}번째 글자: 라벨 이름이 와야 해요`)
    i += name.length
    ws()
    const op = /^(=~|!~|!=|=)/.exec(src.slice(i))?.[0] as Matcher['op'] | undefined
    if (!op) throw new LogQLError(`${name} 뒤에 = != =~ !~ 중 하나가 와야 해요`)
    i += op.length
    ws()
    const [value, next] = str(src, i)
    i = next
    matchers.push({ name, op, value })
    ws()
    if (src[i] === ',') i++
    else if (src[i] !== '}') throw new LogQLError(`${i + 1}번째 글자: , 나 } 가 와야 해요`)
  }
  if (
    !matchers.length ||
    matchers.every((m) =>
      m.op === '=~' || m.op === '!~' ? new RegExp(`^(?:${m.value})$`).test('') : m.op === '!=' || !m.value,
    )
  )
    throw new LogQLError(
      'queries require at least one regexp or equality matcher that does not have an empty-compatible value. For instance, app=~".*" does not meet this requirement, but app=~".+" will',
    )
  const filters: Filter[] = []
  for (;;) {
    ws()
    if (i >= src.length) break
    const op = /^(\|=|!=|\|~|!~)/.exec(src.slice(i))?.[0] as Filter['op'] | undefined
    if (!op) {
      if (src[i] === '|') throw new LogQLError('이 연습용 Loki 의 파이프는 |= != |~ !~ (줄 거르기) 만 있어요')
      throw new LogQLError(`${i + 1}번째 글자를 모르겠어요: ${src.slice(i, i + 10)}`)
    }
    i += op.length
    ws()
    const [value, next] = str(src, i)
    i = next
    if (op.endsWith('~'))
      try {
        new RegExp(value)
      } catch {
        throw new LogQLError(`잘못된 정규식: ${value}`)
      }
    filters.push({ op, value })
  }
  return { matchers, filters }
}

/** Parse a LogQL query: a log query, or count_over_time / rate (optionally summed). */
export function parseQuery(text: string): Query {
  const src = text.trim()
  let by: string[] | null = null
  let inner = src
  const sum = /^sum\s*(?:by\s*\(([^)]*)\)\s*)?\(([\s\S]*)\)\s*(?:by\s*\(([^)]*)\))?$/.exec(src)
  if (sum) {
    by = (sum[1] ?? sum[3] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    inner = sum[2]!.trim()
  }
  const fn = /^(count_over_time|rate)\s*\(([\s\S]*)\[\s*([^\]]+)\]\s*\)$/.exec(inner)
  if (fn)
    return { kind: 'metric', q: { fn: fn[1] as MetricQuery['fn'], log: parseLog(fn[2]!), range: duration(fn[3]!), by } }
  if (sum) throw new LogQLError('sum 안에는 count_over_time(…[5m]) 이나 rate(…[5m]) 가 와야 해요')
  if (/^\w+\s*\(/.test(src)) throw new LogQLError('이 연습용 Loki 의 함수는 count_over_time · rate · sum 이에요')
  return { kind: 'log', q: parseLog(src) }
}

const matches = (labels: Labels, m: Matcher) => {
  const v = labels[m.name] ?? ''
  if (m.op === '=') return v === m.value
  if (m.op === '!=') return v !== m.value
  const re = new RegExp(`^(?:${m.value})$`)
  return m.op === '=~' ? re.test(v) : !re.test(v)
}

const passes = (line: string, f: Filter) =>
  f.op === '|='
    ? line.includes(f.value)
    : f.op === '!='
      ? !line.includes(f.value)
      : f.op === '|~'
        ? new RegExp(f.value).test(line)
        : !new RegExp(f.value).test(line)

export function select(streams: Stream[], q: LogQuery, from: number, to: number): Stream[] {
  return streams
    .filter((s) => q.matchers.every((m) => matches(s.labels, m)))
    .map((s) => ({
      labels: s.labels,
      lines: s.lines.filter((l) => l.ts >= from && l.ts <= to && q.filters.every((f) => passes(l.line, f))),
    }))
    .filter((s) => s.lines.length)
}

export const labelText = (l: Labels) =>
  `{${Object.keys(l)
    .sort()
    .map((k) => `${k}="${l[k]}"`)
    .join(', ')}}`

/** A metric query at one time: a value per label set. */
export function metricAt(streams: Stream[], q: MetricQuery, at: number): { labels: Labels; value: number }[] {
  const hit = select(streams, q.log, at - q.range * 1000, at)
  const per = hit.map((s) => ({
    labels: s.labels,
    value: q.fn === 'rate' ? s.lines.length / q.range : s.lines.length,
  }))
  if (!q.by) return per
  const groups = new Map<string, { labels: Labels; value: number }>()
  for (const p of per) {
    const labels = Object.fromEntries(q.by.filter((k) => k in p.labels).map((k) => [k, p.labels[k]!]))
    const key = labelText(labels)
    const g = groups.get(key) ?? { labels, value: 0 }
    g.value += p.value
    groups.set(key, g)
  }
  return [...groups.values()]
}

// ---------- logcli ----------

export interface LogQueryRecord {
  query: string
  ok: boolean
  /** Lines (log query) or series (metric query) in the answer. */
  results: number
  /** The text of the lines shown (log queries), for the missions. */
  shown: string[]
  time: number
}

export async function readLogQueries(disk: Disk): Promise<LogQueryRecord[]> {
  try {
    return JSON.parse(await disk.readText(LOG_QUERIES)) as LogQueryRecord[]
  } catch {
    return []
  }
}

async function note(disk: Disk, r: LogQueryRecord) {
  const log = [...(await readLogQueries(disk)), r].slice(-40)
  await disk.mkdirp(LOG_QUERIES.slice(0, LOG_QUERIES.lastIndexOf('/')))
  await disk.writeText(LOG_QUERIES, JSON.stringify(log))
}

const iso = (ms: number) => {
  const d = new Date(ms + 9 * 3600_000)
  return `${d.toISOString().slice(0, 19)}+09:00`
}

type Out = { out: string; err: string; code: number }

export const LOGCLI_HELP = `사용법: logcli <명령>
  logcli labels [이름]                    라벨 이름들, 또는 그 라벨의 값들
  logcli series '{job="nginx"}'           고른 스트림 목록
  logcli query '<LogQL>' [--since=1h] [--limit=30] [--forward] [-q]
예) logcli query '{host="web-01", job="nginx"} |= " 502 "' --since=3h
    logcli query 'sum by (host) (count_over_time({job=~".+"} |~ "ERROR|FATAL" [10m]))'
(서버 로그는 기록된 하루치라, --since 는 가장 새 줄의 시각부터 거꾸로 세요)`

/** `logcli …` */
export async function logcli(disk: Disk, args: string[], now = Date.now()): Promise<Out> {
  const [cmd, ...rest] = args
  if (!cmd || cmd === 'help' || cmd === '--help') return { out: LOGCLI_HELP, err: '', code: cmd ? 0 : 1 }
  const streams = await readStreams(disk)
  if (cmd === 'labels') {
    if (rest[0]) {
      const values = [...new Set(streams.map((s) => s.labels[rest[0]!]).filter((v) => v !== undefined))].sort()
      return { out: values.join('\n'), err: '', code: 0 }
    }
    return { out: [...new Set(streams.flatMap((s) => Object.keys(s.labels)))].sort().join('\n'), err: '', code: 0 }
  }
  const flags = new Map<string, string>()
  const words: string[] = []
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!
    if (a === '--forward' || a === '-q' || a === '--quiet') flags.set(a, '1')
    else if (a.startsWith('--') && a.includes('=')) flags.set(a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1))
    else if (a === '--since' || a === '--limit') flags.set(a, rest[++i] ?? '')
    else if (a.startsWith('-')) return { out: '', err: `logcli: 모르는 옵션 ${a}`, code: 2 }
    else words.push(a)
  }
  const text = words.join(' ')
  if (!text)
    return { out: '', err: `logcli ${cmd}: 쿼리를 따옴표로 감싸 넣어요. 예) logcli ${cmd} '{job="nginx"}'`, code: 1 }
  const end = logClock(streams)
  let since: number
  try {
    since = duration(flags.get('--since') ?? '1h')
  } catch (e) {
    return { out: '', err: `logcli: ${(e as Error).message}`, code: 1 }
  }
  const limit = Number(flags.get('--limit') ?? 30)
  let query: Query
  try {
    query = parseQuery(text)
  } catch (e) {
    await note(disk, { query: text, ok: false, results: 0, shown: [], time: now })
    return { out: '', err: `parse error : ${(e as Error).message}`, code: 1 }
  }
  if (cmd === 'series') {
    const sel = query.kind === 'log' ? query.q : query.q.log
    const hit = streams.filter((s) => sel.matchers.every((m) => matches(s.labels, m)))
    return { out: hit.map((s) => labelText(s.labels)).join('\n'), err: '', code: 0 }
  }
  if (cmd !== 'query' && cmd !== 'instant-query')
    return { out: '', err: `logcli: 모르는 명령 '${cmd}'\n${LOGCLI_HELP}`, code: 2 }
  const quiet = flags.has('-q') || flags.has('--quiet')
  const head = quiet
    ? []
    : [
        `${LOKI_URL}/loki/api/v1/query_range?query=${encodeURIComponent(text)}`,
        `Common labels: (없음) · 기간: ${iso(end - since * 1000)} ~ ${iso(end)}`,
      ]
  if (query.kind === 'metric') {
    // Like a range query: one point every [range] over --since (at most 24), a block per series.
    const step = query.q.range * 1000
    const times: number[] = []
    for (let t = end; t > end - since * 1000 && times.length < 24; t -= step) times.unshift(t)
    const series = new Map<string, { labels: Labels; points: number[] }>()
    times.forEach((t, i) => {
      for (const v of metricAt(streams, query.q, t)) {
        const key = labelText(v.labels)
        const s = series.get(key) ?? { labels: v.labels, points: times.map(() => 0) }
        s.points[i] = v.value
        series.set(key, s)
      }
    })
    const show = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(4))
    const rows: string[] = []
    for (const s of series.values()) {
      rows.push(labelText(s.labels))
      s.points.forEach((v, i) => rows.push(`  ${iso(times[i]!).slice(11, 19)}  ${show(v)}`))
    }
    await note(disk, { query: text, ok: true, results: series.size, shown: rows, time: now })
    return { out: [...head, ...(rows.length ? rows : ['(결과 없음)'])].join('\n'), err: '', code: 0 }
  }
  const lines = select(streams, query.q, end - since * 1000, end)
    .flatMap((s) => s.lines.map((l) => ({ ...l, labels: s.labels })))
    .sort((a, b) => (flags.has('--forward') ? a.ts - b.ts : b.ts - a.ts))
  const shown = lines.slice(0, Number.isFinite(limit) && limit > 0 ? limit : 30)
  await note(disk, { query: text, ok: true, results: lines.length, shown: shown.map((l) => l.line), time: now })
  const rows = shown.map((l) => `${iso(l.ts)} {host="${l.labels.host}", job="${l.labels.job}"} ${l.line}`)
  if (lines.length > shown.length)
    rows.push(`(${lines.length}줄 중 ${shown.length}줄. 더 보려면 --limit=${lines.length})`)
  return {
    out: [...head, ...(rows.length ? rows : ['(결과 없음: --since 를 늘리거나 거르기를 줄여 봐요)'])].join('\n'),
    err: '',
    code: 0,
  }
}
