<script setup lang="ts">
import GameIcon from '../GameIcon.vue'
import { computed, ref, watch } from 'vue'
import { chapterById } from '../../data/textbook'
import type { MissionDef } from '../../missions'
import { hintsOpen, openChapter } from '../../game/textbook'
import RichText from '../RichText.vue'

/** The hint for the first unfinished step, opened by learning the mission's textbook chapter. */
const props = defineProps<{ mission: MissionDef; done: boolean[] }>()
const step = computed(() => props.mission.steps.find((_, i) => !props.done[i]) ?? null)
const chapter = computed(() => chapterById[props.mission.chapter])
/** The chapter has a moving diagram (8-13): offer it next to the hint. */
const hasDiagram = computed(() => !!chapter.value?.blocks.some((b) => 'anim' in b))
const shown = ref(false)
watch(step, () => (shown.value = false))
</script>

<template>
  <div v-if="step && chapter" class="hint-box">
    <template v-if="hintsOpen(mission)">
      <button v-if="!shown" class="link" @click="shown = true">
        <GameIcon name="bulb" /> "{{ step.label }}" 힌트 보기
      </button>
      <p v-else><GameIcon name="bulb" /> <RichText :text="step.hint" /></p>
    </template>
    <p v-else>
      <GameIcon name="book" /> 위키 「{{ chapter.book.title }} › {{ chapter.title }}」 장을 익히면 단계별 힌트가 열려요.
      <button class="link" @click="openChapter(chapter.id)">읽으러 가기</button>
    </p>
    <p v-if="hasDiagram" class="pic">
      <button class="link" @click="openChapter(chapter.id, true)">그림으로 보기</button>
      <span>: 「{{ chapter.title }}」 장의 움직이는 그림</span>
    </p>
  </div>
</template>

<style scoped>
.hint-box {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 13px;
  line-height: 1.55;
}
.hint-box p {
  margin: 0;
}
.hint-box .pic {
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
code {
  font-family: var(--mono);
  font-size: 0.92em;
  color: var(--code);
}
</style>
