<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { lessonQuiz } from '../data/lessonQuiz'
import { filmPassed, passFilm, slipFilm } from '../game/filmQuiz'
import RichText from './RichText.vue'

/**
 * 영상 확인 문제: two questions under a film. They open when the film ends (`ended`), or by the button
 * for someone who has seen it before. A wrong pick can be tried again; the reason shows once right.
 */
const props = defineProps<{ id: string; ended: boolean }>()

const questions = computed(() => lessonQuiz[props.id] ?? [])
const open = ref(false)
const at = ref(0)
/** Wrong picks of the question on screen, and whether it is answered. */
const wrong = ref<number[]>([])
const right = ref(false)
const slips = ref(0)
const over = computed(() => at.value >= questions.value.length)

watch(
  () => props.ended,
  (yes) => {
    if (yes && questions.value.length) open.value = true
  },
)

function start() {
  open.value = true
  at.value = 0
  slips.value = 0
  wrong.value = []
  right.value = false
}
function pick(i: number) {
  if (right.value) return
  if (i === questions.value[at.value]!.answer) {
    right.value = true
    return
  }
  if (!wrong.value.length) {
    slips.value++
    slipFilm(props.id)
  }
  wrong.value = [...wrong.value, i]
}
function next() {
  at.value++
  wrong.value = []
  right.value = false
  if (over.value) passFilm(props.id, slips.value === 0)
}
</script>

<template>
  <div v-if="questions.length" class="quiz">
    <button v-if="!open" class="plain" @click="start">
      확인 문제 {{ questions.length }}개 풀기<span v-if="filmPassed(id)"> · 풀었어요</span>
    </button>
    <template v-else-if="!over">
      <p class="q">
        <span class="n">확인 문제 {{ at + 1 }}/{{ questions.length }}</span>
        <RichText :text="questions[at]!.q" />
      </p>
      <div class="choices">
        <button
          v-for="(c, i) in questions[at]!.choices"
          :key="`${at}-${i}`"
          :class="{ right: right && i === questions[at]!.answer, wrong: wrong.includes(i) }"
          :disabled="wrong.includes(i) || (right && i !== questions[at]!.answer)"
          @click="pick(i)"
        >
          <RichText :text="c" />
        </button>
      </div>
      <p v-if="right" class="why" role="status">맞아요. <RichText :text="questions[at]!.why" /></p>
      <p v-else-if="wrong.length" class="why" role="status">아쉬워요. 하나 더 골라 보세요.</p>
      <button v-if="right" class="plain" @click="next">{{ at + 1 < questions.length ? '다음 문제' : '끝내기' }}</button>
    </template>
    <p v-else class="why" role="status">
      {{ slips ? `다 풀었어요. ${questions.length}개 중 ${slips}개는 다시 골랐어요.` : '한 번에 다 맞혔어요.' }}
      <button class="plain" @click="start">다시 풀기</button>
    </p>
  </div>
</template>

<style scoped>
.quiz {
  padding: 12px 14px 14px;
  border-top: 1px solid var(--line);
  font-size: 14px;
}
.plain {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.plain:hover {
  border-color: var(--sky-strong);
}
.plain span {
  color: var(--muted);
  font-weight: 400;
}
.q {
  margin: 0 0 10px;
  font-weight: 700;
}
.n {
  display: block;
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
}
.choices {
  display: grid;
  gap: 6px;
}
.choices button {
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.choices button:hover:not(:disabled) {
  border-color: var(--sky-strong);
}
.choices .right {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
  font-weight: 700;
}
.choices button:disabled {
  color: var(--muted);
  cursor: default;
}
.choices .wrong {
  text-decoration: line-through;
}
.why {
  margin: 10px 0;
}
.quiz > :last-child {
  margin-bottom: 0;
}
</style>
