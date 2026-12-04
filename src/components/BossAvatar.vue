<script setup lang="ts">
import type { BossId } from '../data/messages'
import { bosses } from '../data/messages'

/** Drawn faces for the two bosses: 한결 (halo, soft smile) and 마도진 (horns, sharp brows). */
withDefaults(defineProps<{ boss: BossId; size?: number | string }>(), { size: '1.4em' })
</script>

<template>
  <svg
    class="boss-avatar"
    :width="size"
    :height="size"
    viewBox="0 0 32 32"
    role="img"
    :aria-label="`${bosses[boss].name} ${bosses[boss].title}`"
  >
    <template v-if="boss === 'angel'">
      <circle cx="16" cy="16" r="16" fill="#e4f2fb" />
      <ellipse cx="16" cy="6.2" rx="6.5" ry="2" fill="none" stroke="#2f8fd0" stroke-width="1.6" />
      <circle cx="16" cy="18" r="9" fill="#ffe3cc" />
      <path d="M7.4 16.5c.6-4.5 4-7 8.6-7s8 2.5 8.6 7c-2.5-2-5-3-8.6-3s-6.1 1-8.6 3z" fill="#3b2a20" />
      <path
        d="M11.2 18.2q1.3-1.3 2.6 0M18.2 18.2q1.3-1.3 2.6 0"
        fill="none"
        stroke="#121417"
        stroke-width="1.3"
        stroke-linecap="round"
      />
      <path d="M13 21.5q3 2.6 6 0" fill="none" stroke="#121417" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="10.8" cy="20.6" r="1.2" fill="#ffb3a7" />
      <circle cx="21.2" cy="20.6" r="1.2" fill="#ffb3a7" />
    </template>
    <template v-else>
      <circle cx="16" cy="16" r="16" fill="#121417" />
      <path d="M8.2 11.5 6.6 4.6l5 4.4zM23.8 11.5l1.6-6.9-5 4.4z" fill="#ff6b5e" />
      <circle cx="16" cy="18" r="9" fill="#ffe3cc" />
      <path
        d="M7.4 16c.8-4.4 4.2-6.6 8.6-6.6s7.8 2.2 8.6 6.6c-1.8-1.8-4.4-2.4-5.4-2.4L16 12.4l-3.2 1.2c-1 0-3.6.6-5.4 2.4z"
        fill="#121417"
      />
      <path d="M10.6 16.8l3.2 1.1M21.4 16.8l-3.2 1.1" stroke="#121417" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="12.6" cy="19.2" r="1" fill="#121417" />
      <circle cx="19.4" cy="19.2" r="1" fill="#121417" />
      <path d="M13 23q2.6.4 6-1.3" fill="none" stroke="#121417" stroke-width="1.3" stroke-linecap="round" />
    </template>
  </svg>
</template>

<style scoped>
.boss-avatar {
  flex: none;
  display: inline-block;
  vertical-align: middle;
  border-radius: 50%;
}
</style>
