<script setup lang="ts">
import GameIcon from '../GameIcon.vue'
import { computed, ref, watch } from 'vue'
import { chapterById } from '../../data/textbook'
import type { MissionDef } from '../../missions'
import { hintsOpen, openChapter } from '../../game/textbook'
import { hintTiers } from '../../missions/hintTiers'
import RichText from '../RichText.vue'

/** The hint for the first unfinished step, part by part, opened by learning the mission's textbook chapter. */
const props = defineProps<{ mission: MissionDef; done: boolean[] }>()
const step = computed(() => props.mission.steps.find((_, i) => !props.done[i]) ?? null)
const chapter = computed(() => chapterById[props.mission.chapter])
/** The chapter has a moving diagram (8-13): offer it next to the hint. */
const hasDiagram = computed(() => !!chapter.value?.blocks.some((b) => 'anim' in b))
const parts = computed(() => (step.value ? hintTiers(props.mission, step.value) : []))
const shown = ref(0)
watch(step, () => (shown.value = 0))
</script>

<template>
  <div v-if="step && chapter" class="hint-box">
    <template v-if="hintsOpen(mission)">
      <button v-if="!shown" class="link" @click="shown = 1">
        <GameIcon name="bulb" /> "{{ step.label }}" 힌트 보기
      </button>
      <template v-else>
        <p v-for="(part, i) in parts.slice(0, shown)" :key="i">
          <GameIcon name="bulb" /> <span v-if="step.gui" class="way">터미널</span> <RichText :text="part" />
        </p>
        <button v-if="shown < parts.length" class="link" @click="shown += 1">
          힌트 더 보기 ({{ shown }}/{{ parts.length }})
        </button>
        <template v-else>
          <p v-if="step.gui" class="gui"><span class="way">앱</span> <RichText :text="step.gui" /></p>
          <p v-if="parts.at(-1) !== step.hint" class="more">
            그래도 막히면 설정에서 난이도를 「매우 쉬움」으로 바꿔 봐요. 답까지 다 알려 주고, 언제든 되돌릴 수 있어요.
          </p>
        </template>
      </template>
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
.hint-box p + p,
.hint-box p + .link,
.hint-box .gui {
  margin-top: 4px;
}
.way {
  display: inline-block;
  margin-right: 2px;
  padding: 0 6px;
  border-radius: 999px;
  background: #fff;
  color: var(--sky-strong);
  font-size: 11px;
  font-weight: 700;
}
.hint-box .more,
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
