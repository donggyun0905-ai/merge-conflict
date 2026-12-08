import git from 'isomorphic-git'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { headBranch, readAtRef } from '../terminal/git'
import { readGlobalConfig } from '../terminal/gitGlobal'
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
      check: async (ws) => !!(await readGlobalConfig(ws.disk))['user.name']?.trim(),
    },
    {
      id: 'email',
      label: '내 이메일 등록하기',
      hint: '`git config --global user.email "intern@dativus.example"` 처럼 @ 가 들어간 주소를 넣어요. 확인은 `git config --global --list`.',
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
        at: '09:03',
        text: '오늘은 업무 전에 입사 교육부터 해요! 첫 번째: 바탕화면에서 터미널을 열고 `git --version` 으로 Git 이 있는지 보고, `git config --global user.name "이름"` · `git config --global user.email "주소"` 로 내 이름을 등록해요.',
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
      check: async (ws) => ws.disk.exists(`${PRACTICE_DIR}/.git`),
    },
    {
      id: 'file',
      label: 'hello.txt 만들기',
      hint: '`echo "안녕 Git" > hello.txt` 또는 `code hello.txt` 로 쓰고 Ctrl+S. 만든 뒤 `git status` 를 보면 "Untracked" 로 나와요.',
      check: async (ws) => ws.disk.exists(`${PRACTICE_DIR}/${HELLO}`),
    },
    {
      id: 'add',
      label: 'git add 로 커밋할 파일에 담기',
      hint: '`git add hello.txt`. 다시 `git status` 를 보면 "Changes to be committed" 로 바뀌어요.',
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
        text: '첫 커밋 축하해요! 기록은 `git log` 로 언제든 볼 수 있어요. 마지막 교육은 브랜치예요.',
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
      check: async (ws) => (await branches(ws)).includes(PRACTICE_BRANCH),
    },
    {
      id: 'commit',
      label: `브랜치에서 ${BRANCH_FILE} 커밋하기`,
      hint: `브랜치에 있는지 \`git status\` 로 확인하고, \`echo "브랜치에서 만든 파일" > ${BRANCH_FILE}\` → \`git add ${BRANCH_FILE}\` → \`git commit -m "브랜치 연습"\`.`,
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
      check: async (ws) => onBranch(ws, 'main'),
    },
    {
      id: 'merge',
      label: '브랜치를 main 에 합치기',
      hint: `\`git merge ${PRACTICE_BRANCH}\`. 합친 뒤 \`ls\` 와 \`git log --oneline\` 으로 확인해요.`,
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
        text: `마지막 교육: 브랜치! \`~/git-practice\` 에서 \`${PRACTICE_BRANCH}\` 브랜치를 만들고, 거기서 \`${BRANCH_FILE}\` 을 커밋한 다음, main 으로 돌아와서 \`git merge\` 로 합쳐 봐요. 이름은 이대로 써 주세요.`,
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
        text: '교육 끝! config → init → add → commit → branch → merge 까지 했어요. 이제 진짜 업무 들어갑니다. 회사 저장소 `commute-app` 은 IT팀이 이미 받아(clone) 뒀어요.',
      },
    ],
  },
}

export const onboardingMissions = [gitSetup, firstRepo, branchPractice]

/** 입사 교육 missions: Day 1's Git lessons before the first real work. */
export const isTraining = (missionId: string) => missionId.startsWith('onboard-')
