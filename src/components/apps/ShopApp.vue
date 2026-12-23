<script setup lang="ts">
import { companyName } from '../../data/blackCast'
import { computed, ref } from 'vue'
import { categoryNames, shopItems } from '../../data/shop'
import type { ShopCategory, ShopItem } from '../../data/shop'
import { buy, cannotBuy, certPoints, CERT_CAP, spentAtShop, startupSaved } from '../../game/shop'
import { couponAllowed, openCoupons, priceWith } from '../../game/titles'
import { fatigueCut } from '../../game/condition'
import { store } from '../../game/store'
import { won } from '../../game/wallet'
import GameIcon from '../GameIcon.vue'
import { deskItemById } from '../../data/deskItems'
import { ownsDesk, placeDesk, setDeskColor, slotFor, slotOf } from '../../game/desk'

const categories = Object.keys(categoryNames) as ShopCategory[]
const tab = ref<ShopCategory>('gear')
const items = computed(() => shopItems.filter((i) => i.category === tab.value))
/** The item just bought (a short confirmation on its row). */
const justBought = ref<string | null>(null)
const failed = ref<{ id: string; why: string } | null>(null)

// 쿠폰 (8-8): picked here, used on the next purchase it fits.
const coupons = computed(() => openCoupons())
const coupon = ref<number | null>(null)
const couponFor = (item: ShopItem) => (coupon.value !== null && couponAllowed(item) ? coupon.value : null)

function state(item: ShopItem) {
  const why = cannotBuy(item, couponFor(item))
  if (!why) return { can: true, label: '구매' }
  return { can: false, label: why }
}

function purchase(item: ShopItem) {
  const used = couponFor(item)
  const why = buy(item.id, used)
  if (!why && used !== null) coupon.value = null
  if (why) {
    failed.value = { id: item.id, why }
    justBought.value = null
  } else {
    justBought.value = item.id
    failed.value = null
  }
}

const times = (item: ShopItem) => store.shop.count[item.id] ?? 0

// ── 책상 꾸미기 (8-5): an owned desk thing can be put on the desk from here ──
/** 'on' (on the desk / the desk's color), 'off' (owned, in the drawer), or null (not a desk thing to place). */
function deskState(item: ShopItem): 'on' | 'off' | null {
  const d = deskItemById[item.id]
  if (!d || !ownsDesk(d.id) || d.slot === 'sticker') return null
  if (d.slot === 'color') return store.desk.color === d.id ? 'on' : 'off'
  return slotOf(d.id) ? 'on' : slotFor(d) ? 'off' : null
}
const placedNote = ref<{ id: string; text: string } | null>(null)
function putOnDesk(item: ShopItem) {
  const d = deskItemById[item.id]!
  const slot = d.slot === 'color' ? null : slotFor(d)
  const why = d.slot === 'color' ? setDeskColor(d.id) : slot ? placeDesk(d.id, slot) : '놓을 자리가 없어요.'
  placedNote.value = { id: item.id, text: why ?? '책상에 놓았어요. 사무실에서 책상 꾸미기로 옮길 수 있어요.' }
}
</script>

<template>
  <div class="shop">
    <header>
      <div class="brand">
        <h1>다티몰</h1>
        <span>{{ companyName() }} 임직원 복지몰</span>
      </div>
      <dl class="mine">
        <div>
          <dt>잔액</dt>
          <dd>{{ won(store.wallet.cash) }}</dd>
        </div>
        <div v-if="fatigueCut() > 0">
          <dt>피로 감소</dt>
          <dd>{{ Math.round(fatigueCut() * 100) }}%</dd>
        </div>
        <div v-if="certPoints() > 0">
          <dt>자격증</dt>
          <dd>+{{ certPoints() }}/{{ CERT_CAP }}점</dd>
        </div>
        <div v-if="startupSaved > 0">
          <dt>창업 자금</dt>
          <dd>{{ won(startupSaved) }}</dd>
        </div>
      </dl>
    </header>

    <nav role="tablist" aria-label="상품 분류">
      <button
        v-for="c in categories"
        :key="c"
        role="tab"
        :aria-selected="tab === c"
        @click="((tab = c), (justBought = null), (failed = null))"
      >
        {{ categoryNames[c] }}
      </button>
    </nav>

    <div v-if="coupons.length" class="coupon-bar" role="group" aria-label="할인 쿠폰">
      <span>업적 쿠폰</span>
      <button :class="{ on: coupon === null }" @click="coupon = null">안 씀</button>
      <button
        v-for="c in coupons"
        :key="c.index"
        :class="{ on: coupon === c.index }"
        :aria-pressed="coupon === c.index"
        @click="coupon = c.index"
      >
        {{ c.pct }}% 할인
      </button>
      <small>한 번 사면 끝 · 창업 자금에는 못 써요</small>
    </div>

    <ul class="items">
      <li v-for="item in items" :key="item.id" :class="{ owned: times(item) > 0 && !item.cooldownDays }">
        <span class="pic"><GameIcon :name="item.icon" :size="26" /></span>
        <div class="text">
          <strong>{{ item.name }}</strong>
          <p>{{ item.desc }}</p>
          <small v-if="placedNote?.id === item.id" class="done">{{ placedNote.text }}</small>
          <small v-else-if="justBought === item.id" class="done">
            구매했어요.<template v-if="deskState(item) === 'on'"> 책상에 놓였어요.</template>
          </small>
          <small v-else-if="failed?.id === item.id" class="why">{{ failed.why }}</small>
          <small v-else-if="item.cooldownDays && times(item)" class="muted">지금까지 {{ times(item) }}번</small>
        </div>
        <div class="buy">
          <span v-if="couponFor(item) !== null && priceWith(item, couponFor(item)) < item.price" class="price">
            <s>{{ won(item.price) }}</s> {{ won(priceWith(item, couponFor(item))) }}
          </span>
          <span v-else class="price">{{ won(item.price) }}</span>
          <button :disabled="!state(item).can" @click="purchase(item)">{{ state(item).label }}</button>
          <button v-if="deskState(item) === 'off'" class="place" @click="putOnDesk(item)">책상에 놓기</button>
          <small v-else-if="deskState(item) === 'on'" class="muted">책상에 있음</small>
        </div>
      </li>
    </ul>

    <footer>
      다티몰에서 쓴 돈 {{ won(spentAtShop) }}
      <template v-if="tab === 'startup'"> · 창업 자금은 언젠가 내 회사를 세울 때 쓰여요.</template>
    </footer>
  </div>
</template>

<style scoped>
.coupon-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--sky-soft);
  font-size: 12px;
}
.coupon-bar button {
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
.coupon-bar button.on {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.coupon-bar small {
  margin-left: auto;
  color: var(--muted);
}
.price s {
  color: var(--muted);
  font-weight: 400;
}
.shop {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface);
  color: var(--text);
}
header {
  display: flex;
  align-items: flex-end;
  gap: 20px;
  padding: 18px 20px 14px;
  background: var(--sky);
}
.brand h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.brand span {
  font-size: 12px;
  color: var(--muted);
}
.mine {
  display: flex;
  gap: 18px;
  margin: 0 0 0 auto;
}
.mine div {
  text-align: right;
}
.mine dt {
  font-size: 11px;
  color: var(--muted);
}
.mine dd {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
nav {
  display: flex;
  gap: 4px;
  padding: 10px 16px 0;
  border-bottom: 1px solid var(--line);
}
nav button {
  padding: 8px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
nav button[aria-selected='true'] {
  border-bottom-color: var(--text);
  color: var(--text);
}
nav button:focus-visible,
.buy button:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.items {
  flex: 1;
  margin: 0;
  padding: 4px 16px;
  overflow: auto;
  list-style: none;
}
.items li {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 4px;
  border-bottom: 1px solid var(--line);
}
.pic {
  display: grid;
  flex: none;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: var(--sky);
}
.owned .pic {
  background: var(--text);
  color: var(--surface);
}
.text {
  flex: 1;
  min-width: 0;
}
.text strong {
  font-size: 14px;
}
.text p {
  margin: 2px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--muted);
}
.text small {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  font-weight: 700;
}
.text .done {
  color: var(--sky-strong);
}
.text .muted {
  color: var(--muted);
  font-weight: 500;
}
.buy {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.price {
  font-size: 14px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.buy button {
  min-width: 92px;
  padding: 6px 12px;
  border: 1px solid var(--text);
  border-radius: 8px;
  background: var(--text);
  color: var(--surface);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.buy button.place {
  border-color: var(--sky-strong);
  background: var(--sky);
  color: var(--text);
}
.buy button:disabled {
  border-color: var(--line);
  background: none;
  color: var(--muted);
  cursor: default;
}
footer {
  padding: 10px 20px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--muted);
}
</style>
