<script setup lang="ts">
import { computed, ref } from 'vue'
import FaceAvatar from '../FaceAvatar.vue'
import type { SlotSummary } from '../../game/slots'
import { careerText, sinceText, slotLook, slotName, slotPath } from '../../game/titleText'

/** One save slot on the title screen. Restarting and erasing ask once, inside the card. */
const props = defineProps<{ summary: SlotSummary; busy: boolean }>()
const emit = defineEmits<{ play: []; start: []; restart: []; erase: [] }>()

const asking = ref<'restart' | 'erase' | null>(null)
const look = computed(() => slotLook(props.summary))

function confirm() {
  const what = asking.value
  asking.value = null
  if (what === 'restart') emit('restart')
  if (what === 'erase') emit('erase')
}
</script>

<template>
  <article class="slot" :class="{ empty: summary.empty }" :aria-label="`슬롯 ${summary.slot}`">
    <p class="number">
      <span>슬롯 {{ summary.slot }}</span>
      <span v-if="!summary.empty" class="path" :class="summary.path ?? 'cto'">{{ slotPath(summary) }}</span>
    </p>

    <template v-if="summary.empty">
      <div class="who">
        <span class="blank" aria-hidden="true" />
        <div>
          <h3>빈 슬롯</h3>
          <p class="career">새 커리어를 시작할 수 있어요.</p>
        </div>
      </div>
      <div class="actions">
        <button class="primary" :disabled="busy" @click="emit('start')">새 게임</button>
      </div>
    </template>

    <template v-else>
      <div class="who">
        <FaceAvatar :look="look" :size="56" bg="#e4f2fb" :label="slotName(summary)" />
        <div>
          <h3>{{ slotName(summary) }}</h3>
          <p class="career">{{ careerText(summary) }}</p>
          <p v-if="summary.savedAt" class="saved">{{ sinceText(summary.savedAt) }}에 저장</p>
        </div>
      </div>

      <div v-if="asking" class="ask" role="alertdialog" :aria-label="asking === 'erase' ? '슬롯 지우기' : '처음부터'">
        <p v-if="asking === 'erase'">진행 · PC 파일 · 회사 DB 가 모두 사라지고 되돌릴 수 없어요.</p>
        <p v-else>처음부터 하면 이 슬롯의 진행이 모두 사라져요.</p>
        <div class="row">
          <button class="danger" :disabled="busy" @click="confirm">
            {{ asking === 'erase' ? '지우기' : '처음부터 하기' }}
          </button>
          <button class="quiet" @click="asking = null">취소</button>
        </div>
      </div>
      <div v-else class="actions">
        <button class="primary" :disabled="busy" @click="emit('play')">이어하기</button>
        <div class="row">
          <button class="quiet" :disabled="busy" @click="asking = 'restart'">처음부터</button>
          <button class="quiet" :disabled="busy" @click="asking = 'erase'">지우기</button>
        </div>
      </div>
    </template>
  </article>
</template>

<style scoped>
.slot {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 236px;
  padding: 18px 18px 16px;
  border: 1px solid rgba(143, 205, 240, 0.28);
  border-radius: var(--radius);
  background: rgba(10, 16, 23, 0.78);
  backdrop-filter: blur(8px);
  color: #fff;
}
.slot.empty {
  border-style: dashed;
  background: rgba(10, 16, 23, 0.5);
}
.number {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--sky);
}
/* The path the slot is on: an outline for the CTO path, filled once it has turned off it. */
.path {
  padding: 2px 8px;
  border: 1px solid rgba(143, 205, 240, 0.45);
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--sky);
}
.path:not(.cto) {
  background: var(--sky);
  border-color: var(--sky);
  color: #121417;
}
.who {
  display: flex;
  gap: 14px;
  align-items: center;
}
.blank {
  flex: none;
  width: 56px;
  height: 56px;
  border: 2px dashed rgba(143, 205, 240, 0.4);
  border-radius: 50%;
}
h3 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.career {
  margin: 3px 0 0;
  font-size: 14px;
  color: var(--sky);
}
.empty .career {
  color: rgba(228, 242, 251, 0.65);
}
.saved {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: rgba(228, 242, 251, 0.55);
}
.actions,
.ask {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ask p {
  margin: 0 0 4px;
  font-size: 13.5px;
  line-height: 1.55;
  color: #fff;
}
.row {
  display: flex;
  gap: 8px;
}
.row > button {
  flex: 1;
}
button {
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 14.5px;
  font-weight: 700;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary {
  background: var(--sky);
  color: #121417;
}
.primary:not(:disabled):hover {
  background: #a9daf5;
}
.quiet {
  background: transparent;
  border-color: rgba(143, 205, 240, 0.3);
  color: #e4f2fb;
  font-weight: 600;
}
.quiet:not(:disabled):hover {
  border-color: var(--sky);
}
.danger {
  background: #ff6b5e;
  color: #121417;
}
button:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
}
/* Stacked on a phone: cards only as tall as what they hold. */
@media (max-width: 760px) {
  .slot {
    min-height: 0;
    gap: 14px;
  }
}
</style>
