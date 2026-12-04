<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { bosses } from './data/messages'
import { store } from './game/store'
import type { AppTab } from './game/store'
import { mission } from './game/mission'
import { saveInfo, startNewGame } from './game/save'
import TerminalPane from './components/TerminalPane.vue'
import EditorPane from './components/EditorPane.vue'
import WikiPane from './components/WikiPane.vue'

const editorLabel = computed(() =>
  store.openFilePath ? `코드 · ${store.openFilePath.split('/').pop()}` : '코드',
)

const tabs = computed<{ id: AppTab; label: string }[]>(() => [
  { id: 'terminal', label: '터미널' },
  { id: 'editor', label: editorLabel.value },
  { id: 'sql', label: 'SQL' },
  { id: 'wiki', label: '사내 위키' },
])

const player = { rank: '인턴', day: 1 }
const services = computed(() => [
  { name: 'Dativus', uptime: 99.2 },
  { name: 'Engram', uptime: 100 },
  { name: '맑은 출근길', uptime: mission.completed ? 99.9 : 96.4 },
])

const savedLabel = computed(() => {
  if (!saveInfo.savedAt) return ''
  const t = new Date(saveInfo.savedAt)
  return `자동 저장됨 ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
})

function confirmNewGame() {
  if (confirm('지금까지의 진행 상황이 모두 사라지고 첫 출근부터 다시 시작해요. 계속할까요?')) {
    startNewGame()
  }
}

/** Split a message into plain text and `code` parts. */
function segments(text: string) {
  return text.split('`').map((part, i) => ({ code: i % 2 === 1, part }))
}

const messageList = ref<HTMLUListElement>()
watch(
  () => store.messages.length,
  async () => {
    await nextTick()
    messageList.value?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  },
)
</script>

<template>
  <div class="desktop">
    <header class="topbar">
      <strong class="logo">🔀 Merge Conflict</strong>
      <span class="company">(주)다티부스</span>
      <span class="spacer" />
      <span class="saved">{{ savedLabel }}</span>
      <span>{{ player.rank }}</span>
      <span>Day {{ player.day }}</span>
      <button class="new-game" @click="confirmNewGame">새로 시작</button>
    </header>

    <main class="workspace">
      <aside class="messenger">
        <h2>메신저</h2>
        <ul ref="messageList">
          <li v-for="(msg, i) in store.messages" :key="i" :class="['msg', msg.from]">
            <div class="who">
              {{ bosses[msg.from].emoji }} {{ bosses[msg.from].name }} {{ bosses[msg.from].title }}
              <time>{{ msg.time }}</time>
            </div>
            <p>
              <template v-for="(seg, j) in segments(msg.text)" :key="j">
                <code v-if="seg.code">{{ seg.part }}</code>
                <template v-else>{{ seg.part }}</template>
              </template>
            </p>
          </li>
        </ul>
      </aside>

      <section class="window">
        <nav class="tabs">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            :class="{ active: store.activeTab === tab.id }"
            @click="store.activeTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </nav>
        <div class="pane">
          <TerminalPane v-show="store.activeTab === 'terminal'" :active="store.activeTab === 'terminal'" />
          <EditorPane v-show="store.activeTab === 'editor'" />
          <div v-show="store.activeTab === 'sql'" class="placeholder">
            SQL 콘솔은 주니어 승진 후 열려요. (PGlite 예정)
          </div>
          <WikiPane v-show="store.activeTab === 'wiki'" />
        </div>
      </section>

      <aside class="status">
        <h2>오늘의 업무</h2>
        <div class="ticket">
          <div class="ticket-title">{{ bosses[mission.from].emoji }} {{ mission.title }}</div>
          <ol>
            <li v-for="step in mission.steps" :key="step.id" :class="{ done: step.done }">
              {{ step.done ? '✅' : '⬜' }} {{ step.label }}
            </li>
          </ol>
          <div v-if="mission.completed" class="clear">업무 완료 🎉</div>
        </div>

        <h2>서비스 상태</h2>
        <ul>
          <li v-for="svc in services" :key="svc.name" class="svc">
            <span>{{ svc.name }}</span>
            <span :class="svc.uptime >= 99 ? 'ok' : 'warn'">{{ svc.uptime }}%</span>
          </li>
        </ul>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.desktop {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.topbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 20px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.logo { font-size: 16px; }
.company { color: var(--muted); }
.spacer { flex: 1; }
.saved { color: var(--muted); font-size: 12px; }
.new-game {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.new-game:hover { color: var(--text); border-color: var(--muted); }

.workspace {
  flex: 1;
  display: grid;
  grid-template-columns: 300px 1fr 260px;
  gap: 1px;
  background: var(--line);
  min-height: 0;
}
.workspace > * {
  background: var(--bg);
  padding: 16px;
  overflow: auto;
  min-height: 0;
}

h2 {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
ul, ol { list-style: none; margin: 0; padding: 0; }

.msg {
  padding: 10px 12px;
  margin-bottom: 10px;
  border-radius: 8px;
  background: var(--panel);
  border-left: 3px solid transparent;
}
.msg.angel { border-left-color: var(--angel); }
.msg.devil { border-left-color: var(--devil); }
.who { font-size: 13px; font-weight: 600; display: flex; gap: 6px; }
.who time { margin-left: auto; color: var(--muted); font-weight: 400; }
.msg p { margin: 6px 0 0; font-size: 14px; line-height: 1.55; word-break: keep-all; }
.msg code {
  font-family: var(--mono);
  font-size: 12.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--bg);
  color: var(--accent);
  word-break: break-all;
}

.window { display: flex; flex-direction: column; padding: 0; overflow: hidden; }
.tabs { display: flex; border-bottom: 1px solid var(--line); background: var(--panel); }
.tabs button {
  padding: 10px 18px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
}
.tabs button.active { color: var(--text); border-bottom-color: var(--accent); }
.pane { flex: 1; min-height: 0; overflow: auto; }
.pane > * { height: 100%; }
.placeholder { padding: 24px; color: var(--muted); }

.ticket {
  padding: 12px;
  margin-bottom: 24px;
  border-radius: 8px;
  background: var(--panel);
  border-left: 3px solid var(--devil);
}
.ticket-title { font-size: 14px; font-weight: 600; margin-bottom: 10px; line-height: 1.4; }
.ticket li { font-size: 13px; padding: 3px 0; color: var(--muted); }
.ticket li.done { color: var(--text); }
.clear { margin-top: 10px; color: var(--ok); font-weight: 600; font-size: 14px; }

.svc {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.ok { color: var(--ok); }
.warn { color: var(--warn); }
</style>
