<script setup lang="ts">
import { computed } from 'vue'
import { activeIncident } from '../../game/incidents'
import { workEnd } from '../../game/black'
import { dailyToday } from '../../game/daily'
import { onPath } from '../../game/path'
import { lunchOpen } from '../../game/breaks'
import { store } from '../../game/store'
import { currentMission, hasOpenWork } from '../../game/work'
import { openApp } from '../../os/windows'
import RichText from '../RichText.vue'

/**
 * 지금 할 일 on the desktop, behind the windows: the steps of the work in hand, so the player need not
 * bring the portal in front of the terminal to see what comes next. An emergency takes its place.
 */
const emit = defineEmits<{ leave: [] }>()
const todo = computed(() => {
  const incident = activeIncident.value
  if (incident && store.incident) return { mission: incident.mission, done: store.incident.done, urgent: true }
  if (currentMission.value && hasOpenWork())
    return { mission: currentMission.value, done: store.work.done, urgent: false }
  return null
})
/** Everything handed out is done (or nothing was), and the player is still at the office: the day can end. */
const finished = computed(() => !todo.value && !store.home.at && !onPath('founder'))
const late = computed(() => store.clock >= workEnd())
/** Lunch is at the desk scene, not on the PC: said here, or the hour passes unnoticed. */
const lunch = computed(() => (void store.clock, !store.home.at && !store.incident && !onPath('founder') && lunchOpen()))
const dailyLeft = computed(() => dailyToday.value.filter((i) => !i.done).length)
const next = computed(() => todo.value?.mission.steps.findIndex((_, i) => !todo.value!.done[i]) ?? -1)
</script>

<template>
  <div class="side">
    <button v-if="todo" class="todo" title="포털에서 자세히 보기" @click="openApp('portal')">
      <span class="head">{{ todo.urgent ? '긴급 상황' : '지금 할 일' }}</span>
      <strong>{{ todo.mission.title }}</strong>
      <span
        v-for="(step, i) in todo.mission.steps"
        :key="step.id"
        :class="['step', { done: todo.done[i], next: i === next }]"
      >
        <span class="check" aria-hidden="true">{{ todo.done[i] ? '✓' : '' }}</span>
        <span><RichText :text="step.label" /></span>
      </span>
    </button>
    <div v-else-if="finished" class="todo">
      <span class="head">지금 할 일</span>
      <strong>{{ store.work.current ? '맡은 업무를 다 했어요' : '오늘은 배정된 업무가 없어요' }}</strong>
      <span class="rest">{{
        late ? '퇴근 시간이 지났어요.' : '남은 시간은 위키를 읽거나 기록실에서 복습해도 돼요.'
      }}</span>
      <button v-if="dailyLeft && !late" class="daily-link" @click="openApp('portal')">
        포털에 오늘의 미션이 {{ dailyLeft }}개 남았어요
      </button>
      <button class="leave" @click="emit('leave')">퇴근하기</button>
    </div>
    <button v-if="lunch" class="todo lunch" @click="store.view = 'office'">
      <strong>점심시간이에요</strong>
      <span class="rest">오후 1시까지예요. 자리로 나가면 점심을 먹으러 갈 수 있어요.</span>
    </button>
  </div>
</template>

<style scoped>
.side {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 232px;
  max-height: calc(100% - 32px);
}
.lunch {
  flex: none;
}
.todo {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  overflow: hidden;
  padding: 14px;
  border: 1px solid rgba(17, 20, 24, 0.08);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text);
  font-size: 12px;
  line-height: 1.45;
  text-align: left;
}
button.todo {
  cursor: pointer;
}
.rest {
  color: var(--muted);
}
.leave {
  align-self: flex-start;
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.head {
  color: var(--muted);
  font-weight: 600;
}
strong {
  font-size: 13px;
}
.step {
  display: flex;
  gap: 8px;
  color: var(--muted);
}
.step.next {
  color: var(--text);
  font-weight: 600;
}
.check {
  flex: none;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--line);
  border-radius: 50%;
  font-size: 10px;
}
.next .check {
  border: 2px solid var(--sky-strong);
}
.done .check {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.daily-link {
  padding: 0;
  border: 0;
  background: none;
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
</style>
