<script setup lang="ts">
/**
 * The title screen's backdrop: the office at night, seen from a desk by the window.
 * Outside, light trails cross the sky like a Git graph: a branch leaves main and merges back.
 * On the monitor, a file still has its conflict markers in it.
 * `draw`: the trails draw themselves in (first visit only). `dim`: fade them behind other content.
 */
defineProps<{ draw: boolean; dim?: boolean }>()

/** Buildings of the skyline: x, width, height (from the horizon at y 640). */
const towers = [
  [0, 120, 250],
  [110, 90, 330],
  [190, 140, 210],
  [320, 80, 380],
  [390, 150, 280],
  [530, 100, 190],
  [620, 130, 350],
  [740, 90, 240],
  [820, 160, 300],
  [970, 100, 410],
  [1060, 140, 230],
  [1190, 90, 320],
  [1270, 150, 260],
  [1410, 110, 360],
  [1510, 120, 220],
] as const

/** Lit windows: a fixed scatter so every visit looks the same. */
const windows = towers.flatMap(([x, w, h], t) => {
  const lit: { x: number; y: number; on: number }[] = []
  for (let row = 0; row < Math.floor((h - 30) / 26); row++) {
    for (let col = 0; col < Math.floor((w - 20) / 22); col++) {
      const n = (t * 31 + row * 17 + col * 13) % 11
      if (n < 3) lit.push({ x: x + 12 + col * 22, y: 640 - h + 20 + row * 26, on: n })
    }
  }
  return lit
})

const stars = [
  [80, 70],
  [230, 140],
  [400, 60],
  [560, 120],
  [700, 40],
  [880, 95],
  [1010, 55],
  [1150, 130],
  [1330, 70],
  [1480, 150],
  [1560, 40],
  [300, 210],
  [760, 190],
  [1240, 200],
] as const

/** Commits on main and on the branch, as dots along the trails. */
const mainDots = [140, 330, 520, 1300, 1460]
const branchDots = [
  [700, 124],
  [880, 124],
  [1060, 124],
] as const
</script>

<template>
  <svg
    class="scene"
    :class="{ draw, dim }"
    viewBox="0 0 1600 900"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="t-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b1119" />
        <stop offset="0.6" stop-color="#13263a" />
        <stop offset="1" stop-color="#1d3a55" />
      </linearGradient>
      <radialGradient id="t-moon" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#e4f2fb" stop-opacity="0.35" />
        <stop offset="1" stop-color="#e4f2fb" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="t-glow" cx="0.5" cy="0" r="0.8">
        <stop offset="0" stop-color="#8fcdf0" stop-opacity="0.32" />
        <stop offset="1" stop-color="#8fcdf0" stop-opacity="0" />
      </radialGradient>
      <filter id="t-blur" x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <!-- The night outside -->
    <rect width="1600" height="900" fill="url(#t-sky)" />
    <circle
      v-for="([x, y], i) in stars"
      :key="`s${i}`"
      :cx="x"
      :cy="y"
      r="1.6"
      fill="#e4f2fb"
      :opacity="0.35 + (i % 3) * 0.2"
    />
    <circle cx="1440" cy="110" r="90" fill="url(#t-moon)" />
    <circle cx="1440" cy="110" r="30" fill="#e4f2fb" />
    <circle cx="1452" cy="102" r="27" fill="#13263a" opacity="0.92" />

    <!-- Light trails: main runs across, a branch leaves it and merges back -->
    <g class="graph">
      <g class="trails" fill="none" stroke-linecap="round">
        <path
          class="trail glow"
          d="M -20 210 H 1620"
          stroke="#8fcdf0"
          stroke-width="10"
          filter="url(#t-blur)"
          opacity="0.5"
        />
        <path class="trail" d="M -20 210 H 1620" stroke="#8fcdf0" stroke-width="3" />
        <path
          class="trail glow late"
          d="M 560 210 C 620 210 620 124 700 124 H 1060 C 1140 124 1140 210 1220 210"
          stroke="#ffffff"
          stroke-width="10"
          filter="url(#t-blur)"
          opacity="0.35"
        />
        <path
          class="trail late"
          d="M 560 210 C 620 210 620 124 700 124 H 1060 C 1140 124 1140 210 1220 210"
          stroke="#ffffff"
          stroke-width="3"
        />
      </g>
      <g class="dots">
        <circle
          v-for="x in mainDots"
          :key="`m${x}`"
          :cx="x"
          cy="210"
          r="7"
          fill="#0b1119"
          stroke="#8fcdf0"
          stroke-width="3"
        />
        <circle
          v-for="([x, y], i) in branchDots"
          :key="`b${i}`"
          :cx="x"
          :cy="y"
          r="7"
          fill="#0b1119"
          stroke="#ffffff"
          stroke-width="3"
        />
        <!-- The merge commit, where the conflict was -->
        <circle class="merge" cx="1220" cy="210" r="11" fill="#8fcdf0" />
      </g>
    </g>

    <!-- The city -->
    <g>
      <rect
        v-for="([x, w, h], i) in towers"
        :key="`t${i}`"
        :x="x"
        :y="640 - h"
        :width="w"
        :height="h + 10"
        fill="#0c1824"
      />
      <rect
        v-for="(win, i) in windows"
        :key="`w${i}`"
        :x="win.x"
        :y="win.y"
        width="10"
        height="12"
        rx="1.5"
        :fill="win.on === 0 ? '#ffffff' : '#8fcdf0'"
        :opacity="win.on === 2 ? 0.35 : 0.8"
      />
      <rect y="640" width="1600" height="40" fill="#0a131c" />
    </g>

    <!-- The office window frame -->
    <g fill="#070b10">
      <rect x="0" y="0" width="1600" height="26" />
      <rect x="520" y="0" width="16" height="700" />
      <rect x="1064" y="0" width="16" height="700" />
      <rect x="0" y="672" width="1600" height="30" />
    </g>
    <rect x="0" y="672" width="1600" height="2" fill="#8fcdf0" opacity="0.18" />

    <!-- The desk, with the monitor still on -->
    <rect x="0" y="702" width="1600" height="198" fill="#0a0e13" />
    <ellipse cx="1240" cy="760" rx="380" ry="70" fill="url(#t-glow)" />
    <rect x="0" y="752" width="1600" height="10" fill="#111820" />
    <g transform="translate(1040 470)">
      <rect x="170" y="238" width="60" height="46" fill="#121a22" />
      <rect x="120" y="278" width="160" height="10" rx="4" fill="#121a22" />
      <rect x="0" y="0" width="400" height="248" rx="14" fill="#121a22" />
      <rect x="14" y="14" width="372" height="218" rx="6" fill="#0e1217" />
      <g font-family="D2Coding, 'JetBrains Mono', Consolas, monospace" font-size="15">
        <text x="32" y="46" fill="#5a6672">def dust_grade(pm10):</text>
        <text x="32" y="76" fill="#ff6b5e">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</text>
        <text x="48" y="102" fill="#8fcdf0">if pm10 &lt;= 30: return "좋음"</text>
        <text x="32" y="128" fill="#ff6b5e">=======</text>
        <text x="48" y="154" fill="#e4f2fb">if pm10 &lt; 31: return "좋음"</text>
        <text x="32" y="180" fill="#ff6b5e">&gt;&gt;&gt;&gt;&gt;&gt;&gt; fix/dust</text>
        <rect class="caret" x="32" y="196" width="9" height="18" fill="#8fcdf0" />
      </g>
    </g>
    <!-- A mug and a plant on the desk -->
    <g fill="#121a22">
      <rect x="880" y="712" width="48" height="56" rx="8" />
      <path d="M 928 724 h 12 a 14 14 0 0 1 0 28 h -12" fill="none" stroke="#121a22" stroke-width="8" />
      <rect x="160" y="700" width="70" height="66" rx="10" />
      <path
        d="M 195 700 C 150 650 120 640 110 600 C 160 610 190 650 195 700 C 200 640 230 600 270 590 C 260 640 220 670 195 700"
      />
    </g>
  </svg>
</template>

<style scoped>
.scene {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.graph {
  transition: opacity 0.4s ease;
}
.dim .graph {
  opacity: 0.25;
}
.caret {
  animation: blink 1.1s steps(1) infinite;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
/* First visit: main draws across, then the branch leaves and comes back, then the merge lights up. */
.draw .trail {
  stroke-dasharray: 1700;
  stroke-dashoffset: 1700;
  animation: draw 1.6s ease-out forwards;
}
.draw .trail.late {
  animation-delay: 0.9s;
}
.draw .dots {
  opacity: 0;
  animation: show 0.5s ease-out 1.9s forwards;
}
@keyframes draw {
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes show {
  to {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .caret,
  .draw .trail,
  .draw .dots {
    animation: none;
  }
  .draw .trail {
    stroke-dashoffset: 0;
  }
  .draw .dots {
    opacity: 1;
  }
}
</style>
