import type { RoomId } from '../data/messages'
import { expertFor, isBossRoom, roomName, staffById, staffLabel } from '../data/staff'
import { stuckOn } from './help'
import { chatted, expertHint, hardHelper, hardTip, openRequest } from './bond'
import { isCoworker } from '../data/bond'
import { pendingNews } from './news'
import { voiceOf } from '../data/voices'
import { say, sayMine, store } from './store'

/**
 * Chatting with colleagues in the messenger. They answer from a few fixed topics:
 * the work you are stuck on (only the expert knows it), what they do, and small talk.
 */

export type Topic = 'work' | 'role' | 'chat' | 'hard'
export interface Question {
  topic: Topic
  text: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** What the player can ask this colleague right now (nothing for the two bosses: they have their own replies). */
export function questionsFor(id: RoomId): Question[] {
  if (isBossRoom(id) || store.typing || openRequest.value?.from === id || pendingNews(id)) return []
  const list: Question[] = []
  const at = stuckOn.value
  if (at) list.push({ topic: 'work', text: `지금 하는 「${at.step.label}」 물어보기` })
  if (hardHelper.value === id) list.push({ topic: 'hard', text: '하드 업무 조언 구하기 (한 번)' })
  list.push({ topic: 'role', text: '무슨 일 하시는지 여쭤보기' })
  if (staffById[id].talk?.length) list.push({ topic: 'chat', text: '잠깐 수다 떨기' })
  return list
}

/** How many times the player has chatted with this colleague (so small talk does not repeat right away). */
const chats = (id: RoomId) => store.messages.filter((m) => m.from === id && m.mine).length

export function answer(id: RoomId, topic: Topic): string {
  const person = staffById[id]
  const v = voiceOf(id)
  if (topic === 'role') return `${v.intro ?? `${person.role} ${person.askFor}`} ${v.outro}`
  if (topic === 'chat') {
    const talk = person.talk ?? []
    return talk[chats(id) % talk.length] ?? '요즘 바쁘죠? 힘내요.'
  }
  if (topic === 'hard') return hardTip() ?? v.noHard
  const at = stuckOn.value
  if (!at) return v.idle
  const expert = expertFor(at.mission.skill)
  if (expert.id !== id) return v.notMine(staffLabel(expert.id))
  return (isCoworker(id) && expertHint(id)) || v.hint(at.step.hint)
}

const asking: Record<Topic, (id: RoomId) => string> = {
  work: () =>
    stuckOn.value ? `혹시 「${stuckOn.value.step.label}」 어떻게 하는지 아세요?` : '혹시 지금 업무 좀 여쭤봐도 될까요?',
  role: (id) => `${roomName(id)}님은 주로 어떤 일 하세요?`,
  chat: () => '잠깐 쉬는 중인데, 요즘 어떠세요?',
  hard: () => '하드 업무 하다가 막혔는데요, 혹시 조언 한마디만 해 주실 수 있을까요?',
}

/** Ask a colleague: your line, a short "typing…", then their answer. */
export async function ask(id: RoomId, topic: Topic) {
  const line = asking[topic](id)
  const reply = answer(id, topic)
  sayMine(id, line)
  store.typing = id
  await sleep(900)
  store.typing = null
  say(id, reply)
  if (topic !== 'work' && topic !== 'hard') chatted(id, false)
}
