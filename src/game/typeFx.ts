import { reactive, watch } from 'vue'

/**
 * Typing effects (타자 효과): small sparks at the cursor while code is typed, a count of keys typed
 * without a pause, and a light that passes over the terminal when a line is run. Drawn by TypeFx.vue
 * over everything. How much is a setting of this device (pause menu, title settings).
 */

export const typeFxLevels = ['off', 'calm', 'full'] as const
export type TypeFxLevel = (typeof typeFxLevels)[number]
export const typeFxLabels: Record<TypeFxLevel, string> = { off: '끄기', calm: '잔잔하게', full: '화려하게' }

const KEY = 'merge-conflict:fx'
export interface FxSettings {
  typing: TypeFxLevel
  /** Show the movement even though this computer asks for less of it (reduced motion). */
  moveAnyway: boolean
}

export function loadFxSettings(): FxSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FxSettings>
    return {
      typing: typeFxLevels.includes(v.typing as TypeFxLevel) ? (v.typing as TypeFxLevel) : 'full',
      moveAnyway: v.moveAnyway === true,
    }
  } catch {
    return { typing: 'full', moveAnyway: false }
  }
}

export const fxSettings = reactive<FxSettings>(loadFxSettings())
watch(
  fxSettings,
  (s) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {
      // storage blocked: the setting lasts until the page closes
    }
  },
  { deep: true },
)

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')
/** What this computer asks for. */
export const computerSetting = reactive({ lessMotion: query?.matches ?? false })
query?.addEventListener?.('change', (e) => (computerSetting.lessMotion = e.matches))
/** Colours only: nothing flies or shakes. */
export const calmScreen = () => computerSetting.lessMotion && !fxSettings.moveAnyway

/** A pause longer than this (ms) starts the count again. Long enough to think of the next word. */
export const COMBO_GAP = 2500
/** The count shows from here. */
export const COMBO_FROM = 20

/** Keys typed in a row. `at` is the time of the last one. */
export function nextCombo(c: { n: number; at: number }, now: number) {
  return { n: now - c.at > COMBO_GAP ? 1 : c.n + 1, at: now }
}
/** 0 plain, then stronger at 50, 100 and 200 keys. */
export const comboStep = (n: number) => (n >= 200 ? 3 : n >= 100 ? 2 : n >= 50 ? 1 : 0)
/** The count jumps a little at these. */
export const comboMark = (n: number) => n === COMBO_FROM || (n > 0 && n % 50 === 0)

/** Sparks for one key. */
export function sparkCount(level: TypeFxLevel, combo: number, enter = false): number {
  if (level === 'off') return 0
  const base = level === 'calm' ? 2 : 4 + comboStep(combo) * 2
  return enter ? base * 3 : base
}

export type SweepKind = 'run' | 'good' | 'bad'
/** A line was run: TypeFx.vue draws a light over this element. */
export const sweeps = reactive({ list: [] as { el: HTMLElement; kind: SweepKind }[] })
export function sweep(el: HTMLElement | null | undefined, kind: SweepKind) {
  if (el && fxSettings.typing !== 'off') sweeps.list.push({ el, kind })
}

/** Where code is typed: the terminal, and any field in the code font (editor, SQL, Python …). */
export function isCodeField(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.closest('.xterm')) return true
  if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement)) return false
  if (el.readOnly || el.disabled) return false
  return /D2Coding|Consolas|monospace/i.test(getComputedStyle(el).fontFamily)
}

const COPIED = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'tabSize',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'textIndent',
] as const

/** Where the cursor is on the screen (the middle of its line), or null when it is not in view. */
export function caretPoint(el: HTMLElement): { x: number; y: number } | null {
  const term = el.closest('.xterm')
  if (term) {
    const c = term.querySelector('.xterm-cursor')?.getBoundingClientRect()
    return c && c.width ? { x: c.left, y: c.top + c.height / 2 } : null
  }
  if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement)) return null
  const box = el.getBoundingClientRect()
  const css = getComputedStyle(el)
  // A hidden copy laid out like the field, with a mark where the cursor is.
  const copy = document.createElement('div')
  for (const k of COPIED) copy.style[k] = css[k]
  const many = el instanceof HTMLTextAreaElement
  Object.assign(copy.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    visibility: 'hidden',
    boxSizing: 'border-box',
    borderStyle: 'solid',
    whiteSpace: many ? css.whiteSpace : 'pre',
    overflowWrap: 'break-word',
    width: many ? `${el.offsetWidth}px` : 'auto',
  })
  const at = el.selectionEnd ?? el.value.length
  // Only the last lines matter when nothing wraps, but a long file is measured whole: it may wrap.
  copy.textContent = el.value.slice(0, at)
  const mark = document.createElement('span')
  mark.textContent = '\u200b'
  copy.append(mark)
  document.body.append(copy)
  const m = mark.getBoundingClientRect()
  copy.remove()
  const x = box.left + m.left - el.scrollLeft
  const y = many ? box.top + m.top + m.height / 2 - el.scrollTop : box.top + box.height / 2
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null
  return { x, y }
}
