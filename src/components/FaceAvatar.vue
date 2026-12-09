<script setup lang="ts">
import { computed, useId } from 'vue'
import { detail, shade } from '../data/looks'
import type { Look, Mood } from '../data/looks'
import HeadParts from './HeadParts.vue'

/** A person drawn from their look: head and shoulders on a round background. */
const props = withDefaults(
  defineProps<{ look: Look; size?: number | string; bg?: string; label?: string; mood?: Mood }>(),
  { size: '1.4em', bg: '#e4f2fb', label: undefined, mood: 'neutral' },
)
const clip = `face-${useId()}`
const px = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
const l = computed(() => props.look)
const line = computed(() => detail(l.value.outfitColor))
const fold = computed(() => shade(l.value.outfitColor, 0.18))
/** What shows under an open jacket: a dark tee under a light jacket, a white shirt under the rest. */
const inner = computed(() => (line.value === '#3a4450' ? '#f7f9fb' : '#121417'))
</script>

<template>
  <svg
    class="face-avatar"
    :width="px"
    :height="px"
    viewBox="0 0 64 64"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  >
    <defs>
      <clipPath :id="clip"><circle cx="32" cy="32" r="32" /></clipPath>
    </defs>
    <g :clip-path="`url(#${clip})`">
      <rect width="64" height="64" :fill="bg" />

      <HeadParts :look="l" layer="back" />

      <!-- Shoulders and outfit -->
      <path d="M0 66 Q0 51 12 49.5 L32 47.5 L52 49.5 Q64 51 64 66 Z" :fill="l.outfitColor" />
      <rect x="27" y="38" width="10" height="11" rx="3" :fill="l.skin" />
      <rect x="27" y="38" width="10" height="4" :fill="shade(l.skin, 0.12)" />
      <template v-if="l.outfit === 'hoodie'">
        <path d="M19 51 Q32 60 45 51 Q41 46.5 32 46.5 Q23 46.5 19 51 Z" :fill="fold" />
        <path d="M24 49.5 Q32 54.5 40 49.5 Q36 47.5 32 47.5 Q28 47.5 24 49.5 Z" :fill="l.skin" />
        <g :stroke="line" stroke-width="1.4" stroke-linecap="round">
          <line x1="29" y1="54" x2="28.5" y2="60" />
          <line x1="35" y1="54" x2="35.5" y2="60" />
        </g>
      </template>
      <path v-else-if="l.outfit === 'tee'" d="M26 48 Q32 54.5 38 48 Z" :fill="l.skin" />
      <template v-else-if="l.outfit === 'shirt'">
        <path d="M26.5 48 L32 53 L37.5 48 Z" :fill="l.skin" />
        <path
          d="M25 47 L32 53.5 L28.5 57 Z M39 47 L32 53.5 L35.5 57 Z"
          :fill="fold"
          :stroke="line"
          stroke-width="0.8"
        />
        <line x1="32" y1="54" x2="32" y2="64" :stroke="line" stroke-width="1" />
        <circle cx="32" cy="58" r="0.9" :fill="line" />
        <circle cx="32" cy="62" r="0.9" :fill="line" />
      </template>
      <template v-else-if="l.outfit === 'knit'">
        <path d="M26 48 Q32 53 38 48 Z" :fill="l.skin" />
        <path d="M25.5 48 Q32 54 38.5 48" fill="none" :stroke="fold" stroke-width="3" />
        <g :stroke="fold" stroke-width="0.8">
          <line x1="20" y1="56" x2="20" y2="64" />
          <line x1="44" y1="56" x2="44" y2="64" />
        </g>
      </template>
      <template v-else-if="l.outfit === 'jacket' || l.outfit === 'blazer'">
        <path d="M26.5 47.5 L32 64 L37.5 47.5 Z" :fill="inner" />
        <path v-if="l.outfit === 'blazer'" d="M28 47.5 L32 51.5 L36 47.5 Z" :fill="l.skin" />
        <path
          d="M26 47 L32 61 L23 53.5 L24.5 48.5 Z M38 47 L32 61 L41 53.5 L39.5 48.5 Z"
          :fill="fold"
          :stroke="line"
          stroke-width="0.6"
        />
        <circle v-if="l.outfit === 'blazer'" cx="34.5" cy="62.5" r="1" :fill="line" />
      </template>
      <template v-else-if="l.outfit === 'zipup'">
        <rect x="25" y="44" width="14" height="6.5" rx="3" :fill="fold" />
        <path d="M28 48 Q32 51 36 48 Z" :fill="l.skin" />
        <line x1="32" y1="50.5" x2="32" y2="64" :stroke="line" stroke-width="1.2" />
        <rect x="30.9" y="52" width="2.2" height="3.4" rx="0.7" :fill="line" />
      </template>
      <template v-else-if="l.outfit === 'vest'">
        <path d="M26.5 48 L32 56 L37.5 48 Z" fill="#f7f9fb" />
        <path
          d="M26.5 48 L32 56 L32 66 L21 66 L23 52 Z M37.5 48 L32 56 L32 66 L43 66 L41 52 Z"
          :fill="fold"
          :stroke="line"
          stroke-width="0.6"
        />
        <circle cx="32" cy="59" r="0.9" :fill="line" />
        <circle cx="32" cy="62.5" r="0.9" :fill="line" />
      </template>
      <!-- Bought at 다티몰 (8-6) -->
      <template v-else-if="l.outfit === 'cardigan'">
        <path d="M26 47.5 L32 61 L38 47.5 Z" :fill="inner" />
        <path d="M26 47.5 Q30.5 52 32 61 M38 47.5 Q33.5 52 32 61" fill="none" :stroke="fold" stroke-width="2.4" />
        <line x1="32" y1="61" x2="32" y2="66" :stroke="line" stroke-width="0.8" />
        <circle cx="33.4" cy="62.5" r="0.9" :fill="line" />
        <g :stroke="fold" stroke-width="0.8">
          <line x1="21" y1="56" x2="21" y2="64" />
          <line x1="43" y1="56" x2="43" y2="64" />
        </g>
      </template>
      <template v-else-if="l.outfit === 'padding'">
        <rect x="24" y="42.5" width="16" height="8.5" rx="4" :fill="fold" />
        <g fill="none" :stroke="fold" stroke-width="1.2">
          <path d="M9 57 Q32 60 55 57" />
          <path d="M8 62.5 Q32 65.5 56 62.5" />
        </g>
        <line x1="32" y1="50" x2="32" y2="66" :stroke="line" stroke-width="1.2" />
        <rect x="30.9" y="51" width="2.2" height="3.4" rx="0.7" :fill="line" />
      </template>
      <template v-else-if="l.outfit === 'turtleneck'">
        <rect x="25.5" y="41" width="13" height="10" rx="4" :fill="fold" />
        <g :stroke="shade(l.outfitColor, 0.3)" stroke-width="0.7">
          <line x1="28.5" y1="42.5" x2="28.5" y2="50" />
          <line x1="32" y1="42.5" x2="32" y2="50" />
          <line x1="35.5" y1="42.5" x2="35.5" y2="50" />
        </g>
      </template>

      <HeadParts :look="l" layer="front" :mood="mood" />
    </g>
  </svg>
</template>

<style scoped>
.face-avatar {
  display: inline-block;
  flex: none;
  vertical-align: middle;
  border-radius: 50%;
}
</style>
