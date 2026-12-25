<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { store, totalUnread } from './game/store'
import { cast } from './data/blackCast'
import { rankName } from './game/career'
import OfficeScene from './components/OfficeScene.vue'
import HomeScene from './components/HomeScene.vue'
import ComputerScreen from './components/os/ComputerScreen.vue'
import DevPanel from './components/DevPanel.vue'
import VisitOverlay from './components/VisitOverlay.vue'
import IncidentBar from './components/IncidentBar.vue'
import ExamScreen from './components/ExamScreen.vue'
import InterviewScreen from './components/InterviewScreen.vue'
import InterviewPractice from './components/InterviewPractice.vue'
import ContestScreen from './components/ContestScreen.vue'
import CapstoneScreen from './components/CapstoneScreen.vue'
import BossScreen from './components/BossScreen.vue'
import EndingScreen from './components/EndingScreen.vue'
import FounderEnding from './components/FounderEnding.vue'
import PauseOverlay from './components/PauseOverlay.vue'
import IntroOverlay from './components/IntroOverlay.vue'
import LookEditor from './components/LookEditor.vue'
import TitleScreen from './components/title/TitleScreen.vue'
import ReferenceReader from './components/ReferenceReader.vue'
import PhoneNotice from './components/PhoneNotice.vue'
import CrashScreen from './components/CrashScreen.vue'
import SceneStage from './components/scene/SceneStage.vue'
import LetterForm from './components/LetterForm.vue'
import GoldenTime from './components/GoldenTime.vue'
import FxLayer from './components/FxLayer.vue'
import TypeFx from './components/TypeFx.vue'
import WeekendScreen from './components/WeekendScreen.vue'
import { fx } from './game/fx'
import { reader } from './game/reference'
import { gameReady } from './game/save'
import { startClock } from './game/clock'
import { conditionLevel } from './game/condition'
import { debugEnabled } from './game/debug'

/** The hell company's colours (style.css), only while playing a slot that is there. */
watch(
  () => cast.black && !store.title,
  (hell) => document.documentElement.classList.toggle('hell', hell),
  { immediate: true },
)

const unread = computed(() => totalUnread())

// Time starts once the day is restored or started.
void gameReady.then(startClock)

// A banner shows for a moment, then fades.
// The screen shakes once when an emergency breaks out (FxLayer draws the rest).
const shakeOn = ref(false)
watch(
  () => fx.shake,
  () => {
    shakeOn.value = false
    requestAnimationFrame(() => (shakeOn.value = true))
    setTimeout(() => (shakeOn.value = false), 600)
  },
)

let bannerTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => store.banner,
  (text) => {
    clearTimeout(bannerTimer)
    if (text) bannerTimer = setTimeout(() => (store.banner = null), 2600)
  },
)
</script>

<template>
  <div class="root" :class="{ shaking: shakeOn }">
    <OfficeScene
      v-show="store.view === 'office'"
      class="layer"
      :visible="store.view === 'office'"
      :unread="unread"
      :rank="rankName"
      :day="store.career.day"
      @enter="store.view = 'computer'"
    />
    <Transition name="screen">
      <ComputerScreen
        v-show="store.view === 'computer'"
        class="layer"
        :visible="store.view === 'computer'"
        @stand-up="store.view = store.home.at ? 'home' : 'office'"
      />
    </Transition>
    <HomeScene v-if="store.view === 'home'" class="layer" />
    <div class="fatigue" :class="conditionLevel" aria-hidden="true" />
    <IncidentBar />
    <GoldenTime />
    <ExamScreen />
    <InterviewScreen />
    <InterviewPractice />
    <ContestScreen />
    <CapstoneScreen />
    <BossScreen />
    <EndingScreen />
    <FounderEnding />
    <VisitOverlay />
    <WeekendScreen />
    <SceneStage />
    <LetterForm />
    <FxLayer />
    <TypeFx />
    <PauseOverlay />
    <IntroOverlay />
    <LookEditor />
    <ReferenceReader v-if="reader.open" />
    <TitleScreen />
    <PhoneNotice />
    <CrashScreen />
    <!-- 지옥회사: a drawn place in black, blood red and ember by its brightness (style.css html.hell .office-art) -->
    <svg width="0" height="0" class="defs" aria-hidden="true">
      <filter id="hellfire" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values=".3 .59 .11 0 0 .3 .59 .11 0 0 .3 .59 .11 0 0 0 0 0 1 0" />
        <feComponentTransfer>
          <feFuncR type="table" tableValues=".06 .28 .54 .72 .88" />
          <feFuncG type="table" tableValues=".02 .04 .06 .2 .46" />
          <feFuncB type="table" tableValues=".04 .1 .15 .28 .53" />
        </feComponentTransfer>
      </filter>
    </svg>
    <DevPanel v-if="debugEnabled" />
    <Transition name="banner">
      <div v-if="store.banner" class="banner" @click="store.banner = null">
        <p class="banner-kicker">{{ store.banner.kicker }}</p>
        <strong>{{ store.banner.title }}</strong>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.root {
  position: relative;
  height: 100vh;
  overflow: hidden;
}
.defs {
  position: absolute;
}
.root.shaking {
  animation: shake 0.45s ease-in-out;
}
@keyframes shake {
  0%,
  100% {
    transform: translate(0, 0);
  }
  20% {
    transform: translate(-6px, 2px);
  }
  40% {
    transform: translate(5px, -2px);
  }
  60% {
    transform: translate(-4px, 1px);
  }
  80% {
    transform: translate(3px, -1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .root.shaking {
    animation: none;
  }
}
.layer {
  position: absolute;
  inset: 0;
}
.fatigue {
  position: absolute;
  inset: 0;
  z-index: 40;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1.5s;
  background: radial-gradient(ellipse at center, transparent 55%, rgba(14, 18, 23, 0.45) 100%);
}
.fatigue.tired {
  opacity: 0.7;
}
.fatigue.exhausted {
  opacity: 1;
  animation: drowsy 6s ease-in-out infinite;
}
@keyframes drowsy {
  0%,
  80%,
  100% {
    background-color: transparent;
  }
  88% {
    background-color: rgba(14, 18, 23, 0.35);
  }
}
.banner {
  position: absolute;
  inset: 0;
  z-index: 50;
  display: grid;
  place-content: center;
  text-align: center;
  background: rgba(14, 18, 23, 0.82);
  color: #fff;
  cursor: pointer;
}
.banner-kicker {
  margin: 0 0 6px;
  font-size: 14px;
  color: var(--sky);
  letter-spacing: 0.04em;
}
.banner strong {
  font-size: 56px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.banner-enter-active,
.banner-leave-active {
  transition: opacity 0.5s ease;
}
.banner-enter-from,
.banner-leave-to {
  opacity: 0;
}
.screen-enter-active {
  transition:
    opacity 0.35s ease,
    transform 0.35s ease;
}
.screen-enter-from {
  opacity: 0;
  transform: scale(1.03);
}
</style>
