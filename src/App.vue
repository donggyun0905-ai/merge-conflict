<script setup lang="ts">
import { ref } from 'vue'
import { bosses, firstDayMessages } from './data/messages'

type AppTab = 'terminal' | 'editor' | 'sql' | 'wiki'

const tabs: { id: AppTab; label: string; hint: string }[] = [
  { id: 'terminal', label: '터미널', hint: 'xterm.js 기반 터미널이 들어올 자리예요.' },
  { id: 'editor', label: '코드', hint: 'Monaco Editor가 들어올 자리예요.' },
  { id: 'sql', label: 'SQL', hint: 'PGlite(브라우저 PostgreSQL) 콘솔이 들어올 자리예요.' },
  { id: 'wiki', label: '사내 위키', hint: '기술 교과서가 들어올 자리예요.' },
]

const activeTab = ref<AppTab>('terminal')

const player = { rank: '인턴', day: 1 }
const services = [
  { name: 'Dativus', uptime: 99.2 },
  { name: 'Engram', uptime: 100 },
  { name: 'Life Coach', uptime: 97.8 },
]
</script>

<template>
  <div class="desktop">
    <header class="topbar">
      <strong class="logo">🔀 Merge Conflict</strong>
      <span class="company">(주)다티부스</span>
      <span class="spacer" />
      <span>{{ player.rank }}</span>
      <span>Day {{ player.day }}</span>
    </header>

    <main class="workspace">
      <aside class="messenger">
        <h2>메신저</h2>
        <ul>
          <li
            v-for="(msg, i) in firstDayMessages"
            :key="i"
            :class="['msg', msg.from]"
          >
            <div class="who">
              {{ bosses[msg.from].emoji }} {{ bosses[msg.from].name }} {{ bosses[msg.from].title }}
              <time>{{ msg.time }}</time>
            </div>
            <p>{{ msg.text }}</p>
          </li>
        </ul>
      </aside>

      <section class="window">
        <nav class="tabs">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            :class="{ active: activeTab === tab.id }"
            @click="activeTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </nav>
        <div class="pane">
          <p>{{ tabs.find((t) => t.id === activeTab)?.hint }}</p>
        </div>
      </section>

      <aside class="status">
        <h2>서비스 상태</h2>
        <ul>
          <li v-for="svc in services" :key="svc.name">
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

.workspace {
  flex: 1;
  display: grid;
  grid-template-columns: 300px 1fr 220px;
  gap: 1px;
  background: var(--line);
  min-height: 0;
}
.workspace > * {
  background: var(--bg);
  padding: 16px;
  overflow: auto;
}

h2 {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
ul { list-style: none; margin: 0; padding: 0; }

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
.msg p { margin: 6px 0 0; font-size: 14px; line-height: 1.5; }

.window { display: flex; flex-direction: column; padding: 0; }
.tabs { display: flex; border-bottom: 1px solid var(--line); background: var(--panel); }
.tabs button {
  padding: 10px 18px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  border-bottom: 2px solid transparent;
}
.tabs button.active { color: var(--text); border-bottom-color: var(--accent); }
.pane {
  flex: 1;
  padding: 20px;
  font-family: var(--mono);
  color: var(--muted);
}

.status li {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
.ok { color: var(--ok); }
.warn { color: var(--warn); }
</style>
