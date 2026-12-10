<script setup lang="ts">
import { computed, ref } from 'vue'
import { canRestartDay, restartDay } from '../game/save'
import { morningInfo } from '../game/morning'
import { store } from '../game/store'

/**
 * 오늘 처음부터 (game/morning.ts): asks once in place (no browser dialog), then puts the save, the PC
 * disk and the company database back to this morning and reloads. In the pause menu and the portal.
 */
const asking = ref(false)
const busy = ref(false)
const error = ref('')
const ready = computed(() => canRestartDay())

async function go() {
  busy.value = true
  error.value = ''
  // On success the page reloads; only a failure comes back here.
  error.value = (await restartDay()) ?? ''
  busy.value = false
}
</script>

<template>
  <div class="restart-day">
    <button
      v-if="!asking"
      class="open"
      :disabled="!ready"
      title="오늘 아침 출근한 때로 돌아가서 하루를 다시 해요"
      @click="asking = true"
    >
      오늘 처음부터
    </button>
    <div v-else class="ask" role="group" aria-label="오늘 처음부터 다시 하기">
      <p>
        <b>Day {{ store.career.day }} 아침 9:00</b> 으로 돌아가요. 그 뒤에 한 일 (PC 파일 · DB · 메시지 · 돈) 은 모두
        사라져요.
      </p>
      <p v-if="morningInfo.restarts" class="muted">오늘 {{ morningInfo.restarts }}번 다시 했어요.</p>
      <div class="row">
        <button class="yes" :disabled="busy" @click="go">{{ busy ? '되돌리는 중…' : '처음부터 다시' }}</button>
        <button class="no" :disabled="busy" @click="asking = false">취소</button>
      </div>
    </div>
    <p v-if="!ready" class="muted">오늘은 아침 저장본이 없어요. 다음 출근부터 쓸 수 있어요.</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.restart-day {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  max-width: 320px;
  text-align: center;
}
button {
  padding: 7px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.ask {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
}
.ask p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}
.row {
  display: flex;
  gap: 6px;
  justify-content: center;
}
.yes {
  border-color: var(--text);
  background: var(--text);
  color: var(--surface);
}
.muted {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.error {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
}
</style>
