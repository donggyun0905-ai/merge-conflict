<script setup lang="ts">
import { computed, ref } from 'vue'
import { ACQUIRE_PCT, SELL_BACK, companies } from '../../data/companies'
import type { CompanyId } from '../../data/companies'
import { companyMissions } from '../../data/hard/company'
import {
  buyStake,
  companyRows,
  dividendOf,
  investBlocker,
  maxBuy,
  ownedCount,
  pctPrice,
  sellStake,
} from '../../game/companies'
import { store } from '../../game/store'
import { won } from '../../game/wallet'

/**
 * 증권 · 투자 (8-11): the user's own projects as small companies. Shares come from the founders
 * 1% at a time; at 51% the company is the player's (scene, its jobs on the portal, dividends).
 */
const picked = ref<CompanyId>(companies[0]!.id)
const pct = ref(1)
const message = ref<{ text: string; ok: boolean } | null>(null)

const closed = computed(() => investBlocker())
const cur = computed(() => companyRows.value.find((r) => r.company.id === picked.value)!)
const jobs = computed(() => companyMissions.filter((m) => m.company === picked.value))
const n = computed(() => Math.max(0, Math.floor(pct.value || 0)))
const toOwn = computed(() => Math.max(0, ACQUIRE_PCT - cur.value.stake))
const can = computed(() => maxBuy(cur.value.company))

function pick(id: CompanyId) {
  picked.value = id
  message.value = null
}

function buy(amount = n.value) {
  const name = cur.value.company.name
  const wasOwned = cur.value.owned
  const why = buyStake(picked.value, amount)
  if (why) message.value = { text: why, ok: false }
  else if (!wasOwned && cur.value.owned)
    message.value = { text: `${name} 인수! 업무 포털에 ${name} 일이 열렸어요.`, ok: true }
  else message.value = { text: `${name} 지분 ${amount}% 를 샀어요.`, ok: true }
}
function sell() {
  const why = sellStake(picked.value, n.value)
  message.value = why ? { text: why, ok: false } : { text: `지분 ${n.value}% 를 돌려줬어요.`, ok: true }
}

const eok = (w: number) => `${(w / 100_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억`
</script>

<template>
  <p v-if="closed" class="closed">{{ closed }}</p>
  <div v-else class="invest">
    <ul class="list" role="listbox" aria-label="회사">
      <li
        v-for="r in companyRows"
        :key="r.company.id"
        role="option"
        :aria-selected="r.company.id === picked"
        :class="{ on: r.company.id === picked }"
        @click="pick(r.company.id)"
      >
        <div class="name">
          <strong>{{ r.company.name }}</strong>
          <small>{{ r.company.stack.split(' · ').slice(0, 3).join(' · ') }}</small>
        </div>
        <div class="num">
          <b>{{ eok(r.company.price) }}</b>
          <small v-if="r.owned" class="own">인수 · {{ r.stake }}%</small>
          <small v-else-if="r.stake" class="mine">{{ r.stake }}%</small>
        </div>
      </li>
    </ul>

    <section class="detail">
      <div class="title">
        <strong>{{ cur.company.name }}</strong>
        <span class="big">{{ eok(cur.company.price) }}</span>
        <span class="repo">github.com/{{ cur.company.repo }}</span>
      </div>
      <p class="desc">{{ cur.company.desc }}</p>
      <p class="stack">{{ cur.company.stack }}</p>

      <div class="bar" role="img" :aria-label="`지분 ${cur.stake}%`">
        <span class="fill" :style="{ width: `${cur.stake}%` }"></span>
        <span class="line" :style="{ left: `${ACQUIRE_PCT}%` }"></span>
      </div>
      <p class="hint">
        내 지분 {{ cur.stake }}%
        <template v-if="cur.owned">
          · Day {{ cur.day }} 인수 · 분기 배당 {{ won(dividendOf(cur.company, cur.stake)) }}</template
        >
        <template v-else>
          · {{ ACQUIRE_PCT }}% 면 인수 (앞으로 {{ toOwn }}% · {{ won(pctPrice(cur.company) * toOwn) }})</template
        >
      </p>

      <div class="order">
        <label>
          지분
          <input v-model.number="pct" type="number" min="1" max="100" step="1" />
          %
        </label>
        <span class="amount">{{ won(pctPrice(cur.company) * n) }} · 1% {{ won(pctPrice(cur.company)) }}</span>
        <button :disabled="!n || n > can" @click="buy()">사기</button>
        <button v-if="!cur.owned && toOwn && toOwn <= can" class="own-btn" @click="buy(toOwn)">
          {{ ACQUIRE_PCT }}% 까지 사기
        </button>
        <button v-if="!cur.owned" class="sell" :disabled="!n || n > cur.stake" @click="sell">돌려주기</button>
      </div>
      <p class="hint">지금 돈으로 {{ can }}% 까지 살 수 있어요.</p>
      <p v-if="message" class="msg" :class="{ bad: !message.ok }">{{ message.text }}</p>

      <div class="jobs">
        <h3>{{ cur.owned ? '업무 포털에 열린 일' : '인수하면 열리는 일' }}</h3>
        <ul>
          <li v-for="m in jobs" :key="m.id" :class="{ done: store.hard.cleared[m.id] }">
            {{ m.title }} <small>· {{ won(m.prize) }}</small>
          </li>
        </ul>
      </div>
      <p class="fine">
        비상장 지분 · 값은 고정 · 인수 전에는 산 값의 {{ SELL_BACK * 100 }}% 로 돌려줄 수 있어요 · 인수한 회사
        {{ ownedCount }}곳 · 2세가 물려받아요
      </p>
    </section>
  </div>
</template>

<style scoped>
.closed {
  margin: 0;
  padding: 40px 20px;
  color: var(--muted);
  text-align: center;
}
.invest {
  display: grid;
  flex: 1;
  grid-template-columns: 300px 1fr;
  min-height: 0;
}
.list {
  margin: 0;
  padding: 0;
  overflow: auto;
  border-right: 1px solid var(--line);
  list-style: none;
}
.list li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
}
.list li.on {
  background: var(--sky-soft);
}
.name,
.num {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.num {
  align-items: flex-end;
  font-variant-numeric: tabular-nums;
}
.name small,
.mine {
  color: var(--muted);
  font-size: 11px;
}
.own {
  color: #2f8fd0;
  font-weight: 700;
}
.detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 18px;
  overflow: auto;
}
.title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
}
.title strong {
  font-size: 16px;
}
.big {
  font-size: 22px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.repo {
  color: var(--muted);
  font-family: var(--mono);
  font-size: 11px;
}
.desc {
  margin: 0;
  line-height: 1.6;
}
.stack {
  margin: 0;
  color: #2f8fd0;
  font-size: 12px;
}
.bar {
  position: relative;
  height: 12px;
  border-radius: 6px;
  background: #eef2f5;
  overflow: hidden;
}
.fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: #2f8fd0;
}
.line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #121417;
}
.hint,
.fine {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}
.fine {
  margin-top: auto;
  font-size: 11px;
}
.order {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.order input {
  width: 64px;
  padding: 4px 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
}
.amount {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.order button {
  padding: 6px 16px;
  border: 0;
  border-radius: 8px;
  background: #2f8fd0;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.order button.own-btn,
.order button.sell {
  background: #121417;
}
.order button:disabled {
  background: #d5dde4;
  color: #5a6672;
  cursor: default;
}
.msg {
  margin: 0;
  font-weight: 600;
}
.msg.bad {
  color: #5a6672;
}
.jobs h3 {
  margin: 4px 0;
  font-size: 13px;
}
.jobs ul {
  margin: 0;
  padding-left: 18px;
}
.jobs li.done {
  color: var(--muted);
  text-decoration: line-through;
}
.jobs small {
  color: var(--muted);
}
</style>
