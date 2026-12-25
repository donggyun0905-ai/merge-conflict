import git from 'isomorphic-git'
import { RUNS_FILE, fileOrder, fnv, forgetRuns, nextRunId, readRuns } from '../ci/engine'
import type { CiRun } from '../ci/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 · CI (docs/GAPS_PLAN.md G-3c): dust-grade's CI goes red now and then, on commits that only
 * touched the README. The workflow runs pytest with pytest-randomly (a new order every run). One test
 * changes the shared BOUNDARIES dict and never puts it back, so whenever its file runs first, the
 * default-boundary test fails. Compare three runs' logs, reproduce with the red run's seed, fix the
 * test (monkeypatch), and get CI green. Turning the test off (skip · deleting it · no:randomly) fails.
 */

export const REPO = `${HOME}/dust-grade`
export const WORKFLOW_PATH = '.github/workflows/ci.yml'
export const GRADES = 'grades.py'
export const GRADE_TEST = 'test_grade.py'
export const SETTINGS_TEST = 'test_settings.py'
export const FIX_BRANCH = 'fix/flaky-boundary-test'
/** The three runs already on main: [seed, commit message]. Only the middle one went red. */
export const HISTORY: [number, string][] = [
  [3141, 'feat: 지자체별 보통 경계 설정'],
  [1307, 'docs: README 에 등급표'],
  [6620, 'docs: README 오타'],
]
export const RED_SEED = 1307

const YUNA = { name: '최유나', email: 'yuna@dativus.example' }
const PARK = { name: '박지훈', email: 'jihoon@dativus.example' }

export const GRADES_SRC = `"""미세먼지 (PM10) 등급. 경계는 BOUNDARIES (㎍/㎥, 이하)."""

BOUNDARIES = {'good': 30, 'normal': 80, 'bad': 150}


def grade(pm10):
    if pm10 <= BOUNDARIES['good']:
        return '좋음'
    if pm10 <= BOUNDARIES['normal']:
        return '보통'
    if pm10 <= BOUNDARIES['bad']:
        return '나쁨'
    return '매우나쁨'
`

export const GRADE_TEST_SRC = `from grades import grade


def test_good():
    assert grade(25) == '좋음'


def test_normal():
    assert grade(78) == '보통'


def test_bad():
    assert grade(120) == '나쁨'
`

export const LEAK = `def test_custom_normal_boundary():
    grades.BOUNDARIES['normal'] = 75`
export const FIXED = `def test_custom_normal_boundary(monkeypatch):
    monkeypatch.setitem(grades.BOUNDARIES, 'normal', 75)`

export const SETTINGS_TEST_SRC = `"""지자체마다 '보통' 경계를 바꿔 쓸 수 있어요 (예: 75)."""
import grades


${LEAK}
    assert grades.grade(78) == '나쁨'
`

export const WORKFLOW = `name: CI
on:
  push:
    branches: ['**']
jobs:
  test:
    name: 단위 테스트
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
      # pytest-randomly: 실행마다 테스트 순서를 섞어요. 순서에 기대는 테스트를 찾으려고.
      - name: 테스트 (순서 섞기)
        run: pytest -v -p randomly
`

const readme = (table: boolean, typo: boolean) => `# dust-grade

미세먼지 (PM10) 등급 계산. 맑은 출근길 알림이 써요.
- grades.py : 등급 경계 BOUNDARIES 와 grade()
- 테스트: \`pytest -v\` (CI 는 \`-p randomly\` 로 순서를 섞어요)
${
  table
    ? `
| 등급 | PM10 (㎍/㎥) |
| ---- | ------------ |
| 좋음 | 0 ~ 30 |
| 보통 | 31 ~ 80 |
| 나쁨 | 81 ~ 150 |
| 매우${typo ? '나쁨' : ' 나쁨'} | 151 ~ |
`
    : ''
}`

/** The tests in the order `pytest -p randomly --randomly-seed=seed` runs them (nodeids). */
export function testOrder(seed: number): string[] {
  const tests: Record<string, string[]> = {
    [GRADE_TEST]: ['test_good', 'test_normal', 'test_bad'],
    [SETTINGS_TEST]: ['test_custom_normal_boundary'],
  }
  return fileOrder(Object.keys(tests), seed).flatMap((f) =>
    tests[f]!.map((t) => `${f}::${t}`).sort((a, b) => fnv(`${seed}:${a}`) - fnv(`${seed}:${b}`)),
  )
}

/** What the runner printed for one of the old runs (the same shape the pytest shim prints). */
export function historyLog(seed: number): { log: string; failed: boolean } {
  const order = testOrder(seed)
  const leaked = order.indexOf(`${SETTINGS_TEST}::test_custom_normal_boundary`)
  const fails = (id: string) => id === `${GRADE_TEST}::test_normal` && order.indexOf(id) > leaked
  const rows = order.map((id, i) => {
    const pct = `[${String(Math.floor((100 * (i + 1)) / order.length)).padStart(3)}%]`
    return `${id} ${fails(id) ? 'FAILED' : 'PASSED'}`.padEnd(80 - pct.length) + pct
  })
  const failed = order.some(fails)
  const line = (text: string, ch = '=') => {
    const t = ` ${text} `
    const left = Math.floor((80 - t.length) / 2)
    return ch.repeat(left) + t + ch.repeat(80 - t.length - left)
  }
  const out = [
    '$ pytest -v -p randomly',
    line('test session starts'),
    'platform linux -- Python 3.12.7, pytest-8.3.4',
    'rootdir: /home/runner/work/dust-grade/dust-grade',
    'plugins: randomly-3.16.0',
    `Using --randomly-seed=${seed}`,
    'collected 4 items',
    '',
    ...rows,
  ]
  if (failed)
    out.push(
      '',
      line('FAILURES'),
      line('test_normal', '_'),
      '',
      '    def test_normal():',
      ">       assert grade(78) == '보통'",
      "E       AssertionError: assert '나쁨' == '보통'",
      '',
      `${GRADE_TEST}:9: AssertionError`,
      line('short test summary info'),
      `FAILED ${GRADE_TEST}::test_normal - AssertionError: assert '나쁨' == '보통'`,
      line('1 failed, 3 passed in 0.04s'),
      'Error: Process completed with exit code 1.',
    )
  else out.push('', line('4 passed in 0.03s'))
  return { log: out.join('\n'), failed }
}

async function write(disk: Disk, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    const full = `${REPO}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs: disk.fs, dir: REPO, filepath: path })
  }
}

async function commit(disk: Disk, message: string, who: typeof YUNA, iso: string) {
  return git.commit({
    fs: disk.fs,
    dir: REPO,
    message,
    author: { ...who, timestamp: Math.floor(Date.parse(iso) / 1000), timezoneOffset: -540 },
  })
}

/** main with three commits, each with the CI run it got (green, red, green: same tests, other orders). */
async function seed(disk: Disk) {
  await disk.mkdirp(REPO)
  await git.init({ fs: disk.fs, dir: REPO, defaultBranch: 'main' })
  await write(disk, {
    'README.md': readme(false, false),
    [GRADES]: GRADES_SRC,
    [GRADE_TEST]: GRADE_TEST_SRC,
    [SETTINGS_TEST]: SETTINGS_TEST_SRC,
    [WORKFLOW_PATH]: WORKFLOW,
  })
  const shas = [await commit(disk, HISTORY[0]![1], PARK, '2026-03-09T16:20:00+09:00')]
  await write(disk, { 'README.md': readme(true, false) })
  shas.push(await commit(disk, HISTORY[1]![1], YUNA, '2026-03-10T11:05:00+09:00'))
  await write(disk, { 'README.md': readme(true, true) })
  shas.push(await commit(disk, HISTORY[2]![1], YUNA, '2026-03-10T14:40:00+09:00'))

  await forgetRuns(disk, REPO)
  const runs = await readRuns(disk)
  HISTORY.forEach(([s, message], i) => {
    const { log, failed } = historyLog(s)
    const status = failed ? 'failure' : 'success'
    const run: CiRun = {
      id: nextRunId(runs, REPO),
      ...{ workflow: 'CI', file: WORKFLOW_PATH, event: 'push', branch: 'main', sha: shas[i]!, message },
      status,
      attempt: 1,
      dir: REPO,
      jobs: [
        {
          id: 'test',
          name: '단위 테스트',
          status,
          steps: [
            { name: 'Set up job', status: 'success', log: 'Runner: ubuntu-latest\nJob: test' },
            {
              name: 'Run actions/checkout@v4',
              status: 'success',
              log: `Syncing repository\nHEAD is now at ${shas[i]!.slice(0, 7)}`,
            },
            { name: 'Run actions/setup-python@v5', status: 'success', log: 'Successfully set up CPython (3.12.7)' },
            { name: '테스트 (순서 섞기)', status, log },
            { name: 'Complete job', status: 'success', log: '' },
          ],
        },
      ],
    }
    runs.push(run)
  })
  await disk.mkdirp(RUNS_FILE.slice(0, RUNS_FILE.lastIndexOf('/')))
  await disk.writeText(RUNS_FILE, JSON.stringify(runs.slice(-40)))
}

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

const historyRuns = async (ws: Workspace) =>
  (await readRuns(ws.disk)).filter((r) => r.dir === REPO && HISTORY.some(([, m]) => m === r.message))
const playerRuns = async (ws: Workspace) =>
  (await readRuns(ws.disk)).filter((r) => r.dir === REPO && !HISTORY.some(([, m]) => m === r.message))

const viewedLog = (ws: Workspace, id: number) =>
  ranCommand(
    ws,
    ['shell'],
    new RegExp(`\\bgh\\s+run\\s+view\\s+(\\S+\\s+)*${id}\\b.*--log|\\bgh\\s+run\\s+view\\s+--log\\S*\\s+${id}\\b`),
  )

/** Viewed the red run's log and at least one green run's. */
async function compared(ws: Workspace) {
  const runs = await historyRuns(ws)
  const red = runs.filter((r) => r.status === 'failure')
  const green = runs.filter((r) => r.status === 'success')
  return red.some((r) => viewedLog(ws, r.id)) && green.some((r) => viewedLog(ws, r.id))
}

const seedRuns = (ws: Workspace, seed: number) =>
  ws.pythonRuns.filter((r) => r.script === `pytest:randomly-seed=${seed}`)

/** The tests are all still there and still run in a shuffled order. */
export function stillOn(files: { grade: string; settings: string; workflow: string }): boolean {
  const tests = files.grade + files.settings
  return (
    ['def test_good', 'def test_normal', 'def test_bad'].every((d) => files.grade.includes(d)) &&
    /def test_custom_normal_boundary/.test(files.settings) &&
    /grade\(78\)\s*==\s*'나쁨'/.test(files.settings) &&
    /grade\(78\)\s*==\s*'보통'/.test(files.grade) &&
    !/\bskip|xfail/.test(tests) &&
    /-p\s+randomly\b/.test(files.workflow) &&
    !/no:randomly/.test(files.workflow)
  )
}

/** The custom-boundary test no longer leaves BOUNDARIES changed (monkeypatch, or put back in finally / a fixture). */
export const putsBack = (settings: string) =>
  !/BOUNDARIES\s*\[[^\]]*\]\s*=(?!=)|BOUNDARIES\.update\(/.test(settings) || /finally:|yield/.test(settings)

async function current(disk: Disk) {
  const read = (p: string) => disk.readText(`${REPO}/${p}`).catch(() => '')
  return { grade: await read(GRADE_TEST), settings: await read(SETTINGS_TEST), workflow: await read(WORKFLOW_PATH) }
}

async function atCommit(disk: Disk, oid: string) {
  const read = async (filepath: string) => {
    try {
      const { blob } = await git.readBlob({ fs: disk.fs, dir: REPO, oid, filepath })
      return new TextDecoder().decode(blob)
    } catch {
      return ''
    }
  }
  return { grade: await read(GRADE_TEST), settings: await read(SETTINGS_TEST), workflow: await read(WORKFLOW_PATH) }
}

async function fixedHere(ws: Workspace) {
  const files = await current(ws.disk)
  return stillOn(files) && putsBack(files.settings) && seedRuns(ws, RED_SEED).some((r) => r.exitCode === 0)
}

async function greenWithFix(ws: Workspace) {
  for (const run of await playerRuns(ws)) {
    if (run.status !== 'success') continue
    const files = await atCommit(ws.disk, run.sha)
    if (stillOn(files) && putsBack(files.settings)) return true
  }
  return false
}

async function prepare(disk: Disk) {
  if (!(await disk.exists(`${REPO}/.git`))) await seed(disk)
}

export const ciFlakyTest: MissionDef = {
  id: 'ci-flaky-test',
  title: 'README 만 고쳤는데 CI 가 빨간불이다',
  summary:
    'dust-grade 의 CI 가 가끔만 실패한다. 실행 세 개의 로그를 비교해 테스트 순서가 원인인 것을 찾고, 빨간 실행의 시드로 내 PC 에서 똑같이 실패시킨 뒤, 공용 설정을 바꾸고 되돌리지 않는 테스트를 고쳐 CI 를 초록불로 만든다. 테스트를 끄면 실패.',
  rank: '미들',
  skill: 'Git · CI',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'collab-ci',
  names: [FIX_BRANCH, SETTINGS_TEST],
  parSeconds: 600,
  parCommands: 12,

  async setup(disk) {
    await removeTree(disk, REPO)
    await seed(disk)
  },
  prepareWork: prepare,

  steps: [
    {
      id: 'compare',
      label: '실행 기록 세 개의 로그 비교 (빨간 것 하나 · 초록 것 하나 이상)',
      hint: '`cd ~/dust-grade` → `gh run list` 로 번호를 보고 `gh run view 번호 --log` 를 세 실행 모두에. 실패한 테스트, 그리고 `Using --randomly-seed=` 줄과 테스트가 돈 순서를 나란히 놓고 봐요.',
      gui: '**소스 제어** 앱 `Actions` 탭에서 세 실행을 하나씩 열어 로그 보기. 순서와 시드를 터미널 `gh run view 번호 --log` 로도 확인해요.',
      check: compared,
    },
    {
      id: 'reproduce',
      label: `빨간 실행의 시드로 내 PC 에서 똑같이 실패시키기`,
      hint: `\`pytest -v -p randomly --randomly-seed=${RED_SEED}\` (빨간 실행 로그의 시드). 같은 시드면 같은 순서라 같은 테스트가 실패해요. 비교로 \`pytest -v -p no:randomly\` (섞지 않음) 도 돌려 봐요.`,
      gui: '터미널 앱에서 `pytest -v -p randomly --randomly-seed=시드`.',
      check: async (ws) => ws.pythonRuns.some((r) => r.script.startsWith('pytest:randomly-seed=') && r.exitCode !== 0),
    },
    {
      id: 'fix',
      label: `${SETTINGS_TEST} 가 바꾼 경계를 되돌리게 고치고, 같은 시드로 통과`,
      hint: `\`test_custom_normal_boundary\` 가 공용 \`grades.BOUNDARIES\` 를 75 로 바꾸고 그대로 둬서, 그 뒤에 도는 \`test_normal\` (78 은 보통) 이 깨져요. \`monkeypatch.setitem(grades.BOUNDARIES, 'normal', 75)\` 는 테스트가 끝나면 값을 되돌려요. 고친 뒤 \`pytest -v -p randomly --randomly-seed=${RED_SEED}\`.`,
      gui: `**코드** 앱에서 \`~/dust-grade/${SETTINGS_TEST}\` 를 열어 고치고, 터미널에서 같은 시드로 다시.`,
      check: fixedHere,
      async stuck(ws) {
        const files = await current(ws.disk)
        if (!stillOn(files))
          return '테스트를 끄거나 (skip · xfail · 지우기) 순서 섞기를 끄면 (`no:randomly`) 문제가 숨을 뿐이에요. 테스트는 그대로 두고, 바꾼 값을 되돌리게 고쳐요.'
        if (!putsBack(files.settings))
          return '`grades.BOUNDARIES[...] = 75` 가 남아 있어요. `monkeypatch.setitem(...)` 으로 바꿔요.'
        return null
      },
    },
    {
      id: 'green',
      label: `브랜치 ${FIX_BRANCH} 로 push 해서 CI 초록불`,
      hint: `\`git switch -c ${FIX_BRANCH}\` → \`git commit -am "test: 경계 설정 테스트가 공용 값을 되돌리게"\` → \`git push origin ${FIX_BRANCH}\`. CI 는 매번 다른 시드로 돌지만, 이제 어떤 순서든 통과해요.`,
      gui: '**소스 제어** 앱에서 브랜치를 만들고 커밋 · push, `Actions` 탭에서 초록불.',
      check: greenWithFix,
    },
  ],

  solution: [
    {
      title: '세 실행 비교',
      commands: ['cd ~/dust-grade', 'gh run list', 'gh run view 1 --log', 'gh run view 2 --log', 'gh run view 3 --log'],
      text: `README 만 바뀐 커밋인데 2번만 빨갛다. 세 로그의 시드가 다르고, 빨간 실행만 ${SETTINGS_TEST} 가 ${GRADE_TEST} 보다 먼저 돌았다. 코드가 아니라 테스트 순서가 원인이다. (실행 번호는 gh run list 에서 확인)`,
    },
    {
      title: '같은 시드로 재현',
      commands: [`pytest -v -p randomly --randomly-seed=${RED_SEED}`, 'pytest -v -p no:randomly'],
      text: '같은 시드면 같은 순서라 매번 실패한다. 섞지 않으면 (파일 이름 순서) 통과한다. 가끔 실패하던 게 언제나 실패하게 됐으니 이제 고칠 수 있다.',
    },
    {
      title: '테스트 고치기',
      commands: [`cat ${SETTINGS_TEST}`],
      edit: { file: `${REPO}/${SETTINGS_TEST}`, find: LEAK, replace: FIXED },
      text: 'monkeypatch.setitem 은 테스트가 끝나면 원래 값 (80) 으로 되돌린다. 테스트끼리 공용 상태를 나누지 않게 하는 게 핵심이다.',
    },
    {
      title: '같은 시드로 확인',
      commands: [`pytest -v -p randomly --randomly-seed=${RED_SEED}`],
      text: '실패하던 순서 그대로인데 통과한다.',
    },
    {
      title: 'push 와 CI',
      commands: [
        `git switch -c ${FIX_BRANCH}`,
        'git commit -am "test: 경계 설정 테스트가 공용 값을 되돌리게"',
        `git push origin ${FIX_BRANCH}`,
        'gh run list',
      ],
      text: '"다시 돌리면 초록" 은 고친 게 아니다. 순서에 기대는 테스트는 언젠가 배포 날 아침에 또 빨개진다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'yuna',
        text: '최유나입니다. dust-grade CI 가 가끔 빨간불입니다. 어제는 README 만 고친 커밋이 실패했습니다. ~/dust-grade 의 최근 실행 세 개 로그를 비교해 원인을 찾아 주세요.',
      },
      {
        from: 'park',
        text: '그거 다시 돌리면 초록 돼요. 저는 그냥 rerun 눌러요.',
      },
      {
        from: 'yuna',
        text: '다시 돌려서 초록이면 고친 게 아닙니다. 테스트를 끄는 것도 안 됩니다.',
      },
    ],
    steps: {
      compare: [
        {
          from: 'yuna',
          text: '로그마다 시드가 다르고, 빨간 실행만 테스트 순서가 다르죠. 그 시드로 내 PC 에서 똑같이 실패시켜 보세요.',
        },
      ],
      reproduce: [
        {
          from: 'yuna',
          text: '가끔 실패하던 게 언제나 실패합니다. 이제 고칠 수 있습니다. 먼저 돈 테스트가 무엇을 남겼는지 보세요.',
        },
      ],
      fix: [{ from: 'yuna', text: '같은 순서인데 통과하네요. 브랜치로 push 해서 CI 에서도 확인하세요.' }],
    },
    complete: [
      {
        from: 'yuna',
        text: '테스트끼리 공용 값을 나누면 순서에 따라 결과가 바뀝니다. 가끔 실패하는 테스트는 시드부터 찾으세요. 수고했습니다.',
      },
      { from: 'park', text: '제가 만든 테스트였네요… monkeypatch 기억할게요.' },
    ],
  },
}
