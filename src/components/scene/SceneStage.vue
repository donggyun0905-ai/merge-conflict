<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { blackLead, bossLooks, staffLooks } from '../../data/looks'
import type { Look, Mark, Mood } from '../../data/looks'
import { deptById, roomName, staffById } from '../../data/staff'
import { playerLook } from '../../game/look'
import { advance, choose, prefersReducedMotion, skipScene, stage } from '../../game/scene'
import { spriteUrl } from '../../game/sceneArt'
import { hellFace, hellSprite } from '../../game/hellArt'
import CodeText from '../CodeText.vue'
import HellFace from '../HellFace.vue'
import { cast } from '../../data/blackCast'
import type { ActorId, Spot } from '../../game/scene'
import { store } from '../../game/store'
import { playClip, preloadClips, readLine, stopClip, stopReading, voiceLetter, voiceLine } from '../../game/voice'
import BossAvatar from '../BossAvatar.vue'
import FaceAvatar from '../FaceAvatar.vue'
import PersonFigure from './PersonFigure.vue'
import ScenePlace from './ScenePlace.vue'

/** Draws the scene being played (game/scene.ts): the place, the people, the line and the choices. */

const reduced = prefersReducedMotion()
const LEFT: Record<Spot, string> = { offLeft: '-14%', left: '24%', center: '50%', right: '76%', offRight: '114%' }

const lookOf = (id: ActorId): { look: Look; mark?: Mark } => {
  if (id === 'player') return { look: playerLook.value }
  const lead = id === 'angel' ? blackLead() : null
  if (lead) return { look: lead, mark: lead.mark }
  if (id === 'angel' || id === 'devil') return { look: bossLooks[id], mark: bossLooks[id].mark }
  return { look: staffLooks[id] }
}
const bossOf = (id: ActorId) => (id === 'devil' || (id === 'angel' && !blackLead()) ? id : null)
/** The round avatar's background: the player's own sky blue, else their department's color. */
const bgOf = (id: ActorId) => (id === 'player' ? '#e4f2fb' : deptById[staffById[id].dept].color)
const nameOf = (id: ActorId) => (id === 'player' ? (store.profile.name ?? '나') : roomName(id))
const actors = computed(() =>
  Object.entries(stage.actors)
    .map(([id, a]) => ({ id: id as ActorId, ...a! }))
    // On a picture backdrop the scene is seen through the player's eyes.
    .filter((a) => !((stage.still || cast.black) && a.id === 'player')),
)
/** A person's standing picture: on a picture backdrop at the head office, always at the hell company; else drawn. */
const spriteOf = (id: ActorId, mood: Mood) =>
  cast.black ? hellSprite(id, mood) : stage.still ? spriteUrl(id, mood) : undefined

// Recorded voices load as the scene starts, so none waits on a download when its line comes.
watch(
  () => stage.scene,
  (s) => s && preloadClips(s.steps, cast.black),
  { immediate: true },
)

// ── The line, typed out a few letters at a time ──
const shown = ref(0)
let typer: ReturnType<typeof setInterval> | undefined
const fullText = computed(() => stage.line?.text ?? '')
const typed = computed(() => fullText.value.slice(0, shown.value))
const done = computed(() => shown.value >= fullText.value.length)
watch(
  () => stage.line,
  (line) => {
    clearInterval(typer)
    shown.value = reduced ? (line?.text.length ?? 0) : 0
    if (!line) return stopClip()
    if (reduced) return voiceLine(line.who, line.text, line.voice)
    // A recorded voice: the line types out along with it (and no notes). Else notes or the browser's speech.
    const ms = playClip(line.who, line.voice)
    if (!ms) readLine(line.who, line.text)
    const letters = [...line.text]
    const every = ms ? Math.min(110, Math.max(28, (ms * 0.8) / letters.length)) : 28
    typer = setInterval(() => {
      // The person talks while their line types out.
      if (!ms) voiceLetter(line.who, letters[shown.value] ?? '', shown.value)
      shown.value += 1
      if (shown.value >= line.text.length) clearInterval(typer)
    }, every)
  },
)
/** A click finishes the line first, then moves on. */
function next() {
  if (!stage.line) return
  if (!done.value) {
    clearInterval(typer)
    shown.value = fullText.value.length
  } else advance()
}

// ── Effects ──
const shaking = ref(false)
const flashing = ref(false)
watch(
  () => stage.effect?.n,
  async () => {
    const e = stage.effect
    if (!e) return
    const flag = e.kind === 'shake' ? shaking : flashing
    flag.value = false
    await nextTick()
    flag.value = true
    setTimeout(() => (flag.value = false), 500)
  },
)

const choicesEl = ref<HTMLElement | null>(null)
watch(
  () => stage.choices,
  async (c) => {
    if (!c) return
    await nextTick()
    choicesEl.value?.querySelector('button')?.focus()
  },
)

function onKey(e: KeyboardEvent) {
  if (!stage.scene) return
  // Nothing under the scene hears the keyboard while it plays.
  e.stopPropagation()
  if (stage.choices) {
    const n = Number(e.key)
    if (n >= 1 && n <= stage.choices.length) {
      e.preventDefault()
      choose(n - 1)
    }
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    next()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    skipScene()
  }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
watch(
  () => stage.scene,
  (s) => !s && stopReading(),
)
onUnmounted(() => {
  window.removeEventListener('keydown', onKey, true)
  clearInterval(typer)
})
</script>

<template>
  <div
    v-if="stage.scene"
    class="scene"
    :class="{
      shaking: shaking && !reduced,
      tint: shaking && reduced,
      reduced,
      replay: stage.replay,
      still: stage.still,
      hell: cast.black,
    }"
    role="dialog"
    :aria-label="stage.scene.title"
    @click="next"
  >
    <Transition name="place" mode="out-in">
      <ScenePlace :key="stage.place" :place="stage.place" class="place" />
    </Transition>

    <Transition name="place">
      <figure v-if="stage.art" :key="stage.art.id" class="art">
        <img :src="stage.art.url" :alt="stage.art.caption ?? stage.scene.title" />
        <figcaption v-if="stage.art.caption">{{ stage.art.caption }}</figcaption>
      </figure>
    </Transition>

    <div v-if="!stage.art" class="actors">
      <div
        v-for="a in actors"
        :key="a.id"
        class="actor"
        :class="{ speaking: stage.line?.who === a.id }"
        :style="{ left: LEFT[a.spot] }"
      >
        <img v-if="spriteOf(a.id, a.mood)" class="sprite" :src="spriteOf(a.id, a.mood)" :alt="nameOf(a.id)" />
        <PersonFigure
          v-else
          v-bind="lookOf(a.id)"
          :mood="a.mood"
          :gesture="a.gesture"
          :facing="a.facing"
          :walking="a.walking"
        />
      </div>
    </div>

    <figure v-if="stage.board" class="board" @click.stop>
      <figcaption>
        <b>{{ stage.board.title }}</b> {{ stage.board.note }}
      </figcaption>
      <pre><CodeText :code="stage.board.code" /></pre>
    </figure>

    <div v-if="flashing" class="flash" :class="{ soft: reduced }" aria-hidden="true" />

    <button v-if="stage.canSkip && !stage.skipping" class="skip" @click.stop="skipScene">
      건너뛰기 <kbd>Esc</kbd>
    </button>

    <section v-if="stage.line || stage.choices" class="box" aria-live="polite" @click.stop="next">
      <template v-if="stage.line">
        <header>
          <HellFace v-if="hellFace(stage.line.who)" :src="hellFace(stage.line.who)!" size="38" />
          <BossAvatar
            v-else-if="bossOf(stage.line.who)"
            :boss="bossOf(stage.line.who)!"
            :mood="stage.actors[stage.line.who]?.mood"
            size="38"
          />
          <FaceAvatar
            v-else
            :look="lookOf(stage.line.who).look"
            :mood="stage.actors[stage.line.who]?.mood"
            :bg="bgOf(stage.line.who)"
            size="38"
          />
          <strong>{{ nameOf(stage.line.who) }}</strong>
        </header>
        <p class="text">
          {{ typed }}<span class="rest" aria-hidden="true">{{ fullText.slice(typed.length) }}</span>
        </p>
        <p class="hint" :class="{ ready: done }">클릭 · Enter</p>
      </template>
      <div v-else-if="stage.choices" ref="choicesEl" class="choices" @click.stop>
        <p v-if="stage.limit" class="limit" :class="{ last: stage.limit.left <= 10 }" role="timer">
          <span><i :style="{ width: `${(stage.limit.left / stage.limit.total) * 100}%` }" /></span>
          <b>{{ Math.ceil(stage.limit.left) }}초</b>
        </p>
        <button v-for="(c, i) in stage.choices" :key="c.id" @click="choose(i)">
          <kbd>{{ i + 1 }}</kbd> {{ c.label }}
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.scene {
  position: fixed;
  inset: 0;
  z-index: 75;
  overflow: hidden;
  background: #121417;
  user-select: none;
}
.place {
  position: absolute;
  inset: 0;
}
/* Played again from the album, above the title screen. */
.replay {
  z-index: 95;
}
.art {
  position: absolute;
  inset: 0;
  margin: 0;
  background: #121417;
}
.art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.art figcaption {
  position: absolute;
  top: 18px;
  left: 18px;
  padding: 6px 12px;
  border-radius: 10px;
  background: rgba(18, 20, 23, 0.6);
  color: #fff;
  font-size: 13px;
}
.place-enter-active,
.place-leave-active {
  transition: opacity 0.25s ease;
}
.place-enter-from,
.place-leave-to {
  opacity: 0;
}
.actors {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.actor {
  position: absolute;
  bottom: 9%;
  width: clamp(110px, 15vw, 200px);
  aspect-ratio: 100 / 230;
  translate: -50% 0;
  transition: left 0.9s linear;
}
.reduced .actor {
  transition: none;
}
/* On a picture backdrop people do not walk: they fade in where they stand. */
.still .actor {
  transition: none;
  animation: appear 0.35s ease-out;
}
.reduced.still .actor {
  animation: none;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
/* Standing pictures are bigger than the drawn figures and stand on the bottom edge. */
.still .actor:has(.sprite),
.hell .actor:has(.sprite) {
  bottom: 0;
  width: clamp(240px, 30vw, 460px);
  aspect-ratio: 2 / 3;
}
.hell .place {
  filter: url('#hellfire') brightness(0.8);
}
.sprite {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center bottom;
}
.actor.speaking {
  z-index: 1;
}
.shaking {
  animation: shake 0.45s cubic-bezier(0.36, 0.07, 0.19, 0.97);
}
@keyframes shake {
  10%,
  90% {
    transform: translateX(-2px);
  }
  20%,
  80% {
    transform: translateX(4px);
  }
  30%,
  50%,
  70% {
    transform: translateX(-8px);
  }
  40%,
  60% {
    transform: translateX(8px);
  }
}
/* With reduced motion a shake is a short red tint instead. */
.tint::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(255, 107, 94, 0.18);
  pointer-events: none;
}
.flash {
  position: absolute;
  inset: 0;
  background: #fff;
  pointer-events: none;
  animation: flash 0.45s ease-out forwards;
}
.flash.soft {
  background: #e4f2fb;
}
@keyframes flash {
  from {
    opacity: 0.85;
  }
  to {
    opacity: 0;
  }
}
.board {
  position: absolute;
  z-index: 2;
  top: 64px;
  left: 50%;
  width: min(640px, calc(100% - 32px));
  max-height: calc(100% - 270px);
  margin: 0;
  overflow: auto;
  translate: -50% 0;
  border: 1px solid var(--sky-strong);
  border-radius: 12px;
  background: #121417;
  color: #e8edf2;
  box-shadow: 0 18px 50px rgba(14, 18, 23, 0.45);
  user-select: text;
}
.board figcaption {
  padding: 11px 16px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
  color: #c9d1d9;
  font-size: 13.5px;
}
.board figcaption b {
  display: block;
  color: #fff;
  font-size: 15px;
}
.board pre {
  margin: 0;
  padding: 13px 16px 15px;
  font-family: var(--mono);
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
}
.hell .board {
  border-color: var(--hell);
  background: var(--hell-night);
}
.skip {
  position: absolute;
  z-index: 2;
  top: 18px;
  right: 18px;
  padding: 7px 12px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 10px;
  background: rgba(18, 20, 23, 0.6);
  color: #fff;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.box {
  position: absolute;
  /* Above the people: whoever stands in front of the box never hides the line. */
  z-index: 2;
  left: 50%;
  bottom: 24px;
  width: min(760px, calc(100% - 32px));
  min-height: 132px;
  translate: -50% 0;
  padding: 16px 20px 14px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 18px 50px rgba(14, 18, 23, 0.35);
  cursor: pointer;
}
.box header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.box strong {
  font-size: 15px;
}
.text {
  margin: 0;
  font-size: 17px;
  line-height: 1.65;
  min-height: 2.2em;
}
/* The rest of the line holds its place, so the box does not jump while typing. */
.rest {
  visibility: hidden;
}
.hint {
  margin: 6px 0 0;
  text-align: right;
  font-size: 12px;
  color: var(--faint);
  opacity: 0;
}
.hint.ready {
  opacity: 1;
}
.choices {
  display: grid;
  gap: 8px;
  cursor: default;
}
.limit {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.limit span {
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: rgba(127, 127, 127, 0.3);
}
.limit i {
  display: block;
  height: 100%;
  background: var(--sky-strong);
}
.hell .limit i,
.limit.last i {
  background: var(--devil);
}
.limit.last b {
  color: var(--devil);
}
.choices button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}
.choices button:hover,
.choices button:focus-visible {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
  outline: none;
}
kbd {
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 11px;
  color: var(--muted);
}
.skip kbd {
  border-color: rgba(255, 255, 255, 0.3);
  background: transparent;
  color: #fff;
}
</style>
