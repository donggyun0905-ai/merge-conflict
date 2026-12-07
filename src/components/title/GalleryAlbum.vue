<script setup lang="ts">
import { computed, ref } from 'vue'
import { cutsceneById, cutsceneGroups, cutsceneInfo } from '../../data/cutscenes'
import type { CutsceneInfo } from '../../data/cutscenes'
import { rankById } from '../../data/ranks'
import type { StaffId } from '../../data/staff'
import { gallery, sceneOpen } from '../../game/gallery'
import { playScene, stage } from '../../game/scene'
import { artUrl } from '../../game/sceneArt'
import PersonAvatar from '../PersonAvatar.vue'
import ScenePlace from '../scene/ScenePlace.vue'

/**
 * The album: every cutscene seen in any slot, by group. A seen one plays again on a click (it
 * changes nothing: `replay`); one not seen yet is a locked cell.
 */

const groups = computed(() =>
  cutsceneGroups.map((g) => ({
    ...g,
    items: cutsceneInfo.filter((c) => c.group === g.id && (!c.dev || gallery.scenes[c.id])),
  })),
)
const people = (c: CutsceneInfo) => (c.people ?? []).filter((p): p is StaffId => p !== 'player').slice(0, 3)
const seenAt = (c: CutsceneInfo) => {
  const s = gallery.scenes[c.id]
  return s ? `Day ${s.day} · ${rankById[s.rank]?.name ?? ''}` : ''
}

const playing = ref(false)
async function replay(c: CutsceneInfo) {
  const make = cutsceneById[c.id]
  if (!make || !sceneOpen(c.id) || stage.scene || playing.value) return
  playing.value = true
  try {
    await playScene(make(), { replay: true })
  } finally {
    playing.value = false
  }
}
</script>

<template>
  <section class="grid-wrap" aria-label="앨범">
    <p class="note">
      어느 슬롯에서든 본 컷신은 여기 남아요. 누르면 다시 봐요 (다시 봐도 게임에는 아무 일도 일어나지 않아요).
    </p>
    <div v-for="g in groups" :key="g.id" class="group">
      <h2 class="head">
        {{ g.name }} <span>{{ g.items.filter((c) => gallery.scenes[c.id]).length }} / {{ g.items.length }}</span>
      </h2>
      <p v-if="!g.items.length" class="empty">아직 이 묶음에는 장면이 없어요.</p>
      <ul v-else class="cells">
        <li v-for="c in g.items" :key="c.id">
          <button
            v-if="sceneOpen(c.id)"
            class="cell"
            :aria-label="`${c.title} 다시 보기`"
            :disabled="playing"
            @click="replay(c)"
          >
            <span class="thumb">
              <img v-if="artUrl(c.art)" :src="artUrl(c.art)" alt="" loading="lazy" />
              <template v-else>
                <ScenePlace :place="c.place ?? 'desk'" class="mini" />
                <span class="faces">
                  <PersonAvatar v-for="p in people(c)" :id="p" :key="p" :size="34" />
                </span>
              </template>
              <span v-if="c.rare" class="rare">드문 장면</span>
            </span>
            <strong>{{ c.title }}</strong>
            <small>{{ seenAt(c) || '아직 못 봄 (전부 보기)' }}</small>
          </button>
          <div v-else class="cell locked" aria-label="아직 못 본 장면">
            <span class="thumb">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" />
              </svg>
            </span>
            <strong>???</strong>
            <small>{{ c.rare ? '드문 장면' : '아직 못 봤어요' }}</small>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.grid-wrap {
  height: 100%;
  overflow-y: auto;
  padding: 22px;
}
.note {
  margin: 0 0 14px;
  font-size: 14px;
  color: var(--muted);
}
.group + .group {
  margin-top: 22px;
}
.head {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 800;
}
.head span {
  margin-left: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}
.empty {
  margin: 0;
  font-size: 13px;
  color: var(--faint);
}
.cells {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 0 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  text-align: left;
}
button.cell {
  cursor: pointer;
  box-shadow: var(--shadow);
}
button.cell:hover,
button.cell:focus-visible {
  border-color: var(--sky-strong);
  outline: none;
}
.cell strong,
.cell small {
  padding: 0 12px;
}
.cell strong {
  margin-top: 6px;
  font-size: 14px;
}
.cell small {
  font-size: 12px;
  color: var(--muted);
}
.thumb {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--surface-2);
}
.thumb img,
.thumb .mini {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.faces {
  position: absolute;
  left: 10px;
  bottom: 8px;
  display: flex;
  gap: 4px;
}
.rare {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 2px 8px;
  border-radius: 8px;
  background: #121417;
  color: var(--sky);
  font-size: 11px;
  font-weight: 700;
}
.locked {
  background: var(--surface-2);
}
.locked .thumb svg {
  width: 34px;
  height: 34px;
  fill: var(--faint);
  stroke: var(--faint);
  stroke-width: 2;
}
.locked strong {
  color: var(--faint);
}
</style>
