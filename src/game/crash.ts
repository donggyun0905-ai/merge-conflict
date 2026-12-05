import { reactive } from 'vue'
import type { App } from 'vue'
import { store } from './store'

/**
 * Errors nobody would otherwise hear about: anything the game did not catch opens a screen that
 * says so, and the player may send a report (the error, the build and the screen; nothing else).
 */
export const crash = reactive({
  open: false,
  message: '',
  stack: '',
  place: '',
  /** Errors since the screen was last closed (only the first is shown). */
  count: 0,
  report: 'idle' as 'idle' | 'sending' | 'sent' | 'failed',
})

/** Noise that is not the game's fault: the browser, extensions, a dropped connection. */
const IGNORED = [
  /ResizeObserver loop/,
  /^Script error\.?$/,
  /Failed to fetch|NetworkError|Load failed|network connection was lost/i,
  /AbortError|The user aborted|signal is aborted/i,
  /dynamically imported module|Importing a module script failed/i,
]

const textOf = (err: unknown): { message: string; stack: string } => {
  if (err instanceof Error) return { message: `${err.name}: ${err.message}`, stack: err.stack ?? '' }
  if (typeof err === 'string') return { message: err, stack: '' }
  try {
    return { message: JSON.stringify(err) ?? String(err), stack: '' }
  } catch {
    return { message: String(err), stack: '' }
  }
}

/** Whether an error should open the screen (not noise, and from the game's own files). */
export function worthShowing(err: unknown, file?: string): boolean {
  const { message } = textOf(err)
  if (!message || IGNORED.some((r) => r.test(message))) return false
  // Browser extensions run in the page too; their errors come from their own files.
  if (file && /^(chrome|moz|safari)-extension:/.test(file)) return false
  return true
}

/** Which screen the player was on. */
const placeNow = () => (store.title ? 'title' : store.view)

export function showCrash(err: unknown, file?: string) {
  if (!worthShowing(err, file)) return
  crash.count += 1
  if (crash.open) return
  const { message, stack } = textOf(err)
  Object.assign(crash, { open: true, message, stack, place: placeNow(), report: 'idle' })
  console.error(err)
}

export function closeCrash() {
  crash.open = false
  crash.count = 0
}

/** What a report sends (shown to the player before sending). */
export const reportBody = () => ({
  message: crash.message,
  stack: crash.stack,
  build: __BUILD__,
  place: crash.place,
})

export async function sendReport() {
  if (crash.report === 'sending' || crash.report === 'sent') return
  crash.report = 'sending'
  try {
    const res = await fetch('/api/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(reportBody()),
    })
    crash.report = res.ok ? 'sent' : 'failed'
  } catch {
    crash.report = 'failed'
  }
}

/** Catch what Vue, scripts and promises let fall. */
export function setupCrashReporting(app: App) {
  app.config.errorHandler = (err) => showCrash(err)
  window.addEventListener('error', (e) => showCrash(e.error ?? e.message, e.filename))
  window.addEventListener('unhandledrejection', (e) => showCrash(e.reason))
}
