import type { MissionDef } from '../missions/types'
import { HOME } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { isTraining } from '../missions/onboarding'
import { mainWorkspace } from './workspaces'
import { onBlack } from './black'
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
  // At the subsidiary he is polite, and no kinder for it.
  if (def.from === 'devil' && onBlack()) return `이름은 이대로 써요: ${list}. 다르면 못 찾은 걸로 할게요.`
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
 * A step that asks for a named file (a list, a report) and does not say itself why it is not
 * passing: once every file it names is written, the player hears that they were read and are not
 * right yet. The line count is in the words, so a changed file is answered again.
 */
export async function handedInWrong(def: MissionDef, at: number, ws: Workspace): Promise<string | null> {
  // A lesson's names are mostly files it starts with.
  if (isTraining(def.id)) return null
  const nameOf = (path: string) => path.split('/').at(-1)!
  const earlier = def.steps.slice(0, at).map((s) => s.label)
  const files = (def.names ?? []).filter(
    (n) =>
      /^[~/].*\.(csv|txt|md)$/.test(n) &&
      def.steps[at]!.label.includes(nameOf(n)) &&
      !earlier.some((label) => label.includes(nameOf(n))),
  )
  if (!files.length) return null
  const said: string[] = []
  for (const file of files) {
    const text = await ws.disk.readText(file.replace(/^~/, HOME)).catch(() => '')
    if (!text.trim()) return null
    said.push(`\`${file}\` (지금 ${text.trim().split('\n').length}줄)`)
  }
  const docs = files.every((f) => f.endsWith('.md'))
  return `${said.join(', ')} 를 봤는데 ${docs ? '아직 빠진 게 있어요' : '아직 맞지 않아요'}. 할 일에 적힌 것과 하나씩 견줘 봐요.`
}

/**
 * The first step that is not passing may know why (a branch cut from the wrong place).
 * 한결 팀장 says it once per mission and reason, so a silent block gets a reason.
 */
export async function explainStuck(def: MissionDef, doneUpTo: number, ws: Workspace = mainWorkspace) {
  const step = def.steps[doneUpTo]
  if (!step) return
  const reason = step.stuck ? await step.stuck(ws) : await handedInWrong(def, doneUpTo, ws)
  if (!reason) return
  const key = `${def.id}:${step.id}:${reason}`
  if (store.nudged.includes(key)) return
  store.nudged.push(key)
  emit('mission.stuck', { missionId: def.id })
  say('angel', reason)
}
