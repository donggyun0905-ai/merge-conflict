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
import OfficeScene from './components/OfficeScene.vue'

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

const doneCount = computed(() => mission.steps.filter((s) => s.done).length)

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

const unread = computed(() => Math.max(0, store.messages.length - store.seenMessages))

function sitAtComputer() {
  store.view = 'computer'
  store.seenMessages = store.messages.length
}

function standUp() {
  store.view = 'office'
}

const messageList = ref<HTMLUListElement>()
watch(
  () => store.messages.length,
  async (count) => {
    if (store.view === 'computer') store.seenMessages = count
    await nextTick()
    messageList.value?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  },
)
</script>

<template>
  <div class="root">
  <OfficeScene
    v-show="store.view === 'office'"
    class="layer"
    :visible="store.view === 'office'"
    :unread="unread"
    :rank="player.rank"
    :day="player.day"
    @enter="sitAtComputer"
  />
  <Transition name="screen">
  <div v-show="store.view === 'computer'" class="app layer">
    <header class="appbar">
      <button class="back-button" @click="standUp">← 자리로</button>
      <div class="brand">
        <span class="brand-mark">M</span>
        <div class="brand-text">
          <strong>Merge Conflict</strong>
          <span>(주)다티부스</span>
        </div>
      </div>
      <span class="spacer" />
      <span v-if="savedLabel" class="saved"><span class="dot ok" />{{ savedLabel }}</span>
      <span class="chip">{{ player.rank }}</span>
      <span class="chip">Day {{ player.day }}</span>
      <button class="text-button" @click="confirmNewGame">새로 시작</button>
    </header>

    <main class="layout">
      <aside class="card messenger">
        <h2 class="card-title">메신저</h2>
        <ul ref="messageList" class="messages">
          <li v-for="(msg, i) in store.messages" :key="i" class="message">
            <span :class="['avatar', msg.from]">{{ bosses[msg.from].emoji }}</span>
            <div class="message-body">
              <div class="meta">
                <strong>{{ bosses[msg.from].name }}</strong>
                <span class="role">{{ bosses[msg.from].title }}</span>
                <time>{{ msg.time }}</time>
              </div>
              <p class="bubble">
                <template v-for="(seg, j) in segments(msg.text)" :key="j">
                  <code v-if="seg.code">{{ seg.part }}</code>
                  <template v-else>{{ seg.part }}</template>
                </template>
              </p>
            </div>
          </li>
        </ul>
      </aside>

      <section class="card workspace">
        <nav class="segmented" role="tablist">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            role="tab"
            :aria-selected="store.activeTab === tab.id"
            :class="{ active: store.activeTab === tab.id }"
            @click="store.activeTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </nav>
        <div class="pane">
          <TerminalPane
            v-show="store.activeTab === 'terminal'"
            :active="store.view === 'computer' && store.activeTab === 'terminal'"
          />
          <EditorPane v-show="store.activeTab === 'editor'" />
          <div v-show="store.activeTab === 'sql'" class="placeholder">
            <p class="placeholder-title">SQL 콘솔</p>
            <p>주니어로 승진하면 열려요.</p>
          </div>
          <WikiPane v-show="store.activeTab === 'wiki'" />
        </div>
      </section>

      <aside class="side">
        <section class="card ticket">
          <div class="ticket-head">
            <span :class="['requester', mission.from]">
              {{ bosses[mission.from].emoji }} {{ bosses[mission.from].name }} {{ bosses[mission.from].title }} 요청
            </span>
            <span class="count">{{ doneCount }}/{{ mission.steps.length }}</span>
          </div>
          <h3 class="ticket-title">{{ mission.title }}</h3>
          <div class="progress" aria-hidden="true">
            <div class="progress-fill" :style="{ width: `${(doneCount / mission.steps.length) * 100}%` }" />
          </div>
          <ol class="steps">
            <li v-for="step in mission.steps" :key="step.id" :class="{ done: step.done }">
              <span class="check" aria-hidden="true">{{ step.done ? '✓' : '' }}</span>
              {{ step.label }}
            </li>
          </ol>
          <p v-if="mission.completed" class="complete">업무 완료 🎉</p>
        </section>

        <section class="card">
          <h2 class="card-title">서비스 상태</h2>
          <ul class="services">
            <li v-for="svc in services" :key="svc.name">
              <span :class="['dot', svc.uptime >= 99 ? 'ok' : 'warn']" />
              <span class="svc-name">{{ svc.name }}</span>
              <span :class="['svc-value', svc.uptime >= 99 ? 'ok' : 'warn']">{{ svc.uptime }}%</span>
            </li>
          </ul>
        </section>
      </aside>
    </main>
  </div>
  </Transition>
  </div>
</template>

<style scoped>
.root {
  position: relative;
  height: 100vh;
  overflow: hidden;
}
.layer {
  position: absolute;
  inset: 0;
}
.app {
  display: flex;
  flex-direction: column;
  background: var(--bg);
}
.screen-enter-active { transition: opacity 0.35s ease, transform 0.35s ease; }
.screen-enter-from { opacity: 0; transform: scale(1.03); }
.back-button {
  padding: 7px 12px;
  margin-right: 6px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.back-button:hover { background: var(--sky-soft); }

/* ── App bar ─────────────────────────────── */
.appbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 24px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.brand { display: flex; align-items: center; gap: 12px; }
.brand-mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--accent);
  color: #fff;
  font-weight: 700;
}
.brand-text { display: flex; flex-direction: column; line-height: 1.25; }
.brand-text strong { font-size: 15px; }
.brand-text span { font-size: 12px; color: var(--muted); }
.spacer { flex: 1; }
.saved {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 6px;
  font-size: 12px;
  color: var(--muted);
}
.chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--surface-2);
  font-size: 13px;
  font-weight: 500;
}
.text-button {
  margin-left: 4px;
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.text-button:hover { background: var(--sky-soft); }

/* ── Layout & cards ──────────────────────── */
.layout {
  flex: 1;
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr) 290px;
  gap: 16px;
  padding: 16px;
  min-height: 0;
}
.card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 18px;
}
.card-title {
  margin: 0 0 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

/* ── Messenger ───────────────────────────── */
.messenger { overflow-y: auto; min-height: 0; }
.messages { list-style: none; margin: 0; padding: 0; }
.message { display: flex; gap: 10px; margin-bottom: 16px; }
.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 18px;
}
.avatar.angel { background: var(--angel-soft); }
.avatar.devil { background: var(--devil-soft); }
.message-body { min-width: 0; flex: 1; }
.meta { display: flex; align-items: baseline; gap: 6px; font-size: 13px; }
.role { color: var(--muted); }
.meta time { margin-left: auto; color: var(--faint); font-size: 12px; }
.bubble {
  margin: 6px 0 0;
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

/* ── Workspace ───────────────────────────── */
.workspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  overflow: hidden;
}
.segmented {
  display: inline-flex;
  align-self: flex-start;
  flex: none;
  max-width: 100%;
  overflow-x: auto;
  gap: 2px;
  padding: 3px;
  border-radius: 11px;
  background: var(--surface-2);
}
.segmented button {
  flex: none;
  white-space: nowrap;
  padding: 7px 16px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.segmented button:hover { color: var(--text); }
.segmented button.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(17, 20, 24, 0.12);
}
.pane { flex: 1; min-height: 0; overflow: auto; }
.pane > * { height: 100%; }
.placeholder {
  display: grid;
  place-content: center;
  text-align: center;
  color: var(--muted);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.placeholder p { margin: 2px 0; }
.placeholder-title { color: var(--text); font-weight: 600; }

/* ── Side column ─────────────────────────── */
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  overflow-y: auto;
}
.ticket-head { display: flex; align-items: center; justify-content: space-between; }
.requester {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.requester.devil { background: var(--devil-soft); color: var(--devil); }
.requester.angel { background: var(--angel-soft); color: var(--angel); }
.count { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.ticket-title { margin: 12px 0 10px; font-size: 16px; line-height: 1.45; }
.progress {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--sky-strong);
  transition: width 0.4s ease;
}
.steps { list-style: none; margin: 16px 0 0; padding: 0; }
.steps li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  font-size: 14px;
  color: var(--muted);
}
.steps li.done { color: var(--text); }
.check {
  flex: none;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid #c9d9e6;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
}
.steps li.done .check { border-color: var(--accent); background: var(--accent); }
.complete {
  margin: 14px 0 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--ok-soft);
  color: var(--ok);
  font-weight: 600;
  font-size: 14px;
  text-align: center;
}

.services { list-style: none; margin: 0; padding: 0; }
.services li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  font-size: 14px;
}
.services li + li { border-top: 1px solid var(--line); }
.svc-name { flex: 1; }
.svc-value { font-weight: 600; font-variant-numeric: tabular-nums; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.dot.ok { background: var(--ok); }
.dot.warn { background: var(--warn); }
.svc-value.ok { color: var(--ok); }
.svc-value.warn { color: var(--warn); }
</style>
