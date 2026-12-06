import { reactive, watch } from 'vue'
import type { PlayStat } from '../cloud/stats'
import { balance } from '../config/balance'
import { on } from './events'
import { store } from './store'

/**
 * Anonymous play statistics (익명 플레이 통계), the game's side: for each mission at work, how long
 * it took in game time, wrong tries, hints, and whether the answer had to be shown. Batched and
 * sent to /api/stats at the end of the day. Nothing that says who is playing is sent. The switch
 * is per device (like the sound settings), on by default, in the pause menu and the title settings.
 */

const SETTING = 'merge-conflict:stats'
const QUEUE = 'merge-conflict:stats-queue'
/** Sent when this many wait (otherwise at the end of the day). */
export const FLUSH_AT = 10
/** Kept at most while the server can't be reached. */
export const QUEUE_MAX = 200
const BATCH = 50

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export const playStats = reactive({
  on: read<{ on?: boolean }>(SETTING, {}).on !== false,
  queue: read<PlayStat[]>(QUEUE, []),
  /** The server has no stats route or database: stop trying for this session. */
  off: false,
  sending: false,
})

const keepQueue = () => localStorage.setItem(QUEUE, JSON.stringify(playStats.queue))

watch(
  () => playStats.on,
  (now) => {
    localStorage.setItem(SETTING, JSON.stringify({ on: now }))
    if (!now) {
      // Turning it off also drops what was waiting, and what is being counted.
      playStats.queue = []
      keepQueue()
      store.statsRun = {}
    }
  },
)

/** In-game minutes between two moments (a working day counts from 9:00 to 18:00). */
export function gameMinutes(from: { day: number; clock: number }, to: { day: number; clock: number }): number {
  const workday = balance.workEnd - balance.workStart
  return Math.max(0, (to.day - from.day) * workday + to.clock - from.clock)
}

function finish(missionId: string, failed: boolean) {
  const run = store.statsRun[missionId]
  delete store.statsRun[missionId]
  if (!playStats.on || !run) return
  playStats.queue.push({
    mission: missionId,
    minutes: gameMinutes(run, { day: store.career.day, clock: store.clock }),
    tries: run.tries,
    hints: run.hints,
    revealed: run.revealed,
    failed,
  })
  if (playStats.queue.length > QUEUE_MAX) playStats.queue.splice(0, playStats.queue.length - QUEUE_MAX)
  keepQueue()
  if (playStats.queue.length >= FLUSH_AT) void flushStats()
}

/** Send what is waiting (in batches). Resolves to how many were sent. */
export async function flushStats(): Promise<number> {
  if (!playStats.on || playStats.off || playStats.sending || !playStats.queue.length) return 0
  playStats.sending = true
  let sent = 0
  try {
    while (playStats.queue.length) {
      const batch = playStats.queue.slice(0, BATCH)
      const res = await fetch('/api/stats', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events: batch, build: __BUILD__ }),
      })
      if (res.status === 404 || res.status === 503) {
        playStats.off = true
        break
      }
      if (!res.ok) break
      playStats.queue.splice(0, batch.length)
      sent += batch.length
      keepQueue()
    }
  } catch {
    // Offline: try again at the end of the next day.
  } finally {
    playStats.sending = false
  }
  return sent
}

export function installPlayStatsRules() {
  on('mission.assigned', ({ missionId }) => {
    if (!playStats.on) return
    store.statsRun[missionId] = { day: store.career.day, clock: store.clock, tries: 0, hints: 0, revealed: false }
  })
  const bump = (missionId: string, f: (r: (typeof store.statsRun)[string]) => void) => {
    const run = store.statsRun[missionId]
    if (run) f(run)
  }
  on('mission.tried', ({ missionId }) => bump(missionId, (r) => (r.tries += 1)))
  on('mission.hinted', ({ missionId }) => bump(missionId, (r) => (r.hints += 1)))
  on('mission.revealed', ({ missionId }) => bump(missionId, (r) => (r.revealed = true)))
  on('mission.completed', ({ missionId }) => finish(missionId, false))
  on('incident.failed', ({ missionId }) => missionId && finish(missionId, true))
  on('day.ended', () => void flushStats())
}
