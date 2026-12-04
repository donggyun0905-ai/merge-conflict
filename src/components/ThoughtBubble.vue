<script setup lang="ts">
import { computed } from 'vue'
import { bubble } from '../game/reactions'

const props = defineProps<{ width: number }>()
// Keep the bubble inside the scene: flip to the left near the right edge.
const flip = computed(() => bubble.x > props.width - 260)
</script>

<template>
  <Transition name="bubble">
    <p
      v-if="bubble.text"
      :key="bubble.key"
      class="bubble"
      :class="{ flip }"
      :style="{ left: `${bubble.x}px`, top: `${bubble.y}px` }"
      role="status"
    >
      {{ bubble.text }}
    </p>
  </Transition>
</template>

<style scoped>
.bubble {
  position: absolute;
  z-index: 20;
  max-width: 240px;
  margin: 0;
  padding: 9px 13px;
  border-radius: 14px 14px 14px 4px;
  background: #fff;
  box-shadow:
    var(--shadow),
    0 8px 24px rgba(14, 18, 23, 0.14);
  font-size: 13px;
  line-height: 1.45;
  color: var(--text);
  transform: translate(12px, calc(-100% - 10px));
  pointer-events: none;
}
.bubble.flip {
  border-radius: 14px 14px 4px 14px;
  transform: translate(calc(-100% - 12px), calc(-100% - 10px));
}
.bubble-enter-active {
  transition:
    opacity 0.15s ease,
    margin-top 0.15s ease;
}
.bubble-leave-active {
  transition: opacity 0.3s ease;
}
.bubble-enter-from {
  opacity: 0;
  margin-top: 6px;
}
.bubble-leave-to {
  opacity: 0;
}
</style>
