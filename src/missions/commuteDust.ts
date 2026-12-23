import git from 'isomorphic-git'
import { HOME, REPO_DIR } from '../terminal/fs'
import { headBranch, readAtRef } from '../terminal/git'
import { DUST_GRADE_PATH, seedCommuteApp } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

// "좋음" must be 0~30 (환경부 PM10 기준).
const FIXED = /pm10\s*<=\s*30\s*\)\s*return\s*"좋음"/
const BUGGY = /pm10\s*<=\s*80\s*\)\s*return\s*"좋음"/
const isFixed = (src: string | null) => !!src && FIXED.test(src) && !BUGGY.test(src)

async function workBranch(ws: Workspace): Promise<string | null> {
  try {
    const b = await headBranch(ws.disk.fs, REPO_DIR)
    return b !== 'main' && b !== 'HEAD' ? b : null
  } catch {
    return null
  }
}

export const commuteDust: MissionDef = {
  id: 'commute-dust-grade',
  title: '맑은 출근길 미세먼지 등급 버그 수정',
  summary: '미세먼지 45인데 "좋음"으로 뜨는 버그를 브랜치에서 고치고 push 한다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'git-bugfix',
  parSeconds: 240,
  parCommands: 10,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
  },

  steps: [
    {
      id: 'enter',
      label: '업무 저장소 ~/commute-app 으로 이동하기',
      hint: '`cd ~/commute-app` 으로 저장소 폴더에 들어가요. 어디 있는지 모르겠으면 `ls`.',
      check: async (ws) => ws.cwd === REPO_DIR || ws.cwd.startsWith(REPO_DIR + '/'),
      // The clone lesson just before this leaves the player in a copy of the same repository.
      async stuck(ws) {
        if (!ws.cwd.startsWith(`${HOME}/commute-copy`)) return null
        return '지금 있는 `~/commute-copy` 는 교육 때 받은 연습용이에요. 업무는 `~/commute-app` 에서 해요: `cd ~/commute-app`.'
      },
    },
    {
      id: 'branch',
      label: '작업 브랜치 만들기',
      hint: 'main에서 바로 고치면 안 돼요. 작업 브랜치를 만들어요. 이름은 자유예요. 예) `git switch -c fix/dust-grade`',
      check: async (ws) => !!(await workBranch(ws)),
    },
    {
      id: 'fix',
      label: '버그 수정하고 저장하기',
      hint: '`code src/DustGrade.java` 로 열어서 "좋음" 기준을 주석의 환경부 기준(0~30)에 맞추고 Ctrl+S.',
      check: async (ws) => {
        try {
          return isFixed(await ws.disk.readText(`${REPO_DIR}/${DUST_GRADE_PATH}`))
        } catch {
          return false
        }
      },
    },
    {
      id: 'commit',
      label: '수정 내용 커밋하기',
      hint: '`git add .` 다음 `git commit -m "fix: 미세먼지 좋음 기준 수정"`',
      check: async (ws) => {
        const b = await workBranch(ws)
        return !!b && isFixed(await readAtRef(ws.disk.fs, REPO_DIR, b, DUST_GRADE_PATH))
      },
    },
    {
      id: 'push',
      label: '원격 저장소에 push 하기',
      hint: '`git push origin <브랜치 이름>`. main으로는 push 할 수 없어요.',
      check: async (ws) => {
        for (const p of ws.pushes) {
          try {
            const { blob } = await git.readBlob({
              fs: ws.disk.fs,
              dir: REPO_DIR,
              oid: p.oid,
              filepath: DUST_GRADE_PATH,
            })
            if (isFixed(new TextDecoder().decode(blob))) return true
          } catch {
            /* file missing in that commit */
          }
        }
        return false
      },
    },
  ],

  solution: [
    {
      title: '저장소로 이동',
      commands: ['ls', 'cd commute-app'],
      text: '홈 폴더에 있는 commute-app 이 맑은 출근길 저장소예요.',
    },
    {
      title: '작업 브랜치 만들기',
      commands: ['git switch -c fix/dust-grade'],
      text: 'main은 배포되는 코드라서 직접 고치지 않아요. 버그 수정은 fix/ 로 시작하는 브랜치에서.',
    },
    {
      title: '원인 찾기',
      commands: ['cat src/DustGrade.java'],
      text: '첫 줄이 `pm10 <= 80` 이면 "좋음"이라서 45도 좋음이 돼요. 환경부 기준으로 좋음은 0~30.',
    },
    {
      title: '고치고 저장',
      commands: ['code src/DustGrade.java'],
      edit: {
        file: `${REPO_DIR}/${DUST_GRADE_PATH}`,
        find: 'pm10 <= 80) return "좋음"',
        replace: 'pm10 <= 30) return "좋음"',
      },
      text: '`if (pm10 <= 80) return "좋음";` 을 `if (pm10 <= 30) return "좋음";` 으로 바꾸고 Ctrl+S.',
    },
    {
      title: '확인하고 커밋',
      commands: ['git status', 'git diff', 'git add .', 'git commit -m "fix: 미세먼지 좋음 기준 수정"'],
      text: 'diff 로 바뀐 줄이 하나뿐인지 확인한 다음 커밋해요.',
    },
    {
      title: '원격에 올리기',
      commands: ['git push origin fix/dust-grade'],
      text: '내 PC에만 있는 커밋은 팀이 볼 수 없어요. 브랜치를 push 해야 PR을 만들 수 있어요.',
    },
  ],
  story: {
    assign: [
      {
        from: 'devil',
        at: '09:05',
        text: '신입? 마침 잘 왔네. 맑은 출근길에 미세먼지 45인데 "좋음"으로 뜬다고 민원 폭주야. 오늘 안에 고쳐서 올려.',
        prompt: 'd1-start',
      },
      {
        from: 'angel',
        at: '09:06',
        text: '첫날부터 급한 일이 왔네요. 괜찮아요, 같이 해 봐요. 바탕화면에서 터미널을 열고 `ls`로 둘러본 다음 `cd commute-app`으로 저장소에 들어가 봐요. 명령어가 궁금하면 `help`!',
        prompt: 'a1-start',
      },
    ],
    steps: {
      enter: [
        {
          from: 'angel',
          text: '좋아요! main에서 바로 고치면 안 돼요. 작업용 브랜치부터 만들어요. `git switch -c fix/dust-grade`',
        },
      ],
      branch: [
        {
          from: 'angel',
          text: '브랜치 완성! `cat src/DustGrade.java`로 코드를 읽고, `code src/DustGrade.java`로 열어서 고쳐봐요. 주석에 적힌 환경부 기준과 비교해 보세요.',
        },
      ],
      fix: [
        {
          from: 'angel',
          text: '고쳤네요! `git status`와 `git diff`로 확인하고, `git add src/DustGrade.java`로 커밋할 파일을 담은 다음 `git commit -m "fix: ..."` 해봐요.',
        },
      ],
      commit: [
        { from: 'devil', text: '커밋했으면 올려야지. `git push origin <브랜치>`. 내 PC에만 있는 코드는 없는 코드야.' },
      ],
    },
    complete: [
      { from: 'devil', text: '…PR 봤어. 신입치곤 나쁘지 않네. 내일은 이렇게 안 쉬울 거야.', prompt: 'd-done' },
      {
        from: 'angel',
        text: '첫 PR 축하해요! 민원도 잠잠해졌어요. 끝낸 업무는 `업무 기록실`에서 언제든 다시 해볼 수 있어요. 오늘은 시작 메뉴에서 퇴근해도 돼요.',
        prompt: 'a-done',
      },
    ],
    prompts: {
      // "오늘 안에 고쳐서 올려."
      'd1-start': [
        {
          text: '네, 바로 확인하겠습니다!',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '말보다 결과로 보여줘.' }],
        },
        {
          text: '혹시 Git 문서부터 읽고 시작해도 될까요?',
          effects: { devil: -5, angel: 5 },
          reactions: [
            { from: 'devil', text: '…읽는 건 퇴근하고 해. 민원은 지금 들어오고 있어.' },
            {
              from: 'angel',
              text: '(실장님께 들었어요) 공부부터 하려는 자세 좋아요. 위키 Git 문서 5번만 봐도 충분해요',
            },
          ],
        },
        {
          text: '마감이 정확히 언제인가요?',
          effects: {},
          reactions: [{ from: 'devil', text: '오늘 18시. 그 전에 PR 올라와 있어야 해.' }],
        },
      ],
      // "터미널을 열고 ls로 둘러본 다음…"
      'a1-start': [
        {
          text: '감사합니다! 막히면 여쭤볼게요.',
          effects: { angel: 5 },
          reactions: [{ from: 'angel', text: '언제든지요! 저도 첫 PR 올릴 때 엄청 떨었어요.' }],
        },
        {
          text: '혹시 옆에서 같이 봐주실 수 있나요?',
          effects: { angel: 2 },
          reactions: [{ from: 'angel', text: '지금 회의 들어가야 해서요… 대신 위키 Git 문서 5번 순서대로 하면 돼요!' }],
        },
      ],
      // "PR 봤어. 신입치곤 나쁘지 않네."
      'd-done': [
        {
          text: '감사합니다! 내일도 잘 부탁드립니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '내일 9시. 늦지 마.' }],
        },
        {
          text: '한결 팀장님이 많이 도와주셨어요.',
          effects: { devil: -3, angel: 5 },
          reactions: [
            { from: 'devil', text: '흠. 혼자서도 할 줄 알아야 해.' },
            { from: 'angel', text: '에이, 인턴님이 다 한 거예요. (실장님께 제 얘기 하셨다면서요?)' },
          ],
        },
      ],
      // "첫 PR 축하해요!"
      'a-done': [
        {
          text: '감사합니다! 덕분에 Git 흐름을 이해했어요.',
          effects: { angel: 5 },
          reactions: [{ from: 'angel', text: '그게 제일 중요해요. 내일은 SQL도 조금 봐둘까요?' }],
        },
        {
          text: '실장님이 무서워서 빨리 했어요',
          effects: { angel: 2, devil: -2 },
          reactions: [{ from: 'angel', text: '하하, 실장님도 속은 따뜻한 분이에요. 아마도요…?' }],
        },
      ],
    },
  },
}
