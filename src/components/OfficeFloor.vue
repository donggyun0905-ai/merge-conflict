<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { timeOfDay } from '../data/reactions'
import { blackLead, bossLooks, staffLooks } from '../data/looks'
import type { Look, Mark } from '../data/looks'
import { blackIslands, islands as headIslands, mySeatName, mySeatX } from '../data/officeLife'
import type { FloorPerson } from '../data/officeLife'
import { rankById } from '../data/ranks'
import { staffById } from '../data/staff'
import {
  floorContext,
  floorKind,
  floorNow,
  passesOn,
  pendingSeatMove,
  seatSeen,
  stateLabel,
  talkTo,
} from '../game/officeLife'
import type { FloorState, Whereabouts } from '../game/officeLife'
import { prefersReducedMotion } from '../game/scene'
import { store } from '../game/store'
import { hellMiniUrl } from '../game/hellArt'
import HellFigure from './scene/HellFigure.vue'
import PersonFigure from './scene/PersonFigure.vue'

/**
 * The development floor seen from my desk (OFFICE_LIFE.md 2-1 ~ 2-3): the back wall with the
 * meeting room, the pantry and 마도진's door, the teams' desks, and my desk in front.
 *
 * People are where `whereIs` says. When that changes they walk along the aisle in front of the
 * desks (two at a time at most; when time jumps, the rest are simply there). People from other
 * floors cross now and then. Click someone at their desk, or crossing, for a word (7-2).
 */
defineEmits<{ back: [] }>()

/** The head office's floor, or the subsidiary's (7-4: same layout, other people, blinds down, lights on late). */
const black = floorKind() === 'black'
const islands = black ? blackIslands : headIslands

const ctx = computed(() => floorContext())
const now = computed(() => floorNow(store.career.day, store.clock, ctx.value))

/** Someone who can be on the floor: the people with a desk here, and those passing by. */
type Walkable = FloorPerson | 'cto' | 'taesik' | 'bora' | 'eunbi'
const lookOf = (id: Walkable): { look: Look; mark?: Mark } => {
  if (id !== 'angel') return { look: staffLooks[id] }
  const lead = blackLead()
  return lead ? { look: lead, mark: lead.mark } : { look: bossLooks.angel, mark: bossLooks.angel.mark }
}
const nameOf = (id: Walkable | 'devil') => staffById[id].name

/** The tag over a seat: what the state says, or its note (외근, 주간회의 …). */
const tagOf = (w: Whereabouts) =>
  w.state === 'away' || w.state === 'meeting' ? (w.note ?? stateLabel[w.state]) : stateLabel[w.state]

const seats = computed(() =>
  islands.flatMap((isl) => isl.seats.map((s) => ({ ...s, island: isl.id, where: now.value[s.person] }))),
)
type Seat = (typeof seats.value)[number]
const devilIn = computed(() => now.value.devil.state === 'seat')

// ── Walking ──

/** The places someone can be drawn at; `out` is past the lifts on the right. */
type Spot = 'seat' | 'meeting' | 'pantry' | 'out'
const spotOf = (s: FloorState): Spot =>
  s === 'seat' || s === 'incident' ? 'seat' : s === 'meeting' ? 'meeting' : s === 'pantry' ? 'pantry' : 'out'
const seatX = Object.fromEntries(islands.flatMap((i) => i.seats.map((s) => [s.person, s.x]))) as Record<
  FloorPerson,
  number
>
const EDGE_LEFT = -70
const EDGE_RIGHT = 1270
const spotX = (p: FloorPerson, spot: Spot) =>
  spot === 'seat' ? seatX[p] : spot === 'meeting' ? 240 : spot === 'pantry' ? 610 : EDGE_RIGHT

/** Where each person is drawn now: a spot, or `walk` while on the way. */
const shown = reactive({} as Record<FloorPerson, Spot | 'walk'>)
for (const s of seats.value) shown[s.person] = spotOf(s.where.state)

interface Walker {
  key: string
  id: Walkable
  from: number
  to: number
  x: number
  started: number
  ms: number
  /** A colleague on their way to this spot (passers-by just cross). */
  then?: Spot
}
const walkers = ref<Walker[]>([])
/** People whose spot changed, waiting for their turn to walk. */
const queue: FloorPerson[] = []
const reduced = prefersReducedMotion()
const AT_ONCE = 2
const WAITING_MAX = 4
/** Aisle speed, in drawing units per millisecond. */
const SPEED = 0.3

const inMeeting = computed(() => seats.value.filter((s) => shown[s.person] === 'meeting'))
/** Spots around the meeting table and in the pantry door (more people than spots just crowd in). */
const meetingX = (i: number, n: number) => 90 + ((i + 0.5) * 300) / Math.max(n, 1)
const pantryX = (i: number, n: number) => 610 + (i - (n - 1) / 2) * 46
const inPantry = computed(() => seats.value.filter((s) => shown[s.person] === 'pantry'))

let raf = 0
function startWalk(id: Walkable, from: number, to: number, then?: Spot) {
  const started = performance.now()
  const ms = Math.max(1200, Math.abs(to - from) / SPEED)
  walkers.value.push({ key: `${id}-${started}`, id, from, to, x: from, started, ms, then })
  if (!raf) raf = requestAnimationFrame(step)
}

function step(t: number) {
  raf = 0
  const done: Walker[] = []
  for (const w of walkers.value) {
    const k = Math.min(1, Math.max(0, (t - w.started) / w.ms))
    w.x = w.from + (w.to - w.from) * k
    if (k >= 1) done.push(w)
  }
  if (done.length) {
    walkers.value = walkers.value.filter((w) => !done.includes(w))
    for (const w of done) if (w.then) shown[w.id as FloorPerson] = w.then
    settle()
  }
  if (walkers.value.length) raf = requestAnimationFrame(step)
}

/** Send whoever is not where they should be on their way (two at a time). */
function settle() {
  for (const s of seats.value) {
    const target = spotOf(s.where.state)
    if (shown[s.person] === target || shown[s.person] === 'walk' || queue.includes(s.person)) continue
    if (reduced) shown[s.person] = target
    else queue.push(s.person)
  }
  // Time jumped (a skip, a long scene): the ones at the back of the line are already there.
  while (queue.length > WAITING_MAX) {
    const p = queue.pop()!
    shown[p] = spotOf(now.value[p].state)
  }
  while (queue.length && walkers.value.filter((w) => w.then).length < AT_ONCE) {
    const p = queue.shift()!
    const from = shown[p]
    const to = spotOf(now.value[p].state)
    if (from === 'walk' || from === to) continue
    shown[p] = 'walk'
    startWalk(p, spotX(p, from), spotX(p, to), to)
  }
}
watch(now, settle)

// People from other floors cross when their minute comes (not after a jump of more than a few minutes).
watch(
  () => store.clock,
  (clock, before) => {
    if (reduced || before === undefined || clock <= before || clock - before > 5) return
    for (const pass of passesOn(store.career.day, ctx.value.event, ctx.value.kind))
      if (pass.at > before && pass.at <= clock)
        startWalk(
          pass.id as Walkable,
          pass.dir === 'right' ? EDGE_LEFT : EDGE_RIGHT,
          pass.dir === 'right' ? EDGE_RIGHT : EDGE_LEFT,
        )
  },
)

// ── A word ──

const bubble = ref<{ id: Walkable; text: string; gained: number; x: number; y: number; walker?: string } | null>(null)
let bubbleTimer: ReturnType<typeof setTimeout> | undefined

const canTalk = (s: Seat) => shown[s.person] === 'seat' && (s.where.state === 'seat' || s.where.state === 'incident')

function talkAtDesk(s: Seat) {
  if (!canTalk(s)) return
  const state = s.where.state === 'incident' ? 'incident' : 'seat'
  show(s.person, talkTo(s.person, state), s.x, state === 'incident' ? 292 : 348)
}

function talkPassing(w: Walker) {
  if (w.then) return // a colleague on the way somewhere: not now
  show(w.id, talkTo(w.id, 'passing'), w.x, 470, w.key)
}

function show(id: Walkable, t: { text: string; gained: number }, x: number, y: number, walker?: string) {
  bubble.value = { id, ...t, x, y, walker }
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => (bubble.value = null), 4000)
}

/** The bubble follows someone crossing; it stays inside the picture. */
const bubbleBox = computed(() => {
  const b = bubble.value
  if (!b) return null
  const x = b.walker ? (walkers.value.find((w) => w.key === b.walker)?.x ?? b.x) : b.x
  const width = Math.min(520, Math.max(160, b.text.length * 14 + 36))
  const height = b.gained ? 62 : 44
  const left = Math.min(1190 - width, Math.max(10, x - width / 2))
  return { left, width, height, top: b.y - height - 14, x: Math.min(left + width - 24, Math.max(left + 24, x)) }
})

// ── My desk: where it is for my rank, and the move after a promotion (shown once) ──

const move = pendingSeatMove()
const myX = ref(mySeatX[move?.from ?? store.career.rank] ?? mySeatX.intern!)
const myTarget = mySeatX[store.career.rank] ?? mySeatX.intern!
const seatLabel = `${rankById[store.career.rank].name}석 · ${mySeatName[store.career.rank] ?? ''}`
/** The move, in words, for the note at the top. */
const moveText = move ? `자리를 옮겼어요: ${mySeatName[move.from] ?? ''} → ${mySeatName[move.to] ?? ''}` : ''
let slideRaf = 0
let slideTimer: ReturnType<typeof setTimeout> | undefined
if (move) {
  // Slide the desk over after a moment (no slide with reduced motion).
  const startX = myX.value
  const begin = () => {
    if (reduced) return (myX.value = myTarget)
    const t0 = performance.now()
    const slide = (t: number) => {
      const k = Math.min(1, (t - t0) / 1600)
      myX.value = startX + (myTarget - startX) * (1 - (1 - k) ** 3)
      if (k < 1) slideRaf = requestAnimationFrame(slide)
    }
    slideRaf = requestAnimationFrame(slide)
  }
  slideTimer = setTimeout(begin, 900)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(slideRaf)
  clearTimeout(bubbleTimer)
  clearTimeout(slideTimer)
  if (move) seatSeen()
})

const skies = {
  dawn: ['#1d2b45', '#55688a'],
  morning: ['#a9dbf7', '#e9f6fe'],
  day: ['#8fcdf0', '#dff1fd'],
  evening: ['#f3a86b', '#fbe3c2'],
  night: ['#0e1a2b', '#24365a'],
} as const
const tod = computed(() => timeOfDay(store.clock))
/** Outside the subsidiary's blinds the sky is always some red. */
const hellSky = ['#3a0710', '#c22339'] as const
const sky = computed(() => (black ? hellSky : skies[tod.value]))
const dark = computed(() => tod.value === 'night' || tod.value === 'dawn')
/** At the subsidiary the lights stay on: the windows go dark, the floor does not. */
const dim = computed(() => dark.value && !black)
const city = [60, 150, 230, 330, 420, 520, 610, 700, 790, 880, 980, 1070].map((x, i) => ({
  x,
  w: 50 + ((i * 37) % 40),
  h: 30 + ((i * 53) % 46),
}))
/** On a phone the floor is wider than the screen: start at its middle. */
const floor = ref<HTMLElement>()
onMounted(() => {
  const el = floor.value
  if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
})
</script>

<template>
  <div ref="floor" class="floor">
    <svg
      class="office-art"
      viewBox="0 0 1200 720"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      :aria-label="black ? '헬티부스 층' : '개발 층'"
    >
      <defs>
        <linearGradient id="floorSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" :stop-color="sky[0]" />
          <stop offset="1" :stop-color="sky[1]" />
        </linearGradient>
      </defs>

      <!-- Back wall and windows -->
      <rect width="1200" height="330" :fill="black ? '#d5dbe0' : '#eef6fc'" />
      <rect x="40" y="30" width="1120" height="96" rx="6" fill="#121417" />
      <rect x="48" y="38" width="1104" height="80" fill="url(#floorSky)" />
      <g :fill="dark ? '#2a3a4e' : '#b6d6ec'">
        <rect v-for="b in city" :key="b.x" :x="b.x" :y="118 - b.h" :width="b.w" :height="b.h" />
      </g>
      <!-- The subsidiary: blinds two thirds down, all day -->
      <g v-if="black" fill="#9aa5ae">
        <rect v-for="i in 10" :key="'bl' + i" x="48" :y="32 + i * 6" width="1104" height="4" />
      </g>
      <g fill="#121417">
        <rect v-for="i in 7" :key="i" :x="40 + i * 140" y="30" width="6" height="96" />
      </g>
      <!-- 창가: the side window by the lead's seat (blinds down at the subsidiary) -->
      <g>
        <rect x="0" y="336" width="30" height="384" fill="#121417" />
        <rect x="4" y="342" width="22" height="378" fill="url(#floorSky)" />
        <g v-if="black" fill="#9aa5ae">
          <rect v-for="i in 40" :key="'sb' + i" x="4" :y="336 + i * 6" width="22" height="4" />
        </g>
      </g>

      <!-- Meeting room: glass wall, a table, whoever is in a meeting -->
      <g class="room">
        <title>회의실{{ inMeeting.length ? ` · ${inMeeting.map((s) => nameOf(s.person)).join(', ')}` : '' }}</title>
        <rect x="60" y="150" width="360" height="180" fill="#dff1fd" />
        <svg
          v-for="(s, i) in inMeeting"
          :key="'m-' + s.person"
          :x="meetingX(i, inMeeting.length) - 26"
          y="226"
          width="52"
          height="120"
          viewBox="0 0 100 230"
          overflow="visible"
        >
          <HellFigure v-if="hellMiniUrl(s.person)" :id="s.person" />
          <PersonFigure v-else v-bind="lookOf(s.person)" facing="right" />
        </svg>
        <rect x="80" y="292" width="320" height="16" rx="8" fill="#5a6672" />
        <rect x="80" y="308" width="320" height="22" fill="#dff1fd" />
        <rect x="60" y="150" width="360" height="180" fill="#ffffff" opacity="0.28" />
        <rect x="60" y="150" width="360" height="180" fill="none" stroke="#121417" stroke-width="5" />
        <path d="M180 150v180M300 150v180" stroke="#121417" stroke-width="3" />
        <rect x="310" y="160" width="100" height="22" rx="4" fill="#121417" />
        <text x="360" y="176" text-anchor="middle" class="plate">회의실</text>
      </g>

      <!-- Pantry door: the coffee machine inside, whoever is having a break -->
      <g class="room">
        <title>탕비실{{ inPantry.length ? ` · ${inPantry.map((s) => nameOf(s.person)).join(', ')}` : '' }}</title>
        <rect x="520" y="170" width="180" height="160" fill="#cfe3f1" />
        <rect x="540" y="236" width="140" height="44" fill="#e2eef8" stroke="#5a6672" stroke-width="2" />
        <rect x="560" y="206" width="34" height="30" rx="3" fill="#121417" />
        <rect x="570" y="214" width="14" height="6" fill="#8fcdf0" />
        <circle cx="650" cy="226" r="9" fill="#ffffff" stroke="#5a6672" stroke-width="2" />
        <svg
          v-for="(s, i) in inPantry"
          :key="'p-' + s.person"
          :x="pantryX(i, inPantry.length) - 30"
          y="212"
          width="60"
          height="138"
          viewBox="0 0 100 230"
          overflow="visible"
        >
          <HellFigure v-if="hellMiniUrl(s.person)" :id="s.person" :facing="i % 2 ? 'left' : 'right'" />
          <PersonFigure v-else v-bind="lookOf(s.person)" :facing="i % 2 ? 'left' : 'right'" />
        </svg>
        <rect x="520" y="170" width="180" height="160" fill="none" stroke="#121417" stroke-width="5" />
        <rect x="560" y="146" width="100" height="22" rx="4" fill="#121417" />
        <text x="610" y="162" text-anchor="middle" class="plate">탕비실</text>
      </g>

      <!-- The subsidiary's quota poster -->
      <g v-if="black" class="room">
        <title>목표 200% 포스터</title>
        <rect x="748" y="168" width="140" height="120" fill="#f7f9fb" stroke="#121417" stroke-width="3" />
        <text x="818" y="196" text-anchor="middle" class="poster">목표 200%</text>
        <path d="M766 216 L800 236 L830 228 L868 270" fill="none" stroke="#5a6672" stroke-width="4" />
        <text x="818" y="282" text-anchor="middle" class="poster-sub">퇴근은 일이 끝나면</text>
      </g>

      <!-- 마도진's door: the light is on when he is in -->
      <g class="room">
        <title>실장실 · {{ nameOf('devil') }} {{ devilIn ? '(재실)' : '(부재)' }}</title>
        <rect x="930" y="170" width="120" height="160" fill="#121417" />
        <rect x="940" y="180" width="100" height="150" fill="#2a3038" />
        <circle cx="1024" cy="256" r="5" fill="#8fcdf0" />
        <rect x="950" y="196" width="80" height="20" rx="3" fill="#f7f9fb" />
        <text x="990" y="211" text-anchor="middle" class="plate dark">실장실</text>
        <circle cx="1068" cy="186" r="8" :fill="devilIn ? '#8fcdf0' : '#5a6672'" stroke="#121417" stroke-width="2" />
      </g>

      <!-- Floor -->
      <rect y="330" width="1200" height="390" fill="#e2eef8" />
      <rect y="326" width="1200" height="6" fill="#c9dcea" />
      <rect y="580" width="1200" height="140" fill="#d3e4f0" />
      <path d="M0 606H1200" stroke="#ffffff" stroke-width="3" stroke-dasharray="24 18" />

      <!-- Teams' desks: people behind their monitors, facing me -->
      <g v-for="isl in islands" :key="isl.id">
        <g
          v-for="s in seats.filter((x) => x.island === isl.id)"
          :key="s.person"
          class="seat"
          :class="{ talk: canTalk(s) }"
          :role="canTalk(s) ? 'button' : undefined"
          :tabindex="canTalk(s) ? 0 : undefined"
          :aria-label="canTalk(s) ? `${nameOf(s.person)}에게 말 걸기` : undefined"
          @click="talkAtDesk(s)"
          @keydown.enter="talkAtDesk(s)"
        >
          <title>{{ nameOf(s.person) }} · {{ canTalk(s) ? '말 걸기' : tagOf(s.where) }}</title>
          <!-- An empty chair when they are not there -->
          <rect v-if="shown[s.person] !== 'seat'" :x="s.x - 24" y="414" width="48" height="62" rx="10" fill="#2a3038" />
          <svg
            v-if="shown[s.person] === 'seat'"
            :x="s.x - 36"
            :y="s.where.state === 'incident' ? 328 : 356"
            width="72"
            height="166"
            viewBox="0 0 100 230"
            overflow="visible"
          >
            <HellFigure v-if="hellMiniUrl(s.person)" :id="s.person" :alarmed="s.where.state === 'incident'" />
            <PersonFigure v-else v-bind="lookOf(s.person)" :gesture="s.where.state === 'incident' ? 'point' : 'none'" />
          </svg>
        </g>
        <!-- The island: monitors (backs to me), the desk top and its front -->
        <g v-for="s in seats.filter((x) => x.island === isl.id)" :key="'mon-' + s.person" pointer-events="none">
          <rect class="monitor" :x="s.x - 32" y="420" width="64" height="44" rx="4" fill="#121417" />
          <rect :x="s.x - 6" y="462" width="12" height="10" fill="#121417" />
          <circle
            :cx="s.x + 24"
            cy="456"
            r="3"
            :fill="s.where.state === 'seat' || s.where.state === 'incident' ? '#8fcdf0' : '#5a6672'"
          />
        </g>
        <!-- Desks nobody sits at (the subsidiary): monitor off, the last person's box -->
        <g v-for="x in isl.empty ?? []" :key="'empty-' + x" pointer-events="none">
          <rect :x="x - 24" y="414" width="48" height="62" rx="10" fill="#2a3038" />
          <rect class="monitor" :x="x - 32" y="420" width="64" height="44" rx="4" fill="#121417" />
          <rect :x="x - 6" y="462" width="12" height="10" fill="#121417" />
          <rect :x="x - 26" y="440" width="52" height="30" fill="#b7a58a" stroke="#5a6672" stroke-width="2" />
          <text :x="x" y="460" text-anchor="middle" class="box">전임자 짐</text>
        </g>
        <rect :x="isl.from" y="470" :width="isl.to - isl.from" height="12" rx="3" fill="#121417" />
        <rect
          :x="isl.from + 8"
          y="482"
          :width="isl.to - isl.from - 16"
          height="62"
          fill="#f7f9fb"
          stroke="#121417"
          stroke-width="3"
        />
        <g
          v-for="s in seats.filter((x) => x.island === isl.id)"
          :key="'name-' + s.person"
          :class="{ 'name-talk': canTalk(s) }"
          @click="talkAtDesk(s)"
        >
          <rect :x="s.x - 34" y="496" width="68" height="22" rx="4" fill="#e4f2fb" />
          <text :x="s.x" y="512" text-anchor="middle" class="name">{{ nameOf(s.person) }}</text>
          <g v-if="s.where.state !== 'seat'">
            <rect
              :x="s.x - 40"
              :y="s.where.state === 'incident' ? 300 : 372"
              width="80"
              height="22"
              rx="11"
              fill="#121417"
            />
            <text :x="s.x" :y="s.where.state === 'incident' ? 315 : 387" text-anchor="middle" class="tag">
              {{ tagOf(s.where) }}
            </text>
          </g>
        </g>
        <text :x="(isl.from + isl.to) / 2" y="570" text-anchor="middle" class="team">{{ isl.label }}</text>
      </g>

      <!-- People on the way, in the aisle in front of the desks -->
      <svg
        v-for="w in walkers"
        :key="w.key"
        class="walker"
        :class="{ talk: !w.then }"
        :x="w.x - 36"
        y="484"
        width="72"
        height="166"
        viewBox="0 0 100 230"
        overflow="visible"
        @click="talkPassing(w)"
      >
        <title>{{ nameOf(w.id) }}{{ w.then ? '' : ' · 말 걸기' }}</title>
        <HellFigure v-if="hellMiniUrl(w.id)" :id="w.id" walking :facing="w.to > w.from ? 'right' : 'left'" />
        <PersonFigure v-else v-bind="lookOf(w.id)" walking :facing="w.to > w.from ? 'right' : 'left'" />
      </svg>

      <!-- Where my desk was before the promotion -->
      <g v-if="move" pointer-events="none">
        <rect
          :x="(mySeatX[move.from] ?? 600) - 180"
          y="664"
          width="360"
          height="56"
          fill="none"
          stroke="#5a6672"
          stroke-width="2"
          stroke-dasharray="8 6"
        />
        <text :x="mySeatX[move.from] ?? 600" y="700" text-anchor="middle" class="was">예전 자리</text>
      </g>

      <!-- My desk, in front, where my rank sits (click to go back) -->
      <g class="mine" :transform="`translate(${myX - 600} 0)`" @click="$emit('back')">
        <title>내 자리로 · {{ seatLabel }}</title>
        <rect x="420" y="664" width="360" height="16" rx="4" fill="#121417" />
        <rect x="560" y="628" width="80" height="40" rx="6" fill="#2a3038" />
        <rect x="420" y="680" width="360" height="40" fill="#c2d9ea" />
        <rect x="530" y="688" width="140" height="22" rx="4" fill="#121417" />
        <text x="600" y="704" text-anchor="middle" class="plate">{{ seatLabel }}</text>
      </g>

      <!-- Night: the floor gets darker (not at the subsidiary, where the lights stay on) -->
      <rect v-if="dim" width="1200" height="720" fill="#0e1a2b" opacity="0.22" pointer-events="none" />

      <!-- After a promotion: the move -->
      <g v-if="move" pointer-events="none">
        <rect x="380" y="40" width="440" height="40" rx="20" fill="#121417" />
        <text x="600" y="66" text-anchor="middle" class="moved">{{ moveText }}</text>
      </g>
      <!-- What they said -->
      <g v-if="bubble && bubbleBox" class="bubble" pointer-events="none">
        <rect
          :x="bubbleBox.left"
          :y="bubbleBox.top"
          :width="bubbleBox.width"
          :height="bubbleBox.height"
          rx="12"
          fill="#ffffff"
          stroke="#121417"
          stroke-width="2"
        />
        <path
          :d="`M${bubbleBox.x - 8} ${bubbleBox.top + bubbleBox.height - 1} l8 12 l8 -12 z`"
          fill="#ffffff"
          stroke="#121417"
          stroke-width="2"
          stroke-linejoin="round"
        />
        <rect :x="bubbleBox.x - 7" :y="bubbleBox.top + bubbleBox.height - 3" width="14" height="4" fill="#ffffff" />
        <text :x="bubbleBox.left + 18" :y="bubbleBox.top + 28" class="said">
          <tspan class="who">{{ nameOf(bubble.id) }}</tspan>
          {{ bubble.text }}
        </text>
        <text v-if="bubble.gained" :x="bubbleBox.left + 18" :y="bubbleBox.top + 50" class="gain">
          호감도 +{{ bubble.gained }}
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.floor {
  position: absolute;
  inset: 0;
  background: #eef6fc;
}
svg {
  width: 100%;
  height: 100%;
  display: block;
}
/* A screen taller than wide (a phone) shows a third of the floor: push it sideways to see the rest. */
@media (max-aspect-ratio: 1/1) {
  .floor {
    overflow-x: auto;
  }
  .office-art {
    width: auto;
    aspect-ratio: 5 / 3;
  }
}
.plate {
  font-size: 13px;
  font-weight: 700;
  fill: #ffffff;
}
.plate.dark {
  fill: #121417;
}
.name {
  font-size: 13px;
  font-weight: 700;
  fill: #121417;
}
.tag {
  font-size: 12px;
  font-weight: 700;
  fill: #ffffff;
}
.poster {
  font-size: 18px;
  font-weight: 800;
  fill: #121417;
}
.poster-sub {
  font-size: 11px;
  fill: #5a6672;
}
.box {
  font-size: 10px;
  font-weight: 700;
  fill: #121417;
}
.was {
  font-size: 13px;
  fill: #5a6672;
}
.moved {
  font-size: 15px;
  font-weight: 700;
  fill: #ffffff;
}
.team {
  font-size: 14px;
  font-weight: 700;
  fill: #5a6672;
}
.mine {
  cursor: pointer;
}
.talk,
.name-talk,
.walker.talk {
  cursor: pointer;
}
.talk:focus {
  outline: none;
}
.said {
  font-size: 15px;
  fill: #121417;
}
.who {
  font-weight: 800;
}
.gain {
  font-size: 12px;
  font-weight: 700;
  fill: #2f8fd0;
}
.mine:hover,
.room:hover,
.talk:hover,
.talk:focus-visible {
  filter: drop-shadow(0 0 8px rgba(143, 205, 240, 0.95));
}
</style>

<!-- 지옥회사: the floor in black and blood red. Colour by colour, not with one filter, so that its people keep their own. -->
<style>
html.hell .floor {
  background: #6e1d2d;
}
html.hell .floor .office-art {
  filter: none;
}
html.hell .floor .office-art [fill='#121417'] {
  fill: #1c060c;
}
html.hell .floor .office-art [fill='#2a3038'] {
  fill: #3a0f1a;
}
html.hell .floor .office-art [fill='#5a6672'] {
  fill: #8e2a3e;
}
html.hell .floor .office-art [fill='#8fcdf0'] {
  fill: #ff5468;
}
html.hell .floor .office-art [fill='#9aa5ae'] {
  fill: #4a1420;
}
html.hell .floor .office-art [fill='#d5dbe0'] {
  fill: #6e1d2d;
}
html.hell .floor .office-art [fill='#e2eef8'] {
  fill: #81283a;
}
html.hell .floor .office-art [fill='#c9dcea'] {
  fill: #5a1624;
}
html.hell .floor .office-art [fill='#d3e4f0'] {
  fill: #702030;
}
html.hell .floor .office-art [fill='#dff1fd'] {
  fill: #98384b;
}
html.hell .floor .office-art [fill='#cfe3f1'] {
  fill: #98384b;
}
html.hell .floor .office-art [fill='#f7f9fb'] {
  fill: #c4667a;
}
html.hell .floor .office-art [fill='#e4f2fb'] {
  fill: #f3ccd3;
}
html.hell .floor .office-art [fill='#c2d9ea'] {
  fill: #7c2435;
}
html.hell .floor .office-art [fill='#b7a58a'] {
  fill: #c4667a;
}
html.hell .floor .office-art [fill='#b6d6ec'] {
  fill: #7a1c2c;
}
html.hell .floor .office-art [fill='#2a3a4e'] {
  fill: #3a0a14;
}
html.hell .floor .office-art [stroke='#121417'] {
  stroke: #1c060c;
}
html.hell .floor .office-art [stroke='#5a6672'] {
  stroke: #8e2a3e;
}
html.hell .floor .office-art [stroke='#ffffff'] {
  stroke: #b0485c;
}
html.hell .floor .monitor {
  stroke: #8e2a3e;
  stroke-width: 2;
}
html.hell .floor :is(.team, .was) {
  fill: #f3ccd3;
}
html.hell .floor .poster-sub {
  fill: #3a0f1a;
}
html.hell .floor .gain {
  fill: #d3123f;
}
html.hell .floor :is(.mine, .room, .talk):hover,
html.hell .floor .talk:focus-visible {
  filter: drop-shadow(0 0 8px rgba(255, 84, 104, 0.9));
}
</style>
