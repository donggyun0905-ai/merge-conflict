<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { balance } from '../config/balance'
import {
  answerGolden,
  betting,
  closeGolden,
  duelPrize,
  extraOffered,
  golden,
  goldenCash,
  goldenEvent,
  goldenMost,
  goldenNow,
  goldenSeconds,
  hintGolden,
  hintSeconds,
  mateById,
  passGolden,
  pickLevel,
  rivalDone,
  skipGolden,
  startGolden,
  watchNext,
} from '../game/golden'
import { store } from '../game/store'
import { won } from '../game/wallet'
import GameIcon from './GameIcon.vue'
import PersonAvatar from './PersonAvatar.vue'
import RichText from './RichText.vue'
import { cast } from '../data/blackCast'
import { staffById } from '../data/staff'
import type { StaffId } from '../data/staff'

/**
 * 골든 타임 on screen: the call, 3-2-1, the panel with the clock over the desktop (the terminal is placed
 * under it), and the card at the end. The rules are in game/golden.ts.
 */
const G = balance.golden
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const spoken = (s: number) => `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`
const left = computed(() => clock(Math.ceil(golden.left)))
/** calm · hurry (the last minute) · last (the last half). */
const pace = computed(() => (golden.left <= 30 ? 'last' : golden.left <= 60 ? 'hurry' : 'calm'))
/** 지옥의 2분: red, and with a price. */
const hell = computed(() => golden.hell)
const H = G.hell
/** Red for anything at 지옥회사. */
const red = computed(() => hell.value || cast.black)
const best = computed(() => (hell.value ? store.hellRush.best : store.golden.best))
const running = computed(() => golden.phase === 'run')

const duel = computed(() => golden.mode === 'duel')
const mateId = computed(() => (golden.mate || null) as StaffId | null)
const mateName = computed(() => (mateId.value ? staffById[mateId.value].name : ''))
/** 이어달리기: the colleague's words. */
const mate = computed(() => (golden.mode === 'relay' ? (mateById[golden.mate] ?? null) : null))
/** The first problem of your own, right after theirs. */
const handed = computed(() => mate.value && golden.items[golden.at - 1]?.shown && !golden.items[golden.at]?.shown)
const kicker = computed(() =>
  hell.value
    ? '지옥의 2분'
    : duel.value
      ? betting.value
        ? '영혼 내기'
        : '한 판 대결'
      : mate.value
        ? `긴급 · ${mateName.value} 님과 이어달리기`
        : '긴급 · 골든 타임',
)
const most = computed(() =>
  duel.value ? 3 * goldenCash() + duelPrize() : mate.value ? 3 * goldenCash() * 3 : goldenMost(),
)

const LEVELS = [
  { id: 'normal', name: '보통' },
  { id: 'hard', name: '어렵게' },
] as const

const typed = ref('')
const box = ref<HTMLInputElement | null>(null)
const shaken = ref(0)
watch(
  () => golden.at,
  () => (typed.value = ''),
)
async function send() {
  if (!typed.value.trim()) return
  const ok = await answerGolden(typed.value)
  if (ok || golden.phase !== 'run') return
  shaken.value++
  await nextTick()
  box.value?.select()
}

const flash = ref(0)
watch(
  () => golden.items.filter((i) => i.state === 'solved').length,
  (n, was) => {
    if (n > (was ?? 0)) flash.value++
  },
)

const TITLES = {
  S: '완벽한 대응!',
  A: '모두 해결!',
  B: '급한 불은 껐어요',
  C: '여기까지!',
}
const HELL_TITLES = { S: '살아남았어요!', A: '모두 해결!', B: '겨우 버텼어요', C: '불타 버렸어요' }
const times = computed(() => {
  const r = golden.result
  return r ? 1 + r.speed + r.streak : 1
})
</script>

<template>
  <div
    v-if="golden.phase === 'offer' && goldenEvent"
    class="cover"
    :class="{ hell: red }"
    role="dialog"
    aria-label="골든 타임"
  >
    <section class="call" :class="{ calm: duel }">
      <PersonAvatar v-if="mateId" :id="mateId" :size="64" />
      <p class="kicker" :class="{ calm: duel }"><GameIcon v-if="!duel" name="alert" /> {{ kicker }}</p>
      <h2>{{ goldenEvent.title }}</h2>
      <p class="say">{{ mate ? mate.call : goldenEvent.call }}</p>
      <div class="levels" role="group" aria-label="난이도">
        <button v-for="l in LEVELS" :key="l.id" :aria-pressed="golden.level === l.id" @click="pickLevel(l.id)">
          {{ l.name }}
        </button>
      </div>
      <ul class="terms">
        <li>
          <b>{{ clock(goldenSeconds()) }}</b><span>실제 시간</span>
        </li>
        <li>
          <b>{{ duel ? '3문제' : mate ? '2 + 3문제' : '5문제' }}</b><span>{{
            duel ? '복습 문제' : mate ? '보고, 이어받기' : hell ? '두 번 생각할 크기' : '명령 한 번 크기'
          }}</span>
        </li>
        <li>
          <b>{{ won(most) }}</b><span>{{ duel ? '이기면' : '최대 수당' }}</span>
        </li>
      </ul>
      <p v-if="extraOffered" class="more">
        두 번 연속 아쉬웠어요. 시간을 조금 더 드릴까요? 받는 돈은 보통과 같아요.
        <button
          class="ghost"
          :aria-pressed="golden.level === 'extra'"
          @click="pickLevel(golden.level === 'extra' ? 'normal' : 'extra')"
        >
          {{ golden.level === 'extra' ? '원래 시간으로' : `네, ${spoken(goldenSeconds('extra'))}로 할게요` }}
        </button>
      </p>
      <p class="fine">
        <template v-if="hell">
          <b>{{ H.pass }}문제를 못 풀면</b> 감봉 {{ won(H.fail.won) }} · 컨디션 -{{ H.fail.condition }} ·
          {{ mateName }} 호감도 -{{ H.fail.affinity }}. 거절하면 호감도 -{{ H.refuse }}.
        </template>
        <template v-else-if="betting">
          게임 시간은 멈춰요. <b>지면</b> 판돈 {{ won(H.bet) }}을 잃어요. 거절은 공짜예요.
        </template>
        <template v-else>게임 시간은 멈춰요. {{ duel ? '져도' : '못 풀어도' }} 잃는 건 없어요.</template>
        <template v-if="golden.mode === 'rush' && best.grade">
          최고 기록 {{ best.grade }} · {{ won(best.pay) }}
        </template>
        <template v-if="duel && store.duels.wins"> 지금까지 {{ store.duels.wins }}번 이겼어요. </template>
      </p>
      <div class="buttons">
        <button class="ghost" @click="passGolden">{{ hell ? '못 하겠습니다' : '오늘은 넘기기' }}</button>
        <button class="go" @click="startGolden()">
          {{
            duel ? '좋아요, 해요' : hell ? (golden.level === 'normal' ? '2분이면 됩니다' : '하겠습니다') : '바로 갈게요'
          }}
        </button>
      </div>
    </section>
  </div>

  <div v-else-if="golden.phase === 'ready'" class="cover" :class="{ hell: red }" role="status">
    <span :key="golden.countdown" class="count">{{ golden.countdown || '시작!' }}</span>
  </div>

  <template v-else-if="running && goldenNow && goldenEvent">
    <div class="edge" :class="[pace, { hell: red }]" aria-hidden="true" />
    <section class="panel" :class="[pace, { hell: red }]" aria-label="골든 타임">
      <span v-if="flash" :key="flash" class="wash" aria-hidden="true" />
      <div class="time" role="timer">
        <strong>{{ left }}</strong>
        <span v-if="golden.lost.n" :key="golden.lost.n" class="lost">-{{ golden.lost.seconds }}초</span>
        <span class="streak" :class="{ on: golden.streak > 1 }">{{
          golden.streak > 1 ? `${golden.streak}연속` : goldenEvent.title
        }}</span>
      </div>
      <div class="work">
        <header>
          <ol class="dots" :aria-label="`${golden.at + 1}번째 문제`">
            <li v-for="(i, k) in golden.items" :key="k" :class="[i.state, { now: k === golden.at, theirs: i.shown }]">
              {{ k + 1 }}
            </li>
          </ol>
          <div v-if="duel" class="race">
            <PersonAvatar :id="mateId!" :size="26" />
            <span>{{ mateName }}</span>
            <ol class="dots" :aria-label="`${mateName} ${rivalDone}문제`">
              <li
                v-for="k in golden.items.length"
                :key="k"
                :class="{ solved: k <= rivalDone, now: k === rivalDone + 1 }"
              >
                {{ k }}
              </li>
            </ol>
          </div>
          <div v-else class="gauge">
            <span>{{ goldenEvent.gauge }}</span>
            <div class="bar"><i :style="{ width: `${golden.gauge}%` }" /></div>
            <b>{{ Math.round(golden.gauge) }}%</b>
          </div>
        </header>
        <h3>
          <span v-if="goldenNow.item.shown" class="tag">{{ mateName }}</span>
          <span v-if="goldenNow.item.review" class="tag">복습</span>{{ goldenNow.template.title }}
          <small>~/daily/{{ goldenNow.template.dir }}</small>
        </h3>
        <p class="text"><RichText :text="goldenNow.problem.text" /></p>
        <div v-if="mate && goldenNow.item.shown" class="show">
          <PersonAvatar :id="mateId!" :size="34" />
          <p>
            {{ mate.shows[golden.at] }}
            <RichText :text="goldenNow.problem.hint" />
          </p>
          <button class="go" @click="watchNext">봤어요, 다음</button>
        </div>
        <p v-else-if="handed" class="over">{{ mateName }}: {{ mate!.over }}</p>
        <p v-if="golden.hint" class="hint"><RichText :text="goldenNow.problem.hint" /></p>
        <form
          v-if="!goldenNow.item.shown"
          :key="`${golden.at}-${shaken}`"
          class="answer"
          :class="{ no: shaken }"
          @submit.prevent="send"
        >
          <input
            v-if="goldenNow.problem.ask"
            ref="box"
            v-model="typed"
            :placeholder="`터미널에서 찾은 답 (${goldenNow.problem.ask})`"
            aria-label="답"
            spellcheck="false"
            autocomplete="off"
          />
          <button v-if="goldenNow.problem.ask" class="go" type="submit">확인</button>
          <span v-else class="auto">터미널에서 고치면 바로 통과돼요</span>
          <button type="button" class="ghost" :disabled="golden.hint" @click="hintGolden">
            힌트 -{{ hintSeconds() }}초
          </button>
          <button type="button" class="ghost" @click="skipGolden">건너뛰기</button>
        </form>
      </div>
    </section>
  </template>

  <div
    v-else-if="golden.phase === 'result' && golden.result && goldenEvent"
    class="cover"
    :class="{ hell: red }"
    role="dialog"
  >
    <section class="card">
      <PersonAvatar v-if="duel && mateId" :id="mateId" :size="72" />
      <span v-else class="grade" :class="golden.result.grade">{{ golden.result.grade }}</span>
      <h2>
        {{
          duel
            ? golden.result.won
              ? '이겼어요!'
              : '아깝게 졌어요'
            : (hell ? HELL_TITLES : TITLES)[golden.result.grade]
        }}
      </h2>
      <p class="say">
        {{
          duel
            ? golden.result.won
              ? goldenEvent.saved
              : goldenEvent.lost
            : (hell ? golden.result.cost : golden.result.missed.length)
              ? goldenEvent.lost
              : mate
                ? `${goldenEvent.saved} ${mateName}: ${mate.end}`
                : goldenEvent.saved
        }}
      </p>
      <dl>
        <div>
          <dt>푼 문제{{ golden.level === 'hard' ? ` (어렵게 ×${balance.level.hard.pay})` : '' }}</dt>
          <dd>
            {{ golden.result.solved }} / {{ golden.items.filter((i) => !i.shown).length }} ·
            {{ won(golden.result.base) }}
          </dd>
        </div>
        <div v-if="golden.result.speed">
          <dt>남은 시간 {{ clock(golden.result.left) }}</dt>
          <dd>+{{ golden.result.speed.toFixed(1) }}배</dd>
        </div>
        <div v-if="golden.result.streak">
          <dt>최고 {{ golden.bestStreak }}연속</dt>
          <dd>+{{ golden.result.streak.toFixed(1) }}배</dd>
        </div>
        <div v-if="golden.result.won">
          <dt>먼저 끝냄</dt>
          <dd>+{{ won(duelPrize()) }}</dd>
        </div>
        <div v-if="golden.result.stake" class="cost">
          <dt>잃은 판돈</dt>
          <dd>-{{ won(golden.result.stake) }}</dd>
        </div>
        <div v-if="golden.result.cost" class="cost">
          <dt>실패의 대가</dt>
          <dd>
            -{{ won(golden.result.cost.won) }} · 컨디션 -{{ golden.result.cost.condition }} · 호감도 -{{
              golden.result.cost.affinity
            }}
          </dd>
        </div>
        <div class="sum">
          <dt>{{ duel ? '받은 돈' : `긴급 대응 수당 ×${times.toFixed(1)}` }}</dt>
          <dd>{{ won(golden.result.pay) }}</dd>
        </div>
      </dl>
      <p v-if="golden.result.record && golden.result.pay && !golden.result.cost" class="best">최고 기록이에요</p>
      <p v-if="golden.result.missed.length" class="fine">
        약한 곳에 적어 둘게요: {{ golden.result.missed.join(' · ') }}
      </p>
      <button class="go" @click="closeGolden">업무로 돌아가기</button>
    </section>
  </div>
</template>

<style scoped>
/* 지옥의 2분: the red of 지옥회사 (style.css) in place of the light card and the sky blue. */
.cover.hell {
  background: radial-gradient(
    90% 80% at 50% 110%,
    var(--hell-deep),
    color-mix(in srgb, var(--hell-night) 92%, transparent)
  );
}
.hell .call,
.hell .card {
  --sky: var(--hell);
  border-top-color: var(--hell);
  background: var(--hell-night);
  color: var(--hell-ink);
}
.hell .kicker,
.hell .kicker.calm,
.cost dd {
  color: #ff5c7c;
}
.hell .terms,
.hell .sum {
  border-color: var(--hell-deep);
}
.hell .fine,
.hell .terms span,
.hell dt {
  color: var(--hell-dim);
}
.hell button.go {
  background: var(--hell);
  color: #fff;
}
.hell button.ghost {
  border-color: #7d2a3d;
  background: transparent;
  color: var(--hell-ink);
}
.cover {
  position: absolute;
  inset: 0;
  z-index: 58;
  display: grid;
  place-items: center;
  background: rgba(10, 13, 17, 0.78);
}
.call,
.card {
  display: grid;
  justify-items: center;
  gap: 14px;
  width: min(480px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  padding: 30px 32px 26px;
  overflow: auto;
  border-top: 6px solid var(--devil);
  border-radius: 14px;
  background: #fff;
  color: #121417;
  text-align: center;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  animation: drop 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
}
.card {
  border-top-color: var(--sky);
}
h2,
h3,
p,
dl,
dd,
ul,
ol {
  margin: 0;
  padding: 0;
}
h2 {
  font-size: 28px;
  line-height: 1.2;
}
.kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--devil);
  font-size: 14px;
  font-weight: 700;
}
.call.calm {
  border-top-color: var(--sky);
}
.kicker.calm {
  color: #2f6f9f;
}
.race,
.show {
  display: flex;
  align-items: center;
  gap: 10px;
}
.race {
  margin-left: auto;
  font-size: 13px;
}
.show p {
  flex: 1;
  line-height: 1.6;
}
.over {
  font-weight: 700;
}
.dots .theirs {
  border-style: dashed;
}
.say {
  max-width: 24em;
  font-size: 15px;
  line-height: 1.6;
  word-break: keep-all;
}
.terms {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  width: 100%;
  border-block: 1px solid #dfe5ea;
  list-style: none;
}
.terms li {
  display: grid;
  gap: 2px;
  padding: 12px 4px;
}
.terms b {
  font-size: 19px;
  font-variant-numeric: tabular-nums;
}
.terms span,
.fine {
  color: #5b6670;
  font-size: 13px;
  line-height: 1.5;
}
.levels {
  display: flex;
  border: 1px solid #c9d2da;
  border-radius: 9px;
}
.levels button {
  padding: 7px 22px;
  background: none;
  color: inherit;
}
.levels button[aria-pressed='true'] {
  background: var(--sky);
}
.more {
  display: grid;
  justify-items: center;
  gap: 8px;
  font-size: 14px;
  line-height: 1.5;
}
.hell .levels {
  border-color: #7d2a3d;
}
.hell .levels button[aria-pressed='true'] {
  color: #fff;
}
.buttons {
  display: flex;
  gap: 8px;
}
button {
  padding: 9px 18px;
  border: 1px solid transparent;
  border-radius: 8px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.go {
  background: #121417;
  color: #fff;
}
.ghost {
  border-color: #c9d2da;
  background: none;
  color: inherit;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
.count {
  color: #fff;
  font-size: 150px;
  font-weight: 800;
  line-height: 1;
  animation: punch 0.75s ease-out both;
}

.panel {
  position: absolute;
  top: 10px;
  left: 50%;
  z-index: 46;
  display: grid;
  grid-template-columns: 176px minmax(0, 1fr);
  width: min(980px, calc(100vw - 24px));
  overflow: hidden;
  transform: translateX(-50%);
  border-radius: 14px;
  background: #0e1217;
  color: #fff;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
}
.time {
  position: relative;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 4px;
  background: var(--sky);
  color: #0e1217;
  transition: background 0.4s;
}
.time strong {
  font-size: 58px;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1;
}
.hurry .time,
.last .time {
  background: var(--devil);
  color: #fff;
}
.hurry .time strong {
  animation: beat 1s ease-out infinite;
}
.last .time strong {
  animation: beat 0.5s ease-out infinite;
}
.streak {
  font-size: 13px;
  font-weight: 700;
}
.streak.on {
  font-size: 18px;
}
.lost {
  position: absolute;
  top: 10px;
  right: 12px;
  font-size: 18px;
  font-weight: 800;
  animation: rise 1.2s ease-out both;
}
.work {
  display: grid;
  gap: 7px;
  padding: 12px 18px 14px;
}
.work header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.dots {
  display: flex;
  gap: 5px;
  list-style: none;
}
.dots li {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #232b34;
  color: #9aa8b5;
  font-size: 12px;
  font-weight: 700;
}
.dots .now {
  background: #fff;
  color: #0e1217;
}
.dots .solved {
  background: var(--sky);
  color: #0e1217;
}
.dots .skipped {
  text-decoration: line-through;
}
.gauge {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}
.gauge b {
  width: 3em;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.bar {
  width: 190px;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: #2a333d;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--sky);
  transition:
    width 0.35s ease-out,
    background 0.4s;
}
.hurry .bar i,
.last .bar i {
  background: var(--devil);
}
h3 {
  font-size: 17px;
}
h3 small {
  margin-left: 8px;
  color: #8b98a5;
  font-family: 'D2Coding', Consolas, monospace;
  font-size: 12px;
  font-weight: 400;
}
.tag {
  margin-right: 8px;
  padding: 2px 8px;
  border-radius: 5px;
  background: var(--sky-soft);
  color: #0e1217;
  font-size: 12px;
}
.text {
  font-size: 14.5px;
  line-height: 1.5;
  word-break: keep-all;
}
.hint {
  color: var(--sky);
  font-size: 13.5px;
  line-height: 1.5;
}
/* On the dark panel the code spans of RichText need their dark-ground colours. */
.work :deep(.rt-code) {
  background: #222c36;
  color: #e8eef4;
}
.answer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.answer.no {
  animation: shake 0.3s linear;
}
.answer input {
  flex: 1;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid #3a4653;
  border-radius: 8px;
  background: #1a222b;
  color: #fff;
  font: inherit;
  font-size: 14px;
}
.answer input::placeholder {
  color: #93a1ae;
}
.answer .go,
.show .go {
  background: var(--sky);
  color: #0e1217;
}
.answer .ghost {
  border-color: #3a4653;
  font-weight: 500;
}
.auto {
  flex: 1;
  color: #a9b6c2;
  font-size: 13px;
}
.wash {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: var(--sky);
  pointer-events: none;
  animation: wash 0.6s ease-out both;
}
.edge {
  position: absolute;
  inset: 0;
  z-index: 45;
  pointer-events: none;
  box-shadow: inset 0 0 0 4px rgba(143, 205, 240, 0.7);
}
.edge.hurry {
  box-shadow: inset 0 0 40px 4px rgba(200, 68, 58, 0.6);
  animation: pulse 1s ease-in-out infinite;
}
.edge.last {
  box-shadow: inset 0 0 90px 10px rgba(200, 68, 58, 0.8);
  animation: pulse 0.5s ease-in-out infinite;
}

.grade {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  border-radius: 50%;
  background: #e8edf1;
  font-size: 62px;
  font-weight: 800;
  line-height: 1;
  animation: punch 0.5s cubic-bezier(0.2, 1.6, 0.4, 1) both;
}
.grade.S {
  background: #121417;
  color: var(--sky);
}
.grade.A {
  background: var(--sky);
}
dl {
  display: grid;
  gap: 8px;
  width: 100%;
  font-size: 14.5px;
}
dl div {
  display: flex;
  justify-content: space-between;
}
dt {
  color: #5b6670;
}
dd {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}
.sum {
  padding-top: 10px;
  border-top: 1px solid #dfe5ea;
}
.sum dd {
  font-size: 22px;
}
.best {
  padding: 4px 12px;
  border-radius: 6px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 700;
}
@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-26px);
  }
}
@keyframes punch {
  from {
    opacity: 0;
    transform: scale(1.9);
  }
  35% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes beat {
  0% {
    transform: scale(1.09);
  }
  60% {
    transform: scale(1);
  }
}
@keyframes rise {
  70% {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: translateY(-12px);
  }
}
@keyframes wash {
  from {
    opacity: 0.85;
  }
  to {
    opacity: 0;
  }
}
@keyframes pulse {
  50% {
    opacity: 0.45;
  }
}
@keyframes shake {
  25% {
    transform: translateX(-7px);
  }
  75% {
    transform: translateX(7px);
  }
}
@media (max-width: 700px) {
  .panel {
    grid-template-columns: 1fr;
  }
  .time {
    grid-auto-flow: column;
    padding: 6px;
  }
  .time strong {
    font-size: 34px;
  }
  .answer {
    flex-wrap: wrap;
  }
}
@media (prefers-reduced-motion: reduce) {
  .call,
  .card,
  .count,
  .grade,
  .time strong,
  .edge,
  .wash,
  .answer.no {
    animation: none !important;
  }
  .wash {
    display: none;
  }
}

.hell .best {
  background: var(--hell-deep);
}
.panel.hell {
  --sky: var(--hell);
  --devil: #ff1f4b;
  background: var(--hell-night);
  color: var(--hell-ink);
  box-shadow:
    0 0 0 1px var(--hell),
    0 14px 50px rgba(211, 18, 63, 0.45);
}
.panel.hell .time,
.panel.hell .solved,
.panel.hell .answer .go {
  color: #fff;
}
.panel.hell .hint {
  color: #ff8fa3;
}
.panel.hell .dots li:not(.now, .solved),
.panel.hell .bar,
.panel.hell .answer input,
.panel.hell .work :deep(.rt-code) {
  background: var(--hell-deep);
  color: var(--hell-ink);
}
.panel.hell .answer input {
  border-color: #7d2a3d;
}
.panel.hell .answer input::placeholder,
.panel.hell h3 small,
.panel.hell .auto {
  color: var(--hell-dim);
}
.edge.hell {
  box-shadow: inset 0 0 70px 8px rgba(211, 18, 63, 0.55);
}
.edge.hell.last {
  box-shadow: inset 0 0 130px 22px rgba(211, 18, 63, 0.85);
}
.hell .grade {
  background: var(--hell-deep);
  color: #fff;
}
.hell .grade.S,
.hell .grade.A {
  background: var(--hell);
}
</style>
