<script setup lang="ts">
import { sfx, soundSettings, unlockAudio } from '../game/sound'

/** Volume sliders and the mute switch. Kept on this device for every save slot. */
const percent = (v: number) => `${Math.round(v * 100)}%`

function set(key: 'master' | 'sfx', e: Event) {
  soundSettings[key] = Number((e.target as HTMLInputElement).value) / 100
}
/** Let go of a slider: play a sample so the level can be heard. */
function sample() {
  unlockAudio()
  sfx('message')
}
</script>

<template>
  <fieldset class="sound">
    <legend>소리</legend>
    <label class="row">
      <span>전체 음량</span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        :value="Math.round(soundSettings.master * 100)"
        :disabled="soundSettings.muted"
        aria-label="전체 음량"
        @input="set('master', $event)"
        @change="sample"
      />
      <output>{{ percent(soundSettings.master) }}</output>
    </label>
    <label class="row">
      <span>효과음</span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        :value="Math.round(soundSettings.sfx * 100)"
        :disabled="soundSettings.muted"
        aria-label="효과음 음량"
        @input="set('sfx', $event)"
        @change="sample"
      />
      <output>{{ percent(soundSettings.sfx) }}</output>
    </label>
    <label class="mute">
      <input v-model="soundSettings.muted" type="checkbox" />
      <span>소리 모두 끄기</span>
    </label>
  </fieldset>
</template>

<style scoped>
.sound {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  min-width: 300px;
  text-align: left;
  color: var(--text);
}
legend {
  padding: 0 6px;
  font-size: 13px;
  font-weight: 700;
}
.row {
  display: grid;
  grid-template-columns: 72px 1fr 44px;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
}
input[type='range'] {
  width: 100%;
  accent-color: var(--sky-strong);
}
input[type='range']:disabled {
  opacity: 0.4;
}
output {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
  text-align: right;
}
.mute {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  cursor: pointer;
}
.mute input {
  accent-color: var(--text);
}
</style>
