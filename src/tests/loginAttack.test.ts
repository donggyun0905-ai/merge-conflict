import { describe, expect, it } from 'vitest'
import {
  ATTACKERS,
  ATTACK_THRESHOLD,
  AUTH_JAVA,
  AUTH_VULNERABLE,
  BRANCH,
  authLog,
  authSafe,
  blockedIps,
  loginAttack,
  memberIps,
  recoverLoginAttack,
} from '../missions/loginAttack'
import { readAtRef } from '../terminal/git'
import { REPO_DIR } from '../terminal/fs'
import { CONF, readState } from '../terminal/server'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

function failuresByIp(): Map<string, number> {
  const out = new Map<string, number>()
  for (const l of authLog().split('\n'))
    if (l.includes('login failed')) {
      const ip = l.match(/ip=(\S+)/)![1]!
      out.set(ip, (out.get(ip) ?? 0) + 1)
    }
  return out
}

describe('로그인 공격 사고', { timeout: 60_000 }, () => {
  it('로그: 공격 IP 만 기준 이상 실패, 회원은 기준 한참 아래, 인젝션 성공 한 줄', () => {
    const fails = failuresByIp()
    for (const [ip, n] of ATTACKERS) expect(fails.get(ip)).toBe(n)
    for (const ip of memberIps) expect(fails.get(ip) ?? 0).toBeLessThan(ATTACK_THRESHOLD / 4)
    expect(authLog()).toContain("login ok user=admin'-- ip=203.0.113.99")
  })

  it('차단 설정 읽기', () => {
    expect(blockedIps('a=1\nsecurity.blocked-ips= 1.2.3.4, 5.6.7.8 \n')).toEqual(['1.2.3.4', '5.6.7.8'])
    expect(blockedIps('security.blocked-ips=\n')).toEqual([])
  })

  it('이어 붙인 쿼리는 위험, 자리표시자는 안전', () => {
    expect(authSafe(AUTH_VULNERABLE)).toBe(false)
    const fixed = AUTH_VULNERABLE.replace(
      /String sql = .*\n.*\n/,
      'String sql = "SELECT * FROM members WHERE username = ? AND password_hash = ?";\n        return jdbc.queryForObject(sql, memberMapper, username, hash(password));\n',
    )
    expect(authSafe(fixed)).toBe(true)
  })

  it('정상 회원 IP 까지 막으면 차단 단계를 통과하지 못한다', async () => {
    const disk = freshDisk()
    await loginAttack.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await shell.run(loginAttack.solution[1]!.commands![0]!)
    expect(await passedSteps(loginAttack, ws)).toBe(1)
    const conf = await disk.readText(CONF)
    await disk.writeText(
      CONF,
      conf.replace(
        'security.blocked-ips=',
        `security.blocked-ips=${[...ATTACKERS.map(([ip]) => ip), memberIps[0]].join(',')}`,
      ),
    )
    await shell.run('systemctl restart commute-api')
    expect(await passedSteps(loginAttack, ws)).toBe(1)
  })

  it('준비는 두 번 해도 같고, 시간 초과 땐 보안팀이 차단만 해 준다', async () => {
    const disk = freshDisk()
    await loginAttack.setup(disk)
    await loginAttack.prepareWork!(disk)
    expect((await disk.readText(CONF)).match(/security\.blocked-ips=/g)).toHaveLength(1)
    await recoverLoginAttack(disk)
    const s = await readState(disk)
    expect(s.status).toBe('active')
    expect(blockedIps(s.config).sort()).toEqual(ATTACKERS.map(([ip]) => ip).sort())
    expect(await readAtRef(disk.fs, REPO_DIR, BRANCH, AUTH_JAVA)).toBe(AUTH_VULNERABLE)
  })
})
