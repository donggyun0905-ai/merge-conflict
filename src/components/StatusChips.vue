<script setup lang="ts">
import { computed } from 'vue'
import GameIcon from './GameIcon.vue'
import { conditionLevel, levelName } from '../game/condition'
import { store } from '../game/store'
import { won } from '../game/wallet'
import { intelligence } from '../game/mastery'
import { stacks } from '../data/stacks'
import { letter, letterOverdue, openLetterIfDue } from '../game/discipline'

/** "Linux 12 · Git 30 …": the stacks with any mastery, for the chip's tooltip. */
const detail = computed(() =>
  stacks
    .map((s) => [s.name, Math.round(store.mastery.level[s.id] ?? 0)] as const)
    .filter(([, v]) => v > 0)
    .map(([n, v]) => `${n} ${v}`)
    .join(' · '),
)

defineProps<{ dark?: boolean }>()
</script>

<template>
  <span class="chips" :class="{ dark }">
    <button
      v-if="store.discipline.letterDue && !letter.open"
      type="button"
      class="chip letter"
      :title="letterOverdue() ? '어제 내야 했던 시말서예요' : '퇴근 전까지 내야 해요'"
      @click="openLetterIfDue"
    >
      시말서 쓰기
    </button>
    <span class="chip cond" :class="conditionLevel" :title="`컨디션 ${store.condition.value} / 100`">
      <span class="icon"><GameIcon name="bolt" /></span>
      <span class="meter"><span :style="{ width: `${store.condition.value}%` }" /></span>
      <span class="label">{{ levelName[conditionLevel] }}</span>
    </span>
    <span class="chip smart" :title="`지능: 스택별 숙련도의 합${detail ? ` (${detail})` : ''}`">
      <GameIcon name="bulb" /> 지능 {{ intelligence }}
    </span>
    <span class="chip cash" title="통장 잔액"><GameIcon name="wallet" /> {{ won(store.wallet.cash) }}</span>
  </span>
</template>

<style scoped>
.chips {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.icon {
  font-size: 12px;
}
.letter {
  border: 0;
  background: #111418;
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.letter:hover {
  background: var(--sky-strong);
}
.letter:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.meter {
  width: 44px;
  height: 6px;
  border-radius: 3px;
  background: rgba(17, 20, 24, 0.1);
  overflow: hidden;
}
.meter span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--sky-strong);
  transition: width 0.4s;
}
.ok .meter span {
  background: var(--sky);
}
.tired .meter span {
  background: var(--warn);
}
.exhausted .meter span {
  background: var(--devil);
}
.tired .label {
  color: var(--warn);
}
.exhausted .label {
  color: var(--devil);
}
</style>
