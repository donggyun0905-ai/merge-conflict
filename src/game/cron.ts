import { tickCron } from '../cron/cron'
import { cronRunner } from '../cron/runner'
import { dateOfDay } from '../data/calendar'
import { on } from './events'
import { store } from './store'
import { mainWorkspace } from './workspaces'
import { practice, practiceWorkspace } from './practice'

/**
 * cron on the work PC (docs/GAPS_PLAN.md G-7c, cron/cron.ts) runs on game time: each game minute at
 * work, and in the morning for the night that passed (the PC stays on overnight), so a `0 3 * * *`
 * job has run by the time the player sits down. Runs are queued one after another: a job writes
 * files, and two at once would race on the same folders.
 */

/** The game's clock as a UTC time: today's date plus the minute of the day. */
export function gameNow(day = store.career.day, minute = store.clock): number {
  const d = dateOfDay(day)
  return Date.UTC(d.year, d.month - 1, d.date) + minute * 60_000
}

let queue: Promise<unknown> = Promise.resolve()
function later(job: () => Promise<unknown>) {
  queue = queue.then(job).catch(() => {})
  return queue
}

export function syncCron(now = gameNow()) {
  const ws = mainWorkspace
  return later(async () => {
    const ran = await tickCron(ws.disk, now, cronRunner(ws))
    if (ran.length) await ws.afterChange()
  })
}

/**
 * The practice PC (기록실) has no game clock: while a replay runs, its cron moves one minute a real
 * second from 09:00, so the cron lesson's every-2-minutes line runs within seconds there too.
 */
let practiceRun = -1
let practiceNow = 0
function tickPractice() {
  if (practice.status !== 'running') return
  if (practice.runId !== practiceRun) {
    practiceRun = practice.runId
    practiceNow = gameNow(1, 9 * 60)
  }
  practiceNow += 60_000
  const now = practiceNow
  void later(async () => {
    const ran = await tickCron(practiceWorkspace.disk, now, cronRunner(practiceWorkspace))
    if (ran.length) await practiceWorkspace.afterChange()
  })
}

export function installCronRules() {
  on('day.started', ({ day }) => void syncCron(gameNow(day, store.clock)))
  on('clock.tick', ({ minute }) => void syncCron(gameNow(store.career.day, minute)))
  if (typeof window !== 'undefined') window.setInterval(tickPractice, 1000)
}
