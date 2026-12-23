<script setup lang="ts">
import type { BossId } from '../data/messages'
import { bosses } from '../data/messages'
import { computed } from 'vue'
import { blackLead } from '../data/looks'
import type { Mood } from '../data/looks'
import { hellFace } from '../game/hellArt'
import HellFace from './HellFace.vue'
import FaceAvatar from './FaceAvatar.vue'

/**
 * Drawn faces for the two bosses: 한결 (halo, soft smile) and 마도진 (horns, sharp brows).
 * `mood` changes the eyes and mouth; each boss's usual face is their `neutral`.
 */
const props = withDefaults(defineProps<{ boss: BossId; size?: number | string; mood?: Mood }>(), {
  size: '1.4em',
  mood: 'neutral',
})
/** On the 블랙기업 path the 팀장 is 구태호: his drawn face instead of 한결's. */
const lead = computed(() => (props.boss === 'angel' ? blackLead() : null))
</script>

<template>
  <HellFace
    v-if="hellFace(boss)"
    :src="hellFace(boss)!"
    :size="size"
    :label="`${bosses[boss].name} ${bosses[boss].title}`"
  />
  <FaceAvatar
    v-else-if="lead"
    :look="lead"
    :size="size"
    bg="#5a6672"
    :mood="mood"
    :label="`${bosses.angel.name} ${bosses.angel.title}`"
  />
  <svg
    v-else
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
      <!-- 한결's long hair, tied low, falls behind the face. -->
      <path d="M6.6 17.5c0-5.6 4-9 9.4-9s9.4 3.4 9.4 9v7.5q-1.6 2-3.4 1.4V19H10v7.4q-1.8.6-3.4-1.4z" fill="#3b2a20" />
      <circle cx="16" cy="18" r="9" fill="#ffe3cc" />
      <path d="M7.4 16.5c.6-4.5 4-7 8.6-7s8 2.5 8.6 7c-2.5-2-5-3-8.6-3s-6.1 1-8.6 3z" fill="#3b2a20" />
      <g fill="none" stroke="#121417" stroke-width="1.3" stroke-linecap="round">
        <path v-if="mood === 'angry'" d="M11 16.6l2.8 1M21 16.6l-2.8 1" />
        <path v-if="mood === 'sigh'" d="M11.4 18.6h2.4M18.2 18.6h2.4" />
        <path v-else-if="mood !== 'surprised'" d="M11.2 18.2q1.3-1.3 2.6 0M18.2 18.2q1.3-1.3 2.6 0" />
        <path v-if="mood === 'angry'" d="M13 22.6q3-2 6 0" />
        <path v-else-if="mood === 'sigh'" d="M14.2 22.2q1.8-.6 3.6.2" />
        <path v-else-if="mood !== 'surprised'" d="M13 21.5q3 2.6 6 0" />
      </g>
      <g v-if="mood === 'surprised'" fill="#121417">
        <circle cx="12.5" cy="18.2" r="1.3" />
        <circle cx="19.5" cy="18.2" r="1.3" />
        <ellipse cx="16" cy="22.4" rx="1.3" ry="1.6" />
      </g>
      <g v-if="mood !== 'sigh'" :fill="mood === 'angry' ? '#ff6b5e' : '#ffb3a7'">
        <circle cx="10.8" cy="20.6" r="1.2" />
        <circle cx="21.2" cy="20.6" r="1.2" />
      </g>
    </template>
    <template v-else>
      <circle cx="16" cy="16" r="16" fill="#121417" />
      <path d="M8.2 11.5 6.6 4.6l5 4.4zM23.8 11.5l1.6-6.9-5 4.4z" fill="#ff6b5e" />
      <circle cx="16" cy="18" r="9" fill="#ffe3cc" />
      <path
        d="M7.4 16c.8-4.4 4.2-6.6 8.6-6.6s7.8 2.2 8.6 6.6c-1.8-1.8-4.4-2.4-5.4-2.4L16 12.4l-3.2 1.2c-1 0-3.6.6-5.4 2.4z"
        fill="#121417"
      />
      <path
        v-if="mood === 'surprised'"
        d="M10.6 16.2q1.6-1 3.2 0M18.2 16.2q1.6-1 3.2 0"
        fill="none"
        stroke="#121417"
        stroke-width="1.3"
        stroke-linecap="round"
      />
      <path
        v-else
        d="M10.6 16.8l3.2 1.1M21.4 16.8l-3.2 1.1"
        stroke="#121417"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <g v-if="mood === 'sigh'" stroke="#121417" stroke-width="1.2" stroke-linecap="round">
        <path d="M11.6 19.4h2M18.4 19.4h2" />
      </g>
      <g v-else fill="#121417">
        <circle cx="12.6" cy="19.2" :r="mood === 'surprised' ? 1.4 : 1" />
        <circle cx="19.4" cy="19.2" :r="mood === 'surprised' ? 1.4 : 1" />
      </g>
      <g fill="none" stroke="#121417" stroke-width="1.3" stroke-linecap="round">
        <path v-if="mood === 'smile'" d="M12.6 22q3.4 2.6 6.8 0" />
        <path v-else-if="mood === 'angry'" d="M12.8 23.6q3.2-2.4 6.4 0" stroke-width="1.5" />
        <path v-else-if="mood === 'sigh'" d="M14 23q2-.6 4 .2" />
        <ellipse v-else-if="mood === 'surprised'" cx="16" cy="23.2" rx="1.3" ry="1.6" fill="#121417" />
        <path v-else d="M13 23q2.6.4 6-1.3" />
      </g>
      <g v-if="mood === 'angry'" fill="#ff6b5e" opacity="0.5">
        <circle cx="10.6" cy="21.4" r="1.3" />
        <circle cx="21.4" cy="21.4" r="1.3" />
      </g>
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
