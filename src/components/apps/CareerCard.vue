<script setup lang="ts">
import { computed } from 'vue'
import { SCORE, reachRanks } from '../../cloud/score'
import { rankById } from '../../data/ranks'
import { careerRecord } from '../../game/record'
import { store } from '../../game/store'
import { openApp } from '../../os/windows'
import { titles } from '../../data/titles'
import { openCoupons, ownedTitles, wearTitle, wornTitle } from '../../game/titles'

/** 내 커리어 기록: the whole career in numbers, and the career score the ranking uses. */
const r = careerRecord
const c = computed(() => r.value.career)

const work = computed(() => [
  { label: '친 명령', value: r.value.commands },
  { label: '커밋', value: r.value.commits },
  { label: '머지 충돌 해결', value: r.value.conflicts },
  { label: '끝낸 업무', value: r.value.missions },
  { label: '막은 장애', value: r.value.incidents },
  { label: '야근한 날', value: r.value.lateDays },
  { label: '사고', value: r.value.accidents },
  { label: '꾸중', value: r.value.scolds },
])

/** How the score adds up, biggest parts first. */
const parts = computed(() => {
  const x = c.value
  if (!x) return []
  return [
    { label: '직급', value: SCORE.rank[x.rankIndex]! },
    { label: `숙련도 ${x.masterySum} × ${SCORE.mastery}`, value: x.masterySum * SCORE.mastery },
    { label: `별 ${x.stars} × ${SCORE.star}`, value: x.stars * SCORE.star },
    { label: `하드 업무 ${x.hard} × ${SCORE.hard}`, value: x.hard * SCORE.hard },
    { label: `장애 ${x.incidents} × ${SCORE.incident}`, value: x.incidents * SCORE.incident },
    { label: '엔딩', value: x.ending ? SCORE.ending : 0 },
  ].filter((p) => p.value > 0)
})

const steps = computed(() =>
  reachRanks
    .filter((rank) => c.value?.reached[rank] !== undefined)
    .map((rank) => ({ name: rankById[rank].name, day: c.value!.reached[rank]! })),
)

// 칭호 · 쿠폰 (8-8)
const mine = computed(() => ownedTitles())
const worn = computed(() => wornTitle())
const coupons = computed(() => openCoupons())
function pick(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  wearTitle(v || null)
}
</script>

<template>
  <section class="career">
    <div class="head">
      <h2>내 커리어 기록</h2>
      <span class="sub">Day {{ store.career.day }} · {{ rankById[store.career.rank].name }}</span>
      <button class="link" @click="openApp('cloud')">랭킹 보기</button>
    </div>

    <div class="titles">
      <span class="label">칭호</span>
      <select :value="worn?.id ?? ''" aria-label="칭호 고르기" @change="pick">
        <option value="">달지 않기</option>
        <option v-for="t in mine" :key="t.id" :value="t.id">{{ t.name }} · {{ t.how }}</option>
      </select>
      <span class="count">{{ mine.length }} / {{ titles.length }}</span>
      <span v-if="coupons.length" class="coupons">
        다티몰 쿠폰
        <b v-for="cp in coupons" :key="cp.index">{{ cp.pct }}%</b>
      </span>
    </div>

    <div class="body">
      <div class="score">
        <span class="label">커리어 점수</span>
        <strong>{{ c ? c.score.toLocaleString('ko-KR') : '—' }}</strong>
        <ul v-if="parts.length">
          <li v-for="p in parts" :key="p.label">
            <span>{{ p.label }}</span><b>{{ p.value }}</b>
          </li>
        </ul>
      </div>

      <dl class="nums">
        <div v-for="w in work" :key="w.label">
          <dt>{{ w.label }}</dt>
          <dd>{{ w.value.toLocaleString('ko-KR') }}</dd>
        </div>
      </dl>
    </div>

    <p v-if="steps.length" class="steps">
      승진
      <span v-for="s in steps" :key="s.name"
        >{{ s.name }} <b>Day {{ s.day }}</b></span
      >
    </p>
    <p v-if="r.longest" class="longest">
      가장 오래 걸린 업무 <b>{{ r.longest.title }}</b> · {{ r.longest.days }}일
    </p>
  </section>
</template>

<style scoped>
.titles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 12px;
}
.titles .label,
.titles .count {
  color: var(--muted);
}
.titles select {
  max-width: 260px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  font: inherit;
}
.coupons {
  margin-left: auto;
  color: var(--muted);
}
.coupons b {
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
}
.career {
  margin-top: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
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
.sub {
  color: var(--muted);
  font-size: 12px;
}
.link {
  margin-left: auto;
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.body {
  display: grid;
  grid-template-columns: minmax(180px, 1fr) 2fr;
  gap: 18px;
  margin-top: 12px;
}
.score {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--sky);
}
.score .label {
  display: block;
  font-size: 12px;
  color: var(--muted);
}
.score strong {
  display: block;
  font-size: 30px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}
.score ul {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
}
.score li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0;
}
.score li b {
  font-variant-numeric: tabular-nums;
}
.nums {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px 14px;
  margin: 0;
  align-content: start;
}
.nums div {
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
}
.nums dt {
  font-size: 12px;
  color: var(--muted);
}
.nums dd {
  margin: 2px 0 0;
  font-size: 18px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.steps,
.longest {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--muted);
}
.steps span {
  margin-left: 10px;
}
.steps b,
.longest b {
  color: var(--text);
}
@media (max-width: 640px) {
  .body {
    grid-template-columns: 1fr;
  }
  .nums {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
