import { CHAT_IDS } from '../ai/persona'
import { chatted } from './bond'
import type { ChatId, ChatTurn } from '../ai/persona'
import { balance } from '../config/balance'
import type { RoomId } from '../data/messages'
import { rankById } from '../data/ranks'
import { answer } from './colleagues'
import { stuckOn } from './help'
import { say, sayMine, store } from './store'

/**
 * Typing to a colleague in your own words. The answer comes from Groq through /api/chat;
 * if that is not set up, too slow or fails, they still answer with one of their scripted lines.
 */

export const canChat = (id: RoomId): id is ChatId => (CHAT_IDS as readonly string[]).includes(id)

/** Messages left today. */
export function chatsLeft(): number {
  const c = store.aiChat
  return c.day === store.career.day ? Math.max(0, balance.aiChat.perDay - c.used) : balance.aiChat.perDay
}

/** Once the server says it has no key, stop asking it for the rest of the visit. */
let serverOff = false
export function resetServerState() {
  serverOff = false
}

/** A scripted answer that still fits what was asked. */
export function fallbackReply(id: RoomId, text: string): string {
  if (/업무|막혔|막혀|힌트|어떻게|모르겠|에러|오류|안 돼|안돼/.test(text) && stuckOn.value) return answer(id, 'work')
  if (/무슨 일|담당|하는 일|뭐 하세요|부서/.test(text)) return answer(id, 'role')
  return answer(id, 'chat')
}

/** The last few lines of this room, as the model sees them. */
function history(id: RoomId): ChatTurn[] {
  return store.messages
    .filter((m) => m.from === id && !m.system)
    .slice(-8)
    .map((m) => ({ role: m.mine ? 'user' : 'assistant', content: m.text }))
}

async function fromServer(id: ChatId): Promise<string | null> {
  if (serverOff || typeof fetch !== 'function') return null
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), balance.aiChat.timeoutMs)
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      signal: abort.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        who: id,
        messages: history(id),
        rank: rankById[store.career.rank].name,
        day: store.career.day,
        task: stuckOn.value?.step.label,
      }),
    })
    // 404: no function (local dev server). 503: no key on the server.
    if (res.status === 404 || res.status === 503) serverOff = true
    if (!res.ok) return null
    const data = (await res.json()) as { reply?: unknown }
    return typeof data.reply === 'string' && data.reply.trim() ? data.reply : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Send your own words to a colleague. Returns false if nothing was sent. */
export async function talk(id: RoomId, words: string): Promise<boolean> {
  const text = words.replace(/\s+/g, ' ').trim().slice(0, balance.aiChat.maxChars)
  if (!text || !canChat(id) || store.typing || chatsLeft() <= 0) return false
  if (store.aiChat.day !== store.career.day) store.aiChat = { day: store.career.day, used: 0 }
  store.aiChat.used++

  sayMine(id, text)
  store.typing = id
  const started = Date.now()
  const reply = await fromServer(id)
  const waited = Date.now() - started
  if (waited < balance.aiChat.minWaitMs) await sleep(balance.aiChat.minWaitMs - waited)
  store.typing = null
  say(id, reply ?? fallbackReply(id, text))
  chatted(id, true)
  return true
}
