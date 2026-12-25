<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import TitleScene from './TitleScene.vue'
import SlotCard from './SlotCard.vue'
import NameForm from './NameForm.vue'
import GalleryScreen from './GalleryScreen.vue'
import DifficultySetting from '../DifficultySetting.vue'
import FxSettings from '../FxSettings.vue'
import SoundSettings from '../SoundSettings.vue'
import PlayStatsSetting from '../PlayStatsSetting.vue'
import { store } from '../../game/store'
import { cloud } from '../../game/cloud'
import { activeSlot, continueIn, eraseSlot, newGameIn } from '../../game/save'
import { slotSummaries } from '../../game/slots'
import type { SlotId, SlotSummary } from '../../game/slots'
import { firstTitleVisit } from '../../game/title'
import { installApp, pwa } from '../../game/pwa'

/**
 * The title screen: the night office, the name of the game, and the way in.
 * Game start lists the three save slots; each can be continued, restarted or erased.
 */
const page = ref<'menu' | 'slots' | 'gallery' | 'settings'>('menu')
const slots = ref<SlotSummary[]>(slotSummaries())
const naming = ref<{ slot: SlotId; fresh: boolean } | null>(null)
const busy = ref(false)
const notice = ref('')
const nameError = ref('')

// The very first visit opens on a merge conflict that resolves into the title.
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const first = store.title && firstTitleVisit()
const reveal = ref<'conflict' | 'done'>(first && !reduceMotion ? 'conflict' : 'done')
let revealTimer: ReturnType<typeof setTimeout> | undefined
const finishReveal = () => {
  clearTimeout(revealTimer)
  reveal.value = 'done'
}

const startButton = ref<HTMLButtonElement | null>(null)
const slotList = ref<HTMLElement | null>(null)

async function focusPage() {
  await nextTick()
  if (page.value === 'menu') startButton.value?.focus()
  else if (page.value === 'slots') slotList.value?.querySelector<HTMLButtonElement>('button')?.focus()
}

function openSlots() {
  slots.value = slotSummaries()
  notice.value = ''
  page.value = 'slots'
}

const blocked = '다른 탭에서 이 슬롯을 열고 있어요. 그 탭을 닫고 다시 해 주세요.'

async function play(s: SlotSummary) {
  if (!s.name) {
    nameError.value = ''
    naming.value = { slot: s.slot, fresh: false }
    return
  }
  busy.value = true
  await continueIn(s.slot)
  busy.value = false
}

function askName(slot: SlotId) {
  nameError.value = ''
  naming.value = { slot, fresh: true }
}

async function erase(s: SlotSummary) {
  busy.value = true
  const done = await eraseSlot(s.slot)
  busy.value = false
  slots.value = slotSummaries()
  notice.value = done ? `${s.slot}번 슬롯을 지웠어요.` : blocked
}

async function named(name: string, mode: 'black' | null = null) {
  const target = naming.value
  if (!target) return
  busy.value = true
  if (target.fresh) {
    if (!(await newGameIn(target.slot, name, mode))) nameError.value = blocked
  } else {
    await continueIn(target.slot, name)
    naming.value = null
  }
  busy.value = false
}

/** The name to suggest: an older save may already have one on the ranking board. */
const suggested = (slot: SlotId) => (slot === activeSlot ? (cloud.name ?? '') : '')

function onKey(e: KeyboardEvent) {
  if (!store.title) return
  if (reveal.value === 'conflict') {
    finishReveal()
    return
  }
  if (e.key === 'Escape' && !naming.value && (page.value === 'slots' || page.value === 'settings')) page.value = 'menu'
}

watch(page, focusPage)
watch(reveal, (r) => r === 'done' && focusPage())
watch(
  () => store.title,
  (open) => {
    if (!open) return
    page.value = 'menu'
    slots.value = slotSummaries()
  },
)
onMounted(() => {
  window.addEventListener('keydown', onKey)
  if (reveal.value === 'conflict') revealTimer = setTimeout(finishReveal, 2600)
  else void focusPage()
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
  clearTimeout(revealTimer)
})
</script>

<template>
  <Transition name="title">
    <div v-if="store.title" class="title-screen" @click="reveal === 'conflict' && finishReveal()">
      <TitleScene :draw="first && !reduceMotion" :dim="page === 'slots'" />
      <div class="shade" aria-hidden="true" />

      <main class="center" :class="{ 'on-slots': page === 'slots' }">
        <div class="heading">
          <pre
            v-if="reveal === 'conflict'"
            class="conflict"
            aria-hidden="true"
          ><span class="m">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</span>
<span class="w">Merge</span>
<span class="m">=======</span>
<span class="w">Conflict</span>
<span class="m">&gt;&gt;&gt;&gt;&gt;&gt;&gt; main</span></pre>
          <template v-else>
            <h1>Merge Conflict</h1>
            <p v-if="page === 'menu'" class="lead">
              인턴으로 입사해 CTO 가 되기까지. 진짜로 동작하는 Git · SQL · Linux · Python 으로 회사 일을 해결해요.
            </p>
          </template>
        </div>

        <nav v-if="reveal === 'done' && page === 'menu'" class="menu" aria-label="메뉴">
          <button ref="startButton" class="primary" @click="openSlots">게임 시작</button>
          <button class="quiet" @click="page = 'gallery'">갤러리</button>
          <button class="quiet" @click="page = 'settings'">설정</button>
          <button v-if="pwa.canInstall" class="quiet" @click="installApp">앱으로 설치</button>
          <a class="quiet" href="/about.html" target="_blank" rel="noopener">이 게임에 대해</a>
        </nav>

        <section v-if="reveal === 'done' && page === 'slots'" class="slots" aria-labelledby="slots-title">
          <div class="slots-head">
            <h2 id="slots-title">어느 슬롯에서 할까요?</h2>
            <p>슬롯마다 진행 · PC 파일 · 회사 DB 가 따로 저장돼요.</p>
          </div>
          <div ref="slotList" class="slot-list">
            <SlotCard
              v-for="s in slots"
              :key="s.slot"
              :summary="s"
              :busy="busy"
              @play="play(s)"
              @start="askName(s.slot)"
              @restart="askName(s.slot)"
              @erase="erase(s)"
            />
          </div>
          <p v-if="notice" class="notice" role="status">{{ notice }}</p>
          <button class="back" @click="page = 'menu'">뒤로</button>
        </section>

        <section v-if="reveal === 'done' && page === 'settings'" class="settings" aria-label="설정">
          <DifficultySetting />
          <SoundSettings />
          <FxSettings />
          <PlayStatsSetting />
          <button class="back" @click="page = 'menu'">뒤로</button>
        </section>
      </main>

      <GalleryScreen v-if="page === 'gallery'" @close="page = 'menu'" />

      <NameForm
        v-if="naming"
        :key="naming.slot"
        :slot-number="naming.slot"
        :fresh="naming.fresh"
        :initial="naming.fresh ? '' : suggested(naming.slot)"
        :busy="busy"
        :error="nameError"
        @done="named"
        @cancel="naming = null"
      />
    </div>
  </Transition>
</template>

<style scoped>
.title-screen {
  position: absolute;
  inset: 0;
  z-index: 90;
  overflow: hidden;
  color: #fff;
  background: #0b1119;
}
/* Darkens the sky behind the words without hiding the scene. */
.shade {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 60% 48% at 50% 42%, rgba(7, 11, 16, 0.62), rgba(7, 11, 16, 0) 100%);
  pointer-events: none;
}
.center {
  position: relative;
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* Not cut off at the top when it is taller than the screen. */
  justify-content: safe center;
  gap: 36px;
  padding: 40px 20px 56px;
  text-align: center;
}
.center.on-slots {
  justify-content: flex-start;
  gap: 22px;
  padding-top: 7vh;
}
h1 {
  margin: 0;
  font-size: clamp(52px, 9.5vw, 128px);
  font-weight: 800;
  line-height: 0.95;
  letter-spacing: -0.045em;
  text-shadow: 0 6px 40px rgba(7, 11, 16, 0.6);
  animation: settle 0.7s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.on-slots h1 {
  font-size: clamp(34px, 5vw, 56px);
  animation: none;
}
@keyframes settle {
  from {
    opacity: 0;
    letter-spacing: 0.04em;
    filter: blur(6px);
  }
}
.lead {
  max-width: 34em;
  margin: 18px auto 0;
  font-size: clamp(15px, 1.6vw, 18px);
  line-height: 1.6;
  color: rgba(228, 242, 251, 0.82);
}
/* The first-visit conflict block: marker lines come in, then give way to the title. */
.conflict {
  margin: 0;
  font-family: var(--mono);
  font-size: clamp(16px, 2.2vw, 26px);
  line-height: 1.5;
  text-align: left;
}
.conflict span {
  display: block;
  opacity: 0;
  animation: line-in 0.3s ease-out forwards;
}
.conflict span:nth-child(2) {
  animation-delay: 0.15s;
}
.conflict span:nth-child(3) {
  animation-delay: 0.3s;
}
.conflict span:nth-child(4) {
  animation-delay: 0.45s;
}
.conflict span:nth-child(5) {
  animation-delay: 0.6s;
}
.conflict .m {
  color: #ff6b5e;
}
.conflict .w {
  font-family: 'Pretendard Variable', Pretendard, system-ui, sans-serif;
  font-size: 1.9em;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
@keyframes line-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(280px, 100%);
}
.menu > * {
  display: grid;
  place-items: center;
  min-height: 52px;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}
.primary {
  border: none;
  background: var(--sky);
  color: #121417;
}
.primary:hover {
  background: #a9daf5;
}
.quiet {
  border: 1px solid rgba(143, 205, 240, 0.35);
  background: rgba(7, 11, 16, 0.35);
  color: #e4f2fb;
}
.quiet:hover {
  border-color: var(--sky);
}
.slots {
  width: min(960px, 100%);
}
.slots-head h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
}
.slots-head p {
  margin: 6px 0 0;
  font-size: 14.5px;
  color: rgba(228, 242, 251, 0.75);
}
.slot-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 20px;
  text-align: left;
}
.notice {
  margin: 14px 0 0;
  font-size: 14px;
  color: var(--sky);
}
.settings {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: min(620px, 100%);
  padding: 20px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(7, 11, 16, 0.5);
}
.settings > fieldset {
  width: 100%;
  max-width: none;
}
.settings .back {
  margin-top: 6px;
  border-color: var(--line);
  background: var(--surface);
  color: var(--text);
}
.back {
  margin-top: 18px;
  min-height: 40px;
  padding: 0 22px;
  border: 1px solid rgba(143, 205, 240, 0.35);
  border-radius: var(--radius-sm);
  background: rgba(7, 11, 16, 0.45);
  color: #e4f2fb;
  font: inherit;
  font-size: 14.5px;
  font-weight: 600;
  cursor: pointer;
}
.title-screen :focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}
.title-leave-active {
  transition: opacity 0.45s ease;
}
.title-leave-to {
  opacity: 0;
}
@media (max-width: 760px) {
  .slot-list {
    grid-template-columns: 1fr;
  }
  .center.on-slots {
    padding-top: 28px;
  }
}
@media (prefers-reduced-motion: reduce) {
  h1,
  .conflict span {
    animation: none;
    opacity: 1;
  }
  .title-leave-active {
    transition: none;
  }
}
</style>
