import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { failIncident, startIncident, useIncidentWorkspace } from '../game/incidents'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { incidentById, incidents } from '../data/incidents'
import { HOME } from '../terminal/fs'
import { parseLine, plainText } from '../terminal/io'
import { APP_LOG, ensureServer, logUsage, readState } from '../terminal/server'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
/** Output of the last command only, as plain text. */
async function run(line: string): Promise<string> {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trimEnd()
}

beforeAll(() => installRules())
beforeEach(async () => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
  t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  await t.ws.disk.writeText(`${HOME}/a.log`, 'INFO ok\nERROR boom\nWARN slow\nerror small\nINFO ok2\n')
  await t.ws.disk.writeText(`${HOME}/b.log`, 'x\n')
  useIncidentWorkspace(t.ws)
})

describe('명령줄 해석', () => {
  it('파이프 · 리다이렉트는 따옴표 밖에서만, 붙여 써도 인식한다', () => {
    expect(parseLine('grep ERROR a.log|wc -l>out.txt')).toEqual({
      stages: [
        [
          { text: 'grep', quoted: false },
          { text: 'ERROR', quoted: false },
          { text: 'a.log', quoted: false },
        ],
        [
          { text: 'wc', quoted: false },
          { text: '-l', quoted: false },
        ],
      ],
      redirect: { append: false, file: 'out.txt' },
    })
    expect(parseLine('echo "a | b > c"').stages[0]![1]).toEqual({ text: 'a | b > c', quoted: true })
    expect(parseLine('echo x >> f').redirect).toEqual({ append: true, file: 'f' })
  })
})

describe('리눅스 명령', () => {
  it('grep: 기본 · -i · -n · -c · -v', async () => {
    expect(await run('grep ERROR a.log')).toBe('ERROR boom')
    expect(await run('grep -i error a.log')).toBe('ERROR boom\nerror small')
    expect(await run('grep -n WARN a.log')).toBe('3:WARN slow')
    expect(await run('grep -c INFO a.log')).toBe('2')
    expect(await run('grep -v INFO a.log')).toBe('ERROR boom\nWARN slow\nerror small')
  })

  it('head · tail · wc', async () => {
    expect(await run('head -n 2 a.log')).toBe('INFO ok\nERROR boom')
    expect(await run('tail -1 a.log')).toBe('INFO ok2')
    expect(await run('wc -l a.log')).toBe('5 a.log')
  })

  it('파이프로 앞 결과를 넘기고, > 는 덮어쓰기, >> 는 덧붙이기', async () => {
    expect(await run('grep -i error a.log | wc -l')).toBe('2')
    expect(await run('cat a.log | grep WARN | head -n 1')).toBe('WARN slow')
    expect(await run('grep ERROR a.log > out.txt')).toBe('')
    await run('grep WARN a.log >> out.txt')
    expect(await t.ws.disk.readText(`${HOME}/out.txt`)).toBe('ERROR boom\nWARN slow\n')
    await run('echo hi > out.txt')
    expect(await t.ws.disk.readText(`${HOME}/out.txt`)).toBe('hi\n')
  })

  it('* 패턴은 파일로 펼쳐지고, 따옴표 안에서는 글자 그대로', async () => {
    expect(await run('ls *.log')).toBe('a.log\nb.log')
    await run('echo "*.log" > pat.txt')
    expect(await t.ws.disk.readText(`${HOME}/pat.txt`)).toBe('*.log\n')
    await run('rm *.log')
    expect(await t.ws.disk.exists(`${HOME}/a.log`)).toBe(false)
    expect(await t.ws.disk.exists(`${HOME}/pat.txt`)).toBe(true)
  })

  it('df · systemctl: 디스크가 차면 서버가 못 뜬다', async () => {
    const def = incidentById['server-down']!
    store.career.rank = 'junior'
    await startIncident(def.id)
    expect(await logUsage(t.ws.disk)).toBeGreaterThan(0.95)
    expect(await run('df -h')).toMatch(/9[5-9]% \/var\/log/)
    expect(await run('systemctl status commute-api')).toContain('No space left on device')
    expect(await run('systemctl restart commute-api')).toContain('failed')
    await run('rm /var/log/commute-api/app.log.*')
    expect(await t.ws.disk.exists(APP_LOG)).toBe(true)
    await run('systemctl restart commute-api')
    expect(await run('systemctl status commute-api')).toContain('active (running)')
    expect(await run('systemctl status nginx')).toContain('could not be found')
  })
})

describe('긴급 이벤트: 서버 다운', { timeout: 60_000 }, () => {
  function quietMorning(day: number, minute: number) {
    for (const i of incidents) if (i.id !== 'server-down') store.incidentLog[i.id] = 'resolved'
    startDay(day)
    store.work.completed = true
    store.clock = minute - 1
  }

  it('인턴에게는 일어나지 않는다', () => {
    quietMorning(20, incidentById['server-down']!.startAt)
    tickMinute()
    expect(store.incident).toBeNull()
  })

  it('주니어가 되면 터지고, 놓치면 인프라팀이 공간을 비우고 살린다', async () => {
    store.career.rank = 'junior'
    quietMorning(20, incidentById['server-down']!.startAt)
    tickMinute()
    await vi.waitFor(() => expect(store.incident?.id).toBe('server-down'), { timeout: 20_000 })
    expect((await readState(t.ws.disk)).status).toBe('failed')
    await failIncident()
    expect((await readState(t.ws.disk)).status).toBe('active')
    expect(await logUsage(t.ws.disk)).toBeLessThan(0.8)
  })

  it('서버 폴더가 없던 예전 PC에서도 준비된다', async () => {
    await ensureServer(t.ws.disk)
    expect(await t.ws.disk.exists(APP_LOG)).toBe(true)
  })
})
