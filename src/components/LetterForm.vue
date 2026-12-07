<script setup lang="ts">
import { computed } from 'vue'
import { accidentDefs } from '../data/accidents'
import { LETTER_MIN, LETTER_PENALTY, letterFields } from '../data/discipline'
import { rankById } from '../data/ranks'
import { closeLetter, letter, letterOverdue, shortFields, submitLetter } from '../game/discipline'
import { store } from '../game/store'

/** The 시말서: four short sections about an accident, handed to the 실장. */

const due = computed(() => store.discipline.letterDue)
const short = computed(() => (letter.open ? shortFields() : []))
const count = (id: (typeof letterFields)[number]['id']) => letter.text[id].trim().length
</script>

<template>
  <Transition name="letter">
    <div v-if="letter.open && due" class="veil" role="dialog" aria-modal="true" aria-labelledby="letter-title">
      <form class="paper" @submit.prevent="submitLetter">
        <header>
          <h1 id="letter-title">시말서</h1>
          <p class="when" :class="{ late: letterOverdue() }">
            {{
              letterOverdue()
                ? `Day ${due.day ?? store.career.day} 에 냈어야 하는 시말서예요. 지금 써서 내요.`
                : '퇴근 전까지 내요. 먼저 되돌릴 게 있으면 나중에 써도 돼요.'
            }}
          </p>
          <dl class="meta">
            <dt>소속 · 직급</dt>
            <dd>개발팀 · {{ rankById[store.career.rank].name }}</dd>
            <dt>성명</dt>
            <dd>{{ store.profile.name ?? '다티부스 개발자' }}</dd>
            <dt>사고</dt>
            <dd>{{ accidentDefs[due.kind].name }} ({{ due.target }})</dd>
            <dt>일자</dt>
            <dd>Day {{ store.career.day }}</dd>
          </dl>
        </header>

        <div class="fields">
          <label v-for="f in letterFields" :key="f.id" class="field">
            <span class="label">
              {{ f.label }}
              <small :class="{ ok: count(f.id) >= LETTER_MIN }">{{ count(f.id) }} / {{ LETTER_MIN }}자 이상</small>
            </span>
            <textarea v-model="letter.text[f.id]" rows="2" :placeholder="f.hint" />
          </label>
        </div>

        <footer>
          <p class="note">
            위와 같이 사고 경위를 밝히고, 재발하지 않도록 하겠습니다. 이번 분기 평가에서 {{ LETTER_PENALTY }}점이
            빠져요.
          </p>
          <div class="actions">
            <button v-if="!letterOverdue()" type="button" class="later" @click="closeLetter">나중에 쓰기</button>
            <button type="submit" :disabled="short.length > 0">제출</button>
          </div>
        </footer>
      </form>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 76;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(14, 18, 23, 0.6);
}
.paper {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: min(680px, 100%);
  max-height: 100%;
  padding: 28px 32px;
  overflow-y: auto;
  border-top: 6px solid #111418;
  border-radius: 4px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.35);
}
header {
  display: grid;
  gap: 14px;
}
h1 {
  margin: 0;
  font-size: 26px;
  letter-spacing: 0.5em;
  text-align: center;
}
.when {
  margin: -6px 0 0;
  font-size: 13px;
  color: var(--muted);
  text-align: center;
}
.when.late {
  color: #111418;
  font-weight: 700;
}
.meta {
  display: grid;
  grid-template-columns: max-content 1fr max-content 1fr;
  margin: 0;
  border: 1px solid #111418;
  font-size: 13px;
}
.meta dt,
.meta dd {
  margin: 0;
  padding: 6px 10px;
  border-bottom: 1px solid var(--line);
}
.meta dt {
  background: #e4f2fb;
  font-weight: 700;
}
.fields {
  display: grid;
  gap: 12px;
}
.field {
  display: grid;
  gap: 6px;
}
.label {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 700;
}
.label small {
  font-weight: 400;
  color: var(--muted);
}
.label small.ok {
  color: #2b7bb9;
}
textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 4px;
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  resize: vertical;
}
textarea:focus-visible {
  outline: 2px solid #2b7bb9;
  outline-offset: 1px;
}
footer {
  display: flex;
  align-items: center;
  gap: 16px;
}
.note {
  flex: 1;
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
}
footer button {
  padding: 10px 22px;
  border: 0;
  border-radius: 999px;
  background: #111418;
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}
.actions {
  display: flex;
  gap: 8px;
}
footer button.later {
  background: transparent;
  color: #111418;
  box-shadow: inset 0 0 0 1px rgba(17, 20, 24, 0.25);
}
footer button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.letter-enter-active,
.letter-leave-active {
  transition: opacity 0.2s;
}
.letter-enter-from,
.letter-leave-to {
  opacity: 0;
}
</style>
