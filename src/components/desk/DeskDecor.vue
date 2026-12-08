<script setup lang="ts">
import { computed, ref } from 'vue'
import { deskItemById, deskTop, slotAnchor, slotBox, stickerArea, stickerById } from '../../data/deskItems'
import type { DeskItem } from '../../data/deskItems'
import {
  addSticker,
  bloomed,
  boardLine,
  boardLines,
  clockLine,
  deskColor,
  deskSlots,
  deskUi,
  isOn,
  nextLine,
  stickersAllowed,
  toggleDesk,
  waterPlant,
} from '../../game/desk'
import { workEnd } from '../../game/black'
import { onFounder } from '../../game/founder'
import { think } from '../../game/reactions'
import { sfx } from '../../game/sound'
import { store } from '../../game/store'
import { appsFor, openApp } from '../../os/windows'
import DeskShape from './DeskShape.vue'

/**
 * 책상 꾸미기 (8-5) drawn into the office SVG (OfficeScene.vue, viewBox 1200 × 720), in two layers:
 * `under` right after the desk (its color, the stickers on the drawer), `over` after the keyboard
 * (the things in their slots, which sit on the lamp's light and the monitor).
 */
const props = defineProps<{ layer: 'under' | 'over'; zoomed?: boolean }>()
const emit = defineEmits<{ sit: [] }>()

const color = computed(() => deskColor())
const placed = computed(() =>
  deskSlots().flatMap((slot) => {
    const id = store.desk.placed[slot]
    const item = id ? deskItemById[id] : undefined
    const [l, t, r, b] = slotBox[slot]
    // The slot's box catches clicks too (thin drawings are hard to hit).
    const hit = { x: l, y: t, width: r - l, height: b - t }
    return item ? [{ slot, item, at: slotAnchor[slot], hit }] : []
  }),
)
const stickers = computed(() => (stickersAllowed() ? store.desk.stickers.filter((s) => stickerById[s.id]) : []))
const board = computed(() => {
  const [note1, note2] = boardLines()
  return { note1, note2 }
})

const poked = ref('')
function wiggle(id: string) {
  poked.value = ''
  requestAnimationFrame(() => (poked.value = id))
  setTimeout(() => poked.value === id && (poked.value = ''), 700)
}

const duckApp = () => appsFor(store.career.rank, onFounder()).some((a) => a.id === 'duck')

function use(item: DeskItem, e: MouseEvent) {
  if (props.zoomed || deskUi.sticking) return
  wiggle(item.id)
  let text: string
  switch (item.act) {
    case 'lamp':
      sfx('click')
      text = toggleDesk(item.id)
        ? store.clock >= workEnd()
          ? '무드등을 켰다. 야근할 땐 이 하늘색 불빛이 조금 낫다.'
          : '딸깍. 무드등을 켰다. 하늘색 불빛이 은은하다.'
        : '무드등을 껐다.'
      break
    case 'fan':
      sfx('click')
      text = toggleDesk(item.id) ? '선풍기를 켰다. 모니터 열기가 좀 식는다.' : '선풍기를 껐다. 조용하다.'
      break
    case 'plant':
      text = waterPlant(item.id)
      break
    case 'clock':
      text = clockLine()
      break
    case 'board':
      text = boardLine()
      break
    case 'duck':
      if (duckApp()) {
        text = '꽥. 오리를 보니 DuckDB 가 생각났다. 열어 볼까?'
        openApp('duck')
        setTimeout(() => emit('sit'), 500)
      } else text = nextLine(item)
      break
    default:
      text = nextLine(item)
  }
  const box = (e.currentTarget as Element).closest('.office')?.getBoundingClientRect()
  if (box) think(text, e.clientX - box.left, e.clientY - box.top)
}

/** Sticking: a click on the drawer front puts the picked sticker there. */
function stick(e: MouseEvent) {
  const id = deskUi.sticking
  const svg = (e.currentTarget as SVGGraphicsElement).ownerSVGElement
  const m = svg?.getScreenCTM()
  if (!id || !svg || !m) return
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  if (!addSticker(id, p.x, p.y)) sfx('click')
}
</script>

<template>
  <g v-if="layer === 'under'" class="desk-under">
    <g v-if="color" pointer-events="none">
      <rect
        v-for="(r, i) in deskTop"
        :key="i"
        v-bind="r"
        :fill="color"
        :stroke="color === '#ffffff' ? '#121417' : 'none'"
        stroke-width="2"
      />
    </g>
    <g
      v-for="(s, i) in stickers"
      :key="'st' + i"
      :transform="`translate(${s.x} ${s.y}) rotate(${((i * 37) % 21) - 10})`"
      pointer-events="none"
    >
      <DeskShape v-for="(shape, k) in stickerById[s.id]!.shapes" :key="k" :s="shape" />
    </g>
    <rect
      v-if="deskUi.sticking"
      class="stick-area"
      :x="stickerArea.x"
      :y="stickerArea.y"
      :width="stickerArea.w"
      :height="stickerArea.h"
      rx="6"
      @click="stick"
    />
  </g>

  <g v-else class="desk-over">
    <g v-for="p in placed" :key="p.slot" :transform="`translate(${p.at.x} ${p.at.y})`">
      <g
        class="thing"
        :class="{ poked: poked === p.item.id, plant: p.item.act === 'plant' }"
        role="button"
        :aria-label="p.item.name"
        @click="use(p.item, $event)"
      >
        <title>{{ p.item.name }}</title>
        <rect v-bind="p.hit" fill="#000" fill-opacity="0" />
        <DeskShape
          v-for="(shape, k) in p.item.shapes"
          :key="k"
          :s="shape"
          :on="isOn(p.item.id)"
          :bloom="bloomed(p.item.id)"
          :texts="board"
        />
      </g>
    </g>
  </g>
</template>

<style scoped>
.thing {
  cursor: pointer;
  transform-box: fill-box;
  transform-origin: center bottom;
  transition: filter 0.2s ease;
}
.thing:hover {
  filter: drop-shadow(0 0 8px rgba(143, 205, 240, 0.95));
}
.thing.poked {
  animation: wiggle 0.6s ease;
}
.thing.plant.poked {
  animation: rustle 0.6s ease;
}
.stick-area {
  fill: rgba(143, 205, 240, 0.18);
  stroke: #8fcdf0;
  stroke-width: 3;
  stroke-dasharray: 8 6;
  cursor: crosshair;
}
@keyframes wiggle {
  20% {
    transform: rotate(-5deg);
  }
  50% {
    transform: rotate(4deg);
  }
  80% {
    transform: rotate(-1deg);
  }
}
@keyframes rustle {
  30% {
    transform: skewX(-6deg);
  }
  60% {
    transform: skewX(4deg);
  }
}
</style>
