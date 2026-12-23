import git from 'isomorphic-git'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { headBranch, readAtRef } from '../terminal/git'
import { readGlobalConfig } from '../terminal/gitGlobal'
import { seedCommuteApp } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 입사 교육 (Day 1, before the first real bug): Git from the very start, one idea at a time.
 * 1) Git is there and knows who you are, 2) a repository of your own (init · add · commit · log),
 * 3) a branch, a commit on it, and bringing it back (switch · merge).
 * Every name is fixed and said up front, so nothing has to be guessed.
 */

export const PRACTICE_DIR = `${HOME}/git-practice`
const HELLO = 'hello.txt'
const PRACTICE_BRANCH = 'practice/hello'
const BRANCH_FILE = 'branch.txt'
export const COMPANY_URL = 'https://git.dativus.example/dativus/commute-app.git'
const COPY = 'commute-copy'
const COPY_DIR = `${HOME}/${COPY}`

const fileAt = (ws: Workspace, ref: string, path: string) => readAtRef(ws.disk.fs, PRACTICE_DIR, ref, path)

async function onBranch(ws: Workspace, name: string): Promise<boolean> {
  try {
    return (await headBranch(ws.disk.fs, PRACTICE_DIR)) === name
  } catch {
    return false
  }
}

async function branches(ws: Workspace): Promise<string[]> {
  try {
    return await git.listBranches({ fs: ws.disk.fs, dir: PRACTICE_DIR })
  } catch {
    return []
  }
}

/** Folders the lessons leave the player in: what is made without going home first ends up in one of them. */
const LEFT_IN = ['edu-terminal', 'edu-terminal/practice', 'git-practice', 'commute-app'].map((d) => `${HOME}/${d}`)

/** Where a folder that belongs in the home folder was made instead, or null. */
async function madeElsewhere(ws: Workspace, name: string): Promise<string | null> {
  for (const dir of [...new Set([ws.cwd, ...LEFT_IN])]) {
    const at = dir.endsWith(`/${name}`) ? dir : `${dir}/${name}`
    if (at !== `${HOME}/${name}` && (await ws.disk.exists(at))) return at.replace(HOME, '~')
  }
  return null
}

/** The practice repository with its first commit, as 첫 저장소 leaves it. Safe to run twice. */
async function seedPractice(disk: Disk) {
  await disk.mkdirp(HOME)
  if (await readAtRef(disk.fs, PRACTICE_DIR, 'main', HELLO)) return
  await disk.mkdirp(PRACTICE_DIR)
  await git.init({ fs: disk.fs, dir: PRACTICE_DIR, defaultBranch: 'main' })
  if (!(await disk.exists(`${PRACTICE_DIR}/${HELLO}`))) await disk.writeText(`${PRACTICE_DIR}/${HELLO}`, '안녕 Git\n')
  await git.add({ fs: disk.fs, dir: PRACTICE_DIR, filepath: HELLO })
  await git.commit({
    fs: disk.fs,
    dir: PRACTICE_DIR,
    message: '첫 커밋',
    author: { name: '신입', email: 'intern@dativus.example', timestamp: 1767225600, timezoneOffset: -540 },
  })
}

export const gitSetup: MissionDef = {
  id: 'onboard-git-setup',
  title: '입사 교육 1: Git 준비하기',
  summary: 'Git 이 깔려 있는지 확인하고, 커밋에 남을 내 이름과 이메일을 등록한다.',
  rank: '인턴',
  skill: 'Git',
  service: '입사 교육',
  from: 'angel',
  chapter: 'git-why',
  parSeconds: 90,
  parCommands: 4,

  async setup(disk) {
    await disk.mkdirp(HOME)
  },

  steps: [
    {
      id: 'name',
      label: '내 이름 등록하기',
      hint: '먼저 `git --version` 으로 Git 이 있는지 봐요. 그다음 `git config --global user.name "김인턴"` (이름은 자유).',
      gui: `바탕화면 **소스 제어** 앱 → \`저장소\` 탭 → "내 정보" 의 이름 칸에 쓰고 \`저장\`. 앱이 git 명령으로 바꿔 실행해요 (아래 줄에 보여요).`,
      check: async (ws) => !!(await readGlobalConfig(ws.disk))['user.name']?.trim(),
    },
    {
      id: 'email',
      label: '내 이메일 등록하기',
      hint: '`git config --global user.email "intern@dativus.example"` 처럼 @ 가 들어간 주소를 넣어요. 확인은 `git config --global --list`.',
      gui: `소스 제어 → \`저장소\` 탭 → "내 정보" 의 이메일 칸에 @ 가 든 주소 → \`저장\`.`,
      check: async (ws) => /\S+@\S+/.test((await readGlobalConfig(ws.disk))['user.email'] ?? ''),
    },
  ],

  solution: [
    {
      title: 'Git 이 깔려 있는지 확인',
      commands: ['git --version'],
      text: '버전이 나오면 설치돼 있는 거예요. 회사 PC 에는 IT팀이 미리 깔아 뒀어요. 집 PC 라면 git-scm.com 에서 받아요.',
    },
    {
      title: '이름과 이메일 등록',
      commands: ['git config --global user.name "김인턴"', 'git config --global user.email "intern@dativus.example"'],
      text: '커밋마다 "누가" 만들었는지 남아요. `--global` 은 이 PC 의 모든 저장소에 쓰는 설정이에요 (~/.gitconfig 에 저장).',
    },
    {
      title: '확인',
      commands: ['git config --global --list'],
      text: '등록한 값이 보이면 끝이에요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '이제 Git 교육이에요! 첫 번째: 터미널에서 `git --version` 으로 Git 이 있는지 보고, `git config --global user.name "이름"` · `git config --global user.email "주소"` 로 내 이름을 등록해요.',
      },
    ],
    steps: {
      name: [{ from: 'angel', text: '이름 등록 완료! 이제 이메일도 같은 방법으로 넣어요. `user.email` 이에요.' }],
    },
    complete: [
      {
        from: 'angel',
        text: '좋아요, 이제 커밋에 내 이름이 남아요. 다음은 내 저장소를 하나 만들어 볼 거예요.',
      },
    ],
  },
}

export const firstRepo: MissionDef = {
  id: 'onboard-first-repo',
  title: '입사 교육 2: 첫 저장소 만들기',
  summary: '연습 폴더 ~/git-practice 를 저장소로 만들고, hello.txt 를 add · commit 한 뒤 log 로 확인한다.',
  rank: '인턴',
  skill: 'Git',
  service: '입사 교육',
  from: 'angel',
  chapter: 'git-commands',
  names: ['~/git-practice', HELLO],
  parSeconds: 180,
  parCommands: 9,

  async setup(disk) {
    await disk.mkdirp(HOME)
  },

  steps: [
    {
      id: 'init',
      label: '~/git-practice 를 저장소로 만들기',
      hint: '`mkdir git-practice` → `cd git-practice` → `git init`. 폴더 안에 숨은 `.git` 이 생기면 저장소예요.',
      gui: `소스 제어 → \`저장소\` 탭 → "새 저장소 만들기" 에 \`git-practice\` → \`만들기\`. 폴더를 만들고 git init 까지 해요.`,
      check: async (ws) => ws.disk.exists(`${PRACTICE_DIR}/.git`),
      async stuck(ws) {
        const at = await madeElsewhere(ws, 'git-practice')
        if (at)
          return `git-practice 가 홈이 아니라 \`${at}\` 에 생겼어요. \`mkdir\` 은 지금 있는 폴더 안에 만들어요. \`cd ~\` 로 홈에 간 다음 \`mkdir git-practice\` → \`cd git-practice\` → \`git init\` 을 다시 해요. 잘못 만든 폴더는 그냥 둬도 돼요.`
        if (await ws.disk.exists(`${HOME}/.git`))
          return '홈 폴더 전체가 저장소가 됐어요. `rm -rf ~/.git` 으로 되돌리고, `cd ~/git-practice` 로 들어간 다음 `git init` 을 해요.'
        return null
      },
    },
    {
      id: 'file',
      label: 'hello.txt 만들기',
      hint: '`echo "안녕 Git" > hello.txt` 또는 `code hello.txt` 로 쓰고 Ctrl+S. 만든 뒤 `git status` 를 보면 "Untracked" 로 나와요.',
      gui: `**코드** 앱 위 칸에 \`~/git-practice/hello.txt\` 를 쓰고 Enter (없는 이름이면 새 파일) → \`안녕 Git\` 을 쓰고 Ctrl+S. 소스 제어 \`변경 사항\` 탭에 새 파일로 보여요.`,
      check: async (ws) => ws.disk.exists(`${PRACTICE_DIR}/${HELLO}`),
    },
    {
      id: 'add',
      label: 'git add 로 커밋할 파일에 담기',
      hint: '`git add hello.txt`. 다시 `git status` 를 보면 "Changes to be committed" 로 바뀌어요.',
      gui: `소스 제어 → \`변경 사항\` 탭 → hello.txt 줄의 \`올리기\`. "스테이징됨" 으로 옮겨 가요.`,
      check: async (ws) => {
        try {
          return (await git.listFiles({ fs: ws.disk.fs, dir: PRACTICE_DIR })).includes(HELLO)
        } catch {
          return false
        }
      },
    },
    {
      id: 'commit',
      label: '첫 커밋 만들기',
      hint: '`git commit -m "첫 커밋"`. 만든 커밋은 `git log` 로 봐요.',
      gui: `\`변경 사항\` 탭 아래 메시지 칸에 \`첫 커밋\` → \`main 에 커밋\`. \`기록\` 탭에 커밋이 생겨요.`,
      check: async (ws) => (await fileAt(ws, 'main', HELLO)) !== null,
    },
  ],

  solution: [
    {
      title: '연습 폴더를 저장소로',
      commands: ['cd ~', 'mkdir git-practice', 'cd git-practice', 'git init'],
      text: '`git init` 은 지금 폴더를 Git 저장소로 만들어요. 기록은 숨은 `.git` 폴더에 쌓여요 (`ls -a` 로 보여요).',
    },
    {
      title: '파일 만들고 상태 보기',
      commands: ['echo "안녕 Git" > hello.txt', 'git status'],
      text: '새 파일은 Git 이 아직 모르는 파일 (Untracked) 이에요.',
    },
    {
      title: '담기 (add)',
      commands: ['git add hello.txt', 'git status'],
      text: 'add 는 "다음 커밋에 넣을 것" 으로 담는 일이에요. 담긴 파일은 초록색으로 보여요.',
    },
    {
      title: '저장 (commit) 하고 기록 보기',
      commands: ['git commit -m "첫 커밋"', 'git log --oneline'],
      text: '커밋은 담은 파일을 메시지와 함께 기록으로 남겨요. log 에 한 줄이 생겼으면 끝.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '두 번째 교육: 내 저장소 만들기! 홈 폴더에 `git-practice` 폴더를 만들고 `git init`, 그 안에 `hello.txt` 를 만들어서 `git add` → `git commit` 까지 해 봐요. 중간중간 `git status` 로 상태가 어떻게 바뀌는지 보세요.',
      },
    ],
    steps: {
      init: [
        { from: 'angel', text: '저장소 완성! `ls -a` 하면 숨은 `.git` 폴더가 보여요. 이제 `hello.txt` 를 만들어요.' },
      ],
      add: [{ from: 'angel', text: '담았어요. 이 상태를 "스테이징" 이라고 불러요. 이제 커밋!' }],
    },
    complete: [
      {
        from: 'angel',
        text: '첫 커밋 축하해요! 기록은 `git log` 로 언제든 볼 수 있어요. 다음 교육은 브랜치예요.',
      },
    ],
  },
}

export const branchPractice: MissionDef = {
  id: 'onboard-branch',
  title: '입사 교육 3: 브랜치 연습',
  summary: `~/git-practice 에서 ${PRACTICE_BRANCH} 브랜치를 만들어 커밋하고, main 으로 돌아와 merge 한다.`,
  rank: '인턴',
  skill: 'Git',
  service: '입사 교육',
  from: 'angel',
  chapter: 'git-commands',
  names: ['~/git-practice', PRACTICE_BRANCH, BRANCH_FILE],
  parSeconds: 240,
  parCommands: 10,

  setup: seedPractice,
  prepareWork: seedPractice,

  steps: [
    {
      id: 'branch',
      label: `${PRACTICE_BRANCH} 브랜치 만들기`,
      hint: `\`cd ~/git-practice\` 다음 \`git switch -c ${PRACTICE_BRANCH}\`. \`-c\` 는 만들고 바로 옮겨 가요. \`git branch\` 로 목록을 봐요.`,
      gui: `소스 제어 → \`저장소\` 탭에서 \`~/git-practice\` 를 눌러 열고 → \`브랜치\` 탭 → 새 브랜치 이름 \`practice/hello\` → \`만들고 이동\`.`,
      check: async (ws) => (await branches(ws)).includes(PRACTICE_BRANCH),
    },
    {
      id: 'commit',
      label: `브랜치에서 ${BRANCH_FILE} 커밋하기`,
      hint: `브랜치에 있는지 \`git status\` 로 확인하고, \`echo "브랜치에서 만든 파일" > ${BRANCH_FILE}\` → \`git add ${BRANCH_FILE}\` → \`git commit -m "브랜치 연습"\`.`,
      gui: `**코드** 앱 위 칸에 \`~/git-practice/branch.txt\` → 한 줄 쓰고 Ctrl+S → 소스 제어 \`변경 사항\` 탭에서 \`올리기\` → 메시지 \`브랜치 연습\` → 커밋.`,
      check: async (ws) => (await fileAt(ws, PRACTICE_BRANCH, BRANCH_FILE)) !== null,
      async stuck(ws) {
        if (!(await onBranch(ws, 'main'))) return null
        if (!(await ws.disk.exists(`${PRACTICE_DIR}/${BRANCH_FILE}`))) return null
        return `지금은 main 에 있어요. 브랜치에서 커밋해야 해요: \`git switch ${PRACTICE_BRANCH}\` 로 옮겨 간 다음 add · commit 해요.`
      },
    },
    {
      id: 'back',
      label: 'main 으로 돌아오기',
      hint: '`git switch main`. 돌아오면 브랜치에서 만든 파일이 안 보여요 (`ls`). 아직 main 에 합치지 않았으니까요.',
      gui: `소스 제어 → \`브랜치\` 탭 → main 줄의 \`이동\`.`,
      check: async (ws) => onBranch(ws, 'main'),
    },
    {
      id: 'merge',
      label: '브랜치를 main 에 합치기',
      hint: `\`git merge ${PRACTICE_BRANCH}\`. 합친 뒤 \`ls\` 와 \`git log --oneline\` 으로 확인해요.`,
      gui: `main 에 있는 채로 \`브랜치\` 탭 → practice/hello 줄의 \`main 에 합치기\`. \`기록\` 탭에서 확인해요.`,
      check: async (ws) => (await fileAt(ws, 'main', BRANCH_FILE)) !== null,
    },
  ],

  solution: [
    {
      title: '브랜치 만들고 옮겨 가기',
      commands: ['cd ~/git-practice', `git switch -c ${PRACTICE_BRANCH}`, 'git branch'],
      text: '브랜치는 main 을 건드리지 않고 따로 작업하는 길이에요. `*` 가 붙은 게 지금 브랜치.',
    },
    {
      title: '브랜치에서 커밋',
      commands: [
        `echo "브랜치에서 만든 파일" > ${BRANCH_FILE}`,
        `git add ${BRANCH_FILE}`,
        'git commit -m "브랜치 연습"',
      ],
      text: '이 커밋은 브랜치에만 있어요.',
    },
    {
      title: 'main 으로 돌아오기',
      commands: ['git switch main', 'ls'],
      text: `main 에는 아직 ${BRANCH_FILE} 이 없어요.`,
    },
    {
      title: '합치기',
      commands: [`git merge ${PRACTICE_BRANCH}`, 'ls', 'git log --oneline'],
      text: '회사에서는 merge 를 PR 로 해요: 브랜치를 push 하고 리뷰를 받은 뒤 합쳐요. 그게 오늘 첫 업무예요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: `세 번째 교육: 브랜치! \`~/git-practice\` 에서 \`${PRACTICE_BRANCH}\` 브랜치를 만들고, 거기서 \`${BRANCH_FILE}\` 를 커밋한 다음, main 으로 돌아와서 \`git merge\` 로 합쳐 봐요. 이름은 이대로 써 주세요.`,
      },
    ],
    steps: {
      branch: [
        { from: 'angel', text: '브랜치 완성! 이제 여기서 만든 커밋은 main 에 안 들어가요. 파일을 만들어 커밋해 봐요.' },
      ],
      back: [{ from: 'angel', text: 'main 으로 왔죠? `ls` 해 보면 브랜치 파일이 없어요. 이제 `git merge` 로 합쳐요.' }],
    },
    complete: [
      {
        from: 'angel',
        text: '잘했어요! config → init → add → commit → branch → merge 까지 했어요. 마지막 교육은 회사 저장소를 내 PC 로 받아 오는 `git clone` 이에요.',
      },
    ],
  },
}

export const cloneCompany: MissionDef = {
  id: 'onboard-clone',
  title: '입사 교육 4: 회사 저장소 받아 오기',
  summary: `회사 서버의 commute-app 저장소를 git clone 으로 ~/${COPY} 에 받아 오고, 그 안에서 기록을 본다.`,
  rank: '인턴',
  skill: 'Git',
  service: '입사 교육',
  from: 'angel',
  chapter: 'git-commands',
  names: [`~/${COPY}`],
  parSeconds: 150,
  parCommands: 6,

  async setup(disk) {
    await disk.mkdirp(HOME)
    if (!(await disk.exists(`${REPO_DIR}/.git`))) await seedCommuteApp(disk)
  },

  steps: [
    {
      id: 'clone',
      label: `회사 저장소를 ~/${COPY} 로 받기`,
      hint: `홈 폴더 (\`cd ~\`) 에서 \`git clone ${COMPANY_URL} ${COPY}\`. 주소 뒤에 폴더 이름을 쓰면 그 이름으로 받아요.`,
      gui: `소스 제어 → \`저장소\` 탭 → "서버에서 받기" 아래 회사 저장소 주소를 눌러 채우고, 받을 폴더 \`commute-copy\` → \`받기\`.`,
      check: async (ws) => (await readAtRef(ws.disk.fs, COPY_DIR, 'main', 'README.md')) !== null,
      async stuck(ws) {
        if (await ws.disk.exists(`${COPY_DIR}/commute-app/.git`))
          return `${COPY} 폴더 안에 commute-app 으로 받았어요. clone 은 지금 폴더 아래에 새 폴더를 만들어요. \`cd ~\` 로 홈에 가서 \`git clone ${COMPANY_URL} ${COPY}\` 를 하면 돼요 (만들어 둔 ${COPY} 은 \`rm -r ~/${COPY}\` 로 지우고).`
        const at = await madeElsewhere(ws, COPY)
        if (at)
          return `${COPY} 가 홈이 아니라 \`${at}\` 에 받아졌어요. \`cd ~\` 로 홈에 간 다음 \`git clone ${COMPANY_URL} ${COPY}\` 를 다시 해요. 잘못 받은 폴더는 그냥 둬도 돼요.`
        return null
      },
    },
    {
      id: 'enter',
      label: `받은 저장소 ~/${COPY} 로 들어가기`,
      hint: `\`cd ~/${COPY}\`. 들어가서 \`ls\` · \`git log --oneline\` · \`git remote -v\` 로 무엇을 받았는지 봐요.`,
      gui: `받기가 끝나면 앱이 그 저장소를 열고 터미널도 그 폴더로 가요. 다시 열려면 \`저장소\` 탭에서 \`~/commute-copy\` 를 눌러요.`,
      check: async (ws) => ws.cwd === COPY_DIR || ws.cwd.startsWith(COPY_DIR + '/'),
    },
  ],

  solution: [
    {
      title: '회사 저장소 주소 알아내기',
      commands: ['cd ~/commute-app', 'git remote -v'],
      text: 'origin 이 회사 서버 주소예요. 처음 오는 사람은 이 주소를 팀 위키나 저장소 페이지에서 받아요.',
    },
    {
      title: '받아 오기 (clone)',
      commands: ['cd ~', `git clone ${COMPANY_URL} ${COPY}`],
      text: `clone 은 서버 저장소의 기록 전체를 내 PC 로 복사해요. 폴더 이름을 안 쓰면 commute-app 으로 받는데, 이미 있어서 ${COPY} 로 받아요.`,
    },
    {
      title: '받은 것 확인',
      commands: [`cd ${COPY}`, 'ls', 'git log --oneline', 'git remote -v'],
      text: '커밋 기록까지 그대로 왔고, origin 도 자동으로 설정돼 있어요. 그래서 바로 push · pull 을 할 수 있어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: `마지막 교육: \`git clone\`! 회사 코드는 서버에 있어요. 홈 폴더에서 \`git clone ${COMPANY_URL} ${COPY}\` 로 받아 오고, \`cd ${COPY}\` 로 들어가서 \`git log --oneline\` 을 봐요. 주소는 \`~/commute-app\` 에서 \`git remote -v\` 로도 볼 수 있어요.`,
      },
    ],
    steps: {
      clone: [{ from: 'angel', text: `받았어요! 이제 \`cd ${COPY}\` 로 들어가서 기록을 봐요.` }],
    },
    complete: [
      {
        from: 'angel',
        text: '교육 끝! config → init → add → commit → branch → merge → clone 까지 했어요. 업무용 `~/commute-app` 은 IT팀이 이렇게 clone 해 둔 거예요. 이제 진짜 업무 들어갑니다.',
      },
    ],
  },
}

export const onboardingMissions = [gitSetup, firstRepo, branchPractice, cloneCompany]

/** 입사 교육 · 기초 교육 missions (Day 1's terminal and Git lessons, 교육 before a tool's first job). */
export const isTraining = (missionId: string) => /^(onboard|edu)-/.test(missionId)
