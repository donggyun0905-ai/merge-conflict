<script setup lang="ts">
import { computed } from 'vue'
import { onBlack } from '../../game/black'
import type { Place } from '../../game/scene'

/** The backdrop of a scene: my desk, the hallway, the 실장's office. People stand on the floor line. */
defineProps<{ place: Place }>()
/** On the 블랙기업 path the desk is in the subsidiary: grey walls, blinds down. */
const black = computed(() => onBlack())
</script>

<template>
  <svg class="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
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
        실장 마도진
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
</style>
