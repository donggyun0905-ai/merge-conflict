<script setup lang="ts">
import GameIcon from '../GameIcon.vue'
import { computed } from 'vue'
import { appMeta } from '../../os/windows'
import type { AppId } from '../../os/windows'

const props = withDefaults(defineProps<{ app: AppId; size?: number }>(), { size: 48 })
const meta = computed(() => appMeta[props.app])
</script>

<template>
  <span
    class="tile app-tile"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: `${Math.round(size * 0.26)}px`,
      background: meta.tile,
      color: meta.ink,
      fontSize: `${Math.round(size * (meta.glyph.length > 1 && meta.glyph.charCodeAt(0) < 128 ? 0.34 : 0.48))}px`,
    }"
    aria-hidden="true"
  >
    <GameIcon v-if="meta.icon" :name="meta.icon" :size="Math.round(size * 0.52)" :stroke="2" />
    <template v-else>{{ meta.glyph }}</template>
  </span>
</template>

<style scoped>
.tile {
  flex: none;
  display: inline-grid;
  place-items: center;
  font-family: var(--mono);
  font-weight: 700;
  line-height: 1;
  box-shadow:
    inset 0 0 0 1px rgba(17, 20, 24, 0.08),
    0 2px 6px rgba(17, 20, 24, 0.12);
}
</style>
