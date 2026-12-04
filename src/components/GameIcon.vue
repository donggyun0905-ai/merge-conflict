<script setup lang="ts">
import { computed } from 'vue'
import { icons } from '../data/icons'
import type { IconName } from '../data/icons'

const props = withDefaults(defineProps<{ name: IconName; size?: number | string; stroke?: number }>(), {
  size: '1.1em',
  stroke: 1.8,
})
const paths = computed(() =>
  icons[props.name].map((d) => (d.startsWith('●') ? { d: d.slice(1), fill: true } : { d, fill: false })),
)
const px = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
</script>

<template>
  <svg
    class="game-icon"
    :width="px"
    :height="px"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(p, i) in paths" :key="i" :d="p.d" :fill="p.fill ? 'currentColor' : 'none'" />
  </svg>
</template>

<style scoped>
.game-icon {
  display: inline-block;
  flex: none;
  vertical-align: -0.18em;
}
</style>
