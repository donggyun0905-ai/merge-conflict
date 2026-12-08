import { computed, reactive } from 'vue'
import { accessoryUnlocked, outfitUnlocked, outfitsFrom, validLook } from '../data/looks'
import type { Look } from '../data/looks'
import type { RankId } from '../data/ranks'
import { on } from './events'
import { say, store } from './store'

/** The player's look as drawn: always made of known parts and an outfit their rank allows. */
/** Hard missions cleared in this save (two outfits are earned there). */
/** Board missions cleared (a company's job, `co-…`, does not count). */
export const hardCleared = () => Object.keys(store.hard.cleared).filter((id) => !id.startsWith('co-')).length

/** 다티몰 items that open clothes and accessories (8-6). */
export const boughtLooks = (): string[] => Object.keys(store.shop?.owned ?? {}).filter((id) => id.startsWith('look-'))

export const playerLook = computed(() => validLook(store.look, store.career.rank, hardCleared(), boughtLooks()))

/** The mirror (at home, or on the first day): pick how you look. */
export const lookEditor = reactive({ open: false })

export function openLook() {
  lookEditor.open = true
  store.examOpen = true
}

export function closeLook() {
  if (!lookEditor.open) return
  lookEditor.open = false
  store.examOpen = false
}

/** Change part of the look. An outfit the rank has not opened yet, or a thing not bought, is refused. */
export function setLook(part: Partial<Look>): boolean {
  const bought = boughtLooks()
  if (part.outfit && !outfitUnlocked(part.outfit, store.career.rank, hardCleared(), bought)) return false
  if (part.accessory && !accessoryUnlocked(part.accessory, bought)) return false
  store.look = validLook({ ...store.look, ...part }, store.career.rank, hardCleared(), bought)
  return true
}

export function installLookRules() {
  // A promotion opens new clothes.
  on('career.promoted', ({ to }) => {
    const opened = outfitsFrom(to as RankId)
    if (!opened.length) return
    say('angel', `새 옷도 열렸어요: ${opened.map((o) => o.name).join(', ')}. 집에 있는 거울 앞에서 갈아입을 수 있어요.`)
  })
}
