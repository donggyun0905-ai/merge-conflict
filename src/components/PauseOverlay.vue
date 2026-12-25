<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { togglePause } from '../game/clock'
import { stamp, store } from '../game/store'
import { backToTitle } from '../game/save'
import { pathLabel } from '../game/path'
import DifficultySetting from './DifficultySetting.vue'
import SoundSettings from './SoundSettings.vue'
import FxSettings from './FxSettings.vue'
import SceneSettings from './SceneSettings.vue'
import PlayStatsSetting from './PlayStatsSetting.vue'
import PlaytestExport from './PlaytestExport.vue'
import RestartDayButton from './RestartDayButton.vue'

/**
 * Esc pauses and resumes. Listening in the capture phase means the terminal or an editor under the cover
 * never sees the key, and nothing typed while paused reaches the game.
 */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.repeat) {
    // A full-screen program in the terminal (vim) takes Esc itself.
    const held = e.target instanceof Element && e.target.closest('[data-holds-keys]')
    if (held && !store.paused) return
    if (togglePause()) {
      e.preventDefault()
      e.stopPropagation()
    }
    return
  }
  const onCard = e.target instanceof Element && e.target.closest('.pause-card')
  if (store.paused && !onCard) {
    e.preventDefault()
    e.stopPropagation()
  }
}
// Focus leaves the terminal or editor, so the card's button takes Enter.
const resume = ref<HTMLButtonElement | null>(null)
const before = ref<Element | null>(null)
watch(
  () => store.paused,
  async (paused) => {
    if (paused) {
      before.value = document.activeElement
      await nextTick()
      resume.value?.focus()
    } else if (before.value instanceof HTMLElement) before.value.focus()
  },
)
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Transition name="pause">
    <div v-if="store.paused" class="cover" role="dialog" aria-label="일시정지">
      <div class="card pause-card">
        <p class="kicker">Day {{ store.career.day }} · {{ stamp() }} · {{ pathLabel() }}</p>
        <strong>일시정지</strong>
        <p class="sub">회사 시계가 멈췄어요. 진행 상황은 자동 저장돼 있어요.</p>
        <button ref="resume" class="resume" @click="togglePause">계속하기</button>
        <p class="hint"><kbd>Esc</kbd> 를 다시 눌러도 이어서 해요</p>
        <DifficultySetting class="settings" />
        <SoundSettings class="settings" />
        <FxSettings class="settings" />
        <SceneSettings class="settings" />
        <PlayStatsSetting class="settings" />
        <PlaytestExport class="settings" />
        <RestartDayButton class="settings" />
        <button class="to-title" @click="backToTitle">타이틀 화면으로</button>
        <a class="about" href="/about.html" target="_blank" rel="noopener">이 게임에 대해</a>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.cover {
  position: absolute;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  background: rgba(14, 18, 23, 0.6);
  backdrop-filter: blur(4px);
}
.card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* Many settings: on a short screen the card scrolls instead of running off it. */
  max-height: calc(100% - 32px);
  overflow-y: auto;
  align-items: center;
  padding: 28px 40px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  text-align: center;
}
.kicker {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
strong {
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.sub {
  margin: 0 0 10px;
  font-size: 14px;
  color: var(--muted);
}
.resume {
  padding: 10px 28px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.settings {
  margin-top: 14px;
}
.to-title {
  margin-top: 10px;
  padding: 8px 20px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}
.about {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--sky-strong);
}
.hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--muted);
}
kbd {
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 11px;
}
.pause-enter-active,
.pause-leave-active {
  transition: opacity 0.2s ease;
}
.pause-enter-from,
.pause-leave-to {
  opacity: 0;
}
</style>
