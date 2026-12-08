<script setup lang="ts">
import { computed, ref } from 'vue'
import { MARKET, STOCK_FEE, STOCK_TAX, stocks } from '../../data/stocks'
import type { StockId } from '../../data/stocks'
import {
  buyStock,
  changeNow,
  ensureMarket,
  fee,
  marketBlocker,
  portfolioValue,
  priceNow,
  sellStock,
  tax,
} from '../../game/stocks'
import { store } from '../../game/store'
import { won } from '../../game/wallet'
import InvestPane from './InvestPane.vue'

/**
 * 증권 (8-9): a pretend market of made-up companies. The list on the left, the chosen stock's
 * chart and order box on the right. Up is sky blue, down is grey (the game has no red or green).
 */
ensureMarket()

/** 상장 주식 (8-9) or 투자 (8-11: buying into small companies). */
const tab = ref<'market' | 'invest'>('market')
const picked = ref<StockId>('dativus')
const qty = ref(1)
const message = ref<{ text: string; ok: boolean } | null>(null)

// Reading the clock makes prices move while the window is open.
const rows = computed(() => {
  void store.clock
  return stocks.map((s) => ({ ...s, price: priceNow(s.id), change: changeNow(s.id), held: store.stocks.held[s.id] }))
})
const cur = computed(() => rows.value.find((r) => r.id === picked.value)!)
const closed = computed(() => {
  void store.clock
  return marketBlocker()
})
const book = computed(() => {
  void store.clock
  const { value, cost } = portfolioValue()
  return { value, cost, gain: value - cost }
})

const amount = computed(() => cur.value.price * Math.max(0, Math.floor(qty.value || 0)))
const canAfford = computed(() => Math.floor(store.wallet.cash / (cur.value.price * (1 + STOCK_FEE))))

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** The chart: the last closes and the price now. */
const chart = computed(() => {
  const h = [...(store.stocks.history[picked.value] ?? []), cur.value.price]
  const lo = Math.min(...h)
  const hi = Math.max(...h)
  const span = hi - lo || 1
  const W = 420
  const H = 150
  const pts = h.map(
    (p, i) => `${((i / (h.length - 1)) * W).toFixed(1)},${(H - 8 - ((p - lo) / span) * (H - 16)).toFixed(1)}`,
  )
  return { W, H, line: pts.join(' '), lo, hi, up: h[h.length - 1]! >= h[0]! }
})

function order(kind: 'buy' | 'sell') {
  const n = Math.floor(qty.value || 0)
  const why = kind === 'buy' ? buyStock(picked.value, n) : sellStock(picked.value, n)
  message.value = why
    ? { text: why, ok: false }
    : { text: `${cur.value.name} ${n}주를 ${kind === 'buy' ? '샀어요' : '팔았어요'}.`, ok: true }
}
</script>

<template>
  <div class="stock">
    <header>
      <div>
        <h1>증권</h1>
        <span>{{
          tab === 'invest'
            ? '비상장 투자 · 개발자 프로젝트로 만든 작은 회사'
            : '게임 안 가상 시장 · 지어낸 회사만 있어요'
        }}</span>
      </div>
      <dl>
        <div>
          <dt>예수금</dt>
          <dd>{{ won(store.wallet.cash) }}</dd>
        </div>
        <div>
          <dt>평가액</dt>
          <dd>{{ won(book.value) }}</dd>
        </div>
        <div v-if="book.cost">
          <dt>평가 손익</dt>
          <dd :class="book.gain >= 0 ? 'up' : 'down'">
            {{ book.gain >= 0 ? '+' : '−' }}{{ won(Math.abs(book.gain)) }}
          </dd>
        </div>
        <div>
          <dt>장</dt>
          <dd>{{ closed ? '닫힘' : `열림 · ~${hhmm(MARKET.close)}` }}</dd>
        </div>
      </dl>
    </header>

    <nav class="tabs" role="tablist" aria-label="증권">
      <button role="tab" :aria-selected="tab === 'market'" @click="tab = 'market'">상장 주식</button>
      <button role="tab" :aria-selected="tab === 'invest'" @click="tab = 'invest'">투자</button>
    </nav>

    <InvestPane v-if="tab === 'invest'" />
    <div v-else class="main">
      <ul class="list" role="listbox" aria-label="종목">
        <li
          v-for="r in rows"
          :key="r.id"
          role="option"
          :aria-selected="r.id === picked"
          :class="{ on: r.id === picked }"
          @click="((picked = r.id), (message = null))"
        >
          <div class="name">
            <strong>{{ r.name }}</strong>
            <small>{{ r.what }}</small>
          </div>
          <div class="num">
            <b>{{ won(r.price) }}</b>
            <small :class="r.change >= 0 ? 'up' : 'down'">{{ pct(r.change) }}</small>
            <small v-if="r.held" class="mine">{{ r.held.qty }}주</small>
          </div>
        </li>
      </ul>

      <section class="detail">
        <div class="title">
          <strong>{{ cur.name }}</strong>
          <span class="big">{{ won(cur.price) }}</span>
          <span :class="cur.change >= 0 ? 'up' : 'down'">{{ pct(cur.change) }}</span>
        </div>
        <svg :viewBox="`0 0 ${chart.W} ${chart.H}`" class="chart" role="img" :aria-label="`${cur.name} 최근 60일`">
          <line x1="0" :y1="chart.H - 1" :x2="chart.W" :y2="chart.H - 1" stroke="#d5dde4" />
          <polyline :points="chart.line" fill="none" :stroke="chart.up ? '#2f8fd0' : '#5a6672'" stroke-width="2" />
        </svg>
        <p class="range">60일 · 최저 {{ won(chart.lo) }} · 최고 {{ won(chart.hi) }}</p>

        <div class="order">
          <label>
            수량
            <input v-model.number="qty" type="number" min="1" step="1" />
            주
          </label>
          <span class="amount">{{ won(amount) }} · 수수료 {{ won(fee(amount)) }}</span>
          <button :disabled="!!closed" @click="order('buy')">사기</button>
          <button class="sell" :disabled="!!closed || !cur.held" @click="order('sell')">팔기</button>
        </div>
        <p class="hint">
          <template v-if="cur.held">
            가진 주식 {{ cur.held.qty }}주 · 평균 {{ won(cur.held.avg) }} · 팔면 세금
            {{ won(tax(cur.price * cur.held.qty)) }}
          </template>
          <template v-else>지금 돈으로 {{ canAfford }}주까지 살 수 있어요.</template>
        </p>
        <p v-if="closed" class="msg bad">{{ closed }}</p>
        <p v-else-if="message" class="msg" :class="{ bad: !message.ok }">{{ message.text }}</p>
        <p class="fine">
          장 {{ hhmm(MARKET.open) }} ~ {{ hhmm(MARKET.close) }} · 수수료 {{ STOCK_FEE * 100 }}% · 팔 때 세금
          {{ STOCK_TAX * 100 }}% · 빚 없이 가진 돈으로만 · 값은 게임 안 일로만 움직여요
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.stock {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface);
  font-size: 13px;
}
header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  background: #121417;
  color: #fff;
}
header h1 {
  margin: 0;
  font-size: 20px;
}
header span {
  color: #8fcdf0;
  font-size: 12px;
}
header dl {
  display: flex;
  gap: 18px;
  margin: 0;
}
header dt {
  color: #b8c4ce;
  font-size: 11px;
}
header dd {
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.tabs {
  display: flex;
  gap: 4px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line);
}
.tabs button {
  padding: 8px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--muted);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  border-bottom-color: #2f8fd0;
  color: #121417;
}
.main {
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
.name small {
  color: var(--muted);
  font-size: 11px;
}
.mine {
  color: var(--muted);
}
.up {
  color: #2f8fd0;
  font-weight: 700;
}
.down {
  color: #5a6672;
  font-weight: 700;
}
header .up {
  color: #8fcdf0;
}
header .down {
  color: #b8c4ce;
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
.chart {
  width: 100%;
  height: 150px;
  border-radius: 8px;
  background: #f7f9fb;
}
.range,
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
  width: 72px;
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
</style>
