<script setup lang="ts">
import { computed } from 'vue'
import { PRACTICE, practiceBlocker, startPractice, topicProgress } from '../../game/interviewPractice'
import { store } from '../../game/store'

/** 면접 연습 on the portal: the mixed mock interview, or one topic. */
const blocker = computed(() => practiceBlocker())
const ready = computed(() => topicProgress.value.reduce((n, t) => n + t.ready, 0))
const total = computed(() => topicProgress.value.reduce((n, t) => n + t.total, 0))
</script>

<template>
  <section class="card interview">
    <div class="head">
      <h2>면접 연습</h2>
      <span class="count" :title="`핵심을 ${PRACTICE.readyPct}% 이상 말한 질문`">{{ ready }}/{{ total }}</span>
      <span v-if="store.interviewPractice.count" class="times">{{ store.interviewPractice.count }}번 연습함</span>
    </div>
    <p class="lead">
      대기업 신입 데이터 엔지니어 면접에서 자주 나오는 주제를 게임에서 배운 내용으로 연습해요. 답에서 빠진 부분은
      면접관이 꼬리질문으로 물어요. 연습하는 동안 게임 시간은 멈춰요.
    </p>
    <div class="mock">
      <button class="primary-btn" :disabled="!!blocker" @click="startPractice(null)">
        모의 면접 {{ PRACTICE.mock.length }}문제
      </button>
      <span>{{ blocker ?? '프로젝트 · 기술 2개 · CS 기초 · 인성을 섞어서 물어요.' }}</span>
    </div>
    <ul aria-label="주제별 연습">
      <li v-for="t in topicProgress" :key="t.topic.id">
        <button class="topic" :disabled="!!blocker" @click="startPractice(t.topic.id)">
          <span class="name">{{ t.topic.name }}</span>
          <span class="done" :class="{ all: t.ready === t.total }">{{ t.ready }}/{{ t.total }}</span>
          <span class="desc">{{ t.topic.desc }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.interview {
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
.count {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.times {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
}
.lead {
  margin: 8px 0 12px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
}
.mock {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  color: var(--muted);
  font-size: 12px;
}
.primary-btn {
  padding: 9px 16px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 8px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.topic {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 8px;
  width: 100%;
  height: 100%;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.topic:hover:not(:disabled) {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
button:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.name {
  font-size: 14px;
  font-weight: 700;
}
.desc {
  grid-column: 1 / -1;
  color: var(--muted);
  font-size: 12px;
}
.done {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.done.all {
  color: var(--sky-strong);
}
</style>
