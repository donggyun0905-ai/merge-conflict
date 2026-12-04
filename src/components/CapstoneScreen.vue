<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import { computed } from 'vue'
import { balance } from '../config/balance'
import { capstoneThemeById } from '../data/capstone'
import { capstone, closeCapstone, modulePath, submitCapstone } from '../game/capstone'
import { won } from '../game/wallet'

const theme = computed(() => capstoneThemeById[capstone.themeId])
const W = balance.capstone.weights
const ready = computed(() => capstone.answers.every((a) => a !== null))
const awards = ['대상', '우수상', '장려상']
</script>

<template>
  <Transition name="exam">
    <div v-if="capstone.phase !== 'idle' && theme" class="veil">
      <section class="paper" role="dialog" aria-label="캡스톤 대회 발표">
        <header>
          <p class="kicker">(주)다티부스 기술위원회 · 캡스톤 프로젝트 대회</p>
          <h2>{{ theme.title }}</h2>
        </header>

        <div v-if="capstone.phase === 'present' || capstone.phase === 'judging'" class="body">
          <p class="sub">
            심사할 결과물: <code>{{ capstone.submission?.branch }}</code> 브랜치의 마지막 push
            <code>{{ capstone.submission?.oid.slice(0, 7) }}</code> · <code>{{ modulePath(theme) }}</code>
          </p>
          <p class="sub">
            기능 {{ W.function }}점(숨겨진 테스트) · 코드 품질 {{ W.quality }}점 · 발표 {{ W.presentation }}점. 이제
            심사위원 질문에 답해 주세요.
          </p>
          <ol class="questions">
            <li v-for="(q, i) in theme.presentation" :key="i">
              <strong>{{ q.question }}</strong>
              <label v-for="(c, j) in q.choices" :key="j" :class="{ on: capstone.answers[i] === j }">
                <input
                  v-model="capstone.answers[i]"
                  type="radio"
                  :name="`q${i}`"
                  :value="j"
                  :disabled="capstone.phase !== 'present'"
                />
                {{ c }}
              </label>
            </li>
          </ol>
          <footer>
            <span v-if="capstone.phase === 'judging'" class="sub">심사 중… 숨겨진 테스트를 돌리고 있어요</span>
            <button class="primary" :disabled="!ready || capstone.phase !== 'present'" @click="submitCapstone">
              발표 마치고 심사 받기
            </button>
          </footer>
        </div>

        <div v-else-if="capstone.record" class="body result">
          <div class="rank">
            <span :class="['big', `r${capstone.record.rank}`]"
              ><GameIcon :name="capstone.record.rank === 1 ? 'trophy' : 'medal'" :size="44"
            /></span>
            <div>
              <strong>{{ awards[capstone.record.rank - 1] ?? `${capstone.record.rank}위` }}</strong>
              <span>{{ capstone.record.field }}명 중 {{ capstone.record.rank }}위 · {{ capstone.record.score }}점</span>
              <span v-if="capstone.record.prize" class="prize">상금 {{ won(capstone.record.prize) }} 입금</span>
            </div>
          </div>

          <div class="cols">
            <div class="sheet">
              <h3>심사표</h3>
              <p class="line">
                <span
                  >기능 (숨겨진 테스트 {{ capstone.functionResult?.passed }}/{{ capstone.functionResult?.total }})</span
                >
                <b>{{ capstone.record.function }} / {{ W.function }}</b>
              </p>
              <p v-if="capstone.functionResult?.error" class="err">{{ capstone.functionResult.error }}</p>
              <p class="line">
                <span>코드 품질</span><b>{{ capstone.record.quality }} / {{ W.quality }}</b>
              </p>
              <ul class="checks">
                <li v-for="c in capstone.quality" :key="c.label" :class="{ ok: c.ok }">
                  <GameIcon :name="c.ok ? 'check' : 'cross'" /> {{ c.label }}
                </li>
              </ul>
              <p class="line">
                <span>발표</span><b>{{ capstone.record.presentation }} / {{ W.presentation }}</b>
              </p>
              <ul class="checks">
                <li v-for="(q, i) in theme.presentation" :key="i" :class="{ ok: capstone.answers[i] === q.answer }">
                  <GameIcon :name="capstone.answers[i] === q.answer ? 'check' : 'cross'" /> {{ q.explain }}
                </li>
              </ul>
            </div>
            <ol class="board">
              <li v-for="(s, i) in capstone.standings" :key="s.name" :class="{ me: s.me }">
                <span class="pos">{{ i + 1 }}</span>
                <span class="who">
                  <strong>{{ s.name }}</strong>
                  <small>{{ s.team }}</small>
                </span>
                <span class="pts">{{ s.score }}점</span>
              </li>
            </ol>
          </div>
          <footer>
            <button class="primary" @click="closeCapstone">확인</button>
          </footer>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 55;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(14, 18, 23, 0.55);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(880px, 100%);
  max-height: 100%;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow: hidden;
}
header {
  padding: 16px 22px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--sky-soft);
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h2 {
  margin: 2px 0 0;
  font-size: 20px;
}
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 22px;
  overflow-y: auto;
}
.sub {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
}
.questions {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 4px 0 0;
  padding-left: 20px;
}
.questions strong {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
}
.questions label {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 4px 0;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
}
.questions label.on {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
footer {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: flex-end;
  padding-top: 6px;
}
.primary {
  padding: 9px 16px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.primary:disabled {
  opacity: 0.5;
  cursor: default;
}
.rank {
  display: flex;
  gap: 14px;
  align-items: center;
}
.big {
  font-size: 44px;
}
.rank div {
  display: flex;
  flex-direction: column;
}
.rank strong {
  font-size: 20px;
}
.rank span {
  font-size: 13px;
  color: var(--muted);
}
.rank .prize {
  color: var(--ok);
  font-weight: 700;
}
.cols {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 18px;
}
.sheet h3 {
  margin: 0 0 6px;
  font-size: 15px;
}
.line {
  display: flex;
  justify-content: space-between;
  margin: 10px 0 4px;
  font-size: 14px;
}
.err {
  margin: 0;
  font-family: var(--mono);
  font-size: 12px;
  color: var(--danger, #c0392b);
}
.checks {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  line-height: 1.6;
  color: var(--muted);
}
.checks li.ok {
  color: var(--ok);
}
.board {
  margin: 0;
  padding: 0;
  list-style: none;
}
.board li {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
}
.board li.me {
  border-radius: 8px;
  background: var(--sky-soft);
}
.pos {
  width: 20px;
  font-weight: 700;
}
.who {
  display: flex;
  flex: 1;
  flex-direction: column;
}
.who small {
  font-size: 11px;
  color: var(--muted);
}
.pts {
  font-weight: 700;
}
</style>
