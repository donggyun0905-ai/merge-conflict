<script setup lang="ts">
import { computed, ref } from 'vue'
import BossAvatar from './BossAvatar.vue'
import { bosses } from '../data/messages'
import { founderStages, pointParts, readmeIntro } from '../data/founder'
import {
  bestDemo,
  closeFounderEnding,
  downloadProject,
  founderDone,
  founderEnding,
  founderLettersNow,
  founderTitle,
  founderTopic,
} from '../game/founder'
import { store } from '../game/store'
import { criteria } from '../founder/rubric'

/** 창업자 엔딩: the project's own page. The best demo day decides the title. */

const intro = computed(() => readmeIntro(founderEnding.readme))
const saving = ref(false)

async function save() {
  saving.value = true
  try {
    await downloadProject()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Transition name="ending">
    <div v-if="founderEnding.open && founderTopic && bestDemo" class="veil">
      <section class="paper" role="dialog" aria-label="창업자 엔딩 · 프로젝트 소개">
        <header class="hero">
          <p class="kicker">{{ founderTitle.title }} · 창업 {{ store.career.day - store.founder.since }}일</p>
          <h2>{{ founderTopic.title }}</h2>
          <p class="desc">{{ intro || founderTopic.summary }}</p>
          <p class="score">
            <b>{{ bestDemo.total }}</b><span>/ 100 · 최고 데모</span>
          </p>
        </header>

        <div class="body">
          <p class="title-desc">{{ founderTitle.desc }}</p>

          <dl class="parts">
            <div v-for="p in pointParts" :key="p.id" :class="{ off: p.id === 'ai' && bestDemo.ai === 'none' }">
              <dt>{{ p.name }}</dt>
              <dd>
                {{ bestDemo.points[p.id] }}<small>/ {{ p.max }}</small>
              </dd>
            </div>
          </dl>
          <p class="ai-note">
            {{
              bestDemo.ai === 'none'
                ? '이 데모는 AI 심사 없이 매겼어요 (최대 80점).'
                : `설계 · 완성도는 ${bestDemo.ai === 'own' ? '내 AI 키' : '서버 AI'}로 3번 매긴 중간값이에요.`
            }}
          </p>
          <ul v-if="bestDemo.review" class="reasons">
            <li v-for="c in bestDemo.review.criteria" :key="c.id">
              <b>{{ criteria.find((x) => x.id === c.id)!.name }} {{ c.score }}/5</b>
              <span>{{ c.failed ? 'AI 심사 실패' : c.reason }}</span>
            </li>
          </ul>

          <ol class="timeline" aria-label="단계 기록">
            <li v-for="s in founderStages" :key="s.id" :class="{ on: store.founder.stages[s.id] !== undefined }">
              <span class="dot" />
              <strong>{{ s.name }}</strong>
              <small>{{ store.founder.stages[s.id] !== undefined ? `Day ${store.founder.stages[s.id]}` : '-' }}</small>
            </li>
          </ol>

          <section class="demos" aria-label="데모데이 기록">
            <h3>데모데이</h3>
            <ol>
              <li v-for="(d, i) in store.founder.demos" :key="i" :class="{ best: d === bestDemo }">
                <span>{{ i + 1 }}회차 · Day {{ d.day }}</span
                ><b>{{ d.total }}점</b>
              </li>
            </ol>
          </section>

          <div class="letters">
            <article v-for="l in founderLettersNow" :key="l.from" :class="['letter', l.from]">
              <span class="avatar"><BossAvatar :boss="l.from" size="100%" /></span>
              <div>
                <strong>{{ bosses[l.from].name }}</strong>
                <small>{{ l.from === 'angel' ? '멘토' : '투자 심사역' }}</small>
                <p>{{ l.text }}</p>
              </div>
            </article>
          </div>
        </div>

        <footer>
          <button class="ghost" :disabled="saving" @click="save">
            {{ saving ? '묶는 중…' : '프로젝트 ZIP 내보내기' }}
          </button>
          <button class="primary" @click="closeFounderEnding">
            {{ founderDone() ? '닫기' : '사무실로 돌아가기' }}
          </button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 58;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(14, 18, 23, 0.72);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(780px, 100%);
  max-height: 100%;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.35);
  overflow: hidden;
}
.hero {
  position: relative;
  padding: 26px 160px 22px 28px;
  background: #121417;
  color: #fff;
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--sky);
}
h2 {
  margin: 6px 0 0;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.desc {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.78);
}
.score {
  position: absolute;
  right: 28px;
  bottom: 22px;
  margin: 0;
  text-align: right;
}
.score b {
  display: block;
  font-size: 52px;
  line-height: 1;
  color: var(--sky);
}
.score span {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
}
.body {
  padding: 18px 28px 4px;
  overflow-y: auto;
}
.title-desc {
  margin: 0 0 14px;
  font-size: 14px;
  font-weight: 600;
}
.parts {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
  margin: 0;
}
.parts div {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.parts div.off {
  background: var(--surface-2);
  color: var(--faint);
}
dt {
  font-size: 12px;
  color: var(--muted);
}
dd {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: 700;
}
dd small {
  margin-left: 2px;
  font-size: 12px;
  font-weight: 400;
  color: var(--muted);
}
.reasons {
  display: grid;
  gap: 4px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  line-height: 1.5;
}
.reasons b {
  margin-right: 8px;
}
.reasons span {
  color: var(--muted);
}
.ai-note {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--muted);
}
.timeline {
  display: flex;
  margin: 20px 0 0;
  padding: 0;
  list-style: none;
}
.timeline li {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 13px;
}
.timeline li::before {
  content: '';
  position: absolute;
  top: 6px;
  left: 50%;
  right: -50%;
  height: 2px;
  background: var(--line);
}
.timeline li:last-child::before {
  display: none;
}
.timeline li.on::before {
  background: var(--sky);
}
.dot {
  position: relative;
  z-index: 1;
  width: 14px;
  height: 14px;
  margin-bottom: 6px;
  border: 3px solid var(--line);
  border-radius: 50%;
  background: var(--surface);
}
.timeline li.on .dot {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
}
.timeline small {
  color: var(--muted);
}
.demos {
  margin-top: 18px;
  padding: 12px 16px;
  border-left: 3px solid var(--sky-strong);
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.demos h3 {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--muted);
}
.demos ol {
  margin: 0;
  padding: 0;
  list-style: none;
}
.demos li {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 14px;
}
.demos li.best b {
  color: var(--sky-strong);
}
.letters {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 18px 0 16px;
}
.letter {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--angel-soft);
  overflow: hidden;
}
.letter.devil .avatar {
  background: var(--devil-soft);
}
.letter small {
  margin-left: 6px;
  font-size: 12px;
  color: var(--faint);
}
.letter p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
}
footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 28px 20px;
  border-top: 1px solid var(--line);
}
button.primary,
button.ghost {
  padding: 10px 20px;
  border-radius: var(--radius-sm);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
button.primary {
  border: 0;
  background: var(--accent);
  color: #fff;
}
button.ghost {
  border: 1px solid var(--accent);
  background: var(--surface);
  color: var(--accent);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
@media (max-width: 640px) {
  .hero {
    padding-right: 28px;
  }
  .score {
    position: static;
    margin-top: 12px;
    text-align: left;
  }
  .parts {
    grid-template-columns: repeat(3, 1fr);
  }
  .letters {
    grid-template-columns: 1fr;
  }
}
.ending-enter-active,
.ending-leave-active {
  transition: opacity 0.4s;
}
.ending-enter-from,
.ending-leave-to {
  opacity: 0;
}
</style>
