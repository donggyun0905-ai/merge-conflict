import type { Disk } from '../terminal/fs'
import { PromQLError, instant, range, seriesName, showValue } from './promql'
import { PROM_URL, RETENTION, STEP, allSeries, nowSec, readEnv } from './series'

/**
 * `promtool query instant|range|labels|series` against the company Prometheus (series.ts). Every
 * query, from the terminal or the dashboard app's 탐색 tab, is kept in a small log the missions read.
 */
export const QUERY_LOG = '/var/lib/mc/metrics/queries.json'
const SERVERS = /^https?:\/\/(prometheus|localhost|127\.0\.0\.1):9090\/?$/

export interface PromQuery {
  expr: string
  mode: 'instant' | 'range' | 'labels' | 'series'
  ok: boolean
  /** Series in the result. */
  results: number
  time: number
}

export async function readQueryLog(disk: Disk): Promise<PromQuery[]> {
  try {
    return JSON.parse(await disk.readText(QUERY_LOG)) as PromQuery[]
  } catch {
    return []
  }
}

export async function noteQuery(disk: Disk, q: PromQuery) {
  const log = [...(await readQueryLog(disk)), q].slice(-60)
  await disk.mkdirp(QUERY_LOG.slice(0, QUERY_LOG.lastIndexOf('/')))
  await disk.writeText(QUERY_LOG, JSON.stringify(log))
}

const USAGE = `usage: promtool query <command> [<flags>] <server> [<args>]

Commands:
  query instant [--time=<시각>] <server> <expr>     한 시각의 값
  query range --start=… --end=… [--step=15s] <server> <expr>   시간에 따른 값
  query labels <server> <label>                     라벨 값 목록 (__name__ = 지표 이름)
  query series --match=<selector> <server>          맞는 시계열 목록
  check rules <파일>                                (알림 규칙 검사는 아직 없어요)

회사 Prometheus: ${PROM_URL}`

const parseTime = (v: string, now: number) => {
  if (/^now(-\d+[smh])?$/.test(v)) {
    const m = v.match(/-(\d+)([smh])/)
    return m ? now - Number(m[1]) * { s: 1, m: 60, h: 3600 }[m[2] as 's' | 'm' | 'h'] : now
  }
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v)
  const d = Date.parse(v)
  return Number.isNaN(d) ? null : Math.floor(d / 1000)
}

export async function promtool(disk: Disk, args: string[], nowMs = Date.now()) {
  const out: string[] = []
  const err = (text: string, code = 1) => ({ out: out.join('\n'), err: text, code })
  if (!args.length || args[0] === '--help' || args[0] === '-h') return { out: USAGE, err: '', code: 0 }
  if (args[0] === '--version')
    return {
      out: 'promtool, version 3.5.0 (branch: HEAD, revision: 8be3a9560fbdd18a94dedec4b747c35178177202)',
      err: '',
      code: 0,
    }
  if (args[0] === 'check') return err('promtool: check 는 알림 규칙과 같이 나와요 (아직 없어요). 지금은 query 만 돼요.')
  if (args[0] !== 'query') return err(`promtool: error: expected command but got "${args[0]}", try --help`)
  const sub = args[1]
  const flags: Record<string, string> = {}
  const pos: string[] = []
  for (let i = 2; i < args.length; i++) {
    const a = args[i]!
    const m = a.match(/^--([\w-]+)(?:=(.*))?$/)
    if (m) flags[m[1]!] = m[2] ?? args[++i] ?? ''
    else pos.push(a)
  }
  const server = pos[0]
  if (!server) return err(`promtool: error: required argument 'server' not provided, try --help`)
  if (!SERVERS.test(server)) {
    const host = server.replace(/^https?:\/\//, '').replace(/[:/].*$/, '')
    return err(
      `error querying: Post "${server.replace(/\/$/, '')}/api/v1/query": dial tcp: lookup ${host}: no such host\n(회사 Prometheus 는 ${PROM_URL} 이에요)`,
    )
  }
  const now = nowSec(nowMs)
  const series = allSeries(await readEnv(disk))
  const log = (expr: string, mode: PromQuery['mode'], ok: boolean, results: number) =>
    noteQuery(disk, { expr, mode, ok, results, time: nowMs })

  if (sub === 'labels') {
    const label = pos[1]
    if (!label) return err(`promtool: error: required argument 'name' not provided, try --help`)
    const values = [...new Set(series.map((s) => s.labels[label]).filter((v) => v !== undefined))].sort()
    await log(`labels ${label}`, 'labels', true, values.length)
    return { out: values.join('\n'), err: '', code: 0 }
  }
  if (sub === 'series') {
    const match = flags.match
    if (!match) return err(`promtool: error: required flag --match not provided, try --help`)
    try {
      const v = instant(series, now, match)
      if (v.kind !== 'vector') throw new PromQLError('--match 에는 지표 선택자 (예: up{job="node"}) 를 써요')
      await log(match, 'series', true, v.samples.length)
      return { out: v.samples.map((s) => seriesName(s.labels)).join('\n'), err: '', code: 0 }
    } catch (e) {
      await log(match, 'series', false, 0)
      return err(`error querying: bad_data: invalid parameter "match[]": ${(e as Error).message}`)
    }
  }
  if (sub !== 'instant' && sub !== 'range')
    return err(`promtool: error: expected command but got "${sub ?? ''}", try --help`)
  const expr = pos[1]
  if (!expr) return err(`promtool: error: required argument 'expr' not provided, try --help`)
  try {
    if (sub === 'instant') {
      const at = flags.time ? parseTime(flags.time, now) : now
      if (at === null) return err(`promtool: error: cannot parse --time "${flags.time}"`)
      const v = instant(series, now, expr, at)
      if (v.kind === 'scalar') {
        await log(expr, 'instant', true, 1)
        return { out: `scalar: ${showValue(v.value)} @[${at.toFixed(3)}]`, err: '', code: 0 }
      }
      for (const s of v.samples) out.push(`${seriesName(s.labels)} => ${showValue(s.value)} @[${at.toFixed(3)}]`)
      await log(expr, 'instant', true, v.samples.length)
      return { out: out.join('\n'), err: '', code: 0 }
    }
    const start = parseTime(flags.start ?? 'now-15m', now)
    const end = parseTime(flags.end ?? 'now', now)
    const step = Number((flags.step ?? '15s').replace(/s$/, '')) || STEP
    if (start === null || end === null) return err('promtool: error: --start · --end 는 유닉스 초나 now-15m 처럼 써요')
    if (end - start > RETENTION) return err(`promtool: 연습용 Prometheus 는 최근 1시간만 있어요 (--start=now-1h)`)
    const lines = range(series, now, expr, start, end, step)
    for (const l of lines) {
      out.push(`${seriesName(l.labels)} =>`)
      for (const [t, v] of l.points) out.push(`${showValue(v)} @[${t.toFixed(3)}]`)
    }
    await log(expr, 'range', true, lines.length)
    return { out: out.join('\n'), err: '', code: 0 }
  } catch (e) {
    await log(expr, sub, false, 0)
    if (e instanceof PromQLError) return err(`error querying: bad_data: invalid parameter "query": ${e.message}`)
    throw e
  }
}
