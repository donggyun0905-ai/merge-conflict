<script setup lang="ts">
import { computed } from 'vue'
import RichText from './RichText.vue'
import { fx } from '../game/fx'
import { store } from '../game/store'
import { calmScreen } from '../game/typeFx'

/**
 * Screen effects (game/fx.ts) drawn over everything, never in the way of a click: the red edge
 * of an emergency, stars and paper for finished work, numbers floating up, the promotion card.
 */

const stars = computed(() => fx.items.filter((i) => i.kind === 'stars'))
const steps = computed(() => fx.items.filter((i) => i.kind === 'step'))
const floats = computed(() => fx.items.filter((i) => i.kind === 'float'))
const promotions = computed(() => fx.items.filter((i) => i.kind === 'promotion'))
const playerName = computed(() => store.profile.name ?? '다티부스 개발자')

/** Paper pieces: spread across the top, each with its own fall, turn and color. */
const COLORS = ['var(--sky)', 'var(--accent)', '#ffffff', 'var(--sky-strong)']
const paper = Array.from({ length: 44 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 9) * 0.07}s`,
  duration: `${1.5 + ((i * 7) % 5) * 0.12}s`,
  turn: `${((i * 53) % 900) - 450}deg`,
  drift: `${((i * 29) % 160) - 80}px`,
  color: COLORS[i % COLORS.length],
}))
</script>

<template>
  <div class="fx" :class="{ calm: calmScreen() }" aria-hidden="true">
    <div v-if="store.incident" class="edge" />

    <TransitionGroup name="step">
      <div v-for="s in steps" :key="s.id" class="step" :class="{ low: store.incident || store.boss.id }">
        <span class="tick">
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <div class="step-text">
          <p class="kicker">단계 완료 · {{ s.done }}/{{ s.total }}</p>
          <p class="step-label"><RichText :text="s.label" /></p>
          <div class="bar">
            <i :style="{ '--from': (s.done - 1) / s.total, '--to': s.done / s.total }" />
          </div>
          <p class="next">다음 · <RichText :text="s.next" /></p>
        </div>
      </div>
    </TransitionGroup>

    <TransitionGroup name="done">
      <div v-for="s in stars" :key="s.id" class="done">
        <div class="flash" />
        <div class="ring" />
        <div class="ring late" />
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
              '--drift': p.drift,
            }"
          />
        </div>
        <div class="done-card">
          <p class="big">{{ s.kicker }}</p>
          <p class="title">{{ s.title }}</p>
          <div class="stars">
            <svg v-for="n in s.count" :key="n" viewBox="0 0 24 24" :style="{ animationDelay: `${0.15 + n * 0.18}s` }">
              <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
            </svg>
          </div>
          <p v-if="s.note" class="note">{{ s.note }}</p>
        </div>
      </div>
    </TransitionGroup>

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

/* ── A finished step: a tick drawn in, the bar filling up, what comes next ── */
.step {
  position: absolute;
  /* Over the window's title bar, so the line being typed stays in view (lower under an emergency's or a boss's bar). */
  top: 10px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 16px;
  width: min(460px, 80vw);
  margin-left: calc(min(460px, 80vw) / -2);
  padding: 14px 20px 14px 16px;
  border-radius: 16px;
  background: var(--accent);
  color: #fff;
  box-shadow:
    0 0 0 2px var(--sky),
    0 16px 36px rgba(14, 18, 23, 0.35);
  animation: step-in 0.42s cubic-bezier(0.2, 1.5, 0.4, 1);
}
.tick {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--sky);
}
.tick::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 3px solid var(--sky);
  border-radius: 50%;
  animation: ripple 0.8s ease-out 0.15s both;
}
.tick svg {
  width: 28px;
  height: 28px;
  fill: none;
  stroke: #111418;
  stroke-width: 3.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 24;
  animation: draw 0.35s ease-out 0.15s both;
}
.step.low {
  top: 84px;
}
@keyframes draw {
  from {
    stroke-dashoffset: 24;
  }
}
@keyframes ripple {
  to {
    transform: scale(2.1);
    opacity: 0;
  }
}
.step-text {
  flex: 1;
  min-width: 0;
}
.step-text p {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Marked words are coloured for a light background elsewhere: here everything reads in white. */
.step-text :deep(*) {
  background: none;
  color: inherit;
}
.step-text :deep(code) {
  color: var(--sky);
}
.step-label {
  font-size: 15px;
  font-weight: 700;
}
.next {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}
.bar {
  height: 6px;
  margin: 7px 0 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--sky);
  transform-origin: left;
  transform: scaleX(var(--to));
  animation: fill 0.6s ease-out 0.25s both;
}
@keyframes fill {
  from {
    transform: scaleX(var(--from));
  }
}
@keyframes step-in {
  from {
    opacity: 0;
    transform: translateY(-26px) scale(0.92);
  }
}
.step-leave-active {
  transition:
    opacity 0.25s,
    transform 0.25s;
}
.step-leave-to {
  opacity: 0;
  transform: translateY(-16px);
}

/* ── Finished work: the screen lights up, rings spread, the card lands, paper falls ── */
.done {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(14, 18, 23, 0.34);
  animation: fade 0.25s;
}
.done-leave-active {
  transition: opacity 0.35s;
}
.done-leave-to {
  opacity: 0;
}
.flash {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle, #fff, var(--sky) 45%, transparent 75%);
  opacity: 0;
  animation: flash 0.6s ease-out;
}
@keyframes flash {
  0% {
    opacity: 0.75;
  }
  100% {
    opacity: 0;
  }
}
.ring {
  position: absolute;
  width: 220px;
  height: 220px;
  border: 10px solid var(--sky);
  border-radius: 50%;
  opacity: 0;
  animation: spread 0.9s ease-out 0.1s;
}
.ring.late {
  animation-delay: 0.32s;
  border-width: 5px;
}
@keyframes spread {
  0% {
    opacity: 0.9;
    transform: scale(0.4);
  }
  100% {
    opacity: 0;
    transform: scale(5);
  }
}
.paper-rain {
  position: absolute;
  inset: 0;
}
.paper-rain i {
  position: absolute;
  top: -16px;
  width: 10px;
  height: 17px;
  border-radius: 2px;
  opacity: 0;
  animation: fall linear forwards;
}
@keyframes fall {
  0% {
    opacity: 1;
    transform: translate(0, 0) rotate(0);
  }
  75% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--drift), 96vh) rotate(var(--turn));
  }
}
.done-card {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 8px;
  max-width: 84vw;
  padding: 30px 56px 26px;
  border-radius: 22px;
  background: var(--accent);
  color: #fff;
  text-align: center;
  box-shadow:
    0 0 0 3px var(--sky),
    0 26px 70px rgba(14, 18, 23, 0.5);
  animation: land 0.5s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}
@keyframes land {
  from {
    opacity: 0;
    transform: scale(1.7);
  }
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--sky);
  font-weight: 700;
}
.big {
  margin: 0;
  color: var(--sky);
  font-size: 38px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
}
.title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}
.note {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.75);
}
.stars {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}
.stars svg {
  width: 46px;
  height: 46px;
  fill: var(--sky);
  opacity: 0;
  animation: star-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) forwards;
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

/* Reduced motion (or the setting off): colors only, nothing moves. */
.calm .edge,
.calm .tick svg,
.calm .tick::after,
.calm .bar i {
  animation: none;
}
.calm .tick::after,
.calm .paper-rain,
.calm .flash,
.calm .ring {
  display: none;
}
.calm .stars svg,
.calm .float,
.calm .step,
.calm .done-card {
  animation: fade 0.3s forwards;
}
.calm .badge {
  animation: none;
  transform: rotateY(180deg);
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
