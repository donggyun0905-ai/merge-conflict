<script setup lang="ts">
import { computed, ref } from 'vue'
import { departments, staff, staffById } from '../../data/staff'
import { cast } from '../../data/blackCast'
import type { DeptId, StaffId } from '../../data/staff'
import { rankName } from '../../game/career'
import PersonAvatar from '../PersonAvatar.vue'
import GameIcon from '../GameIcon.vue'
import { desktop, openApp } from '../../os/windows'
import { isCoworker } from '../../data/bond'
import { bondOf } from '../../game/bond'
import { moodOf } from '../../game/replies'
import { store } from '../../game/store'
import type { BossId } from '../../data/messages'

/** 호감도: the bosses' affinity, or a colleague's 동료 호감도. */
const likes = (id: StaffId) =>
  isCoworker(id) ? bondOf(id) : id === 'angel' || id === 'devil' ? store.affinity[id as BossId] : null

const pick = ref<DeptId | 'all'>('all')
const shown = computed(() =>
  departments
    .filter((d) => pick.value === 'all' || d.id === pick.value)
    .map((d) => ({ dept: d, people: staff.filter((s) => s.dept === d.id).map((s) => staffById[s.id]) }))
    .filter((g) => g.people.length),
)
function message(id: StaffId) {
  desktop.messengerRoom = id
  openApp('messenger')
}
const count = (id: DeptId) => staff.filter((s) => s.dept === id).length + (id === 'service' ? 1 : 0)
</script>

<template>
  <div class="directory">
    <aside class="depts">
      <p class="head">{{ cast.black ? '(주)다티부스 솔루션즈 조직도' : '(주)다티부스 조직도' }}</p>
      <button :class="{ on: pick === 'all' }" @click="pick = 'all'">
        전체 <small>{{ staff.length + 1 }}</small>
      </button>
      <button v-for="d in departments" :key="d.id" :class="{ on: pick === d.id }" @click="pick = d.id">
        <span class="dot" :style="{ background: d.color }" />{{ d.name }} <small>{{ count(d.id) }}</small>
      </button>
    </aside>

    <section class="list">
      <div v-for="g in shown" :key="g.dept.id" class="group">
        <h3><span class="dot" :style="{ background: g.dept.color }" />{{ g.dept.name }}</h3>
        <p class="desc">{{ g.dept.desc }}</p>
        <ul>
          <li v-for="p in g.people" :key="p.id" class="person">
            <PersonAvatar :id="p.id" size="44px" />
            <div class="info">
              <strong>{{ p.name }} {{ p.title }}</strong>
              <span v-if="likes(p.id) !== null" class="bond" :title="`호감도 ${likes(p.id)} / 100`">
                <span class="bar"><span :style="{ width: `${likes(p.id)}%` }" /></span>
                {{ moodOf(likes(p.id)!) }} {{ likes(p.id) }}
              </span>
              <p>{{ p.role }}</p>
              <p class="skills">
                <span v-for="s in p.skills" :key="s">{{ s }}</span>
              </p>
              <p class="ask"><b>이럴 때</b> {{ p.askFor }}</p>
              <button class="dm" @click="message(p.id)"><GameIcon name="chat" /> 메시지 보내기</button>
            </div>
          </li>
          <li v-if="g.dept.id === 'service'" class="person me">
            <span class="face" :style="{ background: 'var(--sky)', color: 'var(--accent)' }">나</span>
            <div class="info">
              <strong>나 · {{ rankName }} 개발자</strong>
              <p>맑은 출근길 레거시를 처음부터 만든 사람. 지금은 한결 팀장님 팀에서 일해요.</p>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.bond {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 8px;
  font-size: 11.5px;
  color: var(--muted);
  vertical-align: middle;
}
.bond .bar {
  width: 56px;
  height: 5px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bond .bar span {
  display: block;
  height: 100%;
  background: var(--sky-strong);
}
.directory {
  display: flex;
  height: 100%;
}
.depts {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  width: 200px;
  padding: 10px 8px;
  border-right: 1px solid var(--line);
  background: var(--surface-2);
  overflow-y: auto;
}
.head {
  margin: 4px 10px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.depts button {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.depts button.on {
  background: var(--sky-soft);
  font-weight: 700;
}
.depts small {
  margin-left: auto;
  color: var(--muted);
}
.dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.list {
  flex: 1;
  padding: 14px 20px;
  overflow-y: auto;
}
.group + .group {
  margin-top: 18px;
}
h3 {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0;
  font-size: 15px;
}
.desc {
  margin: 2px 0 10px;
  font-size: 12px;
  color: var(--muted);
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.person {
  display: flex;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}
.person.me {
  border-style: dashed;
  border-color: var(--sky-strong);
}
.face {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: #fff;
  font-size: 17px;
  font-weight: 700;
}
.info {
  min-width: 0;
}
.info strong {
  font-size: 14px;
}
.info p {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
.skills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.skills span {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--surface-2);
  font-size: 11px;
  color: var(--text);
}
.dm {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin-top: 8px;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dm:hover {
  background: var(--sky-soft);
  border-color: var(--sky);
}
.ask b {
  margin-right: 4px;
  color: var(--text);
}
</style>
