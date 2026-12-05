<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  dateLabel,
  seasonNames,
  seasonOf,
  weekendActivities,
  weekendActivityById,
  weekendBefore,
} from '../data/calendar'
import type { WeekendActivity } from '../data/calendar'
import { statNames } from '../data/home'
import type { StatId } from '../data/home'
import { finishWeekend, pickWeekend, weekendBlocked } from '../game/calendar'
import { store } from '../game/store'
import { won } from '../game/wallet'

/** The weekend before a Monday: spend Saturday and Sunday, then go to work. */

const w = computed(() => store.calendar.weekend)
const days = computed(() => (w.value ? weekendBefore(w.value.day) : null))
const season = computed(() => (days.value ? seasonNames[seasonOf(days.value[0])] : ''))
const turn = computed(() => w.value?.picks.length ?? 0)
const error = ref('')

function effects(a: WeekendActivity): string {
  const parts: string[] = []
  if (a.condition) parts.push(`컨디션 ${a.condition > 0 ? '+' : '−'}${Math.abs(a.condition)}`)
  for (const [stat, n] of Object.entries(a.stats ?? {}) as [StatId, number][]) parts.push(`${statNames[stat]} +${n}`)
  if (a.cost) parts.push(won(a.cost))
  return parts.join(' · ')
}

function pick(id: string) {
  error.value = pickWeekend(id) ?? ''
}
</script>

<template>
  <Transition name="weekend">
    <div v-if="w && days" class="veil" role="dialog" aria-modal="true" aria-labelledby="weekend-title">
      <div class="sheet">
        <header>
          <p class="kicker">{{ season }} 주말</p>
          <h1 id="weekend-title">{{ dateLabel(days[0]) }} – {{ dateLabel(days[1]) }}</h1>
          <p class="sub">이틀 동안 무엇을 할까요? 하루에 하나씩 골라요.</p>
        </header>

        <ol class="days">
          <li v-for="i in [0, 1]" :key="i" :class="{ now: turn === i, past: turn > i }">
            <span class="day">{{ i === 0 ? '토요일' : '일요일' }}</span>
            <span class="what">{{
              w.picks[i] ? weekendActivityById[w.picks[i]!]!.label : turn === i ? '고르는 중' : ''
            }}</span>
          </li>
        </ol>

        <div v-if="turn < 2" class="choices">
          <button
            v-for="a in weekendActivities"
            :key="a.id"
            class="choice"
            :disabled="!!weekendBlocked(a.id)"
            :title="weekendBlocked(a.id) ?? ''"
            @click="pick(a.id)"
          >
            <strong>{{ a.label }}</strong>
            <span>{{ a.desc }}</span>
            <small>{{ effects(a) }}</small>
          </button>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>

        <footer>
          <span class="cond">컨디션 {{ store.condition.value }} · 잔액 {{ won(store.wallet.cash) }}</span>
          <button class="go" :class="{ ready: turn >= 2 }" @click="finishWeekend">
            {{ turn >= 2 ? '월요일 출근' : '그냥 쉬고 출근' }}
          </button>
        </footer>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(14, 18, 23, 0.55);
}
.sheet {
  display: grid;
  gap: 18px;
  width: min(640px, 100%);
  max-height: 100%;
  padding: 26px 28px;
  overflow-y: auto;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
}
.kicker {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #2b7bb9;
}
h1 {
  margin: 4px 0 0;
  font-size: 22px;
}
.sub {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 14px;
}
.days {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.days li {
  display: grid;
  gap: 2px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
}
.days li.now {
  border-color: #111418;
  box-shadow: inset 0 0 0 1px #111418;
}
.days li.past {
  background: #e4f2fb;
  border-color: #e4f2fb;
}
.day {
  font-size: 12px;
  color: var(--muted);
}
.what {
  min-height: 1.4em;
  font-weight: 700;
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.choice {
  display: grid;
  gap: 3px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.choice:hover:not(:disabled) {
  border-color: #7cc4f0;
  background: #f3f9fd;
}
.choice:focus-visible,
.go:focus-visible {
  outline: 2px solid #2b7bb9;
  outline-offset: 2px;
}
.choice:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.choice span {
  font-size: 13px;
  color: var(--muted);
}
.choice small {
  font-size: 12px;
  color: #2b7bb9;
  font-weight: 700;
}
.error {
  margin: 0;
  color: #c0392b;
  font-size: 13px;
}
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.cond {
  font-size: 13px;
  color: var(--muted);
}
.go {
  padding: 10px 20px;
  border: 1px solid #111418;
  border-radius: 999px;
  background: #fff;
  font-weight: 700;
  cursor: pointer;
}
.go.ready {
  background: #111418;
  color: #fff;
}
.weekend-enter-active,
.weekend-leave-active {
  transition: opacity 0.25s;
}
.weekend-enter-from,
.weekend-leave-to {
  opacity: 0;
}
</style>
