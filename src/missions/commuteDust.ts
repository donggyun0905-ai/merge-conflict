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
  wiki: 'Git 기초',
  parSeconds: 240,
  parCommands: 10,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
  },

  steps: [
    {
      id: 'enter',
      label: '저장소로 이동하기',
      hint: '`cd commute-app` 으로 저장소 폴더에 들어가요. 어디 있는지 모르겠으면 `ls`.',
      check: async (ws) => ws.cwd === REPO_DIR || ws.cwd.startsWith(REPO_DIR + '/'),
    },
    {
      id: 'branch',
      label: '작업 브랜치 만들기',
      hint: 'main에서 바로 고치면 안 돼요. `git switch -c fix/dust-grade`',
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
            const { blob } = await git.readBlob({ fs: ws.disk.fs, dir: REPO_DIR, oid: p.oid, filepath: DUST_GRADE_PATH })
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
}
