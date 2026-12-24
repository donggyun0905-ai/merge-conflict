import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { BIG_DAY, kubectl, nameHash, parseMem, readState, snapshot } from '../k8s/engine'
import { missionById } from '../missions'
import { CJ, CJ_FILE, DRAFT, IMAGE, NS, SECRET, cronProblem, k8sCronJob as job } from '../missions/k8sCronJob'
import { JOB, JOB_FILE, k8sOom as oom } from '../missions/k8sOom'
import { DEPLOY, WEB_FILE, k8sTraining as edu } from '../missions/training/k8s'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const T0 = Date.UTC(2026, 2, 11, 0, 0, 0)

async function cluster() {
  const disk = freshDisk()
  await disk.mkdirp(HOME)
  const k = async (line: string, now = T0) => (await kubectl(disk, line.split(' '), HOME, now)).out
  return { disk, k }
}

const deployYaml = (name: string, image: string, mem: string, replicas = 2) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
        - name: ${name}
          image: ${image}
          resources:
            requests:
              memory: ${mem}
            limits:
              memory: ${mem}
`

it('create secret: 파일에서도 읽는다', async () => {
  const { disk, k } = await cluster()
  await disk.writeText(`${HOME}/key.txt`, 'k-1')
  await k('create secret generic a --from-file=key=key.txt --from-literal=user=u')
  await k('create secret generic b --from-file=./key.txt')
  const { secrets } = await readState(disk)
  expect(secrets.find((s) => s.name === 'a')!.data).toEqual({ user: 'u', key: 'k-1' })
  expect(secrets.find((s) => s.name === 'b')!.data).toEqual({ 'key.txt': 'k-1' })
  expect(await k('create secret generic c --from-file=none.txt')).toContain('no such file')
})

describe('연습용 Kubernetes 엔진', () => {
  it('메모리 단위와 파드 이름', () => {
    expect(parseMem('512Mi')).toBe(512)
    expect(parseMem('2Gi')).toBe(2048)
    expect(nameHash('a', 5)).toHaveLength(5)
    expect(nameHash('a', 5)).not.toBe(nameHash('b', 5))
  })

  it('apply · scale · 파드를 지우면 새로 뜬다 · 이벤트', async () => {
    const { disk, k } = await cluster()
    expect(await k('get nodes')).toMatch(/worker-1\s+Ready/)
    await disk.writeText(`${HOME}/w.yaml`, deployYaml('web', 'registry.corp.local/edu/hello-web:1.0', '64Mi'))
    expect(await k('apply -f w.yaml')).toContain('deployment.apps/web created')
    let s = await snapshot(disk, T0 + 5000)
    expect(s.pods.filter((p) => p.ready)).toHaveLength(2)
    expect(await k('scale deploy/web --replicas=3', T0 + 6000)).toContain('scaled')
    s = await snapshot(disk, T0 + 12_000)
    expect(s.pods.filter((p) => p.ready)).toHaveLength(3)
    const victim = s.pods[0]!.name
    expect(await k(`delete pod ${victim}`, T0 + 13_000)).toContain('deleted')
    s = await snapshot(disk, T0 + 20_000)
    expect(s.pods.map((p) => p.name)).not.toContain(victim)
    expect(s.pods.filter((p) => p.ready)).toHaveLength(3)
    expect(await k('get events', T0 + 21_000)).toContain('Killing')
    expect(await k('-n data get pods', T0 + 21_000)).toContain('No resources found')
  })

  it('없는 이미지는 ImagePullBackOff, 너무 큰 requests 는 Pending', async () => {
    const { disk, k } = await cluster()
    await disk.writeText(`${HOME}/a.yaml`, deployYaml('a', 'hello-web:latest', '64Mi', 1))
    await disk.writeText(`${HOME}/b.yaml`, deployYaml('b', 'registry.corp.local/edu/hello-web:1.0', '16Gi', 1))
    await k('apply -f a.yaml')
    await k('apply -f b.yaml')
    const pods = await k('get pods', T0 + 60_000)
    expect(pods).toMatch(/a-\S+\s+0\/1\s+(ImagePullBackOff|ErrImagePull)/)
    expect(pods).toMatch(/b-\S+\s+0\/1\s+Pending/)
    expect(await k('describe pod -l app=b', T0 + 60_000)).toContain('FailedScheduling')
    // 이름 앞부분만 적어도 그 이름으로 시작하는 파드를 모두 보여 준다 (진짜 kubectl 처럼)
    expect(await k('describe pod b', T0 + 60_000)).toContain('FailedScheduling')
    expect(await k('describe pod zzz', T0 + 60_000)).toContain('NotFound')
  })

  it('3월 10일 치 배치는 512Mi 한도에서 OOMKilled (137)', async () => {
    const { disk } = await cluster()
    await oom.setup(disk)
    const now = Date.now()
    const s = await snapshot(disk, now)
    const j = s.jobs.find((x) => x.job.name === JOB)!
    expect(j.status).toBe('Failed')
    const out = (await kubectl(disk, ['-n', 'data', 'describe', 'pod', '-l', `job-name=${JOB}`], HOME, now)).out
    expect(out).toContain('OOMKilled')
    expect(out).toContain('137')
    expect((await kubectl(disk, ['-n', 'data', 'set', 'resources', `job/${JOB}`], HOME, now)).out).toMatch(
      /immutable|바꿀 수 없/,
    )
  })
})

describe('Kubernetes 교육', () => {
  it('노드를 보면 첫 단계, apply 전에는 둘째 단계가 안 깨진다', async () => {
    const t = testWorkspace(freshDisk())
    await edu.setup(t.ws.disk)
    expect(await t.ws.disk.readText(WEB_FILE)).toContain(DEPLOY)
    await t.shell.run('kubectl get nodes')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    expect(await edu.steps[1]!.check(t.ws)).toBe(false)
  })
})

describe('Kubernetes 업무', () => {
  it('CronJob 초안은 latest · 평문 비밀번호 · 메모리 없음 순서로 막힌다', async () => {
    const t = testWorkspace(freshDisk())
    await job.setup(t.ws.disk)
    expect(await t.ws.disk.readText(CJ_FILE)).toBe(DRAFT)
    await t.shell.run(`kubectl apply -f ${CJ_FILE}`)
    const c = (await readState(t.ws.disk)).cronjobs.find((x) => x.ns === NS && x.name === CJ)
    expect(cronProblem(c)).toContain('latest')
    expect(cronProblem(c ? { ...c, spec: { ...c.spec, image: IMAGE } } : undefined)).toContain('Secret')
    expect(SECRET).toBe('visits-db')
  })

  it('Job 원본을 고치지 않고 다시 돌리면 또 죽고, 큰 requests 는 Pending 이라고 알려 준다', async () => {
    const t = testWorkspace(freshDisk())
    await oom.setup(t.ws.disk)
    const yaml = await t.ws.disk.readText(JOB_FILE)
    expect(yaml).toContain(BIG_DAY)
    await t.shell.run(`kubectl -n data delete job ${JOB}`)
    await t.ws.disk.writeText(
      JOB_FILE,
      yaml.replace('memory: 384Mi', 'memory: 16Gi').replace('memory: 512Mi', 'memory: 16Gi'),
    )
    await t.shell.run(`kubectl apply -f ${JOB_FILE}`)
    expect(await oom.steps[0]!.stuck!(t.ws)).toContain('노드')
    expect(await passedSteps(oom, t.ws)).toBe(0)
  })

  it('앱은 시니어부터, 업무 앞에 교육, 데이터 플랫폼 일', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('kube')
    expect(appsFor('senior').map((a) => a.id)).toContain('kube')
    expect(trainingBefore['k8s-cronjob-deploy']).toEqual(['edu-k8s-basics'])
    expect(rankTrack.senior).toContain('k8s-cronjob-deploy')
    expect(dataPlatformMissions).toEqual(expect.arrayContaining(['k8s-cronjob-deploy', 'k8s-oom-batch']))
    expect(missionById['edu-k8s-basics']).toBe(edu)
  })
})
