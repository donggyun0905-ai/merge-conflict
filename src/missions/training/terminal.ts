import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 입사 교육 0 · 터미널 기초 (Day 1, before the Git lessons): where am I (pwd), what is here
 * (ls · ls -a), moving around (cd · cd .. · cd ~), a folder of my own (mkdir), and a file written
 * with `>` and read back with cat. Everything happens in ~/edu-terminal; nothing else changes.
 */
export const EDU_TERMINAL_DIR = `${HOME}/edu-terminal`
export const PRACTICE_SUBDIR = `${EDU_TERMINAL_DIR}/practice`
export const TERMINAL_HELLO = `${PRACTICE_SUBDIR}/hello.txt`
const README = `${EDU_TERMINAL_DIR}/readme.txt`
const HIDDEN = `${EDU_TERMINAL_DIR}/.memo.txt`

/** The practice folder with a readme and one hidden file. Safe to run twice (keeps the player's own work). */
async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_TERMINAL_DIR)
  if (!(await disk.exists(README)))
    await disk.writeText(README, '터미널 연습 폴더예요.\n여기서는 무엇을 만들고 지워도 괜찮아요.\n')
  if (!(await disk.exists(HIDDEN)))
    await disk.writeText(HIDDEN, '이름이 . 으로 시작하는 파일은 숨은 파일이에요. ls -a 로만 보여요.\n')
}

const shell = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell'], re)
const inside = (ws: Workspace, dir: string) => ws.cwd === dir || ws.cwd.startsWith(dir + '/')

/** hello.txt written somewhere other than ~/edu-terminal/practice (the usual slip). */
async function misplacedHello(ws: Workspace): Promise<string | null> {
  for (const p of [`${HOME}/hello.txt`, `${EDU_TERMINAL_DIR}/hello.txt`])
    if (await ws.disk.exists(p)) return p.replace(HOME, '~')
  return null
}

export const terminalBasics: MissionDef = {
  id: 'edu-terminal-basics',
  title: '입사 교육 0: 터미널 기초',
  summary:
    '연습 폴더 ~/edu-terminal 에서 pwd · ls · ls -a · cd 로 돌아다니고, mkdir 로 폴더를, echo 와 > 로 파일을 만들어 cat 으로 본다.',
  rank: '인턴',
  skill: 'Linux',
  service: '입사 교육',
  from: 'angel',
  chapter: 'term-move',
  names: ['~/edu-terminal', '~/edu-terminal/practice', '~/edu-terminal/practice/hello.txt'],
  parSeconds: 180,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'pwd',
      label: '지금 있는 폴더 보기 (pwd)',
      hint: '터미널에 `pwd` 를 치고 Enter. 지금 있는 폴더의 전체 경로가 나와요. 처음에는 내 홈 폴더 (`~`) 예요.',
      gui: `바탕화면 **터미널** 앱 오른쪽 **폴더 패널** 의 \`위치 (pwd)\`. 버튼이 왼쪽 터미널에 \`pwd\` 를 대신 쳐 줘요 (패널이 닫혀 있으면 오른쪽 위 \`◂ 폴더\`).`,
      check: async (ws) => shell(ws, /^\s*pwd\b/),
      // Steps are judged in order: someone who skipped pwd and went on gets nothing ticked and must hear why.
      async stuck(ws) {
        const movedOn =
          inside(ws, EDU_TERMINAL_DIR) ||
          shell(ws, /^\s*(ls|cd|mkdir|echo|cat)\b/) ||
          (await ws.disk.exists(PRACTICE_SUBDIR))
        return movedOn
          ? '첫 단계는 `pwd` (지금 있는 폴더 보기) 예요. 교육은 단계를 순서대로 확인해서, `pwd` 를 한 번 치면 이미 해 둔 뒤 단계들도 한꺼번에 체크돼요.'
          : null
      },
    },
    {
      id: 'enter',
      label: '목록을 보고 edu-terminal 폴더로 들어가기 (ls · cd)',
      hint: '`ls` 로 홈에 무엇이 있는지 보고, `cd edu-terminal` 로 들어가요. 프롬프트의 경로가 `~/edu-terminal` 로 바뀌어요.',
      gui: `터미널 폴더 패널의 \`목록 (ls)\` → 목록에서 \`edu-terminal/\` 을 누르면 \`cd edu-terminal\` 로 들어가요. 패널 위 \`지금 폴더\` 가 ~/edu-terminal 로 바뀌어요.`,
      // Once practice/ exists the player has been inside (steps must not undo themselves later).
      check: async (ws) => inside(ws, EDU_TERMINAL_DIR) || (await ws.disk.exists(PRACTICE_SUBDIR)),
    },
    {
      id: 'hidden',
      label: '숨은 파일까지 보기 (ls -a)',
      hint: '`ls` 에는 readme.txt 만 보여요. `ls -a` 를 치면 . 으로 시작하는 숨은 파일 `.memo.txt` 도 보여요. `cat .memo.txt` 로 읽어 봐요.',
      gui: `폴더 패널의 \`숨은 파일 보기 (ls -a)\` 를 켜면 \`.memo.txt\` 가 목록에 나와요. 누르면 \`cat\` 으로 읽어요.`,
      check: async (ws) => shell(ws, /\bls\s+(-\w*a\w*\s*)/),
    },
    {
      id: 'mkdir',
      label: 'practice 폴더를 만들고 홈으로 돌아오기 (mkdir · cd .. · cd ~)',
      hint: '`~/edu-terminal` 안에서 `mkdir practice` → `cd practice` → `cd ..` (한 칸 위로) → `cd ~` (홈으로). 홈에 돌아오면 통과예요.',
      gui: `폴더 패널 아래 새 폴더 칸에 \`practice\` → \`만들기 (mkdir)\` → 목록의 \`practice/\` (cd) → \`위로 (cd ..)\` → \`홈 (cd ~)\`. 지금 폴더가 ~ 로 돌아오면 통과예요.`,
      check: async (ws) =>
        (await ws.disk.exists(PRACTICE_SUBDIR)) && (ws.cwd === HOME || (await ws.disk.exists(TERMINAL_HELLO))),
      async stuck(ws) {
        if (!(await ws.disk.exists(PRACTICE_SUBDIR))) {
          if (await ws.disk.exists(`${HOME}/practice`))
            return 'practice 폴더가 홈 (`~/practice`) 에 생겼어요. `mkdir` 은 지금 있는 폴더 안에 만들어요. `cd ~/edu-terminal` 로 들어가서 다시 `mkdir practice` 를 해요.'
          return null
        }
        if (ws.cwd === HOME) return null
        return '폴더는 잘 만들었어요. 이제 `cd ~` 로 홈 폴더로 돌아오면 돼요 (`pwd` 로 위치를 확인해요).'
      },
    },
    {
      id: 'file',
      label: 'practice 안에 hello.txt 를 만들고 읽기 (echo > · cat)',
      hint: '`echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt` 로 파일을 만들고, `cat ~/edu-terminal/practice/hello.txt` 로 내용을 봐요. `>` 는 화면 대신 파일로 보내요.',
      gui: `폴더 패널에서 edu-terminal/ → practice/ 로 들어가 \`+ 새 파일 (echo >)\` → 이름 \`hello.txt\`, 한 줄 \`안녕 터미널\` → \`만들기\`. 목록의 hello.txt 를 누르면 \`cat\` 으로 읽어요.`,
      check: async (ws) => {
        const text = await ws.disk.readText(TERMINAL_HELLO).catch(() => null)
        return !!text?.trim() && shell(ws, /\bcat\s+\S*hello\.txt\b/)
      },
      async stuck(ws) {
        if (await ws.disk.exists(TERMINAL_HELLO)) {
          const text = await ws.disk.readText(TERMINAL_HELLO).catch(() => '')
          if (!text.trim())
            return 'hello.txt 가 비어 있어요. `echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt` 로 글을 넣어요.'
          return null
        }
        const wrong = await misplacedHello(ws)
        if (!wrong) return null
        return `hello.txt 가 \`${wrong}\` 에 생겼어요. practice 폴더 안이어야 해요: \`echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt\` 처럼 전체 경로를 쓰거나, \`cd ~/edu-terminal/practice\` 로 들어가서 만들어요.`
      },
    },
  ],

  solution: [
    {
      title: '지금 어디에 있나',
      commands: ['pwd'],
      text: '터미널은 늘 "어느 폴더 안" 에 있어요. 처음 열면 내 홈 폴더 (`~`) 예요.',
    },
    {
      title: '둘러보고 들어가기',
      commands: ['ls', 'cd edu-terminal', 'pwd'],
      text: '`ls` 는 지금 폴더의 목록, `cd 폴더` 는 그 폴더로 이동이에요. 프롬프트의 경로도 같이 바뀌어요.',
    },
    {
      title: '숨은 파일 보기',
      commands: ['ls', 'ls -a', 'cat .memo.txt'],
      text: '이름이 . 으로 시작하면 숨은 파일이에요. 나중에 Git 저장소의 `.git` 폴더도 이렇게 숨어 있어요.',
    },
    {
      title: '폴더 만들고 돌아다니기',
      commands: ['mkdir practice', 'cd practice', 'pwd', 'cd ..', 'cd ~', 'pwd'],
      text: '`cd ..` 은 한 칸 위, `cd ~` 는 어디에 있든 홈으로 가요.',
    },
    {
      title: '파일 만들고 읽기',
      commands: ['echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt', 'cat ~/edu-terminal/practice/hello.txt'],
      text: '`echo` 는 글을 화면에 쓰고, `>` 를 붙이면 그 글이 파일로 가요 (있던 내용은 지워져요). `cat` 은 파일 내용을 화면에 보여 줘요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:03',
        text: '첫 교육은 터미널이에요! 바탕화면에서 터미널을 열고 `pwd` 를 쳐 봐요. 지금 어느 폴더에 있는지 알려 줘요. 연습은 모두 `~/edu-terminal` 폴더에서 해요.',
      },
    ],
    steps: {
      pwd: [
        {
          from: 'angel',
          text: '그게 내 홈 폴더예요. 이제 `ls` 로 무엇이 있는지 보고, `cd edu-terminal` 로 들어가요.',
        },
      ],
      enter: [
        {
          from: 'angel',
          text: '들어왔어요! `ls` 와 `ls -a` 를 둘 다 쳐 보세요. 숨은 파일이 하나 있어요.',
        },
      ],
      hidden: [
        {
          from: 'angel',
          text: '찾았죠? 이제 여기서 `mkdir practice` 로 폴더를 만들고, `cd practice` → `cd ..` → `cd ~` 로 홈까지 돌아와요.',
        },
      ],
      mkdir: [
        {
          from: 'angel',
          text: '마지막! `echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt` 로 파일을 만들고 `cat` 으로 읽어요.',
        },
      ],
    },
    complete: [
      {
        from: 'angel',
        text: '터미널 기초 끝! pwd · ls · cd · mkdir · echo · cat 은 앞으로 매일 써요. 잊으면 사내 위키 "터미널 기초" 에 있어요. 다음은 Git 이에요.',
      },
    ],
  },
}
