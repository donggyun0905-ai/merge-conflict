import { parse as parseYaml } from 'yaml'
import type { Disk } from '../terminal/fs'
import type { Labels } from './series'

/**
 * Alertmanager's routing (docs/GAPS_PLAN.md G-5b): the route tree in AM_CONF decides which receiver
 * (the team's #alerts room, the on-call pager) gets an alert, by its labels. `amtool check-config` and
 * `amtool config routes test` are the real tools' names and output.
 */
export const AM_CONF = '/etc/alertmanager/alertmanager.yml'

export const DEFAULT_AM = `# Alertmanager: 알림을 누구에게 보낼지 (데이터플랫폼 · 서비스개발 공용)
global:
  resolve_timeout: 5m

route:
  receiver: team-alerts          # 기본: 메신저 #alerts 방
  group_by: ['alertname', 'instance']
  group_wait: 30s
  repeat_interval: 4h
  routes: []                     # 여기에 심각도별 경로를 더해요

receivers:
  - name: team-alerts
    webhook_configs:
      - url: http://messenger.dativus.internal/hooks/alerts
  - name: oncall-pager
    webhook_configs:
      - url: http://pager.dativus.internal/hooks/oncall
`

interface Route {
  receiver?: string
  matchers: { name: string; op: '=' | '!=' | '=~' | '!~'; value: string }[]
  continue: boolean
  routes: Route[]
}

export class AmError extends Error {}

function matcher(s: string): Route['matchers'][number] {
  const m = s.trim().match(/^([a-zA-Z_]\w*)\s*(=~|!~|!=|=)\s*"?([^"]*)"?$/)
  if (!m) throw new AmError(`bad matcher format: ${s}`)
  return { name: m[1]!, op: m[2] as '=', value: m[3]! }
}

function route(r: Record<string, unknown>, receivers: Set<string>, top: boolean): Route {
  const rec = r.receiver === undefined ? undefined : String(r.receiver)
  if (top && !rec) throw new AmError('root route must specify a default receiver')
  if (rec && !receivers.has(rec)) throw new AmError(`undefined receiver "${rec}" used in route`)
  const ms: Route['matchers'] = []
  if (r.matchers !== undefined) {
    if (!Array.isArray(r.matchers)) throw new AmError('matchers 는 목록이에요: matchers: [\'severity="page"\']')
    for (const m of r.matchers) ms.push(matcher(String(m)))
  }
  if (r.match && typeof r.match === 'object')
    for (const [k, v] of Object.entries(r.match)) ms.push({ name: k, op: '=', value: String(v) })
  const kids = r.routes ?? []
  if (!Array.isArray(kids)) throw new AmError('routes 는 목록이에요')
  return {
    ...(rec ? { receiver: rec } : {}),
    matchers: ms,
    continue: r.continue === true,
    routes: kids.map((k) => route(k as Record<string, unknown>, receivers, false)),
  }
}

export interface AmConfig {
  route: Route
  receivers: string[]
  inhibit: number
}

export function parseAm(text: string): AmConfig {
  let doc: Record<string, unknown>
  try {
    doc = parseYaml(text) as Record<string, unknown>
  } catch (e) {
    throw new AmError(`yaml: ${(e as Error).message.split('\n')[0]}`)
  }
  if (!doc || typeof doc !== 'object') throw new AmError('no route provided in config')
  const recs = Array.isArray(doc.receivers) ? (doc.receivers as { name?: string }[]) : []
  const names = new Set<string>()
  for (const r of recs) {
    if (!r?.name) throw new AmError('missing name in receiver')
    if (names.has(r.name)) throw new AmError(`notification config name "${r.name}" is not unique`)
    names.add(r.name)
  }
  if (!doc.route || typeof doc.route !== 'object') throw new AmError('no routes provided')
  return {
    route: route(doc.route as Record<string, unknown>, names, true),
    receivers: [...names],
    inhibit: Array.isArray(doc.inhibit_rules) ? doc.inhibit_rules.length : 0,
  }
}

const hits = (r: Route, l: Labels) =>
  r.matchers.every((m) => {
    const v = l[m.name] ?? ''
    if (m.op === '=') return v === m.value
    if (m.op === '!=') return v !== m.value
    const re = new RegExp(`^(?:${m.value})$`)
    return m.op === '=~' ? re.test(v) : !re.test(v)
  })

/** The receivers an alert with these labels goes to (Alertmanager's depth-first walk). */
export function receiversFor(c: AmConfig, labels: Labels): string[] {
  const walk = (r: Route, inherited: string): string[] => {
    const rec = r.receiver ?? inherited
    const out: string[] = []
    for (const k of r.routes) {
      if (!hits(k, labels)) continue
      out.push(...walk(k, rec))
      if (!k.continue) break
    }
    return out.length ? out : [rec]
  }
  return walk(c.route, c.route.receiver!)
}

export async function readAm(disk: Disk) {
  return (await disk.exists(AM_CONF)) ? disk.readText(AM_CONF) : DEFAULT_AM
}

/** amtool check-config [file] · amtool config routes test [--config.file=…] label=value … */
export async function amtool(disk: Disk, args: string[], cwd: string) {
  const file = (a: string[]) => {
    const f = a.find((x) => x.startsWith('--config.file='))?.slice(14)
    return f ? (f.startsWith('/') ? f : `${cwd}/${f}`) : AM_CONF
  }
  if (args[0] === '--version')
    return {
      out: 'amtool, version 0.28.1 (branch: HEAD, revision: b2099eaa2c9ebc25edb26517cb9c732738e93910)',
      err: '',
      code: 0,
    }
  if (args[0] === 'check-config') {
    const paths = args.slice(1).filter((a) => !a.startsWith('-'))
    const out: string[] = []
    let code = 0
    for (const p of paths.length ? paths : [AM_CONF]) {
      const abs = p.startsWith('/') ? p : `${cwd}/${p}`
      if (!(await disk.exists(abs))) {
        out.push(`Checking '${p}'  FAILED: open ${p}: no such file or directory`)
        code = 1
        continue
      }
      try {
        const c = parseAm(await disk.readText(abs))
        out.push(
          `Checking '${p}'  SUCCESS`,
          'Found:',
          ' - global config',
          ' - route',
          ` - ${c.inhibit} inhibit rules`,
          ` - ${c.receivers.length} receivers`,
          ' - 0 templates',
        )
      } catch (e) {
        out.push(`Checking '${p}'  FAILED: ${(e as Error).message}`)
        code = 1
      }
      out.push('')
    }
    return { out: out.join('\n').trimEnd(), err: '', code }
  }
  if (args[0] === 'config' && args[1] === 'routes' && args[2] === 'test') {
    const rest = args.slice(3)
    const f = file(rest)
    let c: AmConfig
    try {
      c = parseAm(await readAm(disk).then((d) => (f === AM_CONF ? d : disk.readText(f))))
    } catch (e) {
      return { out: '', err: `amtool: error: ${(e as Error).message}`, code: 1 }
    }
    const labels: Labels = {}
    for (const a of rest.filter((x) => !x.startsWith('-'))) {
      const m = a.match(/^([a-zA-Z_]\w*)=(.*)$/)
      if (!m) return { out: '', err: `amtool: error: bad matcher format: ${a}`, code: 1 }
      labels[m[1]!] = m[2]!.replace(/^"|"$/g, '')
    }
    return { out: receiversFor(c, labels).join(','), err: '', code: 0 }
  }
  return {
    out: '',
    err: 'usage: amtool check-config [<file>...] | amtool config routes test [--config.file=…] <label=value>...\n(연습용 amtool 은 이 두 가지만 돼요)',
    code: args.length ? 1 : 0,
  }
}
