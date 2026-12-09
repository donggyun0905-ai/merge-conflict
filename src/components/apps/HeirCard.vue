<script setup lang="ts">
import { computed, ref } from 'vue'
import { balance } from '../../config/balance'
import { paths } from '../../data/paths'
import { rankById } from '../../data/ranks'
import { familyTip, generation, heirBlocker, heirCash, parent, prepareHeir, tipBlocker } from '../../game/heir'
import { wipeThisSlot } from '../../game/save'
import { store } from '../../game/store'
import { won } from '../../game/wallet'

/**
 * 2세 (8-10) on the portal: the family's 고문 (the parent: their latest word, the weekly family
 * tip) and, after an ending, handing the slot to the next generation (asked twice: it cannot be
 * undone).
 */
const p = computed(() => parent())
const gen = computed(() => generation())
const tip = ref<string | null>(null)
const tipWhy = computed(() => {
  void store.clock
  return tipBlocker()
})
function askTip() {
  tip.value = familyTip()
}

const open = computed(() => !!store.ending?.seen)
const blocked = computed(() => heirBlocker())
const name = ref('')
/** 0: closed, 1: the list shown, 2: the last question. */
const stage = ref(0)
const childCash = computed(() => heirCash(store.wallet.cash))

function handOver() {
  if (!prepareHeir(name.value)) return
  wipeThisSlot({ enter: true })
}
</script>

<template>
  <section v-if="p || open" class="heir">
    <div v-if="p" class="advisor">
      <div class="head">
        <h2>고문 · {{ p.name }}</h2>
        <span class="sub">
          {{ gen - 1 }}대 · {{ paths[p.path]?.name ?? p.path }} · {{ rankById[p.rank]?.name ?? p.rank }} · Day
          {{ p.day }}
        </span>
      </div>
      <p v-if="store.legacy.word" class="word">"{{ store.legacy.word }}"</p>
      <div class="row">
        <button class="btn" :disabled="!!tipWhy" @click="askTip">집안 비법 듣기 (주 1회)</button>
        <span v-if="tipWhy && !tip" class="muted">{{ tipWhy }}</span>
      </div>
      <p v-if="tip" class="tip">{{ tip }}</p>
    </div>

    <div v-if="open" class="next">
      <div class="head">
        <h2>다음 세대</h2>
        <span class="sub">지금 {{ gen }}대 · 엔딩을 봤어요</span>
      </div>
      <p class="muted">
        {{ won(balance.heir.cost) }} 을 들여 아이가 같은 슬롯에서 인턴 · Day 1 부터 다시 시작해요. 되돌릴 수 없어요.
      </p>
      <template v-if="stage === 0">
        <button class="btn" :disabled="!!blocked" @click="stage = 1">다음 세대 알아보기</button>
        <span v-if="blocked" class="muted">{{ blocked }}</span>
      </template>
      <template v-else>
        <ul class="list">
          <li>
            <b>물려받아요</b> 남은 돈의 절반 ({{ won(childCash) }}), 집과 보증금, 책상 · PC 꾸밈 · 산 옷, 칭호 · 업적 ·
            쿠폰, 주식
          </li>
          <li><b>처음부터예요</b> 직급 · 날짜 · 업무 진도 · 숙련도 · 호감도 · 자격증 · 노트 · PC 안의 파일</li>
          <li><b>그대로예요</b> 도감 · 앨범 (이 기기에 따로 있어요)</li>
          <li>
            <b>{{ p ? p.name : store.profile.name || '나' }}</b> 은 고문으로 남아 가끔 한마디, 주 1회 집안 비법
          </li>
        </ul>
        <label class="row">
          아이 이름
          <input v-model="name" maxlength="12" placeholder="이름" />
        </label>
        <div class="row">
          <button class="btn ghost" @click="stage = 0">그만두기</button>
          <button v-if="stage === 1" class="btn" :disabled="!name.trim()" @click="stage = 2">다음</button>
          <button v-else class="btn dark" :disabled="!name.trim() || !!blocked" @click="handOver">
            정말로 {{ name.trim() }} 에게 넘기기
          </button>
        </div>
        <p v-if="stage === 2" class="muted">한 번 더 물어요: 지금 세이브는 아이의 첫날로 바뀌어요.</p>
      </template>
    </div>
  </section>
</template>

<style scoped>
.heir {
  display: grid;
  gap: 14px;
  margin-top: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  font-size: 13px;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.head h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.sub,
.muted {
  color: var(--muted);
  font-size: 12px;
}
.word {
  margin: 8px 0;
  color: var(--text);
}
.tip {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--sky-soft);
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.row input {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
}
.list {
  margin: 8px 0;
  padding-left: 18px;
}
.list li {
  margin: 3px 0;
}
.list b {
  margin-right: 6px;
}
.btn {
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: #2f8fd0;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.btn.dark {
  background: #121417;
}
.btn.ghost {
  background: #e4eaef;
  color: #121417;
}
.btn:disabled {
  background: #d5dde4;
  color: #5a6672;
  cursor: default;
}
</style>
