<script setup lang="ts">
import type { PcSticker } from '../../data/pcItems'
import GameIcon from '../GameIcon.vue'

/** A desktop sticker (8-6): an icon or a short word on a badge with a white sticker edge. */
withDefaults(defineProps<{ sticker: PcSticker; size?: number }>(), { size: 56 })
</script>

<template>
  <span
    class="badge"
    :class="sticker.shape"
    :style="{
      width: `${sticker.word && sticker.shape === 'square' ? size * 1.5 : size}px`,
      height: `${size}px`,
      background: sticker.bg,
      color: sticker.ink,
      fontSize: `${Math.round(size * (sticker.word && sticker.word.length > 4 ? 0.24 : 0.3))}px`,
    }"
  >
    <GameIcon v-if="sticker.icon" :name="sticker.icon" :size="Math.round(size * 0.52)" :stroke="2.2" />
    <b v-else>{{ sticker.word }}</b>
  </span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border: 3px solid #ffffff;
  box-shadow: 0 2px 6px rgba(14, 18, 23, 0.25);
  user-select: none;
}
.badge.round {
  border-radius: 50%;
}
.badge.square {
  border-radius: 12px;
}
b {
  font-weight: 900;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
</style>
