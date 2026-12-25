<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import BossAvatar from './BossAvatar.vue'
import { computed, ref } from 'vue'
import { bosses } from '../data/messages'
import type { BossId } from '../data/messages'
import { missions } from '../missions'
import { clockOut, rankName, sleep } from '../game/career'
import {
  addMinutes,
  completeNextStep,
  completeWork,
  forceAssign,
  jumpToDay,
  markAllRead,
  addCash,
  offerPrompt,
  runPayday,
  setAffinity,
  setCondition,
  forceCase,
  forceTeach,
  forceFork,
  forceFriend,
  forceGolden,
  forceIncident,
  failIncident,
  makeReviewDue,
  startPromotionNow,
  startContestNow,
  nextBondLevel,
} from '../game/debug'
import { contest, finishContest, nextContestDay } from '../game/contest'
import { capstone, forceCapstone, nextRound, roundOn } from '../game/capstone'
import { startInterview } from '../game/promotion'
import { startExam } from '../game/review'
import { incidents } from '../data/incidents'
import { won } from '../game/wallet'
import { allPrompts } from '../game/replies'
import { visits } from '../data/visits'
import { startVisit } from '../game/visits'
import { activeSlot, exportSave, importSave, startNewGame, switchSlot } from '../game/save'
import { deleteSlot, slotSummaries } from '../game/slots'
import type { SlotId } from '../game/slots'
import { stamp, store } from '../game/store'
import { ticket } from '../game/work'
import { scenes } from '../data/scenes'
import { cutscenes } from '../data/cutscenes'
import { bondPeople } from '../data/cutscenes/bond'
import type { BondPerson } from '../data/cutscenes/bond'
import { roomName } from '../data/staff'
import { playScene, stage } from '../game/scene'
import { report } from '../game/accidents'
import { companyEvents } from '../data/calendar'
import { addFx, floatText, shakeScreen } from '../game/fx'
import { sfxNames } from '../audio/recipes'
import type { SfxName } from '../audio/recipes'
import { sfx, unlockAudio } from '../game/sound'
import { trackIds } from '../audio/music'
import { epicIds } from '../audio/epic'
import { music, playName } from '../game/music'
import type { PlayId } from '../game/music'

const open = ref(false)
const bossIds: BossId[] = ['angel', 'devil']
const promptIds = Object.keys(allPrompts)

const dayInput = ref(2)
const missionPick = ref(missions[0]?.id ?? '')
const promptPick = ref<Record<BossId, string>>({ angel: promptIds[0] ?? '', devil: promptIds[0] ?? '' })
const visitPick = ref(visits[0]?.id ?? '')
const incidentPick = ref(incidents[0]?.id ?? '')
const scenePick = ref(scenes[0]?.id ?? '')
const sceneNote = ref('')
const sfxPick = ref<SfxName>('message')
function playSfx() {
  unlockAudio()
  sfx(sfxPick.value)
}
const trackPick = ref<PlayId>('morning')
/** Play a track over whatever the game would play, for ten minutes or until reset. */
function playTrack() {
  unlockAudio()
  music.cue = { id: trackPick.value, until: Date.now() + 10 * 60_000 }
}

/** A big accident as if the player caused it (messenger, then the call to the office once it is quiet). */
function fakeAccident() {
  open.value = false
  report('db-wipe', 'members', `dev:${Date.now()}`)
}
/** Screen effects, one of each. */
function fxPreview(kind: 'stars' | 'float' | 'promotion' | 'shake') {
  open.value = false
  if (kind === 'stars')
    addFx({ kind: 'stars', count: 3, kicker: '업무 완료', title: '미세먼지 등급 기준 수정', note: '4단계 모두 완료' })
  else if (kind === 'float') {
    floatText('+30,000원', 'up')
    floatText('마도진 실장 호감도 −2', 'down')
  } else if (kind === 'promotion') addFx({ kind: 'promotion', from: '인턴', to: '주니어' })
  else shakeScreen()
}
/** The weekend screen, as if today were a Monday. */
function openWeekend() {
  open.value = false
  store.calendar.weekend = { day: Math.max(6, store.career.day), picks: [] }
}
/** The next company event not held yet, played now. */
function nextEvent() {
  const ev = companyEvents.find((e) => !store.calendar.events[e.id])
  if (!ev) return
  open.value = false
  store.calendar.events[ev.id] = store.career.day
  store.discipline.queue.push({ type: 'event', id: ev.id })
}
const bondPick = ref<BondPerson>('angel')
const bondNote = ref('')
/** The next 인연 level for someone, the real way (their scene goes into the queue). */
function raiseBond() {
  const level = nextBondLevel(bondPick.value)
  bondNote.value = level ? `${roomName(bondPick.value)} → ${level} (장면은 조용할 때)` : '이미 100 이에요.'
  if (level) open.value = false
}
const cutPick = ref(cutscenes[0]?.id ?? '')
/** A cutscene through the queue, as the game sends them (it plays when things are quiet, then stays in the album). */
function queueCut() {
  if (!cutPick.value) return
  open.value = false
  store.discipline.queue.push({ type: 'cut', id: cutPick.value })
}
/** The 팀장's praise, as after an emergency fixed fast. */
function fakePraise() {
  open.value = false
  store.discipline.queue.push({ type: 'praise', work: '회원 DB 복구', minutes: 12 })
}

/** Play a scene with the panel closed, then show which choices were taken. */
async function previewScene() {
  const def = scenes.find((s) => s.id === scenePick.value)
  if (!def) return
  open.value = false
  const r = await playScene(def)
  sceneNote.value = `${r.id}: ${r.picked.join(', ') || '선택 없음'}${r.skipped ? ' (건너뜀)' : ''}`
}
const saveText = ref('')
const saveNote = ref('')
const slots = ref(slotSummaries())

const stepText = computed(() => {
  const t = ticket.value
  if (!t) return '없음'
  return `${t.steps.filter((s) => s.done).length}/${t.steps.length}${t.completed ? ' 완료' : ''}`
})

async function doExport() {
  saveText.value = exportSave()
  try {
    await navigator.clipboard.writeText(saveText.value)
    saveNote.value = '클립보드에 복사했어요.'
  } catch {
    saveNote.value = '아래 칸의 내용을 복사하세요.'
  }
}

function doImport() {
  saveNote.value = importSave(saveText.value) ?? '불러오는 중…'
}

function doNewGame() {
  if (confirm('세이브와 디스크를 지우고 처음부터 시작할까요?')) startNewGame()
}

async function doDeleteSlot(slot: SlotId) {
  if (!confirm(`${slot}번 슬롯을 지울까요?`)) return
  const all = await deleteSlot(slot)
  slots.value = slotSummaries()
  saveNote.value = all ? `${slot}번 슬롯을 지웠어요.` : `${slot}번 슬롯을 연 다른 탭을 닫아야 디스크까지 지워져요.`
}
</script>

<template>
  <div class="dev">
    <button class="fab" :class="{ on: open }" title="개발자 패널" @click="open = !open">
      <GameIcon name="wrench" />
    </button>

    <section v-if="open" class="panel">
      <header>
        <strong>개발자 패널</strong>
        <span class="state">Day {{ store.career.day }} · {{ stamp() }} · {{ rankName }}</span>
      </header>

      <div class="group">
        <p class="label">날짜 · 시간</p>
        <div class="row">
          <button v-if="!store.home.at" @click="clockOut()">퇴근 → 집</button>
          <button v-else @click="sleep()">잠자기 → 다음 날</button>
          <button @click="addMinutes(10)">+10분</button>
          <button @click="addMinutes(60)">+1시간</button>
        </div>
        <div class="row">
          <input v-model.number="dayInput" type="number" min="1" class="num" />
          <button @click="jumpToDay(dayInput)">이 날 아침으로</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          업무 <span class="muted">{{ ticket?.title ?? '없음' }} · {{ stepText }}</span>
          <span v-if="store.work.queue.length" class="muted"> · 대기 {{ store.work.queue.length }}</span>
        </p>
        <div class="row">
          <button :disabled="!ticket || ticket.completed" @click="completeNextStep">다음 단계 완료</button>
          <button :disabled="!ticket || ticket.completed" @click="completeWork">업무 완료</button>
        </div>
        <div class="row">
          <select v-model="missionPick">
            <option v-for="m in missions" :key="m.id" :value="m.id">{{ m.title }}</option>
          </select>
          <button @click="forceAssign(missionPick)">배정</button>
        </div>
      </div>

      <div class="group">
        <p class="label">상사</p>
        <div v-for="id in bossIds" :key="id" class="boss">
          <div class="row">
            <span class="who"><BossAvatar :boss="id" /> {{ bosses[id].name }}</span>
            <input
              type="range"
              min="0"
              max="100"
              :value="store.affinity[id]"
              @input="setAffinity(id, Number(($event.target as HTMLInputElement).value))"
            />
            <span class="val">{{ store.affinity[id] }}</span>
          </div>
          <div class="row">
            <select v-model="promptPick[id]">
              <option v-for="p in promptIds" :key="p" :value="p">{{ p }}</option>
            </select>
            <button @click="offerPrompt(id, promptPick[id])">선택지 띄우기</button>
          </div>
        </div>
        <div class="row">
          <select v-model="visitPick">
            <option v-for="v in visits" :key="v.id" :value="v.id">{{ bosses[v.boss].name }} · {{ v.id }}</option>
          </select>
          <button :disabled="!!store.visit" @click="startVisit(visitPick, true)">방문 발생</button>
        </div>
        <div class="row">
          <select v-model="scenePick">
            <option v-for="s in scenes" :key="s.id" :value="s.id">{{ s.title }}</option>
          </select>
          <button :disabled="!!stage.scene" @click="previewScene">연출 재생</button>
        </div>
        <p v-if="sceneNote" class="muted">{{ sceneNote }}</p>
        <div class="row">
          <select v-model="cutPick">
            <option v-for="c in cutscenes" :key="c.id" :value="c.id">{{ c.title }} · {{ c.id }}</option>
          </select>
          <button :disabled="!!stage.scene" @click="queueCut">컷신 큐에 넣기</button>
        </div>
        <div class="row">
          <select v-model="bondPick">
            <option v-for="p in bondPeople" :key="p" :value="p">{{ roomName(p) }}</option>
          </select>
          <button :disabled="!!stage.scene" @click="raiseBond">다음 인연 단계</button>
          <span v-if="bondNote" class="muted">{{ bondNote }}</span>
        </div>
        <div class="row">
          <button :disabled="!!stage.scene" @click="fakeAccident">큰 사고 일으키기</button>
          <button :disabled="!!stage.scene" @click="fakePraise">칭찬 받기</button>
          <button :disabled="!!store.calendar.weekend" @click="openWeekend">주말 보내기</button>
          <button :disabled="!!stage.scene" @click="nextEvent">다음 회사 행사</button>
          <span class="muted"
            >시말서 {{ store.discipline.letters.length }}장 · 꾸중 {{ store.discipline.scolds }}번</span
          >
        </div>
        <div class="row">
          <button @click="fxPreview('stars')">완료 효과</button>
          <button @click="fxPreview('float')">숫자</button>
          <button @click="fxPreview('promotion')">진급 카드</button>
          <button @click="fxPreview('shake')">흔들림</button>
        </div>
        <div class="row">
          <select v-model="sfxPick" aria-label="효과음">
            <option v-for="n in sfxNames" :key="n" :value="n">{{ n }}</option>
          </select>
          <button @click="playSfx">효과음 듣기</button>
        </div>
        <div class="row">
          <select v-model="trackPick" aria-label="브금">
            <option v-for="t in [...epicIds, ...trackIds]" :key="t" :value="t">{{ playName(t) }}</option>
          </select>
          <button @click="playTrack">브금 틀기</button>
          <button :disabled="!music.cue" @click="music.cue = null">원래대로</button>
        </div>
        <p class="muted">지금 브금: {{ music.track ? playName(music.track) : '없음' }}</p>
        <div class="row">
          <button @click="markAllRead">메시지 모두 읽음</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          긴급 이벤트
          <span class="muted">{{
            store.incident
              ? `진행 중 · 마감 ${Math.floor(store.incident.deadline / 60)}:${String(store.incident.deadline % 60).padStart(2, '0')}`
              : '없음'
          }}</span>
        </p>
        <div class="row">
          <select v-model="incidentPick">
            <option v-for="i in incidents" :key="i.id" :value="i.id">
              {{ i.id }}{{ store.incidentLog[i.id] ? ` (${store.incidentLog[i.id]})` : '' }}
            </option>
          </select>
          <button :disabled="!!store.incident" @click="forceIncident(incidentPick)">발생</button>
          <button :disabled="!store.incident" @click="failIncident()">시간 초과</button>
          <button :disabled="!!store.incident" @click="forceGolden()">골든 타임</button>
          <button :disabled="!!store.incident" @click="forceFork()">갈림길</button>
          <button :disabled="!!store.incident" @click="forceFriend()">대결 · 이어달리기</button>
          <button :disabled="!!store.side.id" @click="forceCase()">사건 수첩</button>
          <button :disabled="!!store.teach.id" @click="forceTeach()">멘토링</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          연봉 평가
          <span class="muted"
            >{{ store.review.due ? '오늘 평가일' : '평가일 아님' }} · 지난 평가
            {{ store.review.history.length }}회</span
          >
        </p>
        <div class="row">
          <button :disabled="store.review.due" @click="makeReviewDue">오늘을 평가일로</button>
          <button :disabled="!store.review.due || store.examOpen" @click="startExam">시험 바로 시작</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          진급 심사
          <span class="muted"
            >{{
              store.promotion.stage === 'task'
                ? '과제 중'
                : store.promotion.stage === 'interview'
                  ? '면접 대기'
                  : '없음'
            }}
            · 재도전 Day {{ store.promotion.nextTryDay }}</span
          >
        </p>
        <div class="row">
          <button :disabled="!!store.promotion.stage" @click="startPromotionNow">심사 바로 시작</button>
          <button :disabled="store.promotion.stage !== 'interview' || store.examOpen" @click="startInterview">
            면접 시작
          </button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          사내 코딩 대회
          <span class="muted"
            >다음 Day {{ nextContestDay(store.career.day) }} · 참가 {{ store.contest.history.length }}회</span
          >
        </p>
        <div class="row">
          <button :disabled="contest.phase !== 'idle' || store.examOpen" @click="startContestNow">
            대회 바로 시작
          </button>
          <button :disabled="contest.phase !== 'coding'" @click="finishContest">지금 제출 마감</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          캡스톤 대회
          <span class="muted"
            >{{
              roundOn(store.career.day) !== null
                ? `Day ${roundOn(store.career.day)} 회차 진행 중`
                : `다음 Day ${nextRound(store.career.day)}`
            }}
            · 제출 {{ store.capstone.history.length }}회</span
          >
        </p>
        <div class="row">
          <button :disabled="capstone.phase !== 'idle' || roundOn(store.career.day) !== null" @click="forceCapstone">
            오늘부터 대회 열기
          </button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          컨디션 · 돈 <span class="muted">{{ won(store.wallet.cash) }} · 커피 {{ store.condition.coffeeToday }}잔</span>
        </p>
        <div class="row">
          <span class="who"><GameIcon name="bolt" /> 컨디션</span>
          <input
            type="range"
            min="0"
            max="100"
            :value="store.condition.value"
            @input="setCondition(Number(($event.target as HTMLInputElement).value))"
          />
          <span class="val">{{ store.condition.value }}</span>
        </div>
        <div class="row">
          <button @click="addCash(100_000)">+10만 원</button>
          <button @click="runPayday()">지금 급여 지급</button>
        </div>
      </div>

      <div class="group">
        <p class="label">
          세이브 슬롯 <span class="muted">지금 {{ activeSlot }}번</span>
        </p>
        <div v-for="s in slots" :key="s.slot" class="row">
          <span class="who">
            {{ s.slot }}번 ·
            {{ s.empty ? '비어 있음' : `${s.name ?? '이름 없음'} · ${s.rank} · Day ${s.day}` }}
          </span>
          <button :disabled="s.slot === activeSlot" @click="switchSlot(s.slot)">이 슬롯으로</button>
          <button class="danger" :disabled="s.slot === activeSlot || s.empty" @click="doDeleteSlot(s.slot)">
            지우기
          </button>
        </div>
        <p class="label">세이브</p>
        <div class="row">
          <button @click="doExport">내보내기</button>
          <button :disabled="!saveText.trim()" @click="doImport">가져오기</button>
          <button class="danger" @click="doNewGame">새 게임</button>
        </div>
        <textarea v-model="saveText" placeholder="세이브 JSON을 붙여넣고 가져오기" spellcheck="false" />
        <p v-if="saveNote" class="note">{{ saveNote }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dev {
  position: fixed;
  left: 12px;
  bottom: 64px;
  z-index: 100;
  font-size: 12px;
}
.fab {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: var(--shadow);
  font-size: 16px;
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.15s;
}
.fab:hover,
.fab.on {
  opacity: 1;
}
.panel {
  position: absolute;
  left: 0;
  bottom: 44px;
  width: 340px;
  max-height: min(640px, calc(100vh - 140px));
  overflow-y: auto;
  padding: 12px;
  border-radius: var(--radius);
  background: rgba(14, 18, 23, 0.94);
  color: #e8eef4;
  box-shadow: var(--shadow);
}
header {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 8px;
}
header strong {
  font-size: 13px;
}
.state,
.muted {
  color: #93a1af;
  font-weight: 400;
}
.group {
  padding: 10px 0;
  border-top: 1px solid #252d37;
}
.label {
  margin: 0 0 6px;
  font-weight: 700;
  color: var(--sky);
}
.row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.boss {
  margin-bottom: 4px;
}
.who {
  width: 64px;
  flex: none;
}
.val {
  width: 26px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
input[type='range'] {
  flex: 1;
}
button,
select,
input,
textarea {
  font: inherit;
  color: inherit;
}
button {
  padding: 5px 9px;
  border: 1px solid #2d3743;
  border-radius: 7px;
  background: #1a212a;
  cursor: pointer;
  white-space: nowrap;
}
button:hover:not(:disabled) {
  border-color: var(--sky-strong);
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button.danger {
  margin-left: auto;
  color: #e5776b;
}
select {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid #2d3743;
  border-radius: 7px;
  background: #1a212a;
}
.num {
  width: 64px;
  padding: 4px 6px;
  border: 1px solid #2d3743;
  border-radius: 7px;
  background: #1a212a;
}
textarea {
  width: 100%;
  height: 80px;
  padding: 6px;
  border: 1px solid #2d3743;
  border-radius: 7px;
  background: #0b0f13;
  font-family: var(--mono);
  font-size: 11px;
  resize: vertical;
  box-sizing: border-box;
}
.note {
  margin: 4px 0 0;
  color: #93a1af;
}
</style>
