<script setup lang="ts">
import BossAvatar from './BossAvatar.vue'
import { computed, watch } from 'vue'
import { bosses } from '../data/messages'
import { hellSprite } from '../game/hellArt'
import { blackLead } from '../data/looks'
import { visitById } from '../data/visits'
import { store } from '../game/store'
import { chooseVisit, closeVisit, visitLines } from '../game/visits'
import { stopReading, voiceLine } from '../game/voice'

const def = computed(() => (store.visit ? visitById[store.visit.id] : undefined))
const boss = computed(() => (def.value ? bosses[def.value.boss] : undefined))
const lines = computed(() => visitLines())
/** On the 블랙기업 path the 팀장 at the desk is 한백야, not 한결. */
const lead = computed(() => (def.value?.boss === 'angel' ? blackLead() : null))
const answered = computed(() => store.visit?.reply != null)
const atPc = computed(() => store.view === 'computer')

// Each new line is spoken as it appears; leaving the visit stops any reading.
watch(
  () => lines.value.length,
  (n, before) => {
    if (!def.value) return stopReading()
    const l = lines.value[n - 1]
    if (n > (before ?? 0) && l) voiceLine(l.from, l.text)
  },
  { immediate: true },
)

// Keys typed at the PC when a boss turns up must not run in the terminal behind them; once they
// leave, typing goes on where it was.
let typingAt: HTMLElement | null = null
watch(
  () => !!def.value,
  (here) => {
    if (here) {
      typingAt = document.activeElement instanceof HTMLElement ? document.activeElement : null
      typingAt?.blur()
    } else if (typingAt?.isConnected) {
      typingAt.focus()
      typingAt = null
    }
  },
)
</script>

<template>
  <Transition name="visit">
    <div v-if="def && boss" class="visit" :class="[def.boss, { pc: atPc }]">
      <!-- The boss, standing next to the desk -->
      <div class="figure" aria-hidden="true">
        <img
          v-if="hellSprite(def.boss)"
          class="hell-sprite"
          :src="hellSprite(def.boss, def.boss === 'devil' ? 'angry' : 'neutral')"
          alt=""
        />
        <svg v-else viewBox="0 0 160 300">
          <g v-if="def.boss === 'devil' || lead">
            <path d="M52 52 L44 18 L66 40 Z" fill="var(--devil)" />
            <path d="M108 52 L116 18 L94 40 Z" fill="var(--devil)" />
          </g>
          <ellipse v-else cx="80" cy="18" rx="30" ry="7" fill="none" stroke="var(--angel)" stroke-width="5" />
          <circle cx="80" cy="66" r="38" fill="#f1c9a5" />
          <path d="M42 62 Q44 26 80 26 Q116 26 118 62 Q104 44 80 44 Q56 44 42 62 Z" fill="#121417" />
          <template v-if="def.boss === 'devil'">
            <path d="M60 60 L74 66" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <path d="M100 60 L86 66" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <circle cx="67" cy="72" r="4" fill="#121417" />
            <circle cx="93" cy="72" r="4" fill="#121417" />
            <path d="M68 90 Q80 84 92 90" fill="none" stroke="#121417" stroke-width="4" stroke-linecap="round" />
          </template>
          <!-- 한백야 팀장 (블랙기업): no halo, tired eyes, a flat mouth -->
          <template v-else-if="lead">
            <path d="M58 60 L74 62 M102 60 L86 62" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <path d="M61 72 L73 72 M87 72 L99 72" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <path d="M69 91 L91 91" stroke="#121417" stroke-width="4" stroke-linecap="round" />
          </template>
          <template v-else>
            <path d="M61 72 Q67 66 73 72" fill="none" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <path d="M87 72 Q93 66 99 72" fill="none" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <path d="M66 86 Q80 98 94 86" fill="none" stroke="#121417" stroke-width="4" stroke-linecap="round" />
            <circle cx="58" cy="84" r="5" fill="#f3a9a0" opacity="0.6" />
            <circle cx="102" cy="84" r="5" fill="#f3a9a0" opacity="0.6" />
          </template>
          <rect x="70" y="102" width="20" height="14" fill="#f1c9a5" />
          <path
            d="M30 300 L34 150 Q38 116 80 112 Q122 116 126 150 L130 300 Z"
            :fill="def.boss === 'devil' ? '#121417' : (lead?.outfitColor ?? '#7fbde6')"
          />
          <path d="M70 114 L80 140 L90 114 Z" fill="#fff" />
          <path v-if="def.boss === 'devil'" d="M77 120 L83 120 L86 170 L80 178 L74 170 Z" fill="var(--devil)" />
          <rect x="56" y="156" width="20" height="26" rx="3" fill="#fff" opacity="0.9" />
        </svg>
      </div>

      <section class="card" role="dialog" :aria-label="`${boss.name} ${boss.title}`">
        <p v-if="atPc" class="kicker">뒤에서 인기척이…</p>
        <header>
          <span class="avatar"><BossAvatar :boss="def.boss" size="100%" /></span>
          <div>
            <strong>{{ boss.name }} {{ boss.title }}</strong>
            <span class="sub">자리로 찾아왔다</span>
          </div>
        </header>

        <ul class="lines">
          <li v-for="(l, i) in lines" :key="i" :class="l.from">
            <span v-if="l.from !== def.boss" class="who"><BossAvatar :boss="l.from" /> {{ bosses[l.from].name }}</span>
            {{ l.text }}
          </li>
        </ul>

        <div v-if="!answered" class="choices">
          <button v-for="(c, i) in def.choices" :key="i" @click="chooseVisit(i)">{{ c.text }}</button>
        </div>
        <div v-else class="choices">
          <p class="picked">나: {{ def.choices[store.visit!.choice!]?.text }}</p>
          <button class="primary" @click="closeVisit">확인</button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.visit {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 8px;
  padding: 0 24px 48px;
  background: rgba(14, 18, 23, 0.45);
}
.figure {
  width: 200px;
  flex: none;
  align-self: flex-end;
  margin-bottom: -48px;
}
.figure:has(.hell-sprite) {
  width: 300px;
}
.hell-sprite,
.figure svg {
  display: block;
  width: 100%;
}
.pc .figure {
  width: 150px;
  opacity: 0.95;
}
.card {
  width: min(440px, 100%);
  margin-bottom: 60px;
  padding: 18px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow:
    var(--shadow),
    0 20px 50px rgba(14, 18, 23, 0.25);
}
.kicker {
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--muted);
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 22px;
}
.devil .avatar {
  background: var(--devil-soft);
}
.angel .avatar {
  background: var(--angel-soft);
}
header div {
  display: flex;
  flex-direction: column;
}
.sub {
  font-size: 12px;
  color: var(--muted);
}
.lines {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
}
.lines li {
  align-self: flex-start;
  max-width: 92%;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--surface-2);
  line-height: 1.45;
}
.lines li.angel {
  background: var(--angel-soft);
}
.lines li.devil {
  background: var(--devil-soft);
}
.who {
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}
.choices {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.choices button {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.choices button:hover {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.choices button.primary {
  align-self: flex-end;
  padding: 8px 18px;
  border: 0;
  background: var(--accent);
  color: #fff;
  text-align: center;
}
.picked {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.visit-enter-active,
.visit-leave-active {
  transition: opacity 0.25s;
}
.visit-enter-active .figure {
  transition: transform 0.4s ease-out;
}
.visit-enter-from {
  opacity: 0;
}
.visit-enter-from .figure {
  transform: translateX(-60px);
}
.visit-leave-to {
  opacity: 0;
}
</style>
