<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { deskItems, STICKER_MAX, stickerById } from '../../data/deskItems'
import {
  clearSlot,
  deskSlots,
  deskUi,
  fits,
  ownedStickers,
  ownsDesk,
  placeDesk,
  removeSticker,
  setDeskColor,
  stickersAllowed,
} from '../../game/desk'
import type { PlaceSlot } from '../../game/desk'
import { onBlack } from '../../game/black'
import { store } from '../../game/store'

/** 책상 꾸미기 (8-5): which thing goes where, the desk color, stickers on the drawer. */
const emit = defineEmits<{ close: [] }>()

const slotNames: Record<PlaceSlot, string> = {
  left: '책상 왼쪽',
  right: '책상 오른쪽',
  monitor: '모니터 위',
  wall: '벽',
  shelf: '선반',
}

const owned = computed(() => deskItems.filter((i) => ownsDesk(i.id)))
const rows = computed(() =>
  deskSlots().map((slot) => ({
    slot,
    now: store.desk.placed[slot],
    choices: owned.value.filter((i) => i.slot !== 'color' && i.slot !== 'sticker' && fits(i, slot)),
  })),
)
const colors = computed(() => owned.value.filter((i) => i.slot === 'color'))
const stickers = computed(() => (stickersAllowed() ? ownedStickers() : []))
const nothing = computed(() => owned.value.length === 0)

function put(id: string, slot: PlaceSlot) {
  if (store.desk.placed[slot] === id) clearSlot(slot)
  else placeDesk(id, slot)
}
function pickSticker(id: string) {
  deskUi.sticking = deskUi.sticking === id ? null : id
}
function close() {
  deskUi.sticking = null
  emit('close')
}
onBeforeUnmount(() => (deskUi.sticking = null))
</script>

<template>
  <div class="desk-panel" role="dialog" aria-label="책상 꾸미기">
    <p class="title">책상 꾸미기 <small v-if="onBlack()">(자회사 책상은 좁아서 세 자리뿐)</small></p>
    <p v-if="nothing" class="empty">
      아직 놓을 물건이 없어요. PC 의 다티몰 <b>책상</b> 분류에서 사거나, 동료와 인연 100 이 되면 선물을 받아요.
    </p>

    <template v-else>
      <div v-for="r in rows" :key="r.slot" class="row">
        <span class="slot">{{ slotNames[r.slot] }}</span>
        <div class="chips">
          <button
            v-for="i in r.choices"
            :key="i.id"
            class="chip"
            :class="{ on: r.now === i.id }"
            :aria-pressed="r.now === i.id"
            @click="put(i.id, r.slot)"
          >
            {{ i.name }}
          </button>
          <span v-if="!r.choices.length" class="none">놓을 물건 없음</span>
        </div>
      </div>

      <div v-if="colors.length" class="row">
        <span class="slot">책상 색</span>
        <div class="chips">
          <button class="chip" :class="{ on: !store.desk.color }" @click="setDeskColor(null)">기본 (검정)</button>
          <button
            v-for="c in colors"
            :key="c.id"
            class="chip"
            :class="{ on: store.desk.color === c.id }"
            @click="setDeskColor(c.id)"
          >
            <span class="swatch" :style="{ background: c.color }" />{{ c.name.replace(/^책상 상판 \((.*)\)$/, '$1') }}
          </button>
        </div>
      </div>

      <div v-if="stickers.length" class="row">
        <span class="slot">스티커</span>
        <div class="chips">
          <button
            v-for="id in stickers"
            :key="id"
            class="chip"
            :class="{ on: deskUi.sticking === id }"
            :aria-pressed="deskUi.sticking === id"
            @click="pickSticker(id)"
          >
            {{ stickerById[id]!.name }}
          </button>
        </div>
        <p class="hint">
          <template v-if="deskUi.sticking">책상 서랍 앞을 누르면 붙어요.</template>
          <template v-else>스티커를 고르고 서랍 앞을 눌러요.</template>
          ({{ store.desk.stickers.length }}/{{ STICKER_MAX }})
          <button v-if="store.desk.stickers.length" class="link" @click="removeSticker()">하나 떼기</button>
          <button v-if="store.desk.stickers.length" class="link" @click="store.desk.stickers.splice(0)">
            모두 떼기
          </button>
        </p>
      </div>
      <p v-if="owned.some((i) => i.from === 'bond')" class="gifts">
        선물:
        {{
          owned
            .filter((i) => i.from === 'bond')
            .map((i) => i.name)
            .join(' · ')
        }}
      </p>
    </template>

    <div class="actions">
      <button class="close" @click="close">닫기</button>
    </div>
  </div>
</template>

<style scoped>
.desk-panel {
  position: absolute;
  top: 82px;
  left: 24px;
  z-index: 5;
  width: 340px;
  max-height: calc(100% - 170px);
  overflow: auto;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: var(--shadow);
  font-size: 13px;
}
.title {
  margin: 0 0 10px;
  font-weight: 700;
}
.title small,
.none,
.hint,
.gifts {
  color: var(--muted);
  font-weight: 400;
  font-size: 12px;
}
.empty {
  margin: 0;
  line-height: 1.5;
}
.row {
  margin-bottom: 10px;
}
.slot {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 700;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.chip,
.close {
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
}
.chip.on {
  border-color: var(--sky-strong);
  background: #e4f2fb;
}
.swatch {
  width: 12px;
  height: 12px;
  border: 1px solid #121417;
  border-radius: 3px;
}
.hint {
  margin: 6px 0 0;
}
.link {
  margin-left: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.gifts {
  margin: 4px 0 0;
  line-height: 1.5;
}
.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
.close {
  padding: 7px 14px;
  font-weight: 600;
}
</style>
