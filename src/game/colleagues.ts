import type { RoomId } from '../data/messages'
import { expertFor, isBossRoom, roomName, staffById, staffLabel } from '../data/staff'
import { nextHint, stuckOn } from './help'
import { chatted, expertHint, hardHelper, hardTip, openRequest } from './bond'
import { isCoworker } from '../data/bond'
import { pendingNews, pendingQuiz } from './news'
import { canLookTogether, useLookTogether } from './bondScenes'
import { voiceOf } from '../data/voices'
import { note, say, sayMine, store } from './store'
import { awayFromDesk, replyLater, replyPending } from './meeting'

/**
 * Chatting with colleagues in the messenger. They answer from a few fixed topics:
 * the work you are stuck on (only the expert knows it), what they do, and small talk.
 */

export type Topic = 'work' | 'role' | 'chat' | 'hard' | 'together'
export interface Question {
  topic: Topic
  text: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** What the player can ask this colleague right now (nothing for the two bosses: they have their own replies). */
export function questionsFor(id: RoomId): Question[] {
  if (
    isBossRoom(id) ||
    store.typing ||
    openRequest.value?.from === id ||
    pendingNews(id) ||
    pendingQuiz(id) ||
    replyPending(id)
  )
    return []
  const list: Question[] = []
  const at = stuckOn.value
  if (at) list.push({ topic: 'work', text: `지금 하는 「${at.step.label}」 물어보기` })
  // 인연 100: once a week they sit down and go through the step with you (their own field only).
  if (at && canLookTogether(id) && expertFor(at.mission.skill).id === id)
    list.push({ topic: 'together', text: '이 단계 같이 봐 달라고 하기 (주 1회)' })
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
  if (topic === 'together') return togetherHint(id) ?? v.idle
  const at = stuckOn.value
  if (!at) return v.idle
  const expert = expertFor(at.mission.skill)
  if (expert.id !== id) return v.notMine(staffLabel(expert.id))
  return (isCoworker(id) && expertHint(id)) || v.hint(nextHint() ?? at.step.hint)
}

/** 인연 100's weekly look together: every command of the part the player is on, in order. */
function togetherHint(id: RoomId): string | null {
  const at = stuckOn.value
  if (!at || !canLookTogether(id)) return null
  useLookTogether(id)
  const sol = at.mission.solution
  const part = sol[Math.min(sol.length - 1, Math.floor((at.index * sol.length) / at.mission.steps.length))]
  if (!part) return voiceOf(id).hint(at.step.hint)
  const lines = (part.commands ?? part.sql ?? []).map((c) => `\`${c.replace(/\s+/g, ' ').trim()}\``)
  return lines.length
    ? `같이 봐요. 「${part.title}」 은 이 순서예요: ${lines.join(' → ')}`
    : `같이 봐요. 「${part.title}」 부터 차근차근 해 봐요. ${at.step.hint}`
}

const asking: Record<Topic, (id: RoomId) => string> = {
  work: () =>
    stuckOn.value ? `혹시 「${stuckOn.value.step.label}」 어떻게 하는지 아세요?` : '혹시 지금 업무 좀 여쭤봐도 될까요?',
  role: (id) => `${roomName(id)}님은 주로 어떤 일 하세요?`,
  chat: () => '잠깐 쉬는 중인데, 요즘 어떠세요?',
  hard: () => '하드 업무 하다가 막혔는데요, 혹시 조언 한마디만 해 주실 수 있을까요?',
  together: () => '혹시 잠깐 이 단계 같이 봐 주실 수 있어요?',
}

/** Ask a colleague: your line, a short "typing…", then their answer. */
export async function ask(id: RoomId, topic: Topic) {
  const line = asking[topic](id)
  const reply = answer(id, topic)
  sayMine(id, line)
  // Away from their desk (7-3, 결정 1): the answer comes when they are back, at most 30 minutes on.
  const away = awayFromDesk(id)
  if (away) {
    note(id, `${away.label} · ${away.minutes}분쯤 뒤에 답이 와요`)
    replyLater(id, reply, away.minutes)
    if (topic === 'chat') chatted(id, false)
    return
  }
  store.typing = id
  await sleep(900)
  store.typing = null
  say(id, reply)
  if (topic !== 'work' && topic !== 'hard' && topic !== 'together') chatted(id, false)
}
