import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { findImage, imageSize, readState } from '../docker/engine'
import { missionById } from '../missions'
import {
  BAD_DOCKERFILE,
  BATCH_DIR,
  IMAGE as BATCH,
  PUSHED,
  RUN_DATE,
  dockerBatchImage as job,
} from '../missions/dockerBatchImage'
import { CMD_LINE, CMD_TODO, EDU_DK_DIR, IMAGE, dockerTraining as edu } from '../missions/training/docker'
import type { MissionDef } from '../missions/types'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def?: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def?.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

async function edit(disk: ReturnType<typeof freshDisk>, file: string, find: string, replace: string) {
  const text = await disk.readText(file)
  expect(text).toContain(find)
  await disk.writeText(file, text.replace(find, replace))
}

describe('연습용 Docker 엔진', { timeout: 120_000 }, () => {
  it('빌드 캐시 · .dockerignore · run -e -v · ps -a · push 는 사내 레지스트리만', async () => {
    const t = await ready()
    const d = t.ws.disk
    await d.mkdirp(`${HOME}/j/data`)
    await d.writeText(
      `${HOME}/j/Dockerfile`,
      'FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nCMD ["python", "app.py"]\n',
    )
    await d.writeText(`${HOME}/j/requirements.txt`, 'requests==2.32.3\n')
    await d.writeText(`${HOME}/j/.dockerignore`, 'data/\n.env\n')
    await d.writeText(`${HOME}/j/.env`, 'PW=1\n')
    await d.writeText(`${HOME}/j/data/in.txt`, 'abc\n')
    await d.writeText(
      `${HOME}/j/app.py`,
      'import os\nprint("date", os.environ.get("RUN_DATE"))\nif os.path.isdir("/data"):\n    os.makedirs("/data/out", exist_ok=True)\n    open("/data/out/x.txt", "w").write(open("/data/in.txt").read().upper())\nopen("/app/tmp.txt", "w").write("gone")\n',
    )
    await t.run('cd ~/j')
    expect(await t.run('docker images')).toMatch(/python\s+3\.12-slim/)
    const first = await t.run('docker build -t job:1.0 .')
    expect(first).toContain('.dockerignore 로 2개 뺌')
    expect(first).not.toContain('CACHED')
    expect(await t.run('docker build -t job:1.0 .')).toContain('CACHED [4/6] RUN pip install')
    await d.writeText(`${HOME}/j/app.py`, (await d.readText(`${HOME}/j/app.py`)) + '# 한 줄\n')
    const again = await t.run('docker build -t job:1.0 .')
    expect(again).toContain('CACHED [4/6] RUN pip install')
    expect(again).toMatch(/ \[5\/6\] COPY \. \./)

    expect(await t.run('docker run --rm job:1.0 ls -a')).not.toContain('.env')
    expect(await t.run('docker run --rm job:1.0')).toContain('date None')
    expect(await t.run('docker run -e RUN_DATE=2026-03-01 -v ~/j/data:/data --name first job:1.0')).toContain(
      'date 2026-03-01',
    )
    expect(await d.readText(`${HOME}/j/data/out/x.txt`)).toBe('ABC\n')
    expect(await d.exists(`${HOME}/j/tmp.txt`)).toBe(false)
    expect(await t.run('docker ps')).not.toContain('first')
    expect(await t.run('docker ps -a')).toMatch(/Exited \(0\).*first/)
    expect(await t.run('docker logs first')).toContain('date 2026-03-01')
    expect(await t.run('docker rmi job:1.0')).toContain('conflict')

    expect(await t.run('docker push job:1.0')).toContain('denied')
    await t.run('docker tag job:1.0 registry.corp.local/data/job:1.0')
    expect(await t.run('docker push registry.corp.local/data/job:1.0')).toContain('Layer already exists')

    await d.writeText(`${HOME}/j/Dockerfile`, 'FROM python:3.13\n')
    expect(await t.run('docker build -t x .')).toContain('사내 미러')
    await d.writeText(`${HOME}/j/requirements.txt`, 'leftpad\n')
    await d.writeText(
      `${HOME}/j/Dockerfile`,
      'FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install -r requirements.txt\n',
    )
    expect(await t.run('docker build -t x .')).toContain('No matching distribution found for leftpad')
  })

  it('Docker 앱은 시니어부터 있다', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('docker')
    expect(appsFor('senior').map((a) => a.id)).toContain('docker')
  })

  it('배치 이미지 업무 앞에 교육이 오고, 업무는 시니어 · 데이터 플랫폼 일이다', () => {
    expect(trainingBefore['docker-batch-image']).toEqual(['edu-docker-basics'])
    expect(rankTrack.senior).toContain('docker-batch-image')
    expect(dataPlatformMissions).toContain('docker-batch-image')
    expect(missionById['edu-docker-basics']).toBe(edu)
  })
})

describe('Docker 교육', { timeout: 120_000 }, () => {
  it('CMD 없이 빌드하면 알려 주고, -v 없이 돌리면 파일이 안 남는다고 알려 준다', async () => {
    const t = await ready(edu)
    await t.run('docker images')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    await t.run(`cd ${EDU_DK_DIR}`)
    await t.run(`docker build -t ${IMAGE} .`)
    expect(await passedSteps(edu, t.ws)).toBe(1)
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('CMD')
    await edit(t.ws.disk, `${EDU_DK_DIR}/Dockerfile`, CMD_TODO, CMD_LINE)
    await t.run(`docker build -t ${IMAGE} .`)
    expect(await t.run(`docker run --rm ${IMAGE}`)).toContain('컨테이너 안이에요')
    expect(await passedSteps(edu, t.ws)).toBe(3)
    await t.run(`docker run --rm -e RUN_DATE=2026-03-01 ${IMAGE}`)
    expect(await edu.steps[3]!.stuck!(t.ws)).toContain('-v')
    await t.run(`docker run --rm -v ~/edu-docker/data:/data -e RUN_DATE=2026-03-01 ${IMAGE}`)
    expect(await passedSteps(edu, t.ws)).toBe(4)
  })

  it('다시 받으면 처음부터', async () => {
    const t = await ready(edu)
    await edit(t.ws.disk, `${EDU_DK_DIR}/Dockerfile`, CMD_TODO, CMD_LINE)
    await t.run(`docker build -t ${IMAGE} ${EDU_DK_DIR}`)
    await edu.setup(t.ws.disk)
    expect(findImage(await readState(t.ws.disk), IMAGE)).toBeUndefined()
  })
})

describe('야간 배치 이미지 업무', { timeout: 120_000 }, () => {
  it('처음 이미지는 1GB 가 넘고 .env 와 데이터가 들어 있어서 막힌다', async () => {
    const t = await ready(job)
    expect(await t.ws.disk.readText(`${BATCH_DIR}/Dockerfile`)).toBe(BAD_DOCKERFILE)
    await t.run(`cd ${BATCH_DIR}`)
    await t.run(`docker build -t ${BATCH} .`)
    const img = findImage(await readState(t.ws.disk), BATCH)!
    expect(imageSize(img)).toBeGreaterThan(1_000_000_000)
    expect(await passedSteps(job, t.ws)).toBe(0)
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('.env')
    await t.run("echo '.env' > .dockerignore")
    await t.run(`docker build -t ${BATCH} .`)
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('data/raw')
    await t.run("echo 'data/' >> .dockerignore")
    await t.run(`docker build -t ${BATCH} .`)
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('slim')
  })

  it('비밀번호 없이 돌리면 실패하고 이유를 알려 준다, 예전 빌드를 올리면 알려 준다', async () => {
    const t = await ready(job)
    await t.run(`cd ${BATCH_DIR}`)
    await edit(
      t.ws.disk,
      `${BATCH_DIR}/Dockerfile`,
      'FROM python:3.12\nWORKDIR /app\nCOPY . .\nRUN pip install -r requirements.txt\n',
      'FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\n',
    )
    await t.run("echo 'data/' > .dockerignore")
    await t.run("echo '.env' >> .dockerignore")
    await t.run(`docker build -t ${BATCH} .`)
    expect(await passedSteps(job, t.ws)).toBe(2)
    expect(await t.run(`docker run --rm -v ${BATCH_DIR}/data:/data -e RUN_DATE=${RUN_DATE} ${BATCH}`)).toContain(
      'DB_PASSWORD',
    )
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('--env-file')
    await t.run(`docker run --rm -v ${BATCH_DIR}/data:/data -e RUN_DATE=${RUN_DATE} --env-file .env ${BATCH}`)
    expect(await passedSteps(job, t.ws)).toBe(3)
    await t.run(`docker tag ${BATCH} ${PUSHED}`)
    await t.run(`docker push ${PUSHED}`)
    expect(await passedSteps(job, t.ws)).toBe(4)
    await t.ws.disk.writeText(`${BATCH_DIR}/batch.py`, (await t.ws.disk.readText(`${BATCH_DIR}/batch.py`)) + '# v2\n')
    await t.run(`docker build -t ${BATCH} .`)
    expect(await job.steps[3]!.stuck!(t.ws)).toContain('예전 빌드')
  })
})
