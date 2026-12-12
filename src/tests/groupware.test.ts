import { describe, expect, it } from 'vitest'
import {
  ACCOUNT_ID,
  GW_FILE,
  MAX_FAILURES,
  PLEDGE,
  TEMP_PASSWORD,
  changePassword,
  connectVpn,
  login,
  passwordProblem,
  readGroupware,
  signPledge,
  tickPledge,
} from '../groupware/groupware'
import { EDU_PASSWORD, firstDay } from '../missions/training/firstDay'
import { dateLabel, dateOfDay } from '../data/calendar'
import { nextPayday } from '../game/wallet'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  await firstDay.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

describe('그룹웨어 엔진 (G-2a)', () => {
  it('비밀번호 규칙: 10자 · 영문 숫자 특수문자 · 임시 비번 · 사번 · 흔한 글자', () => {
    expect(passwordProblem('Ab1!')).toMatch(/10자/)
    expect(passwordProblem('abcdefghijk')).toMatch(/영문 · 숫자 · 특수문자/)
    expect(passwordProblem(TEMP_PASSWORD)).toMatch(/임시/)
    expect(passwordProblem(`${ACCOUNT_ID}!a`)).toMatch(/사번/)
    expect(passwordProblem('Qwerty#2026x')).toMatch(/흔한/)
    expect(passwordProblem('Abbb#2026x9')).toMatch(/세 번/)
    expect(passwordProblem(EDU_PASSWORD)).toBeNull()
  })

  it('비밀번호는 해시로만 저장되고, 바꾼 뒤엔 임시 비밀번호가 안 된다', async () => {
    const { ws } = await ready()
    expect((await changePassword(ws.disk, EDU_PASSWORD, EDU_PASSWORD)).ok).toBe(false) // not signed in
    expect((await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)).mustChange).toBe(true)
    expect((await changePassword(ws.disk, EDU_PASSWORD, 'other')).message).toMatch(/서로 달라요/)
    expect((await changePassword(ws.disk, EDU_PASSWORD, EDU_PASSWORD)).ok).toBe(true)
    expect(await ws.disk.readText(GW_FILE)).not.toContain(EDU_PASSWORD)
    expect((await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)).ok).toBe(false)
    expect((await login(ws.disk, ACCOUNT_ID, EDU_PASSWORD)).ok).toBe(true)
  })

  it('5번 틀리면 잠기고, 잠금 해제 요청으로 풀린다', async () => {
    const { ws, run } = await ready()
    for (let i = 0; i < MAX_FAILURES; i++) await login(ws.disk, ACCOUNT_ID, 'wrong')
    expect((await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)).message).toMatch(/잠겼어요/)
    expect(await passedSteps(firstDay, ws)).toBe(0)
    expect(await run('gw unlock')).toMatch(/잠금을 풀어/)
    expect((await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)).ok).toBe(true)
  })

  it('서약은 다섯 항목을 다 읽어야 서명되고, 서명 전엔 VPN 권한이 없다', async () => {
    const { ws } = await ready()
    await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)
    await changePassword(ws.disk, EDU_PASSWORD, EDU_PASSWORD)
    expect((await connectVpn(ws.disk, ACCOUNT_ID, EDU_PASSWORD)).message).toMatch(/서약/)
    await tickPledge(ws.disk, PLEDGE[0]!.id, true)
    expect((await signPledge(ws.disk)).message).toMatch(/안 읽은 항목/)
    for (const p of PLEDGE) await tickPledge(ws.disk, p.id, true)
    expect((await signPledge(ws.disk)).ok).toBe(true)
    expect((await connectVpn(ws.disk, ACCOUNT_ID, 'wrong')).ok).toBe(false)
    expect((await connectVpn(ws.disk, ACCOUNT_ID, EDU_PASSWORD)).ok).toBe(true)
    expect((await readGroupware(ws.disk)).vpn.connected).toBe(true)
  })
})

describe('터미널 gw · vpn', () => {
  it('비밀번호를 명령줄에 쓰면 거절하고, --password-stdin 으로 받는다', async () => {
    const { run } = await ready()
    expect(await run(`vpn connect -u ${ACCOUNT_ID} -p ${TEMP_PASSWORD}`)).toMatch(/history/)
    expect(await run(`gw login -u ${ACCOUNT_ID} -p x`)).toMatch(/셸 기록/)
    expect(await run(`echo '${TEMP_PASSWORD}' | gw login -u ${ACCOUNT_ID} --password-stdin`)).toMatch(/바꿔야/)
    expect(await run(`echo 'short' | gw passwd --stdin`)).toMatch(/10자/)
    expect(await run(`echo '${EDU_PASSWORD}' | gw passwd --stdin`)).toMatch(/바꿨어요/)
    expect(await run('gw pledge')).toContain('[ ] data')
    expect(await run('gw pledge read data')).toContain('회사 자료')
    expect(await run('gw pledge')).toContain('[x] data')
    expect(await run('vpn status')).toContain('연결 안 됨')
    expect(await run('vpn status || echo 꺼짐')).toContain('꺼짐')
  })

  it('0일차 행정 교육: 시작에는 아무것도 통과하지 않고, 앱과 같은 엔진이라 앱으로 해도 통과한다', async () => {
    const { ws } = await ready()
    expect(await passedSteps(firstDay, ws)).toBe(0)
    // What the app's buttons call.
    await login(ws.disk, ACCOUNT_ID, TEMP_PASSWORD)
    await changePassword(ws.disk, EDU_PASSWORD, EDU_PASSWORD)
    expect(await passedSteps(firstDay, ws)).toBe(1)
    for (const p of PLEDGE) await tickPledge(ws.disk, p.id, true)
    await signPledge(ws.disk)
    expect(await passedSteps(firstDay, ws)).toBe(2)
    await connectVpn(ws.disk, ACCOUNT_ID, EDU_PASSWORD)
    expect(await passedSteps(firstDay, ws)).toBe(3)
  })

  it('막히면: 서약 전에 VPN 을 하려 하면 서약부터라고 알려 준다', async () => {
    const { ws } = await ready()
    expect(await firstDay.steps[2]!.stuck!(ws)).toMatch(/서약/)
  })
})

describe('0일차 (G-9a)', () => {
  it('0일차는 첫 월요일 앞 금요일, 급여일은 Day 5 그대로', () => {
    expect(dateLabel(dateOfDay(0))).toBe('2월 27일 (금)')
    expect(dateLabel(dateOfDay(1))).toBe('3월 2일 (월)')
    expect(nextPayday(0)).toBe(5)
  })
})
