<script setup lang="ts">
import { computed } from 'vue'
import { store } from '../game/store'

/** Cutscene settings of this save: repeat scenes (coffee, lunch …) played in their short version. */
const short = computed({
  get: () => store.prefs.shortScenes !== false,
  set: (on: boolean) => (store.prefs.shortScenes = on),
})
</script>

<template>
  <fieldset class="scenes">
    <legend>컷신</legend>
    <label class="switch">
      <input v-model="short" type="checkbox" />
      <span>반복 장면 짧게</span>
    </label>
    <p class="note">카페 · 점심처럼 자주 보는 장면을 두 번째부터 짧게 보여 줘요. 처음 보는 장면은 그대로예요.</p>
  </fieldset>
</template>

<style scoped>
.scenes {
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
</style>
