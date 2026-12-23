<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import lessons from '../data/lessons.json'
import { filmLength } from '../data/lessonShelf'
import { busLevel, hushForFilm, soundSettings } from '../game/sound'
import RichText from './RichText.vue'

/**
 * A narrated lesson film in the wiki (교육 영상, tools/lessons). Nothing but the poster is fetched
 * until 재생; captions are on from the start. It starts at the game's voice volume.
 */
const props = defineProps<{ id: string; caption?: string; autoplay?: boolean }>()

const film = computed(
  () => (lessons as Record<string, { title: string; seconds: number; v: string }>)[props.id] ?? null,
)
const url = (ext: string) => `/lessons/${props.id}.${ext}?v=${film.value?.v}`
const length = computed(() => filmLength(film.value?.seconds ?? 0))

const video = ref<HTMLVideoElement | null>(null)
const failed = ref(false)

function matchVolume() {
  if (!video.value) return
  video.value.volume = Math.min(1, busLevel('voice') * 1.4)
  video.value.muted = soundSettings.muted
}
watch([video, () => [soundSettings.master, soundSettings.voice, soundSettings.muted]], matchVolume)
// Picked from the shelf: the click is the go-ahead. A browser that still says no leaves the controls.
onMounted(() => {
  if (props.autoplay) video.value?.play().catch(() => {})
})
onBeforeUnmount(() => hushForFilm(false))
</script>

<template>
  <figure v-if="film" class="lesson">
    <video
      ref="video"
      controls
      playsinline
      preload="none"
      :poster="url('webp')"
      :src="url('mp4')"
      :aria-label="`교육 영상: ${film.title}`"
      @play="hushForFilm(true)"
      @pause="hushForFilm(false)"
      @ended="hushForFilm(false)"
      @error="failed = true"
      @keydown.stop
    >
      <track default kind="captions" srclang="ko" label="한국어" :src="url('vtt')" />
    </video>
    <figcaption>
      <b>교육 영상 · {{ film.title }}</b> <span>{{ length }}</span>
      <p v-if="failed">
        영상을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.<template v-if="!autoplay">
          아래 글과 그림에도 같은 내용이 있어요.</template
        >
      </p>
      <p v-else-if="caption"><RichText :text="caption" /></p>
    </figcaption>
  </figure>
</template>

<style scoped>
.lesson {
  max-width: 820px;
  margin: 0 0 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  overflow: hidden;
}
video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: var(--sky-soft);
}
video::cue {
  font-family: inherit;
}
figcaption {
  padding: 10px 14px 12px;
  font-size: 14px;
}
figcaption span {
  margin-left: 6px;
  color: var(--muted);
}
figcaption p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}
</style>
