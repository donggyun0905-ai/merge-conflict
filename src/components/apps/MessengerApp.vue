<script setup lang="ts">
import PersonAvatar from '../PersonAvatar.vue'
import { computed, nextTick, ref, watch } from 'vue'
import type { RoomId } from '../../data/messages'
import { isBossRoom, roomName, roomOrder } from '../../data/staff'
import { whoLabel } from '../../game/founder'
import { ask, questionsFor } from '../../game/colleagues'
import type { Topic } from '../../game/colleagues'
import { store, unreadIn } from '../../game/store'
import { moodOf, optionsFor, reply } from '../../game/replies'
import { desktop } from '../../os/windows'
import { balance } from '../../config/balance'
import { askAngelForHint, failedTries, revealed, stuckOn } from '../../game/help'
import GameIcon from '../GameIcon.vue'
import { canChat, chatsLeft, talk } from '../../game/aiChat'
import { answerRequest, bondOf, openRequest } from '../../game/bond'
import { isCoworker } from '../../data/bond'
import { answerNewsQuiz, openNewsLink, pendingNews, pendingQuiz, replyToNews } from '../../game/news'
import type { NewsReply } from '../../game/news'

const props = defineProps<{ active: boolean }>()

const bossRooms = roomOrder.filter(isBossRoom)
const colleagueRooms = roomOrder.filter((id) => !isBossRoom(id))
const room = computed(() => desktop.messengerRoom)
const boss = computed(() => (isBossRoom(room.value) ? room.value : null))
const questions = computed(() => questionsFor(room.value))
/** A colleague's room: how well you get on (동료 호감도). */
const coworker = computed(() => (isCoworker(room.value) ? room.value : null))
/** Their question waiting for your answer, in their room. */
const request = computed(() => (openRequest.value?.from === room.value ? openRequest.value : null))
/** Today's news from this colleague, waiting for a reply. */
const news = computed(() => pendingNews(room.value))
/** The colleague's question after 관심 있어요 (8-12), waiting for an answer. */
const quiz = computed(() => pendingQuiz(room.value))
async function answerQuiz(i: number) {
  if (sending.value) return
  sending.value = true
  try {
    await answerNewsQuiz(room.value, i)
  } finally {
    sending.value = false
  }
}
async function replyNews(reply: NewsReply) {
  if (sending.value) return
  sending.value = true
  try {
    await replyToNews(room.value, reply)
  } finally {
    sending.value = false
  }
}
async function answerHelp(index: number) {
  if (sending.value) return
  sending.value = true
  try {
    await answerRequest(index)
  } finally {
    sending.value = false
  }
}
const roomMessages = computed(() => store.messages.filter((m) => m.from === room.value))
const options = computed(() => (boss.value ? optionsFor(boss.value) : []))
const sending = ref(false)

function preview(id: RoomId) {
  const list = store.messages.filter((m) => m.from === id && !m.system)
  const last = list[list.length - 1]
  if (!last) return ''
  return (last.mine ? '나: ' : '') + last.text.replace(/`/g, '')
}

/** Split a message into plain text and `code` parts. */
function segments(text: string) {
  return text.split('`').map((part, i) => ({ code: i % 2 === 1, part }))
}

/** 한결 팀장 room: ask for a hint on the step you are stuck on. */
const canAskHint = computed(() => room.value === 'angel' && !!stuckOn.value && !store.typing)
async function askHint() {
  if (sending.value) return
  sending.value = true
  try {
    await askAngelForHint()
  } finally {
    sending.value = false
  }
}

async function askColleague(topic: Topic) {
  if (sending.value) return
  sending.value = true
  try {
    await ask(room.value, topic)
  } finally {
    sending.value = false
  }
}

async function choose(index: number) {
  if (sending.value || !boss.value) return
  sending.value = true
  try {
    await reply(boss.value, index)
  } finally {
    sending.value = false
  }
}

/** Colleague rooms: type your own words (answered by Groq, or a scripted line). */
const draft = ref('')
const chatOpen = computed(() => canChat(room.value))
async function send() {
  if (sending.value || !draft.value.trim()) return
  sending.value = true
  const words = draft.value
  try {
    if (await talk(room.value, words)) draft.value = ''
  } finally {
    sending.value = false
  }
}

const list = ref<HTMLDivElement>()

// Reading a room while the window is open marks it as read.
watch(
  [() => props.active, room, () => roomMessages.value.length, () => store.typing],
  async () => {
    if (props.active) store.seenByRoom[room.value] = roomMessages.value.length
    await nextTick()
    list.value?.scrollTo({ top: list.value.scrollHeight, behavior: 'smooth' })
  },
  { immediate: true },
)
</script>

<template>
  <div class="messenger">
    <aside class="rooms">
      <template
        v-for="group in [
          { head: '상사', ids: bossRooms },
          { head: '동료', ids: colleagueRooms },
        ]"
        :key="group.head"
      >
        <div class="rooms-head">{{ group.head }}</div>
        <button
          v-for="id in group.ids"
          :key="id"
          :class="['room', { selected: room === id }]"
          @click="desktop.messengerRoom = id"
        >
          <span :class="['avatar', id]"><PersonAvatar :id="id" size="100%" /></span>
          <span class="room-text">
            <span class="room-name">{{ roomName(id) }}</span>
            <span class="preview">{{ store.typing === id ? '입력 중…' : preview(id) || whoLabel(id) }}</span>
          </span>
          <span v-if="unreadIn(id) > 0 && room !== id" class="unread">{{ unreadIn(id) }}</span>
          <span v-else-if="isBossRoom(id) && optionsFor(id).length && room !== id" class="waiting" title="답장 대기" />
        </button>
      </template>
    </aside>

    <section class="chat">
      <header class="chat-head">
        <span :class="['avatar', 'sm', room]"><PersonAvatar :id="room" size="100%" /></span>
        <strong>{{ roomName(room) }}</strong>
        <span v-if="boss" class="affinity" :title="`호감도 ${store.affinity[boss]} / 100`">
          <span class="affinity-bar"><span :style="{ width: `${store.affinity[boss]}%` }" :class="boss" /></span>
          {{ moodOf(store.affinity[boss]) }}
        </span>
        <span v-else-if="coworker" class="affinity" :title="`동료 호감도 ${bondOf(coworker)} / 100`">
          <span class="dept">{{ whoLabel(room) }}</span>
          <span class="affinity-bar"><span :style="{ width: `${bondOf(coworker)}%` }" class="coworker" /></span>
          {{ moodOf(bondOf(coworker)) }}
        </span>
        <span v-else class="dept">{{ whoLabel(room) }}</span>
      </header>

      <div ref="list" class="messages">
        <template v-for="(msg, i) in roomMessages" :key="i">
          <p v-if="msg.system" class="note">{{ msg.text }}</p>
          <div v-else :class="['message', { mine: msg.mine }]">
            <p class="bubble">
              <template v-for="(seg, j) in segments(msg.text)" :key="j">
                <code v-if="seg.code">{{ seg.part }}</code>
                <template v-else>{{ seg.part }}</template>
              </template>
            </p>
            <time>{{ msg.time }}</time>
          </div>
        </template>
        <div v-if="store.typing === room" class="message">
          <p class="bubble typing"><span /><span /><span /></p>
        </div>
      </div>

      <footer class="composer">
        <template v-if="options.length">
          <p class="composer-label">답장 선택</p>
          <div class="choices">
            <button v-for="(opt, i) in options" :key="i" :disabled="sending" @click="choose(i)">
              {{ opt.text }}
            </button>
          </div>
        </template>
        <template v-else-if="request">
          <p class="composer-label">도와주기</p>
          <div class="choices">
            <button v-for="(c, i) in request.choices" :key="i" :disabled="sending" @click="answerHelp(i)">
              {{ c }}
            </button>
          </div>
        </template>
        <template v-else-if="quiz?.quiz">
          <p class="composer-label">소식 문제 · {{ quiz.item.tech }}</p>
          <div class="choices">
            <button v-for="(c, i) in quiz.quiz.choices" :key="i" :disabled="sending" @click="answerQuiz(i)">
              {{ c }}
            </button>
            <button :disabled="sending" @click="openNewsLink(room)">
              링크 열기{{ quiz.opened ? ' (열어 봤어요)' : '' }}
            </button>
          </div>
        </template>
        <template v-else-if="news">
          <p class="composer-label">소식 답장 · {{ news.item.tech }}</p>
          <div class="choices">
            <button :disabled="sending" @click="replyNews('like')">
              관심 있어요{{ news.quiz ? ' (문제 하나)' : ' (노트에 저장)' }}
            </button>
            <button :disabled="sending" @click="replyNews('later')">나중에 볼게요</button>
            <button :disabled="sending" @click="openNewsLink(room)">
              링크 열기{{ news.opened ? ' (열어 봤어요)' : '' }}
            </button>
          </div>
        </template>
        <template v-else-if="questions.length">
          <p class="composer-label">물어보기</p>
          <div class="choices">
            <button v-for="q in questions" :key="q.topic" :disabled="sending" @click="askColleague(q.topic)">
              {{ q.text }}
            </button>
          </div>
        </template>
        <p v-else-if="!canAskHint && !chatOpen" class="composer-empty">
          {{ store.typing ? '답장을 기다리는 중이에요' : '지금은 보낼 답장이 없어요' }}
        </p>
        <div v-if="canAskHint && stuckOn" class="hint-ask">
          <button :disabled="sending" @click="askHint">
            <GameIcon name="bulb" /> 「{{ stuckOn.step.label }}」 힌트 부탁하기
          </button>
          <small v-if="!revealed(stuckOn.mission.id)">
            이 단계에서 시도 {{ failedTries }} / {{ balance.help.revealAfter }}번 — 다 채우면 실장님이 답을 알려 주지만
            호감도가 크게 떨어져요
          </small>
        </div>
        <form v-if="chatOpen" class="talk" @submit.prevent="send">
          <input
            v-model="draft"
            :maxlength="balance.aiChat.maxChars"
            :disabled="sending || chatsLeft() <= 0"
            :placeholder="chatsLeft() > 0 ? '직접 말 걸기' : '오늘은 충분히 얘기했어요. 내일 또 얘기해요'"
          />
          <button type="submit" :disabled="sending || !draft.trim() || chatsLeft() <= 0">보내기</button>
          <small>오늘 {{ chatsLeft() }} / {{ balance.aiChat.perDay }}</small>
        </form>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.messenger {
  display: flex;
  height: 100%;
}

.rooms {
  width: 230px;
  flex: none;
  padding: 10px 8px;
  background: var(--surface-2);
  border-right: 1px solid var(--line);
  overflow-y: auto;
}
.rooms-head {
  padding: 4px 10px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.room {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border: 0;
  border-radius: 10px;
  background: none;
  text-align: left;
  cursor: pointer;
}
.room:hover {
  background: rgba(17, 20, 24, 0.04);
}
.room.selected {
  background: var(--surface);
  box-shadow: 0 1px 3px rgba(17, 20, 24, 0.08);
}
.room-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.room-name {
  font-size: 13px;
  font-weight: 600;
}
.preview {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.unread {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--devil);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}
.waiting {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--sky-strong);
}

.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 18px;
}
.avatar.sm {
  width: 28px;
  height: 28px;
  font-size: 14px;
}
.avatar.angel {
  background: var(--angel-soft);
}
.avatar.devil {
  background: var(--devil-soft);
}

.chat {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.chat-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.dept {
  margin-left: auto;
  font-size: 12px;
  color: var(--muted);
}
.affinity {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}
.affinity-bar {
  width: 72px;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.affinity-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  transition: width 0.4s ease;
}
.affinity-bar .angel {
  background: var(--angel);
}
.affinity-bar .devil {
  background: var(--devil);
}
.affinity-bar .coworker {
  background: var(--sky-strong);
}
.affinity .dept {
  margin-left: 0;
}

.messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}
.message {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin-bottom: 12px;
}
.message.mine {
  flex-direction: row-reverse;
}
.bubble {
  max-width: 78%;
  margin: 0;
  padding: 10px 13px;
  border-radius: 4px 14px 14px 14px;
  background: var(--surface-2);
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-line;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.mine .bubble {
  border-radius: 14px 4px 14px 14px;
  background: var(--accent);
  color: #fff;
}
.bubble code {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--code);
  font-family: var(--mono);
  font-size: 12.5px;
}
.message time {
  flex: none;
  font-size: 11px;
  color: var(--faint);
}
.note {
  width: fit-content;
  margin: 4px auto 14px;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  color: var(--code);
  font-size: 12px;
  font-weight: 600;
}
.typing {
  display: flex;
  gap: 4px;
  padding: 14px 16px;
}
.typing span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--faint);
  animation: dot 1s ease-in-out infinite;
}
.typing span:nth-child(2) {
  animation-delay: 0.15s;
}
.typing span:nth-child(3) {
  animation-delay: 0.3s;
}
@keyframes dot {
  0%,
  100% {
    opacity: 0.3;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.composer {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--line);
}
.composer-label {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.choices {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.choices button {
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s;
}
.choices button:hover:not(:disabled) {
  background: var(--sky-soft);
  border-color: var(--sky);
}
.choices button:disabled {
  opacity: 0.5;
  cursor: default;
}
.hint-ask {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.hint-ask button {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 9px 12px;
  border: 1px dashed var(--sky-strong);
  border-radius: 10px;
  background: var(--sky-soft);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.hint-ask button:disabled {
  opacity: 0.5;
  cursor: default;
}
.hint-ask small {
  font-size: 11px;
  color: var(--muted);
}
.talk {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.talk input {
  flex: 1;
  min-width: 0;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.talk input:focus {
  outline: none;
  border-color: var(--sky);
}
.talk button {
  padding: 9px 14px;
  border: 0;
  border-radius: 10px;
  background: var(--text);
  color: var(--surface);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.talk button:disabled {
  opacity: 0.4;
  cursor: default;
}
.talk small {
  flex: none;
  font-size: 11px;
  color: var(--muted);
}
.composer-empty {
  margin: 0;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--faint);
  font-size: 13px;
}
</style>
