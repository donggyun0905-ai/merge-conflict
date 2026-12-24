import { computed, reactive } from 'vue'
import { balance } from '../config/balance'
import { bossByMission } from '../data/bosses'
import type { BossDef, BossTrap } from '../data/bosses'
import { missionById } from '../missions'
import { holdsIn, putBack, startOver } from '../missions/black/kit'
import { inPlay } from '../missions/black/deal'
import { bossSpecs } from '../missions/boss'
import { color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { adjustCondition } from './condition'
import { on } from './events'
import { store } from './store'
import { hasOpenWork, workPrepared } from './work'

/**
 * 보스전 (docs/HELL_PLAN.md): a promotion task at the hell company with someone standing in front of it.
 * The work is an ordinary mission on the real terminal and database, judged as always (work.ts), so any
 * way that gets there is a hit. What the fight adds:
 *
 * - The boss's HP is the steps left. He gives orders as each step begins, often bad ones.
 * - Doing what he says springs a trap: he heals, the player loses one 정신력 and is told why, and what
 *   broke is put back. A mistyped or useless command costs nothing.
 * - At 0 정신력 the fight is lost for the day; the next morning it starts over from the first step.
 */
const B = () => balance.boss
const specOf = (id: string) => inPlay(bossSpecs.find((s) => s.id === id)!)

/** The full-screen moments: he appears, a trap springs, the player loses, the player wins. */
export const newBossScene = () =>
  reactive({
    kind: null as 'intro' | 'trap' | 'lose' | 'win' | null,
    boss: null as BossDef | null,
    trap: null as BossTrap | null,
    /** Counts hits and hurts, so the bar can shake on each. */
    hits: 0,
    hurts: 0,
  })
export const bossScene = newBossScene()

function show(kind: 'intro' | 'trap' | 'lose' | 'win', boss: BossDef, trap: BossTrap | null = null) {
  Object.assign(bossScene, { kind, boss, trap })
  store.examOpen = true
}

/** Leave a full-screen moment (losing shows after the trap that did it). */
export function closeBossScene() {
  const boss = bossScene.boss
  if (bossScene.kind === 'trap' && boss && store.boss.lostDay !== null) return show('lose', boss)
  bossScene.kind = null
  bossScene.trap = null
  store.examOpen = false
}

/** A fight as the bar and the `boss` command show it (here, and in a rematch: game/rematch.ts). */
export interface Fight {
  boss: BossDef
  hp: number
  step: number
  steps: number
  mind: number
  lost: boolean
  line: string
}

export function fightNow(boss: BossDef, done: boolean[], mind: number, traps: string[], lost: boolean): Fight {
  const steps = missionById[boss.missionId]!.steps.length
  const step = done.filter(Boolean).length
  return {
    boss,
    hp: Math.min(100, Math.round(((steps - step) / steps) * 100) + traps.length * B().healPerTrap),
    step,
    steps,
    mind,
    lost,
    line: lost ? boss.lose : (boss.orders[step] ?? ''),
  }
}

/** The fight on the desktop now: null when there is none, or it was lost today. */
export const fight = computed(() => {
  const b = store.boss
  const boss = b.id ? bossByMission[b.id] : undefined
  if (!boss || store.work.current !== b.id || !hasOpenWork()) return null
  return fightNow(boss, store.work.done, b.mind, b.traps, b.lostDay !== null)
})

function begin(id: string) {
  const boss = bossByMission[id]
  if (!boss) return
  Object.assign(store.boss, { id, mind: B().mind, traps: [], lostDay: null, tries: store.boss.tries + 1 })
  show('intro', boss)
}

/** The fight is lost for today. */
function lose() {
  store.boss.lostDay = store.career.day
  adjustCondition(-B().loseCondition)
}

/** Won without walking into one trap, at work or in a rematch: 완승, shown on the 기록실's card. */
export function wonFlawless(id: string) {
  // A save from before this was kept has no list.
  store.boss.flawless ??= []
  if (!store.boss.flawless.includes(id)) store.boss.flawless.push(id)
}

/** Step back before 정신력 runs out: lost for today, everything new tomorrow (also the way out of a wrecked folder). */
export function giveUp() {
  const now = fight.value
  if (!now || now.lost) return
  lose()
  show('lose', now.boss)
}

let checking: Promise<void> = Promise.resolve()
/** After every command, save and query: did the player just do what the boss said? One look at a time. */
export function checkBoss(ws: Workspace): Promise<void> {
  if (!fight.value) return checking
  // Until the job is laid out its files are missing for no fault of the player's.
  checking = checking
    .then(workPrepared)
    .then(() => springTraps(ws))
    .catch((e) => console.error('보스전 확인 실패', e))
  return checking
}

/** The trap the player has just walked into, if any, with what it broke put back. */
export async function trapSprung(ws: Workspace, boss: BossDef): Promise<BossTrap | null> {
  for (const trap of boss.traps) {
    if (!(await holdsIn(ws, boss.missionId, trap.when))) continue
    await putBack(ws, specOf(boss.missionId), trap.back)
    return trap
  }
  return null
}

async function springTraps(ws: Workspace): Promise<void> {
  const now = fight.value
  if (!now || now.lost) return
  const trap = await trapSprung(ws, now.boss)
  if (!trap) return
  store.boss.traps.push(trap.id)
  store.boss.mind = Math.max(0, store.boss.mind - 1)
  bossScene.hurts++
  if (store.boss.mind === 0) lose()
  show('trap', now.boss, trap)
}

/** The morning after a lost fight: everything back in place, from the first step. */
async function tryAgain(ws: Workspace) {
  const id = store.boss.id
  if (!id || store.boss.lostDay === null || store.work.current !== id) return
  await startOver(ws, specOf(id))
  store.work.done = store.work.done.map(() => false)
  begin(id)
}

let morning: Promise<void> = Promise.resolve()
/** Resolves once a lost fight has been laid out again (tests wait for it). */
export const bossReady = () => morning

const BOSS_HELP =
  '사용법: boss (싸움이 어디까지 왔는지) · boss log (걸린 함정과 까닭) · boss retreat (물러나고 다음에 처음부터)'

/** The `boss` command: the same fight as the bar over the desktop. */
export const runBoss = async (_ws: Workspace, args: string[], io: TermIO): Promise<boolean> =>
  bossCommand(fight.value, store.boss.traps, giveUp, '내일 아침', args, io)

/** The command for a fight: `again` says when a lost one can be fought again. */
export function bossCommand(
  now: Fight | null,
  traps: string[],
  retreat: () => void,
  again: string,
  args: string[],
  io: TermIO,
): boolean {
  if (args[0] === 'help' || args[0] === '-h' || args[0] === '--help') return (println(io, BOSS_HELP), true)
  if (!now) return (println(io, 'boss: 지금은 싸우는 보스가 없어요'), false)
  if (args[0] === 'log') {
    const seen = now.boss.traps.filter((t) => traps.includes(t.id))
    println(io, seen.length ? seen.map((t) => `· ${t.lesson}`).join('\n') : '아직 걸린 함정이 없어요.')
    return true
  }
  if (args[0] === 'retreat') {
    if (now.lost) return (println(io, `boss: 이미 졌어요. ${again} 처음부터 다시 싸워요`), false)
    retreat()
    println(io, `물러났어요. ${again} 처음부터 다시 싸워요.`)
    return true
  }
  if (args.length) return (println(io, BOSS_HELP), false)
  const width = 24
  const full = Math.round((now.hp / 100) * width)
  println(io, `${now.boss.title} ${now.boss.name}`)
  println(io, `  체력   ${color.red('█'.repeat(full))}${'░'.repeat(width - full)} ${now.hp}`)
  println(io, `  정신력 ${now.mind} / ${B().mind}`)
  println(io, `  단계   ${now.step} / ${now.steps}  ${missionById[now.boss.missionId]!.steps[now.step]?.label ?? ''}`)
  println(io, now.lost ? `  졌어요. ${again} 처음부터 다시 싸워요.` : `  "${now.line}"`)
  return true
}

/** The mission's folder is on the work PC's own disk; workspaces.ts imports this file, so it is read late. */
const mainWs = async () => (await import('./workspaces')).mainWorkspace

export function installBossRules() {
  on('mission.assigned', ({ missionId }) => {
    // Emergencies are announced the same way: only work handed out starts a fight.
    if (store.work.current === missionId) begin(missionId)
  })
  on('mission.step', ({ missionId }) => {
    if (store.boss.id === missionId && bossByMission[missionId]) bossScene.hits++
  })
  on('mission.completed', ({ missionId }) => {
    const boss = bossByMission[missionId]
    if (!boss || store.boss.id !== missionId) return
    if (!store.boss.beaten.includes(missionId)) store.boss.beaten.push(missionId)
    if (!store.boss.traps.length) wonFlawless(missionId)
    store.boss.id = null
    show('win', boss)
  })
  on('day.started', () => {
    if (store.boss.lostDay === null) return
    morning = mainWs()
      .then(tryAgain)
      .catch((e) => console.error('보스전 다시 준비 실패', e))
  })
}
