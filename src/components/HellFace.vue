<script setup lang="ts">
import { computed } from 'vue'

/** A round face of someone at the hell company (game/hellArt.ts), sized like the drawn avatars. */
const props = defineProps<{ src: string; size: number | string; label?: string }>()
const px = computed(() => (/^\d+$/.test(String(props.size)) ? `${props.size}px` : String(props.size)))
</script>

<template>
  <img class="hell-face" :src="src" :alt="label ?? ''" :style="{ width: px, height: px }" />
</template>

<style scoped>
.hell-face {
  flex: none;
  display: inline-block;
  vertical-align: middle;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 50%;
}
</style>
