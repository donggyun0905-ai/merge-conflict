import { reactive } from 'vue'
import { AiError, askProvider, providerById } from '../founder/providers'
import type { ProviderId } from '../founder/providers'
import { AI, cleanReview, combineRuns, judgeMessages, pairMessages, parseJudgeReply } from '../founder/rubric'
import type { AiReview, ChatMessage, Material } from '../founder/rubric'

/**
 * The founder's AI (docs/FOUNDER.md 6장, 원칙 3): the player's own key stays in this browser.
 * - By default only for this visit (sessionStorage); "이 기기에 저장" puts it in localStorage.
 * - It is never part of the save, the gallery, error reports or stats (src/tests checks this).
 * - Without a key the server's Groq answers: one review and five pair questions a day per device.
 */

const KEY_STORE = 'merge-conflict:ai-key'
const DEVICE_STORE = 'merge-conflict:device'
const USE_STORE = 'merge-conflict:ai-uses'

/** Pair questions a day with the player's own key (the server allows 5). */
export const OWN_PAIR_PER_DAY = 30

export interface AiSettings {
  provider: ProviderId
  key: string
  model: string
  remember: boolean
}

const blank = (): AiSettings => ({ provider: 'groq', key: '', model: '', remember: false })

function readSettings(): AiSettings {
  for (const s of [sessionStorage, localStorage]) {
    try {
      const v = JSON.parse(s.getItem(KEY_STORE) ?? 'null') as Partial<AiSettings> | null
      if (v && typeof v.key === 'string' && v.provider && providerById[v.provider])
        return { ...blank(), ...v, remember: s === localStorage }
    } catch {
      // a broken entry is the same as none
    }
  }
  return blank()
}

export const aiSettings = reactive<AiSettings>(readSettings())

export const hasOwnKey = () => aiSettings.key.trim().length > 0

/** Keep the settings where the player chose (and only there). */
export function saveAiSettings(next: Partial<AiSettings>) {
  Object.assign(aiSettings, next, { key: (next.key ?? aiSettings.key).trim() })
  sessionStorage.removeItem(KEY_STORE)
  localStorage.removeItem(KEY_STORE)
  if (!aiSettings.key) return
  const value = JSON.stringify({ provider: aiSettings.provider, key: aiSettings.key, model: aiSettings.model.trim() })
  ;(aiSettings.remember ? localStorage : sessionStorage).setItem(KEY_STORE, value)
}

export function forgetAiKey() {
  saveAiSettings({ key: '', model: '', remember: false })
}

/** A random id for this browser: the server counts its free uses by it. Not linked to anything else. */
export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_STORE)
  if (!id || !/^[a-z0-9-]{8,64}$/.test(id)) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_STORE, id)
  }
  return id
}

// ── 오늘 쓴 횟수 (실제 날짜 기준, 이 기기) ──

const realDay = () => new Date().toISOString().slice(0, 10)
type Uses = { day: string; judge: number; pair: number; ownPair: number }
function uses(): Uses {
  try {
    const u = JSON.parse(localStorage.getItem(USE_STORE) ?? 'null') as Uses | null
    if (u && u.day === realDay()) return u
  } catch {
    // start over
  }
  return { day: realDay(), judge: 0, pair: 0, ownPair: 0 }
}
function addUse(kind: 'judge' | 'pair' | 'ownPair') {
  const u = uses()
  u[kind] += 1
  localStorage.setItem(USE_STORE, JSON.stringify(u))
}
export const serverJudgeLeft = () => Math.max(0, 1 - uses().judge)
export const pairLeft = () => (hasOwnKey() ? OWN_PAIR_PER_DAY - uses().ownPair : 5 - uses().pair)

// ── 심사 ──

export type AiBy = 'own' | 'server' | 'none'

export interface AiResult {
  by: AiBy
  review: AiReview | null
  /** Why there is no review, or what went wrong (for the board). */
  note: string
}

type Fetch = typeof fetch

/** The AI review: own key (3 runs) → server (once a day) → none. Never throws. */
export async function reviewProject(
  m: Material,
  autoPoints: number,
  o: { allowServer: boolean; fetchFn?: Fetch } = { allowServer: true },
): Promise<AiResult> {
  if (autoPoints < AI.minAuto)
    return { by: 'none', review: null, note: `자동 점수가 ${AI.minAuto}점을 넘으면 AI 심사를 해요.` }
  if (hasOwnKey()) {
    const runs = []
    let error = ''
    for (let i = 0; i < AI.runs; i++) {
      try {
        const text = await askProvider(judgeMessages(m), {
          provider: aiSettings.provider,
          key: aiSettings.key,
          model: aiSettings.model,
          json: true,
          maxTokens: 800,
          fetchFn: o.fetchFn,
        })
        runs.push(parseJudgeReply(text))
      } catch (e) {
        error = e instanceof AiError ? e.message : 'AI 심사 중 오류가 났어요.'
        if (e instanceof AiError && e.kind === 'key') break
      }
    }
    if (!runs.length) return { by: 'none', review: null, note: error || 'AI 심사 실패' }
    return { by: 'own', review: combineRuns(runs), note: '' }
  }
  if (!o.allowServer) return { by: 'none', review: null, note: '본인 키가 없으면 AI 심사는 데모데이에만 해요.' }
  if (serverJudgeLeft() <= 0)
    return { by: 'none', review: null, note: '서버 AI 심사는 하루 1번이에요. 오늘은 이미 썼어요.' }
  try {
    const res = await (o.fetchFn ?? fetch)('/api/judge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device: deviceId(), kind: 'judge', material: m }),
    })
    if (res.status === 429) {
      addUse('judge')
      return { by: 'none', review: null, note: '서버 AI 심사는 하루 1번이에요. 오늘은 이미 썼어요.' }
    }
    const review = res.ok ? cleanReview(((await res.json()) as { review?: unknown }).review) : null
    if (!review) return { by: 'none', review: null, note: '서버 AI 가 꺼져 있어요. AI 심사 없이 최대 80점이에요.' }
    addUse('judge')
    return { by: 'server', review, note: '' }
  } catch {
    return { by: 'none', review: null, note: '서버 AI 에 연결하지 못했어요. AI 심사 없이 최대 80점이에요.' }
  }
}

/** One pair question. Returns the answer, or throws an AiError with words for the player. */
export async function askPair(m: Material, history: ChatMessage[], question: string, fetchFn?: Fetch): Promise<string> {
  if (pairLeft() <= 0) throw new AiError('오늘 짝꿍 질문을 다 썼어요. 내일 다시 물어봐요.', 'limit')
  if (hasOwnKey()) {
    const answer = await askProvider(pairMessages(m, history, question), {
      provider: aiSettings.provider,
      key: aiSettings.key,
      model: aiSettings.model,
      maxTokens: 700,
      fetchFn,
    })
    addUse('ownPair')
    return answer.trim()
  }
  let res: Response
  try {
    res = await (fetchFn ?? fetch)('/api/judge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device: deviceId(), kind: 'pair', material: m, history, question }),
    })
  } catch {
    throw new AiError('서버 AI 에 연결하지 못했어요.', 'network')
  }
  if (res.status === 429) {
    for (let i = uses().pair; i < 5; i++) addUse('pair')
    throw new AiError('오늘 짝꿍 질문을 다 썼어요. 내일 다시 물어봐요.', 'limit')
  }
  if (!res.ok) throw new AiError('서버 AI 가 꺼져 있어요. AI 설정에서 본인 키를 넣으면 쓸 수 있어요.', 'other')
  const answer = String(((await res.json()) as { answer?: unknown }).answer ?? '').trim()
  addUse('pair')
  return answer
}
