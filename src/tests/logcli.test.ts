import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { LogQLError, lineTime, parseQuery } from '../loki/engine'
import { REPORT, api502LogSearch } from '../missions/api502LogSearch'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await api502LogSearch.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

describe('로그 검색 · logcli (G-5c-2)', () => {
  it('시니어 순번에서 알림 줄이기 다음', () => {
    const s = rankTrack.senior!
    expect(s.indexOf('api-502-logsearch')).toBe(s.indexOf('alert-noise') + 1)
  })

  it('네 가지 로그 시각을 읽는다', () => {
    const kst = Date.parse('2026-03-02T09:01:12+09:00')
    expect(lineTime('10.20.0.10 - - [02/Mar/2026:09:01:12 +0900] "GET / HTTP/1.1" 200 1')).toBe(kst)
    expect(lineTime('2026-03-02 09:01:12.530  INFO 1187 --- [main] x')).toBe(kst + 530)
    expect(lineTime('2026-03-02 09:01:12 daily_stats 시작')).toBe(kst)
    expect(lineTime('그냥 한 줄')).toBeNull()
  })

  it('LogQL: 선택 · 거르기 · 세기, 틀리면 이유', () => {
    expect(parseQuery('{job="nginx"} |= " 502 " != "favicon"').kind).toBe('log')
    const m = parseQuery('sum by (host) (count_over_time({job=~".+"} |~ "ERROR|FATAL" [5m]))')
    expect(m.kind === 'metric' && m.q.by).toEqual(['host'])
    expect(() => parseQuery('{job=~".*"}')).toThrow(LogQLError)
    expect(() => parseQuery('job="nginx"')).toThrow('스트림 선택')
    expect(() => parseQuery('{job="nginx"} | json')).toThrow('줄 거르기')
  })

  it('라벨 · 502 세기 · 서버를 가로질러 시간순', async () => {
    const t = await ready()
    expect(await t.run('logcli labels')).toBe('filename\nhost\njob\n')
    expect(await t.run('logcli labels host')).toContain('db-01\nweb-01')
    const count = await t.run('logcli query \'sum(count_over_time({job="nginx"} |= " 502 " [10m]))\' -q')
    expect(count).toContain('{}\n')
    expect(count).toMatch(/09:20:00 {2}13\n/)
    expect(count).toMatch(/09:30:00 {2}0\n/)
    const first = await t.run('logcli query \'{job="nginx"} |= " 502 "\' --since=1h --forward --limit=1 -q')
    expect(first).toContain('09:10:20+09:00 {host="web-01", job="nginx"}')
    const byHost = await t.run(
      'logcli query \'sum by (host) (count_over_time({host=~".+"} |~ "ERROR|FATAL" [1h]))\' -q',
    )
    expect(byHost).toContain('{host="db-01"}')
    expect(byHost).toContain('{host="web-01"}')
    expect(await t.run('logcli query \'{job="nginx"} |= "no-such-thing"\' -q')).toContain('결과 없음')
  })

  it('풀이 길: 단계가 차례로 열린다', async () => {
    const t = await ready()
    await t.run('logcli labels job')
    await t.run('logcli query \'{job="nginx"} |= " 502 "\' --since=1h')
    expect(await passedSteps(api502LogSearch, t.ws)).toBe(2)
    await t.run('logcli query \'{job="commute-api"} |= "ERROR"\'')
    await t.run('logcli query \'{host="db-01"}\' --forward --limit=2')
    await t.run('logcli query \'{host="batch-01"}\'')
    expect(await passedSteps(api502LogSearch, t.ws)).toBe(5)
    await t.ws.disk.writeText(
      REPORT,
      '09:10 부터 db-01 PostgreSQL too many clients, batch-01 station_report 연결 120개',
    )
    expect(await passedSteps(api502LogSearch, t.ws)).toBe(6)
  })
})
