<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { bossScene as workScene, closeBossScene } from '../game/boss'
import { closeRematchScene, rematch, rematchScene } from '../game/rematch'
import { balance } from '../config/balance'
import { bossSprite } from '../game/hellArt'
import { artUrl } from '../game/sceneArt'
import { store } from '../game/store'
import RichText from './RichText.vue'

/** 보스전's full-screen moments (game/boss.ts): he appears, a trap springs, the player loses or wins. `practice`: a rematch's (game/rematch.ts). */
const props = defineProps<{ practice?: boolean }>()
const bossScene = props.practice ? rematchScene : workScene
const mind = computed(() => (props.practice ? rematch.mind : store.boss.mind))
const boss = computed(() => bossScene.boss)
const art = computed(() => artUrl(boss.value?.art))
/** Someone of the office without a picture of their own yet stands there as in the scenes. */
const MOOD = { intro: 'neutral', trap: 'angry', lose: 'angry', win: 'smile' } as const
const figure = computed(() =>
  !art.value && boss.value?.staff && bossScene.kind ? bossSprite(boss.value.staff, MOOD[bossScene.kind]) : undefined,
)
const line = ref(0)
const go = ref<HTMLButtonElement>()

const says = computed(() => {
  const b = boss.value
  if (!b) return ''
  if (bossScene.kind === 'intro') return b.intro[line.value] ?? ''
  if (bossScene.kind === 'trap') return bossScene.trap?.line ?? ''
  return bossScene.kind === 'win' ? b.win : b.lose
})
const HEAD = {
  intro: props.practice ? '보스 재도전' : '보스전',
  trap: '함정에 걸렸어요',
  lose: props.practice ? '졌어요' : '오늘은 졌어요',
  win: '이겼어요',
}
const button = computed(() => {
  if (bossScene.kind === 'intro') return line.value < (boss.value?.intro.length ?? 1) - 1 ? '다음' : '싸우기'
  return bossScene.kind === 'trap' ? '다시 붙기' : '닫기'
})

function next() {
  if (bossScene.kind === 'intro' && line.value < boss.value!.intro.length - 1) line.value++
  else if (props.practice) closeRematchScene()
  else closeBossScene()
}
watch(
  () => bossScene.kind,
  async (kind) => {
    line.value = 0
    if (!kind) return
    await nextTick()
    go.value?.focus()
  },
)
</script>

<template>
  <Transition name="boss">
    <div
      v-if="bossScene.kind && boss"
      class="screen"
      :class="[bossScene.kind, { standing: figure }]"
      role="dialog"
      aria-modal="true"
      :aria-label="HEAD[bossScene.kind]"
    >
      <img v-if="art" :key="`${bossScene.kind}${bossScene.hurts}`" :src="art" alt="" />
      <img v-else-if="figure" :key="`${bossScene.kind}${bossScene.hurts}-figure`" class="figure" :src="figure" alt="" />
      <div class="card">
        <small>{{ HEAD[bossScene.kind] }}</small>
        <h2>
          {{ boss.title }} <b>{{ boss.name }}</b>
        </h2>
        <p class="says" aria-live="polite">“{{ says }}”</p>
        <p v-if="bossScene.kind === 'intro' && line === boss.intro.length - 1" class="note">
          단계를 풀 때마다 체력이 깎여요. 보스가 시키는 대로만 하면 함정에 걸려 정신력을 잃어요. 모르는 명령을 쳐 보는
          것은 괜찮아요.
        </p>
        <template v-if="bossScene.kind === 'trap' && bossScene.trap">
          <p class="note"><RichText :text="bossScene.trap.lesson" /></p>
          <p class="cost">정신력 {{ mind }} / {{ balance.boss.mind }} · 망가진 것은 되돌려 뒀어요</p>
        </template>
        <p v-if="bossScene.kind === 'lose'" class="note">
          <template v-if="practice">바로 처음부터 다시 싸울 수 있어요.</template>
          <template v-else>
            내일 아침 처음부터 다시 싸워요. 걸렸던 함정은 터미널에서 <code>boss log</code> 로 다시 볼 수 있어요.
          </template>
        </p>
        <button ref="go" @click="next">{{ button }}</button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.screen {
  position: absolute;
  inset: 0;
  z-index: 60;
  overflow: hidden;
  color: var(--hell-ink);
  background: var(--hell-night);
}
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 70% 30%;
  animation: loom 0.7s cubic-bezier(0.2, 0.9, 0.3, 1);
}
.standing {
  background:
    radial-gradient(70% 60% at 74% 100%, var(--hell) 0%, transparent 70%),
    linear-gradient(165deg, var(--hell-night) 30%, var(--hell-deep) 100%);
}
img.figure {
  inset: auto 6% 0 auto;
  width: auto;
  max-width: 88%;
  height: 94%;
  object-fit: contain;
  object-position: 100% 100%;
}
.trap img {
  animation: strike 0.5s;
}
.win img:not(.figure) {
  filter: grayscale(1) brightness(0.45);
  transition: filter 1s;
}
.card {
  position: absolute;
  left: clamp(14px, 5vw, 72px);
  bottom: clamp(14px, 7vh, 72px);
  width: min(520px, calc(100% - 28px));
  max-height: calc(100% - 28px);
  overflow: auto;
  box-sizing: border-box;
  padding: 22px 24px;
  word-break: keep-all;
  background: color-mix(in srgb, var(--hell-night) 90%, transparent);
  border-left: 4px solid var(--hell);
}
small {
  color: var(--hell-dim);
  font-size: 13px;
}
h2 {
  margin: 4px 0 14px;
  font-size: 17px;
  font-weight: 500;
}
h2 b {
  display: block;
  font-size: 34px;
  line-height: 1.2;
}
.says {
  margin: 0;
  font-size: 18px;
  line-height: 1.6;
}
.note,
.cost {
  margin: 14px 0 0;
  padding-top: 12px;
  font-size: 15px;
  line-height: 1.6;
  border-top: 1px solid var(--hell);
}
.cost {
  padding: 0;
  border: 0;
  color: var(--hell-dim);
}
.note code,
.note :deep(.rt-code) {
  color: var(--hell-ink);
  background: var(--hell-deep);
}
button {
  margin-top: 18px;
  padding: 10px 26px;
  color: #fff;
  font: inherit;
  font-weight: 700;
  background: var(--hell);
  border: 0;
  cursor: pointer;
}
button:focus-visible {
  outline: 2px solid var(--hell-ink);
  outline-offset: 2px;
}
@keyframes loom {
  from {
    transform: scale(1.25);
    filter: brightness(3);
  }
}
@keyframes strike {
  0% {
    filter: brightness(3);
  }
  30% {
    transform: translateX(-18px) scale(1.04);
  }
  60% {
    transform: translateX(14px) scale(1.04);
  }
}
.boss-enter-active,
.boss-leave-active {
  transition: opacity 0.25s;
}
.boss-enter-from,
.boss-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  img,
  .trap img {
    animation: none;
  }
}
</style>
