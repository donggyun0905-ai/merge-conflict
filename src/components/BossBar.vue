<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { bossScene as workScene, fight as workFight, giveUp } from '../game/boss'
import { giveUpRematch } from '../game/practice'
import { rematchFight, rematchScene } from '../game/rematch'
import { balance } from '../config/balance'
import RichText from './RichText.vue'

/** 보스전 (game/boss.ts): the boss over the desktop — HP, his order now, and the player's 정신력. `practice`: a rematch's. */
const props = defineProps<{ practice?: boolean }>()
const bossScene = props.practice ? rematchScene : workScene
const fight = computed(() => (props.practice ? rematchFight.value : workFight.value))
const hearts = computed(() => Array.from({ length: balance.boss.mind }, (_, i) => i < (fight.value?.mind ?? 0)))

const shaking = ref(false)
watch(
  () => bossScene.hits,
  () => {
    shaking.value = false
    requestAnimationFrame(() => (shaking.value = true))
    setTimeout(() => (shaking.value = false), 500)
  },
)
/** A hit lands: for a moment he groans instead of giving the next order. */
const groan = ref('')
let quiet: ReturnType<typeof setTimeout> | undefined
watch(
  () => bossScene.hits,
  (n) => {
    const hurt = fight.value?.boss.hurt
    if (!hurt) return
    groan.value = hurt[n % hurt.length]!
    clearTimeout(quiet)
    quiet = setTimeout(() => (groan.value = ''), 2600)
  },
)

/** Retreat costs the day, so it asks once more on the same button. */
const sure = ref(false)
function retreat() {
  if (sure.value) {
    if (props.practice) giveUpRematch()
    else giveUp()
  }
  sure.value = !sure.value
}
</script>

<template>
  <section v-if="fight" class="boss" :class="{ shaking, lost: fight.lost }" aria-label="보스전">
    <div class="who">
      <small>{{ fight.boss.title }}</small>
      <strong>{{ fight.boss.name }}</strong>
    </div>
    <div class="mid">
      <div
        class="hp"
        role="progressbar"
        aria-label="보스 체력"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="fight.hp"
      >
        <i :style="{ width: `${fight.hp}%` }" />
        <span>{{ fight.step }} / {{ fight.steps }}</span>
      </div>
      <p aria-live="polite">“<RichText :text="groan || fight.line" />”</p>
    </div>
    <div class="mind" :aria-label="`정신력 ${fight.mind} / ${hearts.length}`">
      <small>정신력</small>
      <span><i v-for="(full, i) in hearts" :key="i" :class="{ full }" /></span>
      <button
        v-if="!fight.lost"
        :title="practice ? '이번 판은 지고, 바로 다시 싸울 수 있어요' : '오늘은 지고, 내일 아침 처음부터 다시 싸워요'"
        @click="retreat"
        @blur="sure = false"
      >
        {{ sure ? '정말요?' : '물러나기' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.boss {
  flex: none;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 18px;
  padding: 10px 18px;
  color: var(--hell-ink);
  background: var(--hell-night);
  border-bottom: 2px solid var(--hell);
}
.boss.shaking {
  animation: boss-hit 0.4s;
}
.boss.lost {
  filter: grayscale(0.8);
}
.who strong {
  display: block;
  font-size: 18px;
}
small {
  color: var(--hell-dim);
  font-size: 12px;
}
.hp {
  position: relative;
  height: 16px;
  background: var(--hell-deep);
  border: 1px solid var(--hell);
}
.hp i {
  display: block;
  height: 100%;
  background: var(--hell);
  transition: width 0.5s;
}
.hp span {
  position: absolute;
  inset: 0;
  text-align: center;
  font-size: 11px;
  line-height: 14px;
}
.mid p {
  margin: 6px 0 0;
  font-size: 14px;
  line-height: 1.4;
}
.mid :deep(.rt-code) {
  color: var(--hell-ink);
  background: var(--hell-deep);
}
.mind {
  text-align: right;
}
.mind span {
  display: flex;
  gap: 5px;
  margin-top: 4px;
}
.mind i {
  width: 14px;
  height: 14px;
  transform: rotate(45deg) scale(0.8);
  border: 1px solid var(--hell-ink);
}
.mind i.full {
  background: var(--hell-ink);
}
.mind button {
  margin-top: 5px;
  padding: 0;
  color: var(--hell-dim);
  font: inherit;
  font-size: 12px;
  text-decoration: underline;
  background: none;
  border: 0;
  cursor: pointer;
}
@keyframes boss-hit {
  25% {
    transform: translateX(-8px);
  }
  60% {
    transform: translateX(6px);
  }
}
@media (max-width: 700px) {
  .boss {
    gap: 10px;
    padding: 8px 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .boss.shaking {
    animation: none;
  }
}
</style>
