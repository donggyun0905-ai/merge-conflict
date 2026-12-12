import type { Disk } from '../terminal/fs'
import { noteQuery } from './cli'
import { PromQLError, instant } from './promql'
import { evalRules, readLoaded, reload } from './rules'
import { allSeries, nowSec, readEnv } from './series'

/**
 * Prometheus's HTTP API on the PC's network (http/server.ts sends `prometheus:9090` here):
 * /api/v1/query, /api/v1/rules, /api/v1/alerts, POST /-/reload, /-/healthy.
 */
export const PROM_HOSTS = ['prometheus']
export const PROM_PORT = 9090

interface Reply {
  status: number
  body: string
  ms: number
  headers: [string, string][]
}
const json = (status: number, body: unknown, ms = 6): Reply => ({
  status,
  body: JSON.stringify(body),
  ms,
  headers: [['Content-Type', 'application/json']],
})
const text = (status: number, body: string): Reply => ({
  status,
  body,
  ms: 4,
  headers: [['Content-Type', 'text/plain; charset=utf-8']],
})
const iso = (s: number) => new Date(s * 1000).toISOString()

export async function prometheusApi(
  disk: Disk,
  req: { method: string; path: string; query: URLSearchParams; body: string },
  nowMs: number,
): Promise<Reply> {
  const now = nowSec(nowMs)
  if (req.path === '/-/healthy') return text(200, 'Prometheus Server is Healthy.\n')
  if (req.path === '/-/reload') {
    if (req.method !== 'POST' && req.method !== 'PUT') return text(405, 'Only POST or PUT requests allowed\n')
    const r = await reload(disk, nowMs)
    return r.ok
      ? text(200, '')
      : text(
          500,
          `failed to reload config: one or more errors occurred while applying the new configuration\n${r.error}\n`,
        )
  }
  const series = allSeries(await readEnv(disk))
  if (req.path === '/api/v1/query') {
    const params = new URLSearchParams(req.query)
    if (req.method === 'POST') for (const [k, v] of new URLSearchParams(req.body)) params.set(k, v)
    const q = params.get('query')
    if (!q)
      return json(400, {
        status: 'error',
        errorType: 'bad_data',
        error: 'invalid parameter "query": unknown position: parse error: no expression found in input',
      })
    try {
      const v = instant(series, now, q)
      await noteQuery(disk, {
        expr: q,
        mode: 'instant',
        ok: true,
        results: v.kind === 'scalar' ? 1 : v.samples.length,
        time: nowMs,
      })
      return json(200, {
        status: 'success',
        data:
          v.kind === 'scalar'
            ? { resultType: 'scalar', result: [now, String(v.value)] }
            : {
                resultType: 'vector',
                result: v.samples.map((s) => ({ metric: s.labels, value: [now, String(s.value)] })),
              },
      })
    } catch (e) {
      if (!(e instanceof PromQLError)) throw e
      await noteQuery(disk, { expr: q, mode: 'instant', ok: false, results: 0, time: nowMs })
      return json(400, { status: 'error', errorType: 'bad_data', error: `invalid parameter "query": ${e.message}` })
    }
  }
  if (req.path === '/api/v1/rules' || req.path === '/api/v1/alerts') {
    const loaded = await readLoaded(disk)
    const statuses = evalRules(series, now, loaded.rules)
    const alertJson = (a: (typeof statuses)[number]['alerts'][number]) => ({
      labels: a.labels,
      annotations: a.rule.annotations,
      state: a.state,
      activeAt: iso(a.activeAt),
      value: String(a.value),
    })
    if (req.path === '/api/v1/alerts')
      return json(200, { status: 'success', data: { alerts: statuses.flatMap((s) => s.alerts.map(alertJson)) } })
    const groups = [...new Set(loaded.rules.map((r) => `${r.file}\n${r.group}`))].map((k) => {
      const [file, name] = k.split('\n')
      return {
        name,
        file,
        interval: 15,
        rules: statuses
          .filter((s) => s.rule.file === file && s.rule.group === name)
          .map((s) => ({
            name: s.rule.alert,
            query: s.rule.expr,
            duration: s.rule.for,
            labels: s.rule.labels,
            annotations: s.rule.annotations,
            alerts: s.alerts.map(alertJson),
            health: s.error ? 'err' : 'ok',
            ...(s.error ? { lastError: s.error } : {}),
            state: s.state,
            type: 'alerting',
          })),
      }
    })
    return json(200, { status: 'success', data: { groups } })
  }
  return text(404, '404 page not found\n')
}
