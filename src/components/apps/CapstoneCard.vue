<script setup lang="ts">
import GameIcon from '../GameIcon.vue'
import { computed, ref, watch } from 'vue'
import { balance } from '../../config/balance'
import {
  ensureKit,
  eligible,
  kitBranch,
  nextRound,
  openCapstone,
  recordFor,
  roundOn,
  themeFor,
} from '../../game/capstone'
import { store } from '../../game/store'
import { won } from '../../game/wallet'

const K = balance.capstone
const round = computed(() => (eligible() ? roundOn(store.career.day) : null))
const theme = computed(() => (round.value === null ? null : themeFor(round.value)))
const record = computed(() => (round.value === null ? null : recordFor(round.value)))
const nextIn = computed(() => nextRound(store.career.day) - store.career.day)
const awards = ['대상', '우수상', '장려상']

const why = ref('')
const busy = ref(false)
// The kit is normally laid out in the morning; this also covers a save loaded mid-round.
watch(
  round,
  () => {
    why.value = ''
    void ensureKit()
  },
  { immediate: true },
)

async function go() {
  busy.value = true
  why.value = (await openCapstone()) ?? ''
  busy.value = false
}
</script>

<template>
  <section v-if="theme && round !== null" class="card capstone">
    <div>
      <h3><GameIcon name="crane" /> 캡스톤 대회 · 「{{ theme.title }}」</h3>
      <p v-if="record">
        제출 완료 · {{ record.score }}점, {{ record.field }}명 중 {{ awards[record.rank - 1] ?? `${record.rank}위`
        }}<span v-if="record.prize"> · 상금 {{ won(record.prize) }}</span
        >.
      </p>
      <template v-else>
        <p>{{ theme.summary }}</p>
        <p>
          키트: <code>git switch {{ kitBranch(theme) }}</code> → capstone/README.md. 브랜치에 push 하고 Day
          {{ round + K.days - 1 }} 퇴근 전까지 제출. 대상 {{ won(K.prizes[0]!) }}. 발표에 {{ K.gameMinutes }}분이
          걸려요.
        </p>
        <p v-if="why" class="why">{{ why }}</p>
      </template>
    </div>
    <button v-if="!record" class="primary-btn" :disabled="busy || store.examOpen" @click="go">발표하고 제출</button>
  </section>
  <p v-else-if="eligible() && nextIn <= K.announceDaysBefore" class="soon">
    <GameIcon name="megaphone" /> 캡스톤 대회 D-{{ nextIn }} · Day {{ nextRound(store.career.day) }}부터
    {{ K.days }}일간
  </p>
</template>

<style scoped>
.capstone {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding: 16px;
  border: 1px solid var(--sky-strong);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
h3 {
  margin: 0 0 4px;
  font-size: 15px;
}
p {
  margin: 2px 0;
  font-size: 13px;
  line-height: 1.5;
}
code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
}
.why {
  color: var(--warn, #b7791f);
  font-weight: 600;
}
.soon {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--muted);
}
.primary-btn {
  flex: none;
  padding: 9px 14px;
  border: 0;
  border-radius: 10px;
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
</style>
