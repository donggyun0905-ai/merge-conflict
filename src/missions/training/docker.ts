import { findImage, forgetImages, readState } from '../../docker/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import { readCsv } from '../dataQuality'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Docker (시니어, before `docker-batch-image`): look at the images on the PC, finish a
 * Dockerfile and build it, run the image, then run it again with a folder mounted in (-v) and a
 * date passed in (-e) so the result lands on the PC. Judged by the small Docker's state (images,
 * runs) and the file on the PC, so the terminal and the Docker app's buttons count the same.
 */
export const EDU_DK_DIR = `${HOME}/edu-docker`
export const IMAGE = 'edu-hello:1.0'
export const RUN_DATE = '2026-03-01'
export const OUT_FILE = `${EDU_DK_DIR}/data/out/${RUN_DATE}.csv`
export const CMD_TODO = '# TODO: 컨테이너가 시작하면 돌 명령 (CMD) 을 써요'
export const CMD_LINE = 'CMD ["python", "hello.py"]'

const VISITS = [
  ['home', 12],
  ['map', 7],
  ['home', 5],
  ['search', 9],
  ['map', 4],
] as const

export function totals(): Map<string, number> {
  const m = new Map<string, number>()
  for (const [p, n] of VISITS) m.set(p, (m.get(p) ?? 0) + n)
  return m
}

const DOCKERFILE = `# 기초 교육: 방문 수 집계 배치를 이미지로
# 베이스 이미지는 사내 미러에 있는 것만 써요 (docker images 로 확인)
FROM python:3.12-slim

# 컨테이너 안 작업 폴더
WORKDIR /app

# 패키지 목록을 먼저 복사하고 설치해요 (코드만 바뀌면 이 층은 캐시)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 코드는 마지막에
COPY hello.py .

${CMD_TODO}
`

const HELLO = `"""기초 교육: 컨테이너 안에서 도는 배치. /data 가 붙어 있으면 그날 치 방문 수를 집계해요."""
import csv
import os

print("안녕하세요, 컨테이너 안이에요")
print("호스트 이름:", os.environ.get("HOSTNAME"))
print("작업 폴더:", os.getcwd())

run_date = os.environ.get("RUN_DATE")
if not os.path.isdir("/data"):
    print("/data 가 없어요: 결과를 남기려면 -v 로 폴더를 붙여요")
elif not run_date:
    print("RUN_DATE 가 없어요: -e RUN_DATE=날짜 로 넘겨요")
else:
    totals = {}
    with open("/data/visits.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])
    os.makedirs("/data/out", exist_ok=True)
    with open(f"/data/out/{run_date}.csv", "w") as f:
        f.write("page,visits\\n")
        for page, n in sorted(totals.items()):
            f.write(f"{page},{n}\\n")
    print(f"/data/out/{run_date}.csv 에 썼어요")
`

async function rmTree(disk: Disk, dir: string) {
  if (!(await disk.isDir(dir))) return
  for (const f of await disk.pfs.readdir(dir)) {
    const p = `${dir}/${f}`
    if (await disk.isDir(p)) await rmTree(disk, p)
    else await disk.pfs.unlink(p)
  }
  await disk.pfs.rmdir(dir)
}

async function prepare(disk: Disk) {
  await rmTree(disk, EDU_DK_DIR)
  await disk.mkdirp(`${EDU_DK_DIR}/data`)
  await disk.writeText(`${EDU_DK_DIR}/Dockerfile`, DOCKERFILE)
  await disk.writeText(`${EDU_DK_DIR}/requirements.txt`, 'python-dateutil==2.9.0\n')
  await disk.writeText(`${EDU_DK_DIR}/hello.py`, HELLO)
  await disk.writeText(
    `${EDU_DK_DIR}/data/visits.csv`,
    'page,visits\n' + VISITS.map(([p, n]) => `${p},${n}`).join('\n') + '\n',
  )
  // Taken again: the image and its runs from last time are gone.
  await forgetImages(disk, [IMAGE])
}

const looked = async (ws: Workspace) => ranCommand(ws, ['shell'], /^docker\s+(images|image\s+ls)\b/)

async function built(ws: Workspace) {
  const img = findImage(await readState(ws.disk), IMAGE)
  return !!img && /^python3?$/.test(img.cmd[0] ?? '') && img.cmd[1] === 'hello.py'
}

const runsOf = async (ws: Workspace) => (await readState(ws.disk)).runs.filter((r) => r.image === IMAGE)

async function ran(ws: Workspace) {
  return (await runsOf(ws)).some((r) => r.exitCode === 0)
}

async function mounted(ws: Workspace) {
  const text = await ws.disk.readText(OUT_FILE).catch(() => null)
  if (!text) return false
  const want = totals()
  const rows = readCsv(text)
  return rows.length === want.size && rows.every((r) => want.get(r.page ?? '') === Number(r.visits))
}

const D = 'docker'

export const dockerTraining: MissionDef = {
  id: 'edu-docker-basics',
  title: '기초 교육: Docker 이미지와 컨테이너',
  summary:
    '~/edu-docker 의 Dockerfile 에 CMD 를 채워 이미지 edu-hello:1.0 을 만들고, 컨테이너로 돌려 본 뒤, 폴더 (-v) 와 날짜 (-e) 를 넘겨 결과 파일을 PC 에 남긴다.',
  rank: '시니어',
  skill: 'Docker · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'docker-images',
  names: ['~/edu-docker/Dockerfile', IMAGE, '~/edu-docker/data/out'],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'images',
      label: '이 PC 에 있는 이미지 보기',
      hint: `\`${D} --version\` → \`${D} images\`. 회사 PC 는 인터넷이 막혀서 사내 미러에서 받아 둔 베이스 이미지만 있어요 (python:3.12 · python:3.12-slim · ubuntu:24.04). 크기를 비교해 봐요.`,
      gui: '바탕화면 **Docker** 앱을 열고 `이미지` 탭. 이름:태그 · 크기 · 만든 때가 보여요.',
      check: looked,
    },
    {
      id: 'build',
      label: `Dockerfile 에 CMD 를 쓰고 이미지 ${IMAGE} 만들기`,
      hint: `\`cd ~/edu-docker\` → \`cat Dockerfile\`. 마지막 TODO 줄을 \`${CMD_LINE}\` 로 (\`code Dockerfile\`) → \`${D} build -t ${IMAGE} .\` (끝의 점은 "이 폴더를 재료로"). 한 번 더 빌드하면 줄마다 CACHED 가 떠요.`,
      gui: `**코드** 앱에서 ~/edu-docker/Dockerfile 의 TODO 줄을 \`${CMD_LINE}\` 로 고쳐 저장 → Docker 앱 \`빌드\` 탭: 폴더 ~/edu-docker, 이름:태그 ${IMAGE} → \`빌드\`.`,
      check: built,
      async stuck(ws) {
        const img = findImage(await readState(ws.disk), IMAGE)
        if (!img) return null
        return `이미지는 생겼는데 실행 명령이 \`${img.cmd.join(' ')}\` 예요. Dockerfile 마지막에 \`${CMD_LINE}\` 를 쓰고 다시 빌드해요.`
      },
    },
    {
      id: 'run',
      label: `${IMAGE} 를 컨테이너로 실행`,
      hint: `\`${D} run --rm ${IMAGE}\`. 이미지 (설계도) 로 컨테이너 (실행 중인 것) 를 하나 만들어 CMD 를 돌려요. --rm 은 끝나면 컨테이너를 지워요 (\`${D} ps -a\` 로 비교).`,
      gui: `Docker 앱 \`이미지\` 탭에서 ${IMAGE} 를 고르고 \`실행\`. 아래에 출력이 나와요.`,
      check: ran,
    },
    {
      id: 'volume',
      label: `폴더 (-v) 와 날짜 (-e RUN_DATE=${RUN_DATE}) 를 넘겨 결과 파일을 PC 에 남기기`,
      hint: `\`${D} run --rm -v ~/edu-docker/data:/data -e RUN_DATE=${RUN_DATE} ${IMAGE}\` → \`cat ~/edu-docker/data/out/${RUN_DATE}.csv\`. 컨테이너 안에 쓴 파일은 컨테이너와 함께 사라져요. 붙인 폴더 (/data) 에 쓴 것만 PC 에 남아요.`,
      gui: `Docker 앱 ${IMAGE} 의 실행 칸: 환경 변수에 \`RUN_DATE=${RUN_DATE}\`, 폴더 붙이기에 ~/edu-docker/data → /data → \`실행\`.`,
      check: mounted,
      async stuck(ws) {
        const last = (await runsOf(ws)).at(-1)
        if (!last) return null
        if (!last.volumes.length)
          return '마지막 실행에 붙인 폴더가 없어요. 컨테이너 안 /data 는 컨테이너가 끝나면 사라져요. `-v ~/edu-docker/data:/data` 를 붙여요.'
        if (!last.env.RUN_DATE) return `날짜를 안 넘겼어요. \`-e RUN_DATE=${RUN_DATE}\` 를 붙여요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '이미지 보기',
      commands: [`${D} --version`, `${D} images`],
      text: '베이스 이미지는 사내 미러에서 받아 둔 것만 쓴다. python:3.12 는 1GB, slim 은 125MB.',
    },
    {
      title: '빌드',
      commands: ['cd ~/edu-docker', 'cat Dockerfile'],
      text: 'FROM 으로 시작해 한 줄이 층 하나. 마지막 CMD 가 컨테이너가 시작하면 도는 명령이다.',
    },
    {
      title: 'CMD 채우기',
      edit: { file: `${EDU_DK_DIR}/Dockerfile`, find: CMD_TODO, replace: CMD_LINE },
      text: 'JSON 배열 모양 (exec form) 으로 쓰면 셸 없이 그 명령이 바로 돈다.',
    },
    {
      title: '빌드하고 실행',
      commands: [`${D} build -t ${IMAGE} .`, `${D} history ${IMAGE}`, `${D} run --rm ${IMAGE}`],
      text: '-t 는 이름:태그. 실행하면 작업 폴더 /app 에서 hello.py 가 돈다.',
    },
    {
      title: '폴더와 날짜 넘기기',
      commands: [
        `${D} run --rm -v ${EDU_DK_DIR}/data:/data -e RUN_DATE=${RUN_DATE} ${IMAGE}`,
        `cat ~/edu-docker/data/out/${RUN_DATE}.csv`,
      ],
      text: '이미지는 그대로, 바뀌는 값 (날짜) 은 -e 로, 데이터는 -v 로 붙인다. 같은 이미지를 어느 서버에서나 똑같이 돌릴 수 있는 이유다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '배치를 이미지로 만드는 일이 오기 전에 Docker 교육이 있어요. {{taesik}} 님이 해 줄 거예요!',
      },
      {
        from: 'taesik',
        text: `서버마다 파이썬 버전이 달라서 "내 PC 에선 됐는데" 가 생기죠. 그래서 코드와 실행 환경을 통째로 이미지로 묶어요. 먼저 \`${D} images\` 로 이 PC 에 뭐가 있는지 봐요.`,
      },
    ],
    steps: {
      images: [
        {
          from: 'taesik',
          text: `회사망은 인터넷이 막혀 있어서 사내 미러에 있는 베이스만 써요. ~/edu-docker/Dockerfile 맨 아래 CMD 를 채우고 \`${D} build -t ${IMAGE} .\``,
        },
      ],
      build: [
        {
          from: 'taesik',
          text: `태그는 latest 말고 버전 (1.0) 으로 붙여요. 운영에서 "지금 도는 게 어느 코드냐" 를 태그로 알아야 해요. 이제 \`${D} run --rm ${IMAGE}\``,
        },
      ],
      run: [
        {
          from: 'taesik',
          text: `컨테이너 안에는 /data 도 날짜도 없죠. 데이터는 -v 로 붙이고, 바뀌는 값은 -e 로 넘겨요: \`-v ~/edu-docker/data:/data -e RUN_DATE=${RUN_DATE}\``,
        },
      ],
    },
    complete: [
      {
        from: 'taesik',
        text: 'Docker 기초 끝! 이미지는 설계도, 컨테이너는 그걸로 한 번 돈 것. 컨테이너 안 파일은 사라지니 남길 건 -v, 바뀌는 값은 -e. 이미지 안에 비밀번호 같은 건 절대 넣지 않아요.',
      },
    ],
  },
}
