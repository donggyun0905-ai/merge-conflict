<script setup lang="ts">
import { companyName } from '../data/blackCast'
import GameIcon from './GameIcon.vue'
import BossAvatar from './BossAvatar.vue'
import { computed } from 'vue'
import { balance } from '../config/balance'
import { bosses } from '../data/messages'
import { rankById } from '../data/ranks'
import {
  answerInterview,
  closeInterview,
  currentQuestion,
  interview,
  interviewer,
  nextPromotion,
  nextQuestion,
} from '../game/promotion'
import { store } from '../game/store'
import { won } from '../game/wallet'

const total = computed(() => nextPromotion.value?.interview.length ?? interview.good.length)
const options = computed(() => {
  const q = currentQuestion.value
  if (!q) return []
  const order = interview.order[interview.index] ?? q.options.map((_, i) => i)
  return order.filter((i) => !interview.hidden[interview.index]?.includes(i)).map((i) => ({ ...q.options[i]!, i }))
})
const eased = computed(() => (interview.hidden[interview.index]?.length ?? 0) > 0)
const rankName = computed(() => rankById[store.career.rank].name)
</script>

<template>
  <Transition name="exam">
    <div v-if="interview.phase !== 'idle'" class="veil">
      <section class="paper" role="dialog" aria-label="진급 면접">
        <header>
          <div>
            <p class="kicker">(주){{ companyName() }} · 진급 심사</p>
            <h2>{{ interview.phase === 'result' ? '심사 결과' : '임원 면접' }}</h2>
          </div>
          <span v-if="interview.phase !== 'result'" class="pill">{{ interview.index + 1 }}/{{ total }}</span>
        </header>

        <div v-if="interview.phase !== 'result' && currentQuestion && interviewer" class="body">
          <div class="asker" :class="currentQuestion.from">
            <span class="avatar"><BossAvatar :boss="interviewer.id" size="100%" /></span>
            <div>
              <strong>{{ interviewer.name }} {{ interviewer.title }}</strong>
              <p class="say">"{{ currentQuestion.text }}"</p>
            </div>
          </div>

          <div v-if="interview.phase === 'question'" class="options">
            <p v-if="eased" class="eased">
              <GameIcon name="bulb" /> {{ interviewer.name }} {{ interviewer.title }}이 힌트를 줬어요 (선택지 하나 제외)
            </p>
            <button v-for="o in options" :key="o.i" @click="answerInterview(o.i)">{{ o.text }}</button>
          </div>

          <div v-else class="reply">
            <p :class="interview.good.at(-1) ? 'good' : 'bad'">
              <BossAvatar :boss="interviewer.id" /> {{ interview.reply }}
            </p>
            <footer>
              <button class="primary" @click="nextQuestion">
                {{ interview.index + 1 < total ? '다음 질문' : '결과 보기' }}
              </button>
            </footer>
          </div>
        </div>

        <div v-else-if="interview.result" class="body">
          <div class="score">
            <div class="stamp" :class="{ pass: interview.result.passed }">
              {{ interview.result.passed ? '합격' : '불합격' }}
            </div>
            <dl>
              <dt>진급 과제</dt>
              <dd>{{ interview.result.task }} / {{ balance.promotion.taskPoints }}</dd>
              <dt>면접</dt>
              <dd>
                {{ interview.result.interview }} / {{ balance.promotion.interviewPoints }}
                <small>{{ interview.good.filter(Boolean).length }}/{{ total }} 좋은 답</small>
              </dd>
              <dt>추천서</dt>
              <dd>
                {{ interview.result.letters.length * balance.promotion.letterPoints }}
                <small v-if="interview.result.letters.length">
                  {{ interview.result.letters.map((b) => bosses[b].name).join(', ') }}
                </small>
                <small v-else>호감도 {{ balance.promotion.letterAffinity }} 이상인 상사가 써 줘요</small>
              </dd>
              <dt>포트폴리오</dt>
              <dd>{{ interview.result.portfolio }} / {{ balance.promotion.portfolioCap }}</dd>
              <dt>합계</dt>
              <dd class="total">
                {{ interview.result.total }}점 <small>합격선 {{ balance.promotion.passScore }}</small>
              </dd>
            </dl>
          </div>
          <p v-if="interview.result.passed" class="news">
            <GameIcon name="party" /> 오늘부로
            <b>{{ store.career.rank === 'cto' ? rankName : `${rankName} 개발자` }}</b>! 연봉
            {{ won(store.wallet.salary) }}
          </p>
          <p v-else class="news">다음 심사는 Day {{ store.promotion.nextTryDay }}부터. 과제 점수는 그대로 인정돼요.</p>
          <footer>
            <button class="primary" @click="closeInterview">확인</button>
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
  padding: 24px;
  background: rgba(14, 18, 23, 0.55);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  max-height: 100%;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--line);
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h2 {
  margin: 2px 0 0;
  font-size: 18px;
}
.pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
}
.body {
  padding: 18px 20px;
  overflow-y: auto;
}
.asker {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.avatar {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  flex: none;
  border-radius: 14px;
  background: var(--sky-soft);
  font-size: 26px;
}
.asker.devil .avatar {
  background: var(--devil-soft);
}
.say {
  margin: 4px 0 0;
  font-size: 15px;
  line-height: 1.55;
}
.options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 18px;
}
.options button {
  padding: 11px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  font-size: 14px;
  text-align: left;
  line-height: 1.45;
  cursor: pointer;
}
.options button:hover {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.eased {
  margin: 0;
  font-size: 12px;
  color: var(--sky-strong);
  font-weight: 600;
}
.reply p {
  margin: 18px 0 0;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  font-size: 14px;
  line-height: 1.5;
}
.reply .good {
  background: var(--ok-soft);
}
.reply .bad {
  background: var(--warn-soft);
}
footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
button.primary {
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.score {
  display: flex;
  align-items: center;
  gap: 24px;
}
.stamp {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  flex: none;
  border: 4px solid var(--devil);
  border-radius: 50%;
  color: var(--devil);
  font-size: 24px;
  font-weight: 800;
  transform: rotate(-12deg);
}
.stamp.pass {
  border-color: var(--ok);
  color: var(--ok);
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 14px;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
  font-weight: 600;
}
dd small {
  margin-left: 6px;
  font-weight: 400;
  color: var(--faint);
}
dd.total {
  font-size: 18px;
}
.news {
  margin: 18px 0 0;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 14px;
}
.exam-enter-active,
.exam-leave-active {
  transition: opacity 0.2s;
}
.exam-enter-from,
.exam-leave-to {
  opacity: 0;
}
</style>
