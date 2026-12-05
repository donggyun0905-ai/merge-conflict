<script setup lang="ts">
import { computed, watch } from 'vue'
import { store, totalUnread } from './game/store'
import { rankName } from './game/career'
import OfficeScene from './components/OfficeScene.vue'
import HomeScene from './components/HomeScene.vue'
import ComputerScreen from './components/os/ComputerScreen.vue'
import DevPanel from './components/DevPanel.vue'
import VisitOverlay from './components/VisitOverlay.vue'
import IncidentBar from './components/IncidentBar.vue'
import ExamScreen from './components/ExamScreen.vue'
import InterviewScreen from './components/InterviewScreen.vue'
import ContestScreen from './components/ContestScreen.vue'
import CapstoneScreen from './components/CapstoneScreen.vue'
import EndingScreen from './components/EndingScreen.vue'
import PauseOverlay from './components/PauseOverlay.vue'
import IntroOverlay from './components/IntroOverlay.vue'
import LookEditor from './components/LookEditor.vue'
import TitleScreen from './components/title/TitleScreen.vue'
import ReferenceReader from './components/ReferenceReader.vue'
import PhoneNotice from './components/PhoneNotice.vue'
import CrashScreen from './components/CrashScreen.vue'
import SceneStage from './components/scene/SceneStage.vue'
import LetterForm from './components/LetterForm.vue'
import { reader } from './game/reference'
import { gameReady } from './game/save'
import { startClock } from './game/clock'
import { conditionLevel } from './game/condition'
import { debugEnabled } from './game/debug'

const unread = computed(() => totalUnread())

// Time starts once the day is restored or started.
void gameReady.then(startClock)

// A banner shows for a moment, then fades.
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
  <div class="root">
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
    <ExamScreen />
    <InterviewScreen />
    <ContestScreen />
    <CapstoneScreen />
    <EndingScreen />
    <VisitOverlay />
    <SceneStage />
    <LetterForm />
    <PauseOverlay />
    <IntroOverlay />
    <LookEditor />
    <ReferenceReader v-if="reader.open" />
    <TitleScreen />
    <PhoneNotice />
    <CrashScreen />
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
