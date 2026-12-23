<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { filmLength, lessonGroups } from '../data/lessonShelf'
import { filmPassed } from '../game/filmQuiz'
import LessonVideo from './LessonVideo.vue'

/** Every narrated film on one page: pick a poster and it plays at the top. */
const picked = ref<string | null>(null)
const top = ref<HTMLElement | null>(null)

const all = lessonGroups.flatMap((g) => g.films)
const next = computed(() => {
  const i = all.findIndex((f) => f.id === picked.value)
  return i < 0 ? null : (all[i + 1] ?? null)
})

function play(id: string) {
  picked.value = id
  void nextTick(() => top.value?.scrollIntoView({ block: 'start' }))
}
</script>

<template>
  <div class="shelf">
    <div ref="top" class="stage">
      <LessonVideo v-if="picked" :id="picked" :key="picked" autoplay />
      <button v-if="next" class="next" @click="play(next.id)">다음 영상: {{ next.title }}</button>
    </div>
    <section v-for="g in lessonGroups" :key="g.id" :aria-label="g.title">
      <h2>{{ g.title }}</h2>
      <p v-if="g.about" class="about">{{ g.about }}</p>
      <ul>
        <li v-for="f in g.films" :key="f.id">
          <button class="film" :class="{ on: picked === f.id }" :aria-current="picked === f.id" @click="play(f.id)">
            <img :src="`/lessons/${f.id}.webp?v=${f.v}`" alt="" loading="lazy" width="320" height="180" />
            <strong>{{ f.title }}</strong>
            <small
              >{{ filmLength(f.seconds) }}<template v-if="f.book"> · {{ f.book }}</template
              ><template v-if="filmPassed(f.id)"> · 확인 문제 풀었음</template></small
            >
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.stage {
  scroll-margin-top: 12px;
}
.stage :deep(.lesson) {
  max-width: 960px;
  margin-bottom: 10px;
}
.next {
  margin-bottom: 22px;
  min-height: 38px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
h2 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 800;
}
.about {
  margin: -4px 0 10px;
  font-size: 13px;
  color: var(--muted);
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(200px, 44%), 1fr));
  gap: 14px;
  margin: 0 0 26px;
  padding: 0;
  list-style: none;
}
.film {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  padding: 0 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  text-align: left;
  overflow: hidden;
  cursor: pointer;
}
.film:hover,
.film.on {
  border-color: var(--sky-strong);
}
.film.on {
  box-shadow: 0 0 0 2px var(--sky);
}
.film img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  background: var(--sky-soft);
}
.film strong {
  padding: 10px 12px 0;
  font-size: 14px;
  line-height: 1.4;
  word-break: keep-all;
}
.film small {
  padding: 2px 12px 0;
  font-size: 12.5px;
  color: var(--muted);
}
</style>
