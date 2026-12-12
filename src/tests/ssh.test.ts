import { describe, expect, it } from 'vitest'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

function ready() {
  const t = testWorkspace(freshDisk())
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

describe('서버 접속 ssh (G-4a)', () => {
  it('키가 없으면 거절, 키를 만들고 등록하면 bastion 에 들어가고 exit 로 나온다', async () => {
    const t = ready()
    expect(await t.run('ssh bastion')).toContain('Permission denied (publickey)')
    expect(await t.run('ssh-keygen -t ed25519 -N ""')).toContain('id_ed25519.pub')
    expect(await t.run('ssh-keygen -t ed25519 -N ""')).toContain('already exists')
    expect(await t.run('ssh-copy-id bastion')).toContain('Number of key(s) added: 1')
    expect(await t.run('ssh-copy-id bastion')).toContain('already exist')
    const login = await t.run('ssh bastion')
    expect(login).toContain('모든 접속은 기록됩니다')
    expect(await t.shell.prompt()).toContain('dev@bastion')
    expect(await t.run('hostname')).toContain('bastion')
    expect(await t.run('exit')).toContain('Connection to bastion closed.')
    expect(await t.run('hostname')).not.toContain('bastion')
    expect(t.ws.commandLog!.map((c) => c.input)).toContain('[bastion] hostname')
  })

  it('안쪽 서버는 PC 에서 바로 안 열리고, -J bastion 이나 bastion 안에서 들어간다', async () => {
    const t = ready()
    await t.run('ssh-keygen -N ""')
    await t.run('ssh-copy-id bastion')
    expect(await t.run('ssh web-01')).toContain('Connection timed out')
    expect(await t.run('ssh nope')).toContain('Could not resolve hostname nope')
    expect(await t.run('ssh-copy-id -J bastion web-01')).toContain('added: 1')
    expect(await t.run('ssh -J bastion web-01 hostname')).toContain('web-01')
    expect(await t.run('ssh -J bastion web-01 "tail -n 1 /var/log/nginx/access.log"')).toContain('POST /api/favorites')
    // From the bastion there is no key of mine (keys stay on the PC), so it is refused there.
    await t.run('ssh bastion')
    expect(await t.run('ssh web-01')).toContain('Permission denied')
    await t.run('exit')
  })

  it('~/.ssh/config 의 Host · ProxyJump 와 scp 로 서버 파일 가져오기', async () => {
    const t = ready()
    await t.run('ssh-keygen -N ""')
    await t.run('ssh-copy-id bastion')
    await t.ws.disk.writeText('/home/intern/.ssh/config', 'Host web\n  HostName web-01\n  ProxyJump bastion\n')
    await t.run('ssh-copy-id web')
    expect(await t.run('ssh web hostname')).toContain('web-01')
    expect(await t.run('scp web:/var/log/commute-api/app.log .')).toContain('app.log')
    expect(await t.ws.disk.readText('/home/intern/app.log')).toContain('unknown station 999')
    expect(await t.run('scp web:/var/log ./logs')).toContain('scp -r')
    await t.run('scp -r web:/var/log/nginx ./nginx')
    expect(await t.ws.disk.exists('/home/intern/nginx/access.log')).toBe(true)
  })

  it('개인 키 권한이 너무 열려 있으면 그 키를 쓰지 않는다', async () => {
    const t = ready()
    await t.run('ssh-keygen -N ""')
    await t.run('ssh-copy-id bastion')
    await t.run('chmod 644 ~/.ssh/id_ed25519')
    const out = await t.run('ssh bastion hostname')
    expect(out).toContain('UNPROTECTED PRIVATE KEY FILE')
    expect(out).toContain('Permission denied')
  })
})
