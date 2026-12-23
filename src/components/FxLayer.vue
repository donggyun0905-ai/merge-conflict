<script setup lang="ts">
import { computed } from 'vue'
import { fx } from '../game/fx'
import { store } from '../game/store'

/**
 * Screen effects (game/fx.ts) drawn over everything, never in the way of a click: the red edge
 * of an emergency, stars and paper for finished work, numbers floating up, the promotion card.
 */

const stars = computed(() => fx.items.filter((i) => i.kind === 'stars'))
const floats = computed(() => fx.items.filter((i) => i.kind === 'float'))
const promotions = computed(() => fx.items.filter((i) => i.kind === 'promotion'))
const playerName = computed(() => store.profile.name ?? '다티부스 개발자')

/** Paper pieces: spread across the top, each with its own fall, turn and color. */
const COLORS = ['#7cc4f0', '#111418', '#ffffff', '#b9e1f8']
const paper = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 6) * 0.08}s`,
  duration: `${1.5 + ((i * 7) % 5) * 0.12}s`,
  turn: `${((i * 53) % 360) - 180}deg`,
  color: COLORS[i % COLORS.length],
}))
</script>

<template>
  <div class="fx" aria-hidden="true">
    <div v-if="store.incident" class="edge" />

    <div v-for="s in stars" :key="s.id" class="done">
      <div class="paper-rain">
        <i
          v-for="(p, k) in paper"
          :key="k"
          :style="{
            left: p.left,
            background: p.color,
            animationDelay: p.delay,
            animationDuration: p.duration,
            '--turn': p.turn,
          }"
        />
      </div>
      <div class="done-card">
        <p class="kicker">업무 완료</p>
        <p class="title">{{ s.title }}</p>
        <div class="stars">
          <svg v-for="n in s.count" :key="n" viewBox="0 0 24 24" :style="{ animationDelay: `${0.15 + n * 0.18}s` }">
            <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
          </svg>
        </div>
      </div>
    </div>

    <TransitionGroup tag="div" class="floats" name="float">
      <p v-for="f in floats" :key="f.id" class="float" :class="f.tone">{{ f.text }}</p>
    </TransitionGroup>

    <div v-for="p in promotions" :key="p.id" class="promotion">
      <div class="badge">
        <div class="face front">
          <span class="company">DATIVUS</span>
          <span class="name">{{ playerName }}</span>
          <span class="rank">{{ p.from }}</span>
        </div>
        <div class="face back">
          <span class="company">DATIVUS</span>
          <span class="name">{{ playerName }}</span>
          <span class="rank">{{ p.to }}</span>
          <span class="stamp">승진</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fx {
  position: absolute;
  inset: 0;
  z-index: 80;
  pointer-events: none;
  overflow: hidden;
}

/* ── Emergency: a slow red pulse at the edge (well under three flashes a second) ── */
.edge {
  position: absolute;
  inset: 0;
  box-shadow:
    inset 0 0 0 3px rgba(214, 64, 64, 0.85),
    inset 0 0 60px rgba(214, 64, 64, 0.35);
  animation: pulse 1.6s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    box-shadow:
      inset 0 0 0 3px rgba(214, 64, 64, 0.4),
      inset 0 0 24px rgba(214, 64, 64, 0.12);
  }
}

/* ── Finished work: a card, three stars one after another, paper falling ── */
.done {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.paper-rain {
  position: absolute;
  inset: 0;
}
.paper-rain i {
  position: absolute;
  top: -12px;
  width: 8px;
  height: 14px;
  border-radius: 2px;
  opacity: 0;
  animation: fall linear forwards;
}
@keyframes fall {
  0% {
    opacity: 1;
    transform: translateY(0) rotate(0);
  }
  100% {
    opacity: 0;
    transform: translateY(70vh) rotate(var(--turn));
  }
}
.done-card {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 18px 34px 16px;
  border-radius: 16px;
  background: #111418;
  color: #fff;
  box-shadow: 0 18px 40px rgba(14, 18, 23, 0.35);
  animation:
    card-in 0.3s ease-out,
    card-out 0.35s ease-in 2.05s forwards;
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: #7cc4f0;
  font-weight: 700;
}
.title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}
.stars {
  display: flex;
  gap: 6px;
  margin-top: 4px;
}
.stars svg {
  width: 30px;
  height: 30px;
  fill: #7cc4f0;
  opacity: 0;
  animation: star-pop 0.4s cubic-bezier(0.3, 1.6, 0.5, 1) forwards;
}
@keyframes star-pop {
  0% {
    opacity: 0;
    transform: translateY(10px) scale(0.3);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes card-in {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}
@keyframes card-out {
  to {
    opacity: 0;
    transform: translateY(-8px);
  }
}

/* ── Numbers floating up under the clock ── */
.floats {
  position: absolute;
  top: 76px;
  /* Left of 지금 할 일 on the desktop, so what it says stays readable. */
  right: 264px;
  display: grid;
  justify-items: end;
  gap: 6px;
}
.float {
  margin: 0;
  padding: 5px 12px;
  border-radius: 999px;
  background: #111418;
  font-size: 14px;
  font-weight: 700;
  animation: float-up 1.8s ease-out forwards;
}
.float.up {
  color: #7cc4f0;
}
.float.down {
  color: #ff9b9b;
}
@keyframes float-up {
  0% {
    opacity: 0;
    transform: translateY(12px);
  }
  15%,
  70% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-18px);
  }
}

/* ── Promotion: the badge turns over to the new rank ── */
.promotion {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(14, 18, 23, 0.35);
  animation: veil 3.6s ease forwards;
  perspective: 900px;
}
@keyframes veil {
  0%,
  88% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
.badge {
  position: relative;
  width: 220px;
  height: 300px;
  transform-style: preserve-3d;
  animation: flip 0.9s ease-in-out 0.8s forwards;
}
@keyframes flip {
  to {
    transform: rotateY(180deg);
  }
}
.face {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: auto 1fr auto auto;
  justify-items: center;
  padding: 22px 18px;
  border-radius: 14px;
  background: #fff;
  border-top: 28px solid #111418;
  box-shadow: 0 20px 44px rgba(14, 18, 23, 0.4);
  backface-visibility: hidden;
}
.back {
  transform: rotateY(180deg);
  border-top-color: #7cc4f0;
}
.company {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.3em;
  color: #111418;
}
.name {
  align-self: end;
  font-size: 20px;
  font-weight: 700;
}
.rank {
  margin-top: 6px;
  padding: 4px 14px;
  border-radius: 999px;
  background: #e4f2fb;
  font-weight: 700;
}
.stamp {
  position: absolute;
  top: 50px;
  right: 18px;
  padding: 2px 8px;
  border: 2px solid #2b7bb9;
  border-radius: 4px;
  color: #2b7bb9;
  font-weight: 800;
  transform: rotate(12deg);
}

/* Reduced motion: colors only, nothing moves. */
@media (prefers-reduced-motion: reduce) {
  .edge {
    animation: none;
  }
  .paper-rain {
    display: none;
  }
  .stars svg,
  .float,
  .done-card {
    animation: fade 0.3s forwards;
  }
  .badge {
    animation: none;
    transform: rotateY(180deg);
  }
}
@keyframes fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
