<script setup lang="ts">
import { companyName } from '../../data/blackCast'
import GameIcon from '../GameIcon.vue'
import BossAvatar from '../BossAvatar.vue'
import { computed, ref } from 'vue'
import { bosses } from '../../data/messages'
import { currentMission, recheckWork, ticket } from '../../game/work'
import { activeIncident, minutesLeft } from '../../game/incidents'
import { performance, startExam } from '../../game/review'
import { nextPromotion, requirementStatus, startInterview } from '../../game/promotion'
import { canEnter, isContestDay, nextContestDay, startContest } from '../../game/contest'
import { rankById } from '../../data/ranks'
import { balance } from '../../config/balance'
import { store } from '../../game/store'
import { moodOf } from '../../game/replies'
import type { BossId } from '../../data/messages'
import { appMeta, openApp } from '../../os/windows'
import AppIcon from '../os/AppIcon.vue'
import StepHint from './StepHint.vue'
import NamingNote from './NamingNote.vue'
import CapstoneCard from './CapstoneCard.vue'
import DailyCard from './DailyCard.vue'
import WeakCard from './WeakCard.vue'
import HardCard from './HardCard.vue'
import TeamCard from './TeamCard.vue'
import InterviewCard from './InterviewCard.vue'
import { companyBoard } from '../../game/hard'
import CareerCard from './CareerCard.vue'
import HeirCard from './HeirCard.vue'
import { missionById } from '../../missions'
import { learnedCount } from '../../game/textbook'
import { chapters } from '../../data/textbook'
import { conditionLevel, levelName } from '../../game/condition'
import { nextPayday, weeklyPay, won } from '../../game/wallet'
import { openEnding } from '../../game/ending'
import { intelligence } from '../../game/mastery'
import { stacks } from '../../data/stacks'
import { ranks } from '../../data/ranks'
import FounderBoard from './FounderBoard.vue'
import { askToResign, canAskToResign, onFounder, portfolio, resignBlockers } from '../../game/founder'
import { allTraining } from '../../data/campaign'
import { archiveView, TRAINING_FILTER } from '../../game/practice'
import {
  askToReturn,
  careerHire,
  EXIT_MISSION,
  onBlack,
  returnBlocker,
  skippedByCareer,
  workEnd,
} from '../../game/black'
import { onPath } from '../../game/path'
import RestartDayButton from '../RestartDayButton.vue'

const bossIds: BossId[] = ['angel', 'devil']
const rankIndex = (id: string) => ranks.findIndex((r) => r.id === id)
/** Every stack with its mastery; the ones not yet part of daily work say from which rank. */
const masteryRows = computed(() =>
  stacks.map((s) => ({
    id: s.id,
    name: s.name,
    value: Math.round(store.mastery.level[s.id] ?? 0),
    open: rankIndex(store.career.rank) >= rankIndex(s.opens),
    opens: rankById[s.opens].name,
  })),
)
const rankName = computed(() => rankById[store.career.rank].name)
const reqs = computed(() => requirementStatus())
const nextName = computed(() => (nextPromotion.value ? rankById[nextPromotion.value.to].name : ''))
const todaysContest = computed(() => store.contest.history.find((h) => h.day === store.career.day))
const contestIn = computed(() => nextContestDay(store.career.day) - store.career.day)
const contestLevels = `쉬움·보통·어려움 3문제 (${Object.values(balance.contest.points).join('/')}점)`
/** What the 새로고침 button just did, shown beside it for a moment. */
const workNote = ref('')
let workNoteTimer: ReturnType<typeof setTimeout> | undefined
function showWorkNote(text: string) {
  workNote.value = text
  clearTimeout(workNoteTimer)
  workNoteTimer = setTimeout(() => (workNote.value = ''), 4000)
}
const busyWork = ref(false)
async function refreshWork() {
  if (busyWork.value) return
  busyWork.value = true
  const before = doneCount.value
  await recheckWork()
  busyWork.value = false
  const gained = doneCount.value - before
  showWorkNote(gained > 0 ? `${gained}단계를 더 확인했어요.` : '지금 PC 상태로 다시 확인했어요.')
}
const doneCount = computed(() => ticket.value?.steps.filter((s) => s.done).length ?? 0)
/** 퇴사 상담: shown on the CTO path from senior up, or once any startup item is owned. */
const resignShown = computed(
  () =>
    onPath('cto') &&
    (rankIndex(store.career.rank) >= rankIndex(balance.founder.minRank) ||
      balance.founder.fundItems.some((id) => store.shop.owned[id] !== undefined)),
)
const resignInfo = computed(() => ({ items: portfolio(), blockers: resignBlockers(), open: canAskToResign() }))
/** 본사's offer on the black path, once the interview work is done (G-9e). */
const returnInfo = computed(() => (onBlack() && store.records[EXIT_MISSION] ? { blocker: returnBlocker() } : null))
/** The 기초 교육 a 경력직 slot skipped, open in the 기록실. */
const trainingInfo = computed(() =>
  careerHire() ? { done: allTraining.filter((id) => store.records[id]).length, total: allTraining.length } : null,
)
function openTraining() {
  archiveView.skill = TRAINING_FILTER
  openApp('archive')
}
const services = computed(() => [
  { name: 'Dativus', desc: '사내 AI 챗봇', uptime: 99.2 },
  { name: 'Engram', desc: '데이터 파이프라인', uptime: 100 },
  {
    name: '맑은 출근길',
    desc: '레거시 데스크톱 앱',
    uptime: store.records['commute-dust-grade'] || skippedByCareer('commute-dust-grade') ? 99.9 : 96.4,
  },
])

const greeting = computed(() => {
  if (store.clock >= workEnd()) return '늦게까지 수고 많아요'
  return store.clock >= 12 * 60 ? '좋은 오후예요' : '좋은 아침이에요'
})
</script>

<template>
  <div v-if="onFounder()" class="founder-wrap">
    <FounderBoard />
    <HardCard v-if="companyBoard.length" company class="founder-companies" />
    <InterviewCard class="founder-companies" />
  </div>
  <div v-else class="portal">
    <header class="hero">
      <div>
        <p class="eyebrow">(주){{ companyName() }} 업무 포털</p>
        <h1>{{ greeting }}, {{ rankName }}님</h1>
        <p v-if="store.hard.badge" class="badge">「{{ store.hard.badge }}」</p>
      </div>
      <div class="quick">
        <button @click="openApp('messenger')"><AppIcon app="messenger" :size="28" />메신저</button>
        <button @click="openApp('terminal')"><AppIcon app="terminal" :size="28" />터미널</button>
        <button @click="openApp('wiki')">
          <AppIcon app="wiki" :size="28" />위키 <small class="tb">{{ learnedCount }}/{{ chapters.length }}</small>
        </button>
        <button @click="openApp('archive')"><AppIcon app="archive" :size="28" />기록실</button>
      </div>
    </header>

    <section v-if="activeIncident && store.incident" class="card incident">
      <div class="ticket-head">
        <span class="requester devil"
          ><GameIcon name="alert" /> 긴급 · {{ Math.floor(minutesLeft / 60) }}시간 {{ minutesLeft % 60 }}분 남음</span
        >
        <button class="ghost-btn" @click="openApp(activeIncident.def.app)">
          {{ appMeta[activeIncident.def.app].name }} 열기
        </button>
      </div>
      <h3>{{ activeIncident.mission.title }}</h3>
      <p class="incident-summary">{{ activeIncident.mission.summary }}</p>
      <ol class="steps">
        <li v-for="(step, i) in activeIncident.mission.steps" :key="step.id" :class="{ done: store.incident.done[i] }">
          <span class="check">{{ store.incident.done[i] ? '✓' : '' }}</span>{{ step.label }}
        </li>
      </ol>
      <StepHint :mission="activeIncident.mission" :done="store.incident.done" />
    </section>

    <section v-if="store.review.due" class="card review-due">
      <div>
        <h3><GameIcon name="note" /> 오늘은 분기 연봉 평가 날</h3>
        <p>
          시험 {{ balance.review.choiceQuestions }}문항<span v-if="store.flags.dbAccess">
            + SQL 실습 {{ balance.review.sqlQuestions }}문항</span
          >, 제한 시간 {{ balance.review.examSeconds / 60 }}분. 시험 {{ Math.round(balance.review.examWeight * 100) }}%
          + 분기 실적 {{ Math.round((1 - balance.review.examWeight) * 100) }}% (지금 실적 {{ performance().total }}점).
          안 보고 퇴근하면 0점이에요.
        </p>
      </div>
      <button class="primary-btn" @click="startExam">시험 시작</button>
    </section>

    <section v-if="store.promotion.stage" class="card review-due">
      <div>
        <h3><GameIcon name="cap" /> {{ nextName }} 진급 심사 진행 중</h3>
        <p v-if="store.promotion.stage === 'task'">
          1단계 · 진급 과제를 끝내면 상사 면접이 열려요. 과제 {{ balance.promotion.taskPoints }}점 + 면접
          {{ balance.promotion.interviewPoints }}점 + 추천서(호감도 {{ balance.promotion.letterAffinity }}↑, 1장에
          {{ balance.promotion.letterPoints }}점) + 포트폴리오, {{ balance.promotion.passScore }}점 이상이면 합격.
        </p>
        <p v-else>
          2단계 · 과제 통과! 이제 {{ bosses.angel.name }} {{ bosses.angel.title }}, {{ bosses.devil.name }}
          {{ bosses.devil.title }}과 면접이에요. 호감도 {{ balance.promotion.hintAffinity }} 이상인 상사는 질문을 쉽게
          내줘요.
        </p>
      </div>
      <button v-if="store.promotion.stage === 'interview'" class="primary-btn" @click="startInterview">
        면접 시작
      </button>
    </section>

    <section v-if="isContestDay(store.career.day)" class="card review-due">
      <div>
        <h3><GameIcon name="trophy" /> 오늘은 사내 코딩 대회 날</h3>
        <p v-if="todaysContest">
          참가 완료 · {{ todaysContest.score }}점, {{ todaysContest.field }}명 중 {{ todaysContest.rank }}위<span
            v-if="todaysContest.prize"
          >
            · 상금 {{ won(todaysContest.prize) }}</span
          >. 다음 대회는 Day {{ nextContestDay(store.career.day + 1) }}.
        </p>
        <p v-else>
          자바스크립트 알고리즘 {{ contestLevels }}, 제한 시간 {{ balance.contest.seconds / 60 }}분. 1~3위 상금
          {{ balance.contest.prizes.map(won).join(' / ') }}. 참가하면 업무 시간이
          {{ balance.contest.gameMinutes / 60 }}시간 지나가요.
        </p>
      </div>
      <button v-if="!todaysContest" class="primary-btn" :disabled="!canEnter()" @click="startContest()">
        참가하기
      </button>
    </section>
    <p v-else-if="contestIn <= balance.contest.announceDaysBefore" class="soon">
      <GameIcon name="megaphone" /> 사내 코딩 대회 D-{{ contestIn }} · Day {{ nextContestDay(store.career.day) }}
    </p>

    <CapstoneCard />

    <div class="grid">
      <!-- The day's work comes first; what can be picked up besides it is below. -->
      <div class="col">
        <section v-if="ticket" class="card ticket">
          <div class="ticket-head">
            <span :class="['requester', ticket.from]">
              <BossAvatar :boss="ticket.from" /> {{ bosses[ticket.from].name }} {{ bosses[ticket.from].title }} 요청
            </span>
            <span class="count">
              <span v-if="ticket.due" class="due" :class="{ late: ticket.due.late }">{{ ticket.due.text }}</span>
              {{ doneCount }}/{{ ticket.steps.length }}
            </span>
          </div>
          <h3>{{ ticket.title }}</h3>
          <div class="progress">
            <div class="fill" :style="{ width: `${(doneCount / ticket.steps.length) * 100}%` }" />
          </div>
          <NamingNote v-if="missionById[ticket.id]" :mission="missionById[ticket.id]!" />
          <ol class="steps">
            <li v-for="step in ticket.steps" :key="step.id" :class="{ done: step.done }">
              <span class="check">{{ step.done ? '✓' : '' }}</span>{{ step.label }}
            </li>
          </ol>
          <StepHint v-if="!ticket.completed && currentMission" :mission="currentMission" :done="store.work.done" />
          <p v-if="ticket.completed" class="complete"><GameIcon name="check" /> 업무 완료</p>
          <div v-else class="work-tools">
            <button
              class="ghost-btn"
              :disabled="busyWork"
              title="단계가 안 넘어갈 때: 지금 PC 상태로 단계를 다시 확인해요"
              @click="refreshWork"
            >
              새로고침
            </button>
            <span class="work-note" role="status">{{ workNote }}</span>
          </div>
          <RestartDayButton class="restart" />
          <p v-if="store.work.queue.length" class="queued">대기 중인 업무 {{ store.work.queue.length }}건</p>
        </section>
        <section v-else class="card ticket empty">
          <h3>오늘 배정된 업무가 없어요</h3>
          <p>업무 기록실에서 지난 업무를 복습하거나 사내 위키를 읽어 보세요.</p>
          <button class="ghost-btn" @click="openApp('archive')">업무 기록실 열기</button>
        </section>
        <DailyCard />
        <WeakCard />
        <TeamCard v-if="store.career.rank !== 'intern'" />
        <HardCard v-if="store.career.day >= 2" />
        <HardCard v-if="companyBoard.length" company />
      </div>

      <div class="col">
        <section class="card">
          <h2>상사 관계</h2>
          <ul class="relations">
            <li v-for="id in bossIds" :key="id">
              <span :class="['avatar', id]"><BossAvatar :boss="id" size="100%" /></span>
              <span class="rel-body">
                <span class="rel-top">
                  <strong>{{ bosses[id].name }} {{ bosses[id].title }}</strong>
                  <span class="mood">{{ moodOf(store.affinity[id]) }} · {{ store.affinity[id] }}</span>
                </span>
                <span class="bar"><span :class="id" :style="{ width: `${store.affinity[id]}%` }" /></span>
              </span>
            </li>
          </ul>
        </section>
        <section v-if="trainingInfo" class="card training">
          <h2>기초 교육 (선택)</h2>
          <p class="retry">
            경력직이라 교육 없이 시작했어요. 처음 쓰는 도구가 있으면 기록실에서 골라 들을 수 있어요. 들은 교육
            {{ trainingInfo.done }}/{{ trainingInfo.total }}
          </p>
          <button class="ghost-btn" @click="openTraining">교육 고르기</button>
        </section>
        <section class="card">
          <h2>내 급여 · 컨디션</h2>
          <dl class="pay">
            <dt>연봉</dt>
            <dd>{{ won(store.wallet.salary) }}</dd>
            <dt>주급</dt>
            <dd>
              {{ won(weeklyPay()) }} <small>Day {{ nextPayday() }} 퇴근 때 입금</small>
            </dd>
            <dt>잔액</dt>
            <dd>{{ won(store.wallet.cash) }}</dd>
            <dt>최근 평가</dt>
            <dd v-if="store.review.history.length">
              {{ store.review.history.at(-1)!.grade }}등급
              <small
                >{{ store.review.history.at(-1)!.raise > 0 ? '+' : '' }}{{ store.review.history.at(-1)!.raise }}% · Day
                {{ store.review.history.at(-1)!.day }}</small
              >
              <small v-if="store.review.history.at(-1)!.legal === false"> · 의무교육 미이수</small>
            </dd>
            <dd v-else>
              아직 없음
              <small
                >Day
                {{
                  Math.max(1, Math.ceil(store.career.day / balance.review.everyDays)) * balance.review.everyDays
                }}</small
              >
            </dd>
            <dt>컨디션</dt>
            <dd>
              {{ store.condition.value }} <small>{{ levelName[conditionLevel] }}</small>
            </dd>
          </dl>
          <ul v-if="store.wallet.ledger.length" class="ledger">
            <li v-for="(e, i) in store.wallet.ledger.slice(0, 3)" :key="i">
              <span
                >{{ e.label }} <small>{{ e.at }}</small></span
              >
              <span :class="e.amount > 0 ? 'in' : 'out'"
                >{{ e.amount > 0 ? '+' : '−' }}{{ won(Math.abs(e.amount)) }}</span
              >
            </li>
          </ul>
        </section>
        <section class="card">
          <h2>
            숙련도 <span class="smart">지능 {{ intelligence }}</span>
          </h2>
          <ul class="mastery">
            <li v-for="m in masteryRows" :key="m.id" :class="{ closed: !m.open }">
              <span class="m-name">{{ m.name }}</span>
              <span class="m-bar"><span :style="{ width: `${m.value}%` }" /></span>
              <span class="m-value">{{ m.open || m.value ? m.value : `${m.opens}부터` }}</span>
            </li>
          </ul>
          <p class="m-note">업무를 끝내고 레퍼런스 책 예시를 실행하면 올라요. 같은 난이도를 반복하면 덜 올라요.</p>
        </section>
        <section v-if="nextPromotion && !store.promotion.stage" class="card">
          <h2>{{ nextName }} 진급 요건</h2>
          <ul class="reqs">
            <li v-for="r in reqs" :key="r.label" :class="{ met: r.met }">
              <span class="check">{{ r.met ? '✓' : '' }}</span>{{ r.label }}
            </li>
          </ul>
          <p v-if="store.career.day < store.promotion.nextTryDay" class="retry">
            재도전은 Day {{ store.promotion.nextTryDay }}부터
          </p>
          <p v-else-if="reqs.every((r) => r.met)" class="retry">
            요건 충족! 내일 아침 인사팀 나은비 매니저의 공지가 와요.
          </p>
        </section>
        <section v-if="resignShown" class="card">
          <h2>퇴사 상담</h2>
          <ul class="reqs">
            <li v-for="p in resignInfo.items" :key="p.label" :class="{ met: p.ok }">
              <span class="check">{{ p.ok ? '✓' : '' }}</span>{{ p.label }}
            </li>
          </ul>
          <p v-if="resignInfo.blockers.length" class="retry">남은 조건: {{ resignInfo.blockers.join(', ') }}</p>
          <p v-else-if="!resignInfo.open" class="retry">얼마 전 남기로 했어요. 조금 뒤에 다시 신청할 수 있어요.</p>
          <button class="primary-btn resign-btn" :disabled="!resignInfo.open" @click="askToResign()">
            퇴사 상담 신청
          </button>
        </section>
        <section v-if="returnInfo" class="card">
          <h2>본사 입사 제안</h2>
          <p class="retry">이직 면접에 합격했어요. 본사로 가면 연봉은 본사 기준, 지옥회사 CTO 로 가는 길은 닫혀요.</p>
          <p v-if="returnInfo.blocker" class="retry">{{ returnInfo.blocker }}</p>
          <button class="primary-btn" :disabled="!!returnInfo.blocker" @click="askToReturn()">
            인사팀과 이야기하기
          </button>
        </section>
        <section v-if="store.ending.seen" class="card">
          <h2>커리어 회고</h2>
          <p class="retry">첫날부터 CTO 까지, Day {{ store.ending.day }}에 남긴 기록이에요.</p>
          <button class="primary-btn" @click="openEnding">회고 다시 보기</button>
        </section>
        <section class="card">
          <h2>서비스 상태</h2>
          <ul class="services">
            <li v-for="svc in services" :key="svc.name">
              <span :class="['dot', svc.uptime >= 99 ? 'ok' : 'warn']" />
              <span class="svc"
                ><strong>{{ svc.name }}</strong
                ><small>{{ svc.desc }}</small></span
              >
              <span :class="['value', svc.uptime >= 99 ? 'ok' : 'warn']">{{ svc.uptime }}%</span>
            </li>
          </ul>
        </section>
        <section class="card notice">
          <h2>공지</h2>
          <p><GameIcon name="pin" /> 신입 온보딩: 사내 위키 <b>Git 기초</b> 문서를 먼저 읽어주세요.</p>
          <p><GameIcon name="lock" /> main 브랜치 직접 push는 금지예요. PR로 올려주세요.</p>
        </section>
      </div>
    </div>

    <InterviewCard class="practice-card" />
    <CareerCard />
    <HeirCard />
  </div>
</template>

<style scoped>
.reqs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
  color: var(--muted);
}
.reqs li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.reqs li.met {
  color: var(--text);
}
.reqs .check {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex: none;
  border: 1.5px solid var(--line);
  border-radius: 5px;
  font-size: 11px;
  color: #fff;
}
.reqs li.met .check {
  border-color: var(--ok);
  background: var(--ok);
}
.training .retry {
  margin: 0 0 12px;
  font-weight: 400;
  color: var(--muted);
}
.retry {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--sky-strong);
  font-weight: 600;
}
.card.review-due {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
  border: 1px solid var(--sky-strong);
  background: var(--sky-soft);
}
.review-due h3 {
  margin: 0 0 4px;
}
.review-due p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.tb {
  color: var(--muted);
  font-size: 11px;
}
.resign-btn {
  margin-top: 12px;
}
.primary-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.soon {
  margin: 0 0 14px;
  padding: 8px 14px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
}
.primary-btn {
  flex: none;
  padding: 10px 18px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.card.incident {
  margin-bottom: 14px;
  border: 1px solid var(--devil);
  background: var(--devil-soft);
}
.incident-summary {
  margin: 4px 0 10px;
  font-size: 13px;
  color: var(--muted);
}
.pay {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 13px;
}
.pay dt {
  color: var(--muted);
}
.pay dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.pay small,
.ledger small {
  margin-left: 4px;
  color: var(--faint);
  font-weight: 400;
}
.ledger {
  margin: 12px 0 0;
  padding: 10px 0 0;
  border-top: 1px solid var(--line);
  list-style: none;
  font-size: 12px;
}
.ledger li {
  display: flex;
  justify-content: space-between;
  padding: 3px 0;
}
.ledger .in,
.ledger .out {
  flex: none;
}
.ledger .in {
  color: var(--ok);
  font-weight: 600;
}
.ledger .out {
  color: var(--muted);
}
.founder-wrap {
  height: 100%;
  overflow-y: auto;
  background: var(--bg);
}
.practice-card {
  margin-top: 14px;
}
.founder-companies {
  margin: 0 20px 20px;
}
.portal {
  padding: 20px;
  background: var(--bg);
  overflow-y: auto;
}
.hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.eyebrow {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h1 {
  margin: 4px 0 0;
  font-size: 20px;
}
.badge {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}
.quick {
  display: flex;
  gap: 8px;
}
.quick button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px 6px 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.quick button:hover {
  background: var(--sky-soft);
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 14px;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.col > .card {
  margin-bottom: 0;
}
.card {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
h2 {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}
h3 {
  margin: 12px 0 10px;
  font-size: 16px;
  line-height: 1.45;
}

.due {
  margin-right: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #121417;
  color: var(--sky);
  font-size: 12px;
  font-weight: 700;
}
.due.late {
  background: var(--sky);
  color: #121417;
}
.ticket-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.requester {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.requester.devil {
  background: var(--devil-soft);
  color: var(--devil);
}
.requester.angel {
  background: var(--angel-soft);
  color: var(--angel);
}
.count {
  font-size: 13px;
  color: var(--muted);
}
.progress {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.fill {
  height: 100%;
  border-radius: inherit;
  background: var(--sky-strong);
  transition: width 0.4s ease;
}
.steps {
  list-style: none;
  margin: 14px 0 0;
  padding: 0;
}
.steps li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 0;
  font-size: 14px;
  color: var(--muted);
}
.steps li.done {
  color: var(--text);
}
.check {
  flex: none;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid #c9d9e6;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
}
.steps li.done .check {
  border-color: var(--accent);
  background: var(--accent);
}
.complete {
  margin: 12px 0 0;
  padding: 10px;
  border-radius: var(--radius-sm);
  background: var(--ok-soft);
  color: var(--ok);
  font-weight: 600;
  text-align: center;
}

.services {
  list-style: none;
  margin: 0;
  padding: 0;
}
.services li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}
.services li + li {
  border-top: 1px solid var(--line);
}
.svc {
  flex: 1;
  display: flex;
  flex-direction: column;
  font-size: 14px;
}
.svc small {
  font-size: 12px;
  color: var(--muted);
}
.value {
  font-weight: 700;
  font-size: 14px;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.dot.ok {
  background: var(--ok);
}
.dot.warn {
  background: var(--warn);
}
.value.ok {
  color: var(--ok);
}
.value.warn {
  color: var(--warn);
}
.queued {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--muted);
}
.ticket.empty h3 {
  margin: 0 0 6px;
}
.ticket.empty p {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--muted);
}
.ghost-btn {
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  font-size: 13px;
  cursor: pointer;
}
.work-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.restart {
  align-items: flex-start;
  margin-top: 10px;
  text-align: left;
}
.work-note {
  font-size: 12px;
  color: var(--muted);
}
.ghost-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.ghost-btn:hover {
  background: var(--sky-soft);
  border-color: var(--sky);
}
.mastery {
  list-style: none;
  margin: 0 0 8px;
  padding: 0;
  display: grid;
  gap: 6px;
  font-size: 13px;
}
.mastery li {
  display: grid;
  grid-template-columns: 64px 1fr 62px;
  align-items: center;
  gap: 10px;
}
.mastery .m-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}
.mastery .m-bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--sky-strong);
}
.mastery .m-value {
  text-align: right;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.m-note {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.mastery .closed {
  color: var(--faint);
}
.mastery .closed .m-value {
  font-weight: 400;
  font-size: 11.5px;
}
h2 .smart {
  float: right;
  font-size: 13px;
  font-weight: 700;
  color: var(--sky-strong);
}
.relations {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.relations li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  font-size: 17px;
}
.avatar.angel {
  background: var(--angel-soft);
}
.avatar.devil {
  background: var(--devil-soft);
}
.rel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rel-top {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}
.mood {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.bar {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  transition: width 0.4s ease;
}
.bar .angel {
  background: var(--angel);
}
.bar .devil {
  background: var(--devil);
}
.notice p {
  margin: 6px 0;
  font-size: 13px;
  line-height: 1.6;
}
</style>
