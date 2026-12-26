<script setup lang="ts">
import { computed, ref } from 'vue'
import { cast } from '../../data/blackCast'
import { chapterById } from '../../data/textbook'
import { missionById } from '../../missions'
import { startPractice } from '../../game/practice'
import { playLog } from '../../game/playtest'
import { eventResults, minutes, SLOW, stuckSpots } from '../../game/stuckSpots'
import type { Spot } from '../../game/stuckSpots'
import { store } from '../../game/store'
import { openChapter } from '../../game/textbook'
import { openApp } from '../../os/windows'

/** 막힌 곳: where the first try took long or needed help, and the work so far as one line of bars. */
const found = computed(() => stuckSpots(playLog.steps))
/** The bars show this many times the usual at most. */
const TOP = 6
const height = (ratio: number) => `${Math.max(3, (Math.min(ratio, TOP) / TOP) * 100)}%`
const picked = ref<string | null>(null)
const piece = computed(() => found.value?.pieces.find((p) => p.id === picked.value) ?? null)
const all = ref(false)
const list = computed(() => {
  const spots = found.value?.spots ?? []
  if (picked.value) return spots.filter((s) => s.missionId === picked.value)
  return all.value ? spots : spots.slice(0, 8)
})
const events = computed(eventResults)
const chapter = (s: Spot) => chapterById[missionById[s.missionId]?.chapter ?? '']
const times = (r: number) => `${r.toFixed(1)}배`
function again(s: Spot) {
  openApp('archive')
  void startPractice(s.missionId)
}
</script>

<template>
  <div class="stuck" :class="{ hell: cast.black }">
    <header>
      <h1>막힌 곳</h1>
      <p>
        처음 풀 때 유난히 오래 걸리거나 도움이 많이 필요했던 단계예요. 다시 푼 기록은 세지 않아요. 이 브라우저에만
        남아요.
      </p>
    </header>

    <p v-if="!found" class="empty">아직 기록이 적어요. 업무를 몇 개 더 끝내면 여기에 보여요.</p>
    <template v-else>
      <section>
        <h2>업무마다 평소의 몇 배가 걸렸나</h2>
        <p class="note">왼쪽부터 처음 만난 순서예요. 업무의 크기와 내 평소 빠르기를 셈에 넣었어요.</p>
        <div class="chart">
          <i class="usual" :style="{ bottom: height(1) }"><span>평소</span></i>
          <button
            v-for="p in found.pieces"
            :key="p.id"
            :class="{ slow: p.ratio >= SLOW, on: p.id === picked }"
            :aria-label="`${p.title}: 평소의 ${times(p.ratio)}, 막힌 단계 ${p.spots}개`"
            :aria-pressed="p.id === picked"
            :title="`${p.title} · ${times(p.ratio)}`"
            @click="picked = p.id === picked ? null : p.id"
          >
            <b :style="{ height: height(p.ratio) }" />
          </button>
        </div>
        <p v-if="piece" class="picked">
          <b>{{ piece.title }}</b> {{ piece.rank }} · {{ minutes(piece.ms) }} 걸림 · 평소라면
          {{ minutes(piece.usual) }}쯤 ({{ times(piece.ratio) }})
          <button class="link" @click="picked = null">모두 보기</button>
        </p>
      </section>

      <section>
        <h2>{{ piece ? '이 업무에서 막힌 단계' : '가장 막힌 단계' }}</h2>
        <p v-if="!list.length" class="note">{{ piece ? '이 업무에는' : '' }} 유난히 막힌 단계가 없어요.</p>
        <ol>
          <li v-for="s in list" :key="`${s.missionId}#${s.label}`">
            <span class="ms">{{ minutes(s.ms) }}</span>
            <div>
              <h3>{{ s.label }}</h3>
              <p>{{ s.mission }} · {{ s.why.join(' · ') }}<template v-if="!s.done"> · 아직 안 끝냄</template></p>
            </div>
            <span class="do">
              <button v-if="chapter(s)" class="link" @click="openChapter(chapter(s)!.id)">위키</button>
              <button v-if="store.records[s.missionId]" class="link" @click="again(s)">다시 연습</button>
            </span>
          </li>
        </ol>
        <button v-if="!piece && !all && found.spots.length > 8" class="link" @click="all = true">
          {{ found.spots.length }}개 모두 보기
        </button>
      </section>
    </template>

    <section v-if="events.length">
      <h2>이벤트 결과</h2>
      <dl>
        <div v-for="e in events" :key="e.name">
          <dt>{{ e.name }}</dt>
          <dd>
            <i><b :style="{ width: `${(e.good / e.all) * 100}%` }" /></i> {{ e.all }}번 중 {{ e.good }}번 {{ e.word }}
          </dd>
        </div>
      </dl>
    </section>
    <footer>터미널에서는 <code>stuck</code>. 파일로 내보내기는 일시정지 메뉴의 플레이 기록에 있어요.</footer>
  </div>
</template>

<style scoped>
.stuck {
  --bar: var(--sky-strong);
  --slow: #121417;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  line-height: 1.6;
}
.hell {
  --bar: #f3a5b4;
  --slow: var(--hell);
}
header,
section {
  padding: 18px 24px 4px;
}
h1,
h2,
h3,
p {
  margin: 0;
}
h1 {
  font-size: 22px;
}
h2 {
  font-size: 15px;
}
h3 {
  font-size: 14px;
}
header p,
.note,
li p,
.empty,
footer {
  color: var(--muted);
}
.empty {
  padding: 18px 24px;
}
.note {
  font-size: 13px;
}
.chart {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 2px;
  height: 130px;
  margin-top: 12px;
  padding-right: 44px;
  border-bottom: 1px solid var(--line);
}
.chart button {
  display: flex;
  flex: 1 1 0;
  align-items: flex-end;
  max-width: 26px;
  min-width: 3px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.chart button b {
  width: 100%;
  border-radius: 3px 3px 0 0;
  background: var(--bar);
}
.chart button.slow b {
  background: var(--slow);
}
.chart button:hover,
.chart button.on {
  background: var(--surface-2);
}
.usual {
  position: absolute;
  right: 0;
  left: 0;
  border-top: 1px dashed var(--muted);
  pointer-events: none;
}
.usual span {
  position: absolute;
  right: 0;
  bottom: 1px;
  color: var(--muted);
  font-size: 11.5px;
  font-style: normal;
}
.picked {
  margin-top: 8px;
}
ol {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 14px;
  align-items: baseline;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
li > div {
  flex: 1;
  min-width: 0;
}
li p {
  font-size: 13px;
}
.ms {
  flex: none;
  width: 48px;
  font-size: 16px;
  font-weight: 800;
}
.do {
  display: flex;
  flex: none;
  gap: 10px;
}
.link {
  padding: 4px 2px;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
:is(.link, .chart button):focus-visible {
  outline: 2px solid var(--bar);
  outline-offset: 1px;
}
dl {
  display: grid;
  gap: 6px;
  margin: 8px 0 0;
}
dl div {
  display: flex;
  gap: 12px;
}
dt {
  width: 110px;
}
dd {
  display: flex;
  flex: 1;
  gap: 12px;
  align-items: center;
  margin: 0;
  color: var(--muted);
}
dd i {
  width: 160px;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--surface-2);
}
dd i b {
  display: block;
  height: 100%;
  background: var(--bar);
}
code {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--surface-2);
  color: var(--text);
  font-family: var(--mono);
  font-size: 12.5px;
}
footer {
  margin-top: auto;
  padding: 12px 24px;
  font-size: 12px;
}
</style>
