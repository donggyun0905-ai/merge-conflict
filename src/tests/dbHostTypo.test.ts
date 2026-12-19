import { describe, expect, it } from 'vitest'
import { incidents } from '../data/incidents'
import { BAD_URL, GOOD_URL, dbHostTypo, recoverDbHost } from '../missions/dbHostTypo'
import { CONF, datasourceProblem, readState } from '../terminal/server'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await dbHostTypo.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const conf = (url: string) => `server.port=8080\nspring.datasource.url=${url}\n`

describe('DB 접속: 이름 · 포트 · 방화벽이 다른 오류로 보인다 (G-4d)', () => {
  it('세 가지 실패를 JDBC 처럼 말한다', async () => {
    const disk = freshDisk()
    expect(await datasourceProblem(disk, 'server.port=8080\n')).toBeNull()
    expect(await datasourceProblem(disk, conf(GOOD_URL))).toBeNull()
    expect(await datasourceProblem(disk, conf('jdbc:postgresql://db01:5432/commute'))).toContain('UnknownHostException')
    // 6432 is not let through until the emergency's setup opens it for pgbouncer.
    expect(await datasourceProblem(disk, conf('jdbc:postgresql://db-01:6432/commute'))).toContain('timed out')
    await dbHostTypo.setup(disk)
    expect(await datasourceProblem(disk, conf('jdbc:postgresql://db-01:6432/commute'))).toContain('refused')
    // web-01 may reach db-01 only on 5432: port 22 is dropped by db-01's firewall.
    expect(await datasourceProblem(disk, conf('jdbc:postgresql://db-01:22/commute'))).toContain('timed out')
  })
})

describe('긴급: 배포 뒤 DB 주소 오타 (db-host-typo)', () => {
  it('미들부터, 네트워크 교육 뒤에만, 터미널로 연다', () => {
    const def = incidents.find((i) => i.missionId === dbHostTypo.id)!
    expect(def).toMatchObject({ minRank: 'mid', after: 'edu-network-basics', app: 'terminal' })
  })

  it('처음엔 UnknownHost, 이름만 고치면 Connection refused 로 바뀐다', async () => {
    const t = await ready()
    expect(await t.run('systemctl status commute-api')).toContain('UnknownHostException')
    await t.run("sed -i 's/interal/internal/' /srv/commute-api/application.properties")
    await t.run('systemctl restart commute-api')
    expect(await t.run('systemctl status commute-api')).toContain('refused')
    expect(await t.run('journalctl -u commute-api -p err -n 1')).toContain('refused')
    const step = dbHostTypo.steps.find((s) => s.id === 'restart')!
    expect(await step.stuck!(t.ws)).toContain('5432')
  })

  it('풀이를 치면 여섯 단계 모두 통과한다', async () => {
    const t = await ready()
    for (const s of dbHostTypo.solution) for (const c of s.commands ?? []) await t.run(c)
    expect(await passedSteps(dbHostTypo, t.ws)).toBe(dbHostTypo.steps.length)
    expect((await readState(t.ws.disk)).status).toBe('active')
  })

  it('원인 줄에 어떤 실패였는지 없으면 통과하지 못한다', async () => {
    const t = await ready()
    await t.run('mkdir -p ~/oncall/db')
    for (const f of ['영향: 먹통', '원인: DB 문제', '조치: 고침', '다음: 조심'])
      await t.run(`echo '- ${f}' >> ~/oncall/db/update.md`)
    const step = dbHostTypo.steps.find((s) => s.id === 'update')!
    expect(await step.check(t.ws)).toBe(false)
    expect(await step.stuck!(t.ws)).toContain('원인')
  })

  it('시간이 지나면 동료가 옛 주소로 돌려놓는다', async () => {
    const t = await ready()
    expect(await t.ws.disk.readText(CONF)).toContain(BAD_URL)
    await recoverDbHost(t.ws.disk)
    expect(await t.ws.disk.readText(CONF)).toContain(GOOD_URL)
    expect((await readState(t.ws.disk)).status).toBe('active')
  })
})
