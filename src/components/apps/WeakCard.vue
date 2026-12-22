<script setup lang="ts">
import { computed, ref } from 'vue'
import { stackById } from '../../data/stacks'
import { checkDrill, drill, drillBlocker, laying, startDrill } from '../../game/drill'
import { openChapter } from '../../game/textbook'
import { weakSpots } from '../../game/weak'
import { mainWorkspace } from '../../game/workspaces'

/** 약한 곳 on the portal: chapters worth another look, with the wiki and one more problem beside each. */
const SHOWN = 3
const all = ref(false)
const spots = computed(() => (all.value ? weakSpots.value : weakSpots.value.slice(0, SHOWN)))
const levels = ['', '쉬움', '보통', '어려움']

const tried = ref(false)
async function check() {
  await checkDrill(mainWorkspace)
  tried.value = true
}
async function take(chapter: string) {
  tried.value = false
  await startDrill(mainWorkspace, chapter)
}
</script>

<template>
  <section v-if="weakSpots.length || drill" class="card weak">
    <div class="head">
      <h2>약한 곳</h2>
      <span class="lead">틀렸거나 힌트를 본 장이에요. 맞히거나 문제를 풀면 사라져요.</span>
    </div>
    <ul v-if="spots.length">
      <li v-for="s in spots" :key="s.chapter.id">
        <div class="what">
          <span class="title">{{ s.chapter.title }}</span>
          <span class="why">{{ s.chapter.book.title }} · {{ s.why }}</span>
        </div>
        <button class="ghost-btn" @click="openChapter(s.chapter.id)">교과서 보기</button>
        <button
          class="ghost-btn"
          :disabled="laying || !!drillBlocker(s.chapter.id)"
          :title="drillBlocker(s.chapter.id) ?? ''"
          @click="take(s.chapter.id)"
        >
          비슷한 문제
        </button>
      </li>
    </ul>
    <button v-if="weakSpots.length > SHOWN" class="more" @click="all = !all">
      {{ all ? '접기' : `${weakSpots.length - SHOWN}개 더 보기` }}
    </button>
    <div v-if="drill" class="drill" :class="{ done: drill.done }">
      <p class="title">
        비슷한 문제 · {{ drill.template.title }}
        <span class="why">{{ stackById[drill.template.stack].name }} · {{ levels[drill.template.level] }}</span>
      </p>
      <p>{{ drill.problem.text }}</p>
      <p class="why">
        <code>cd ~/daily/{{ drill.template.dir }}</code>
      </p>
      <p class="why">힌트: {{ drill.problem.hint }}</p>
      <p v-if="drill.done" class="ok">통과했어요. 더 풀고 싶으면 위에서 또 받을 수 있어요.</p>
      <div v-else class="foot">
        <span v-if="tried" class="why">아직 결과가 맞지 않아요.</span>
        <button class="ghost-btn" @click="check">채점하기</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.weak {
  margin-bottom: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.lead,
.why {
  color: var(--muted);
  font-size: 12px;
}
ul {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 2px;
  border-top: 1px solid var(--line);
}
.what {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}
.title {
  font-size: 14px;
  font-weight: 700;
}
.ghost-btn {
  flex: none;
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.ghost-btn:hover:not(:disabled) {
  border-color: var(--text);
}
.ghost-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.more {
  padding: 4px 2px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.drill {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 14px;
  line-height: 1.6;
}
.drill p {
  margin: 0 0 4px;
}
.drill .title .why {
  margin-left: 6px;
  font-weight: 400;
}
.drill.done {
  background: var(--surface-2);
}
.ok {
  font-weight: 700;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
</style>
