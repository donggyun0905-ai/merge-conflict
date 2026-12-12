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

describe('알림 규칙 · Alertmanager', () => {
  const RULES = `groups:
  - name: nodes
    rules:
      - alert: DiskAlmostFull
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크 20% 미만"
      - alert: HighLoad
        expr: node_load1 > 4
        labels:
          severity: warning
`
  const setup = async () => {
    const disk = freshDisk()
    const t = testWorkspace(disk)
    const run = async (line: string) => {
      t.output.length = 0
      await t.shell.run(line)
      return plainText(t.output.join('')).trim()
    }
    return { disk, run }
  }

  it('check rules · 다시 읽기 전에는 규칙이 없고, 읽은 뒤에는 디스크 알림이 firing', async () => {
    const { disk, run } = await setup()
    await disk.mkdirp('/etc/prometheus/rules')
    await disk.writeText('/etc/prometheus/rules/nodes.yml', RULES)
    expect(await run('promtool check rules /etc/prometheus/rules/nodes.yml')).toContain('SUCCESS: 2 rules found')
    expect(await run('curl -s http://prometheus:9090/api/v1/alerts')).toContain('"alerts":[]')
    await run('curl -s -X POST http://prometheus:9090/-/reload')
    const alerts = JSON.parse(await run('curl -s http://prometheus:9090/api/v1/alerts')) as {
      data: { alerts: { labels: Record<string, string>; state: string }[] }
    }
    const disk1 = alerts.data.alerts.filter((a) => a.labels.alertname === 'DiskAlmostFull')
    expect(disk1.map((a) => [a.labels.instance, a.state])).toEqual([['batch-01:9100', 'firing']])
  })

  it('for 가 없으면 잠깐 튀는 부하에 한 시간 12번 넘게 울리고, for: 5m 이면 안 울려요', async () => {
    const { evalRule } = await import('../metrics/rules')
    const base = { group: 'g', file: 'f', alert: 'HighLoad', expr: 'node_load1 > 4', labels: {}, annotations: {} }
    expect(evalRule(normal, NOW, { ...base, for: 0 }).firings).toBeGreaterThanOrEqual(12)
    expect(evalRule(normal, NOW, { ...base, for: 300 }).firings).toBe(0)
  })

  it('깨진 규칙: promtool 은 실패, reload 는 500 이고 예전 규칙을 지켜요', async () => {
    const { disk, run } = await setup()
    await disk.mkdirp('/etc/prometheus/rules')
    await disk.writeText('/etc/prometheus/rules/nodes.yml', RULES)
    await run('curl -s -X POST http://prometheus:9090/-/reload')
    await disk.writeText(
      '/etc/prometheus/rules/bad.yml',
      'groups:\n  - name: bad\n    rules:\n      - alert: X\n        expr: sum(up\n',
    )
    expect(await run('promtool check rules /etc/prometheus/rules/bad.yml')).toMatch(
      /FAILED:[\s\S]*could not parse expression/,
    )
    expect(await run('curl -s -o /dev/null -w "%{http_code}" -X POST http://prometheus:9090/-/reload')).toBe('500')
    expect(await run('curl -s http://prometheus:9090/api/v1/rules')).toContain('DiskAlmostFull')
  })

  it('amtool: 기본은 team-alerts, severity=page 경로를 더하면 oncall-pager', async () => {
    const { disk, run } = await setup()
    const { AM_CONF, DEFAULT_AM } = await import('../metrics/alertmanager')
    await disk.mkdirp('/etc/alertmanager')
    await disk.writeText(AM_CONF, DEFAULT_AM)
    expect(await run(`amtool check-config ${AM_CONF}`)).toContain('SUCCESS')
    expect(await run('amtool config routes test severity=page')).toBe('team-alerts')
    await disk.writeText(
      AM_CONF,
      DEFAULT_AM.replace(
        '  routes: []                     # 여기에 심각도별 경로를 더해요',
        '  routes:\n    - matchers: [\'severity="page"\']\n      receiver: oncall-pager',
      ),
    )
    expect(await run('amtool config routes test severity=page')).toBe('oncall-pager')
    expect(await run('amtool config routes test severity=warning')).toBe('team-alerts')
    await disk.writeText(AM_CONF, DEFAULT_AM.replace('receiver: team-alerts ', 'receiver: nobody '))
    expect(await run(`amtool check-config ${AM_CONF}`)).toContain('undefined receiver "nobody"')
  })
})
