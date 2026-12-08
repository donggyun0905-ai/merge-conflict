<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { PC_STICKER_MAX, pcStickerById, wallpapers } from '../../data/pcItems'
import type { Wallpaper } from '../../data/pcItems'
import {
  currentWallpaper,
  movePcSticker,
  ownedPcStickers,
  pcUi,
  placePcSticker,
  removePcSticker,
  setWallpaper,
  trayStickers,
  wallpaperCss,
  wallpaperOwned,
} from '../../game/pc'
import { think } from '../../game/reactions'
import { store } from '../../game/store'
import { won } from '../../game/wallet'
import PcStickerBadge from './PcStickerBadge.vue'

/**
 * PC 꾸미기 (8-6) on the desktop: the stickers (drag from the tray to stick, drag to move,
 * right-click to take off) and the two panels the right-click menu opens.
 */
const props = defineProps<{ area: HTMLElement | undefined }>()

// ── Dragging: from the tray (a new sticker) or one already on the desktop ──
const drag = ref<{ id: string; x: number; y: number; fromTray: boolean } | null>(null)

function toShare(e: PointerEvent) {
  const b = props.area?.getBoundingClientRect()
  if (!b) return { x: 0.5, y: 0.5 }
  return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }
}
function onMove(e: PointerEvent) {
  if (drag.value) Object.assign(drag.value, toShare(e))
}
function onUp(e: PointerEvent) {
  window.removeEventListener('pointermove', onMove)
  const d = drag.value
  drag.value = null
  if (!d) return
  const p = toShare(e)
  const inside = p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1
  const onPanel = (e.target as Element | null)?.closest?.('.pc-panel')
  if (!inside || onPanel) return
  if (d.fromTray) placePcSticker(d.id, p.x, p.y)
  else movePcSticker(d.id, p.x, p.y)
}
function startDrag(id: string, fromTray: boolean, e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  drag.value = { id, fromTray, ...toShare(e) }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
}
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
})

/** Stickers as drawn: the one being dragged follows the pointer. */
const placed = computed(() =>
  (store.pc?.stickers ?? []).flatMap((p, i) => {
    const sticker = pcStickerById[p.id]
    if (!sticker) return []
    const d = drag.value && !drag.value.fromTray && drag.value.id === p.id ? drag.value : null
    return [{ sticker, x: d ? d.x : p.x, y: d ? d.y : p.y, tilt: ((i * 47) % 17) - 8, dragging: !!d }]
  }),
)
const ghost = computed(() => (drag.value?.fromTray ? pcStickerById[drag.value.id] : undefined))

function takeOff(id: string, e: MouseEvent) {
  removePcSticker(id)
  const b = props.area?.getBoundingClientRect()
  if (b) think('스티커를 뗐다. 자국이 안 남아서 다행이다.', e.clientX - b.left, e.clientY - b.top)
}

// ── Panels ──
const mine = computed(() => wallpapers.filter(wallpaperOwned))
const forSale = computed(() => wallpapers.filter((w) => !wallpaperOwned(w)))
const current = computed(() => currentWallpaper())
const tray = computed(() => trayStickers())
const ownedCount = computed(() => ownedPcStickers().length)

function pick(w: Wallpaper) {
  setWallpaper(w.id)
}
const close = () => (pcUi.panel = null)
</script>

<template>
  <div class="pc-stickers" aria-hidden="true">
    <span
      v-for="p in placed"
      :key="p.sticker.id"
      class="stuck"
      :class="{ dragging: p.dragging }"
      :style="{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, '--tilt': `${p.tilt}deg` }"
      :title="`${p.sticker.name} (끌어서 옮기기 · 우클릭으로 떼기)`"
      @pointerdown="startDrag(p.sticker.id, false, $event)"
      @contextmenu.prevent.stop="takeOff(p.sticker.id, $event)"
    >
      <PcStickerBadge :sticker="p.sticker" />
    </span>
    <span v-if="ghost && drag" class="stuck dragging" :style="{ left: `${drag.x * 100}%`, top: `${drag.y * 100}%` }">
      <PcStickerBadge :sticker="ghost" />
    </span>
  </div>

  <section v-if="pcUi.panel === 'wallpaper'" class="pc-panel" role="dialog" aria-label="바탕화면 고르기">
    <header>
      <strong>바탕화면</strong>
      <button class="x" aria-label="닫기" @click="close">닫기</button>
    </header>
    <div class="walls">
      <button
        v-for="w in mine"
        :key="w.id"
        class="wall"
        :class="{ on: current.id === w.id }"
        :aria-pressed="current.id === w.id"
        @click="pick(w)"
      >
        <span class="thumb" :class="{ sky: !wallpaperCss(w) }" :style="{ background: wallpaperCss(w) || undefined }" />
        <small>{{ w.name }}</small>
      </button>
    </div>
    <template v-if="forSale.length">
      <p class="hint">다티몰 <b>PC 꾸미기</b>에서 살 수 있어요</p>
      <div class="walls">
        <div v-for="w in forSale" :key="w.id" class="wall locked" :title="`${w.name} · ${won(w.price)}`">
          <span class="thumb" :style="{ background: wallpaperCss(w) }" />
          <small>{{ w.name }} · {{ won(w.price) }}</small>
        </div>
      </div>
    </template>
  </section>

  <section v-else-if="pcUi.panel === 'stickers'" class="pc-panel" role="dialog" aria-label="스티커 붙이기">
    <header>
      <strong>스티커</strong>
      <span class="count">{{ store.pc.stickers.length }}/{{ PC_STICKER_MAX }}</span>
      <button class="x" aria-label="닫기" @click="close">닫기</button>
    </header>
    <p v-if="!ownedCount" class="hint">아직 스티커가 없어요. 다티몰 <b>PC 꾸미기</b>에서 사요.</p>
    <template v-else>
      <p class="hint">끌어서 바탕화면에 붙여요. 붙인 스티커는 끌어서 옮기고, 우클릭하면 떼어져요.</p>
      <div v-if="tray.length" class="tray">
        <span
          v-for="t in tray"
          :key="t.id"
          class="tray-item"
          :title="t.name"
          @pointerdown="startDrag(t.id, true, $event)"
        >
          <PcStickerBadge :sticker="t" :size="42" />
        </span>
      </div>
      <p v-else class="hint">산 스티커를 모두 붙였어요.</p>
      <button v-if="store.pc.stickers.length" class="link" @click="store.pc.stickers.splice(0)">모두 떼기</button>
    </template>
  </section>
</template>

<style scoped>
.pc-stickers {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.stuck {
  position: absolute;
  transform: translate(-50%, -50%) rotate(var(--tilt, 0deg));
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
}
.stuck.dragging {
  z-index: 50;
  cursor: grabbing;
  transform: translate(-50%, -50%) scale(1.1);
  pointer-events: none;
}
.pc-panel {
  position: absolute;
  right: 16px;
  bottom: 16px;
  /* Above any window (their z grows as they are focused). */
  z-index: 900;
  width: 380px;
  max-height: calc(100% - 32px);
  overflow: auto;
  padding: 14px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: 0 12px 32px rgba(14, 18, 23, 0.22);
  font-size: 13px;
  color: #121417;
}
header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.count {
  color: #5a6672;
  font-size: 12px;
}
.x {
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid #d5dde4;
  border-radius: 999px;
  background: #fff;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.walls {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.wall {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  border: 2px solid transparent;
  border-radius: 10px;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.wall.on {
  border-color: #2f8fd0;
  background: #e4f2fb;
}
.wall.locked {
  cursor: default;
  opacity: 0.55;
}
.thumb {
  display: block;
  aspect-ratio: 16 / 9;
  border-radius: 6px;
  box-shadow: inset 0 0 0 1px rgba(14, 18, 23, 0.12);
}
.thumb.sky {
  background: linear-gradient(160deg, #d9efff 0%, #bfe3fa 45%, #9fd2f3 100%);
}
.wall small {
  overflow: hidden;
  font-size: 11px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.hint {
  margin: 10px 0 8px;
  color: #5a6672;
  font-size: 12px;
  line-height: 1.5;
}
.tray {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.tray-item {
  cursor: grab;
  touch-action: none;
}
.link {
  margin-top: 10px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}
</style>
