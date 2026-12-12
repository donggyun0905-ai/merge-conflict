import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import {
  EDU_PIPES_DIR,
  PIPES_SCRIPT,
  POST_COUNT,
  linuxPipesTraining as def,
  pathCounts,
} from '../missions/training/linuxPipes'
import { applyChmod, effectiveMode, executable, modeString } from '../terminal/perms'
import { readState } from '../terminal/server'
import { EDU_WORKER_PID, eduWorkerRunning } from '../terminal/system'
import { freshDisk, passedSteps, testWorkspace } from './helpers'
import { installEduCleanupRules } from '../game/eduCleanup'
import { emit } from '../game/events'
import { initialProgress, store } from '../game/store'
import { mainWorkspace } from '../game/workspaces'
import { startEduWorker } from '../terminal/system'

/** A bare disk with only the home folder. */
async function home() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(t.ws.cwd)
  return t
}

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const said = (t: { output: string[] }, from: number) => t.output.slice(from).join('')

async function runAll(t: Awaited<ReturnType<typeof ready>>, steps = def.solution) {
  for (const s of steps) for (const c of s.commands ?? []) await t.shell.run(c)
}

describe('권한 계산 (chmod)', () => {
  it('게임 기본값은 644 / 755 로 보인다', () => {
    expect(modeString(0o666, false)).toBe('-rw-r--r--')
    expect(modeString(0o777, true)).toBe('drwxr-xr-x')
    expect(executable(0o666)).toBe(false)
  })

  it('+x · u+x · go-r · 숫자', () => {
    expect(effectiveMode(applyChmod('+x', 0o666, false)!, false)).toBe(0o755)
    expect(applyChmod('u+x', 0o666, false)).toBe(0o744)
    expect(applyChmod('go-r', 0o666, false)).toBe(0o600)
    expect(applyChmod('750', 0o666, false)).toBe(0o750)
    expect(applyChmod('a=r', 0o666, false)).toBe(0o444)
    expect(applyChmod('u+x,g-r', 0o666, false)).toBe(0o704)
    expect(applyChmod('+z', 0o666, false)).toBeNull()
  })
})

describe('셸: chmod · ls -l · 스크립트 실행', { timeout: 30_000 }, () => {
  it('실행 권한이 없으면 허가 거부, chmod +x 뒤에는 실행된다', async () => {
    const t = await home()
    await t.shell.run('echo "echo 안녕" > hi.sh')
    let from = t.output.length
    await t.shell.run('ls -l hi.sh')
    expect(said(t, from)).toContain('-rw-r--r--')
    from = t.output.length
    await t.shell.run('./hi.sh')
    expect(said(t, from)).toContain('허가 거부')
    await t.shell.run('echo $?')
    expect(t.output.at(-1)).toContain('1')
    await t.shell.run('chmod +x hi.sh')
    from = t.output.length
    await t.shell.run('ls -l hi.sh && ./hi.sh')
    expect(said(t, from)).toContain('-rwxr-xr-x')
    expect(said(t, from)).toContain('안녕')
  })

  it('bash 파일 은 권한 없이 실행, 스크립트 안 cd 는 밖에 남지 않는다', async () => {
    const t = await home()
    const start = t.ws.cwd
    await t.shell.run('mkdir sub')
    await t.shell.run('echo "cd sub" > go.sh')
    await t.shell.run("echo 'echo 여기 $PWD' >> go.sh")
    const from = t.output.length
    await t.shell.run('bash go.sh')
    expect(said(t, from)).toContain('sub')
    expect(t.ws.cwd).toBe(start)
  })

  it('./ 없이 스크립트 이름만 치면 ./ 를 알려 준다', async () => {
    const t = await home()
    await t.shell.run('echo "echo hi" > a.sh')
    const from = t.output.length
    await t.shell.run('a.sh')
    expect(said(t, from)).toContain('./a.sh')
  })

  it('파일을 다시 써도 실행 권한은 남는다', async () => {
    const t = await home()
    await t.shell.run('echo "echo 1" > x.sh')
    await t.shell.run('chmod 755 x.sh')
    await t.shell.run('echo "echo 2" > x.sh')
    const from = t.output.length
    await t.shell.run('./x.sh')
    expect(said(t, from)).toContain('2')
    expect(said(t, from)).not.toContain('허가 거부')
  })

  it('stat 도 진짜 권한을 보여 준다', async () => {
    const t = await home()
    await t.shell.run('touch y.sh')
    await t.shell.run('chmod 700 y.sh')
    const from = t.output.length
    await t.shell.run('stat y.sh')
    expect(said(t, from)).toContain('0700/-rwx------')
  })
})

describe('2차 T2-3: Linux 2부 교육', { timeout: 60_000 }, () => {
  it('느린 API 보고서 (slow-endpoint-report) 앞에 온다', () => {
    expect(trainingBefore['slow-endpoint-report']).toEqual([def.id, 'edu-metrics-basics'])
    expect(missionById[def.id]).toBe(def)
  })

  it('풀이대로 하면 모든 단계를 통과한다', async () => {
    const t = await ready()
    expect(await passedSteps(def, t.ws)).toBe(0)
    await runAll(t)
    expect(await passedSteps(def, t.ws)).toBe(def.steps.length)
  })

  it('파이프로 센 POST 수와 top 3 가 로그와 맞는다', async () => {
    const t = await ready()
    let from = t.output.length
    await t.shell.run(def.solution[0]!.commands![0]!)
    expect(said(t, from).trim()).toBe(String(POST_COUNT))
    await runAll(t, def.solution.slice(1, 2))
    from = t.output.length
    await t.shell.run(`cat ${EDU_PIPES_DIR}/top.txt`)
    const [first] = pathCounts()
    expect(said(t, from)).toMatch(new RegExp(`^\\s*${first![1]} ${first![0]}`))
  })

  it('bash count.sh 로 돌려도 권한 단계는 chmod 를 해야 통과한다', async () => {
    const t = await ready()
    await runAll(t, def.solution.slice(0, 2))
    await t.shell.run(`bash ${PIPES_SCRIPT}`)
    expect(await passedSteps(def, t.ws)).toBe(2)
    await t.shell.run(`cd ${EDU_PIPES_DIR}`)
    await t.shell.run('./count.sh')
    expect(await def.steps[2]!.stuck!(t.ws)).toContain('chmod +x')
    await t.shell.run('chmod +x count.sh')
    expect(await passedSteps(def, t.ws)).toBe(3)
  })

  it('연습 프로세스는 ps 에 보이고 kill 로 끝나며, 서버는 그대로', async () => {
    const t = await ready()
    let from = t.output.length
    await t.shell.run('ps aux | grep edu-pipes')
    expect(said(t, from)).toContain(String(EDU_WORKER_PID))
    await t.shell.run('kill busy_loop')
    expect(await def.steps[3]!.stuck!(t.ws)).toContain('PID')
    await t.shell.run(`kill ${EDU_WORKER_PID}`)
    expect(await eduWorkerRunning(t.ws.disk)).toBe(false)
    from = t.output.length
    await t.shell.run('ps aux')
    expect(said(t, from)).not.toContain('busy_loop')
    expect((await readState(t.ws.disk)).status).toBe('active')
  })

  it('다시 받으면 처음부터 (권한 · 결과 파일 · 프로세스)', async () => {
    const t = await ready()
    await runAll(t)
    await def.setup(t.ws.disk)
    expect(await eduWorkerRunning(t.ws.disk)).toBe(true)
    const st = await t.ws.disk.pfs.stat(PIPES_SCRIPT)
    expect(executable(st.mode)).toBe(false)
  })
})

describe('연습 프로세스 정리', () => {
  installEduCleanupRules()
  const settle = () => new Promise((r) => setTimeout(r, 50))

  it('교육이 남아 있으면 그대로, 없으면 다음 아침에 꺼진다', async () => {
    Object.assign(store, initialProgress())
    const disk = mainWorkspace.disk
    await startEduWorker(disk)
    store.work.queue = [def.id]
    emit('day.started', { day: 30 })
    await settle()
    expect(await eduWorkerRunning(disk)).toBe(true)
    store.work.queue = []
    store.work.current = def.id
    emit('day.started', { day: 31 })
    await settle()
    expect(await eduWorkerRunning(disk)).toBe(true)
    // Finished, or the queue was cleared (e.g. a route change): the next morning it is gone.
    store.work.current = null
    emit('day.started', { day: 32 })
    await settle()
    expect(await eduWorkerRunning(disk)).toBe(false)
  })
})
