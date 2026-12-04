<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import AppWindow from './AppWindow.vue'
import TerminalPane from '../TerminalPane.vue'
import EditorPane from '../EditorPane.vue'
import WikiPane from '../WikiPane.vue'
import MessengerApp from '../apps/MessengerApp.vue'
import PortalApp from '../apps/PortalApp.vue'
import SqlApp from '../apps/SqlApp.vue'
import ArchiveApp from '../apps/ArchiveApp.vue'
import { bosses } from '../../data/messages'
import type { BossId } from '../../data/messages'
import { store, totalUnread } from '../../game/store'
import { saveInfo, startNewGame } from '../../game/save'
import { rankName } from '../../game/career'
import StatusChips from '../StatusChips.vue'
import { requestClockOut } from '../../game/visits'
import { apps, desktop, dismissToast, focusedApp, isOpen, openApp, pushToast, taskbarClick } from '../../os/windows'
import type { AppId } from '../../os/windows'

const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ standUp: [] }>()

const area = ref<HTMLDivElement>()
const selected = ref<AppId | null>(null)
let observer: ResizeObserver | null = null

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    desktop.bounds = { w: entry.contentRect.width, h: entry.contentRect.height }
  })
  observer.observe(area.value!)
})
onBeforeUnmount(() => observer?.disconnect())

const clockText = computed(() => {
  const h = Math.floor(store.clock / 60)
  const m = store.clock % 60
  return `${h < 12 ? '오전' : '오후'} ${String(h % 12 || 12)}:${String(m).padStart(2, '0')}`
})
const savedTitle = computed(() =>
  saveInfo.savedAt ? `자동 저장됨 ${new Date(saveInfo.savedAt).toLocaleTimeString('ko-KR')}` : '',
)
const unread = computed(() => totalUnread())

// New boss messages pop up as notifications unless that chat is already in front.
watch(
  () => store.messages.length,
  (count, before) => {
    if (!props.active) return
    for (const msg of store.messages.slice(before, count)) {
      if (msg.mine || msg.system) continue
      const reading = focusedApp.value === 'messenger' && desktop.messengerRoom === msg.from
      if (!reading) pushToast(msg.from, msg.text.replace(/`/g, ''))
    }
  },
)

function openToast(id: number, from: BossId) {
  desktop.messengerRoom = from
  openApp('messenger')
  dismissToast(id)
}

function openFromBell() {
  const room = (['devil', 'angel'] as BossId[]).find(
    (r) => store.messages.filter((m) => m.from === r).length > store.seenByRoom[r],
  )
  if (room) desktop.messengerRoom = room
  openApp('messenger')
}

function confirmNewGame() {
  if (confirm('지금까지의 진행 상황이 모두 사라지고 첫 출근부터 다시 시작해요. 계속할까요?')) {
    startNewGame()
  }
}

/** Clock out — unless someone stops you on the way out. */
function goHome() {
  desktop.startOpen = false
  requestClockOut()
}

function leaveDesk() {
  desktop.startOpen = false
  emit('standUp')
}

function clickDesktop() {
  selected.value = null
  desktop.startOpen = false
}
</script>

<template>
  <div class="desktop">
    <div ref="area" class="area" @pointerdown.self="clickDesktop">
      <div class="wallpaper" aria-hidden="true">
        <span class="wp-logo">DATIVUS</span>
        <span class="wp-tag">AI · DATA · TRUST</span>
      </div>

      <ul class="icons" @pointerdown.self="clickDesktop">
        <li v-for="app in apps" :key="app.id">
          <button
            :class="['icon', { selected: selected === app.id }]"
            @click="selected = app.id"
            @dblclick="openApp(app.id)"
            @keydown.enter="openApp(app.id)"
          >
            <AppIcon :app="app.id" :size="52" />
            <span class="label">{{ app.name }}</span>
          </button>
        </li>
      </ul>

      <AppWindow v-for="win in desktop.windows" v-show="!win.minimized" :key="win.app" :win="win">
        <PortalApp v-if="win.app === 'portal'" />
        <MessengerApp v-else-if="win.app === 'messenger'" :active="active && !win.minimized" />
        <TerminalPane v-else-if="win.app === 'terminal'" :active="active && focusedApp === 'terminal'" />
        <EditorPane v-else-if="win.app === 'editor'" />
        <WikiPane v-else-if="win.app === 'wiki'" />
        <ArchiveApp v-else-if="win.app === 'archive'" :active="active && focusedApp === 'archive'" />
        <SqlApp v-else-if="win.app === 'sql'" />
      </AppWindow>

      <TransitionGroup name="toast" tag="div" class="toasts">
        <button v-for="t in desktop.toasts" :key="t.id" class="toast" @click="openToast(t.id, t.from)">
          <span :class="['avatar', t.from]">{{ bosses[t.from].emoji }}</span>
          <span class="toast-text">
            <strong>{{ bosses[t.from].name }} {{ bosses[t.from].title }}</strong>
            <span>{{ t.text }}</span>
          </span>
        </button>
      </TransitionGroup>

      <Transition name="start">
        <div v-if="desktop.startOpen" class="start-menu">
          <div class="profile">
            <span class="me">👤</span>
            <div>
              <strong>{{ rankName }}</strong>
              <span>intern@dativus.example · Day {{ store.career.day }}</span>
            </div>
          </div>
          <p class="section">앱</p>
          <div class="start-apps">
            <button v-for="app in apps" :key="app.id" @click="openApp(app.id)">
              <AppIcon :app="app.id" :size="40" />
              <span>{{ app.name }}</span>
            </button>
          </div>
          <div class="start-foot">
            <button class="danger" @click="confirmNewGame">새로 시작</button>
            <template v-if="store.home.at">
              <button class="primary" @click="leaveDesk">노트북 덮기</button>
            </template>
            <template v-else>
              <button @click="leaveDesk">자리로</button>
              <button class="primary" @click="goHome">퇴근하기</button>
            </template>
          </div>
        </div>
      </Transition>
    </div>

    <footer class="taskbar">
      <button
        :class="['start', { on: desktop.startOpen }]"
        title="시작"
        @click="desktop.startOpen = !desktop.startOpen"
      >
        M
      </button>
      <div class="pinned">
        <button
          v-for="app in apps"
          :key="app.id"
          :class="['task', { open: isOpen(app.id), focused: focusedApp === app.id }]"
          :title="app.name"
          @click="taskbarClick(app.id)"
        >
          <AppIcon :app="app.id" :size="30" />
          <span class="indicator" />
        </button>
      </div>
      <span class="spacer" />
      <button class="tray bell" title="알림" @click="openFromBell">
        🔔<span v-if="unread > 0" class="bell-count">{{ unread }}</span>
      </button>
      <StatusChips class="tray-status" />
      <div class="tray clock" :title="savedTitle">
        <span>{{ clockText }}</span>
        <small>Day {{ store.career.day }}</small>
      </div>
      <button v-if="store.home.at" class="tray leave" title="노트북 덮기" @click="leaveDesk">💻 덮기</button>
      <button v-else class="tray leave" title="자리에서 일어나기" @click="leaveDesk">🪑 자리로</button>
    </footer>
  </div>
</template>

<style scoped>
.desktop {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.area {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background:
    radial-gradient(1200px 600px at 85% 110%, rgba(47, 143, 208, 0.35), transparent 60%),
    radial-gradient(900px 500px at 10% -10%, rgba(255, 255, 255, 0.9), transparent 60%),
    linear-gradient(160deg, #d9efff 0%, #bfe3fa 45%, #9fd2f3 100%);
}
.wallpaper {
  position: absolute;
  right: 48px;
  bottom: 40px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  pointer-events: none;
}
.wp-logo {
  font-size: 64px;
  font-weight: 800;
  letter-spacing: 10px;
  color: rgba(17, 20, 24, 0.08);
}
.wp-tag {
  font-size: 14px;
  letter-spacing: 6px;
  color: rgba(17, 20, 24, 0.12);
}

.icons {
  position: absolute;
  top: 16px;
  left: 12px;
  bottom: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 6px;
}
.icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 92px;
  padding: 8px 4px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: none;
  cursor: default;
}
.icon:hover {
  background: rgba(255, 255, 255, 0.35);
}
.icon.selected {
  background: rgba(255, 255, 255, 0.55);
  border-color: rgba(255, 255, 255, 0.8);
}
.label {
  font-size: 12px;
  font-weight: 600;
  color: #0f1a24;
  text-align: center;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.8);
}

/* Toasts */
.toasts {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 9500;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 340px;
}
.toast {
  display: flex;
  gap: 12px;
  padding: 14px;
  border: 1px solid rgba(17, 20, 24, 0.08);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 32px rgba(17, 20, 24, 0.18);
  text-align: left;
  cursor: pointer;
}
.toast-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  font-size: 13px;
}
.toast-text span {
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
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
.avatar.angel {
  background: var(--angel-soft);
}
.avatar.devil {
  background: var(--devil-soft);
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(30px);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(30px);
}

/* Start menu */
.start-menu {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 9000;
  width: 380px;
  padding: 18px;
  border: 1px solid rgba(17, 20, 24, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(14px);
  box-shadow: 0 18px 48px rgba(17, 20, 24, 0.22);
}
.start-enter-active,
.start-leave-active {
  transition: all 0.18s ease;
}
.start-enter-from,
.start-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
.profile {
  display: flex;
  align-items: center;
  gap: 12px;
}
.profile div {
  display: flex;
  flex-direction: column;
}
.profile strong {
  font-size: 15px;
}
.profile span {
  font-size: 12px;
  color: var(--muted);
}
.me {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--sky-soft);
  font-size: 22px;
}
.section {
  margin: 16px 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.start-apps {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.start-apps button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 4px;
  border: 0;
  border-radius: 10px;
  background: none;
  font-size: 12px;
  cursor: pointer;
}
.start-apps button:hover {
  background: var(--sky-soft);
}
.start-foot {
  display: flex;
  gap: 6px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.start-foot button {
  padding: 8px 14px;
  border: 0;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.start-foot .primary {
  background: var(--accent);
  color: #fff;
}
.start-foot .danger {
  margin-right: auto;
  background: none;
  color: var(--devil);
}
.start-foot button:not(.primary):not(.danger) {
  background: var(--surface-2);
}
.start-foot .danger:hover {
  background: var(--devil-soft);
}

/* Taskbar */
.taskbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 52px;
  padding: 0 10px;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(16px);
  border-top: 1px solid rgba(17, 20, 24, 0.08);
}
.start {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-weight: 800;
  cursor: pointer;
}
.start.on,
.start:hover {
  background: #2b3036;
}
.pinned {
  display: flex;
  gap: 2px;
  margin-left: 6px;
}
.task {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: none;
  cursor: pointer;
}
.task:hover {
  background: rgba(17, 20, 24, 0.06);
}
.task.focused {
  background: rgba(17, 20, 24, 0.08);
}
.indicator {
  position: absolute;
  bottom: 2px;
  width: 0;
  height: 3px;
  border-radius: 2px;
  background: var(--sky-strong);
  transition: width 0.15s;
}
.task.open .indicator {
  width: 6px;
}
.task.focused .indicator {
  width: 16px;
}
.spacer {
  flex: 1;
}
.tray-status {
  margin-right: 4px;
}
.tray {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: none;
  font-size: 13px;
  cursor: pointer;
}
.tray:hover {
  background: rgba(17, 20, 24, 0.06);
}
.bell {
  position: relative;
  font-size: 16px;
}
.bell-count {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--devil);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
}
.clock {
  flex-direction: column;
  justify-content: center;
  gap: 0;
  line-height: 1.2;
  cursor: default;
  font-variant-numeric: tabular-nums;
}
.clock small {
  font-size: 11px;
  color: var(--muted);
}
.leave {
  font-weight: 600;
}
</style>
