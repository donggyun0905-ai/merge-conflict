<script setup lang="ts">
import { computed } from 'vue'
import { detail, shade } from '../../data/looks'
import type { Look, Mark, Mood } from '../../data/looks'
import type { Gesture, Side } from '../../game/scene'
import HeadParts from '../HeadParts.vue'

/**
 * A whole person standing, for scenes: the head from HeadParts on a body in their outfit.
 * Gestures move the arm on the side they face (pointing, slamming the desk, waving) or the
 * whole upper body (a bow). Walking swings the legs.
 */
const props = withDefaults(
  defineProps<{
    look: Look
    mark?: Mark
    mood?: Mood
    gesture?: Gesture
    facing?: Side
    walking?: boolean
  }>(),
  { mark: undefined, mood: 'neutral', gesture: 'none', facing: 'right', walking: false },
)
const l = computed(() => props.look)
const fold = computed(() => shade(l.value.outfitColor, 0.18))
const line = computed(() => detail(l.value.outfitColor))
const pants = computed(() => (l.value.outfitColor === '#121417' ? '#2a3038' : '#1d232a'))
/** Open collars show a shirt or tee underneath. */
const open = computed(() => ['shirt', 'jacket', 'blazer', 'vest'].includes(l.value.outfit))
</script>

<template>
  <svg
    class="figure"
    :class="[`g-${gesture}`, { walking, flip: facing === 'left' }]"
    viewBox="0 0 100 230"
    aria-hidden="true"
  >
    <g class="whole">
      <!-- Legs -->
      <g class="leg leg-a">
        <rect x="35" y="128" width="13" height="80" rx="5" :fill="pants" />
        <rect x="33" y="202" width="18" height="9" rx="4.5" fill="#121417" />
      </g>
      <g class="leg leg-b">
        <rect x="52" y="128" width="13" height="80" rx="5" :fill="pants" />
        <rect x="50" y="202" width="18" height="9" rx="4.5" fill="#121417" />
      </g>

      <g class="upper">
        <!-- Back arm (the side away from where they face) -->
        <g class="arm arm-back">
          <line x1="23" y1="61" x2="21" y2="116" :stroke="fold" stroke-width="10" stroke-linecap="round" />
          <circle cx="21" cy="119" r="5" :fill="l.skin" />
        </g>

        <!-- Torso -->
        <g transform="translate(18 0)">
          <HeadParts :look="l" layer="back" :mark="mark" />
        </g>
        <rect x="45" y="38" width="10" height="14" rx="3" :fill="l.skin" />
        <path
          d="M19 67 Q19 53 31 50.5 L50 47.5 L69 50.5 Q81 53 81 67 L75 92 L70 132 L30 132 L25 92 Z"
          :fill="l.outfitColor"
        />
        <path v-if="open" d="M44 49 L50 66 L56 49 Z" :fill="line === '#3a4450' ? '#f7f9fb' : '#121417'" />
        <path v-else-if="l.outfit === 'turtleneck'" d="M43 44 h14 v9 q-7 3 -14 0 Z" :fill="fold" />
        <path v-else d="M43 49 Q50 56 57 49 Z" :fill="l.skin" />
        <path
          v-if="l.outfit === 'jacket' || l.outfit === 'blazer'"
          d="M43 48 L50 70 L38 58 Z M57 48 L50 70 L62 58 Z"
          :fill="fold"
          :stroke="line"
          stroke-width="0.8"
        />
        <path
          v-if="l.outfit === 'vest'"
          d="M44 49 L50 66 L50 132 L32 132 L29 60 Z M56 49 L50 66 L50 132 L68 132 L71 60 Z"
          :fill="fold"
          :stroke="line"
          stroke-width="0.8"
        />
        <line v-if="l.outfit === 'zipup'" x1="50" y1="52" x2="50" y2="122" :stroke="line" stroke-width="1.4" />
        <line
          v-if="l.outfit === 'hoodie'"
          x1="46"
          y1="56"
          x2="45.5"
          y2="70"
          :stroke="line"
          stroke-width="1.4"
          stroke-linecap="round"
        />
        <rect x="30" y="122" width="40" height="8" :fill="fold" />

        <!-- Head -->
        <g transform="translate(18 0)">
          <HeadParts :look="l" layer="front" :mood="mood" :mark="mark" />
        </g>

        <!-- Folded arms go across the chest -->
        <g v-if="gesture === 'crossArms'">
          <rect x="20" y="80" width="60" height="13" rx="6.5" :fill="fold" />
          <rect x="24" y="88" width="54" height="11" rx="5.5" :fill="l.outfitColor" :stroke="fold" stroke-width="1" />
          <circle cx="22" cy="93" r="5" :fill="l.skin" />
          <circle cx="78" cy="86" r="5" :fill="l.skin" />
        </g>
        <!-- Front arm (the side they face): this one points, slams and waves -->
        <g v-else class="arm arm-front">
          <line x1="77" y1="61" x2="79" y2="116" :stroke="l.outfitColor" stroke-width="10" stroke-linecap="round" />
          <circle cx="79" cy="119" r="5" :fill="l.skin" />
        </g>
      </g>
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
.arm,
.leg,
.upper,
.whole {
  transform-box: view-box;
  transition: transform 0.25s ease;
}
.arm-front {
  transform-origin: 77px 61px;
}
.arm-back {
  transform-origin: 23px 61px;
}
.upper {
  transform-origin: 50px 130px;
}
.leg-a {
  transform-origin: 41px 130px;
}
.leg-b {
  transform-origin: 58px 130px;
}

/* Pointing at someone: the front arm straight out. */
.g-point .arm-front {
  transform: rotate(-95deg);
}
/* Slamming the desk: up high, then down hard. */
.g-slam .arm-front {
  animation: slam 0.5s cubic-bezier(0.5, 0, 0.9, 0.4) forwards;
}
@keyframes slam {
  0% {
    transform: rotate(-160deg);
  }
  60% {
    transform: rotate(-150deg);
  }
  100% {
    transform: rotate(-40deg);
  }
}
.g-wave .arm-front {
  animation: wave 0.5s ease-in-out infinite alternate;
}
@keyframes wave {
  from {
    transform: rotate(-150deg);
  }
  to {
    transform: rotate(-120deg);
  }
}
.g-bow .upper {
  transform: rotate(22deg);
}

/* Walking: legs swing and the body bobs. */
.walking .leg-a {
  animation: step 0.45s ease-in-out infinite alternate;
}
.walking .leg-b {
  animation: step 0.45s ease-in-out infinite alternate-reverse;
}
.walking .whole {
  animation: bob 0.225s ease-in-out infinite alternate;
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
  .arm,
  .leg,
  .upper,
  .whole {
    animation: none !important;
    transition: none;
  }
  .g-slam .arm-front {
    transform: rotate(-40deg);
  }
  .g-wave .arm-front {
    transform: rotate(-140deg);
  }
}
</style>
