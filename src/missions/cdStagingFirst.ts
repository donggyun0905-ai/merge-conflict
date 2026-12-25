import git from 'isomorphic-git'
import { parse } from 'yaml'
import { APP_HOSTS, putRelease, readDeploys } from '../ci/deploy'
import { readRuns } from '../ci/engine'
import { readChanges } from '../groupware/change'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 · CD (docs/GAPS_PLAN.md G-3d): commute-api's deploy workflow sends every push on a
 * release branch straight to 운영 after a test that only checks the config key exists. Release
 * 1.5.0 carries a DB port typo the test cannot see. Put 스테이징 first: deploy there, smoke-test it
 * with curl (G-1), and only then 운영. The smoke test stops the typo on 스테이징; fix it, get the
 * change request approved (G-2e, the production environment's rule), rerun, and check 운영's version.
 */

export const REPO = `${HOME}/commute-release`
export const BRANCH = 'release/1.5.0'
export const WORKFLOW_PATH = '.github/workflows/deploy.yml'
export const PROPS = 'config/application.properties'
export const OLD_VERSION = '1.4.2'
export const NEW_VERSION = '1.5.0'
export const GOOD_URL = 'jdbc:postgresql://db-01.dativus.internal:5432/commute'
export const BAD_URL = 'jdbc:postgresql://db-01.dativus.internal:5433/commute'
const STAGING = APP_HOSTS.staging
const PRODUCTION = APP_HOSTS.production

const DOJIN = { name: '마도진', email: 'dojin@dativus.example' }
const YUNA = { name: '최유나', email: 'yuna@dativus.example' }

const props = (url: string, pool: boolean) => `spring.application.name=commute-api
server.port=8080
spring.datasource.url=${url}
spring.datasource.username=commute
${pool ? 'spring.datasource.hikari.maximum-pool-size=20\nspring.datasource.hikari.connection-timeout=3000\n' : ''}`

export const PROD_JOB = `  production:
    name: 운영 배포
    needs: test`

export const WORKFLOW = `name: Deploy
on:
  push:
    branches: ['release/**']
jobs:
  test:
    name: 테스트
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 설정 파일 검사
        run: grep -q '^spring.datasource.url=' ${PROPS}
${PROD_JOB}
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - name: 운영에 배포
        run: deploy production
`

/** The walkthrough's version: staging, then a smoke test against it, then production. */
export const STAGED = `  staging:
    name: 스테이징 배포
    needs: test
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - name: 스테이징에 배포
        run: deploy staging
  smoke:
    name: 스모크 테스트
    needs: staging
    runs-on: ubuntu-latest
    steps:
      - name: 살아 있나 · 버전
        run: |
          curl -fsS https://${STAGING}/actuator/health
          curl -fsS https://${STAGING}/api/version
  production:
    name: 운영 배포
    needs: smoke`

interface Job {
  needs?: string | string[]
  environment?: string | { name?: string }
  steps?: { run?: string }[]
}

const envOf = (j: Job) => (typeof j.environment === 'string' ? j.environment : j.environment?.name)
const needsOf = (j: Job) => (j.needs === undefined ? [] : Array.isArray(j.needs) ? j.needs : [j.needs])
const runs = (j: Job) => (j.steps ?? []).map((s) => String(s.run ?? ''))
const smokes = (line: string) =>
  line.includes(STAGING) && /\bcurl\b/.test(line) && /(^|\s)(-[a-zA-Z]*f[a-zA-Z]*|--fail)\b/.test(line)

/** What is missing from a staging-first pipeline, or null. */
export function pipelineProblem(text: string): string | null {
  let jobs: Record<string, Job>
  try {
    jobs = ((parse(text) ?? {}) as { jobs?: Record<string, Job> }).jobs ?? {}
  } catch {
    return '워크플로 YAML 문법 오류예요.'
  }
  const ids = Object.keys(jobs)
  const above = (id: string, seen = new Set<string>()): Set<string> => {
    for (const n of needsOf(jobs[id] ?? {}))
      if (!seen.has(n)) {
        seen.add(n)
        above(n, seen)
      }
    return seen
  }
  const prod = ids.filter((id) => envOf(jobs[id]!) === 'production')
  const staging = ids.filter(
    (id) => envOf(jobs[id]!) === 'staging' && runs(jobs[id]!).some((r) => /\bdeploy\s+staging\b/.test(r)),
  )
  if (!staging.length) return '`environment: staging` 이고 `deploy staging` 을 하는 잡이 없어요.'
  if (!prod.length) return '`environment: production` 잡이 없어요.'
  // A smoke test: a curl -f at staging, after the staging deploy (a later step of that job, or a job that needs it).
  const smokeJobs = ids.filter((id) => {
    const lines = runs(jobs[id]!)
    if (staging.includes(id)) {
      const at = lines.findIndex((r) => /\bdeploy\s+staging\b/.test(r))
      return lines.slice(at).some((r) => r.split('\n').some(smokes))
    }
    return lines.some((r) => r.split('\n').some(smokes)) && staging.some((s) => above(id).has(s))
  })
  if (!smokeJobs.length) return `스테이징 배포 뒤에 \`curl -f https://${STAGING}/…\` 스모크 테스트가 없어요.`
  for (const p of prod)
    if (!smokeJobs.some((s) => above(p).has(s))) return '운영 배포 잡이 스모크 테스트를 기다리지 않아요 (`needs:`).'
  return null
}

async function commit(disk: Disk, files: Record<string, string>, message: string, who: typeof YUNA, iso: string) {
  for (const [path, text] of Object.entries(files)) {
    const full = `${REPO}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs: disk.fs, dir: REPO, filepath: path })
  }
  return git.commit({
    fs: disk.fs,
    dir: REPO,
    message,
    author: { ...who, timestamp: Math.floor(Date.parse(iso) / 1000), timezoneOffset: -540 },
  })
}

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

/** main at 1.4.2 (running on both servers), and release/1.5.0 with the port typo on top. */
async function seed(disk: Disk) {
  await disk.mkdirp(REPO)
  await git.init({ fs: disk.fs, dir: REPO, defaultBranch: 'main' })
  const old = await commit(
    disk,
    { VERSION: `${OLD_VERSION}\n`, [PROPS]: props(GOOD_URL, false), [WORKFLOW_PATH]: WORKFLOW },
    'release: 1.4.2',
    DOJIN,
    '2026-03-02T10:00:00+09:00',
  )
  await git.branch({ fs: disk.fs, dir: REPO, ref: BRANCH, checkout: true })
  await commit(disk, { VERSION: `${NEW_VERSION}\n` }, 'release: 1.5.0', YUNA, '2026-03-11T15:00:00+09:00')
  await commit(
    disk,
    { [PROPS]: props(BAD_URL, true) },
    'chore: DB 커넥션 풀 설정 정리',
    YUNA,
    '2026-03-11T15:20:00+09:00',
  )
  for (const env of ['staging', 'production'] as const)
    await putRelease(disk, {
      env,
      version: OLD_VERSION,
      sha: old,
      datasource: GOOD_URL,
      at: Date.parse('2026-03-02T11:00:00+09:00'),
    })
}

const brokeProduction = async (ws: Workspace) =>
  (await readDeploys(ws.disk)).history.some((r) => r.env === 'production' && !r.healthy)
const released = async (ws: Workspace, env: 'staging' | 'production', healthy: boolean) =>
  (await readDeploys(ws.disk)).history.some((r) => r.env === env && r.healthy === healthy && r.version === NEW_VERSION)

async function pipelineDone(ws: Workspace) {
  const now = await ws.disk.readText(`${REPO}/${WORKFLOW_PATH}`).catch(() => '')
  if (pipelineProblem(now) === null) return true
  for (const run of (await readRuns(ws.disk)).filter((r) => r.dir === REPO)) {
    try {
      const { blob } = await git.readBlob({ fs: ws.disk.fs, dir: REPO, oid: run.sha, filepath: WORKFLOW_PATH })
      if (pipelineProblem(new TextDecoder().decode(blob)) === null) return true
    } catch {
      // the run's commit has no workflow file
    }
  }
  return false
}

async function prepare(disk: Disk) {
  if (!(await disk.exists(`${REPO}/.git`))) await seed(disk)
}

export const cdStagingFirst: MissionDef = {
  id: 'cd-staging-first',
  title: '운영에 바로 나가는 배포를 스테이징 먼저로',
  summary:
    '맑은 출근길 API 배포 워크플로는 테스트만 지나면 바로 운영에 나간다. 스테이징 배포 → curl 스모크 테스트 → 운영 순서로 바꾸고, 1.5.0 의 설정 오타가 스테이징에서 걸리게 한 뒤, 고쳐서 변경 요청 승인을 받고 운영에 내보낸다.',
  rank: '시니어',
  skill: 'Git · CI',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-ci',
  names: [BRANCH, WORKFLOW_PATH],
  parSeconds: 900,
  parCommands: 14,

  async setup(disk) {
    await removeTree(disk, REPO)
    await disk.pfs.unlink('/var/lib/mc/deploy.json').catch(() => {})
    await seed(disk)
  },
  prepareWork: prepare,

  steps: [
    {
      id: 'pipeline',
      label: '워크플로를 스테이징 배포 → 스모크 테스트 → 운영 배포로',
      hint: `\`cd ~/commute-release\` → \`cat ${WORKFLOW_PATH}\`. 잡 셋: \`environment: staging\` 에서 \`deploy staging\`, 그 잡을 \`needs:\` 로 기다리는 스모크 테스트 (\`curl -fsS https://${STAGING}/actuator/health\`, -f 라야 503 에서 실패해요), 그리고 운영 잡은 \`needs: smoke\`.`,
      gui: `**코드** 앱에서 \`~/commute-release/${WORKFLOW_PATH}\` 를 열어 잡을 더해요.`,
      check: pipelineDone,
      stuck: async (ws) => {
        const now = await ws.disk.readText(`${REPO}/${WORKFLOW_PATH}`).catch(() => '')
        return now.includes('staging') ? pipelineProblem(now) : null
      },
    },
    {
      id: 'caught',
      label: `${BRANCH} 를 push 해서, 깨진 1.5.0 이 스테이징에서 멈추는 것 보기`,
      hint: `\`git commit -am "ci: 스테이징 먼저"\` → \`git push origin ${BRANCH}\` → \`gh run view 번호\`. 스모크 테스트가 빨갛고 운영 배포는 건너뜀이어야 해요. \`curl -s https://${STAGING}/actuator/health\` 로 왜 DOWN 인지.`,
      gui: '**소스 제어** 앱에서 커밋 · push, `Actions` 탭에서 잡 셋의 결과.',
      check: async (ws) => (await released(ws, 'staging', false)) && !(await brokeProduction(ws)),
      async stuck(ws) {
        if (await brokeProduction(ws))
          return '깨진 1.5.0 이 운영에 나갔어요. 스테이징 · 스모크 테스트를 넣기 전에 운영 잡이 돌았어요. 업무를 다시 시작해서 워크플로부터 고쳐요.'
        return null
      },
    },
    {
      id: 'fixed',
      label: '⟦설정 오타를 고쳐 다시 push¦왜 안 뜨는지 찾아 고쳐 다시 push⟧, 스테이징 스모크 테스트 통과',
      hint: `health 의 error 가 포트를 말해요. \`git log -p -1\` 로 마지막 커밋이 무엇을 바꿨는지 보고 \`${PROPS}\` 의 포트를 5432 로. 다시 commit · push.`,
      gui: `**코드** 앱에서 \`${PROPS}\` 를 고치고 커밋 · push.`,
      check: async (ws) => (await released(ws, 'staging', true)) && !(await brokeProduction(ws)),
    },
    {
      id: 'change',
      label: '운영 배포 변경 요청 승인 받기 (gw change request)',
      hint: "운영 잡은 보호 규칙에 막혀요 (`gh run view 번호 --log-failed`). `gw change request --what '맑은 출근길 API 1.5.0 운영 배포' --impact '…' --rollback '이전 버전 1.4.2 로 롤백'`.",
      gui: '**그룹웨어** 앱 `배포 승인` 탭에서 변경 요청서.',
      check: async (ws) => (await readChanges(ws.disk)).requests.some((r) => r.status === 'approved'),
    },
    {
      id: 'production',
      label: '같은 실행을 다시 돌려 운영 배포',
      hint: '`gh run rerun 번호` (막혔던 실행). 고친 커밋 그대로 스테이징 → 스모크 → 운영.',
      gui: '**소스 제어** 앱 `Actions` 탭에서 다시 실행, 또는 터미널 `gh run rerun 번호`.',
      check: async (ws) => (await released(ws, 'production', true)) && !(await brokeProduction(ws)),
    },
    {
      id: 'verify',
      label: '운영 버전을 curl 로 확인',
      hint: `\`curl -s https://${PRODUCTION}/api/version\` 이 ${NEW_VERSION} 이고 \`/actuator/health\` 가 UP.`,
      gui: `터미널 앱에서 \`curl -s https://${PRODUCTION}/api/version\`.`,
      check: async (ws) => ranCommand(ws, ['shell'], new RegExp(`curl\\b.*${PRODUCTION.replace(/\./g, '\\.')}`)),
    },
  ],

  solution: [
    {
      title: '지금 배포가 어떻게 되나',
      commands: [
        'cd ~/commute-release',
        'git log --oneline -3',
        `cat ${WORKFLOW_PATH}`,
        `curl -s https://${PRODUCTION}/api/version`,
      ],
      text: '테스트는 설정 키가 있는지만 본다. 통과하면 바로 운영이다. 1.5.0 의 마지막 커밋이 DB 설정을 건드렸다.',
    },
    {
      title: '스테이징 → 스모크 → 운영',
      commands: [`cat ${WORKFLOW_PATH}`],
      edit: { file: `${REPO}/${WORKFLOW_PATH}`, find: PROD_JOB, replace: STAGED },
      text: '운영 잡이 스모크 테스트를 needs 로 기다린다. curl -f 는 503 이면 종료 코드 22 로 단계를 실패시킨다.',
    },
    {
      title: 'push: 스테이징에서 걸린다',
      commands: [
        'git commit -am "ci: 스테이징 → 스모크 테스트 → 운영"',
        `git push origin ${BRANCH}`,
        'gh run view 1',
        `curl -s https://${STAGING}/actuator/health`,
      ],
      text: '스테이징 health 가 DOWN (5433 refused). 운영 잡은 건너뛰었다. 운영은 아직 1.4.2 다.',
    },
    {
      title: '오타 고치기',
      commands: ['git log -p -1'],
      edit: { file: `${REPO}/${PROPS}`, find: BAD_URL, replace: GOOD_URL },
      text: '커넥션 풀을 정리하다 포트를 5433 으로 잘못 썼다.',
    },
    {
      title: '다시 push: 스모크 통과, 운영은 승인 대기',
      commands: ['git commit -am "fix: DB 포트 5432"', `git push origin ${BRANCH}`, 'gh run view 2 --log-failed'],
      text: '운영 환경의 보호 규칙: 오늘 승인된 변경 요청이 있어야 한다. (실행 번호는 gh run list 에서 확인)',
    },
    {
      title: '변경 요청 · 다시 실행 · 확인',
      commands: [
        "gw change request --what '맑은 출근길 API 1.5.0 운영 배포' --impact '맑은 출근길 API 전체, 배포 중 1분 이내 재시작' --rollback '이전 버전 1.4.2 로 롤백 재배포'",
        'gh run rerun 2',
        `curl -s https://${PRODUCTION}/api/version`,
        `curl -s https://${PRODUCTION}/actuator/health`,
      ],
      text: '스테이징에서 본 그 커밋이 운영에 나갔다. 운영에 먼저 나갔다면 출근 시간에 API 가 통째로 500 이었다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '맑은 출근길 1.5.0 오늘 나간다. 그런데 배포 워크플로가 테스트만 지나면 바로 운영이다. 지난달에 그렇게 한 번 터졌지. 스테이징 먼저로 바꿔. ~/commute-release',
      },
      {
        from: 'angel',
        text: `최유나 님 말로는 스테이징 서버 (https://${STAGING}) 는 운영과 같은 설정으로 떠 있대요. curl 로 /actuator/health 를 찔러 보는 게 스모크 테스트예요!`,
      },
    ],
    steps: {
      pipeline: [{ from: 'angel', text: '이제 push 해 봐요. 운영 잡은 스모크 테스트가 통과해야만 돌아요.' }],
      caught: [{ from: 'devil', text: '봐라. 운영에 나갔으면 출근 시간에 다 죽었다. 왜 DOWN 인지 찾아.' }],
      fixed: [{ from: 'angel', text: '스테이징은 초록! 운영 잡은 변경 요청 승인을 기다려요.' }],
      change: [{ from: 'angel', text: '승인됐어요. 막혔던 실행을 다시 돌리면 돼요.' }],
      production: [{ from: 'devil', text: '나갔으면 눈으로 확인해. 배포는 확인까지가 배포다.' }],
    },
    complete: [
      { from: 'devil', text: '스테이징에서 걸린 건 사고가 아니다. 운영에서 걸리면 사고지. 잘했다.' },
      { from: 'angel', text: '스테이징 → 스모크 → 승인 → 운영. 이 순서면 밤에 덜 불려 가요!' },
    ],
  },
}
