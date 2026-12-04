import { reactive } from 'vue'
import { commuteDust } from '../missions/commuteDust'
import { mainWorkspace } from './workspaces'
import { say, stamp, store } from './store'

/** The mission currently assigned at work. */
const def = commuteDust

/** What the bosses say as each step of today's mission is done. */
const story: Record<string, () => void> = {
  enter: () =>
    say('angel', '좋아요! main에서 바로 고치면 안 돼요. 작업용 브랜치부터 만들어요. `git switch -c fix/dust-grade`'),
  branch: () =>
    say(
      'angel',
      '브랜치 완성! `cat src/DustGrade.java`로 코드를 읽고, `code src/DustGrade.java`로 열어서 고쳐봐요. 주석에 적힌 환경부 기준과 비교해 보세요.',
    ),
  fix: () => say('angel', '고쳤네요! `git status`와 `git diff`로 확인한 다음 `git add`, `git commit -m "fix: ..."` 해봐요.'),
  commit: () => say('devil', '커밋했으면 올려야지. `git push origin <브랜치>`. 내 PC에만 있는 코드는 없는 코드야.'),
  push: () => {
    say('devil', '…PR 봤어. 신입치곤 나쁘지 않네. 내일은 이렇게 안 쉬울 거야.', 'd-done')
    say('angel', '첫 PR 축하해요! 🎉 민원도 잠잠해졌어요. 끝낸 업무는 `업무 기록실`에서 언제든 다시 해볼 수 있어요.', 'a-done')
    mission.completed = true
    recordWorkDone()
  },
}

export const mission = reactive({
  id: def.id,
  title: def.title,
  from: def.from,
  steps: def.steps.map(({ id, label }) => ({ id, label, done: false })),
  completed: false,
})

/** File the finished mission in the archive. */
function recordWorkDone() {
  if (store.records[def.id]) return
  store.records[def.id] = { doneAt: `Day 1 ${stamp()}`, runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
}

/** Restore step progress from a save game. */
export function restoreMission(done: boolean[], completed: boolean) {
  mission.steps.forEach((s, i) => (s.done = !!done[i]))
  mission.completed = completed
  if (completed) recordWorkDone() // saves from before the archive existed
}

let running: Promise<void> = Promise.resolve()

/** Re-evaluate mission progress; steps complete in order. */
export function checkMission(): Promise<void> {
  running = running.then(async () => {
    for (const [i, step] of def.steps.entries()) {
      if (mission.steps[i].done) continue
      if (!(await step.check(mainWorkspace))) break
      mission.steps[i].done = true
      story[step.id]?.()
    }
  })
  return running
}
