import { watch } from 'vue'
import { setPlayerName } from '../terminal/account'
import { enterGame } from './save'
import { takeEnter } from './slots'
import { store } from './store'

/**
 * The title screen opens on every page load, over the game of the slot in play (already loaded
 * behind it, with the clock stopped). After a slot action reloads the page, the game opens directly.
 */
export function openTitle() {
  // Commits are signed with the name of whoever plays this slot.
  watch(() => store.profile.name, setPlayerName, { immediate: true })
  if (takeEnter()) void enterGame()
  else store.title = true
}

const SEEN_KEY = 'merge-conflict:title-seen'

/** The opening reveal plays on the very first visit only (asked once per page load). */
export function firstTitleVisit(): boolean {
  const first = localStorage.getItem(SEEN_KEY) !== '1'
  localStorage.setItem(SEEN_KEY, '1')
  return first
}
