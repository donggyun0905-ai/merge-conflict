<script setup lang="ts">
import { onCallToday } from '../game/oncall'
import GameIcon from './GameIcon.vue'
import { computed, ref } from 'vue'
import { statNames } from '../data/home'
import type { StatId } from '../data/home'
import { sleep } from '../game/career'
import { activityEffects, availableActivities, blockedReason, doActivity, sleepRecovery } from '../game/home'
import { stamp, store } from '../game/store'
import { hasOpenWork, ticket } from '../game/work'
import { decor } from '../game/shop'
import StatusChips from './StatusChips.vue'
import ThoughtBubble from './ThoughtBubble.vue'
import { homeReactions } from '../data/reactions'
import { react, sceneState, think } from '../game/reactions'
import { homeThought } from '../game/breaks'
import { openLook } from '../game/look'
import { openReference } from '../game/reference'
import { currentHome, livesIn } from '../game/house'
import HousePanel from './HousePanel.vue'

const activities = computed(() => availableActivities())
const recovery = computed(() => sleepRecovery())
const statIds = Object.keys(statNames) as StatId[]

const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
function show(text: string) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 2400)
}

let thoughtTimers: ReturnType<typeof setTimeout>[] = []
function run(id: string, e?: MouseEvent) {
  const error = doActivity(id)
  if (error) return show(error)
  // A few lines the player thinks while at it (8-3), one after another in the thought bubble.
  const lines = homeThought(id)
  const box = room.value?.getBoundingClientRect()
  if (!lines.length || !box) return
  const x = e ? e.clientX - box.left : box.width / 2
  const y = e ? e.clientY - box.top - 40 : box.height / 3
  thoughtTimers.forEach(clearTimeout)
  thoughtTimers = lines.map((text, i) => setTimeout(() => think(text, x, y), i * 2600))
}

// Poking things around the room.
const room = ref<HTMLDivElement>()
const roomWidth = ref(1280)
const poked = ref('')
let pokeTimer: ReturnType<typeof setTimeout> | undefined
function poke(id: string, e: MouseEvent) {
  roomWidth.value = room.value?.clientWidth ?? 1280
  if (id === 'lamp') {
    sceneState.homeLamp = !sceneState.homeLamp
    const on = sceneState.homeLamp
    react('home', 'lamp', { lamp: () => [on ? '딸깍. 방이 따뜻해졌다.' : '딸깍. 달빛만 남았다.'] }, e, room.value)
  } else if (id === 'shelf') {
    // The reference books are on the shelf at home too.
    setTimeout(() => openReference(), 260)
  } else react('home', id, homeReactions, e, room.value)
  poked.value = ''
  requestAnimationFrame(() => (poked.value = id))
  clearTimeout(pokeTimer)
  pokeTimer = setTimeout(() => (poked.value = ''), 700)
}

// 이사 (8-7): the room and the view change with the home.
const house = computed(() => currentHome().id)
const houseOpen = ref(false)
const wall = computed(
  () => ({ studio: '#e7eef5', officetel: '#e9eff6', tworoom: '#eaf0f5', apartment: '#eef3f7' })[house.value],
)
const floor = computed(
  () => ({ studio: '#d5dfe8', officetel: '#d3dde7', tworoom: '#d1dbe4', apartment: '#cdd7e0' })[house.value],
)
function workroom(e: MouseEvent) {
  const box = room.value?.getBoundingClientRect()
  if (box) think('작업방. 사이드 프로젝트는 저기서 하면 손이 빨라진다.', e.clientX - box.left, e.clientY - box.top - 40)
}

// The sky gets darker as the night goes on.
const night = computed(() => Math.min(1, Math.max(0, (store.clock - 18 * 60) / (5 * 60))))
</script>

<template>
  <div ref="room" class="home">
    <svg class="room" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <!-- Wall & floor -->
      <rect width="1280" height="800" :fill="wall" />
      <rect y="560" width="1280" height="240" :fill="floor" />

      <!-- The work room's door (투룸 · 아파트), half behind the bed -->
      <g v-if="livesIn('tworoom')" class="obj" @click="workroom">
        <title>작업방</title>
        <rect x="-8" y="150" width="112" height="420" fill="#121417" />
        <rect x="2" y="162" width="92" height="408" fill="#1b2735" />
        <rect x="18" y="300" width="58" height="38" rx="3" fill="#8fcdf0" opacity="0.85" />
        <rect x="42" y="338" width="10" height="20" fill="#5a6672" />
        <rect x="8" y="356" width="80" height="8" fill="#5a6672" />
        <rect x="20" y="186" width="56" height="20" rx="4" fill="#e4f2fb" />
        <rect x="28" y="193" width="40" height="6" rx="3" fill="#121417" />
      </g>

      <!-- Curtains by the big window (아파트) -->
      <g v-if="house === 'apartment'" class="decor" pointer-events="none">
        <rect x="96" y="96" width="340" height="10" rx="4" fill="#5a6672" />
        <path d="M100 104 h34 q-8 120 4 246 h-38 z" fill="#8fcdf0" opacity="0.9" />
        <path d="M432 104 h-34 q8 120 -4 246 h38 z" fill="#8fcdf0" opacity="0.9" />
      </g>

      <!-- Wall-mounted air conditioner (오피스텔 on) -->
      <g v-if="livesIn('officetel')" class="decor">
        <rect x="250" y="62" width="160" height="38" rx="10" fill="#f7f9fb" stroke="#c4d1dd" stroke-width="3" />
        <rect x="262" y="88" width="136" height="4" rx="2" fill="#c4d1dd" />
        <circle cx="394" cy="74" r="3" fill="#8fcdf0" />
      </g>
      <rect y="556" width="1280" height="8" fill="#c4d1dd" />

      <!-- Window: night sky -->
      <g class="obj" :class="{ poked: poked === 'window' }" @click="poke('window', $event)">
        <rect x="120" y="110" width="300" height="230" rx="6" fill="#121417" />
        <rect x="132" y="122" width="276" height="206" :fill="night > 0.5 ? '#0e1a2b' : '#24456b'" />
        <circle cx="350" cy="170" r="22" fill="#f3e7b4" :opacity="0.5 + night / 2" />
        <circle cx="342" cy="164" r="22" :fill="night > 0.5 ? '#0e1a2b' : '#24456b'" />
        <g fill="#fff" :opacity="night">
          <circle cx="180" cy="160" r="2" />
          <circle cx="240" cy="140" r="1.5" />
          <circle cx="280" cy="200" r="2" />
          <circle cx="200" cy="240" r="1.5" />
          <circle cx="380" cy="250" r="1.5" />
        </g>
        <!-- The view: the city from a low floor (원룸 · 투룸), from high up (오피스텔), the river (아파트) -->
        <g v-if="house === 'officetel'">
          <rect x="300" y="150" width="26" height="178" fill="#1d2b3c" />
          <rect x="309" y="136" width="8" height="14" fill="#1d2b3c" />
          <g fill="#2a3a4e">
            <rect x="132" y="282" width="60" height="46" />
            <rect x="198" y="270" width="46" height="58" />
            <rect x="250" y="290" width="44" height="38" />
            <rect x="334" y="276" width="74" height="52" />
          </g>
          <g fill="#f3d98b" opacity="0.85">
            <rect
              v-for="(p, i) in [
                [140, 292],
                [160, 306],
                [206, 280],
                [222, 300],
                [258, 300],
                [310, 170],
                [310, 200],
                [310, 236],
                [344, 288],
                [372, 300],
                [390, 286],
              ]"
              :key="i"
              :x="p[0]"
              :y="p[1]"
              width="6"
              height="6"
            />
          </g>
        </g>
        <g v-else-if="house === 'apartment'">
          <g fill="#2a3a4e">
            <rect x="132" y="262" width="34" height="26" />
            <rect x="170" y="252" width="26" height="36" />
            <rect x="300" y="258" width="40" height="30" />
            <rect x="350" y="248" width="30" height="40" />
          </g>
          <rect x="132" y="288" width="276" height="40" fill="#1f4467" />
          <ellipse cx="350" cy="306" rx="10" ry="3" fill="#f3e7b4" opacity="0.5" />
          <path d="M132 276 Q 270 252 408 276" fill="none" stroke="#5a6672" stroke-width="4" />
          <line x1="132" y1="280" x2="408" y2="280" stroke="#5a6672" stroke-width="3" />
          <g fill="#f3e7b4" opacity="0.9">
            <circle v-for="x in [150, 182, 214, 246, 278, 310, 342, 374]" :key="x" :cx="x" cy="279" r="2" />
          </g>
          <g stroke="#f3e7b4" stroke-width="2" opacity="0.35">
            <line v-for="x in [150, 214, 278, 342]" :key="x" :x1="x" y1="294" :x2="x" y2="318" />
          </g>
        </g>
        <g v-else fill="#2a3a4e">
          <rect x="132" y="250" width="50" height="78" />
          <rect x="190" y="222" width="44" height="106" />
          <rect x="242" y="262" width="60" height="66" />
          <rect x="310" y="236" width="40" height="92" />
          <rect x="358" y="270" width="50" height="58" />
        </g>
        <g v-if="house === 'studio' || house === 'tworoom'" fill="#f3d98b" opacity="0.8">
          <rect x="200" y="236" width="6" height="8" />
          <rect x="216" y="262" width="6" height="8" />
          <rect x="320" y="250" width="6" height="8" />
          <rect x="150" y="270" width="6" height="8" />
        </g>
        <line x1="270" y1="122" x2="270" y2="328" stroke="#121417" stroke-width="8" />
      </g>

      <!-- Rug (다티몰) -->
      <g v-if="decor.has('rug')" class="decor">
        <ellipse cx="610" cy="700" rx="300" ry="54" fill="#8fcdf0" />
        <ellipse cx="610" cy="700" rx="262" ry="40" fill="none" stroke="#f7f9fb" stroke-width="6" />
      </g>

      <!-- Poster frame above the desk (다티몰) -->
      <g v-if="decor.has('poster')" class="decor">
        <rect x="748" y="150" width="150" height="180" rx="4" fill="#121417" />
        <rect x="758" y="160" width="130" height="160" fill="#e4f2fb" />
        <circle cx="823" cy="222" r="34" fill="#8fcdf0" />
        <path d="M758 320 L808 262 L838 290 L858 270 L888 300 L888 320 Z" fill="#2f8fd0" />
        <rect x="772" y="170" width="60" height="8" rx="4" fill="#121417" />
      </g>

      <!-- Wall TV under the shelf (다티몰, 투룸 on) -->
      <g v-if="decor.has('tv') && livesIn('tworoom')" class="decor">
        <rect x="528" y="282" width="164" height="96" rx="4" fill="#121417" />
        <rect x="534" y="288" width="152" height="84" fill="#1b2735" />
        <path d="M534 372 L600 320 L640 350 L686 310 L686 372 Z" fill="#2f8fd0" opacity="0.35" />
      </g>

      <!-- Bookshelf -->
      <g class="obj" :class="{ poked: poked === 'shelf' }" @click="poke('shelf', $event)">
        <rect x="500" y="170" width="200" height="12" fill="#121417" />
        <rect x="500" y="250" width="200" height="12" fill="#121417" />
        <g>
          <rect x="512" y="122" width="16" height="48" fill="#2f8fd0" />
          <rect x="532" y="130" width="14" height="40" fill="#121417" />
          <rect x="550" y="118" width="18" height="52" fill="#8fcdf0" />
          <rect x="574" y="128" width="14" height="42" fill="#5a6672" />
          <rect x="512" y="206" width="18" height="44" fill="#121417" />
          <rect x="534" y="200" width="16" height="50" fill="#8fcdf0" />
          <rect x="554" y="210" width="14" height="40" fill="#2f8fd0" />
        </g>
        <g :opacity="0.25 + Math.min(store.stats.study, 6) * 0.12">
          <rect x="600" y="120" width="16" height="50" fill="#a77a12" />
          <rect x="620" y="126" width="14" height="44" fill="#c8443a" />
          <rect x="640" y="116" width="18" height="54" fill="#23885a" />
        </g>
      </g>

      <!-- Bookshelf speakers (다티몰, 투룸 on) -->
      <g v-if="decor.has('speaker') && livesIn('tworoom')" class="decor">
        <g v-for="y in [130, 212]" :key="y">
          <rect x="664" :y="y" width="30" height="40" rx="4" fill="#2a3038" />
          <circle cx="679" :cy="y + 13" r="6" fill="#5a6672" />
          <circle cx="679" :cy="y + 29" r="4" fill="#5a6672" />
        </g>
      </g>

      <!-- Desk with laptop -->
      <rect x="690" y="430" width="250" height="14" rx="4" fill="#121417" />
      <rect x="704" y="444" width="12" height="130" fill="#121417" />
      <rect x="914" y="444" width="12" height="130" fill="#121417" />
      <g class="obj" :class="{ poked: poked === 'laptop' }" @click="poke('laptop', $event)">
        <path d="M760 430 L775 350 L885 350 L900 430 Z" fill="#2a3038" />
        <path d="M772 420 L785 362 L875 362 L888 420 Z" :fill="hasOpenWork() ? '#1d6fa5' : '#3a4450'" />
        <rect x="745" y="426" width="170" height="8" rx="3" fill="#5a6672" />
      </g>
      <g class="obj" :class="{ poked: poked === 'mug' }" @click="poke('mug', $event)">
        <rect x="706" y="396" width="26" height="34" rx="4" fill="#fff" />
        <path d="M732 404 Q744 410 732 420" fill="none" stroke="#fff" stroke-width="4" />
      </g>

      <!-- Armchair in front of the desk (다티몰) -->
      <g v-if="decor.has('armchair')" class="decor">
        <rect x="734" y="566" width="150" height="72" rx="26" fill="#121417" />
        <rect x="720" y="616" width="178" height="62" rx="20" fill="#2a3038" />
        <rect x="746" y="610" width="126" height="32" rx="12" fill="#5a6672" />
        <rect x="734" y="676" width="10" height="20" fill="#121417" />
        <rect x="874" y="676" width="10" height="20" fill="#121417" />
      </g>

      <!-- Monstera between the mirror and the lamp (다티몰) -->
      <g v-if="decor.has('plant')" class="decor">
        <path d="M540 500 Q522 446 548 404 Q560 452 548 500 Z" fill="#2f8fd0" />
        <path d="M546 500 Q566 444 594 432 Q584 478 552 504 Z" fill="#121417" opacity="0.85" />
        <path d="M538 500 Q508 476 498 440 Q534 452 548 500 Z" fill="#1d6fa5" />
        <path d="M524 500 L568 500 L562 560 L530 560 Z" fill="#121417" />
        <rect x="518" y="494" width="56" height="10" rx="4" fill="#2a3038" />
      </g>

      <!-- Bed -->
      <g class="obj" :class="{ poked: poked === 'bed' }" @click="poke('bed', $event)">
        <rect x="60" y="500" width="460" height="120" rx="18" fill="#f7f9fb" />
        <rect x="60" y="560" width="460" height="70" rx="12" fill="#8fcdf0" />
        <rect x="80" y="476" width="130" height="60" rx="22" fill="#fff" />
        <rect x="40" y="440" width="24" height="200" rx="8" fill="#121417" />
        <rect x="60" y="626" width="460" height="16" rx="6" fill="#121417" />
      </g>

      <!-- Wall mirror between the window and the lamp: change how you look -->
      <g class="obj mirror" @click="openLook">
        <title>거울: 외형 바꾸기</title>
        <rect x="442" y="318" width="60" height="140" rx="30" fill="#121417" />
        <rect x="449" y="325" width="46" height="126" rx="23" fill="#cfe6f5" />
        <path
          d="M460 346 L470 336 M460 362 L480 342"
          stroke="#ffffff"
          stroke-width="4"
          stroke-linecap="round"
          opacity="0.7"
        />
        <rect x="466" y="306" width="12" height="14" rx="3" fill="#5a6672" />
      </g>

      <!-- Lamp -->
      <g class="obj" @click="poke('lamp', $event)">
        <rect x="580" y="500" width="70" height="60" rx="8" fill="#121417" />
        <rect x="606" y="440" width="8" height="60" fill="#5a6672" />
        <path d="M584 446 L636 446 L624 410 L596 410 Z" :fill="sceneState.homeLamp ? '#f3e7b4' : '#8a8f96'" />
        <ellipse v-if="sceneState.homeLamp" cx="610" cy="470" rx="70" ry="40" fill="#f3e7b4" opacity="0.18" />
      </g>

      <!-- Dim with the night -->
      <rect
        width="1280"
        height="800"
        fill="#0e1a2b"
        :opacity="night * 0.28 + (sceneState.homeLamp ? 0 : 0.18)"
        pointer-events="none"
      />
    </svg>
    <ThoughtBubble :width="roomWidth" />

    <header class="hud">
      <div class="hud-box">
        <span class="mark"><GameIcon name="home" :size="18" /></span>
        <div>
          <strong>우리 집 · {{ currentHome().name }}</strong>
          <span>퇴근 후 저녁 시간</span>
        </div>
      </div>
      <div class="hud-box right">
        <span v-if="onCallToday()" class="pill" title="밤 10시 30분 넘어 장애 호출이 올 수 있어요">온콜 주간</span>
        <span class="pill">Day {{ store.career.day }}</span>
        <span class="pill time">{{ stamp() }}</span>
      </div>
    </header>

    <aside class="panel">
      <StatusChips />
      <p class="stats">
        <span v-for="id in statIds" :key="id">{{ statNames[id] }} {{ store.stats[id] }}</span>
      </p>

      <p v-if="hasOpenWork()" class="left-over">
        <GameIcon name="warn" /> 못 끝낸 업무: <b>{{ ticket?.title }}</b>
      </p>

      <ul class="acts">
        <li v-for="a in activities" :key="a.id">
          <button
            :class="{ urgent: a.remoteWork, done: !a.remoteWork && store.home.did.includes(a.id) }"
            :disabled="!!blockedReason(a)"
            :title="blockedReason(a) ?? a.desc"
            @click="run(a.id, $event)"
          >
            <span class="emoji"><GameIcon :name="a.icon" /></span>
            <span class="body">
              <strong>{{ a.label }}</strong>
              <small>{{ a.desc }}</small>
              <small v-if="activityEffects(a)" class="fx">{{ activityEffects(a) }}</small>
            </span>
            <span v-if="!a.remoteWork && store.home.did.includes(a.id)" class="check">✓</span>
          </button>
        </li>
      </ul>

      <button class="house-btn" @click="houseOpen = true">
        <GameIcon name="home" /> 집 알아보기
        <small>이사 · 보증금</small>
      </button>

      <button class="sleep" @click="sleep()">
        <GameIcon name="bed" /> 잠자기
        <small>내일 컨디션 +{{ recovery }}{{ recovery < 45 ? ' (늦게 자서 덜 회복)' : '' }}</small>
      </button>
    </aside>

    <HousePanel v-if="houseOpen" @close="houseOpen = false" @done="show" />

    <Transition name="toast">
      <p v-if="toast" class="toast">{{ toast }}</p>
    </Transition>
  </div>
</template>

<style scoped>
.home {
  position: relative;
  height: 100%;
  overflow: hidden;
  background: #e7eef5;
}
.room {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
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
@keyframes wiggle {
  25% {
    transform: rotate(-2deg);
  }
  60% {
    transform: rotate(1.5deg);
  }
}
.hud {
  position: absolute;
  top: 20px;
  left: 24px;
  right: 24px;
  display: flex;
  justify-content: space-between;
  pointer-events: none;
}
.hud-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px 8px 8px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(8px);
  box-shadow: var(--shadow);
}
.hud-box.right {
  padding: 8px;
  gap: 6px;
}
.hud-box div {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.hud-box strong {
  font-size: 14px;
}
.hud-box span {
  font-size: 12px;
  color: var(--muted);
}
.mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--sky-soft);
  font-size: 16px;
}
.pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  color: var(--text) !important;
  font-size: 13px !important;
  font-weight: 600;
}
.pill.time {
  background: var(--accent);
  color: #fff !important;
  font-variant-numeric: tabular-nums;
}
.panel {
  position: absolute;
  top: 84px;
  right: 24px;
  bottom: 24px;
  width: 340px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: var(--radius);
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
  box-shadow:
    var(--shadow),
    0 16px 40px rgba(14, 18, 23, 0.12);
  overflow-y: auto;
}
.stats {
  display: flex;
  gap: 12px;
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.left-over {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--warn-soft);
  font-size: 13px;
}
.acts {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.acts button {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.acts button:hover:not(:disabled) {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.acts button:disabled {
  cursor: default;
  opacity: 0.5;
}
.acts button.urgent {
  border-color: var(--warn);
}
.emoji {
  font-size: 20px;
  line-height: 1.2;
}
.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.body strong {
  font-size: 14px;
}
.body small {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.4;
}
.body .fx {
  color: var(--sky-strong);
  font-weight: 600;
}
.check {
  color: var(--ok);
  font-weight: 700;
}
.house-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.house-btn:hover {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.house-btn small {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
}
.sleep {
  /* Always in reach: the list above it is longer than a small screen. */
  position: sticky;
  bottom: 0;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 0;
  padding: 12px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.sleep:hover {
  background: #24282e;
}
.sleep small {
  font-size: 12px;
  font-weight: 400;
  color: var(--sky);
}
.toast {
  position: absolute;
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%);
  margin: 0;
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 13px;
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
}
</style>
