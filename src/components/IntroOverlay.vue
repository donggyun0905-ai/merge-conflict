<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { balance } from '../config/balance'
import { bosses } from '../data/messages'
import { onBlack } from '../game/black'
import { store } from '../game/store'
import BossAvatar from './BossAvatar.vue'
import GameIcon from './GameIcon.vue'
import LogoMark from './LogoMark.vue'
import PlayerAvatar from './PlayerAvatar.vue'
import { openLook } from '../game/look'

/** The first visit: what this game is, in a few lines, before the company clock starts. */
const start = ref<HTMLButtonElement | null>(null)
const black = computed(() => onBlack())
const secondsPerMinute = balance.msPerGameMinute / 1000

watch(
  () => store.introSeen,
  async (seen) => {
    if (seen) return
    await nextTick()
    start.value?.focus()
  },
  { immediate: true },
)
</script>

<template>
  <Transition name="intro">
    <div v-if="!store.introSeen" class="cover" role="dialog" aria-labelledby="intro-title">
      <div class="card">
        <header>
          <LogoMark :size="44" />
          <div>
            <p class="kicker">개발자 오피스 시뮬레이션</p>
            <h1 id="intro-title">Merge Conflict</h1>
          </div>
        </header>
        <p v-if="black" class="lead">
          오늘은 (주)헬티부스, 지옥회사에 경력직 미들로 들어온 첫날이에요. 교육은 없고, 첫날부터 남이 남긴 일을
          떠맡아요. 진짜처럼 동작하는 개발 도구로 버티며 올라가 봐요.
        </p>
        <p v-else class="lead">
          오늘은 (주)다티부스 신입 개발자의 첫 출근 날이에요. 인턴에서 시작해 진짜처럼 동작하는 개발 도구로 회사 일을
          해결하며 성장해요.
        </p>

        <ul class="points">
          <li>
            <span class="faces"><BossAvatar boss="angel" size="26px" /><BossAvatar boss="devil" size="26px" /></span>
            <p v-if="black">
              <b>두 상사가 메신저로 일을 줘요.</b> {{ bosses.angel.name }} 팀장은 자기 일을 넘기고,
              {{ bosses.devil.name }} 실장은 마감을 줘요. 말을 다 믿지 말고 기록으로 확인해요.
            </p>
            <p v-else>
              <b>두 상사가 메신저로 일을 줘요.</b> 다정한 한결 팀장은 힌트를, 깐깐한 마도진 실장은 마감을 줘요.
            </p>
          </li>
          <li>
            <span class="icon"><GameIcon name="keyboard" size="20" /></span>
            <p>
              <b>터미널 · 코드 편집기 · DB 로 직접 해결해요.</b> Git, SQL, Linux, Python 명령어가 실제로 동작해요.
              모르면 사내 위키와 동료에게 물어보면 돼요.
            </p>
          </li>
          <li>
            <span class="icon"><GameIcon name="timer" size="20" /></span>
            <p>
              <b>회사 시계는 계속 흘러요.</b> 실제 {{ secondsPerMinute }}초가 게임 속 1분이에요. <kbd>Esc</kbd> 로
              언제든 멈출 수 있고, 진행은 자동 저장돼요.
            </p>
          </li>
        </ul>

        <div class="me">
          <PlayerAvatar :size="52" />
          <p><b>첫 출근 모습</b>을 골라 볼까요? 나중에 집 거울 앞에서도 바꿀 수 있어요.</p>
          <button class="look" @click="openLook">꾸미기</button>
        </div>

        <p class="first">
          <GameIcon name="laptop" />
          <span>시작하면 책상 앞이에요. <b>모니터를 클릭</b>해서 PC에 앉고, 메신저부터 확인해 보세요.</span>
        </p>
        <button ref="start" class="start" @click="store.introSeen = true">첫 출근하기</button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.cover {
  position: absolute;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(14, 18, 23, 0.55);
  backdrop-filter: blur(5px);
}
.card {
  width: min(560px, 100%);
  max-height: 100%;
  padding: 28px 30px 24px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow-y: auto;
}
header {
  display: flex;
  gap: 14px;
  align-items: center;
}
.kicker {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
h1 {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.lead {
  margin: 16px 0 14px;
  font-size: 14.5px;
  line-height: 1.65;
}
.points {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.points li {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--surface-2);
}
.points p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--muted);
}
.points b {
  color: var(--text);
}
.faces {
  display: flex;
  flex: none;
  gap: 2px;
}
.icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 54px;
  height: 26px;
  color: var(--accent);
}
.me {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.me p {
  flex: 1;
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}
.me .look {
  padding: 7px 14px;
  border: 1px solid #121417;
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: #121417;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.first {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 16px 0 14px;
  padding: 10px 14px;
  border: 1px dashed var(--sky-strong);
  border-radius: 10px;
  background: var(--sky-soft);
  font-size: 13.5px;
}
.start {
  width: 100%;
  padding: 12px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
kbd {
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface);
  font-family: var(--mono);
  font-size: 11px;
}
.intro-leave-active {
  transition: opacity 0.25s ease;
}
.intro-leave-to {
  opacity: 0;
}
</style>
