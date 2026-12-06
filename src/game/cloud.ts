import { reactive } from 'vue'
import { CODE_ALPHABET, CODE_LENGTH, cleanName, normalizeCode } from '../cloud/server'
import type { BoardId, BoardRow } from '../cloud/server'
import { on } from './events'
import { currentSave, importSave } from './save'
import { active } from './slots'

/**
 * Cloud save and the ranking, from the game's side. The save code lives only in this browser
 * (and wherever the player writes it down); /api/* keeps the save under its hash.
 */

/** Each save slot has its own code. */
const KEY = active.cloud

interface Kept {
  code: string | null
  /** The name on the board, if the player joined it. */
  name: string | null
  /** Upload when going to bed. */
  auto: boolean
}

export type { BoardId, BoardRow }

function kept(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null
    return { code: normalizeCode(k?.code), name: cleanName(k?.name), auto: k?.auto !== false }
  } catch {
    return { code: null, name: null, auto: true }
  }
}

export const cloud = reactive({
  ...kept(),
  busy: false,
  /** The server has no database (or no route): cloud features are off for this session. */
  off: false,
  /** Last thing that happened, for the player. */
  message: '',
  error: false,
  savedAt: null as number | null,
  place: null as number | null,
  top: [] as BoardRow[],
  /** The board on screen. */
  board: 'total' as BoardId,
})

function keep() {
  localStorage.setItem(KEY, JSON.stringify({ code: cloud.code, name: cloud.name, auto: cloud.auto }))
}

export function setAuto(on: boolean) {
  cloud.auto = on
  keep()
}

/** A new random save code. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

/** ABCD-EFGH-JKLM-NPQR */
export const formatCode = (code: string) => code.match(/.{1,4}/g)!.join('-')

const said = (message: string, error = false) => {
  cloud.message = message
  cloud.error = error
}

const MESSAGES: Record<string, string> = {
  off: '클라우드가 아직 꺼져 있어요. 게임은 이 브라우저에 계속 저장돼요.',
  slow: '요청이 너무 잦아요. 잠시 뒤에 다시 해 주세요.',
  bad: '저장 코드가 올바르지 않아요.',
  big: '세이브가 너무 커서 올릴 수 없어요.',
  none: '그 코드로 저장된 게임이 없어요.',
  name: '이름은 2~12자, 글자 · 숫자 · 공백 · _ · - 만 쓸 수 있어요.',
  odd: '이 세이브의 기록은 랭킹에 올릴 수 없어요.',
}

/** POST to /api/<path>. Returns the JSON answer, or null after telling the player what went wrong. */
async function call<T>(path: string, body: unknown): Promise<T | null> {
  cloud.busy = true
  try {
    const res = await fetch(`/api/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (res.ok) return data
    // No database, or no functions at all (the plain dev server).
    if (res.status === 503 || (res.status === 404 && !data.error)) cloud.off = true
    said(MESSAGES[data.error ?? 'off'] ?? '클라우드에 닿지 못했어요.', true)
    return null
  } catch {
    said('클라우드에 닿지 못했어요. 인터넷 연결을 확인해 주세요.', true)
    return null
  } finally {
    cloud.busy = false
  }
}

/** Upload the game as it is now. Makes a save code the first time. */
export async function upload(): Promise<boolean> {
  if (!cloud.code) {
    cloud.code = newCode()
    keep()
  }
  const r = await call<{ savedAt: number; place: number | null }>('save', { code: cloud.code, save: currentSave() })
  if (!r) return false
  cloud.savedAt = r.savedAt
  cloud.place = r.place
  said('클라우드에 올렸어요.')
  return true
}

/** Take the game saved under `code` and play it here (the page reloads). */
export async function loadFrom(input: string): Promise<boolean> {
  const code = normalizeCode(input)
  if (!code) {
    said(MESSAGES.bad!, true)
    return false
  }
  const r = await call<{ save: unknown }>('load', { code })
  if (!r) return false
  // From now on this browser saves under that code.
  cloud.code = code
  keep()
  const error = importSave(JSON.stringify(r.save))
  if (error) {
    said(error, true)
    return false
  }
  return true
}

/** The top of a board (the one on screen when not given). */
export async function refreshTop(board: BoardId = cloud.board): Promise<void> {
  cloud.busy = true
  cloud.board = board
  try {
    const res = await fetch(board === 'total' ? '/api/rank' : `/api/rank?board=${encodeURIComponent(board)}`)
    const data = (await res.json().catch(() => ({}))) as { top?: BoardRow[] }
    if (!res.ok || !data.top) {
      cloud.off = true
      return
    }
    cloud.top = data.top
  } catch {
    said('랭킹을 불러오지 못했어요.', true)
  } finally {
    cloud.busy = false
  }
}

/** Put this game on the board under `name` (uploading first, so the numbers are today's). */
export async function joinBoard(input: string): Promise<boolean> {
  const name = cleanName(input)
  if (!name) {
    said(MESSAGES.name!, true)
    return false
  }
  if (!(await upload())) return false
  const r = await call<{ name: string; place: number }>('rank', { code: cloud.code, name })
  if (!r) return false
  cloud.name = r.name
  cloud.place = r.place
  keep()
  said(`랭킹에 올렸어요. 지금 ${r.place}위예요.`)
  await refreshTop()
  return true
}

export async function leaveBoard(): Promise<boolean> {
  if (!cloud.code) return false
  const r = await call('rank', { code: cloud.code, name: null })
  if (!r) return false
  cloud.name = null
  cloud.place = null
  keep()
  said('랭킹에서 내렸어요.')
  await refreshTop()
  return true
}

export function installCloudRules() {
  // Going to bed is a natural moment to back up the day.
  on('night.slept', () => {
    if (cloud.code && cloud.auto && !cloud.off) void upload()
  })
}
