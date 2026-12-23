<script setup lang="ts">
import { appName } from '../../os/appName'
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { appMeta, closeApp, desktop, focusApp, focusedApp, minimizeApp, toggleMaximize } from '../../os/windows'
import type { Win } from '../../os/windows'
import { onPath } from '../../game/path'

const props = defineProps<{ win: Win }>()
const meta = computed(() => {
  const m = appMeta[props.win.app]
  // On the founder path the portal is the project board.
  return m.id === 'portal' && onPath('founder') ? { ...m, name: '프로젝트 보드' } : m
})
const focused = computed(() => focusedApp.value === props.win.app)

const style = computed(() =>
  props.win.maximized
    ? { left: '0', top: '0', width: '100%', height: '100%', zIndex: props.win.z }
    : {
        left: `${props.win.x}px`,
        top: `${props.win.y}px`,
        width: `${props.win.w}px`,
        height: `${props.win.h}px`,
        zIndex: props.win.z,
      },
)

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/** Track a pointer drag and report the distance moved. */
function track(e: PointerEvent, onMove: (dx: number, dy: number) => void) {
  const sx = e.clientX
  const sy = e.clientY
  const move = (ev: PointerEvent) => onMove(ev.clientX - sx, ev.clientY - sy)
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    document.body.classList.remove('dragging')
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  document.body.classList.add('dragging')
}

function startDrag(e: PointerEvent) {
  if (props.win.maximized || (e.target as HTMLElement).closest('button')) return
  const win = props.win
  const ox = win.x
  const oy = win.y
  track(e, (dx, dy) => {
    win.x = clamp(ox + dx, 120 - win.w, desktop.bounds.w - 120)
    win.y = clamp(oy + dy, 0, desktop.bounds.h - 44)
  })
}

function startResize(e: PointerEvent) {
  const win = props.win
  const ow = win.w
  const oh = win.h
  track(e, (dx, dy) => {
    win.w = Math.max(360, ow + dx)
    win.h = Math.max(240, oh + dy)
  })
}
</script>

<template>
  <section
    class="window"
    :class="{ focused, maximized: win.maximized }"
    :style="style"
    role="dialog"
    :aria-label="appName(meta)"
    @pointerdown="focusApp(win.app)"
  >
    <header class="titlebar" @pointerdown="startDrag" @dblclick="toggleMaximize(win.app)">
      <AppIcon :app="win.app" :size="20" />
      <span class="title">{{ appName(meta) }}</span>
      <div class="controls">
        <button title="최소화" @click="minimizeApp(win.app)">
          <svg viewBox="0 0 12 12"><line x1="2" y1="6" x2="10" y2="6" /></svg>
        </button>
        <button :title="win.maximized ? '이전 크기로' : '최대화'" @click="toggleMaximize(win.app)">
          <svg viewBox="0 0 12 12"><rect x="2" y="2" width="8" height="8" rx="1.5" /></svg>
        </button>
        <button class="close" title="닫기" @click="closeApp(win.app)">
          <svg viewBox="0 0 12 12">
            <line x1="3" y1="3" x2="9" y2="9" />
            <line x1="9" y1="3" x2="3" y2="9" />
          </svg>
        </button>
      </div>
    </header>
    <div class="content">
      <slot />
    </div>
    <div v-if="!win.maximized" class="resize" @pointerdown.stop="startResize" />
  </section>
</template>

<style scoped>
.window {
  position: absolute;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  background: var(--surface);
  border: 1px solid rgba(17, 20, 24, 0.1);
  box-shadow:
    0 10px 30px rgba(17, 20, 24, 0.12),
    0 2px 6px rgba(17, 20, 24, 0.06);
  overflow: hidden;
  animation: open 0.16s ease-out;
}
.window.focused {
  box-shadow:
    0 18px 48px rgba(17, 20, 24, 0.22),
    0 2px 8px rgba(17, 20, 24, 0.08);
}
.window.maximized {
  border-radius: 0;
  animation: none;
}
@keyframes open {
  from {
    opacity: 0;
    transform: scale(0.97);
  }
}

.titlebar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 6px 0 12px;
  background: var(--surface-2);
  border-bottom: 1px solid var(--line);
  cursor: grab;
  user-select: none;
}
.window:not(.focused) .titlebar {
  background: #f7fafc;
}
.window:not(.focused) .title {
  color: var(--muted);
}
.title {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
}
.controls {
  display: flex;
  gap: 2px;
}
.controls button {
  display: grid;
  place-items: center;
  width: 34px;
  height: 28px;
  border: 0;
  border-radius: 7px;
  background: none;
  cursor: pointer;
}
.controls svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: var(--text);
  stroke-width: 1.4;
  stroke-linecap: round;
}
.controls button:hover {
  background: rgba(17, 20, 24, 0.07);
}
.controls .close:hover {
  background: #e5484d;
}
.controls .close:hover svg {
  stroke: #fff;
}

.content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.content > :deep(*) {
  height: 100%;
}

.resize {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
}
</style>
