import git from 'isomorphic-git'
import { reactive } from 'vue'
import { REPO_DIR, fs, readText } from '../terminal/fs'
import { readAtRef } from '../terminal/git'
import { DUST_GRADE_PATH } from '../terminal/seed'
import { say, store } from './store'

// "좋음" must be 0~30 (환경부 PM10 기준).
const FIXED = /pm10\s*<=\s*30\s*\)\s*return\s*"좋음"/
const BUGGY = /pm10\s*<=\s*80\s*\)\s*return\s*"좋음"/
const isFixed = (src: string | null) => !!src && FIXED.test(src) && !BUGGY.test(src)

async function branchName(): Promise<string | undefined> {
  return (await git.currentBranch({ fs, dir: REPO_DIR })) ?? undefined
}

interface Step {
  id: string
  label: string
  check: () => Promise<boolean>
  onDone: () => void
}

const steps: Step[] = [
  {
    id: 'enter',
    label: '저장소로 이동하기',
    check: async () => store.cwd === REPO_DIR || store.cwd.startsWith(REPO_DIR + '/'),
    onDone: () =>
      say('angel', '좋아요! main에서 바로 고치면 안 돼요. 작업용 브랜치부터 만들어요. `git switch -c fix/dust-grade`'),
  },
  {
    id: 'branch',
    label: '작업 브랜치 만들기',
    check: async () => {
      const b = await branchName()
      return !!b && b !== 'main'
    },
    onDone: () =>
      say(
        'angel',
        '브랜치 완성! `cat src/DustGrade.java`로 코드를 읽고, `code src/DustGrade.java`로 열어서 고쳐봐요. 주석에 적힌 환경부 기준과 비교해 보세요.',
      ),
  },
  {
    id: 'fix',
    label: '버그 수정하고 저장하기',
    check: async () => {
      try {
        return isFixed(await readText(`${REPO_DIR}/${DUST_GRADE_PATH}`))
      } catch {
        return false
      }
    },
    onDone: () =>
      say('angel', '고쳤네요! `git status`와 `git diff`로 확인한 다음 `git add`, `git commit -m "fix: ..."` 해봐요.'),
  },
  {
    id: 'commit',
    label: '수정 내용 커밋하기',
    check: async () => {
      const b = await branchName()
      return !!b && b !== 'main' && isFixed(await readAtRef(REPO_DIR, b, DUST_GRADE_PATH))
    },
    onDone: () => say('devil', '커밋했으면 올려야지. `git push origin <브랜치>`. 내 PC에만 있는 코드는 없는 코드야.'),
  },
  {
    id: 'push',
    label: '원격 저장소에 push 하기',
    check: async () => {
      for (const p of store.pushes) {
        try {
          const { blob } = await git.readBlob({ fs, dir: REPO_DIR, oid: p.oid, filepath: DUST_GRADE_PATH })
          if (isFixed(new TextDecoder().decode(blob))) return true
        } catch {
          /* file missing in that commit */
        }
      }
      return false
    },
    onDone: () => {
      say('devil', '…PR 봤어. 신입치곤 나쁘지 않네. 내일은 이렇게 안 쉬울 거야.', 'd-done')
      say('angel', '첫 PR 축하해요! 🎉 민원도 잠잠해졌어요. 오늘 업무는 여기까지예요.', 'a-done')
      mission.completed = true
    },
  },
]

export const mission = reactive({
  title: '맑은 출근길 미세먼지 등급 버그 수정',
  from: 'devil' as const,
  steps: steps.map(({ id, label }) => ({ id, label, done: false })),
  completed: false,
})

/** Restore step progress from a save game. */
export function restoreMission(done: boolean[], completed: boolean) {
  mission.steps.forEach((s, i) => (s.done = !!done[i]))
  mission.completed = completed
}

let running: Promise<void> = Promise.resolve()

/** Re-evaluate mission progress; steps complete in order. */
export function checkMission(): Promise<void> {
  running = running.then(async () => {
    for (const [i, step] of steps.entries()) {
      if (mission.steps[i].done) continue
      if (!(await step.check())) break
      mission.steps[i].done = true
      step.onDone()
    }
  })
  return running
}
