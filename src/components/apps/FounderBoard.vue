<script setup lang="ts">
import { computed } from 'vue'
import { balance } from '../../config/balance'
import { founderStages, pointParts } from '../../data/founder'
import { founderTopics } from '../../founder'
import { projectDir } from '../../founder/score'
import {
  bestDemo,
  checkProject,
  chooseTopic,
  demoOpen,
  finishFounder,
  founderDone,
  founderTitle,
  founderTopic,
  judging,
  presentDemo,
} from '../../game/founder'
import { store } from '../../game/store'
import { hasOwnKey } from '../../game/ai'
import type { FounderCheck } from '../../data/founder'
import { won } from '../../game/wallet'
import { openApp } from '../../os/windows'
import AppIcon from '../os/AppIcon.vue'
import TeamCard from './TeamCard.vue'

/** Topics with no past project to compare to (their `like`). */
const NEW_TOPIC = '새 주제'

/** 창업자 루트의 포털: 주제 고르기, 여섯 단계, 점검, 데모데이. */

const f = computed(() => store.founder)
const today = computed(() => store.career.day)
const demoIn = computed(() => Math.max(0, f.value.nextDemo - today.value))
const lastDemo = computed(() => f.value.demos[f.value.demos.length - 1] ?? null)
const check = computed(() => f.value.lastCheck)
const reachedCount = computed(() => founderStages.filter((s) => f.value.stages[s.id] !== undefined).length)

/** Who judged the 20 points, or why nobody did. */
function aiLine(c: FounderCheck): string {
  if (c.ai?.review)
    return c.ai.by === 'own' ? 'AI 심사: 내 키로 3번 매긴 중간값' : 'AI 심사: 서버 AI 로 3번 매긴 중간값'
  return c.ai?.note ? `${c.ai.note} AI 심사 없이 최대 80점.` : 'AI 심사 없이 최대 80점'
}

async function pick(id: string) {
  await chooseTopic(id)
}

async function present() {
  await presentDemo()
  if (f.value.demoLeft === 0) finishFounder()
}
</script>

<template>
  <div class="board">
    <header class="top">
      <div>
        <p class="where">내 사무실 · 창업 {{ today - f.since }}일째</p>
        <h1>{{ founderTopic ? founderTopic.title : '무엇을 만들까요?' }}</h1>
        <p v-if="founderTopic" class="path">
          <code>{{ projectDir(founderTopic) }}</code>
        </p>
      </div>
      <dl class="meta">
        <div>
          <dt>창업 자금</dt>
          <dd>{{ won(f.fund) }}</dd>
          <small>{{ balance.founder.costEvery }}일마다 운영비 {{ won(balance.founder.cost) }}</small>
        </div>
        <div>
          <dt>다음 데모데이</dt>
          <dd v-if="f.demoLeft === 0">끝</dd>
          <dd v-else-if="demoIn === 0">오늘</dd>
          <dd v-else>{{ demoIn }}일 뒤</dd>
          <small>남은 발표 {{ f.demoLeft }}회</small>
        </div>
      </dl>
    </header>

    <section v-if="!founderTopic" class="pick">
      <p class="lead">주제는 한 번만 고를 수 있어요. 고르면 저장소 키트가 터미널에 깔려요.</p>
      <ul>
        <li v-for="t in founderTopics" :key="t.id">
          <h3>{{ t.title }}</h3>
          <p>{{ t.summary }}</p>
          <small
            >{{ t.like === NEW_TOPIC ? '처음 만드는 주제예요' : `예전에 만든 「${t.like}」 와 닮았어요` }} ·
            {{ t.lang === 'sql' ? 'SQL' : 'Python' }}</small
          >
          <button class="primary-btn" @click="pick(t.id)">이 주제로 시작</button>
        </li>
      </ul>
    </section>

    <template v-else>
      <section class="stages" aria-label="진행 단계">
        <ol>
          <li v-for="s in founderStages" :key="s.id" :class="{ on: f.stages[s.id] !== undefined }">
            <span class="mark" />
            <strong>{{ s.name }}</strong>
            <small v-if="f.stages[s.id] !== undefined">Day {{ f.stages[s.id] }}</small>
            <small v-else>{{ s.how }}</small>
          </li>
        </ol>
        <p class="count">{{ reachedCount }}/{{ founderStages.length }} 단계</p>
      </section>

      <div class="cols">
        <section class="panel">
          <div class="panel-head">
            <h2>점검</h2>
            <div class="actions">
              <button class="ghost" @click="openApp('terminal')"><AppIcon app="terminal" :size="20" />터미널</button>
              <button class="ghost" @click="openApp('notes')"><AppIcon app="notes" :size="20" />개발 노트</button>
              <button class="ghost" @click="openApp('pair')"><AppIcon app="pair" :size="20" />AI 짝꿍</button>
              <button class="primary-btn" :disabled="judging.busy" @click="checkProject()">
                {{ judging.busy ? '심사 중…' : '점검하기' }}
              </button>
            </div>
          </div>
          <template v-if="check">
            <p class="total">
              <b>{{ check.total }}</b> / 100 <small>Day {{ check.day }} 점검</small>
            </p>
            <ul class="parts">
              <li v-for="p in pointParts" :key="p.id" :class="{ off: p.id === 'ai' && !check.ai?.review }">
                <span>{{ p.name }}</span>
                <span class="bar"><span :style="{ width: `${(check.points[p.id] / p.max) * 100}%` }" /></span>
                <span class="num">{{ check.points[p.id] }}/{{ p.max }}</span>
              </li>
            </ul>
            <p class="ai-note">{{ aiLine(check) }}</p>
            <h3>남은 일</h3>
            <ul class="todo">
              <li v-for="t in check.todo" :key="t">{{ t }}</li>
            </ul>
          </template>
          <p v-else class="lead">
            점검하면 지금 저장소를 숨겨진 시나리오로 돌려 봐요. 데모데이 심사와 똑같은 채점이에요.
            {{
              hasOwnKey()
                ? '내 AI 키가 있어서 점검할 때도 AI 심사를 해요.'
                : 'AI 심사는 데모데이에 서버 AI 가 해요. AI 설정에서 본인 키를 넣으면 점검에서도 받아요.'
            }}
          </p>
        </section>

        <section class="panel">
          <h2>데모데이</h2>
          <div v-if="demoOpen()" class="demo-now">
            <p>오늘 발표할 수 있어요. 지금 저장소 그대로 심사해요.</p>
            <button class="primary-btn" :disabled="judging.busy" @click="present">데모데이 발표</button>
          </div>
          <p v-else-if="f.demoLeft > 0" class="lead">Day {{ f.nextDemo }} 에 발표할 수 있어요.</p>
          <ol v-if="f.demos.length" class="demos">
            <li v-for="(d, i) in f.demos" :key="i" :class="{ best: d === bestDemo }">
              <span>{{ i + 1 }}회차 · Day {{ d.day }}</span>
              <b>{{ d.total }}점</b>
            </li>
          </ol>
          <div v-if="lastDemo && !founderDone()" class="after">
            <p>
              최고 {{ bestDemo?.total }}점이면 「{{ founderTitle.title }}」. 여기서 마무리하거나, 다듬어서 다음
              데모데이에 다시 발표할 수 있어요.
            </p>
            <button class="primary-btn" @click="finishFounder()">이 점수로 마무리</button>
          </div>
          <button v-if="founderDone()" class="primary-btn" @click="finishFounder()">엔딩 다시 보기</button>
        </section>
      </div>
      <TeamCard class="founder-team" />
    </template>
  </div>
</template>

<style scoped>
.board {
  padding: 20px;
  background: var(--bg);
  overflow-y: auto;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.where {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h1 {
  margin: 4px 0 0;
  font-size: 22px;
}
.path {
  margin: 4px 0 0;
  font-size: 12px;
}
.path code {
  font-family: var(--mono);
  color: var(--code);
}
.meta {
  display: flex;
  gap: 10px;
  margin: 0;
}
.meta div {
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  min-width: 132px;
}
.meta dt {
  font-size: 11px;
  color: var(--muted);
}
.meta dd {
  margin: 2px 0;
  font-size: 17px;
  font-weight: 700;
}
.meta small {
  font-size: 11px;
  color: var(--faint);
}
.lead {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--muted);
}
.pick ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pick li {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.pick h3 {
  margin: 0;
  font-size: 16px;
}
.pick p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  flex: 1;
}
.pick small {
  font-size: 11px;
  color: var(--muted);
}
.pick .primary-btn {
  margin-top: 6px;
  align-self: flex-start;
}

.stages {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.stages ol {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
}
.stages li {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 18px;
  padding-right: 8px;
}
.stages li::before {
  content: '';
  position: absolute;
  top: 6px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--line);
}
.stages li.on::before {
  background: var(--sky-strong);
}
.mark {
  position: absolute;
  top: 1px;
  left: 0;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--line);
  background: var(--surface);
}
.stages li.on .mark {
  border-color: var(--accent);
  background: var(--accent);
}
.stages strong {
  font-size: 13px;
}
.stages small {
  font-size: 11px;
  color: var(--muted);
  line-height: 1.35;
}
.stages li.on small {
  color: var(--sky-strong);
  font-weight: 600;
}
.count {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.founder-team {
  margin-top: 14px;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 14px;
}
.panel {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}
.panel > h2 {
  margin-bottom: 10px;
}
h3 {
  margin: 14px 0 6px;
  font-size: 13px;
}
.actions {
  display: flex;
  gap: 6px;
}
.ghost {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 5px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.ghost:hover {
  background: var(--sky-soft);
}
.primary-btn {
  padding: 8px 16px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.primary-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.total {
  margin: 0 0 10px;
  font-size: 13px;
}
.total b {
  font-size: 30px;
}
.total small {
  margin-left: 6px;
  color: var(--muted);
}
.parts {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.parts li {
  display: grid;
  grid-template-columns: 92px 1fr 48px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.bar {
  height: 8px;
  border-radius: 4px;
  background: var(--sky-soft);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--sky-strong);
}
.num {
  text-align: right;
  font-weight: 700;
}
.parts li.off {
  color: var(--faint);
}
.ai-note {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--muted);
}
.todo {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.6;
}
.demo-now {
  padding: 12px;
  border: 1px solid var(--sky-strong);
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.demo-now p {
  margin: 0 0 8px;
  font-size: 13px;
}
.demos {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.demos li {
  display: flex;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
.demos li.best b {
  color: var(--sky-strong);
}
.after p {
  margin: 12px 0 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
@media (max-width: 720px) {
  .cols {
    grid-template-columns: 1fr;
  }
  .stages ol {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    row-gap: 10px;
  }
}
</style>
