<script setup lang="ts">
import { keySoundLabels, keySounds } from '../audio/recipes'
import type { KeySound } from '../audio/recipes'
import { sfx, soundSettings, unlockAudio } from '../game/sound'
import { VOICE_SAMPLE, voiceLine } from '../game/voice'

/** Volume sliders, the keyboard sound, the mute switch, recorded voices and reading aloud. Kept on this device for every save slot. */
type Level = 'master' | 'music' | 'sfx' | 'ambience' | 'voice'
const sliders: { key: Level; label: string; aria: string }[] = [
  { key: 'master', label: '전체 음량', aria: '전체 음량' },
  { key: 'music', label: '브금', aria: '브금 음량' },
  { key: 'sfx', label: '효과음', aria: '효과음 음량' },
  { key: 'ambience', label: '환경음', aria: '환경음 음량 (사무실 공기, 먼 자리 타자 소리)' },
  { key: 'voice', label: '목소리', aria: '목소리 음량' },
]
const percent = (v: number) => `${Math.round(v * 100)}%`
const canRead = typeof speechSynthesis !== 'undefined'

function set(key: Level, e: Event) {
  soundSettings[key] = Number((e.target as HTMLInputElement).value) / 100
}
/** Let go of a slider: play a sample so the level can be heard (music and the room are already playing). */
function sample(key: Level) {
  unlockAudio()
  if (key === 'voice') voiceLine('angel', VOICE_SAMPLE)
  else if (key !== 'music' && key !== 'ambience') sfx('message')
}

/** Pick a keyboard and hear it: a few keys and Enter. */
function pickKeys(k: KeySound) {
  soundSettings.keySound = k
  unlockAudio()
  if (k === 'off') return
  for (let i = 0; i < 4; i++) setTimeout(() => sfx('key'), i * 110)
  setTimeout(() => sfx('enter'), 520)
}
</script>

<template>
  <fieldset class="sound">
    <legend>소리</legend>
    <label v-for="s in sliders" :key="s.key" class="row">
      <span>{{ s.label }}</span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        :value="Math.round(soundSettings[s.key] * 100)"
        :disabled="soundSettings.muted"
        :aria-label="s.aria"
        @input="set(s.key, $event)"
        @change="sample(s.key)"
      />
      <output>{{ percent(soundSettings[s.key]) }}</output>
    </label>
    <div class="row keys" role="radiogroup" aria-label="키보드 소리">
      <span>키보드</span>
      <div class="choices">
        <button
          v-for="k in keySounds"
          :key="k"
          type="button"
          role="radio"
          :aria-checked="soundSettings.keySound === k"
          :class="{ on: soundSettings.keySound === k }"
          :disabled="soundSettings.muted"
          @click="pickKeys(k)"
        >
          {{ keySoundLabels[k] }}
        </button>
      </div>
    </div>
    <label class="mute">
      <input v-model="soundSettings.muted" type="checkbox" />
      <span>소리 모두 끄기</span>
    </label>
    <label class="mute">
      <input v-model="soundSettings.actorVoice" type="checkbox" :disabled="soundSettings.muted" />
      <span>성우 목소리 <small>(녹음된 대사가 있는 장면)</small></span>
    </label>
    <label v-if="canRead" class="mute">
      <input v-model="soundSettings.readAloud" type="checkbox" />
      <span>대사 읽어 주기 <small>(브라우저 음성, 브라우저마다 목소리가 달라요)</small></span>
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
.row.keys {
  grid-template-columns: 72px 1fr;
  align-items: start;
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.choices button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.choices button.on {
  border-color: var(--text);
  background: var(--text);
  color: #fff;
}
.choices button:disabled {
  opacity: 0.4;
  cursor: default;
}
.choices button:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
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
.mute small {
  font-size: 11.5px;
  color: var(--muted);
}
</style>
