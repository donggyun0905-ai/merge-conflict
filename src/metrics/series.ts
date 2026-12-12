import { readState } from '../terminal/server'
import type { Disk } from '../terminal/fs'

/**
 * The company's Prometheus (docs/GAPS_PLAN.md G-5): time series made up on the spot from the state the
 * other engines keep (is commute-api running, how slow is the public bus API), one sample every 15
 * seconds over the last hour. Counters only go up; each series' rate wobbles over a 30-minute cycle so
 * graphs look alive but every value can be worked out again (tests and missions do).
 */
export const STEP = 15
/** How far back the data goes, in seconds. */
export const RETENTION = 3600
export const PROM_URL = 'http://prometheus:9090'

export type Labels = Record<string, string>

export interface SeriesDef {
  labels: Labels
  /** Counters: the total at time t (seconds). Gauges: the value at t. */
  at(t: number): number
}

/** What the series depend on, read from the other engines' state. */
export interface MetricsEnv {
  apiUp: boolean
  busSlow: boolean
}

export async function readEnv(disk: Disk): Promise<MetricsEnv> {
  const s = await readState(disk)
  return { apiUp: s.status === 'active', busSlow: (s.busUpstreamMs ?? 100) > 5000 }
}

const CYCLE = 1800
/** When the processes started (counters count from here). */
const T0 = 1_780_000_000
/** ∫ base·(1 + a·sin(2πt/CYCLE)) dt from 0 to t: a counter whose rate wobbles by ±a. */
const wobble = (base: number, t: number, a = 0.3, phase = 0) =>
  base * (t + ((a * CYCLE) / (2 * Math.PI)) * (Math.cos(phase) - Math.cos((2 * Math.PI * t) / CYCLE + phase)))

export const ROUTES = [
  { route: '/api/bus', rps: 12, err: 0.02 },
  { route: '/api/dust', rps: 6, err: 0.005 },
  { route: '/api/stations', rps: 2, err: 0 },
]
export const BUCKETS = ['0.1', '0.25', '0.5', '1', '2.5', '5', '+Inf']
/** The share of a route's requests at or under each bucket bound. */
const LATENCY: Record<string, number[]> = {
  '/api/bus': [0.3, 0.8, 0.97, 0.99, 1, 1, 1],
  '/api/dust': [0.7, 0.95, 0.99, 1, 1, 1, 1],
  '/api/stations': [0.98, 1, 1, 1, 1, 1, 1],
  // The public bus API takes 9 s: the 5 s timeout answers 504, a few come from the cache first.
  slow: [0.02, 0.1, 0.13, 0.15, 0.15, 1, 1],
}
const MEAN: Record<string, number> = { '/api/bus': 0.18, '/api/dust': 0.08, '/api/stations': 0.03, slow: 4.3 }

const API = { job: 'commute-api', instance: 'web-01:8080' }

export function allSeries(env: MetricsEnv): SeriesDef[] {
  const out: SeriesDef[] = []
  const on = env.apiUp ? 1 : 0
  for (const [i, r] of ROUTES.entries()) {
    const slow = env.busSlow && r.route === '/api/bus'
    const shares: [string, number][] = slow
      ? [
          ['200', 0.15],
          ['504', 0.85],
        ]
      : [
          ['200', 1 - r.err],
          ['500', r.err],
        ]
    const total = (t: number) => on * wobble(r.rps, t - T0, 0.3, i)
    for (const [status, share] of shares) {
      if (!share) continue
      out.push({
        labels: { __name__: 'http_requests_total', ...API, route: r.route, method: 'GET', status },
        at: (t) => Math.floor(total(t) * share),
      })
    }
    const lat = LATENCY[slow ? 'slow' : r.route]!
    for (const [b, le] of BUCKETS.entries())
      out.push({
        labels: { __name__: 'http_request_duration_seconds_bucket', ...API, route: r.route, le },
        at: (t) => Math.floor(total(t) * lat[b]!),
      })
    out.push({
      labels: { __name__: 'http_request_duration_seconds_count', ...API, route: r.route },
      at: (t) => Math.floor(total(t)),
    })
    out.push({
      labels: { __name__: 'http_request_duration_seconds_sum', ...API, route: r.route },
      at: (t) => Math.round(total(t) * MEAN[slow ? 'slow' : r.route]! * 1000) / 1000,
    })
  }
  out.push({ labels: { __name__: 'up', ...API }, at: () => on })
  for (const host of ['web-01', 'batch-01', 'db-01']) {
    out.push({ labels: { __name__: 'up', job: 'node', instance: `${host}:9100` }, at: () => 1 })
    const size = host === 'db-01' ? 500e9 : 100e9
    const used = host === 'db-01' ? 0.62 : host === 'batch-01' ? 0.81 : 0.44
    out.push({
      labels: { __name__: 'node_filesystem_size_bytes', instance: `${host}:9100`, mountpoint: '/', fstype: 'ext4' },
      at: () => size,
    })
    out.push({
      labels: { __name__: 'node_filesystem_avail_bytes', instance: `${host}:9100`, mountpoint: '/', fstype: 'ext4' },
      // batch-01 fills up a little during the hour (the nightly batch's temp files).
      at: (t) => Math.round(size * (1 - used) - (host === 'batch-01' ? (t % RETENTION) * 1e5 : 0)),
    })
    out.push({
      labels: { __name__: 'node_cpu_seconds_total', instance: `${host}:9100`, mode: 'idle' },
      at: (t) => Math.round(wobble(host === 'batch-01' ? 1.2 : 3.4, t - T0, 0.2, 2) * 100) / 100,
    })
  }
  // batch-01 runs a short job every 5 minutes: the load jumps to ~6 for about a minute, then settles.
  out.push({
    labels: { __name__: 'node_load1', instance: 'batch-01:9100' },
    at: (t) => (t % 300 < 60 ? 6.2 : 1.4),
  })
  out.push({ labels: { __name__: 'node_load1', instance: 'web-01:9100' }, at: () => 0.8 })
  out.push({ labels: { __name__: 'node_load1', instance: 'db-01:9100' }, at: () => 1.1 })
  out.push({ labels: { __name__: 'up', job: 'kafka', instance: 'kafka-1:9308' }, at: () => 1 })
  out.push({
    labels: { __name__: 'kafka_consumergroup_lag', group: 'order-service', topic: 'orders', instance: 'kafka-1:9308' },
    at: (t) => Math.round(40 + 30 * Math.sin((2 * Math.PI * t) / CYCLE)),
  })
  return out
}

/** The newest sample time (a multiple of STEP), in seconds. */
export const nowSec = (ms: number = Date.now()) => Math.floor(ms / 1000 / STEP) * STEP
