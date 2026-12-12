<script setup lang="ts">
import { computed } from 'vue'
import { shade } from '../data/looks'
import type { Look, Mark, Mood } from '../data/looks'

/**
 * A head drawn from a look, in a 64-unit box (head centred near 32,29), with an expression.
 * Two layers so a body can go in between: `back` (hair behind the head) and `front` (the rest).
 * Shared by the round avatars and the standing figures of scenes.
 */
const props = withDefaults(defineProps<{ look: Look; layer: 'back' | 'front'; mood?: Mood; mark?: Mark }>(), {
  mood: 'neutral',
  mark: undefined,
})
const l = computed(() => props.look)
const brow = computed(() => shade(l.value.hairColor, 0.3))
</script>

<template>
  <g v-if="layer === 'back'">
    <ellipse v-if="mark === 'halo'" cx="32" cy="8.5" rx="11" ry="3" fill="none" stroke="#2f8fd0" stroke-width="2" />
    <path v-if="l.hair === 'long'" d="M17 30 Q17 13 32 13 Q47 13 47 30 L49 54 Q32 58 15 54 Z" :fill="l.hairColor" />
    <path v-else-if="l.hair === 'bob'" d="M17 30 Q17 14 32 14 Q47 14 47 30 L47 42 Q32 45 17 42 Z" :fill="l.hairColor" />
    <g v-else-if="l.hair === 'updo'" :fill="l.hairColor">
      <!-- Low chignon peeking out behind the head, a loose strand down the left side -->
      <path d="M18 31 Q17 14 32 14 Q47 14 46 31 L45 36 Q32 33 19 36 Z" />
      <circle cx="46.2" cy="35.5" r="4.6" />
      <path d="M18.4 30 Q16.2 37 18.6 43.5 Q19.8 38 20.4 31 Z" />
    </g>
    <g v-else-if="l.hair === 'ponytail'">
      <ellipse cx="47.5" cy="34" rx="4.5" ry="10" :fill="l.hairColor" transform="rotate(18 47.5 34)" />
      <circle cx="45" cy="24.5" r="2.4" fill="#2f8fd0" />
    </g>
  </g>

  <g v-else :class="`mood-${mood}`">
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
    <!-- Updo: long bangs swept from the left over to the right temple -->
    <path
      v-else-if="l.hair === 'updo'"
      d="M18.6 31 Q17.5 14 32 14 Q46.5 14 45.4 29 Q44 23 38.5 21.2 Q33 24.5 26.5 24.2 Q21.5 25.5 20.2 31 Z"
      :fill="l.hairColor"
    />
    <g v-if="mark === 'horns'" fill="#ff6b5e">
      <path d="M21 18 L18 8 L26.5 15 Z" />
      <path d="M43 18 L46 8 L37.5 15 Z" />
    </g>

    <!-- Brows -->
    <g fill="none" :stroke="brow" stroke-width="1.4" stroke-linecap="round">
      <path v-if="mood === 'angry'" d="M23.5 23.6 L28.8 26 M40.5 23.6 L35.2 26" stroke-width="1.8" />
      <path v-else-if="mood === 'surprised'" d="M23.5 22.8 Q26 21 28.5 22.8 M35.5 22.8 Q38 21 40.5 22.8" />
      <path v-else-if="mood === 'sigh'" d="M23.5 24.2 Q26 25.6 28.5 25.2 M35.5 25.2 Q38 25.6 40.5 24.2" />
      <path v-else d="M23.5 25 Q26 23.6 28.5 25 M35.5 25 Q38 23.6 40.5 25" />
    </g>

    <!-- Eyes -->
    <g v-if="mood === 'smile'" fill="none" stroke="#121417" stroke-width="1.5" stroke-linecap="round">
      <path d="M24.4 30.2 Q26.3 27.8 28.2 30.2 M35.8 30.2 Q37.7 27.8 39.6 30.2" />
    </g>
    <g v-else-if="mood === 'sigh'" fill="none" stroke="#121417" stroke-width="1.5" stroke-linecap="round">
      <path d="M24.6 30 L28 30.4 M36 30.4 L39.4 30" />
    </g>
    <g v-else-if="mood === 'surprised'" fill="#121417">
      <circle cx="26.3" cy="29.6" r="2.1" />
      <circle cx="37.7" cy="29.6" r="2.1" />
      <circle cx="26.9" cy="29" r="0.6" fill="#fff" />
      <circle cx="38.3" cy="29" r="0.6" fill="#fff" />
    </g>
    <g v-else fill="#121417">
      <ellipse cx="26.3" cy="29.6" rx="1.4" ry="1.8" />
      <ellipse cx="37.7" cy="29.6" rx="1.4" ry="1.8" />
    </g>

    <!-- Cheeks: blush when happy, red when angry -->
    <g v-if="mood !== 'sigh'" :fill="mood === 'angry' ? '#ff6b5e' : '#ffb3a7'" :opacity="mood === 'angry' ? 0.35 : 0.5">
      <circle cx="23" cy="34" r="2" />
      <circle cx="41" cy="34" r="2" />
    </g>

    <!-- Mouth -->
    <g fill="none" stroke="#121417" stroke-width="1.4" stroke-linecap="round">
      <path v-if="mood === 'smile'" d="M27.5 34.6 Q32 39.6 36.5 34.6 Z" fill="#121417" />
      <path v-else-if="mood === 'angry'" d="M28.5 37.4 Q32 34.6 35.5 37.4" stroke-width="1.6" />
      <ellipse v-else-if="mood === 'surprised'" cx="32" cy="36.4" rx="2" ry="2.6" fill="#121417" />
      <path v-else-if="mood === 'sigh'" d="M29.5 36.4 Q32 35.4 34.5 36.6" />
      <path v-else d="M28.5 35.2 Q32 38 35.5 35.2" />
    </g>
    <!-- A sigh's puff of air -->
    <g v-if="mood === 'sigh'" fill="#9aa4ae" opacity="0.8">
      <circle cx="37.5" cy="38.5" r="1.3" />
      <circle cx="40.5" cy="40" r="1.8" />
    </g>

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
    <!-- Bought at 다티몰 (8-6) -->
    <g v-else-if="l.accessory === 'beanie'">
      <path d="M18.5 23.5 Q18.5 9.5 32 9.5 Q45.5 9.5 45.5 23.5 Z" fill="#5a6672" />
      <g stroke="#3a4450" stroke-width="0.8">
        <line x1="25" y1="13" x2="24" y2="22" />
        <line x1="32" y1="11" x2="32" y2="22" />
        <line x1="39" y1="13" x2="40" y2="22" />
      </g>
      <rect x="17.5" y="20.5" width="29" height="5.5" rx="2.5" fill="#3a4450" />
      <circle cx="32" cy="8.6" r="3.2" fill="#e4f2fb" />
    </g>
    <g v-else-if="l.accessory === 'earphones'" fill="#ffffff" stroke="#9aa4ae" stroke-width="0.6">
      <circle cx="18.6" cy="31" r="1.9" />
      <rect x="17.9" y="31.6" width="1.4" height="4.6" rx="0.7" />
      <circle cx="45.4" cy="31" r="1.9" />
      <rect x="44.7" y="31.6" width="1.4" height="4.6" rx="0.7" />
    </g>
    <g v-else-if="l.accessory === 'scarf'">
      <path d="M20.5 40.5 Q32 46.5 43.5 40.5 L45 46 Q32 52.5 19 46 Z" fill="#2f8fd0" />
      <rect x="35" y="45" width="5.5" height="12" rx="1.6" fill="#2a7cb8" transform="rotate(-6 37.7 51)" />
      <g stroke="#e4f2fb" stroke-width="0.9">
        <line x1="25" y1="44.6" x2="25.6" y2="48.4" />
        <line x1="39" y1="44.6" x2="38.4" y2="48.4" />
        <line x1="35.6" y1="53.5" x2="40.8" y2="52.9" />
      </g>
    </g>
  </g>
</template>
