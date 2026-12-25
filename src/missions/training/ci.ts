import git from 'isomorphic-git'
import { forgetRuns, readRuns } from '../../ci/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · CI (docs/GAPS_PLAN.md G-3b, 주니어, before the first job whose fix goes through review),
 * taught by 최유나: a small practice repository `~/ci-practice` (not commute-app, so the work history
 * stays clean) with a workflow that checks a settings file. Push a branch a colleague broke and see it
 * go red, read the failed step's log, fix it and push again (green), then add a lint job of your own.
 * Judged by the CI runs (ci/engine.ts) and the command log, so the terminal and the Git app's Actions
 * tab both count.
 */
export const CI_REPO = `${HOME}/ci-practice`
export const CI_WORKFLOW = '.github/workflows/ci.yml'
export const RED_BRANCH = 'practice/ci-red'
const SETTINGS = 'config/dust-grade.properties'

const YUNA = { name: '최유나', email: 'yuna@dativus.example' }
const SEOJUN = { name: '이서준', email: 'seojun@dativus.example' }

const README = `# ci-practice

CI 연습용 저장소. push 하면 .github/workflows/ci.yml 이 돌아요.
- config/dust-grade.properties : 미세먼지 등급 경계 (환경부 기준)
- main 에는 직접 push 하지 않아요
`

export const settings = (normal: number) => `# PM10 등급 경계 (㎍/㎥)
grade.good.max=30
grade.normal.max=${normal}
grade.bad.max=150
`

export const WORKFLOW = `name: CI
on:
  push:
    branches: ['**']
jobs:
  test:
    name: 등급 경계 검사
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 환경부 기준과 같은지
        run: |
          grep '^grade.good.max=30$' ${SETTINGS}
          grep '^grade.normal.max=80$' ${SETTINGS}
          grep '^grade.bad.max=150$' ${SETTINGS}
`

/** The lint job the player adds (the walkthrough's version): no empty values in the settings file. */
export const LINT_JOB = `  lint:
    name: 린트
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 빈 값 금지
        run: |
          grep -n '=$' ${SETTINGS} && exit 1
          echo 빈 값 없음
`

async function commit(disk: Disk, files: Record<string, string>, message: string, author: typeof YUNA, iso: string) {
  const { fs } = disk
  for (const [path, text] of Object.entries(files)) {
    const full = `${CI_REPO}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs, dir: CI_REPO, filepath: path })
  }
  await git.commit({
    fs,
    dir: CI_REPO,
    message,
    author: { ...author, timestamp: Math.floor(Date.parse(iso) / 1000), timezoneOffset: -540 },
  })
}

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

/** main (README, settings, workflow) and 이서준's branch that moves the 보통 boundary to 75. */
export async function seedCiPractice(disk: Disk) {
  const { fs } = disk
  await disk.mkdirp(CI_REPO)
  await git.init({ fs, dir: CI_REPO, defaultBranch: 'main' })
  await commit(
    disk,
    { 'README.md': README, [SETTINGS]: settings(80), [CI_WORKFLOW]: WORKFLOW },
    'ci: 등급 경계 검사 워크플로',
    YUNA,
    '2026-02-20T10:00:00+09:00',
  )
  await git.branch({ fs, dir: CI_REPO, ref: RED_BRANCH, checkout: true })
  await commit(disk, { [SETTINGS]: settings(75) }, 'feat: 보통 기준을 75로', SEOJUN, '2026-02-26T17:40:00+09:00')
  await git.checkout({ fs, dir: CI_REPO, ref: 'main' })
  await forgetRuns(disk, CI_REPO)
}

const runsHere = async (ws: Workspace) => (await readRuns(ws.disk)).filter((r) => r.dir === CI_REPO)
const wentRed = async (ws: Workspace) => (await runsHere(ws)).some((r) => r.status === 'failure')
const readLog = async (ws: Workspace) => ranCommand(ws, ['shell'], /gh run view\b.*--log/)
/** Green after a red one. */
async function wentGreen(ws: Workspace) {
  const runs = await runsHere(ws)
  const red = runs.findIndex((r) => r.status === 'failure')
  return red >= 0 && runs.slice(red + 1).some((r) => r.status === 'success')
}
const linted = async (ws: Workspace) =>
  (await runsHere(ws)).some((r) => r.status === 'success' && r.jobs.some((j) => /lint|린트/i.test(`${j.id} ${j.name}`)))

export const ciTraining: MissionDef = {
  id: 'edu-ci-basics',
  title: '기초 교육: CI (push 하면 도는 검사)',
  summary:
    '연습 저장소 ~/ci-practice 에서 워크플로 파일을 읽고, 동료가 깨뜨린 브랜치를 push 해 CI 가 빨간불이 되는 것을 본 뒤, 실패 로그를 읽고 고쳐서 초록불을 만들고, 린트 잡을 하나 더한다.',
  rank: '주니어',
  skill: 'Git · CI',
  service: '기초 교육',
  from: 'angel',
  chapter: 'collab-ci',
  names: [RED_BRANCH, CI_WORKFLOW],
  parSeconds: 420,
  parCommands: 10,

  async setup(disk) {
    await removeTree(disk, CI_REPO)
    await seedCiPractice(disk)
  },
  async prepareWork(disk) {
    if (!(await disk.exists(`${CI_REPO}/.git`))) await seedCiPractice(disk)
  },

  steps: [
    {
      id: 'read',
      label: '워크플로 파일 .github/workflows/ci.yml 읽기',
      hint: '`cd ~/ci-practice` 다음 `cat .github/workflows/ci.yml`. on 은 언제 도는지, jobs 아래 steps 의 run 줄이 서버에서 실행돼요.',
      gui: '**코드** 앱의 파일 칸에 `~/ci-practice/.github/workflows/ci.yml` 을 써서 열어 봐요.',
      check: async (ws) =>
        ranCommand(ws, ['shell'], /ci\.yml/) || !!ws.openFilePath?.endsWith(`${CI_REPO}/${CI_WORKFLOW}`),
    },
    {
      id: 'red',
      label: `${RED_BRANCH} 브랜치를 push 해서 CI 실패 보기`,
      hint: `\`git switch ${RED_BRANCH}\` 다음 \`git push origin ${RED_BRANCH}\`. push 하면 remote: CI ... 실패 가 떠요.`,
      gui: `**소스 제어** 앱 \`저장소\` 탭에서 \`~/ci-practice\` 를 열고, \`브랜치\` 탭에서 \`${RED_BRANCH}\` 의 \`이동\` → \`push\`. 그다음 \`Actions\` 탭을 봐요.`,
      check: wentRed,
    },
    {
      id: 'log',
      label: '실패한 단계의 로그 읽기',
      hint: '`gh run view --log-failed` (번호를 빼면 가장 최근 실행). 어느 줄에서 멈췄는지 봐요.',
      gui: '**소스 제어** 앱 `Actions` 탭에서 빨간 실행을 고르면 실패한 단계의 로그가 펼쳐져요.',
      check: readLog,
    },
    {
      id: 'fix',
      label: '고쳐서 다시 push, 초록불 만들기',
      hint: `실패한 grep 은 \`grade.normal.max=80\` 을 찾았어요. \`code ${SETTINGS}\` 로 75 를 80 으로 고치고 \`git commit -am "fix: 보통 기준을 환경부 기준 80으로"\`, \`git push origin ${RED_BRANCH}\`.`,
      gui: `**코드** 앱에서 \`~/ci-practice/${SETTINGS}\` 를 열어 75 를 80 으로 고치고 저장 → **소스 제어** 앱 \`변경 사항\` 탭에서 \`올리기\`, 메시지를 쓰고 커밋 → \`브랜치\` 탭에서 \`push\`.`,
      check: wentGreen,
      stuck: async (ws) =>
        (await wentRed(ws)) && !(await readLog(ws))
          ? '고치기 전에 실패 로그부터 봐요. `gh run view --log-failed`.'
          : null,
    },
    {
      id: 'lint',
      label: '워크플로에 린트 잡 (lint) 을 더하고 통과시키기',
      hint: `\`code ${CI_WORKFLOW}\` 로 jobs 아래에 \`lint:\` 잡을 하나 더해요. 예) 빈 값이 있으면 실패: \`grep -n '=$' ${SETTINGS} && exit 1\`. 커밋하고 push 하면 두 잡이 같이 돌아요.`,
      gui: `**코드** 앱에서 \`~/ci-practice/${CI_WORKFLOW}\` 를 열어 \`lint:\` 잡을 더하고 저장 → **소스 제어** 앱에서 같은 순서로 커밋, \`push\`. \`Actions\` 탭에 잡이 두 개 보이면 돼요.`,
      check: linted,
    },
  ],

  solution: [
    {
      title: '워크플로 읽기',
      commands: ['cd ~/ci-practice', `cat ${CI_WORKFLOW}`],
      text: 'CI 는 push 할 때마다 같은 검사를 서버에서 다시 돌리는 것이다. on 은 언제, jobs 는 무엇을. run 의 한 줄이라도 실패 (종료 코드가 0 이 아님) 하면 그 단계에서 멈추고 실행은 실패가 된다.',
    },
    {
      title: '빨간불 보기',
      commands: [`git switch ${RED_BRANCH}`, `git log --oneline -2`, `git push origin ${RED_BRANCH}`, 'gh run list'],
      text: '내 PC 에서 괜찮아 보여도 기준과 다르면 CI 가 막는다. 사람이 리뷰하기 전에 기계가 먼저 본다.',
    },
    {
      title: '실패 로그 읽기 · 고치기',
      commands: ['gh run view --log-failed'],
      edit: { file: `${CI_REPO}/${SETTINGS}`, find: 'grade.normal.max=75', replace: 'grade.normal.max=80' },
      text: '--log-failed 는 실패한 단계의 로그만 보여 준다. 마지막 줄 "exit code 1" 바로 위가 범인이다. 여기서는 보통 기준 80 을 찾는 grep 이 실패했다.',
    },
    {
      title: '다시 push',
      commands: ['git commit -am "fix: 보통 기준을 환경부 기준 80으로"', `git push origin ${RED_BRANCH}`],
      edit: {
        file: `${CI_REPO}/${CI_WORKFLOW}`,
        find: `          grep '^grade.bad.max=150$' ${SETTINGS}\n`,
        replace: `          grep '^grade.bad.max=150$' ${SETTINGS}\n${LINT_JOB}`,
      },
      text: '고친 커밋을 같은 브랜치에 올리면 CI 가 다시 돈다. 초록불이 되어야 리뷰를 부탁한다.',
    },
    {
      title: '린트 잡 더하기',
      commands: ['git commit -am "ci: 린트 잡 추가"', `git push origin ${RED_BRANCH}`, 'gh run view'],
      text: '잡은 서로 따로 돈다 (needs 를 쓰면 순서를 정할 수 있다). 형식 · 빈 값 같은 검사를 린트로 두면 사람은 리뷰에서 내용만 보면 된다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '주니어부터는 고친 코드가 리뷰로 올라가요. 그 전에 CI 교육이 있어요. {{yuna}} 님이 연습 저장소를 만들어 뒀대요!',
      },
      {
        from: 'yuna',
        text: '최유나입니다. ~/ci-practice 를 만들어 뒀습니다. push 하면 .github/workflows/ci.yml 이 돕니다. 먼저 그 파일을 읽으세요.',
      },
    ],
    steps: {
      read: [
        {
          from: 'yuna',
          text: `run 줄이 세 개. 하나라도 실패하면 빨간불입니다. 서준 씨가 올린 ${RED_BRANCH} 를 push 해 보세요.`,
        },
      ],
      red: [{ from: 'yuna', text: '빨간불. 추측하지 말고 로그부터. gh run view --log-failed.' }],
      log: [{ from: 'yuna', text: '어느 grep 에서 멈췄는지 보였을 겁니다. 고쳐서 같은 브랜치에 다시 올리세요.' }],
      fix: [
        {
          from: 'yuna',
          text: '초록불. 마지막으로 검사를 하나 직접 더해 보세요. 잡 이름에 lint. 빈 값이 있으면 실패하게.',
        },
      ],
    },
    complete: [
      {
        from: 'yuna',
        text: 'CI 기초 끝입니다. push, 빨간불, 로그, 수정, 초록불. 이 순서는 회사 어디서나 같습니다. 리뷰는 초록불부터 부탁하세요.',
      },
    ],
  },
}
