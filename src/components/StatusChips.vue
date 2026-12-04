<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import { conditionLevel, levelName } from '../game/condition'
import { store } from '../game/store'
import { won } from '../game/wallet'

defineProps<{ dark?: boolean }>()
</script>

<template>
  <span class="chips" :class="{ dark }">
    <span class="chip cond" :class="conditionLevel" :title="`컨디션 ${store.condition.value} / 100`">
      <span class="icon"><GameIcon name="bolt" /></span>
      <span class="meter"><span :style="{ width: `${store.condition.value}%` }" /></span>
      <span class="label">{{ levelName[conditionLevel] }}</span>
    </span>
    <span class="chip cash" title="통장 잔액"><GameIcon name="wallet" /> {{ won(store.wallet.cash) }}</span>
  </span>
</template>

<style scoped>
.chips {
  display: inline-flex;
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
