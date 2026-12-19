import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { expertFor } from '../data/staff'
import { lookup } from '../net/hosts'
import { inRange, tcp } from '../net/network'
import { installKey } from '../net/ssh'
import { networkTraining } from '../missions/training/network'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await installKey(t.ws.disk, ['bastion', 'web-01', 'db-01'])
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

describe('네트워크 엔진 (G-4c)', () => {
  it('이름 · 길 · 포트: 세 가지 실패가 다르게 보인다', async () => {
    const t = await ready()
    expect(await t.run('ping -c 2 bastion')).toContain('0% packet loss')
    expect(await t.run('ping -c 2 db-01 || echo down')).toMatch(/100% packet loss[\s\S]*down/)
    expect(await t.run('ping db01')).toContain('Name or service not known')
    expect(await t.run('dig +short db-01.dativus.internal')).toBe('10.20.3.31\n')
    expect(await t.run('dig db01')).toContain('status: NXDOMAIN')
    expect(await t.run('nc -zv bastion 22')).toContain('succeeded')
    expect(await t.run('nc -zv db-01 5432')).toContain('timed out')
    expect(await t.run('ssh -J bastion web-01 nc -zv db-01 5432')).toContain('succeeded')
    expect(await t.run('ssh -J bastion db-01 nc -zv db-01 5433')).toContain('Connection refused')
    expect(await t.run('ssh -J bastion db-01 ss -tlnp')).toContain('0.0.0.0:5432')
    expect(await t.run('ssh -J bastion web-01 ss -tlnp')).toContain('127.0.0.1:8080')
  })

  it('ufw: root 만, 규칙을 더하고 지우면 nc 결과가 바뀐다', async () => {
    const t = await ready()
    expect(await t.run('ssh -J bastion db-01 ufw status')).toContain('need to be root')
    expect(await t.run('ufw status')).toContain('IT 팀')
    expect(await t.run('ssh -J bastion db-01 sudo ufw status numbered')).toContain('[ 2] 5432')
    expect(await t.run('ssh -J bastion db-01 sudo ufw delete 2')).toContain('Rule deleted')
    expect(await tcp(t.ws.disk, 'web-01', lookup('db-01')!, 5432)).toBe('timeout')
    expect(await t.run('ssh -J bastion db-01 sudo ufw allow from 10.20.1.0/24 to any port 5432')).toContain(
      'Rule added',
    )
    expect(await tcp(t.ws.disk, 'web-01', lookup('db-01')!, 5432)).toBe('open')
    expect(await t.run('ssh -J bastion db-01 sudo ufw allow from nowhere to any port 5432')).toContain('ERROR')
    expect(inRange('10.20.1.11', '10.20.0.0/16')).toBe(true)
    expect(inRange('10.21.1.11', '10.20.0.0/16')).toBe(false)
  })
})

describe('기초 교육: 네트워크 (edu-network-basics)', () => {
  it('미들 순번, DB 업무 앞, 오태식이 가르친다', () => {
    const mid = rankTrack.mid!
    expect(mid.indexOf('edu-network-basics')).toBe(mid.indexOf('orphan-reports-join') - 1)
    expect(expertFor(networkTraining.skill).id).toBe('taesik')
  })

  it('ping → dig → nc (timeout) → ss → 좁은 규칙 뒤 succeeded, 넓게 열면 알려 준다', async () => {
    const t = await ready()
    await networkTraining.setup!(t.ws.disk)
    await t.run('ping -c 2 db-01')
    expect(await passedSteps(networkTraining, t.ws)).toBe(1)
    await t.run('dig +short db-01')
    expect(await passedSteps(networkTraining, t.ws)).toBe(2)
    await t.run('nc -zv db-01 5432')
    expect(await networkTraining.steps[2]!.stuck!(t.ws)).toContain('web-01 에서')
    await t.run('ssh -J bastion web-01 nc -zv -w 3 db-01 5432')
    expect(await passedSteps(networkTraining, t.ws)).toBe(3)
    await t.run('ssh -J bastion db-01 ss -tlnp')
    expect(await passedSteps(networkTraining, t.ws)).toBe(4)
    await t.run('ssh -J bastion db-01 sudo ufw allow 5432')
    await t.run('ssh -J bastion web-01 nc -zv db-01 5432')
    expect(await passedSteps(networkTraining, t.ws)).toBe(4)
    expect(await networkTraining.steps[4]!.stuck!(t.ws)).toContain('너무 넓게')
    await t.run('ssh -J bastion db-01 sudo ufw delete 3')
    await t.run('ssh -J bastion db-01 sudo ufw allow from 10.20.1.11 to any port 5432')
    await t.run('ssh -J bastion web-01 nc -zv db-01 5432')
    expect(await passedSteps(networkTraining, t.ws)).toBe(5)
  })
})
