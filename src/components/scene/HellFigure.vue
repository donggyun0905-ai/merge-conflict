<script setup lang="ts">
import { computed } from 'vue'
import { hellMini } from '../../data/hellMini'
import { shade } from '../../data/looks'
import type { StaffId } from '../../data/staff'
import type { Side } from '../../game/scene'
import { hellMiniUrl } from '../../game/hellArt'

/**
 * One of the hell company's people, small, for the office floor: their own picture down to the
 * waist, and the rest of the coat and the legs drawn under it. Same box as PersonFigure.
 */
const props = withDefaults(defineProps<{ id: StaffId; facing?: Side; walking?: boolean; alarmed?: boolean }>(), {
  facing: 'right',
  walking: false,
  alarmed: false,
})
const fit = computed(() => hellMini[props.id]!)
const url = computed(() => hellMiniUrl(props.id))
/** Under the waist: the legs, and the coat drawing in to their width down to the knees. */
const middle = computed(() => (fit.value.hem[0] + fit.value.hem[1]) / 2)
const coat = computed(() => {
  const { h, hem } = fit.value
  const [a, b] = hem
  const y = h - 2
  const half = Math.min(24, (b - a) / 2 - 2)
  const left = middle.value - half
  const right = middle.value + half
  return `M${a} ${y} C${a} ${y + 7} ${left} ${y + 4} ${left} ${y + 14} L${left + 2} 172 L${right - 2} 172 L${right} ${y + 14} C${right} ${y + 4} ${b} ${y + 7} ${b} ${y} Z`
})
</script>

<template>
  <svg class="figure" :class="{ walking, alarmed, flip: facing === 'left' }" viewBox="0 0 100 230" aria-hidden="true">
    <g class="whole">
      <g :transform="`translate(${middle - 50} 0)`">
        <g class="leg leg-a">
          <rect x="35" y="150" width="13" height="58" rx="5" fill="#1d1a20" />
          <rect x="33" y="202" width="18" height="9" rx="4.5" fill="#121417" />
        </g>
        <g class="leg leg-b">
          <rect x="52" y="150" width="13" height="58" rx="5" fill="#1d1a20" />
          <rect x="50" y="202" width="18" height="9" rx="4.5" fill="#121417" />
        </g>
      </g>
      <path :d="coat" :fill="shade(fit.coat, 0.1)" />
      <image :href="url" :x="fit.x" y="0" :width="fit.w" :height="fit.h" />
    </g>
  </svg>
</template>

<style scoped>
.figure {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.flip {
  transform: scaleX(-1);
}
.leg,
.whole {
  transform-box: view-box;
}
.leg-a {
  transform-origin: 41px 150px;
}
.leg-b {
  transform-origin: 58px 150px;
}
.walking .leg-a {
  animation: step 0.45s ease-in-out infinite alternate;
}
.walking .leg-b {
  animation: step 0.45s ease-in-out infinite alternate-reverse;
}
.walking .whole {
  animation: bob 0.225s ease-in-out infinite alternate;
}
/* An emergency: on their feet, restless. */
.alarmed .whole {
  animation: bob 0.3s ease-in-out infinite alternate;
}
@keyframes step {
  from {
    transform: rotate(-14deg);
  }
  to {
    transform: rotate(14deg);
  }
}
@keyframes bob {
  to {
    transform: translateY(-3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .leg,
  .whole {
    animation: none !important;
  }
}
</style>
