import { reactive } from 'vue'

/**
 * The game as an installable web app: the service worker (public/sw.js) keeps its files for
 * offline play, and the browser's install offer is kept so the title screen can show a button.
 */

/** Chrome's install offer (not in the DOM types yet). */
interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const pwa = reactive({
  /** The browser offered to install and the game is not installed yet. */
  canInstall: false,
  /** Running as the installed app (its own window). */
  installed: false,
})

let offer: InstallPrompt | null = null

export function setupPwa() {
  if (typeof window === 'undefined') return
  pwa.installed = window.matchMedia?.('(display-mode: standalone)').matches ?? false
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the offer for our own button instead of the browser's mini bar.
    e.preventDefault()
    offer = e as InstallPrompt
    pwa.canInstall = true
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    pwa.canInstall = false
    pwa.installed = true
  })
  // Only the built game registers it: during development every file changes all the time.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
  }
}

/** Show the browser's install dialog. True if the player installed. */
export async function installApp(): Promise<boolean> {
  if (!offer) return false
  const o = offer
  offer = null
  pwa.canInstall = false
  await o.prompt()
  const { outcome } = await o.userChoice
  return outcome === 'accepted'
}
