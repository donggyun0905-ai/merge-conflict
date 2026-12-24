<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import LogoMark from './LogoMark.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { store } from '../game/store'
import { atPantry, coffeeBreak, goLunch, goPantry, lunchCompany, lunchOpen, pantryOpen } from '../game/breaks'
import type { CoworkerId } from '../data/bond'
import { menuIds } from '../data/cutscenes/daily'
import { attendMeeting, meetingOpen } from '../game/meeting'
import type { MenuId } from '../data/cutscenes/daily'
import { staffById } from '../data/staff'
import { balance } from '../config/balance'
import { won } from '../game/wallet'
import StatusChips from './StatusChips.vue'
import ThoughtBubble from './ThoughtBubble.vue'
import { officeReactions, timeOfDay } from '../data/reactions'
import { react, sceneState } from '../game/reactions'
import { playerLook } from '../game/look'
import { shade } from '../data/looks'
import { openReference } from '../game/reference'
import { refBookById } from '../data/reference'
import type { RefBookId } from '../data/reference'
import { dateLabel } from '../data/calendar'
import { season, today } from '../game/calendar'
import { founderTitleLine, onFounder } from '../game/founder'
import { onBlack } from '../game/black'
import { blackOfficeReactions, workEndText } from '../data/blackOffice'
import OfficeFloor from './OfficeFloor.vue'
import { floorOpen, lookedUp, pendingSeatMove } from '../game/officeLife'
import { stage } from '../game/scene'
import DeskDecor from './desk/DeskDecor.vue'
import DeskPanel from './desk/DeskPanel.vue'

const props = defineProps<{ visible: boolean; unread: number; rank: string; day: number }>()
/** The subsidiary on the 블랙기업 path: same desk, a much worse office. */
const black = computed(() => onBlack())
const emit = defineEmits<{ enter: [] }>()
/** The floor view (7-1): the head office's floor, or the subsidiary's (7-4); the founder works alone. */
const floorShown = computed(() => !onFounder())
watch(floorShown, (shown) => {
  if (!shown) floorOpen.value = false
})
watch(floorOpen, (open) => {
  if (open) lookedUp()
})

const scene = ref<HTMLDivElement>()
const monitor = ref<SVGGElement>()
const zoomed = ref(false)
const animate = ref(true)
const origin = ref('50% 50%')

/**
 * After a promotion the floor opens once by itself to show the new seat (OFFICE_LIFE.md 2-1):
 * when the player is back at the desk and the promotion scene (and anything else queued) is over.
 */
const seatMove = computed(() => (floorShown.value ? pendingSeatMove() : null))
const seatReady = computed(
  () =>
    props.visible &&
    !zoomed.value &&
    !floorOpen.value &&
    !stage.scene &&
    !store.discipline.queue.length &&
    !!seatMove.value,
)
watch(seatReady, (ready) => {
  if (ready)
    setTimeout(() => {
      if (seatReady.value) floorOpen.value = true
    }, 900)
})

const clockText = computed(() => {
  const h = Math.floor(store.clock / 60)
  const m = store.clock % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
})
const hourAngle = computed(() => ((Math.floor(store.clock / 60) % 12) + (store.clock % 60) / 60) * 30)
const minuteAngle = computed(() => (store.clock % 60) * 6)

const coffeeNote = ref('')
let coffeeTimer: ReturnType<typeof setTimeout> | undefined
function showNote(text: string) {
  coffeeNote.value = text
  clearTimeout(coffeeTimer)
  coffeeTimer = setTimeout(() => (coffeeNote.value = ''), 2600)
}
function coffeeRun() {
  lunchPanel.value = false
  showNote(coffeeBreak().text)
}

// ── 점심 · 탕비실 (8-3) ──
const lunchPanel = ref(false)
const lunchMenu = ref<MenuId>('gukbap')
const lunchWith = ref<CoworkerId[]>([])
/** Read again each time the panel opens (people come and go). */
const lunchPeople = ref<CoworkerId[]>([])
const canLunch = computed(() => (void store.clock, void store.breaks?.lunch, lunchOpen()))
const canPantry = computed(() => (void store.clock, void store.breaks?.pantry, pantryOpen()))
const pantryNow = computed(() => (void store.clock, canPantry.value ? atPantry().length : 0))
watch(canLunch, (open) => {
  if (!open) lunchPanel.value = false
})
function openLunch() {
  lunchPeople.value = lunchCompany()
  lunchWith.value = []
  lunchPanel.value = !lunchPanel.value
}
function toggleWith(id: CoworkerId) {
  const i = lunchWith.value.indexOf(id)
  if (i >= 0) lunchWith.value.splice(i, 1)
  else if (lunchWith.value.length < balance.lunch.maxCompany) lunchWith.value.push(id)
}
function lunchGo() {
  const r = goLunch(lunchMenu.value, lunchWith.value)
  if (r.ok) lunchPanel.value = false
  showNote(r.text)
}
function pantryRun() {
  lunchPanel.value = false
  showNote(goPantry().text)
}
const canMeet = computed(() => (void store.clock, void store.floor?.meeting, meetingOpen()))
function meetingRun() {
  lunchPanel.value = false
  if (attendMeeting()) showNote('주간회의 · 이번 주 일정을 노트에 적었어요')
}
const lunchMenus = menuIds.map((id) => ({ id, ...balance.lunch.menus[id] }))

// ── 책상 꾸미기 (8-5) ──
const deskPanel = ref(false)
function openDesk() {
  lunchPanel.value = false
  deskPanel.value = true
}
watch(zoomed, (z) => z && (deskPanel.value = false))

function aimAtMonitor() {
  if (!scene.value || !monitor.value) return
  const s = scene.value.getBoundingClientRect()
  const m = monitor.value.getBoundingClientRect()
  origin.value = `${m.left + m.width / 2 - s.left}px ${m.top + m.height / 2 - s.top}px`
}

function sitDown() {
  if (zoomed.value || floorOpen.value) return
  aimAtMonitor()
  animate.value = true
  zoomed.value = true
  setTimeout(() => emit('enter'), 650)
}

// Coming back from the computer: start zoomed in, then pull the camera back.
watch(
  () => props.visible,
  async (visible) => {
    floorOpen.value = false
    if (!visible) return
    // origin still points at the monitor from when we sat down
    animate.value = false
    zoomed.value = true
    await nextTick()
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        animate.value = true
        zoomed.value = false
      }),
    )
  },
)

// ── Things to poke ──
const poked = ref('')
const sceneWidth = ref(1200)
let pokeTimer: ReturnType<typeof setTimeout> | undefined
function poke(id: string, e: MouseEvent, anim = id) {
  if (zoomed.value) return
  if (id === 'lamp') sceneState.officeLamp = !sceneState.officeLamp
  if (id === 'poster') sceneState.posterTilt = sceneState.posterTilt ? 0 : 4
  if (id === 'drawer') sceneState.drawerOpen = !sceneState.drawerOpen
  sceneWidth.value = scene.value?.clientWidth ?? 1200
  poked.value = ''
  requestAnimationFrame(() => (poked.value = anim))
  clearTimeout(pokeTimer)
  pokeTimer = setTimeout(() => (poked.value = ''), 700)
  if (id === 'lamp') {
    react(
      'office',
      'lamp',
      {
        lamp: () => [sceneState.officeLamp ? '딸깍. 스탠드를 켰다.' : '딸깍. 스탠드를 껐다. 모니터가 더 밝아 보인다.'],
      },
      e,
      scene.value,
    )
  } else
    react('office', id, black.value ? { ...officeReactions, ...blackOfficeReactions } : officeReactions, e, scene.value)
}

/** A reference book: it slides out a little, then opens. */
function openBook(id: RefBookId, i: number) {
  if (zoomed.value) return
  poked.value = ''
  requestAnimationFrame(() => (poked.value = `book${i}`))
  setTimeout(() => openReference(id), 260)
}

// ── The sky follows the game clock ──
const skies = {
  dawn: ['#1d2b45', '#55688a'],
  morning: ['#a9dbf7', '#e9f6fe'],
  day: ['#8fcdf0', '#dff1fd'],
  evening: ['#f3a86b', '#fbe3c2'],
  night: ['#0e1a2b', '#24365a'],
} as const
const tod = computed(() => timeOfDay(store.clock))
const sky = computed(() => skies[tod.value])
const dark = computed(() => tod.value === 'night' || tod.value === 'dawn')
const lit = computed(() => tod.value !== 'morning' && tod.value !== 'day')
/** Sun (day) or moon (night) moves across the window over the day. */
const sunX = computed(() => 180 + Math.min(1, Math.max(0, (store.clock - 7 * 60) / (13 * 60))) * 380)

/** Every spine is a reference book (it opens on click). */
const books: { x: number; h: number; c: string; ref?: RefBookId; label?: string; ink?: string }[] = [
  { x: 788, h: 70, c: '#121417', ref: 'linux', label: 'Linux', ink: '#8fcdf0' },
  { x: 808, h: 60, c: '#8fcdf0', ref: 'sql', label: 'SQL', ink: '#121417' },
  { x: 828, h: 76, c: '#2f8fd0', ref: 'git', label: 'Git', ink: '#ffffff' },
  { x: 848, h: 56, c: '#ffffff', ref: 'python', label: 'Py', ink: '#121417' },
  { x: 868, h: 68, c: '#121417', ref: 'redis', label: 'Redis', ink: '#ffffff' },
  { x: 888, h: 72, c: '#8fcdf0', ref: 'mongo', label: 'Mongo', ink: '#121417' },
  { x: 908, h: 64, c: '#2f8fd0', ref: 'kafka', label: 'Kafka', ink: '#121417' },
  { x: 928, h: 74, c: '#ffffff', ref: 'duck', label: '분석', ink: '#2f8fd0' },
  { x: 948, h: 66, c: '#121417', ref: 'pipeline', label: 'ETL', ink: '#8fcdf0' },
  { x: 968, h: 58, c: '#8fcdf0', ref: 'docs', label: '문서', ink: '#121417' },
  { x: 988, h: 70, c: '#2f8fd0', ref: 'infra', label: '인프라', ink: '#ffffff' },
]
// ── The season outside the window: blossoms, leaves or snow (fixed spots, no motion) ──
const blossoms = [
  [178, 102, 5],
  [196, 98, 4],
  [212, 104, 5],
  [228, 97, 4],
  [242, 94, 5],
  [186, 112, 3],
  [220, 112, 3],
  [300, 180, 2.5],
  [350, 240, 2.5],
  [430, 200, 2.5],
  [520, 150, 2.5],
]
const leaves = [
  [200, 130, 20],
  [260, 200, -30],
  [330, 160, 45],
  [400, 230, -10],
  [470, 140, 60],
  [530, 210, -40],
  [560, 120, 15],
]
const snow = Array.from({ length: 26 }, (_, i) => [170 + ((i * 61) % 400), 92 + ((i * 37) % 250), 1.6 + (i % 3) * 0.6])
const buildings = [
  [162, 300, 40],
  [204, 270, 36],
  [242, 310, 44],
  [288, 255, 30],
  [320, 290, 46],
  [376, 262, 38],
  [416, 300, 34],
  [452, 240, 42],
  [496, 286, 36],
  [534, 268, 44],
]
</script>

<template>
  <div ref="scene" class="office">
    <div class="camera" :class="{ zoomed, animate }" :style="{ transformOrigin: origin }">
      <svg
        class="scene office-art"
        viewBox="0 0 1200 720"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        :aria-label="black ? '헬티부스 사무실' : '다티부스 사무실'"
      >
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" :stop-color="sky[0]" />
            <stop offset="1" :stop-color="sky[1]" />
          </linearGradient>
          <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#d6efff" />
            <stop offset="1" stop-color="#8fcdf0" />
          </linearGradient>
          <linearGradient id="lampLight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff7d6" stop-opacity="0.7" />
            <stop offset="1" stop-color="#fff7d6" stop-opacity="0" />
          </linearGradient>
        </defs>

        <!-- Room -->
        <rect width="1200" height="540" :fill="black ? '#c9cfd4' : '#eef6fc'" />
        <rect y="430" width="1200" height="110" :fill="black ? '#b9c0c6' : '#e2eef8'" />
        <rect y="536" width="1200" height="6" :fill="black ? '#8e979f' : '#c9dcea'" />
        <rect y="540" width="1200" height="180" :fill="black ? '#a3abb2' : '#d3e4f0'" />
        <ellipse cx="640" cy="676" rx="300" ry="38" :fill="black ? '#949ca4' : '#c2d9ea'" />
        <!-- The subsidiary: a water stain on the ceiling corner and a cracked ceiling tile -->
        <g v-if="black" pointer-events="none">
          <path d="M1090 0 Q1120 40 1180 34 Q1200 30 1200 0 Z" fill="#aab2b9" />
          <path d="M40 0 L70 24 L96 18 L130 40" fill="none" stroke="#8e979f" stroke-width="2" />
        </g>

        <!-- Window -->
        <g class="obj" :class="{ poked: poked === 'window' }" @click="poke('window', $event)">
          <rect x="150" y="70" width="440" height="300" rx="8" fill="#121417" />
          <rect x="162" y="82" width="416" height="276" fill="url(#sky)" />
          <circle v-if="!dark" :cx="sunX" cy="118" r="18" fill="#fff4c2" opacity="0.9" />
          <g v-else>
            <circle cx="500" cy="120" r="16" fill="#f3e7b4" />
            <circle cx="492" cy="114" r="16" :fill="sky[0]" />
            <g fill="#fff">
              <circle cx="220" cy="110" r="1.6" />
              <circle cx="300" cy="150" r="1.2" />
              <circle cx="420" cy="104" r="1.6" />
              <circle cx="550" cy="170" r="1.2" />
            </g>
          </g>
          <g class="clouds" fill="#ffffff" :opacity="dark ? 0.15 : 0.9">
            <ellipse cx="250" cy="140" rx="46" ry="16" />
            <ellipse cx="282" cy="128" rx="30" ry="16" />
            <ellipse cx="470" cy="180" rx="52" ry="15" />
            <ellipse cx="500" cy="168" rx="28" ry="14" />
          </g>
          <!-- The season outside -->
          <g v-if="season === 'spring'" class="season" fill="#f6c6d4">
            <path d="M162 96 Q210 104 248 92" stroke="#6b4a3a" stroke-width="4" fill="none" />
            <circle v-for="(p, i) in blossoms" :key="'b' + i" :cx="p[0]" :cy="p[1]" :r="p[2]" />
          </g>
          <g v-else-if="season === 'autumn'" class="season" fill="#e39a4a">
            <ellipse
              v-for="(p, i) in leaves"
              :key="'l' + i"
              :cx="p[0]"
              :cy="p[1]"
              rx="5"
              ry="3"
              :transform="`rotate(${p[2]} ${p[0]} ${p[1]})`"
            />
          </g>
          <g v-else-if="season === 'winter'" class="season" fill="#ffffff">
            <circle v-for="(p, i) in snow" :key="'s' + i" :cx="p[0]" :cy="p[1]" :r="p[2]" opacity="0.9" />
          </g>
          <g :fill="dark ? '#2a3a4e' : tod === 'evening' ? '#c9a891' : '#b6d6ec'">
            <rect v-for="(b, i) in buildings" :key="i" :x="b[0]" :y="b[1]" :width="b[2]" :height="358 - b[1]" />
          </g>
          <g v-if="season === 'winter'" fill="#ffffff">
            <rect v-for="(b, i) in buildings" :key="'r' + i" :x="b[0]" :y="b[1] - 3" :width="b[2]" height="5" rx="2" />
          </g>
          <g v-else-if="season === 'summer'" fill="#5fae6e">
            <circle v-for="x in [190, 250, 330, 410, 470, 540]" :key="'t' + x" :cx="x" cy="352" r="16" />
          </g>
          <g :fill="lit ? '#f3d98b' : '#e6f3fc'" opacity="0.85">
            <template v-for="(b, i) in buildings" :key="'w' + i">
              <rect :x="b[0] + 8" :y="b[1] + 12" width="6" height="6" />
              <rect v-if="lit && i % 2 === 0" :x="b[0] + 20" :y="b[1] + 30" width="6" height="6" />
            </template>
          </g>
          <!-- 블랙기업: the blinds are two-thirds down and one slat is bent -->
          <g v-if="black" class="blinds">
            <rect x="162" y="82" width="416" height="190" fill="#e4e8eb" />
            <rect v-for="i in 19" :key="'sl' + i" x="162" :y="82 + i * 10" width="416" height="3" fill="#b4bcc3" />
            <path d="M300 222 L360 232 L420 222" fill="none" stroke="#8e979f" stroke-width="3" />
            <line x1="560" y1="82" x2="560" y2="300" stroke="#121417" stroke-width="2" />
          </g>
          <rect x="366" y="82" width="8" height="276" fill="#121417" />
          <rect x="162" y="214" width="416" height="6" fill="#121417" />
          <rect x="136" y="366" width="468" height="12" rx="3" fill="#121417" />
        </g>

        <!-- Company poster -->
        <g
          class="obj poster"
          :class="{ poked: poked === 'poster' }"
          :style="{ transform: `rotate(${sceneState.posterTilt}deg)` }"
          @click="poke('poster', $event)"
        >
          <rect x="660" y="92" width="170" height="118" rx="6" fill="#121417" />
          <rect
            x="670"
            y="102"
            width="150"
            height="98"
            rx="3"
            :fill="onFounder() ? '#ffffff' : black ? '#121417' : '#e4f2fb'"
          />
          <template v-if="black">
            <text x="745" y="134" text-anchor="middle" class="poster-title black-poster">목표 200%</text>
            <text x="745" y="154" text-anchor="middle" class="poster-sub black-poster">퇴근은 일이 끝나면</text>
          </template>
          <template v-else-if="onFounder()">
            <text x="745" y="132" text-anchor="middle" class="poster-title">STARTUP</text>
            <text x="745" y="154" text-anchor="middle" class="poster-sub">{{ founderTitleLine() }}</text>
          </template>
          <template v-else>
            <text x="745" y="140" text-anchor="middle" class="poster-title">DATIVUS</text>
            <text x="745" y="160" text-anchor="middle" class="poster-sub">AI · DATA · TRUST</text>
          </template>
          <polyline
            :points="
              black
                ? '690,164 715,172 738,168 760,180 790,176 802,190'
                : '690,188 715,178 738,182 760,168 790,172 802,160'
            "
            fill="none"
            stroke="#2f8fd0"
            stroke-width="3"
            stroke-linecap="round"
          />
        </g>

        <!-- Wall clock -->
        <g class="obj" :class="{ poked: poked === 'clock' }" @click="poke('clock', $event)">
          <circle cx="990" cy="140" r="46" fill="#ffffff" stroke="#121417" stroke-width="7" />
          <g stroke="#121417" stroke-width="3" stroke-linecap="round">
            <line
              v-for="i in 12"
              :key="i"
              x1="990"
              y1="102"
              x2="990"
              y2="108"
              :transform="`rotate(${i * 30} 990 140)`"
            />
          </g>
          <line
            x1="990"
            y1="140"
            x2="990"
            y2="116"
            stroke="#121417"
            stroke-width="5"
            stroke-linecap="round"
            :transform="`rotate(${hourAngle} 990 140)`"
          />
          <line
            x1="990"
            y1="140"
            x2="990"
            y2="106"
            stroke="#2f8fd0"
            stroke-width="3"
            stroke-linecap="round"
            :transform="`rotate(${minuteAngle} 990 140)`"
          />
          <circle cx="990" cy="140" r="4" fill="#121417" />
          <g v-if="black">
            <rect
              x="950"
              y="194"
              width="80"
              height="22"
              rx="2"
              fill="#ffffff"
              stroke="#121417"
              stroke-width="2"
              transform="rotate(-4 990 205)"
            />
            <text x="990" y="210" text-anchor="middle" class="sticky" transform="rotate(-4 990 205)">
              퇴근 {{ workEndText }}
            </text>
          </g>
        </g>

        <!-- Shelf -->
        <rect x="780" y="300" width="300" height="10" rx="2" fill="#121417" />
        <rect
          v-for="(b, i) in books"
          :key="'b' + i"
          class="obj book"
          :class="{ poked: poked === `book${i}` }"
          :x="b.x"
          :y="300 - b.h"
          width="18"
          :height="b.h"
          rx="2"
          :fill="black ? (i % 2 ? '#8e979f' : '#6c757d') : b.c"
          stroke="#121417"
          stroke-width="2"
          @click="b.ref ? openBook(b.ref, i) : poke('books', $event, `book${i}`)"
        >
          <title v-if="b.ref">{{ refBookById[b.ref]?.title ?? b.label }} 레퍼런스 책 열기</title>
        </rect>
        <text
          v-for="(b, i) in books.filter((x) => x.label)"
          :key="'bt' + i"
          class="spine-label"
          :x="b.x + 9"
          :y="300 - b.h / 2"
          :fill="black ? '#ffffff' : b.ink"
          :transform="`rotate(-90 ${b.x + 9} ${300 - b.h / 2})`"
          text-anchor="middle"
          dominant-baseline="central"
        >
          {{ b.label }}
        </text>
        <g
          v-if="black"
          class="obj"
          :class="{ poked: poked === 'shelfPlant' }"
          @click="poke('papers', $event, 'shelfPlant')"
        >
          <rect
            v-for="i in 6"
            :key="'pp' + i"
            :x="1010 + (i % 2) * 3"
            :y="300 - i * 7"
            width="58"
            height="6"
            fill="#ffffff"
            stroke="#8e979f"
            stroke-width="1.5"
          />
          <rect x="1022" y="252" width="34" height="8" fill="#121417" />
        </g>
        <g
          v-else-if="!store.desk.placed.shelf"
          class="obj leaves"
          :class="{ poked: poked === 'shelfPlant' }"
          @click="poke('shelfPlant', $event)"
        >
          <rect x="1010" y="272" width="30" height="28" rx="4" fill="#ffffff" stroke="#121417" stroke-width="2" />
          <path d="M1025 272 C1012 250 1016 236 1025 230 C1034 236 1038 250 1025 272 Z" fill="#5fae7e" />
          <path d="M1025 272 C1040 258 1050 256 1056 262 C1050 272 1040 274 1025 272 Z" fill="#4c9a6c" />
        </g>

        <!-- Floor plant -->
        <g
          v-if="black"
          class="obj"
          :class="{ poked: poked === 'floorPlant' }"
          @click="poke('box', $event, 'floorPlant')"
        >
          <rect x="56" y="590" width="112" height="100" fill="#b4bcc3" stroke="#121417" stroke-width="3" />
          <path d="M56 590 L80 570 L192 570 L168 590 Z" fill="#c9cfd4" stroke="#121417" stroke-width="3" />
          <rect x="80" y="626" width="64" height="24" fill="#ffffff" />
          <text x="112" y="643" text-anchor="middle" class="sticky">전임자 짐</text>
        </g>
        <g v-else class="obj plant" :class="{ poked: poked === 'floorPlant' }" @click="poke('floorPlant', $event)">
          <path d="M70 600 L150 600 L140 690 L80 690 Z" fill="#121417" />
          <g fill="#5fae7e">
            <ellipse cx="96" cy="540" rx="16" ry="52" transform="rotate(-24 96 540)" />
            <ellipse cx="128" cy="536" rx="16" ry="54" transform="rotate(22 128 536)" />
            <ellipse cx="112" cy="520" rx="15" ry="60" />
          </g>
          <g fill="#4c9a6c">
            <ellipse cx="84" cy="570" rx="12" ry="36" transform="rotate(-48 84 570)" />
            <ellipse cx="140" cy="568" rx="12" ry="36" transform="rotate(46 140 568)" />
          </g>
        </g>

        <!-- Desk -->
        <rect x="290" y="468" width="700" height="18" rx="4" fill="#121417" />
        <rect x="312" y="486" width="12" height="196" fill="#121417" />
        <g class="obj" @click="poke('drawer', $event)">
          <rect x="830" y="486" width="140" height="150" rx="4" fill="#1d2228" />
          <g class="drawer" :class="{ open: sceneState.drawerOpen }">
            <rect x="836" y="494" width="128" height="56" rx="3" fill="#252b33" />
            <rect x="866" y="520" width="68" height="5" rx="2" fill="#8fcdf0" />
            <rect v-if="sceneState.drawerOpen" x="848" y="496" width="40" height="8" rx="2" fill="#f3d98b" />
            <rect v-if="sceneState.drawerOpen" x="896" y="497" width="30" height="6" rx="2" fill="#c8443a" />
          </g>
          <rect x="866" y="580" width="68" height="5" rx="2" fill="#8fcdf0" />
        </g>
        <rect x="956" y="636" width="12" height="46" fill="#121417" />
        <DeskDecor layer="under" :zoomed="zoomed" />

        <!-- Desk lamp -->
        <g class="obj" @click="poke('lamp', $event)">
          <polygon v-if="sceneState.officeLamp" points="404,352 452,352 500,468 356,468" fill="url(#lampLight)" />
          <ellipse cx="372" cy="466" rx="30" ry="6" fill="#121417" />
          <line x1="372" y1="464" x2="398" y2="392" stroke="#121417" stroke-width="7" stroke-linecap="round" />
          <line x1="398" y1="392" x2="430" y2="354" stroke="#121417" stroke-width="7" stroke-linecap="round" />
          <path d="M410 336 L456 344 L446 364 L404 356 Z" fill="#121417" />
          <ellipse v-if="sceneState.officeLamp" cx="426" cy="358" rx="10" ry="3" fill="#fff7d6" />
        </g>

        <!-- Mug -->
        <g v-if="black" class="obj mug" :class="{ poked: poked === 'mug' }" @click="poke('cups', $event, 'mug')">
          <path d="M766 432 L794 432 L790 468 L770 468 Z" fill="#ffffff" stroke="#121417" stroke-width="2" />
          <path d="M796 440 L818 440 L815 468 L799 468 Z" fill="#ffffff" stroke="#121417" stroke-width="2" />
          <path
            d="M752 452 L768 452 L766 468 L754 468 Z"
            fill="#ffffff"
            stroke="#121417"
            stroke-width="2"
            transform="rotate(-70 760 462)"
          />
        </g>
        <g v-else class="obj mug" :class="{ poked: poked === 'mug' }" @click="poke('mug', $event)">
          <rect x="770" y="430" width="30" height="38" rx="5" fill="#8fcdf0" stroke="#121417" stroke-width="2" />
          <path d="M800 440 Q814 442 812 452 Q810 460 800 458" fill="none" stroke="#121417" stroke-width="3" />
        </g>
        <g
          v-if="store.condition.coffeeToday > 0"
          class="steam"
          stroke="#b8cfe0"
          stroke-width="3"
          fill="none"
          stroke-linecap="round"
        >
          <path d="M780 420 Q774 410 780 400 Q786 390 780 380" />
          <path d="M792 422 Q786 412 792 402 Q798 392 792 384" />
        </g>

        <!-- Desk plant -->
        <g
          v-if="black"
          class="obj"
          :class="{ poked: poked === 'deskPlant' }"
          @click="poke('cans', $event, 'deskPlant')"
        >
          <g v-for="(x, i) in [872, 892, 912]" :key="'can' + i">
            <rect :x="x" y="426" width="16" height="42" rx="3" :fill="i === 1 ? '#8fcdf0' : '#121417'" />
            <rect :x="x + 3" y="440" width="10" height="14" :fill="i === 1 ? '#121417' : '#8fcdf0'" />
          </g>
        </g>
        <g v-else class="obj leaves" :class="{ poked: poked === 'deskPlant' }" @click="poke('deskPlant', $event)">
          <rect x="880" y="436" width="36" height="32" rx="4" fill="#ffffff" stroke="#121417" stroke-width="2" />
          <g fill="#5fae7e">
            <ellipse cx="890" cy="418" rx="8" ry="20" transform="rotate(-20 890 418)" />
            <ellipse cx="906" cy="414" rx="8" ry="22" transform="rotate(18 906 414)" />
            <ellipse cx="898" cy="408" rx="7" ry="24" />
          </g>
        </g>

        <!-- Computer (clickable) -->
        <g
          ref="monitor"
          class="monitor"
          role="button"
          tabindex="0"
          aria-label="컴퓨터 앞에 앉아 업무 시작하기"
          @click="sitDown"
          @keydown.enter="sitDown"
          @keydown.space.prevent="sitDown"
        >
          <rect x="500" y="262" width="280" height="176" rx="10" fill="#121417" />
          <rect x="512" y="274" width="256" height="148" rx="4" fill="url(#screen)" />
          <rect x="512" y="274" width="256" height="14" rx="4" fill="#ffffff" opacity="0.55" />
          <g fill="#ffffff" opacity="0.85">
            <rect x="522" y="298" width="56" height="14" rx="5" />
            <rect x="522" y="318" width="48" height="14" rx="5" />
            <rect x="522" y="338" width="56" height="14" rx="5" />
            <rect x="712" y="298" width="46" height="40" rx="5" />
            <rect x="712" y="346" width="46" height="28" rx="5" />
          </g>
          <rect x="588" y="298" width="116" height="112" rx="5" fill="#0e1217" />
          <g stroke="#8fcdf0" stroke-width="3" stroke-linecap="round">
            <line x1="598" y1="312" x2="640" y2="312" />
            <line x1="598" y1="324" x2="670" y2="324" />
            <line x1="598" y1="336" x2="628" y2="336" />
          </g>
          <rect class="cursor" x="632" y="331" width="6" height="9" fill="#8fcdf0" />
          <g v-if="store.incident" class="alert">
            <rect x="512" y="274" width="256" height="148" rx="4" fill="#c8443a" opacity="0.35" />
            <text x="640" y="372" text-anchor="middle">장애 발생</text>
          </g>
          <g v-if="black" pointer-events="none">
            <rect
              x="486"
              y="270"
              width="40"
              height="34"
              fill="#ffffff"
              stroke="#121417"
              stroke-width="1.5"
              transform="rotate(-8 506 287)"
            />
            <text x="506" y="292" text-anchor="middle" class="sticky" transform="rotate(-8 506 287)">ASAP</text>
            <rect
              x="752"
              y="396"
              width="44"
              height="34"
              fill="#8fcdf0"
              stroke="#121417"
              stroke-width="1.5"
              transform="rotate(6 774 413)"
            />
            <text x="774" y="418" text-anchor="middle" class="sticky" transform="rotate(6 774 413)">오늘까지</text>
          </g>
          <rect x="628" y="438" width="24" height="24" fill="#121417" />
          <rect x="594" y="460" width="92" height="8" rx="4" fill="#121417" />
          <g v-if="unread > 0" class="badge">
            <circle cx="778" cy="264" r="14" fill="#c8443a" stroke="#ffffff" stroke-width="3" />
            <text x="778" y="269" text-anchor="middle">{{ unread }}</text>
          </g>
        </g>

        <!-- Keyboard & mouse -->
        <g class="obj keys" :class="{ poked: poked === 'keyboard' }" @click="poke('keyboard', $event)">
          <rect x="560" y="458" width="160" height="10" rx="3" fill="#2a3038" />
          <ellipse cx="748" cy="463" rx="10" ry="5" fill="#2a3038" />
        </g>
        <DeskDecor layer="over" :zoomed="zoomed" @sit="sitDown" />

        <!-- Player, seen from behind -->
        <g class="obj player" :class="{ poked: poked === 'player' }" @click="poke('player', $event)">
          <path d="M560 530 Q560 476 602 466 L678 466 Q720 476 720 530 Z" :fill="playerLook.outfitColor" />
          <line
            x1="572"
            y1="492"
            x2="598"
            y2="464"
            :stroke="playerLook.outfitColor"
            stroke-width="18"
            stroke-linecap="round"
          />
          <line
            x1="708"
            y1="492"
            x2="682"
            y2="464"
            :stroke="playerLook.outfitColor"
            stroke-width="18"
            stroke-linecap="round"
          />
          <circle cx="600" cy="461" r="8" :fill="playerLook.skin" />
          <circle cx="680" cy="461" r="8" :fill="playerLook.skin" />
          <rect x="628" y="436" width="24" height="30" :fill="playerLook.skin" />
          <path
            v-if="playerLook.outfit === 'hoodie'"
            d="M610 472 Q640 490 670 472 Q662 460 640 460 Q618 460 610 472 Z"
            :fill="shade(playerLook.outfitColor, 0.15)"
          />
          <rect
            v-else-if="playerLook.outfit === 'turtleneck'"
            x="624"
            y="444"
            width="32"
            height="24"
            rx="8"
            :fill="shade(playerLook.outfitColor, 0.1)"
          />
          <g v-else-if="playerLook.outfit === 'padding'" :fill="shade(playerLook.outfitColor, 0.15)">
            <rect x="618" y="446" width="44" height="22" rx="10" />
            <path
              d="M566 486 Q640 494 714 486"
              fill="none"
              :stroke="shade(playerLook.outfitColor, 0.2)"
              stroke-width="2.5"
            />
          </g>
          <path
            v-if="playerLook.hair === 'long'"
            d="M608 420 L603 478 Q640 488 677 478 L672 420 Z"
            :fill="playerLook.hairColor"
          />
          <path
            v-else-if="playerLook.hair === 'bob'"
            d="M607 420 L606 456 Q640 464 674 456 L673 420 Z"
            :fill="playerLook.hairColor"
          />
          <g v-else-if="playerLook.hair === 'ponytail'">
            <ellipse cx="640" cy="462" rx="9" ry="20" :fill="playerLook.hairColor" />
            <rect x="632" y="440" width="16" height="6" rx="3" fill="#2f8fd0" />
          </g>
          <ellipse cx="605" cy="424" rx="6" ry="9" :fill="playerLook.skin" />
          <ellipse cx="675" cy="424" rx="6" ry="9" :fill="playerLook.skin" />
          <circle cx="640" cy="416" r="34" :fill="playerLook.hairColor" />
          <g v-if="playerLook.hair === 'updo'" :fill="shade(playerLook.hairColor, 0.12)">
            <ellipse cx="640" cy="440" rx="15" ry="11" />
          </g>
          <g v-if="playerLook.hair === 'curly'" :fill="playerLook.hairColor">
            <circle cx="612" cy="398" r="12" />
            <circle cx="640" cy="384" r="13" />
            <circle cx="668" cy="398" r="12" />
          </g>
          <g v-if="playerLook.accessory === 'headphones'">
            <path d="M604 414 A36 36 0 0 1 676 414" fill="none" stroke="#2f8fd0" stroke-width="6" />
            <rect x="596" y="408" width="12" height="24" rx="5" fill="#2f8fd0" />
            <rect x="672" y="408" width="12" height="24" rx="5" fill="#2f8fd0" />
          </g>
          <g v-else-if="playerLook.accessory === 'cap'">
            <path d="M604 410 A36 36 0 0 1 676 410 Z" fill="#121417" />
            <rect x="628" y="400" width="24" height="7" rx="3" fill="#2a3038" />
          </g>
          <g v-else-if="playerLook.accessory === 'beanie'">
            <path d="M604 412 A36 36 0 0 1 676 412 Z" fill="#5a6672" />
            <rect x="602" y="402" width="76" height="13" rx="6" fill="#3a4450" />
            <circle cx="640" cy="373" r="8" fill="#e4f2fb" />
          </g>
          <g v-else-if="playerLook.accessory === 'earphones'" fill="#ffffff" stroke="#9aa4ae" stroke-width="1.5">
            <circle cx="602" cy="424" r="4" />
            <circle cx="678" cy="424" r="4" />
          </g>
          <g v-else-if="playerLook.accessory === 'scarf'">
            <path d="M610 450 Q640 460 670 450 L672 468 Q640 478 608 468 Z" fill="#2f8fd0" />
            <rect x="652" y="462" width="13" height="24" rx="3" fill="#2a7cb8" transform="rotate(-8 658 474)" />
          </g>
          <g v-else-if="playerLook.accessory === 'glasses'" stroke="#121417" stroke-width="3" stroke-linecap="round">
            <line x1="604" y1="420" x2="611" y2="418" />
            <line x1="676" y1="420" x2="669" y2="418" />
          </g>
        </g>

        <!-- Chair -->
        <g class="obj chair" :class="{ poked: poked === 'chair' }" @click="poke('chair', $event)">
          <rect x="566" y="498" width="148" height="124" rx="24" fill="#121417" />
          <rect x="580" y="512" width="120" height="96" rx="16" fill="none" stroke="#2a3038" stroke-width="3" />
          <rect x="634" y="622" width="12" height="40" fill="#2a3038" />
          <g stroke="#121417" stroke-width="8" stroke-linecap="round">
            <line x1="640" y1="660" x2="572" y2="684" />
            <line x1="640" y1="660" x2="708" y2="684" />
            <line x1="640" y1="660" x2="640" y2="690" />
          </g>
          <g fill="#2a3038">
            <circle cx="572" cy="688" r="7" />
            <circle cx="708" cy="688" r="7" />
            <circle cx="640" cy="694" r="7" />
          </g>
        </g>
        <!-- 블랙기업: old fluorescent lights, a grey cast over everything (it flickers now and then) -->
        <rect
          v-if="black"
          class="flicker"
          width="1200"
          height="720"
          fill="#3a4148"
          opacity="0.14"
          pointer-events="none"
        />
        <!-- Night: the room gets a bit darker, the lamp matters -->
        <rect
          v-if="dark"
          width="1200"
          height="720"
          fill="#0e1a2b"
          :opacity="sceneState.officeLamp ? 0.12 : 0.26"
          pointer-events="none"
        />
      </svg>
    </div>

    <OfficeFloor v-if="floorOpen && floorShown" @back="floorOpen = false" />

    <ThoughtBubble v-if="!floorOpen" :width="sceneWidth" />

    <!-- HUD -->
    <header class="hud" :class="{ hidden: zoomed }">
      <div class="hud-brand">
        <LogoMark :size="32" />
        <div>
          <strong>Merge Conflict</strong>
          <span>{{
            onFounder() ? '내 사무실 · 창업 준비' : black ? '(주)헬티부스 · 개발팀' : '(주)다티부스 · 개발팀'
          }}</span>
        </div>
      </div>
      <div class="hud-info">
        <span class="pill">{{ rank }}</span>
        <span class="pill">Day {{ day }} · {{ dateLabel(today) }}</span>
        <span class="pill time">{{ clockText }}</span>
      </div>
    </header>

    <div class="status" :class="{ hidden: zoomed || deskPanel }">
      <StatusChips />
      <button class="coffee" @click="coffeeRun">
        <GameIcon name="coffee" /> 1층 카페 다녀오기
        <small>{{ won(balance.coffee.price) }} · {{ balance.coffee.minutes }}분</small>
      </button>
      <button v-if="canMeet" class="coffee urgent" @click="meetingRun">
        <GameIcon name="people" /> 주간회의 들어가기
        <small>10:00 · 회의실 · 30분</small>
      </button>
      <button v-if="canLunch" class="coffee" :class="{ on: lunchPanel }" @click="openLunch">
        <GameIcon name="bowl" /> 점심 먹으러 가기
        <small>12:00 ~ 13:00</small>
      </button>
      <button v-if="canPantry" class="coffee" @click="pantryRun">
        <GameIcon name="coffee" /> 탕비실 가기
        <small>무료 · {{ balance.pantryBreak.minutes }}분{{ pantryNow ? ` · ${pantryNow}명 있음` : '' }}</small>
      </button>
      <span v-if="coffeeNote" class="coffee-note">{{ coffeeNote }}</span>
      <button v-if="floorShown && !floorOpen" class="coffee" @click="floorOpen = true">
        <GameIcon name="people" /> 고개 들기
        <small>{{ seatMove ? '새 자리 보기' : '층 둘러보기' }}</small>
      </button>
      <button v-if="store.desk.owned.length && !floorOpen" class="coffee" @click="openDesk">
        <GameIcon name="layers" /> 책상 꾸미기
        <small>물건 {{ store.desk.owned.length }}개</small>
      </button>
    </div>

    <div v-if="lunchPanel && canLunch" class="lunch" role="dialog" aria-label="점심 고르기">
      <p class="lunch-title">무엇을 먹을까요?</p>
      <div class="lunch-menus">
        <button
          v-for="m in lunchMenus"
          :key="m.id"
          class="lunch-menu"
          :class="{ on: lunchMenu === m.id }"
          :aria-pressed="lunchMenu === m.id"
          @click="lunchMenu = m.id"
        >
          <strong>{{ m.name }}</strong>
          <small>{{ won(m.price) }} · 컨디션 +{{ m.condition }} · {{ m.minutes }}분</small>
        </button>
      </div>
      <p class="lunch-title">
        누구랑 갈까요? <small>(자리에 있는 사람, {{ balance.lunch.maxCompany }}명까지)</small>
      </p>
      <div v-if="lunchPeople.length" class="lunch-people">
        <button
          v-for="id in lunchPeople"
          :key="id"
          class="lunch-person"
          :class="{ on: lunchWith.includes(id) }"
          :aria-pressed="lunchWith.includes(id)"
          @click="toggleWith(id)"
        >
          {{ staffById[id].name }}
        </button>
      </div>
      <p v-else class="lunch-empty">지금 자리에 있는 동료가 없어요. 혼자 먹어요.</p>
      <div class="lunch-actions">
        <button class="lunch-cancel" @click="lunchPanel = false">닫기</button>
        <button class="lunch-go" @click="lunchGo">{{ lunchWith.length ? '같이 가기' : '혼자 가기' }}</button>
      </div>
    </div>

    <DeskPanel v-if="deskPanel && !zoomed && !floorOpen" @close="deskPanel = false" />

    <button v-if="floorOpen" class="hint" @click="floorOpen = false">
      <span class="hint-dot" />
      내 자리로 돌아가기
    </button>
    <button v-else class="hint" :class="{ hidden: zoomed }" @click="sitDown">
      <span class="hint-dot" />
      모니터를 클릭해서 업무를 시작하세요
      <span v-if="unread > 0" class="hint-unread">새 메시지 {{ unread }}개</span>
    </button>

    <div class="flash" :class="{ on: zoomed && animate }" />
  </div>
</template>

<style scoped>
.office {
  position: relative;
  height: 100%;
  overflow: hidden;
  background: #eef6fc;
}
.camera {
  position: absolute;
  inset: 0;
}
.camera.animate {
  transition: transform 0.7s cubic-bezier(0.65, 0, 0.35, 1);
}
.camera.zoomed {
  transform: scale(3.6);
}
svg.scene {
  width: 100%;
  height: 100%;
  display: block;
}

.monitor {
  cursor: pointer;
  outline: none;
  transform-box: fill-box;
  transform-origin: center bottom;
  transition:
    transform 0.2s ease,
    filter 0.2s ease;
}
.monitor:hover,
.monitor:focus-visible {
  transform: scale(1.03);
  filter: drop-shadow(0 0 16px rgba(143, 205, 240, 0.95));
}
.obj {
  cursor: pointer;
  transform-box: fill-box;
  transform-origin: center bottom;
  transition: filter 0.2s ease;
}
.obj:hover {
  filter: drop-shadow(0 0 8px rgba(143, 205, 240, 0.95));
}
.obj.poked {
  animation: wiggle 0.6s ease;
}
.poster {
  transform-origin: center top;
  transition:
    transform 0.4s cubic-bezier(0.3, 1.6, 0.5, 1),
    filter 0.2s ease;
}
.book.poked {
  animation: pull 0.7s ease;
}
.spine-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  pointer-events: none;
}
.leaves.poked,
.plant.poked {
  animation: rustle 0.6s ease;
}
.mug.poked {
  animation: sip 0.7s ease;
}
.keys.poked {
  animation: press 0.25s ease 2;
}
.player.poked {
  animation: stretch 0.7s ease;
}
.chair.poked {
  transform-origin: center;
  animation: spin 0.7s ease;
}
.drawer {
  transition: transform 0.3s ease;
}
.drawer.open {
  transform: translateY(10px) scale(1.04);
}
.clouds {
  animation: drift 40s linear infinite alternate;
}
.alert {
  animation: alert 1.2s ease-in-out infinite;
}
.alert text {
  fill: #fff;
  font-size: 18px;
  font-weight: 800;
  font-family: inherit;
}
@keyframes wiggle {
  20% {
    transform: rotate(-4deg);
  }
  50% {
    transform: rotate(3deg);
  }
  80% {
    transform: rotate(-1deg);
  }
}
@keyframes pull {
  40% {
    transform: translateY(-14px);
  }
}
@keyframes rustle {
  25% {
    transform: rotate(-5deg);
  }
  60% {
    transform: rotate(4deg);
  }
}
@keyframes sip {
  40% {
    transform: translate(-10px, -12px) rotate(-18deg);
  }
}
@keyframes press {
  50% {
    transform: translateY(2px);
  }
}
@keyframes stretch {
  40% {
    transform: translateY(-8px) scaleY(1.04);
  }
}
@keyframes spin {
  50% {
    transform: scaleX(-1);
  }
}
@keyframes drift {
  to {
    transform: translateX(40px);
  }
}
@keyframes alert {
  50% {
    opacity: 0.4;
  }
}
.cursor {
  animation: blink 1s steps(1) infinite;
}
.badge text {
  fill: #fff;
  font-size: 15px;
  font-weight: 700;
  font-family: inherit;
}
.badge {
  animation: pop 1.6s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
}
.steam path {
  animation: steam 2.4s ease-in-out infinite;
}
.steam path + path {
  animation-delay: 0.8s;
}
.plant {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: sway 6s ease-in-out infinite;
}
.player {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: breathe 4s ease-in-out infinite;
}
.poster-title {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 3px;
  fill: #121417;
  font-family: inherit;
}
.black-poster {
  fill: #ffffff;
}
.sticky {
  font-size: 11px;
  font-weight: 800;
  fill: #121417;
  pointer-events: none;
}
.flicker {
  animation: flicker 9s steps(1) infinite;
}
@keyframes flicker {
  0%,
  91%,
  94% {
    opacity: 0.14;
  }
  92%,
  95% {
    opacity: 0.24;
  }
}
@media (prefers-reduced-motion: reduce) {
  .flicker {
    animation: none;
  }
}
.poster-sub {
  font-size: 10px;
  letter-spacing: 2px;
  fill: #5a6672;
  font-family: inherit;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}
@keyframes pop {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.12);
  }
}
@keyframes steam {
  0% {
    opacity: 0;
    transform: translateY(6px);
  }
  40% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-8px);
  }
}
@keyframes sway {
  0%,
  100% {
    transform: rotate(-1.5deg);
  }
  50% {
    transform: rotate(1.5deg);
  }
}
@keyframes breathe {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-1.5px);
  }
}

/* HUD */
.hud,
.hint,
.status {
  transition: opacity 0.25s ease;
}
.hud.hidden,
.hint.hidden,
.status.hidden {
  opacity: 0;
  pointer-events: none;
}
.hud {
  position: absolute;
  top: 20px;
  left: 24px;
  right: 24px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  pointer-events: none;
}
.hud-brand,
.hud-info {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px 8px 8px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(8px);
  box-shadow: var(--shadow);
}
.hud-info {
  padding: 8px;
  gap: 6px;
}
.hud-brand div {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.hud-brand strong {
  font-size: 14px;
}
.hud-brand span {
  font-size: 12px;
  color: var(--muted);
}
.mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--accent);
  color: #fff;
  font-weight: 700;
}
.pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
}
.pill.time {
  background: var(--accent);
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.status {
  position: absolute;
  top: 82px;
  left: 24px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.status > :first-child {
  padding: 6px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(8px);
  box-shadow: var(--shadow);
}
.coffee {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: var(--shadow);
}
.coffee:hover {
  border-color: var(--sky-strong);
}
.coffee small {
  color: var(--muted);
  font-weight: 400;
}
.coffee.urgent {
  border-color: #121417;
  background: #121417;
  color: #fff;
}
.coffee.urgent small {
  color: #c9d6e0;
}
.coffee.on {
  border-color: var(--sky-strong);
  background: #e4f2fb;
}
.lunch {
  position: absolute;
  top: 82px;
  left: 380px;
  z-index: 5;
  width: 400px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: var(--shadow);
  font-size: 13px;
}
.lunch-title {
  margin: 4px 0 8px;
  font-weight: 700;
}
.lunch-title small {
  color: var(--muted);
  font-weight: 400;
}
.lunch-menus {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 10px;
}
.lunch-menu,
.lunch-person,
.lunch-cancel,
.lunch-go {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
.lunch-menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  text-align: left;
}
.lunch-menu small {
  color: var(--muted);
  font-size: 11px;
}
.lunch-menu.on,
.lunch-person.on {
  border-color: var(--sky-strong);
  background: #e4f2fb;
}
.lunch-people {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.lunch-person {
  padding: 6px 10px;
  border-radius: 999px;
}
.lunch-empty {
  margin: 0;
  color: var(--muted);
}
.lunch-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
.lunch-cancel,
.lunch-go {
  padding: 7px 14px;
  font-weight: 600;
}
.lunch-go {
  border-color: #121417;
  background: #121417;
  color: #fff;
}
.coffee-note {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 12px;
}

.hint {
  position: absolute;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  box-shadow: 0 8px 24px rgba(17, 20, 24, 0.25);
  cursor: pointer;
  white-space: nowrap;
}
.hint:hover {
  background: #24282e;
}
.hint-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--sky);
  animation: blink 1.2s steps(1) infinite;
}
.hint-unread {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--sky);
  color: var(--accent);
  font-size: 12px;
}

.flash {
  position: absolute;
  inset: 0;
  background: #d6efff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease 0.45s;
}
.flash.on {
  opacity: 1;
}

/* A phone: one row on top, without the game's name, so the row below is not covered. */
@media (max-width: 640px) {
  .hud {
    left: 12px;
    right: 12px;
  }
  .hud-brand {
    padding: 8px;
  }
  .hud-brand div {
    display: none;
  }
  .pill {
    padding: 5px 9px;
    font-size: 12px;
    white-space: nowrap;
  }
  .status {
    left: 12px;
  }
}
</style>
