import { computed } from 'vue'
import { balance } from '../config/balance'
import { cast } from '../data/blackCast'
import { incidentById, incidents } from '../data/incidents'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import type { IncidentDef } from '../data/incidents'
import type { BossId } from '../data/messages'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import type { Workspace } from '../terminal/workspace'
import { emit, on } from './events'
import { expertFor } from '../data/staff'
import { solutionLines } from './solution'
import { explainStuck } from './naming'
import { adjustAffinity, note, post, say, store } from './store'
import { workingNow } from './leave'
import { onPath } from './path'
import { careerHire, incidentGapDays, neverGiven, workEnd } from './black'
import { earn, won } from './wallet'
import { mainWorkspace } from './workspaces'

/** Where emergencies happen (tests swap in their own workspace). Read lazily: workspaces.ts imports this module. */
let override: Workspace | null = null
const ws = () => override ?? mainWorkspace
export function useIncidentWorkspace(w: Workspace) {
  override = w
}

export const activeIncident = computed<{ def: IncidentDef; mission: MissionDef } | null>(() => {
  const def = store.incident && incidentById[store.incident.id]
  const mission = def && missionById[def.missionId]
  return def && mission ? { def, mission } : null
})

/** In-game minutes left on the current emergency. */
export const minutesLeft = computed(() => (store.incident ? Math.max(0, store.incident.deadline - store.clock) : 0))

let starting = false
/** One is being laid out right now (the whole-run test waits for it). */
export const incidentStarting = () => starting

/** Something breaks: set up the damage and hand the player the fix. */
export async function startIncident(id: string): Promise<boolean> {
  const def = incidentById[id]
  const mission = def && missionById[def.missionId]
  if (!def || !mission || store.incident || starting) return false
  starting = true
  try {
    if (store.incidentLog[id] === 'failed')
      for (const file of def.again ?? [])
        await ws()
          .disk.pfs.unlink(file)
          .catch(() => {})
    // At work, damage is added to the player's own disk (not a fresh copy).
    await (mission.prepareWork ?? mission.setup)(ws().disk)
    await mission.setupDb?.(ws().db)
  } catch (e) {
    // The player may have thrown away what it needs (a repository): put it off, or it would hold up every other one.
    console.error(`긴급 상황 준비 실패: ${id}`, e)
    store.incidentLog[id] = 'failed'
    store.incidentFailedDay[id] = store.career.day
    return false
  } finally {
    starting = false
  }
  store.incident = {
    id,
    startedAt: store.clock,
    deadline: Math.min(balance.lastMinute, store.clock + def.limitMinutes),
    done: mission.steps.map(() => false),
  }
  store.lastIncidentDay = store.career.day
  // Monitoring sees it first: the Alertmanager page lands in the on-call person's room before anyone writes.
  if (def.alert)
    say('taesik', `[FIRING:1] ${def.alert.name} (severity=page)\n${def.alert.detail}\nAlertmanager → oncall-pager`)
  if (store.incidentLog[id] === 'failed') {
    post({
      from: 'angel',
      text: '지난번에 놓쳤던 그 장애가 또 터졌어요! 그때 받은 풀이 기억나죠? 이번엔 직접 막아 봐요.',
    })
  }
  if (mission.tool === 'sql') store.flags.dbAccess = true
  store.banner = { kicker: '긴급 상황', title: mission.title.replace(/^\s*/, '') }
  emit('incident.started', { incidentId: id })
  emit('mission.assigned', { missionId: mission.id })
  return true
}

function applyEffects(effects: Partial<Record<BossId, number>>) {
  for (const [boss, delta] of Object.entries(effects) as [BossId, number][]) adjustAffinity(boss, delta)
}

function resolve() {
  const active = activeIncident.value
  if (!active || !store.incident) return
  const { def, mission } = active
  store.incident = null
  store.incidentLog[def.id] = 'resolved'
  emit('mission.completed', { missionId: mission.id })
  earn(def.reward, '긴급 대응 수당')
  note('angel', `긴급 대응 수당 +${won(def.reward)}`)
  applyEffects(def.success)
  emit('incident.resolved', { incidentId: def.id })
}

/** Time ran out (or the player went home): someone else cleans up. */
export async function failIncident() {
  const active = activeIncident.value
  if (!active || !store.incident) return
  const { def, mission } = active
  store.incident = null
  store.incidentLog[def.id] = 'failed'
  store.incidentFailedDay[def.id] = store.career.day
  def.failLines.forEach(post)
  applyEffects(def.failure)
  // Once it is over, the person who cleaned it up walks the player through what they did.
  say(
    expertFor(mission.skill).id,
    [
      `「${mission.title.trim()}」 건은 제가 마무리했어요. 다음에 같은 일이 생기면 이렇게 하면 돼요.`,
      ...solutionLines(mission),
      '기록실에서 같은 상황을 다시 연습해 볼 수 있어요. 막히면 언제든 물어봐요.',
    ].join('\n'),
  )
  // The infra team restores everything, so the company keeps working.
  await def.recover?.(ws().disk)
  for (const step of mission.solution)
    for (const sql of step.sql ?? [])
      await ws()
        .db.exec(sql)
        .catch(() => {})
  emit('incident.failed', { incidentId: def.id, missionId: mission.id })
}

let running: Promise<void> = Promise.resolve()

/** Re-check the emergency's steps against the real state; called after every command and query. */
export function checkIncident(): Promise<void> {
  running = running
    .then(async () => {
      const active = activeIncident.value
      const now = store.incident
      if (!active || !now) return
      const { mission } = active
      for (const [i, step] of mission.steps.entries()) {
        if (now.done[i]) continue
        const ok = await step.check(ws())
        // Time ran out (or the player left) while this was being checked: nothing to mark any more.
        if (store.incident !== now) return
        if (!ok) {
          await explainStuck(mission, i, ws()).catch(() => {})
          break
        }
        now.done[i] = true
        emit('mission.step', { missionId: mission.id, stepId: step.id })
        for (const o of active.def.orders ?? []) if (o.after === i + 1) say('devil', o.text)
      }
      if (store.incident === now && now.done.every(Boolean)) resolve()
    })
    // One failed check must not stop every later one: no emergency could be solved until a reload.
    .catch((e) => console.error('긴급 상황 확인 실패', e))
  return running
}

/** Not resolved yet: never happened, or failed long enough ago to come back. */
export function canHappen(id: string): boolean {
  const log = store.incidentLog[id]
  if (!log) return true
  if (log === 'resolved') return false
  return store.career.day >= (store.incidentFailedDay[id] ?? 0) + balance.incidents.retryAfterDays
}

const rankIndex = (id: RankId) => ranks.findIndex((r) => r.id === id)

/** May this emergency happen today (leaving out the time of day)? */
export const eligible = (i: IncidentDef) =>
  canHappen(i.id) &&
  (!i.hell || cast.black) &&
  !(careerHire() && store.career.day < balance.black.firstIncidentDay) &&
  store.career.day >= i.minDay &&
  (!i.after || !!store.records[i.after] || neverGiven(i.after)) &&
  (!i.minRank || rankIndex(store.career.rank) >= rankIndex(i.minRank))
/** 지옥회사's own come first (they are only eligible there). */
const byTurn = [...incidents].sort((a, b) => Number(!!b.hell) - Number(!!a.hell))
const atWork = (m: number) => m >= balance.workStart && m < workEnd()

export function installIncidentRules() {
  on('clock.tick', ({ minute }) => {
    if (store.incident) {
      if (minute >= store.incident.deadline) void failIncident()
      return
    }
    // No incidents at your own company: there is no service running yet.
    if (store.home.at || store.visit || !atWork(minute) || !workingNow(minute) || onPath('founder')) return
    // One fight at a time: nothing else breaks out during a boss fight (game/boss.ts).
    if (store.boss.id && store.boss.id === store.work.current && store.boss.lostDay === null) return
    // A 골든 타임 already came today: one rush a day.
    if (store.golden.lastDay === store.career.day || store.hellRush.lastDay === store.career.day) return
    if (store.lastIncidentDay && store.career.day - store.lastIncidentDay < incidentGapDays()) return
    const can = byTurn.filter(eligible)
    // A day with one of 지옥회사's own waits for it, or an ordinary one earlier in the morning would always win.
    const due = can[0]?.hell ? can[0] : can.find((i) => minute >= i.startAt)
    if (due && minute >= due.startAt) void startIncident(due.id)
  })

  // Walking out on an emergency counts as not fixing it.
  on('day.ended', () => {
    if (store.incident) void failIncident()
  })
}
