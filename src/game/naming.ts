import type { MissionDef } from '../missions/types'
import { isTraining } from '../missions/onboarding'
import { mainWorkspace } from './workspaces'
import { say, store } from './store'
import { emit } from './events'

/**
 * Names at work: what must be typed exactly is said when the work is handed out and stays on the
 * ticket; everything else (a new work branch, a commit's wording) is the player's to choose.
 */

/** Git work where the player cuts their own branch (the 입사 교육 names every branch for them). */
const usesGit = (def: MissionDef) => /Git/.test(def.skill) && !isTraining(def.id)

/** The line the boss adds when handing out work, or null if nothing has a fixed name. */
export function namingLine(def: MissionDef): string | null {
  if (!def.names?.length) return null
  // A lesson's own words already carry every name: saying them twice only makes it longer.
  const told = def.story.assign.map((l) => l.text).join(' ')
  if (isTraining(def.id) && def.names.every((n) => told.includes(n.split('/').at(-1)!))) return null
  const list = def.names.map((n) => `\`${n}\``).join(', ')
  // Most names in a lesson are there already (a table, a file): nobody else looks for them.
  if (isTraining(def.id)) return `이번 교육에서 쓰는 이름이에요: ${list}.`
  // The player outranks him once they are CTO.
  if (def.from === 'devil' && store.career.rank === 'cto')
    return `이름은 이대로 써 주십쇼: ${list}. 다들 이 이름으로 찾습니다.`
  if (def.from === 'devil') {
    const free = usesGit(def) ? ' 새로 따는 작업 브랜치 이름은 알아서 지어.' : ''
    return `이름은 이대로 써: ${list}. 다들 이 이름으로 찾는다.${free}`
  }
  const free = usesGit(def) ? ' 새로 만드는 작업 브랜치 이름은 편하게 지어도 돼요.' : ''
  return `이름은 이대로 써 주세요: ${list}. 다른 사람이 이 이름으로 찾아요.${free}`
}

/** What the ticket says about names. */
export function namingNote(def: MissionDef): { fixed: string[]; free: string | null } {
  return {
    fixed: def.names ?? [],
    free: usesGit(def) ? '새 작업 브랜치 이름은 자유예요' : null,
  }
}

/**
 * The first step that is not passing may know why (a branch cut from the wrong place).
 * 한결 팀장 says it once per mission and reason, so a silent block gets a reason.
 */
export async function explainStuck(def: MissionDef, doneUpTo: number) {
  const step = def.steps[doneUpTo]
  if (!step?.stuck) return
  const reason = await step.stuck(mainWorkspace)
  if (!reason) return
  const key = `${def.id}:${step.id}:${reason}`
  if (store.nudged.includes(key)) return
  store.nudged.push(key)
  emit('mission.stuck', { missionId: def.id })
  say('angel', reason)
}
