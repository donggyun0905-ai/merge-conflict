<script setup lang="ts">
import { difficulty } from '../missions/difficulty'

/** 난이도: how much the hints and the steps of the work tell. Kept on this device; can be changed any time. */
const choices = [
  {
    id: 'easy',
    name: '매우 쉬움',
    text: '할 일을 하나하나 설명하고, 힌트가 칠 명령까지 다 알려 줘요.',
  },
  {
    id: 'normal',
    name: '기본',
    text: '힌트를 조금씩 나눠 줘요. 직급이 오를수록 덜 알려 주고, 시니어부터는 무엇이 문제인지만 말해 줘요.',
  },
] as const
</script>

<template>
  <fieldset class="difficulty">
    <legend>난이도</legend>
    <label v-for="c in choices" :key="c.id" class="switch">
      <input v-model="difficulty.now" type="radio" name="difficulty" :value="c.id" />
      <span
        >{{ c.name }}<small>{{ c.text }}</small></span
      >
    </label>
    <p class="note">언제든 바꿀 수 있고, 하던 업무에도 바로 적용돼요. 채점은 똑같아요.</p>
  </fieldset>
</template>

<style scoped>
.difficulty {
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
  align-items: flex-start;
  gap: 8px;
  font-size: 13.5px;
  cursor: pointer;
}
.switch input {
  margin-top: 3px;
  accent-color: var(--sky-strong);
}
.switch small {
  display: block;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
.note {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
</style>
