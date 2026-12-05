<script setup lang="ts">
import { computed, useId } from 'vue'
import { detail, shade } from '../data/looks'
import type { Look } from '../data/looks'

/** A person drawn from their look: head and shoulders on a round background. */
const props = withDefaults(defineProps<{ look: Look; size?: number | string; bg?: string; label?: string }>(), {
  size: '1.4em',
  bg: '#e4f2fb',
  label: undefined,
})
const clip = `face-${useId()}`
const px = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
const l = computed(() => props.look)
const brow = computed(() => shade(l.value.hairColor, 0.3))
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

      <!-- Hair behind the head -->
      <path v-if="l.hair === 'long'" d="M17 30 Q17 13 32 13 Q47 13 47 30 L49 54 Q32 58 15 54 Z" :fill="l.hairColor" />
      <path
        v-else-if="l.hair === 'bob'"
        d="M17 30 Q17 14 32 14 Q47 14 47 30 L47 42 Q32 45 17 42 Z"
        :fill="l.hairColor"
      />
      <g v-else-if="l.hair === 'ponytail'">
        <ellipse cx="47.5" cy="34" rx="4.5" ry="10" :fill="l.hairColor" transform="rotate(18 47.5 34)" />
        <circle cx="45" cy="24.5" r="2.4" fill="#2f8fd0" />
      </g>

      <!-- Shoulders and outfit -->
      <path d="M7 66 Q8 50 32 48 Q56 50 57 66 Z" :fill="l.outfitColor" />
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
      <template v-else-if="l.outfit === 'turtleneck'">
        <rect x="25.5" y="41" width="13" height="10" rx="4" :fill="fold" />
        <g :stroke="shade(l.outfitColor, 0.3)" stroke-width="0.7">
          <line x1="28.5" y1="42.5" x2="28.5" y2="50" />
          <line x1="32" y1="42.5" x2="32" y2="50" />
          <line x1="35.5" y1="42.5" x2="35.5" y2="50" />
        </g>
      </template>

      <!-- Head -->
      <circle cx="19.2" cy="31" r="3" :fill="l.skin" />
      <circle cx="44.8" cy="31" r="3" :fill="l.skin" />
      <ellipse cx="32" cy="29" rx="13" ry="14" :fill="l.skin" />

      <!-- Hair in front -->
      <path
        v-if="l.hair === 'short'"
        d="M19 28 Q18 14 32 14 Q46 14 45 28 Q42 20.5 34 20 Q26 19.5 19 28 Z"
        :fill="l.hairColor"
      />
      <path
        v-else-if="l.hair === 'buzz'"
        d="M19.5 25.5 Q20 15 32 15 Q44 15 44.5 25.5 Q38.5 19.5 32 19.5 Q25.5 19.5 19.5 25.5 Z"
        :fill="l.hairColor"
      />
      <g v-else-if="l.hair === 'curly'" :fill="l.hairColor">
        <circle cx="21" cy="23" r="5" />
        <circle cx="26" cy="17.5" r="5.5" />
        <circle cx="32" cy="15.5" r="6" />
        <circle cx="38" cy="17.5" r="5.5" />
        <circle cx="43" cy="23" r="5" />
      </g>
      <path
        v-else-if="l.hair === 'bob'"
        d="M18 33 Q17 14 32 14 Q47 14 46 33 L44.5 33 Q44 22 37 19.5 Q31 24.5 21 24 Q19.8 28 19.6 33 Z"
        :fill="l.hairColor"
      />
      <path
        v-else-if="l.hair === 'long'"
        d="M18 35 Q17 13 32 13 Q47 13 46 35 L44.5 30 Q42.5 20 32 19.5 Q21.5 20 19.5 30 Z"
        :fill="l.hairColor"
      />
      <path
        v-else-if="l.hair === 'ponytail'"
        d="M19 28 Q19 14 32 14 Q45 14 45 28 Q40 19 32 19 Q24 19 19 28 Z"
        :fill="l.hairColor"
      />

      <!-- Face -->
      <path
        d="M23.5 25 Q26 23.6 28.5 25 M35.5 25 Q38 23.6 40.5 25"
        fill="none"
        :stroke="brow"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <ellipse cx="26.3" cy="29.6" rx="1.4" ry="1.8" fill="#121417" />
      <ellipse cx="37.7" cy="29.6" rx="1.4" ry="1.8" fill="#121417" />
      <circle cx="23" cy="34" r="2" fill="#ffb3a7" opacity="0.5" />
      <circle cx="41" cy="34" r="2" fill="#ffb3a7" opacity="0.5" />
      <path d="M28.5 35.2 Q32 38 35.5 35.2" fill="none" stroke="#121417" stroke-width="1.4" stroke-linecap="round" />

      <!-- Accessory -->
      <g v-if="l.accessory === 'glasses'" fill="#ffffff" fill-opacity="0.18" stroke="#121417" stroke-width="1.3">
        <rect x="22" y="26.6" width="8.6" height="6.2" rx="2.6" />
        <rect x="33.4" y="26.6" width="8.6" height="6.2" rx="2.6" />
        <line x1="30.6" y1="29.2" x2="33.4" y2="29.2" />
      </g>
      <g v-else-if="l.accessory === 'headphones'">
        <path d="M16.5 30 Q16.5 9.5 32 9.5 Q47.5 9.5 47.5 30" fill="none" stroke="#2f8fd0" stroke-width="3" />
        <rect x="13.5" y="25.5" width="6.5" height="11" rx="3" fill="#2f8fd0" />
        <rect x="44" y="25.5" width="6.5" height="11" rx="3" fill="#2f8fd0" />
      </g>
      <g v-else-if="l.accessory === 'cap'">
        <path d="M18.5 23.5 Q18.5 10.5 32 10.5 Q45.5 10.5 45.5 23.5 Z" fill="#121417" />
        <path d="M18 22.5 L47 22.5 Q53 23 51.5 25.8 L18 25.8 Z" fill="#2a3038" />
        <circle cx="32" cy="16" r="2" fill="#7fbde6" />
      </g>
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
