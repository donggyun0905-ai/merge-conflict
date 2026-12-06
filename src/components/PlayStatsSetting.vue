<script setup lang="ts">
import { computed, ref } from 'vue'
import { playStats } from '../game/playStats'

/** The switch for anonymous play statistics, with exactly what would be sent. Kept on this device. */
const showing = ref(false)
const sample = computed(() =>
  JSON.stringify(
    playStats.queue[0] ?? { mission: 'first-commit', minutes: 42, tries: 2, hints: 1, revealed: false, failed: false },
    null,
    1,
  ),
)
</script>

<template>
  <fieldset class="stats">
    <legend>플레이 통계</legend>
    <label class="switch">
      <input v-model="playStats.on" type="checkbox" />
      <span>익명 플레이 통계 보내기</span>
    </label>
    <p class="note">
      업무마다 걸린 게임 시간 · 헛손질 수 · 힌트 수만 보내요. 어디서 많이 막히는지 보고 난이도를 고치는 데 써요. 이름 ·
      세이브 · 입력한 명령은 보내지 않아요.
      <button class="peek" :aria-expanded="showing" @click="showing = !showing">
        {{ showing ? '닫기' : '보내는 내용 보기' }}
      </button>
    </p>
    <pre v-if="showing" class="sample">{{ sample }}</pre>
    <p v-if="playStats.on && playStats.queue.length" class="note">
      보낼 기록 {{ playStats.queue.length }}개 (퇴근할 때 보내요)
    </p>
  </fieldset>
</template>

<style scoped>
.stats {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  min-width: 300px;
  max-width: 360px;
  margin-inline: auto;
  text-align: left;
  color: var(--text);
}
legend {
  padding: 0 6px;
  font-size: 13px;
  font-weight: 700;
}
.switch {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  cursor: pointer;
}
.switch input {
  accent-color: var(--sky-strong);
}
.note {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.peek {
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.peek:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.sample {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: #121417;
  color: #8fcdf0;
  font-family: var(--mono);
  font-size: 11.5px;
  white-space: pre-wrap;
}
</style>
