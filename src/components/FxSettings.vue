<script setup lang="ts">
import { computerSetting, fxSettings, typeFxLabels, typeFxLevels } from '../game/typeFx'

/** 화면 효과: how lively typing looks, and movement on a computer that asks for less. Kept on this device. */
</script>

<template>
  <fieldset class="fx-settings">
    <legend>화면 효과</legend>
    <div class="row" role="radiogroup" aria-label="타자 효과">
      <span>타자 효과</span>
      <div class="choices">
        <button
          v-for="l in typeFxLevels"
          :key="l"
          type="button"
          role="radio"
          :aria-checked="fxSettings.typing === l"
          :class="{ on: fxSettings.typing === l }"
          @click="fxSettings.typing = l"
        >
          {{ typeFxLabels[l] }}
        </button>
      </div>
    </div>
    <p class="note">코드를 칠 때 커서에서 불꽃이 튀고, 터미널에서 명령을 실행하면 빛이 지나가요.</p>
    <label v-if="computerSetting.lessMotion" class="switch">
      <input v-model="fxSettings.moveAnyway" type="checkbox" />
      <span>움직이는 효과 보기 <small>(이 컴퓨터는 애니메이션 줄이기가 켜져 있어서 멈춰 뒀어요)</small></span>
    </label>
  </fieldset>
</template>

<style scoped>
.fx-settings {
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
.row {
  display: grid;
  grid-template-columns: 72px 1fr;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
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
.choices button:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.note {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.switch {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13.5px;
  cursor: pointer;
}
.switch input {
  accent-color: var(--sky-strong);
}
.switch small {
  font-size: 11.5px;
  color: var(--muted);
}
</style>
