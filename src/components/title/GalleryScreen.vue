<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import ArchiveApp from '../apps/ArchiveApp.vue'
import GalleryAlbum from './GalleryAlbum.vue'
import LessonShelf from '../LessonShelf.vue'
import FaceAvatar from '../FaceAvatar.vue'
import PersonAvatar from '../PersonAvatar.vue'
import {
  collectAllSlots,
  collection,
  gallery,
  galleryEndings,
  hardOpen,
  outfitOpen,
  personMet,
  setOpenAll,
} from '../../game/gallery'
import { hardMissions } from '../../data/hard'
import { stackById } from '../../data/stacks'
import type { StaffId } from '../../data/staff'
import { deptById, staff } from '../../data/staff'
import { defaultLook, outfits } from '../../data/looks'
import { rankById } from '../../data/ranks'
import { lessonCount } from '../../data/lessonShelf'
import { achievements, groupNames } from '../../data/achievements'
import type { AchievementGroup } from '../../data/achievements'
import { leavePractice } from '../../game/practice'

/**
 * The gallery, opened from the title screen: missions to practice, the people of the company and
 * the wardrobe. What any save slot has seen is open; the rest shows as a silhouette.
 */
const emit = defineEmits<{ close: [] }>()

type Tab = 'missions' | 'hard' | 'people' | 'outfits' | 'achievements' | 'endings' | 'album' | 'lessons'
const tab = ref<Tab>('missions')
const opened = ref<StaffId | null>(null)

onMounted(collectAllSlots)
onUnmounted(leavePractice)

const counts = computed(() => collection())
const tabs = computed(() => [
  {
    id: 'missions' as const,
    name: '업무 도감',
    found: counts.value.found.missions,
    total: counts.value.total.missions,
  },
  { id: 'hard' as const, name: '하드 도감', found: counts.value.found.hard, total: counts.value.total.hard },
  { id: 'people' as const, name: '인물 도감', found: counts.value.found.people, total: counts.value.total.people },
  { id: 'outfits' as const, name: '옷장', found: counts.value.found.outfits, total: counts.value.total.outfits },
  {
    id: 'achievements' as const,
    name: '업적',
    found: counts.value.found.achievements,
    total: counts.value.total.achievements,
  },
  { id: 'endings' as const, name: '엔딩', found: counts.value.found.endings, total: counts.value.total.endings },
  { id: 'album' as const, name: '앨범', found: counts.value.found.scenes, total: counts.value.total.scenes },
  // Open to everyone from the start, so there is nothing to collect.
  { id: 'lessons' as const, name: '교육 영상', found: null, total: lessonCount },
])

/** Endings of the built paths: the day a slot first reached one. */
const endingItems = computed(() =>
  galleryEndings().map((e) => ({
    id: e.id,
    got: e.day !== null,
    name: e.shown ? e.ending : '???',
    desc: e.shown ? `${e.name} · ${e.desc}` : e.name,
    at: e.day !== null ? `Day ${e.day}` : '',
  })),
)

/** Hard missions: cleared ones (or everything, when shown) with their title. */
const hardItems = computed(() =>
  hardMissions.map((m) => {
    const shown = hardOpen(m.id)
    const day = gallery.hard[m.id]
    return {
      id: m.id,
      got: !!day,
      name: shown ? m.title : '???',
      desc: `${rankById[m.rank].name} · ${stackById[m.stack].name} · 단계 ${m.steps.length}개${shown ? ` · 칭호 「${m.badge}」` : ''}`,
      at: day ? `Day ${day}` : '',
    }
  }),
)

/** Achievements by group; a secret one stays hidden until earned (or everything is shown). */
const achievementGroups = computed(() =>
  (Object.keys(groupNames) as AchievementGroup[]).map((g) => ({
    id: g,
    name: groupNames[g],
    items: achievements
      .filter((a) => a.group === g)
      .map((a) => {
        const at = gallery.achievements[a.id] ?? null
        const shown = !!at || !a.secret || gallery.openAll
        return { id: a.id, at, name: shown ? a.name : '???', desc: shown ? a.desc : '숨은 업적' }
      }),
  })),
)

const openAll = computed({
  get: () => gallery.openAll,
  set: (on: boolean) => setOpenAll(on),
})

const lines = (id: StaffId) => gallery.people[id]?.lines ?? []
const bestAffinity = (id: StaffId) => gallery.people[id]?.affinity ?? null
</script>

<template>
  <div class="gallery" role="dialog" aria-label="갤러리">
    <header class="bar">
      <button class="back" @click="emit('close')">타이틀로</button>
      <div class="title">
        <h1>갤러리</h1>
        <p>
          수집률 <strong>{{ counts.percent }}%</strong> · 어느 슬롯에서든 만나 본 것은 열려 있어요. 슬롯을 지워도
          남아요.
        </p>
      </div>
      <label class="open-all">
        <input v-model="openAll" type="checkbox" />
        <span>아직 못 본 것도 전부 보기</span>
      </label>
    </header>

    <nav class="tabs" role="tablist">
      <button
        v-for="t in tabs"
        :key="t.id"
        role="tab"
        :aria-selected="tab === t.id"
        :class="{ on: tab === t.id }"
        @click="tab = t.id"
      >
        {{ t.name }} <span class="count">{{ t.found === null ? t.total : `${t.found} / ${t.total}` }}</span>
      </button>
    </nav>

    <main class="body">
      <ArchiveApp v-if="tab === 'missions'" :active="true" gallery />

      <GalleryAlbum v-else-if="tab === 'album'" />

      <section v-else-if="tab === 'lessons'" class="grid-wrap" aria-label="교육 영상">
        <p class="note">진행도와 상관없이 모두 볼 수 있어요. 자막은 영상의 자막 단추로 끄고 켜요.</p>
        <LessonShelf />
      </section>

      <section v-else-if="tab === 'people'" class="grid-wrap" aria-label="인물 도감">
        <ul class="grid people">
          <li v-for="p in staff" :key="p.id" class="card" :class="{ locked: !personMet(p.id) }">
            <template v-if="personMet(p.id)">
              <div class="who">
                <PersonAvatar :id="p.id" :size="56" />
                <div>
                  <h2>{{ p.name }} {{ p.title }}</h2>
                  <p class="dept">{{ deptById[p.dept].name }}</p>
                </div>
              </div>
              <p class="role">{{ p.role }}</p>
              <ul class="skills">
                <li v-for="s in p.skills" :key="s">{{ s }}</li>
              </ul>
              <div v-if="bestAffinity(p.id) !== null" class="affinity">
                <span>최고 호감도</span>
                <span class="meter"><span :style="{ width: `${bestAffinity(p.id)}%` }" /></span>
                <strong>{{ bestAffinity(p.id) }}</strong>
              </div>
              <button v-if="lines(p.id).length" class="soft" @click="opened = opened === p.id ? null : p.id">
                {{ opened === p.id ? '대사 접기' : `들은 대사 ${lines(p.id).length}개` }}
              </button>
              <ol v-if="opened === p.id" class="lines">
                <li v-for="(l, i) in lines(p.id)" :key="i">{{ l }}</li>
              </ol>
            </template>
            <template v-else>
              <div class="who">
                <span class="blank" aria-hidden="true" />
                <div>
                  <h2 class="unknown">???</h2>
                  <p class="dept">{{ deptById[p.dept].name }}</p>
                </div>
              </div>
              <p class="role muted">메신저로 말을 걸어오면 열려요.</p>
            </template>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'hard'" class="grid-wrap" aria-label="하드 도감">
        <p class="note">포털의 하드 업무 게시판에서 도전해요. 어느 슬롯에서든 한 번 끝낸 하드 업무는 남아요.</p>
        <ul class="ach-list">
          <li v-for="h in hardItems" :key="h.id" class="ach" :class="{ got: h.got }">
            <span class="medal" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
              </svg>
            </span>
            <span class="ach-text">
              <strong>{{ h.name }}</strong>
              <small>{{ h.desc }}</small>
            </span>
            <span class="ach-at">{{ h.at }}</span>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'endings'" class="grid-wrap" aria-label="엔딩">
        <p class="note">어느 슬롯에서든 한 번 본 엔딩은 남아요. 루트는 슬롯마다 따로 가요.</p>
        <ul class="ach-list">
          <li v-for="e in endingItems" :key="e.id" class="ach" :class="{ got: e.got }">
            <span class="medal" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
              </svg>
            </span>
            <span class="ach-text">
              <strong>{{ e.name }}</strong>
              <small>{{ e.desc }}</small>
            </span>
            <span class="ach-at">{{ e.at }}</span>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'achievements'" class="grid-wrap" aria-label="업적">
        <p class="note">어느 슬롯에서든 한 번 얻은 업적은 남아요. 숨은 업적은 얻기 전까지 이름이 가려져 있어요.</p>
        <div v-for="g in achievementGroups" :key="g.id" class="ach-group">
          <h2 class="ach-head">{{ g.name }}</h2>
          <ul class="ach-list">
            <li v-for="a in g.items" :key="a.id" class="ach" :class="{ got: a.at }">
              <span class="medal" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
                </svg>
              </span>
              <span class="ach-text">
                <strong>{{ a.name }}</strong>
                <small>{{ a.desc }}</small>
              </span>
              <span class="ach-at">{{ a.at ?? '' }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section v-else class="grid-wrap" aria-label="옷장">
        <p class="note">직급이 오르면 새 옷이 열려요. 어느 슬롯에서든 오른 가장 높은 직급까지 열려 있어요.</p>
        <ul class="grid outfits">
          <li v-for="o in outfits" :key="o.id" class="card outfit" :class="{ locked: !outfitOpen(o.from, o.hard) }">
            <FaceAvatar
              :look="{ ...defaultLook, outfit: o.id }"
              :size="96"
              :label="o.name"
              :class="{ silhouette: !outfitOpen(o.from, o.hard) }"
            />
            <h2>{{ outfitOpen(o.from, o.hard) ? o.name : '???' }}</h2>
            <p class="dept">{{ o.hard ? `하드 업무 ${o.hard}개` : `${rankById[o.from].name}부터` }}</p>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>

<style scoped>
.gallery {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  text-align: left;
}
.bar {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 22px;
  background: var(--accent);
  color: #fff;
}
.title {
  flex: 1;
  min-width: 0;
}
h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
}
.title p {
  margin: 2px 0 0;
  font-size: 13px;
  color: rgba(228, 242, 251, 0.75);
}
.title strong {
  color: var(--sky);
}
.back {
  min-height: 38px;
  padding: 0 16px;
  border: 1px solid rgba(143, 205, 240, 0.4);
  border-radius: var(--radius-sm);
  background: transparent;
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.open-all {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(228, 242, 251, 0.85);
  cursor: pointer;
}
.open-all input {
  width: 16px;
  height: 16px;
  accent-color: var(--sky);
}
.tabs {
  display: flex;
  gap: 4px;
  padding: 0 22px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
}
.tabs button {
  flex: none;
  white-space: nowrap;
  padding: 12px 14px 11px;
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  font: inherit;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--muted);
  cursor: pointer;
}
.tabs button.on {
  color: var(--text);
  border-bottom-color: var(--sky-strong);
}
.count {
  margin-left: 4px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--faint);
}
.body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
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
.grid {
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.people {
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
}
.outfits {
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.card.locked {
  box-shadow: none;
  border: 1px dashed var(--line);
  background: transparent;
}
.who {
  display: flex;
  gap: 12px;
  align-items: center;
}
.blank {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--line);
}
h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}
h2.unknown {
  color: var(--faint);
  letter-spacing: 0.1em;
}
.dept {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}
.role {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
}
.muted {
  color: var(--faint);
}
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.skills li {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--sky-soft);
  color: var(--code);
  font-size: 11.5px;
  font-weight: 700;
}
.affinity {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--muted);
}
.meter {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.meter span {
  display: block;
  height: 100%;
  background: var(--sky-strong);
}
.affinity strong {
  color: var(--text);
}
.soft {
  align-self: flex-start;
  padding: 7px 12px;
  border: 0;
  border-radius: 10px;
  background: var(--accent-soft);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.lines {
  margin: 0;
  padding: 10px 12px 10px 28px;
  max-height: 240px;
  overflow-y: auto;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 13px;
  line-height: 1.6;
}
.outfit {
  align-items: center;
  text-align: center;
}
.ach-group + .ach-group {
  margin-top: 20px;
}
.ach-head {
  margin: 0 0 8px;
  font-size: 15px;
}
.ach-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.ach {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px dashed var(--line);
  border-radius: 12px;
  color: var(--muted);
}
.ach.got {
  border-style: solid;
  border-color: transparent;
  background: var(--surface);
  box-shadow: var(--shadow);
  color: inherit;
}
.medal {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #e9edf1;
}
.medal svg {
  width: 18px;
  height: 18px;
  fill: #b7c0c9;
}
.ach.got .medal {
  background: #111418;
}
.ach.got .medal svg {
  fill: #7cc4f0;
}
.ach-text {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.ach-text small {
  font-size: 12px;
  color: var(--muted);
}
.ach-at {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}
.silhouette {
  filter: grayscale(1) brightness(0.35) opacity(0.35);
}
button:focus-visible,
.open-all input:focus-visible {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
@media (max-width: 760px) {
  .bar {
    flex-wrap: wrap;
    padding: 12px 14px;
  }
  .open-all {
    width: 100%;
  }
  .tabs {
    padding: 0 8px;
    overflow-x: auto;
  }
  .grid-wrap {
    padding: 14px;
  }
}
</style>
