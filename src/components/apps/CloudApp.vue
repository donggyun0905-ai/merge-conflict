<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { cloud, formatCode, joinBoard, leaveBoard, loadFrom, refreshTop, setAuto, upload } from '../../game/cloud'
import { store } from '../../game/store'

/** Back the game up to the cloud, carry it to another device, and see the ranking. */
const tab = ref<'save' | 'rank'>('save')
const showCode = ref(false)
const typed = ref('')
// The ranking name starts as the player's own name for this slot.
const name = ref(cloud.name ?? store.profile.name ?? '')
const confirmLoad = ref(false)
const copied = ref(false)

const when = (at: number | null) =>
  at ? new Date(at * 1000).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : ''

async function copy() {
  if (!cloud.code) return
  await navigator.clipboard?.writeText(formatCode(cloud.code)).catch(() => {})
  copied.value = true
  setTimeout(() => (copied.value = false), 1600)
}

async function load() {
  if (!confirmLoad.value) {
    confirmLoad.value = true
    return
  }
  confirmLoad.value = false
  await loadFrom(typed.value)
}

onMounted(() => void refreshTop())
</script>

<template>
  <div class="cloud-app">
    <nav class="tabs" role="tablist">
      <button role="tab" :aria-selected="tab === 'save'" @click="tab = 'save'">클라우드 저장</button>
      <button role="tab" :aria-selected="tab === 'rank'" @click="tab = 'rank'">랭킹</button>
    </nav>

    <p v-if="cloud.off" class="banner">클라우드가 아직 꺼져 있어요. 게임은 지금처럼 이 브라우저에 자동 저장돼요.</p>
    <p v-else-if="cloud.message" class="banner" :class="{ error: cloud.error }" role="status">{{ cloud.message }}</p>

    <section v-if="tab === 'save'" class="pane">
      <div class="card">
        <h3>내 저장 코드</h3>
        <template v-if="cloud.code">
          <p class="code">
            <code>{{ showCode ? formatCode(cloud.code) : '••••-••••-••••-' + cloud.code.slice(-4) }}</code>
            <button class="ghost" @click="showCode = !showCode">{{ showCode ? '가리기' : '보기' }}</button>
            <button class="ghost" @click="copy">{{ copied ? '복사됨' : '복사' }}</button>
          </p>
          <p class="note">
            이 코드가 열쇠예요. 다른 기기에서 이 코드를 넣으면 이어서 할 수 있어요. 남에게 알려 주지 마세요.
          </p>
        </template>
        <p v-else class="note">처음 올리면 이 브라우저만의 저장 코드가 만들어져요. 계정은 필요 없어요.</p>
        <div class="actions">
          <button class="primary" :disabled="cloud.busy" @click="upload">지금 올리기</button>
          <label class="check">
            <input
              type="checkbox"
              :checked="cloud.auto"
              @change="setAuto(($event.target as HTMLInputElement).checked)"
            />
            잘 때마다 자동으로 올리기
          </label>
          <span v-if="cloud.savedAt" class="note">마지막으로 올린 때: {{ when(cloud.savedAt) }}</span>
        </div>
      </div>

      <div class="card">
        <h3>다른 기기의 게임 이어하기</h3>
        <form class="row" @submit.prevent="load">
          <input
            v-model="typed"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxlength="24"
            autocomplete="off"
            spellcheck="false"
          />
          <button class="primary" :disabled="cloud.busy || !typed.trim()">
            {{ confirmLoad ? '정말 불러오기' : '불러오기' }}
          </button>
        </form>
        <p v-if="confirmLoad" class="warn">
          이 브라우저의 진행 상황이 그 코드의 게임으로 바뀌어요. 한 번 더 누르면 불러와요.
        </p>
        <p class="note">진행 상황(직급 · 기록 · 메시지)만 옮겨져요. 터미널 파일은 각 기기의 PC 에 따로 있어요.</p>
      </div>
    </section>

    <section v-else class="pane">
      <div class="card">
        <h3>랭킹에 이름 올리기</h3>
        <form class="row" @submit.prevent="joinBoard(name)">
          <input v-model="name" placeholder="표시할 이름 (2~12자)" maxlength="12" />
          <button class="primary" :disabled="cloud.busy">{{ cloud.name ? '이름 바꾸기' : '올리기' }}</button>
          <button v-if="cloud.name" type="button" class="ghost" :disabled="cloud.busy" @click="leaveBoard">
            내리기
          </button>
        </form>
        <p class="note">
          순위는 직급 → 별 → 근무일(적을수록 위) 순이에요. 기록은 클라우드에 올린 세이브로 매겨지고, 올릴 때마다
          갱신돼요.
          <b v-if="cloud.name && cloud.place">지금 {{ cloud.place }}위 · {{ cloud.name }}</b>
        </p>
      </div>

      <table v-if="cloud.top.length" class="board">
        <thead>
          <tr>
            <th>#</th>
            <th>이름</th>
            <th>직급</th>
            <th>별</th>
            <th>업무</th>
            <th>근무일</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in cloud.top" :key="i" :class="{ me: cloud.place === i + 1 }">
            <td>{{ i + 1 }}</td>
            <td>{{ r.name }}</td>
            <td>{{ r.rank }}</td>
            <td>{{ r.stars }}</td>
            <td>{{ r.missions }}</td>
            <td>{{ r.day }}일</td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="!cloud.off" class="note empty">아직 아무도 없어요. 첫 번째로 올려 보세요.</p>
      <button class="ghost refresh" :disabled="cloud.busy" @click="refreshTop">새로고침</button>
    </section>
  </div>
</template>

<style scoped>
.cloud-app {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  padding: 14px 18px;
  font-size: 14px;
}
.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
.tabs button {
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  border-color: #121417;
  background: #121417;
  color: #fff;
}
.banner {
  margin: 0 0 12px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.banner.error {
  background: #fdecea;
  color: #8f2d25;
}
.pane {
  display: grid;
  gap: 12px;
}
.card {
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
h3 {
  margin: 0 0 8px;
  font-size: 15px;
}
.code {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}
.code code {
  padding: 6px 10px;
  border-radius: 8px;
  background: #121417;
  color: #8fcdf0;
  font-size: 15px;
  letter-spacing: 0.06em;
}
.note {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--muted);
}
.note b {
  display: block;
  margin-top: 4px;
  color: #121417;
}
.warn {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: #8f2d25;
}
.actions,
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.row input {
  flex: 1;
  min-width: 180px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
button.primary {
  padding: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
button.ghost {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.board {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.board th,
.board td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.board th {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.board tr.me td {
  background: var(--sky-soft);
  font-weight: 700;
}
.empty {
  text-align: center;
}
.refresh {
  justify-self: end;
}
</style>
