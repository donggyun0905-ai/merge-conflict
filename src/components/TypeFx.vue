<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  COMBO_FROM,
  COMBO_GAP,
  calmScreen,
  caretPoint,
  comboMark,
  comboStep,
  fxSettings,
  isCodeField,
  nextCombo,
  sparkCount,
  sweeps,
} from '../game/typeFx'
import type { SweepKind } from '../game/typeFx'

/**
 * Typing effects (game/typeFx.ts) on one canvas over the game, never in the way of a click.
 * It draws only while something is moving; an idle screen costs nothing.
 */

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
}
interface Light {
  x: number
  y: number
  w: number
  h: number
  age: number
  kind: SweepKind
}

const canvas = ref<HTMLCanvasElement>()
let sparks: Spark[] = []
let lights: Light[] = []
let frame = 0
let before = 0

/** The game's own colours: sky blue, and crimson in the hell company (style.css). */
let sky = '#8fcdf0'
let strong = '#2f8fd0'
function readColors() {
  const css = getComputedStyle(document.documentElement)
  sky = css.getPropertyValue('--sky').trim() || sky
  strong = css.getPropertyValue('--sky-strong').trim() || strong
}

function start() {
  if (frame) return
  readColors()
  const c = canvas.value
  if (!c) return
  const r = Math.min(2, window.devicePixelRatio || 1)
  if (c.width !== Math.round(innerWidth * r) || c.height !== Math.round(innerHeight * r)) {
    c.width = Math.round(innerWidth * r)
    c.height = Math.round(innerHeight * r)
  }
  before = performance.now()
  frame = requestAnimationFrame(draw)
}

const LIGHT_S = 0.45
function draw(now: number) {
  const c = canvas.value
  const g = c?.getContext('2d')
  frame = 0
  if (!c || !g) return
  const dt = Math.min(0.05, (now - before) / 1000)
  before = now
  const r = c.width / innerWidth
  g.setTransform(r, 0, 0, r, 0, 0)
  g.clearRect(0, 0, innerWidth, innerHeight)
  for (const s of sparks) {
    s.life -= dt
    s.vy += 520 * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    if (s.life <= 0) continue
    g.globalAlpha = Math.min(1, (s.life / s.max) * 1.4)
    g.fillStyle = s.color
    g.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
  }
  sparks = sparks.filter((s) => s.life > 0)
  for (const l of lights) {
    l.age += dt
    const p = Math.min(1, l.age / LIGHT_S)
    const x = l.x + l.w * p
    const band = g.createLinearGradient(x - 180, 0, x, 0)
    band.addColorStop(0, 'transparent')
    band.addColorStop(1, l.kind === 'bad' ? '#e5776b' : sky)
    g.save()
    g.beginPath()
    g.rect(l.x, l.y, l.w, l.h)
    g.clip()
    g.globalAlpha = (l.kind === 'run' ? 0.16 : 0.34) * (1 - p * 0.6)
    g.fillStyle = band
    g.fillRect(x - 180, l.y, 180, l.h)
    g.globalAlpha = (l.kind === 'run' ? 0.35 : 0.9) * (1 - p)
    g.strokeStyle = l.kind === 'bad' ? '#e5776b' : sky
    g.lineWidth = 4
    g.strokeRect(l.x, l.y, l.w, l.h)
    g.restore()
  }
  lights = lights.filter((l) => l.age < LIGHT_S)
  g.globalAlpha = 1
  if (sparks.length || lights.length) frame = requestAnimationFrame(draw)
}

const combo = ref({ n: 0, at: 0 })
const showing = ref(false)
/** Where the count sits: the top right corner of the field being typed in. */
const place = ref({ x: 0, y: 0 })
const jump = ref(0)
let hide: ReturnType<typeof setTimeout> | undefined
const comboLevel = computed(() => comboStep(combo.value.n))

function typed(el: HTMLElement, enter: boolean) {
  if (fxSettings.typing === 'off' || calmScreen()) return
  combo.value = nextCombo(combo.value, performance.now())
  if (fxSettings.typing === 'full') {
    const box = (el.closest('.frame') ?? el).getBoundingClientRect()
    place.value = { x: innerWidth - box.right + 22, y: box.top + 12 }
    showing.value = combo.value.n >= COMBO_FROM && box.height >= 90
    if (comboMark(combo.value.n)) jump.value++
    clearTimeout(hide)
    hide = setTimeout(() => (showing.value = false), COMBO_GAP)
  }
  const at = caretPoint(el)
  if (!at) return
  readColors()
  const dark = !!el.closest('.xterm')
  const n = sparkCount(fxSettings.typing, combo.value.n, enter)
  for (let i = 0; i < n; i++) {
    const max = 0.28 + Math.random() * 0.3
    sparks.push({
      x: at.x,
      y: at.y,
      vx: (Math.random() - 0.65) * 230,
      vy: -50 - Math.random() * 170,
      life: max,
      max,
      size: 2 + Math.random() * 2.2,
      color: dark ? (i % 3 ? sky : '#ffffff') : i % 3 ? strong : '#111418',
    })
  }
  if (sparks.length > 240) sparks = sparks.slice(-240)
  start()
}

let enterAt = 0
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.isComposing) enterAt = performance.now()
}
/** After the letter is on the screen, so the sparks start where the cursor now is. */
const onInput = (e: Event) => {
  const el = e.target
  if (!e.isTrusted || !isCodeField(el)) return
  // In the terminal only Hangul comes this way (the rest is counted from the key, below).
  if (el.closest('.xterm') && !/Composition/.test((e as InputEvent).inputType)) return
  const enter = performance.now() - enterAt < 60
  requestAnimationFrame(() => requestAnimationFrame(() => typed(el, enter)))
}
/** The terminal swallows most keys before they become input: count them from the key itself. */
const onTermKey = (e: KeyboardEvent) => {
  onKey(e)
  if (!(e.target as HTMLElement)?.closest?.('.xterm')) return
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.keyCode === 229) return
  if (e.key.length !== 1) return
  const el = e.target as HTMLElement
  requestAnimationFrame(() => requestAnimationFrame(() => typed(el, false)))
}

watch(
  () => sweeps.list.length,
  () => {
    for (const { el, kind } of sweeps.list.splice(0)) {
      const b = el.getBoundingClientRect()
      if (!b.width || calmScreen()) continue
      lights.push({ x: b.left, y: b.top, w: b.width, h: b.height, age: 0, kind })
      if (kind === 'bad' && fxSettings.typing === 'full')
        el.animate?.(
          [0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          { duration: 220 },
        )
    }
    if (lights.length) start()
  },
)

onMounted(() => {
  window.addEventListener('keydown', onTermKey, true)
  window.addEventListener('input', onInput, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onTermKey, true)
  window.removeEventListener('input', onInput, true)
  cancelAnimationFrame(frame)
  clearTimeout(hide)
})
</script>

<template>
  <div class="type-fx" aria-hidden="true">
    <canvas ref="canvas" />
    <Transition name="combo">
      <p
        v-if="showing"
        :key="jump"
        class="combo"
        :class="`l${comboLevel}`"
        :style="{ right: `${place.x}px`, top: `${place.y}px` }"
      >
        <strong>{{ combo.n }}</strong> 연속 입력
      </p>
    </Transition>
  </div>
</template>

<style scoped>
.type-fx {
  position: absolute;
  inset: 0;
  z-index: 79;
  pointer-events: none;
  overflow: hidden;
}
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.combo {
  position: absolute;
  margin: 0;
  padding: 3px 12px;
  border-radius: 999px;
  background: rgba(17, 20, 24, 0.82);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  animation: combo-jump 0.26s ease-out;
}
.combo strong {
  color: var(--sky);
  font-family: var(--mono);
  font-size: 16px;
}
.combo.l1 strong {
  font-size: 19px;
}
.combo.l2 strong {
  font-size: 22px;
}
.combo.l3 {
  box-shadow: 0 0 18px var(--sky);
}
.combo.l3 strong {
  font-size: 25px;
}
@keyframes combo-jump {
  40% {
    transform: scale(1.22);
  }
}
.combo-leave-active {
  position: absolute;
  transition: opacity 0.3s;
}
.combo-leave-to {
  opacity: 0;
}
</style>
