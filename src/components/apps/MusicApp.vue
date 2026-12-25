<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { moods, songById, songEvents, songSeconds, songSteps, songs, stepsPerBar } from '../../audio/songs'
import type { Mood, Song } from '../../audio/songs'
import { cast } from '../../data/blackCast'
import { staffById } from '../../data/staff'
import { music, playName } from '../../game/music'
import { clockOf, likeSong, moveSong, player, playSong, repeatModes, seekSong, toggleSong } from '../../game/player'
import type { RepeatMode } from '../../game/player'
import { soundSettings, unlockAudio } from '../../game/sound'
import GameIcon from '../GameIcon.vue'

/**
 * 음악: songs to work to. The strip in the middle is the song's own score, scrolling by as it plays. The
 * `music` command does the same from the terminal (game/player.ts).
 */
const props = defineProps<{ active: boolean }>()

type Filter = 'all' | Mood | 'liked'
const filter = ref<Filter>('all')
const filters: { id: Filter; name: string }[] = [
  { id: 'all', name: '모두' },
  ...(Object.keys(moods) as Mood[]).map((id) => ({ id, name: moods[id] })),
  { id: 'liked', name: '좋아하는 곡' },
]
const shown = computed(() =>
  songs.filter((s) =>
    filter.value === 'all' ? true : filter.value === 'liked' ? player.liked.includes(s.id) : s.mood === filter.value,
  ),
)

const song = computed<Song>(() => songById[player.song]!)
const share = computed(() => player.step / songSteps(song.value))
const at = computed(() => clockOf(share.value * songSeconds(song.value)))
/** An emergency or an exam has the speakers now. */
const waiting = computed(() =>
  player.playing && music.track && !music.track.startsWith('song:') ? playName(music.track) : null,
)
const quiet = computed(() => soundSettings.muted || !soundSettings.master || !soundSettings.music)

function press(id: string) {
  unlockAudio()
  if (id === player.song && player.playing) toggleSong()
  else playSong(id)
}
const modes = Object.keys(repeatModes) as RepeatMode[]
const nextMode = () => (player.mode = modes[(modes.indexOf(player.mode) + 1) % modes.length]!)
const by = (s: Song) => (cast.black ? '' : staffById[s.by].name)

/** The score around the playhead: a bar and a half behind it, the rest ahead. */
const paper = ref<HTMLCanvasElement | null>(null)
let frame = 0
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
let shownStep = 0
function draw() {
  frame = requestAnimationFrame(draw)
  const c = paper.value
  if (!c || !props.active || !c.offsetWidth) return
  const scale = window.devicePixelRatio || 1
  const w = c.offsetWidth
  const h = c.offsetHeight
  if (c.width !== Math.round(w * scale)) {
    c.width = Math.round(w * scale)
    c.height = Math.round(h * scale)
  }
  // The player counts in whole steps: glide between them.
  if (reduced || Math.abs(player.step - shownStep) > 6) shownStep = player.step
  else shownStep += (player.step - shownStep) * 0.12
  const g = c.getContext('2d')!
  g.setTransform(scale, 0, 0, scale, 0, 0)
  g.clearRect(0, 0, w, h)
  const s = song.value
  const bar = stepsPerBar(s)
  const wide = w / (bar * 4)
  const head = bar * wide * 0.75
  const x = (step: number) => head + (step - shownStep) * wide
  const y = (note: number) => h - 26 - ((note - 33) / (96 - 33)) * (h - 40)
  const from = Math.max(0, Math.floor(shownStep) - bar)
  for (let i = from; i < from + bar * 5; i++) {
    if (i % bar === 0) {
      g.fillStyle = '#25303a'
      g.fillRect(x(i), 0, 1, h)
    }
    for (const e of songEvents(s, i)) {
      const on = player.playing && i <= shownStep && i + e.steps > shownStep
      if (e.note === undefined) {
        g.fillStyle = on ? '#ffffff' : '#46535f'
        const row = e.by === 'kick' ? 0 : e.by === 'snare' ? 1 : 2
        g.fillRect(x(i), h - 7 - row * 6, Math.max(2, wide * 0.55), 4)
        continue
      }
      const lead = e.part === 'tune'
      g.fillStyle = on ? '#ffffff' : lead ? '#8fcdf0' : e.by === 'pad' ? '#1c262f' : '#3d5f78'
      g.fillRect(x(i), y(e.note), Math.max(3, e.steps * wide - 1.5), lead ? 5 : 4)
    }
  }
  g.fillStyle = '#ffffff'
  g.fillRect(head, 0, 1.5, h)
}
onMounted(() => (frame = requestAnimationFrame(draw)))
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div class="music">
    <section class="now" aria-label="지금 곡">
      <div class="head">
        <div>
          <h2>{{ song.name }}</h2>
          <p>{{ song.about }}</p>
        </div>
        <button
          class="like"
          :aria-pressed="player.liked.includes(song.id)"
          :class="{ on: player.liked.includes(song.id) }"
          @click="likeSong(song.id)"
        >
          {{ player.liked.includes(song.id) ? '좋아하는 곡' : '좋아요' }}
        </button>
      </div>
      <canvas ref="paper" class="paper" aria-hidden="true" />
      <div class="seek">
        <span>{{ at }}</span>
        <input
          type="range"
          min="0"
          max="1000"
          :value="Math.round(share * 1000)"
          aria-label="곡의 위치"
          @input="seekSong(Number(($event.target as HTMLInputElement).value) / 1000)"
        />
        <span>{{ clockOf(songSeconds(song)) }}</span>
      </div>
      <div class="controls">
        <button class="mode" @click="nextMode">{{ repeatModes[player.mode] }}</button>
        <button aria-label="이전 곡" @click="moveSong(-1)">
          <svg viewBox="0 0 24 24"><path d="M19 5v14L8.5 12zM5 5h2.6v14H5z" /></svg>
        </button>
        <button class="play" :aria-label="player.playing ? '멈추기' : '틀기'" @click="press(song.id)">
          <svg viewBox="0 0 24 24">
            <path :d="player.playing ? 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z' : 'M7.5 4.5 19 12 7.5 19.5z'" />
          </svg>
        </button>
        <button aria-label="다음 곡" @click="moveSong(1)">
          <svg viewBox="0 0 24 24"><path d="M5 5l10.5 7L5 19zM16.4 5H19v14h-2.6z" /></svg>
        </button>
        <label class="volume">
          <span>음량</span>
          <input v-model.number="soundSettings.music" type="range" min="0" max="1" step="0.05" aria-label="음악 음량" />
        </label>
      </div>
      <p v-if="waiting" class="note">지금은 「{{ waiting }}」 이 나와요. 끝나면 듣던 곳부터 이어져요.</p>
      <p v-else-if="quiet" class="note">소리가 꺼져 있어요. 설정의 소리에서 켤 수 있어요.</p>
    </section>

    <section class="list">
      <div class="filters" role="tablist" aria-label="분위기">
        <button
          v-for="f in filters"
          :key="f.id"
          role="tab"
          :aria-selected="filter === f.id"
          :class="{ on: filter === f.id }"
          @click="filter = f.id"
        >
          {{ f.name }}
        </button>
      </div>
      <ul>
        <li v-for="s in shown" :key="s.id">
          <button class="song" :class="{ on: s.id === player.song }" @click="press(s.id)">
            <GameIcon :name="s.id === player.song && player.playing ? 'stream' : 'play'" :size="15" />
            <span class="title">
              <b>{{ s.name }}</b>
              <small>{{ s.about }}{{ by(s) && ` · ${by(s)} 추천` }}</small>
            </span>
            <span class="mood">{{ moods[s.mood] }}</span>
            <span class="time">{{ clockOf(songSeconds(s)) }}</span>
          </button>
        </li>
        <li v-if="!shown.length" class="empty">마음에 드는 곡에서 "좋아요" 를 누르면 여기에 모여요.</li>
      </ul>
      <p class="cli">터미널에서는 <code>music list</code>, <code>music play 3</code>, <code>music next</code></p>
    </section>
  </div>
</template>

<style scoped>
.music {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
  background: #fff;
  color: #121417;
}
.now {
  display: grid;
  gap: 10px;
  padding: 18px 22px 16px;
  background: #0e1217;
  color: #fff;
}
.head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
}
h2,
p,
ul {
  margin: 0;
  padding: 0;
}
h2 {
  font-size: 22px;
}
.head p {
  margin-top: 3px;
  color: #a9b6c2;
  font-size: 13px;
}
button {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 2px;
}
.like {
  padding: 6px 12px;
  border: 1px solid #3a4653;
  border-radius: 7px;
  font-size: 12.5px;
  white-space: nowrap;
}
.like.on {
  border-color: #8fcdf0;
  background: #8fcdf0;
  color: #0e1217;
  font-weight: 700;
}
.paper {
  display: block;
  width: 100%;
  height: 132px;
  border-radius: 8px;
  background: #141b22;
}
.seek {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
input[type='range'] {
  flex: 1;
  min-width: 0;
  accent-color: #8fcdf0;
}
.controls {
  display: grid;
  grid-template-columns: 1fr auto auto auto 1fr;
  align-items: center;
  gap: 12px;
}
.controls svg {
  display: block;
  width: 24px;
  height: 24px;
  fill: currentColor;
}
.play {
  padding: 11px;
  border-radius: 50%;
  background: #8fcdf0;
  color: #0e1217;
}
.mode {
  justify-self: start;
  padding: 5px 10px;
  border-radius: 7px;
  background: #1f2933;
  font-size: 12.5px;
}
.volume {
  display: flex;
  align-items: center;
  justify-self: end;
  gap: 8px;
  width: min(170px, 100%);
  font-size: 12.5px;
}
.note {
  color: #8fcdf0;
  font-size: 13px;
}
.list {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 0;
}
.filters {
  display: flex;
  gap: 4px;
  padding: 10px 18px;
  border-bottom: 1px solid #e3e8ec;
}
.filters button {
  padding: 5px 11px;
  border-radius: 7px;
  color: #5b6670;
  font-size: 13px;
}
.filters .on {
  background: #e4f2fb;
  color: #121417;
  font-weight: 700;
}
ul {
  overflow: auto;
  list-style: none;
}
.song {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto 44px;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 9px 22px;
  text-align: left;
}
.song:hover {
  background: #f3f7fa;
}
.song.on {
  background: #e4f2fb;
}
.title {
  display: grid;
}
.title b {
  font-size: 14px;
}
.title small {
  overflow: hidden;
  color: #5b6670;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mood,
.time {
  color: #5b6670;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}
.time {
  text-align: right;
}
.empty {
  padding: 24px;
  color: #5b6670;
  font-size: 13.5px;
  text-align: center;
}
.cli {
  padding: 9px 22px;
  border-top: 1px solid #e3e8ec;
  color: #5b6670;
  font-size: 12px;
}
.cli code {
  color: #121417;
  font-family: 'D2Coding', Consolas, monospace;
}
</style>
