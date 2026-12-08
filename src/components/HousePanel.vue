<script setup lang="ts">
import { computed } from 'vue'
import { homes } from '../data/homes'
import type { Home, HouseId } from '../data/homes'
import { ranks } from '../data/ranks'
import { currentHome, depositToFund, moveBlocker, moveCost, moveTo, rentDue } from '../game/house'
import { onPath } from '../game/path'
import { store } from '../game/store'
import { weeklyPay, won } from '../game/wallet'

/** 집 알아보기 (8-7): the four homes, what each costs and gives, and the move. */
const emit = defineEmits<{ close: []; done: [text: string] }>()

const here = computed(() => currentHome())
const founder = computed(() => onPath('founder'))
const rankName = (h: Home) => ranks.find((r) => r.id === h.from)?.name ?? h.from

function moveLabel(h: Home): string {
  const cost = moveCost(h.id)
  if (cost > 0) return `이사하기 · ${won(cost)} 더 내기`
  if (cost < 0) return `이사하기 · ${won(-cost)} 돌려받기`
  return '이사하기'
}

function rentLine(h: Home): string {
  if (!h.rent) return h.deposit ? '월세 없음' : '-'
  const due = Math.round((weeklyPay() * h.rent) / 100) * 100
  return `주급날 주급의 ${Math.round(h.rent * 100)}% (지금 ${won(due)})`
}

function move(id: HouseId) {
  const why = moveTo(id)
  emit('done', why ?? `${here.value.name}(으)로 이사했어요.`)
  if (!why) emit('close')
}

function toFund() {
  const amount = store.house.deposit
  const why = depositToFund()
  emit('done', why ?? `보증금 ${won(amount)}을 창업 자금에 넣고 원룸으로 옮겼어요.`)
  if (!why) emit('close')
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="houses" role="dialog" aria-label="집 알아보기">
      <header>
        <div>
          <strong>집 알아보기</strong>
          <small>
            지금: {{ here.name }}
            <template v-if="store.house.deposit"> · 보증금 {{ won(store.house.deposit) }}</template>
            <template v-if="rentDue()"> · 월세 {{ won(rentDue()) }}</template>
          </small>
        </div>
        <button class="x" @click="emit('close')">닫기</button>
      </header>
      <p class="hint">보증금은 돌려받는 돈이에요. 더 작은 집으로 옮기면 차액이 통장으로 돌아와요.</p>
      <ul>
        <li v-for="h in homes" :key="h.id" :class="{ here: h.id === here.id }">
          <div class="top">
            <strong>{{ h.name }}</strong>
            <span v-if="h.id === here.id" class="tag">사는 곳</span>
            <span v-else class="tag soft">{{ rankName(h) }}부터</span>
          </div>
          <p class="desc">{{ h.desc }}</p>
          <dl>
            <dt>보증금</dt>
            <dd>{{ h.deposit ? won(h.deposit) : '없음' }}</dd>
            <dt>월세</dt>
            <dd>{{ rentLine(h) }}</dd>
            <dt>출근</dt>
            <dd>{{ h.commute }}분</dd>
          </dl>
          <p v-if="h.perks.length" class="perks">{{ h.perks.join(' · ') }}</p>
          <button
            v-if="h.id !== here.id"
            class="go"
            :disabled="!!moveBlocker(h.id)"
            :title="moveBlocker(h.id) ?? ''"
            @click="move(h.id)"
          >
            {{ moveBlocker(h.id) ?? moveLabel(h) }}
          </button>
        </li>
      </ul>
      <button v-if="founder && store.house.deposit" class="fund" :disabled="!!moveBlocker('studio')" @click="toFund">
        보증금 {{ won(store.house.deposit) }}을 창업 자금으로 (원룸으로 옮겨요)
      </button>
      <p class="hint">이사는 저녁 2시간이 걸리고, 한 번 옮기면 5일 뒤에 다시 옮길 수 있어요.</p>
    </section>
  </div>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 380px 24px 24px;
  background: rgba(14, 18, 23, 0.28);
}
.houses {
  width: min(760px, 100%);
  max-height: 100%;
  overflow: auto;
  padding: 18px;
  border-radius: var(--radius);
  background: #fff;
  box-shadow: 0 18px 48px rgba(14, 18, 23, 0.25);
}
header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
header div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
header strong {
  font-size: 18px;
}
header small,
.hint {
  color: var(--muted);
  font-size: 12px;
}
.hint {
  margin: 10px 0;
}
.x {
  padding: 4px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
ul {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
li.here {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 11px;
}
.tag.soft {
  background: #eef2f5;
  color: var(--muted);
}
.desc {
  margin: 0;
  font-size: 13px;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 10px;
  margin: 0;
  font-size: 12px;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.perks {
  margin: 0;
  color: var(--sky-strong);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}
.go,
.fund {
  margin-top: auto;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.fund {
  width: 100%;
  margin-top: 10px;
}
.go:disabled,
.fund:disabled {
  background: #eef2f5;
  color: var(--muted);
  cursor: default;
}
</style>
