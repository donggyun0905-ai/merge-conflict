<script setup lang="ts">
import { computed, ref } from 'vue'
import { balance } from '../../config/balance'
import { staffLabel } from '../../data/staff'
import { stackById } from '../../data/stacks'
import { chapterById } from '../../data/textbook'
import { checkDaily, dailyStreak, dailyToday } from '../../game/daily'
import { openChapter } from '../../game/textbook'
import { store } from '../../game/store'
import { won } from '../../game/wallet'
import { mainWorkspace } from '../../game/workspaces'

const D = balance.daily
const levels = ['', '쉬움', '보통', '어려움']
const solved = computed(() => dailyToday.value.filter((i) => i.done).length)
const nextBonus = computed(() => {
  const at = Object.keys(D.streakRewards)
    .map(Number)
    .sort((a, b) => a - b)
    .find((n) => n > dailyStreak.value)
  return at ? { at, cash: D.streakRewards[at]! } : null
})

const open = ref<string | null>(null)
const busy = ref(false)
const tried = ref(false)
async function check() {
  busy.value = true
  await checkDaily(mainWorkspace)
  busy.value = false
  tried.value = true
}
</script>

<template>
  <section v-if="dailyToday.length" class="card daily">
    <div class="head">
      <h2>오늘의 미션</h2>
      <span class="count">{{ solved }}/{{ dailyToday.length }}</span>
      <span class="streak" :title="`최고 ${store.daily.best}일`">연속 {{ dailyStreak }}일</span>
    </div>
    <ul>
      <li v-for="item in dailyToday" :key="item.id" :class="{ done: item.done }">
        <button class="row" :aria-expanded="open === item.id" @click="open = open === item.id ? null : item.id">
          <span class="check">{{ item.done ? '✓' : '' }}</span>
          <span class="title">{{ item.template.title }}</span>
          <span class="meta"
            >{{ stackById[item.template.stack].name }} · {{ levels[item.template.level] }} ·
            {{ won(D.cash[item.template.level]!) }}</span
          >
        </button>
        <div v-if="open === item.id" class="body">
          <p>{{ item.problem.text }}</p>
          <p class="where">
            <code>cd ~/daily/{{ item.template.dir }}</code> · {{ staffLabel(item.mentor) }}
          </p>
          <p class="hint">힌트: {{ item.problem.hint }}</p>
          <button
            v-if="chapterById[item.template.chapter ?? '']"
            class="ghost-btn"
            @click="openChapter(item.template.chapter!)"
          >
            교과서에서 배우기: {{ chapterById[item.template.chapter!]!.title }}
          </button>
        </div>
      </li>
    </ul>
    <div class="foot">
      <p v-if="solved === dailyToday.length">오늘 문제를 다 풀었어요. 내일 아침 새 문제가 와요.</p>
      <p v-else-if="nextBonus">
        모두 푼 날이 {{ nextBonus.at }}일 이어지면 보너스 {{ won(nextBonus.cash) }}. 문제는 내일 아침 사라져요.
      </p>
      <p v-if="tried && solved < dailyToday.length" class="why">아직 결과가 맞지 않아요.</p>
      <button v-if="solved < dailyToday.length" class="ghost-btn" :disabled="busy" @click="check">채점하기</button>
    </div>
  </section>
</template>

<style scoped>
.daily {
  margin-bottom: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.head h2 {
  font-size: 13px;
  font-weight: 600;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.head h2 {
  margin: 0;
}
.count {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.streak {
  margin-left: auto;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--sky);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
}
ul {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}
li {
  border-top: 1px solid var(--line);
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 2px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.check {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--text);
  border-radius: 5px;
  font-size: 12px;
  font-weight: 800;
}
.done .check {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
  color: #fff;
}
.title {
  font-size: 14px;
  font-weight: 700;
}
.done .title {
  color: var(--muted);
  text-decoration: line-through;
}
.meta {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}
.body {
  padding: 0 2px 10px 28px;
  font-size: 13px;
  line-height: 1.55;
}
.body p {
  margin: 0 0 4px;
}
.where {
  color: var(--muted);
}
code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-2);
  color: var(--text);
  font-family: var(--mono);
  font-size: 12px;
}
.hint {
  color: var(--muted);
}
.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--muted);
}
.foot p {
  margin: 0;
}
.foot .why {
  color: var(--text);
  font-weight: 700;
}
.ghost-btn {
  margin-left: auto;
  padding: 6px 12px;
  border: 1px solid var(--text);
  border-radius: 8px;
  background: none;
  color: var(--text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.ghost-btn:disabled {
  opacity: 0.5;
}
</style>
