import { parse as parseYaml } from 'yaml'
import type { Disk } from '../terminal/fs'
import { PromQLError, instant, parse } from './promql'
import type { Labels, SeriesDef } from './series'
import { RETENTION, STEP } from './series'

/**
 * Alerting rules (docs/GAPS_PLAN.md G-5b), the Prometheus file format: groups of rules with `alert`,
 * `expr`, `for`, `labels`, `annotations`. Prometheus reads the files under RULES_DIR only when it is
 * reloaded (`curl -X POST http://prometheus:9090/-/reload`), so a saved file does nothing until then.
 * An alert is evaluated every 15 s over the hour the store keeps: pending while its expression has
 * been true for less than `for`, firing after; every inactive → firing change is one notification.
 */
export const RULES_DIR = '/etc/prometheus/rules'
export const LOADED = '/var/lib/mc/metrics/loaded-rules.json'

export interface AlertRule {
  group: string
  file: string
  alert: string
  expr: string
  /** Seconds. */
  for: number
  labels: Labels
  annotations: Labels
}

export class RuleError extends Error {}

const DUR = /^(\d+)(s|m|h)$/
export const seconds = (v: string) => {
  const m = v.match(DUR)
  return m ? Number(m[1]) * { s: 1, m: 60, h: 3600 }[m[2] as 's' | 'm' | 'h'] : null
}

/** Parse one rules file, with promtool's errors (`group "x", rule 1, "y": …`). */
export function parseRules(text: string, file: string): AlertRule[] {
  let doc: unknown
  try {
    doc = parseYaml(text)
  } catch (e) {
    throw new RuleError(`${file}: yaml: ${(e as Error).message.split('\n')[0]}`)
  }
  const groups = (doc as { groups?: unknown })?.groups
  if (!Array.isArray(groups)) throw new RuleError(`${file}: groups 가 없어요 (맨 위에 groups: 목록)`)
  const out: AlertRule[] = []
  const names = new Set<string>()
  for (const g of groups as { name?: string; rules?: unknown }[]) {
    if (!g?.name) throw new RuleError(`${file}: Groupname must not be empty`)
    if (names.has(g.name)) throw new RuleError(`${file}: ${g.name}: groupname must be unique`)
    names.add(g.name)
    if (!Array.isArray(g.rules)) throw new RuleError(`${file}: group "${g.name}": rules 가 없어요`)
    for (const [i, r] of (g.rules as Record<string, unknown>[]).entries()) {
      const where = `${file}: group "${g.name}", rule ${i + 1}, "${String(r?.alert ?? r?.record ?? '')}"`
      if (r?.record)
        throw new RuleError(`${where}: 녹음 규칙 (record) 은 이 연습용 Prometheus 에 없어요. alert 만 써요`)
      if (!r?.alert) throw new RuleError(`${where}: one of 'record' or 'alert' must be set`)
      if (typeof r.expr !== 'string' || !r.expr.trim())
        throw new RuleError(`${where}: field 'expr' must be set in rule`)
      try {
        parse(r.expr)
      } catch (e) {
        throw new RuleError(`${where}: could not parse expression: ${(e as Error).message}`)
      }
      const f = r.for === undefined ? 0 : seconds(String(r.for))
      if (f === null) throw new RuleError(`${where}: not a valid duration string: "${String(r.for)}"`)
      const strMap = (v: unknown, what: string): Labels => {
        if (v === undefined || v === null) return {}
        if (typeof v !== 'object' || Array.isArray(v)) throw new RuleError(`${where}: ${what} 는 이름: 값 목록이에요`)
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)]))
      }
      out.push({
        group: g.name,
        file,
        alert: String(r.alert),
        expr: r.expr.trim(),
        for: f,
        labels: strMap(r.labels, 'labels'),
        annotations: strMap(r.annotations, 'annotations'),
      })
    }
  }
  return out
}

/** Every rules file under RULES_DIR as it is on disk now: rules, or the first error. */
export async function readRuleFiles(disk: Disk): Promise<{ rules: AlertRule[]; error: string | null }> {
  if (!(await disk.isDir(RULES_DIR))) return { rules: [], error: null }
  const rules: AlertRule[] = []
  for (const name of (await disk.pfs.readdir(RULES_DIR)).sort()) {
    if (!/\.ya?ml$/.test(name)) continue
    try {
      rules.push(...parseRules(await disk.readText(`${RULES_DIR}/${name}`), `${RULES_DIR}/${name}`))
    } catch (e) {
      return { rules: [], error: (e as Error).message }
    }
  }
  return { rules, error: null }
}

export interface Loaded {
  rules: AlertRule[]
  time: number
  reloads: number
}

export async function readLoaded(disk: Disk): Promise<Loaded> {
  try {
    return JSON.parse(await disk.readText(LOADED)) as Loaded
  } catch {
    return { rules: [], time: 0, reloads: 0 }
  }
}

/** POST /-/reload: read the files again; a broken file keeps the old rules (like Prometheus). */
export async function reload(disk: Disk, now = Date.now()) {
  const { rules, error } = await readRuleFiles(disk)
  const old = await readLoaded(disk)
  if (error) return { ok: false, error }
  await disk.mkdirp(LOADED.slice(0, LOADED.lastIndexOf('/')))
  await disk.writeText(LOADED, JSON.stringify({ rules, time: now, reloads: old.reloads + 1 }))
  return { ok: true, error: null }
}

export interface AlertInstance {
  rule: AlertRule
  labels: Labels
  state: 'pending' | 'firing'
  /** When the expression became true (seconds). */
  activeAt: number
  value: number
}

export interface RuleStatus {
  rule: AlertRule
  state: 'inactive' | 'pending' | 'firing'
  alerts: AlertInstance[]
  /** Notifications in the last hour (inactive → firing changes). */
  firings: number
  error: string | null
}

const key = (l: Labels) => JSON.stringify(Object.entries(l).sort())

/** Evaluate a rule at every step of the hour the store keeps. */
export function evalRule(series: SeriesDef[], now: number, rule: AlertRule): RuleStatus {
  const since = new Map<string, { labels: Labels; at: number; value: number; firing: boolean }>()
  let firings = 0
  try {
    for (let t = now - RETENTION + STEP; t <= now; t += STEP) {
      const v = instant(series, now, rule.expr, t)
      const samples = v.kind === 'scalar' ? (v.value ? [{ labels: {}, value: v.value }] : []) : v.samples
      const seen = new Set<string>()
      for (const s of samples) {
        const labels = {
          ...Object.fromEntries(Object.entries(s.labels).filter(([k]) => k !== '__name__')),
          alertname: rule.alert,
          ...rule.labels,
        }
        const k = key(labels)
        seen.add(k)
        const cur = since.get(k) ?? { labels, at: t, value: s.value, firing: false }
        cur.value = s.value
        if (!cur.firing && t - cur.at >= rule.for) {
          cur.firing = true
          firings++
        }
        since.set(k, cur)
      }
      for (const k of [...since.keys()]) if (!seen.has(k)) since.delete(k)
    }
  } catch (e) {
    if (!(e instanceof PromQLError)) throw e
    return { rule, state: 'inactive', alerts: [], firings: 0, error: e.message }
  }
  const alerts: AlertInstance[] = [...since.values()].map((a) => ({
    rule,
    labels: a.labels,
    state: a.firing ? 'firing' : 'pending',
    activeAt: a.at,
    value: a.value,
  }))
  const state = alerts.some((a) => a.state === 'firing') ? 'firing' : alerts.length ? 'pending' : 'inactive'
  return { rule, state, alerts, firings, error: null }
}

export const evalRules = (series: SeriesDef[], now: number, rules: AlertRule[]) =>
  rules.map((r) => evalRule(series, now, r))
