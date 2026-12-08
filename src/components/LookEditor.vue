<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import {
  accessories,
  accessoryUnlocked,
  hairColors,
  hairStyles,
  outfitColors,
  outfitUnlocked,
  outfits,
  skins,
} from '../data/looks'
import { rankById } from '../data/ranks'
import { boughtLooks, closeLook, hardCleared, lookEditor, playerLook, setLook } from '../game/look'
import { won } from '../game/wallet'
import { store } from '../game/store'
import PlayerAvatar from './PlayerAvatar.vue'

// Focus the mirror when it opens, so Esc closes it and the keyboard can move through the parts.
const done = ref<HTMLButtonElement | null>(null)
const lockedWhy = (o: (typeof outfits)[number]) =>
  o.price
    ? `다티몰 옷 · 소품에서 살 수 있어요 (${won(o.price)})`
    : o.hard
      ? `하드 업무를 ${o.hard}개 끝내면 입을 수 있어요`
      : `${rankById[o.from].name}부터 입을 수 있어요`
const outfitOpen = (o: (typeof outfits)[number]) =>
  outfitUnlocked(o.id, store.career.rank, hardCleared(), boughtLooks())
const accessoryOpen = (a: (typeof accessories)[number]) => accessoryUnlocked(a.id, boughtLooks())
watch(
  () => lookEditor.open,
  async (open) => {
    if (!open) return
    await nextTick()
    done.value?.focus()
  },
)

const swatchNames: Record<string, string> = {
  '#ffe3cc': '밝은 피부',
  '#f1c9a5': '중간 피부',
  '#d9a47c': '구릿빛 피부',
  '#a8714f': '짙은 피부',
  '#121417': '검정',
  '#3b2a20': '흑갈색',
  '#7a4a2a': '갈색',
  '#c99a5b': '밝은 갈색',
  '#9aa4ae': '회색',
  '#2f8fd0': '파랑',
  '#7fbde6': '하늘색',
  '#5a6672': '짙은 회색',
  '#f7f9fb': '흰색',
  '#e4f2fb': '연하늘',
}
</script>

<template>
  <Transition name="look">
    <div v-if="lookEditor.open" class="veil" @keydown.esc.stop="closeLook">
      <section class="mirror" role="dialog" aria-labelledby="look-title">
        <div class="preview">
          <PlayerAvatar :size="168" />
          <p class="rank">{{ rankById[store.career.rank].name }} 개발자</p>
          <p class="note">옷은 진급할 때마다 하나씩 열려요. 다티몰에서 사는 옷 · 소품도 있어요.</p>
        </div>

        <div class="parts">
          <h2 id="look-title">거울 앞에서</h2>

          <div class="row">
            <span class="label">피부</span>
            <div class="swatches">
              <button
                v-for="c in skins"
                :key="c"
                class="swatch"
                :style="{ background: c }"
                :aria-label="swatchNames[c]"
                :aria-pressed="playerLook.skin === c"
                @click="setLook({ skin: c })"
              />
            </div>
          </div>

          <div class="row">
            <span class="label">머리</span>
            <div class="chips">
              <button
                v-for="h in hairStyles"
                :key="h.id"
                :aria-pressed="playerLook.hair === h.id"
                @click="setLook({ hair: h.id })"
              >
                {{ h.name }}
              </button>
            </div>
          </div>

          <div class="row">
            <span class="label">머리 색</span>
            <div class="swatches">
              <button
                v-for="c in hairColors"
                :key="c"
                class="swatch"
                :style="{ background: c }"
                :aria-label="swatchNames[c]"
                :aria-pressed="playerLook.hairColor === c"
                @click="setLook({ hairColor: c })"
              />
            </div>
          </div>

          <div class="row">
            <span class="label">옷</span>
            <div class="chips">
              <button
                v-for="o in outfits"
                :key="o.id"
                :aria-pressed="playerLook.outfit === o.id"
                :disabled="!outfitOpen(o)"
                :title="outfitOpen(o) ? undefined : lockedWhy(o)"
                @click="setLook({ outfit: o.id })"
              >
                {{ o.name }}
                <small v-if="!outfitOpen(o)">{{
                  o.price ? '다티몰' : o.hard ? `하드 ${o.hard}` : rankById[o.from].name
                }}</small>
              </button>
            </div>
          </div>

          <div class="row">
            <span class="label">옷 색</span>
            <div class="swatches">
              <button
                v-for="c in outfitColors"
                :key="c"
                class="swatch"
                :style="{ background: c }"
                :aria-label="swatchNames[c]"
                :aria-pressed="playerLook.outfitColor === c"
                @click="setLook({ outfitColor: c })"
              />
            </div>
          </div>

          <div class="row">
            <span class="label">소품</span>
            <div class="chips">
              <button
                v-for="a in accessories"
                :key="a.id"
                :aria-pressed="playerLook.accessory === a.id"
                :disabled="!accessoryOpen(a)"
                :title="accessoryOpen(a) ? undefined : `다티몰 옷 · 소품에서 살 수 있어요 (${won(a.price ?? 0)})`"
                @click="setLook({ accessory: a.id })"
              >
                {{ a.name }}
                <small v-if="!accessoryOpen(a)">다티몰</small>
              </button>
            </div>
          </div>

          <footer>
            <button ref="done" class="done" @click="closeLook">이대로 할게요</button>
          </footer>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(14, 18, 23, 0.55);
  backdrop-filter: blur(4px);
}
.mirror {
  display: grid;
  grid-template-columns: 220px 1fr;
  width: min(720px, 100%);
  max-height: 100%;
  overflow: hidden;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.35);
}
.preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 24px 16px;
  background: #121417;
  color: #fff;
}
.rank {
  margin: 14px 0 0;
  font-weight: 700;
}
.note {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  text-align: center;
}
.parts {
  padding: 20px 24px;
  overflow-y: auto;
}
h2 {
  margin: 0 0 12px;
  font-size: 20px;
}
.row {
  display: grid;
  grid-template-columns: 64px 1fr;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
}
.label {
  font-size: 13px;
  color: var(--muted);
}
.swatches,
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.swatch {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 2px solid var(--line);
  border-radius: 50%;
  cursor: pointer;
}
.swatch[aria-pressed='true'] {
  outline: 3px solid var(--sky-strong);
  outline-offset: 1px;
}
.chips button {
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.chips button[aria-pressed='true'] {
  border-color: #121417;
  background: #121417;
  color: #fff;
}
.chips button:disabled {
  color: var(--faint);
  cursor: not-allowed;
}
.chips small {
  margin-left: 3px;
  font-size: 11px;
}
footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 14px;
}
.done {
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
@media (max-width: 640px) {
  .mirror {
    grid-template-columns: 1fr;
  }
}
.look-enter-active,
.look-leave-active {
  transition: opacity 0.25s;
}
.look-enter-from,
.look-leave-to {
  opacity: 0;
}
</style>
