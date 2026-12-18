import { REGISTRY, findImage, forgetImages, imageSize, readState, sizeText } from '../docker/engine'
import type { Image } from '../docker/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import type { MissionDef } from './types'

/**
 * Mid work (senior until G-9b) after the Docker 기초 교육: the nightly visits batch is to move onto the company's
 * container platform, but its image is over 1GB, every code change reinstalls all packages, and the
 * security team found the DB password inside it. Make it small (slim base, .dockerignore for data/
 * and .env), order the Dockerfile so the package layer is cached, run it with the data mounted and
 * the password passed in at run time, then push a versioned tag to the company registry.
 */
export const BATCH_DIR = `${HOME}/visits-batch`
export const IMAGE = 'visits-batch:1.4.0'
export const PUSHED = `${REGISTRY}/data/visits-batch:1.4.0`
export const RUN_DATE = '2026-03-09'
export const MAX_SIZE = 300_000_000
const DAYS = Array.from({ length: 30 }, (_, i) => `2026-02-${String(i + 8).padStart(2, '0')}`)
  .map((d) => (Number(d.slice(8)) > 28 ? `2026-03-${String(Number(d.slice(8)) - 28).padStart(2, '0')}` : d))
  .sort()
const PAGES = ['home', 'map', 'search', 'detail', 'cart']
export const PASSWORD_LINE = 'DB_PASSWORD=visits-2026!'

export const BAD_DOCKERFILE = `# 방문 수 야간 배치 (작년에 급하게 만든 것)
FROM python:3.12
WORKDIR /app
COPY . .
RUN pip install -r requirements.txt
CMD ["python", "batch.py"]
`

const BATCH_PY = `"""방문 수 야간 배치: /data/raw/<RUN_DATE>.csv 를 페이지별로 합쳐 /data/out/<RUN_DATE>.csv 로."""
import csv
import os
import sys

run_date = os.environ.get("RUN_DATE")
password = os.environ.get("DB_PASSWORD")
if not run_date:
    sys.exit("RUN_DATE 가 없어요 (-e RUN_DATE=날짜)")
if not password:
    sys.exit("DB_PASSWORD 가 없어요: 실행할 때 넘겨요 (-e 또는 --env-file)")
print(f"DB 연결 준비 (비밀번호 {len(password)}자)")

src = f"/data/raw/{run_date}.csv"
if not os.path.exists(src):
    sys.exit(f"{src} 가 없어요: 데이터 폴더를 -v 로 /data 에 붙였나요?")
totals = {}
with open(src, encoding="utf-8") as f:
    for row in csv.DictReader(f):
        totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])
os.makedirs("/data/out", exist_ok=True)
with open(f"/data/out/{run_date}.csv", "w") as f:
    f.write("page,visits\\n")
    for page, n in sorted(totals.items()):
        f.write(f"{page},{n}\\n")
print(f"{run_date}: 페이지 {len(totals)}개, 방문 {sum(totals.values())}")
`

const README = `# 방문 수 야간 배치 → 컨테이너 플랫폼 이전

팀장 메모
- 다음 주부터 이 배치는 사내 컨테이너 플랫폼에서 돌아요. 이미지는 사내 레지스트리 (${REGISTRY}) 에서만 받아요.
- 지금 이미지 (visits-batch:latest) 가 1GB 가 넘어요. 300MB 아래로.
- 코드 한 줄 고칠 때마다 패키지를 전부 다시 받아요 (빌드 3분). 패키지 층은 캐시되게.
- 보안팀: "이미지 안에서 DB 비밀번호 (.env) 가 나왔다." 비밀번호는 이미지에 넣지 말고 실행할 때 넘기기.
- 태그는 latest 말고 버전으로: 1.4.0
- 확인: ${RUN_DATE} 치를 돌려서 data/out/${RUN_DATE}.csv 가 나오면 끝. 그리고 레지스트리에 올리기.
`

/** A day's rows: deterministic, a few hundred lines so data/ is big. */
export function dayRows(ds: string): { page: string; visits: number }[] {
  const d = Number(ds.slice(5, 7)) * 31 + Number(ds.slice(8))
  return Array.from({ length: 220 }, (_, i) => ({
    page: PAGES[(i * 3 + d) % 5]!,
    visits: ((i * 37 + d * 11) % 50) + 1,
  }))
}

export function dayTotals(ds: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of dayRows(ds)) m.set(r.page, (m.get(r.page) ?? 0) + r.visits)
  return m
}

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
  await rmTree(disk, BATCH_DIR)
  await disk.mkdirp(`${BATCH_DIR}/data/raw`)
  await disk.writeText(`${BATCH_DIR}/Dockerfile`, BAD_DOCKERFILE)
  await disk.writeText(
    `${BATCH_DIR}/requirements.txt`,
    'requests==2.32.3\npython-dateutil==2.9.0\npsycopg2-binary==2.9.10\n',
  )
  await disk.writeText(`${BATCH_DIR}/batch.py`, BATCH_PY)
  await disk.writeText(`${BATCH_DIR}/README.md`, README)
  await disk.writeText(`${BATCH_DIR}/.env`, `# 로컬 테스트용 (커밋 · 이미지에 넣지 말 것)\n${PASSWORD_LINE}\n`)
  for (const ds of DAYS)
    await disk.writeText(
      `${BATCH_DIR}/data/raw/${ds}.csv`,
      'page,visits\n' +
        dayRows(ds)
          .map((r) => `${r.page},${r.visits}`)
          .join('\n') +
        '\n',
    )
  await forgetImages(disk, [IMAGE, PUSHED, 'visits-batch:latest'])
}

const image = async (ws: Workspace) => findImage(await readState(ws.disk), IMAGE)
const hasSecret = (img: Image) => Object.keys(img.files).some((p) => /\/\.env$/.test(p))
const hasData = (img: Image) => Object.keys(img.files).some((p) => /\/data\/raw\//.test(p))
const small = (img: Image) => imageSize(img) < MAX_SIZE && !hasSecret(img) && !hasData(img)

/** The package layer comes before the code: COPY requirements → RUN pip → COPY the rest. */
function cached(img: Image): boolean {
  const by = img.layers.map((l) => l.createdBy)
  const req = by.findIndex((b) => /^COPY .*requirements\.txt/.test(b))
  const pip = by.findIndex((b) => /pip3? install/.test(b))
  const code = by.findIndex((b, i) => i > pip && /^COPY /.test(b))
  return req >= 0 && pip > req && code > pip
}

async function slimmed(ws: Workspace) {
  const img = await image(ws)
  return !!img && small(img)
}

async function layered(ws: Workspace) {
  const img = await image(ws)
  return !!img && small(img) && cached(img)
}

async function ranIt(ws: Workspace) {
  const text = await ws.disk.readText(`${BATCH_DIR}/data/out/${RUN_DATE}.csv`).catch(() => null)
  if (!text) return false
  const want = dayTotals(RUN_DATE)
  const rows = readCsv(text)
  if (rows.length !== want.size || !rows.every((r) => want.get(r.page ?? '') === Number(r.visits))) return false
  const s = await readState(ws.disk)
  const img = findImage(s, IMAGE)
  return !!img && s.runs.some((r) => r.imageId === img.id && r.exitCode === 0)
}

async function pushed(ws: Workspace) {
  const s = await readState(ws.disk)
  const img = findImage(s, IMAGE)
  return !!img && small(img) && cached(img) && s.registry[PUSHED] === img.id
}

const D = 'docker'

export const dockerBatchImage: MissionDef = {
  id: 'docker-batch-image',
  title: '야간 배치를 가벼운 이미지로',
  summary:
    '방문 수 야간 배치를 컨테이너 플랫폼으로 옮긴다. 1GB 넘는 이미지를 300MB 아래로 줄이고 (slim · .dockerignore), 패키지 층이 캐시되게 Dockerfile 순서를 고치고, 비밀번호는 실행할 때 넘겨 돌려 본 뒤, 1.4.0 태그로 사내 레지스트리에 올린다.',
  rank: '미들',
  skill: 'Docker · Linux · 보안',
  service: 'Dativus',
  from: 'devil',
  chapter: 'docker-images',
  names: ['~/visits-batch/Dockerfile', '~/visits-batch/.dockerignore', IMAGE, PUSHED],
  parSeconds: 900,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'slim',
      label: `${IMAGE} 를 300MB 아래로 (데이터 · .env 는 이미지 밖)`,
      hint: `\`cd ~/visits-batch\` → \`${D} build -t visits-batch:latest .\` → \`${D} images\` · \`${D} history visits-batch:latest\` 로 어느 층이 큰지 봐요. FROM 을 python:3.12-slim 으로, \`.dockerignore\` 에 \`data/\` 와 \`.env\` 를 적고 \`${D} build -t ${IMAGE} .\`. 확인은 \`${D} run --rm ${IMAGE} ls -a\`.`,
      gui: `Docker 앱 \`빌드\` 탭 (폴더 ~/visits-batch) 에서 지금 Dockerfile 을 보고, **코드** 앱으로 FROM 을 python:3.12-slim 으로 고치고 새 파일 ~/visits-batch/.dockerignore 에 \`data/\` · \`.env\` 두 줄 → 이름:태그 ${IMAGE} 로 \`빌드\` → \`이미지\` 탭에서 크기와 층을 봐요.`,
      check: slimmed,
      async stuck(ws) {
        const img = await image(ws)
        if (!img) return null
        if (hasSecret(img))
          return '이미지 안에 /app/.env 가 있어요. 이미지를 받은 사람은 누구나 비밀번호를 볼 수 있어요. `.dockerignore` 에 `.env` 를 적고 다시 빌드해요.'
        if (hasData(img))
          return '이미지 안에 data/raw 가 통째로 들어 있어요. 데이터는 실행할 때 -v 로 붙여요. `.dockerignore` 에 `data/`.'
        if (imageSize(img) >= MAX_SIZE)
          return `아직 ${sizeText(imageSize(img))} 예요. \`${D} history ${IMAGE}\` 의 맨 아래 (베이스) 층을 봐요. python:3.12 는 1GB 가 넘어요. python:3.12-slim 으로.`
        return null
      },
    },
    {
      id: 'cache',
      label: '패키지 층이 캐시되게 Dockerfile 순서 고치기',
      hint: `\`COPY . .\` 가 pip 보다 앞이면 코드 한 줄만 바꿔도 그 뒤 층 (pip install) 이 다시 돌아요. 순서를 \`COPY requirements.txt .\` → \`RUN pip install --no-cache-dir -r requirements.txt\` → \`COPY . .\` 로 바꾸고 \`${D} build -t ${IMAGE} .\`. batch.py 를 조금 고쳐 다시 빌드하면 pip 줄에 CACHED 가 떠요.`,
      gui: `**코드** 앱으로 Dockerfile 의 순서를 COPY requirements.txt → RUN pip install … → COPY . . 로 고쳐 저장 → Docker 앱 \`빌드\` (${IMAGE}). 출력의 CACHED 줄을 봐요.`,
      check: layered,
    },
    {
      id: 'run',
      label: `${RUN_DATE} 치를 컨테이너로 돌려 data/out 에 결과 남기기 (비밀번호는 실행할 때)`,
      hint: `\`${D} run --rm -v ~/visits-batch/data:/data -e RUN_DATE=${RUN_DATE} --env-file .env ${IMAGE}\` → \`cat data/out/${RUN_DATE}.csv\`. 비밀번호는 이미지에 없으니 실행할 때 넘겨요 (운영에서는 플랫폼의 비밀값 저장소가 넣어 줘요).`,
      gui: `Docker 앱 \`이미지\` 탭에서 ${IMAGE} → 환경 변수에 \`RUN_DATE=${RUN_DATE}\` 와 \`${PASSWORD_LINE}\` 두 줄, 폴더 붙이기 ~/visits-batch/data → /data → \`실행\`.`,
      check: ranIt,
      async stuck(ws) {
        const s = await readState(ws.disk)
        const img = findImage(s, IMAGE)
        const last = img ? s.runs.filter((r) => r.imageId === img.id).at(-1) : undefined
        if (!last || last.exitCode === 0) return null
        if (!last.volumes.length) return '데이터 폴더를 안 붙였어요. `-v ~/visits-batch/data:/data`.'
        if (!last.env.DB_PASSWORD) return '비밀번호를 안 넘겼어요. `--env-file .env` (또는 -e DB_PASSWORD=…) 를 붙여요.'
        if (!last.env.RUN_DATE) return `날짜를 안 넘겼어요. \`-e RUN_DATE=${RUN_DATE}\`.`
        return null
      },
    },
    {
      id: 'push',
      label: `사내 레지스트리에 ${PUSHED} 로 올리기`,
      hint: `\`${D} tag ${IMAGE} ${PUSHED}\` → \`${D} push ${PUSHED}\`. docker.io 로는 못 올려요 (회사 이미지는 밖으로 나가면 안 됨). 베이스 층은 이미 있어서 "Layer already exists".`,
      gui: `Docker 앱 \`이미지\` 탭에서 ${IMAGE} → 올릴 이름에 ${PUSHED} → \`태그 붙이고 올리기 (push)\`.`,
      check: pushed,
      async stuck(ws) {
        const s = await readState(ws.disk)
        const img = findImage(s, IMAGE)
        const at = s.registry[PUSHED]
        if (!img || !at || at === img.id) return null
        return `레지스트리의 ${PUSHED} 는 예전 빌드예요. 지금 ${IMAGE} 에 태그를 다시 붙이고 올려요.`
      },
    },
  ],

  solution: [
    {
      title: '무엇이 큰가',
      commands: [
        'cd ~/visits-batch',
        'cat README.md',
        `${D} build -t visits-batch:latest .`,
        `${D} history visits-batch:latest`,
      ],
      text: '베이스 python:3.12 가 1GB, COPY . . 가 data/raw 를 통째로 넣는다. .env 도 같이 들어간다.',
    },
    {
      title: '베이스 바꾸고 순서 고치기',
      edit: {
        file: `${BATCH_DIR}/Dockerfile`,
        find: 'FROM python:3.12\nWORKDIR /app\nCOPY . .\nRUN pip install -r requirements.txt\n',
        replace:
          'FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\n',
      },
      text: '자주 바뀌는 것 (코드) 은 아래로, 드물게 바뀌는 것 (패키지) 은 위로. 캐시는 위에서부터 이어진다.',
    },
    {
      title: '이미지에 넣지 않을 것',
      commands: [
        "echo 'data/' > .dockerignore",
        "echo '.env' >> .dockerignore",
        `${D} build -t ${IMAGE} .`,
        `${D} images`,
        `${D} run --rm ${IMAGE} ls -a`,
      ],
      text: '.dockerignore 에 적은 것은 빌드 재료 (context) 에서 빠진다. 데이터는 -v 로, 비밀번호는 실행할 때.',
    },
    {
      title: '돌려 보기',
      commands: [
        `${D} run --rm -v ${BATCH_DIR}/data:/data -e RUN_DATE=${RUN_DATE} --env-file .env ${IMAGE}`,
        `cat data/out/${RUN_DATE}.csv`,
      ],
      text: '같은 이미지에 날짜만 바꿔 넣으면 어느 날이든 돌릴 수 있다.',
    },
    {
      title: '레지스트리에 올리기',
      commands: [`${D} tag ${IMAGE} ${PUSHED}`, `${D} push ${PUSHED}`],
      text: '플랫폼은 사내 레지스트리에서 버전 태그로 받아 간다. latest 는 어느 코드인지 알 수 없어 운영에서 쓰지 않는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '방문 수 야간 배치, 다음 주부터 컨테이너 플랫폼에서 돈다. 그런데 이미지가 1GB 넘는 데다 보안팀 지적까지 받았어. ~/visits-batch/README.md 보고 오늘 안에 정리해.',
        prompt: 'd-docker-batch',
      },
      {
        from: 'taesik',
        text: '`docker history` 로 층마다 크기를 보면 어디서 커졌는지 바로 보여요. 교육 때 본 Dockerfile 이랑 순서를 비교해 봐요.',
      },
    ],
    steps: {
      slim: [{ from: 'taesik', text: '많이 줄었네요! 이제 코드만 고쳐도 pip 가 다시 도는 문제. 순서를 봐요.' }],
      cache: [{ from: 'devil', text: '빌드 몇 초. 좋아. 이제 실제로 돌려 봐.' }],
      run: [{ from: 'taesik', text: '결과 맞네요. 마지막으로 사내 레지스트리에 버전 태그로 올려요.' }],
    },
    complete: [
      { from: 'devil', text: '1.4.0 올라간 것 확인했다. 보안팀에도 비밀번호 빠졌다고 전해 뒀어.' },
      {
        from: 'taesik',
        text: '작은 베이스, 캐시되는 순서, .dockerignore, 비밀값은 실행할 때, 버전 태그. 회사에서 이미지 리뷰할 때 보는 다섯 가지예요.',
      },
    ],
    prompts: {
      'd-docker-batch': [
        {
          text: '층마다 크기부터 보고 큰 것부터 줄이겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 비밀번호 건은 오늘 꼭.' }],
        },
        {
          text: '플랫폼 디스크를 늘리면 1GB 도 괜찮지 않을까요?',
          effects: { devil: -2 },
          reactions: [
            { from: 'devil', text: '서버 수십 대가 매일 받는 이미지다. 그리고 비밀번호는 크기 문제가 아니야.' },
          ],
        },
      ],
    },
  },
}
