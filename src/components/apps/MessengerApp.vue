<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { bosses } from '../../data/messages'
import type { BossId } from '../../data/messages'
import { store, unreadIn } from '../../game/store'
import { desktop } from '../../os/windows'

const props = defineProps<{ active: boolean }>()

const rooms: BossId[] = ['devil', 'angel']
const room = computed(() => desktop.messengerRoom)
const roomMessages = computed(() => store.messages.filter((m) => m.from === room.value))

function lastOf(id: BossId) {
  const list = store.messages.filter((m) => m.from === id)
  return list[list.length - 1]
}

/** Split a message into plain text and `code` parts. */
function segments(text: string) {
  return text.split('`').map((part, i) => ({ code: i % 2 === 1, part }))
}

const list = ref<HTMLDivElement>()

// Reading a room while the window is open marks it as read.
watch(
  [() => props.active, room, () => roomMessages.value.length],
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
      <div class="rooms-head">대화</div>
      <button
        v-for="id in rooms"
        :key="id"
        :class="['room', { selected: room === id }]"
        @click="desktop.messengerRoom = id"
      >
        <span :class="['avatar', id]">{{ bosses[id].emoji }}</span>
        <span class="room-text">
          <span class="room-name">{{ bosses[id].name }} {{ bosses[id].title }}</span>
          <span class="preview">{{ lastOf(id)?.text.replace(/`/g, '') ?? '' }}</span>
        </span>
        <span v-if="unreadIn(id) > 0 && room !== id" class="unread">{{ unreadIn(id) }}</span>
      </button>
    </aside>

    <section class="chat">
      <header class="chat-head">
        <span :class="['avatar', 'sm', room]">{{ bosses[room].emoji }}</span>
        <strong>{{ bosses[room].name }} {{ bosses[room].title }}</strong>
        <span class="status">{{ room === 'angel' ? '온라인' : '회의 중' }}</span>
      </header>
      <div ref="list" class="messages">
        <div v-for="(msg, i) in roomMessages" :key="i" class="message">
          <p class="bubble">
            <template v-for="(seg, j) in segments(msg.text)" :key="j">
              <code v-if="seg.code">{{ seg.part }}</code>
              <template v-else>{{ seg.part }}</template>
            </template>
          </p>
          <time>{{ msg.time }}</time>
        </div>
      </div>
      <footer class="composer">메시지 보내기는 다음 업데이트에서 열려요</footer>
    </section>
  </div>
</template>

<style scoped>
.messenger { display: flex; height: 100%; }

.rooms {
  width: 230px;
  flex: none;
  padding: 10px 8px;
  background: var(--surface-2);
  border-right: 1px solid var(--line);
  overflow-y: auto;
}
.rooms-head { padding: 4px 10px 10px; font-size: 12px; font-weight: 600; color: var(--muted); }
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
.room:hover { background: rgba(17, 20, 24, 0.04); }
.room.selected { background: var(--surface); box-shadow: 0 1px 3px rgba(17, 20, 24, 0.08); }
.room-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.room-name { font-size: 13px; font-weight: 600; }
.preview { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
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

.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 18px;
}
.avatar.sm { width: 28px; height: 28px; font-size: 14px; }
.avatar.angel { background: var(--angel-soft); }
.avatar.devil { background: var(--devil-soft); }

.chat { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.chat-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.status { margin-left: auto; font-size: 12px; color: var(--muted); }
.messages { flex: 1; overflow-y: auto; padding: 16px; }
.message { display: flex; align-items: flex-end; gap: 8px; margin-bottom: 12px; }
.bubble {
  max-width: 80%;
  margin: 0;
  padding: 10px 13px;
  border-radius: 4px 14px 14px 14px;
  background: var(--surface-2);
  font-size: 14px;
  line-height: 1.6;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.bubble code {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--surface);
  color: var(--code);
  font-family: var(--mono);
  font-size: 12.5px;
}
.message time { flex: none; font-size: 11px; color: var(--faint); }
.composer {
  margin: 0 16px 14px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--faint);
  font-size: 13px;
}
</style>
