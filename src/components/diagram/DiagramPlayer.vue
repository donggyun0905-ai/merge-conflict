<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { diagramById } from '../../data/diagrams'
import { CODE_LINE, CODE_PAD, chartLayout, edgeEnds, frameAt, rectOf, centre, toneOf } from '../../data/diagrams/frame'
import type { DNode } from '../../data/diagrams/types'
import { prefersReducedMotion } from '../../game/scene'
import RichText from '../RichText.vue'

/**
 * A moving diagram in the wiki (8-13): the first step's picture and a play button.
 * Steps change by 재생 (one every few seconds), 이전 · 다음, the dots, or ← → keys.
 */
const props = defineProps<{ id: string; caption?: string }>()

const STEP_MS = 2800
const TOKEN_MS = 1300

const def = computed(() => diagramById[props.id] ?? null)
const index = ref(0)
const playing = ref(false)
const reduced = prefersReducedMotion()
const marker = `dg-arrow-${useId()}`

const frame = computed(() => (def.value ? frameAt(def.value, index.value) : null))
const all = computed(() => new Map((frame.value?.nodes ?? []).map((n) => [n.id, n])))
const last = computed(() => (def.value ? def.value.steps.length - 1 : 0))

let timer: ReturnType<typeof setTimeout> | null = null
function stopTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}
function schedule() {
  stopTimer()
  if (!playing.value) return
  timer = setTimeout(() => {
    if (index.value >= last.value) playing.value = false
    else {
      index.value++
      schedule()
    }
  }, STEP_MS)
}
function play() {
  if (index.value >= last.value) index.value = 0
  playing.value = true
  schedule()
}
function pause() {
  playing.value = false
  stopTimer()
}
function go(i: number) {
  pause()
  index.value = Math.max(0, Math.min(i, last.value))
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') go(index.value + 1)
  else if (e.key === 'ArrowLeft') go(index.value - 1)
  else return
  e.preventDefault()
}
watch(
  () => props.id,
  () => go(0),
)

// ---- Dots running along the token path ----
const tokenT = ref(1)
let raf = 0
watch(
  () => [props.id, index.value] as const,
  () => {
    cancelAnimationFrame(raf)
    if (!frame.value?.token || reduced) {
      tokenT.value = 1
      return
    }
    const start = performance.now()
    const tick = (now: number) => {
      tokenT.value = Math.min(1, (now - start) / TOKEN_MS)
      if (tokenT.value < 1) raf = requestAnimationFrame(tick)
    }
    tokenT.value = 0
    raf = requestAnimationFrame(tick)
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  stopTimer()
  cancelAnimationFrame(raf)
})

const tokens = computed(() => {
  const t = frame.value?.token
  if (!t) return []
  const pts = t.along.flatMap((id) => {
    const n = all.value.get(id)
    const r = n && rectOf(n, all.value)
    return r ? [centre(r)] : []
  })
  if (pts.length < 2) return []
  const segs = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y))
  const total = segs.reduce((a, b) => a + b, 0)
  const count = t.count ?? 1
  const at = (u: number) => {
    let d = Math.max(0, Math.min(1, u)) * total
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i]! || i === segs.length - 1) {
        const k = segs[i]! ? Math.min(1, d / segs[i]!) : 1
        return { x: pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * k, y: pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * k }
      }
      d -= segs[i]!
    }
    return pts.at(-1)!
  }
  // Several dots leave one after another and all arrive by the end.
  const gap = count > 1 ? 0.5 / (count - 1) : 0
  return Array.from({ length: count }, (_, j) => {
    const u = gap ? (tokenT.value - j * gap) / (1 - (count - 1) * gap) : tokenT.value
    return { ...at(u), show: u > 0 && tokenT.value < 1 }
  })
})
const tokenLabel = computed(() => {
  const t = frame.value?.token
  if (!t?.label || !tokens.value[0]?.show) return null
  return { text: t.label, ...tokens.value[0]! }
})

// ---- Drawing helpers ----
const cls = (n: DNode) => ({
  glow: frame.value?.glow.has(n.id),
  dim: frame.value?.dim.has(n.id),
  [`t-${toneOf(n)}`]: true,
})
const at = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` })
const lit = (id: string, line: number) => frame.value?.lines.get(id)?.has(line) ?? false
const rect = (n: DNode) => rectOf(n, all.value)
const ends = (n: DNode) => (n.kind === 'edge' ? edgeEnds(n, all.value) : null)
</script>

<template>
  <figure v-if="def && frame" class="diagram" :class="{ still: reduced }" tabindex="0" @keydown="onKey">
    <svg :viewBox="`0 0 ${def.width} ${def.height}`" role="img" :aria-label="`${def.title}: ${frame.step.say}`">
      <defs>
        <marker :id="marker" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" class="arrow" />
        </marker>
      </defs>
      <g>
        <template v-for="n in frame.nodes" :key="n.id">
          <g v-if="n.kind === 'edge'" class="edge" :class="cls(n)">
            <template v-if="ends(n)">
              <line
                :x1="ends(n)!.from.x"
                :y1="ends(n)!.from.y"
                :x2="ends(n)!.to.x"
                :y2="ends(n)!.to.y"
                :class="{ dashed: n.dashed }"
                :marker-end="`url(#${marker})`"
              />
              <text
                v-if="n.label"
                class="edge-label"
                :x="(ends(n)!.from.x + ends(n)!.to.x) / 2"
                :y="(ends(n)!.from.y + ends(n)!.to.y) / 2 - 6"
              >
                {{ n.label }}
              </text>
            </template>
          </g>
          <g v-else-if="n.kind === 'box'" class="box move" :class="cls(n)" :style="at(n.x, n.y)">
            <rect :width="n.w" :height="n.h" rx="8" />
            <text :x="n.w / 2" :y="n.top ? 18 : n.h / 2 + 4" :class="{ top: n.top }">{{ n.label }}</text>
          </g>
          <g v-else-if="n.kind === 'commit'" class="commit move" :class="cls(n)" :style="at(n.x, n.y)">
            <circle r="11" />
            <text v-if="n.label" y="28">{{ n.label }}</text>
          </g>
          <g
            v-else-if="n.kind === 'ref' && rect(n)"
            class="ref move"
            :class="[cls(n), { head: n.head }]"
            :style="at(rect(n)!.x, rect(n)!.y)"
          >
            <rect :width="rect(n)!.w" :height="rect(n)!.h" rx="4" />
            <text :x="rect(n)!.w / 2" y="12.5">{{ n.label }}</text>
          </g>
          <g v-else-if="n.kind === 'code'" class="code move" :class="cls(n)" :style="at(n.x, n.y)">
            <rect :width="rect(n)!.w" :height="rect(n)!.h" rx="8" />
            <template v-for="(l, j) in n.lines" :key="j">
              <rect
                v-if="lit(n.id, j + 1)"
                class="lit"
                x="2"
                :y="CODE_PAD + j * CODE_LINE - 1"
                :width="rect(n)!.w - 4"
                :height="CODE_LINE"
              />
              <text class="no" :x="CODE_PAD + 8" :y="CODE_PAD + j * CODE_LINE + 12">{{ j + 1 }}</text>
              <text class="src" :x="CODE_PAD + 22" :y="CODE_PAD + j * CODE_LINE + 12">
                {{ l }}
              </text>
            </template>
          </g>
          <g v-else-if="n.kind === 'bar'" class="bar move" :class="cls(n)" :style="at(n.x, n.y)">
            <text class="bar-label" y="-5">{{ n.label }}</text>
            <rect class="track" :width="n.w" height="16" rx="4" />
            <rect
              class="fill"
              :width="n.w"
              height="16"
              rx="4"
              :style="{ transform: `scaleX(${Math.min(1, n.value / n.max)})` }"
            />
            <text class="bar-value" :x="n.w + 6" y="12.5">{{ n.value.toLocaleString() }}</text>
          </g>
          <g v-else-if="n.kind === 'chart'" class="chart move" :class="cls(n)" :style="at(n.x, n.y)">
            <rect class="frame" :width="n.w" :height="n.h" rx="8" />
            <text class="chart-title" x="10" y="17">{{ n.title }}</text>
            <template v-for="(l, j) in chartLayout(n).lines" :key="`l${j}`">
              <line
                class="ref-line"
                :class="`r-${l.tone ?? 'dark'}`"
                :x1="chartLayout(n).plot.x"
                :x2="chartLayout(n).plot.x + chartLayout(n).plot.w"
                :y1="l.y"
                :y2="l.y"
              />
              <text
                class="ref-label"
                :class="`r-${l.tone ?? 'dark'}`"
                :x="chartLayout(n).plot.x + chartLayout(n).plot.w + 6"
                :y="l.y + 4"
              >
                {{ l.label }}
              </text>
            </template>
            <template v-if="chartLayout(n).split">
              <line
                class="split"
                :x1="chartLayout(n).split!.x"
                :x2="chartLayout(n).split!.x"
                :y1="chartLayout(n).plot.y - 4"
                :y2="chartLayout(n).plot.y + chartLayout(n).plot.h"
              />
              <text class="split-label" :x="chartLayout(n).split!.x + 5" :y="chartLayout(n).plot.y + 6">
                {{ chartLayout(n).split!.label }}
              </text>
            </template>
            <template v-if="n.type === 'line'">
              <polyline
                class="series"
                :points="
                  chartLayout(n)
                    .points.map((p) => `${p.x},${p.y}`)
                    .join(' ')
                "
              />
              <circle
                v-for="(p, j) in chartLayout(n).points"
                :key="`p${j}`"
                class="pt"
                :class="{ marked: p.marked }"
                :cx="p.x"
                :cy="p.y"
                :r="p.marked ? 4.5 : 3"
              />
            </template>
            <template v-else>
              <rect
                v-for="(p, j) in chartLayout(n).points"
                :key="`c${j}`"
                class="col"
                :class="{ marked: p.marked }"
                :x="p.x - chartLayout(n).column / 2"
                :y="Math.min(p.y, chartLayout(n).base)"
                :width="chartLayout(n).column"
                :height="Math.abs(chartLayout(n).base - p.y)"
                rx="3"
              />
            </template>
            <template v-for="(p, j) in chartLayout(n).points" :key="`t${j}`">
              <text
                v-if="chartLayout(n).showValues"
                class="pt-value"
                :class="{ marked: p.marked }"
                :x="p.x"
                :y="p.y - 6"
              >
                {{ p.value.toLocaleString() }}
              </text>
              <text v-if="p.label" class="pt-label" :x="p.x" :y="n.h - 5">{{ p.label }}</text>
            </template>
          </g>
        </template>
      </g>
      <g v-for="(t, j) in tokens" v-show="t.show" :key="`tok-${index}-${j}`" class="token">
        <circle :cx="t.x" :cy="t.y" r="6" />
      </g>
      <text v-if="tokenLabel" class="token-label" :x="tokenLabel.x" :y="tokenLabel.y - 10">{{ tokenLabel.text }}</text>
    </svg>

    <p v-if="frame.step.cmd" class="cmd"><span>$</span> {{ frame.step.cmd }}</p>
    <p class="say" aria-live="polite"><RichText :text="frame.step.say" /></p>

    <div class="controls">
      <button type="button" :disabled="index === 0" @click="go(0)">처음부터</button>
      <button type="button" :disabled="index === 0" @click="go(index - 1)">이전</button>
      <button v-if="playing" type="button" class="main" @click="pause">일시정지</button>
      <button v-else type="button" class="main" @click="play">{{ index >= last ? '다시 재생' : '재생' }}</button>
      <button type="button" :disabled="index >= last" @click="go(index + 1)">다음</button>
      <span class="dots" role="group" aria-label="단계">
        <button
          v-for="(_, j) in def.steps"
          :key="j"
          type="button"
          class="dot"
          :class="{ on: j === index }"
          :aria-label="`${j + 1}단계`"
          :aria-current="j === index ? 'step' : undefined"
          @click="go(j)"
        />
      </span>
      <span class="count">{{ index + 1 }} / {{ def.steps.length }}</span>
    </div>
    <figcaption>
      <b>{{ def.title }}</b><template v-if="caption"> · <RichText :text="caption" /></template>
    </figcaption>
  </figure>
</template>

<style scoped>
.diagram {
  margin: 14px 0;
  padding: 12px 12px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  outline: none;
}
.diagram:focus-visible {
  box-shadow: 0 0 0 2px var(--sky-strong);
}
svg {
  display: block;
  width: 100%;
  max-width: 640px;
  height: auto;
  margin: 0 auto;
  font-family: inherit;
}
text {
  font-size: 12px;
  text-anchor: middle;
  fill: var(--text);
}
.move {
  transition:
    transform 0.6s ease,
    opacity 0.4s ease;
}
.dim {
  opacity: 0.3;
}

/* Boxes and commits by tone */
.box rect,
.commit circle,
.code > rect:first-child {
  fill: var(--surface);
  stroke: var(--line);
  stroke-width: 1.5;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}
.t-sky rect,
.t-sky circle {
  fill: var(--sky-soft);
  stroke: var(--sky-strong);
}
.t-dark rect,
.t-dark circle {
  fill: var(--accent);
  stroke: var(--accent);
}
.t-dark text {
  fill: #fff;
}
.commit.t-dark text {
  fill: var(--text);
}
.t-muted rect,
.t-muted circle {
  fill: var(--surface-2);
  stroke: var(--line);
}
.t-muted text {
  fill: var(--faint);
}
.t-warn rect,
.t-warn circle {
  fill: var(--warn-soft);
  stroke: var(--warn);
}
.box text.top {
  font-weight: 600;
  fill: var(--muted);
}
.commit circle {
  fill: var(--sky);
  stroke: var(--sky-strong);
}
.commit.t-dark circle {
  fill: var(--accent);
}
.commit text {
  font-variant-ligatures: none;
  font-size: 11px;
  fill: var(--muted);
  font-family: var(--mono);
  /* A white halo so lines passing behind a label do not cut through it. */
  paint-order: stroke;
  stroke: var(--surface);
  stroke-width: 4px;
  stroke-linejoin: round;
}

.ref rect {
  fill: var(--surface);
  stroke: var(--sky-strong);
  stroke-width: 1.2;
}
.ref text {
  font-size: 11px;
  fill: var(--sky-strong);
  font-weight: 600;
}
.ref.head rect {
  fill: var(--accent);
  stroke: var(--accent);
}
.ref.head text {
  fill: #fff;
}

.edge line {
  stroke: var(--faint);
  stroke-width: 1.6;
}
.edge line.dashed {
  stroke-dasharray: 5 4;
}
.edge.glow line {
  stroke: var(--sky-strong);
  stroke-width: 2.4;
}
.arrow {
  fill: var(--faint);
}
.edge-label {
  font-size: 11px;
  fill: var(--muted);
  paint-order: stroke;
  stroke: var(--surface);
  stroke-width: 4px;
  stroke-linejoin: round;
}

.code > rect:first-child {
  fill: var(--surface-2);
}

/* Charts: a panel frame, reference lines labelled at the right, points or columns. */
.chart .frame {
  fill: var(--surface);
  stroke: var(--line);
  stroke-width: 1.5;
}
.chart.glow .frame {
  stroke: var(--sky-strong);
}
.chart-title {
  text-anchor: start;
  font-weight: 600;
  font-size: 11.5px;
  fill: var(--muted);
}
.ref-line {
  stroke-width: 1.2;
  stroke-dasharray: 5 4;
}
.ref-label {
  text-anchor: start;
  font-size: 10.5px;
}
.r-dark {
  stroke: var(--accent);
  fill: var(--accent);
}
.r-sky {
  stroke: var(--sky-strong);
  fill: var(--sky-strong);
}
.r-warn {
  stroke: var(--warn);
  fill: var(--warn);
}
.r-muted {
  stroke: var(--faint);
  fill: var(--muted);
}
text.ref-label {
  stroke: none;
}
.split {
  stroke: var(--accent);
  stroke-width: 1.4;
  stroke-dasharray: 3 3;
}
.split-label {
  text-anchor: start;
  font-size: 10.5px;
  font-weight: 700;
  fill: var(--accent);
}
.series {
  fill: none;
  stroke: var(--sky-strong);
  stroke-width: 2;
  stroke-linejoin: round;
}
.pt {
  fill: var(--surface);
  stroke: var(--sky-strong);
  stroke-width: 1.6;
  transition: r 0.3s ease;
}
.pt.marked {
  fill: var(--warn);
  stroke: var(--warn);
}
.col {
  fill: var(--sky);
  transition:
    height 0.5s ease,
    y 0.5s ease;
}
.col.marked {
  fill: var(--warn);
}
.pt-value {
  font-size: 10.5px;
  fill: var(--text);
}
.pt-value.marked {
  fill: var(--warn);
  font-weight: 700;
}
.pt-label {
  font-size: 10px;
  fill: var(--muted);
}
.code .lit {
  fill: var(--sky-soft);
  stroke: var(--sky-strong);
  stroke-width: 1;
}
.code text {
  font-family: var(--mono);
  /* No ligatures: >= must look like what you type, not ≥. */
  font-variant-ligatures: none;
  white-space: pre;
  text-anchor: start;
}
.code .no {
  fill: var(--faint);
  text-anchor: end;
  font-size: 11px;
}

.bar text {
  text-anchor: start;
  font-size: 11px;
}
.bar-label {
  fill: var(--muted);
}
.bar .track {
  fill: var(--surface-2);
}
.bar .fill {
  fill: var(--sky-strong);
  transform-box: fill-box;
  transform-origin: left center;
  transition: transform 0.9s ease;
}
.bar-value {
  font-family: var(--mono);
  fill: var(--text);
}

.token circle {
  fill: var(--sky-strong);
  stroke: #fff;
  stroke-width: 2;
}
.token-label {
  font-size: 11px;
  font-weight: 600;
  fill: var(--sky-strong);
}

.diagram .glow > rect,
.diagram .glow > circle {
  stroke: var(--sky-strong);
  stroke-width: 3;
}
.diagram .bar.glow > .fill {
  stroke: none;
}

/*
 * New things fade in. (Not TransitionGroup: its own move animation clears the inline
 * transform that places each node, so moved nodes would jump to the corner.)
 */
.edge,
.box,
.commit,
.ref,
.code,
.bar {
  animation: dg-in 0.4s ease backwards;
}
@keyframes dg-in {
  from {
    opacity: 0;
  }
}
.still .move,
.still .bar .fill {
  transition: none;
}
.still .edge,
.still .box,
.still .commit,
.still .ref,
.still .code,
.still .bar {
  animation: none;
}

.cmd {
  margin: 10px 0 0;
  font-variant-ligatures: none;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--term-bg);
  color: #e6edf3;
  font-family: var(--mono);
  font-size: 13px;
  white-space: pre-wrap;
}
.cmd span {
  color: var(--sky);
}
.say {
  min-height: 2.6em;
  margin: 8px 0 6px;
  font-size: 14px;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.controls > button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 13px;
  cursor: pointer;
}
.controls > button:disabled {
  color: var(--faint);
  cursor: default;
}
.controls > button.main {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.dots {
  display: inline-flex;
  gap: 4px;
  margin-left: 4px;
}
.dot {
  width: 9px;
  height: 9px;
  padding: 0;
  border: 1px solid var(--sky-strong);
  border-radius: 50%;
  background: var(--surface);
  cursor: pointer;
}
.dot.on {
  background: var(--sky-strong);
}
.count {
  margin-left: auto;
  color: var(--faint);
  font-size: 12px;
}
figcaption {
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
}
</style>
