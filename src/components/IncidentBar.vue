<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import { computed } from 'vue'
import { activeIncident, minutesLeft } from '../game/incidents'
import { store } from '../game/store'

const doneCount = computed(() => store.incident?.done.filter(Boolean).length ?? 0)
const left = computed(() => {
  const m = minutesLeft.value
  return `${Math.floor(m / 60)}시간 ${String(m % 60).padStart(2, '0')}분`
})
const urgent = computed(() => minutesLeft.value <= 60)
</script>

<template>
  <Transition name="incident">
    <div v-if="activeIncident" class="incident" :class="{ urgent }" role="status">
      <span class="siren"><GameIcon name="alert" /></span>
      <strong>{{ activeIncident.mission.title }}</strong>
      <span class="steps">{{ doneCount }}/{{ activeIncident.mission.steps.length }} 단계</span>
      <span class="left">남은 시간 {{ left }}</span>
    </div>
  </Transition>
  <div v-if="activeIncident" class="edge" aria-hidden="true" />
</template>

<style scoped>
.incident {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 45;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--devil);
  color: #fff;
  font-size: 13px;
  box-shadow: 0 8px 24px rgba(200, 68, 58, 0.35);
  pointer-events: none;
  white-space: nowrap;
}
.siren {
  animation: siren 1s steps(1) infinite;
}
.steps,
.left {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  font-variant-numeric: tabular-nums;
}
.urgent .left {
  background: #fff;
  color: var(--devil);
  font-weight: 700;
}
.edge {
  position: absolute;
  inset: 0;
  z-index: 44;
  pointer-events: none;
  box-shadow: inset 0 0 0 3px rgba(200, 68, 58, 0.6);
  animation: edge 2s ease-in-out infinite;
}
@keyframes siren {
  50% {
    opacity: 0.3;
  }
}
@keyframes edge {
  50% {
    box-shadow: inset 0 0 0 3px rgba(200, 68, 58, 0.15);
  }
}
.incident-enter-active,
.incident-leave-active {
  transition:
    opacity 0.3s,
    transform 0.3s;
}
.incident-enter-from,
.incident-leave-to {
  opacity: 0;
  transform: translate(-50%, -12px);
}
</style>
