import { beforeEach, describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { APP_LOG, ensureServer, readState } from '../terminal/server'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
async function run(line: string): Promise<string> {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trimEnd()
}
const read = (p: string) => t.ws.disk.readText(`${HOME}/${p}`)

beforeEach(async () => {
  t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  t.ws.cwd = HOME
  await t.ws.disk.writeText(`${HOME}/a.txt`, 'banana\napple\n\ncherry\n')
  await ensureServer(t.ws.disk)
  await t.ws.disk.writeText(
    APP_LOG,
    '09:00:01 INFO  App - started\n09:01:00 WARN  Pool - slow 900ms\n09:02:00 ERROR BusApiClient - timeout after 3000ms\n09:03:00 INFO  App - ok\n',
  )
})

describe('셸 문법', () => {
  it('&& 는 앞이 성공해야, || 는 앞이 실패해야, ; 는 언제나', async () => {
    expect(await run('mkdir d && echo 만듦')).toBe('만듦')
    expect(await run('cat nope.txt && echo 안 나옴')).not.toContain('안 나옴')
    expect(await run('cat nope.txt || echo 없음')).toContain('없음')
    expect(await run('echo 하나; echo 둘')).toBe('하나\n둘')
    expect(await run('grep zzz a.txt && echo 찾음 || echo 못 찾음')).toBe('못 찾음')
    expect(await run('grep -q apple a.txt && echo 찾음')).toBe('찾음')
    expect(await run('echo "a && b; c"')).toBe('a && b; c')
  })

  it('변수 · export · $? · $(명령)', async () => {
    await run('NAME=dev')
    expect(await run('echo "hi $NAME" \'$NAME\'')).toBe('hi dev $NAME')
    await run('export LOG=/var/log/commute-api')
    expect(await run('ls ${LOG}')).toContain('app.log')
    expect(await run('env')).toContain('LOG=/var/log/commute-api')
    await run('cat nope.txt')
    expect(await run('echo $?')).toBe('1')
    expect(await run('echo $?')).toBe('0')
    expect(await run('echo "줄 수: $(wc -l < a.txt)"')).toBe('줄 수: 4')
    expect(await run('echo $(cat a.txt | head -n 2)')).toBe('banana apple')
    // Inside "…" too, the command in $( ) has quotes and brackets of its own.
    expect(await run(`echo "$(echo "a || b; c") (끝)"`)).toBe('a || b; c (끝)')
    expect(await run(`echo "$(echo "x) || y(")" && echo ok`)).toBe('x) || y(\nok')
    expect(await run('echo $HOME $PWD')).toBe(`${HOME} ${HOME}`)
    expect(await run("awk '{print $1}' a.txt | head -n 1")).toBe('banana')
  })

  it('2>/dev/null · > /dev/null', async () => {
    expect(await run('echo 버림 > /dev/null')).toBe('')
    expect(await t.ws.disk.exists('/dev/null')).toBe(false)
    expect(await run('ls a.txt 2>/dev/null')).toBe('a.txt')
    expect(await run('ls a.txt 2>&1 | wc -l')).toBe('1')
  })
})

describe('프로세스 · 메모리 · 로그', () => {
  it('ps aux 에 내 서비스가 있고, kill 하면 서비스가 죽는다', async () => {
    const ps = await run('ps aux')
    expect(ps).toMatch(/intern\s+2231 .*commute-api\.jar/)
    expect(ps).toContain('redis-server')
    expect(await run('pgrep -f commute-api')).toBe('2231')
    expect(await run('kill 1021')).toContain('허용하지 않음')
    expect(await run('kill 99999')).toContain('그런 프로세스가 없습니다')
    await run('kill -9 $(pgrep -f commute-api)')
    const s = await readState(t.ws.disk)
    expect(s.status).toBe('failed')
    expect(s.reason).toContain('9/KILL')
    expect(await run('ps aux')).not.toContain('commute-api.jar')
    await run('systemctl restart commute-api')
    expect(await run('ps aux | grep -c commute-api.jar')).toBe('1')
  })

  it('top · free · uptime · sudo', async () => {
    expect(await run('top -b -n 1')).toMatch(/load average: [\d.]+, [\d.]+, [\d.]+/)
    expect(await run('free -h')).toMatch(/^Mem:\s+7\.7Gi/m)
    expect(await run('uptime')).toContain('up 25 days')
    expect(await run('sudo rm -rf /')).toContain('sudoers')
  })

  it('journalctl -u · -p · -n · --grep', async () => {
    const all = await run('journalctl -u commute-api')
    expect(all.split('\n')).toHaveLength(4)
    expect(all).toMatch(/dativus-dev commute-api\[2231\]: INFO/)
    expect(await run('journalctl -u commute-api -p err')).toContain('timeout after 3000ms')
    expect((await run('journalctl -u commute-api -p warning')).split('\n')).toHaveLength(2)
    expect(await run('journalctl -u commute-api -n 1')).toContain('App - ok')
    expect(await run('journalctl -u commute-api --grep slow')).toContain('Pool')
    expect(await run('journalctl -u nginx')).toBe('-- No entries --')
    expect(await run('journalctl -f')).toContain('서버 관리 앱')
  })
})

describe('글 도구', () => {
  it('tr · tee · nl · rev · seq', async () => {
    expect(await run('cat a.txt | head -n 1 | tr a-z A-Z')).toBe('BANANA')
    expect(await run('echo "a  b   c" | tr -s " "')).toBe('a b c')
    expect(await run('echo hello | tr -d l')).toBe('heo')
    expect(await run('sort a.txt | tee sorted.txt | head -n 2')).toBe('\napple')
    expect(await read('sorted.txt')).toBe('\napple\nbanana\ncherry\n')
    expect(await run('nl a.txt')).toBe('     1\tbanana\n     2\tapple\n\n     3\tcherry')
    expect(await run('echo abc | rev')).toBe('cba')
    expect(await run('seq 3')).toBe('1\n2\n3')
    expect(await run('seq -s , 2 2 6')).toBe('2,4,6')
  })

  it('truncate · stat · basename · dirname · which · date', async () => {
    await run(`truncate -s 0 ${APP_LOG}`)
    expect(await t.ws.disk.readText(APP_LOG)).toBe('')
    expect(await run('truncate a.txt')).toContain('-s 0')
    expect(await run('stat a.txt')).toMatch(/Size: 21\s/)
    expect(await run('basename /var/log/app.log .log')).toBe('app')
    expect(await run('dirname /var/log/app.log')).toBe('/var/log')
    expect(await run('which grep cd')).toBe('/usr/bin/grep')
    expect(await run('date +%Y')).toMatch(/^\d{4}$/)
  })
})

describe('서버 관리 앱이 읽는 것', () => {
  it('서비스 · 폴더 크기 · 개요, 앱은 주니어부터', async () => {
    const { services, listFolder } = await import('../terminal/serverView')
    const { overview } = await import('../terminal/linuxTools')
    const { appsFor } = await import('../os/windows')
    expect((await services(t.ws))[0]).toMatchObject({ unit: 'commute-api', status: 'active' })
    await run('kill $(pgrep -f commute-api)')
    expect((await services(t.ws))[0]!.status).toBe('failed')
    const rows = await listFolder(t.ws, '/var/log')
    expect(rows[0]).toMatchObject({ name: 'commute-api', dir: true })
    const o = await overview(t.ws)
    expect(o.disks.map((d) => d.mount)).toEqual(['/', '/var/log'])
    expect(appsFor('intern').map((a) => a.id)).not.toContain('server')
    expect(appsFor('junior').map((a) => a.id)).toContain('server')
  })
})
