import { describe, expect, it } from 'vitest'
import { readQueryLog } from '../metrics/cli'
import { PromQLError, instant, parse } from '../metrics/promql'
import { allSeries, nowSec } from '../metrics/series'
import { readState, writeState } from '../terminal/server'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** The company Prometheus: made-up series, a small PromQL, promtool. */

const NOW = nowSec(Date.UTC(2026, 2, 6, 9, 30))
const normal = allSeries({ apiUp: true, busSlow: false })
const slow = allSeries({ apiUp: true, busSlow: true })
const vec = (series = normal, expr: string) => {
  const v = instant(series, NOW, expr)
  if (v.kind !== 'vector') throw new Error('scalar')
  return v.samples
}
const one = (expr: string, series = normal) => {
  const v = instant(series, NOW, expr)
  return v.kind === 'scalar' ? v.value : v.samples[0]!.value
}

describe('PromQL', () => {
  it('선택자 · 라벨 맞추기 (= != =~ !~)', () => {
    expect(vec(normal, 'up')).toHaveLength(5)
    expect(vec(normal, 'up{job="node"}')).toHaveLength(3)
    expect(vec(normal, 'http_requests_total{route=~"/api/(bus|dust)", status!="200"}')).toHaveLength(2)
    expect(vec(normal, 'http_requests_total{status!~"2.."}').every((s) => s.labels.status !== '200')).toBe(true)
  })

  it('rate · sum by: 초당 요청 수는 대략 경로마다 정한 값 (12 · 6 · 2)', () => {
    const byRoute = vec(normal, 'sum by (route) (rate(http_requests_total[5m]))')
    const bus = byRoute.find((s) => s.labels.route === '/api/bus')!.value
    expect(bus).toBeGreaterThan(12 * 0.65)
    expect(bus).toBeLessThan(12 * 1.35)
    expect(byRoute[0]!.labels).toEqual({ route: byRoute[0]!.labels.route })
    const total = one('sum(rate(http_requests_total[5m]))')
    expect(total).toBeGreaterThan(20 * 0.65)
  })

  it('오류 비율 · 비교 연산', () => {
    const ratio = one('sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))')
    expect(ratio).toBeGreaterThan(0.005)
    expect(ratio).toBeLessThan(0.03)
    const slowRatio = one(
      'sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))',
      slow,
    )
    expect(slowRatio).toBeGreaterThan(0.4)
    expect(vec(normal, 'up == 0')).toHaveLength(0)
    expect(vec(normal, 'up == bool 1')).toHaveLength(5)
  })

  it('histogram_quantile: 평소 bus p95 는 0.5초 밑, 공공 API 가 느리면 4초가 넘어요', () => {
    const q =
      'histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket{route="/api/bus"}[5m])))'
    const p95 = one(q)
    expect(p95).toBeGreaterThan(0.25)
    expect(p95).toBeLessThanOrEqual(0.5)
    expect(one(q, slow)).toBeGreaterThan(4)
  })

  it('오류는 Prometheus 문구로', () => {
    expect(() => parse('rate(http_requests_total)')).not.toThrow()
    expect(() => instant(normal, NOW, 'rate(http_requests_total)')).toThrow(/expected type range vector/)
    expect(() => instant(normal, NOW, 'http_requests_total[5m]')).toThrow(/range vector/)
    expect(() => parse('sum(up')).toThrow(PromQLError)
    expect(() => parse('foo(up)')).toThrow(/unknown function with name "foo"/)
    expect(() => parse('{}')).toThrow(/at least one non-empty matcher/)
  })

  it('카운터가 0 으로 돌아가도 (재시작) rate 는 음수가 아니에요', () => {
    expect(vec(normal, 'rate(http_requests_total[5m]) < 0')).toHaveLength(0)
  })
})

describe('promtool', () => {
  it('query labels · instant · range, 잘못된 서버, 쿼리 기록', async () => {
    const disk = freshDisk()
    const t = testWorkspace(disk)
    const run = async (line: string) => {
      t.output.length = 0
      await t.shell.run(line)
      return plainText(t.output.join(''))
    }
    const names = await run('promtool query labels http://prometheus:9090 __name__')
    expect(names).toContain('http_requests_total')
    expect(names).toContain('kafka_consumergroup_lag')
    const out = await run('promtool query instant http://prometheus:9090 \'up{job="commute-api"}\'')
    expect(out).toMatch(/^up\{instance="web-01:8080", job="commute-api"\} => 1 @\[\d+\.000\]/m)
    const r = await run(
      'promtool query range --start=now-1m --end=now http://prometheus:9090 \'up{job="commute-api"}\'',
    )
    expect(r.match(/=> \n|=>\n/g)?.length ?? r.split('=>').length - 1).toBe(1)
    expect(await run("promtool query instant http://grafana:3000 'up'")).toContain('no such host')
    expect(await run("promtool query instant http://prometheus:9090 'sum(up'")).toContain('parse error')
    const log = await readQueryLog(disk)
    expect(log.map((q) => [q.mode, q.ok])).toEqual([
      ['labels', true],
      ['instant', true],
      ['range', true],
      ['instant', false],
    ])
  })

  it('commute-api 가 멈추면 up 이 0', async () => {
    const disk = freshDisk()
    await writeState(disk, { ...(await readState(disk)), status: 'failed' })
    const t = testWorkspace(disk)
    await t.shell.run('promtool query instant http://prometheus:9090 \'up{job="commute-api"} == 0\'')
    expect(plainText(t.output.join(''))).toContain('=> 0')
  })
})
