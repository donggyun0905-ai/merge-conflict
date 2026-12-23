import { balance } from '../config/balance'
import { missionById } from '../missions'
import { carryDone, FORK_PROMPT, HELL_FORK_PROMPT } from '../missions/fork'
import type { ForkWay } from '../missions/fork'
import { on } from './events'
import { randomFrom } from './officeLife'
import { say, store } from './store'
import { asHandedOut, assign } from './work'

/**
 * 두 상사의 길 (G-9f). Some work (MissionDef.fork) is handed out with a question from 마도진:
 * ship it today, or (as 한결 says) write a test first. The answer is a reply in 마도진's room:
 *
 * - 한결's way: the mission gets one more step, the test (missions/fork.ts forkVariant).
 * - 마도진's way, or no answer by the time the work is done: no extra step, but with the mission's
 *   `chance` (rolled from the save, so loading again does not change it) the same work comes back
 *   `balance.fork.afterDays` days later as its follow-up bug.
 */

/** Whether the untested change of `missionId` breaks later, fixed for this save. */
export function followUpComes(missionId: string): boolean {
  const f = missionById[missionId]?.fork
  if (!f) return false
  return randomFrom(`fork:${store.profile.name ?? ''}:${missionId}`)() < f.chance
}

/** Pick the way for the work at hand (once); the steps done so far keep their marks. */
export function chooseWay(missionId: string, way: ForkWay) {
  const def = missionById[missionId]
  if (!def?.fork || store.work.current !== missionId || store.work.completed) return
  if (store.fork.way[missionId]) return
  const black = !!store.work.black
  const before = asHandedOut(def, black, undefined)
  store.fork.way[missionId] = way
  store.work.done = carryDone(before, store.work.done, asHandedOut(def, black, way))
}

/** Asked by 마도진; by 한결 when 마도진 is already waiting on another answer (one prompt per room). */
const ASK = {
  // The work itself may come from 한결, so he names it.
  devil: (work: string) =>
    `「${work}」 이거 오늘 안에 올려. 테스트는 나중에 써도 돼. (한결 팀장은 테스트부터 쓰자고 할 거야. 어떻게 할지 답해.)`,
  angel: () =>
    '실장님은 오늘 바로 올리라고 하시는데, 저는 고친 걸 지켜 줄 테스트를 같이 넣는 걸 권해요. 한 단계 더 들어요. 어떻게 할래요?',
} as const

export function installForkRules() {
  on('mission.assigned', ({ missionId }) => {
    const def = missionById[missionId]
    if (!def?.fork || store.fork.way[missionId]) return
    const room = store.pending.devil ? 'angel' : 'devil'
    if (def.fork.ask)
      say(room, room === 'devil' ? def.fork.ask : `실장님 말씀이에요. “${def.fork.ask}”`, HELL_FORK_PROMPT)
    else say(room, ASK[room](def.title), FORK_PROMPT)
  })
  on('reply.sent', ({ promptId, index }) => {
    if ((promptId !== FORK_PROMPT && promptId !== HELL_FORK_PROMPT) || !store.work.current) return
    chooseWay(store.work.current, index === 0 ? 'angel' : 'devil')
  })
  on('mission.completed', ({ missionId }) => {
    const f = missionById[missionId]?.fork
    if (!f) return
    // Not answered: it went out the quick way.
    const way = (store.fork.way[missionId] ??= 'devil')
    if (way !== 'devil' || !followUpComes(missionId)) return
    if (store.records[f.followUp] || store.fork.due.some((d) => d.mission === f.followUp)) return
    store.fork.due.push({ mission: f.followUp, day: store.career.day + balance.fork.afterDays })
  })
  on('day.started', ({ day }) => {
    const now = store.fork.due.filter((d) => d.day <= day)
    if (!now.length) return
    store.fork.due = store.fork.due.filter((d) => d.day > day)
    for (const d of now) assign(d.mission)
  })
}
