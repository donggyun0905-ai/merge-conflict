<script setup lang="ts">
import { computed, ref } from 'vue'
import { clearPlaytest, playLog, playtestFile } from '../game/playtest'

/** 플레이 기록 (G-10a): kept in this browser only; exported as a file for whoever runs the playtest. */
const count = computed(() => playLog.steps.length)
const sure = ref(false)

function download() {
  const file = playtestFile()
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `merge-conflict-playtest-day${file.game.day}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

function clear() {
  if (!sure.value) {
    sure.value = true
    return
  }
  clearPlaytest()
  sure.value = false
}
</script>

<template>
  <fieldset class="log">
    <legend>플레이 기록</legend>
    <p class="note">
      업무 단계마다 걸린 시간 · 힌트 · 막힘 · 헛손질을 이 브라우저에만 적어 둬요 (서버로 보내지 않아요). 플레이 테스트를
      돕는다면 파일로 내보내 전해 주세요. 지금 {{ count }}단계.
    </p>
    <div class="row">
      <button class="act" :disabled="!count" @click="download">플레이 기록 내보내기</button>
      <button class="act quiet" :disabled="!count" @click="clear">{{ sure ? '정말 지우기' : '지우기' }}</button>
    </div>
  </fieldset>
</template>

<style scoped>
.log {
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
.note {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.row {
  display: flex;
  gap: 8px;
}
.act {
  padding: 6px 12px;
  border: 1px solid var(--sky-strong);
  border-radius: 8px;
  background: var(--sky-strong);
  color: #0b0d10;
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.act.quiet {
  background: none;
  color: var(--text);
  border-color: var(--line);
}
.act:disabled {
  opacity: 0.45;
  cursor: default;
}
.act:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
</style>
