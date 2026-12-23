<script setup lang="ts">
import { bosses } from '../../data/messages'
import { computed } from 'vue'
import { onBlack } from '../../game/black'
import { stage } from '../../game/scene'
import type { Place } from '../../game/scene'
import { backdropArt } from '../../game/sceneArt'

/** Lunch (scenes `lunch-…`) is not at night: the restaurant and the street also have a daytime picture. */
const byDay = () => !!stage.scene?.id.startsWith('lunch-')

/**
 * The backdrop of a scene. People stand on the floor line. A place with a picture
 * (src/assets/scenes/place-<place>.webp) shows it; the rest are drawn here.
 */
const props = defineProps<{ place: Place }>()
/** On the 블랙기업 path the desk is in the subsidiary: grey walls, blinds down. */
const black = computed(() => onBlack())
/** The head office's pictures; the subsidiary's desk stays drawn. */
const art = computed(() => backdropArt(props.place, black.value, byDay()))
</script>

<template>
  <img v-if="art" class="backdrop art" :src="art" alt="" aria-hidden="true" />
  <svg v-else class="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <!-- My desk: the open office in daylight -->
    <g v-if="place === 'desk'">
      <rect width="1600" height="900" :fill="black ? '#c9cfd4' : '#eef7fd'" />
      <rect y="640" width="1600" height="260" :fill="black ? '#a3abb2' : '#d3e6f3'" />
      <rect y="636" width="1600" height="8" :fill="black ? '#8e979f' : '#b9d6ea'" />
      <g :fill="black ? '#e4e8eb' : '#cfe8f8'" stroke="#121417" stroke-width="10">
        <rect x="140" y="110" width="520" height="330" rx="6" />
        <rect x="940" y="110" width="520" height="330" rx="6" />
      </g>
      <g stroke="#121417" stroke-width="8">
        <line x1="400" y1="110" x2="400" y2="440" />
        <line x1="1200" y1="110" x2="1200" y2="440" />
      </g>
      <g fill="#a9cfe9">
        <rect x="180" y="300" width="60" height="140" />
        <rect x="260" y="250" width="70" height="190" />
        <rect x="980" y="280" width="80" height="160" />
        <rect x="1300" y="230" width="70" height="210" />
      </g>
      <g v-if="black" fill="#b4bcc3">
        <rect v-for="i in 18" :key="'l' + i" x="145" :y="110 + i * 12" width="510" height="4" />
        <rect v-for="i in 18" :key="'r' + i" x="945" :y="110 + i * 12" width="510" height="4" />
      </g>
      <!-- Desk with monitor -->
      <rect x="560" y="560" width="480" height="18" rx="6" fill="#121417" />
      <rect x="590" y="578" width="14" height="140" fill="#121417" />
      <rect x="996" y="578" width="14" height="140" fill="#121417" />
      <rect x="690" y="430" width="220" height="130" rx="10" fill="#121417" />
      <rect x="702" y="442" width="196" height="100" rx="4" fill="#2f8fd0" />
      <rect x="790" y="560" width="20" height="10" fill="#121417" />
      <rect x="930" y="520" width="34" height="40" rx="6" fill="#7fbde6" stroke="#121417" stroke-width="5" />
    </g>

    <!-- The hallway to the 실장's office -->
    <g v-else-if="place === 'hallway'">
      <rect width="1600" height="900" fill="#dfeef8" />
      <rect y="640" width="1600" height="260" fill="#c3dbeb" />
      <rect y="636" width="1600" height="8" fill="#a7c7dd" />
      <g fill="#c9e1f1" stroke="#121417" stroke-width="8">
        <rect x="120" y="260" width="200" height="380" rx="4" />
        <rect x="700" y="260" width="200" height="380" rx="4" />
        <rect x="1280" y="260" width="200" height="380" rx="4" />
      </g>
      <g fill="#121417">
        <circle cx="290" cy="460" r="9" />
        <circle cx="870" cy="460" r="9" />
        <circle cx="1450" cy="460" r="9" />
      </g>
      <g font-family="Pretendard Variable, Pretendard, sans-serif" font-size="30" font-weight="700" fill="#121417">
        <text x="220" y="230" text-anchor="middle">회의실</text>
        <text x="800" y="230" text-anchor="middle">인사팀</text>
        <text x="1380" y="230" text-anchor="middle">실장실</text>
      </g>
      <g fill="#ffffff" opacity="0.7">
        <rect x="0" y="40" width="1600" height="14" />
        <rect x="380" y="60" width="160" height="10" rx="5" />
        <rect x="1000" y="60" width="160" height="10" rx="5" />
      </g>
    </g>

    <!-- The meeting room: a whiteboard, a long table, a screen -->
    <g v-else-if="place === 'meetingRoom'">
      <rect width="1600" height="900" fill="#e8f1f7" />
      <rect y="640" width="1600" height="260" fill="#cbd8e2" />
      <rect y="636" width="1600" height="8" fill="#aebfcc" />
      <rect x="160" y="140" width="560" height="320" rx="8" fill="#ffffff" stroke="#121417" stroke-width="10" />
      <g stroke="#2f8fd0" stroke-width="8" stroke-linecap="round" fill="none">
        <rect x="220" y="200" width="120" height="70" rx="6" />
        <rect x="460" y="200" width="120" height="70" rx="6" />
        <path d="M340 235h120M400 270v90" />
        <rect x="340" y="360" width="120" height="60" rx="6" />
      </g>
      <rect x="900" y="120" width="560" height="320" rx="8" fill="#121417" />
      <rect x="920" y="140" width="520" height="280" rx="4" fill="#8fcdf0" />
      <g fill="#e4f2fb">
        <rect x="960" y="190" width="260" height="22" rx="6" />
        <rect x="960" y="240" width="380" height="16" rx="6" />
        <rect x="960" y="276" width="320" height="16" rx="6" />
      </g>
      <rect x="320" y="560" width="960" height="26" rx="10" fill="#121417" />
      <rect x="360" y="586" width="16" height="130" fill="#121417" />
      <rect x="1224" y="586" width="16" height="130" fill="#121417" />
      <g fill="#5a6672">
        <rect x="420" y="500" width="80" height="60" rx="14" />
        <rect x="760" y="500" width="80" height="60" rx="14" />
        <rect x="1100" y="500" width="80" height="60" rx="14" />
      </g>
    </g>

    <!-- The pantry: counter, coffee machine, fridge -->
    <g v-else-if="place === 'pantry'">
      <rect width="1600" height="900" fill="#eef4f8" />
      <rect y="640" width="1600" height="260" fill="#d6e1e9" />
      <rect y="636" width="1600" height="8" fill="#b8c8d4" />
      <g fill="#ffffff" stroke="#121417" stroke-width="8">
        <rect x="140" y="140" width="700" height="170" rx="8" />
        <line x1="373" y1="140" x2="373" y2="310" />
        <line x1="606" y1="140" x2="606" y2="310" />
      </g>
      <rect x="120" y="470" width="760" height="30" rx="6" fill="#121417" />
      <rect x="140" y="500" width="720" height="140" fill="#5a6672" />
      <rect x="300" y="360" width="140" height="110" rx="10" fill="#121417" />
      <rect x="330" y="390" width="80" height="30" rx="4" fill="#8fcdf0" />
      <rect x="560" y="410" width="60" height="60" rx="8" fill="#e4f2fb" stroke="#121417" stroke-width="6" />
      <rect x="1080" y="200" width="260" height="440" rx="14" fill="#dfe6ec" stroke="#121417" stroke-width="10" />
      <line x1="1080" y1="360" x2="1340" y2="360" stroke="#121417" stroke-width="8" />
      <rect x="1300" y="250" width="12" height="70" rx="6" fill="#121417" />
      <rect x="1300" y="400" width="12" height="90" rx="6" fill="#121417" />
      <rect x="1400" y="120" width="140" height="200" rx="8" fill="#cfe8f8" stroke="#121417" stroke-width="8" />
    </g>

    <!-- The rooftop: open sky, a railing, the city -->
    <g v-else-if="place === 'rooftop'">
      <defs>
        <linearGradient id="roof-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8fcdf0" />
          <stop offset="1" stop-color="#e4f2fb" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#roof-sky)" />
      <g fill="#a9c4d8">
        <rect x="60" y="380" width="120" height="200" />
        <rect x="200" y="320" width="90" height="260" />
        <rect x="420" y="400" width="140" height="180" />
        <rect x="700" y="340" width="100" height="240" />
        <rect x="980" y="380" width="160" height="200" />
        <rect x="1240" y="300" width="110" height="280" />
        <rect x="1420" y="420" width="140" height="160" />
      </g>
      <rect y="580" width="1600" height="320" fill="#b9c4cd" />
      <rect y="636" width="1600" height="8" fill="#98a4ae" />
      <g stroke="#121417" stroke-width="8">
        <line x1="0" y1="520" x2="1600" y2="520" />
        <line x1="0" y1="580" x2="1600" y2="580" />
        <line v-for="i in 16" :key="'p' + i" :x1="i * 100 - 50" y1="520" :x2="i * 100 - 50" y2="580" />
      </g>
      <rect x="1120" y="680" width="300" height="20" rx="6" fill="#121417" />
      <rect x="1140" y="700" width="14" height="60" fill="#121417" />
      <rect x="1386" y="700" width="14" height="60" fill="#121417" />
    </g>

    <!-- The street home: evening, lit windows, a lamp -->
    <g v-else-if="place === 'street'">
      <rect width="1600" height="900" fill="#1d2a38" />
      <g fill="#2c3d4f">
        <rect x="40" y="200" width="300" height="440" />
        <rect x="380" y="120" width="260" height="520" />
        <rect x="900" y="180" width="320" height="460" />
        <rect x="1260" y="240" width="300" height="400" />
      </g>
      <g fill="#8fcdf0" opacity="0.7">
        <rect
          v-for="i in 12"
          :key="'w' + i"
          :x="70 + (i % 4) * 66"
          :y="240 + Math.floor(i / 4) * 110"
          width="34"
          height="50"
        />
        <rect
          v-for="i in 9"
          :key="'v' + i"
          :x="420 + (i % 3) * 70"
          :y="170 + Math.floor(i / 3) * 130"
          width="34"
          height="56"
        />
        <rect
          v-for="i in 12"
          :key="'u' + i"
          :x="940 + (i % 4) * 70"
          :y="230 + Math.floor(i / 4) * 120"
          width="36"
          height="52"
        />
      </g>
      <rect y="640" width="1600" height="260" fill="#121417" />
      <rect y="636" width="1600" height="10" fill="#5a6672" />
      <g fill="#5a6672">
        <rect v-for="i in 8" :key="'s' + i" :x="i * 200 - 160" y="770" width="110" height="12" rx="6" />
      </g>
      <rect x="760" y="250" width="14" height="390" fill="#0b0d10" />
      <rect x="720" y="236" width="94" height="22" rx="10" fill="#0b0d10" />
      <ellipse cx="767" cy="268" rx="30" ry="10" fill="#e4f2fb" />
      <path d="M767 270 640 640h254z" fill="#e4f2fb" opacity="0.08" />
    </g>

    <!-- The café downstairs: a big window, the counter, a menu board, small tables -->
    <g v-else-if="place === 'cafe'">
      <rect width="1600" height="900" fill="#eef4f8" />
      <rect y="640" width="1600" height="260" fill="#d6e1e9" />
      <rect y="636" width="1600" height="8" fill="#b8c8d4" />
      <rect x="80" y="110" width="620" height="420" rx="8" fill="#cfe8f8" stroke="#121417" stroke-width="10" />
      <line x1="390" y1="110" x2="390" y2="530" stroke="#121417" stroke-width="8" />
      <g fill="#a9c4d6">
        <rect x="110" y="380" width="70" height="150" />
        <rect x="200" y="320" width="90" height="210" />
        <rect x="420" y="360" width="80" height="170" />
        <rect x="560" y="300" width="100" height="230" />
      </g>
      <rect x="900" y="120" width="520" height="160" rx="8" fill="#121417" />
      <g fill="#e4f2fb" opacity="0.8">
        <rect x="940" y="160" width="200" height="14" rx="5" />
        <rect x="940" y="196" width="160" height="14" rx="5" />
        <rect x="940" y="232" width="180" height="14" rx="5" />
        <rect x="1300" y="160" width="80" height="14" rx="5" />
        <rect x="1300" y="196" width="80" height="14" rx="5" />
        <rect x="1300" y="232" width="80" height="14" rx="5" />
      </g>
      <rect x="860" y="470" width="640" height="30" rx="6" fill="#121417" />
      <rect x="880" y="500" width="600" height="140" fill="#5a6672" />
      <rect x="980" y="370" width="150" height="100" rx="10" fill="#121417" />
      <rect x="1010" y="395" width="90" height="26" rx="4" fill="#8fcdf0" />
      <rect x="1240" y="420" width="60" height="50" rx="8" fill="#e4f2fb" stroke="#121417" stroke-width="6" />
      <g v-for="x in [240, 560]" :key="x">
        <ellipse :cx="x" cy="600" rx="110" ry="16" fill="#121417" />
        <rect :x="x - 8" y="600" width="16" height="110" fill="#121417" />
        <rect :x="x - 22" y="566" width="44" height="34" rx="6" fill="#ffffff" stroke="#121417" stroke-width="5" />
      </g>
    </g>

    <!-- A restaurant: grill tables, hanging lamps -->
    <g v-else-if="place === 'restaurant'">
      <rect width="1600" height="900" fill="#2a3038" />
      <rect y="640" width="1600" height="260" fill="#1b2128" />
      <rect y="636" width="1600" height="8" fill="#3a434d" />
      <g fill="#3a434d">
        <rect x="120" y="140" width="300" height="160" rx="8" />
        <rect x="660" y="140" width="280" height="160" rx="8" />
        <rect x="1180" y="140" width="300" height="160" rx="8" />
      </g>
      <g fill="#8fcdf0" opacity="0.45">
        <rect x="150" y="170" width="240" height="14" rx="5" />
        <rect x="150" y="200" width="200" height="14" rx="5" />
        <rect x="690" y="170" width="220" height="14" rx="5" />
        <rect x="1210" y="170" width="240" height="14" rx="5" />
        <rect x="1210" y="200" width="180" height="14" rx="5" />
      </g>
      <g v-for="x in [300, 800, 1300]" :key="x">
        <line :x1="x" y1="0" :x2="x" y2="360" stroke="#0b0d10" stroke-width="6" />
        <path :d="`M${x - 60} 400h120l-30-40h-60z`" fill="#0b0d10" />
        <ellipse :cx="x" cy="404" rx="40" ry="8" fill="#e4f2fb" opacity="0.8" />
        <rect :x="x - 200" y="560" width="400" height="22" rx="8" fill="#0b0d10" />
        <ellipse :cx="x" cy="556" rx="70" ry="14" fill="#5a6672" />
        <rect :x="x - 180" y="582" width="14" height="120" fill="#0b0d10" />
        <rect :x="x + 166" y="582" width="14" height="120" fill="#0b0d10" />
      </g>
    </g>

    <!-- The 실장's office: dark, a big desk, the city behind -->
    <g v-else>
      <rect width="1600" height="900" fill="#1b2128" />
      <rect y="640" width="1600" height="260" fill="#121417" />
      <rect y="636" width="1600" height="8" fill="#2a3038" />
      <rect x="420" y="90" width="760" height="380" rx="6" fill="#26323f" stroke="#0b0d10" stroke-width="12" />
      <g fill="#33475a">
        <rect x="460" y="300" width="80" height="170" />
        <rect x="570" y="240" width="90" height="230" />
        <rect x="700" y="320" width="70" height="150" />
        <rect x="900" y="260" width="100" height="210" />
        <rect x="1040" y="310" width="90" height="160" />
      </g>
      <g fill="#8fcdf0" opacity="0.6">
        <rect x="590" y="270" width="12" height="12" />
        <rect x="620" y="300" width="12" height="12" />
        <rect x="930" y="290" width="12" height="12" />
        <rect x="960" y="330" width="12" height="12" />
      </g>
      <!-- The big desk and its nameplate -->
      <rect x="520" y="560" width="560" height="26" rx="6" fill="#0b0d10" />
      <rect x="540" y="586" width="520" height="140" fill="#0b0d10" />
      <rect x="720" y="522" width="160" height="38" rx="4" fill="#2a3038" />
      <text
        x="800"
        y="549"
        text-anchor="middle"
        font-family="Pretendard Variable, Pretendard, sans-serif"
        font-size="22"
        font-weight="700"
        fill="#8fcdf0"
      >
        실장 {{ bosses.devil.name }}
      </text>
      <rect x="1240" y="380" width="160" height="260" rx="8" fill="#2a3038" />
      <g fill="#8fcdf0" opacity="0.35">
        <rect x="1262" y="410" width="116" height="14" rx="3" />
        <rect x="1262" y="440" width="96" height="14" rx="3" />
        <rect x="1262" y="470" width="106" height="14" rx="3" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.backdrop {
  display: block;
  width: 100%;
  height: 100%;
}
.art {
  object-fit: cover;
  /* People stand near the bottom: keep the floor in view on tall screens. */
  object-position: center bottom;
}
</style>
