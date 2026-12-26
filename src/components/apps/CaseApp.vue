<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { sideCaseById } from '../../data/side'
import { cast } from '../../data/blackCast'
import { staffById, staffLabel } from '../../data/staff'
import { chapterById } from '../../data/textbook'
import { accuse, answerSide, casesHere, clueNow, layClue, readyToName, sideCase, sideWorld } from '../../game/side'
import { store } from '../../game/store'
import { openChapter } from '../../game/textbook'
import { mainWorkspace } from '../../game/workspaces'
import { openApp } from '../../os/windows'
import RichText from '../RichText.vue'

/** 사건 수첩: the clues of the case in hand, one a day, then the cause. `case` does the same from the terminal. */
const answer = ref('')
const wrong = ref(false)
const hint = ref(false)
const picked = ref<number | null>(null)
const no = ref('')
const busy = ref(false)
/** The case just closed here, to read what happened. */
const justClosed = ref('')

const found = computed(() => sideWorld.value?.clues.slice(0, store.side.solved) ?? [])
const ahead = computed(() => {
  const all = sideWorld.value?.clues.length ?? 0
  return Math.max(0, all - store.side.solved - (clueNow.value ? 1 : 0))
})
const closed = computed(() =>
  store.side.closed
    .map((c) => ({ ...c, def: sideCaseById[c.id]! }))
    .filter((c) => casesHere().includes(c.def))
    .reverse(),
)

watch(
  () => [store.side.id, store.side.solved],
  () => {
    answer.value = ''
    wrong.value = hint.value = false
    picked.value = null
    no.value = ''
    if (store.side.id) justClosed.value = ''
  },
)
onMounted(() => void layClue(mainWorkspace))

async function send() {
  if (busy.value || !answer.value.trim()) return
  busy.value = true
  wrong.value = !(await answerSide(mainWorkspace, answer.value))
  busy.value = false
}
async function toTerminal() {
  if (!clueNow.value) return
  await layClue(mainWorkspace)
  store.cwd = clueNow.value.dir
  openApp('terminal')
}
async function name() {
  const at = picked.value
  if (at === null || busy.value) return
  const id = store.side.id
  const why = sideWorld.value?.suspects[at]?.no ?? ''
  busy.value = true
  if (await accuse(mainWorkspace, at)) justClosed.value = id
  else {
    no.value = why
    picked.value = null
  }
  busy.value = false
}
</script>

<template>
  <div class="book" :class="{ hell: cast.black }">
    <template v-if="sideCase">
      <header>
        <p class="kicker">쫓는 중 · {{ staffLabel(sideCase.from) }}</p>
        <h1>{{ sideCase.title }}</h1>
        <p class="intro">{{ sideCase.intro }}</p>
      </header>

      <ol class="trail">
        <li v-for="(c, i) in found" :key="i" class="got">
          <span class="no">{{ i + 1 }}</span>
          <div>
            <h2>{{ c.title }}</h2>
            <p>{{ c.found }}</p>
          </div>
        </li>
        <li v-if="clueNow" class="now">
          <span class="no">{{ clueNow.at + 1 }}</span>
          <div>
            <h2>{{ clueNow.clue.title }}</h2>
            <p class="quote">{{ staffById[sideCase.from].name }}: {{ clueNow.clue.say }}</p>
            <p>{{ clueNow.clue.text }}</p>
            <p class="where">
              <code>cd ~/case/clue-{{ clueNow.at + 1 }}</code>
              <button class="link" @click="toTerminal">터미널에서 열기</button>
              <button v-if="chapterById[clueNow.clue.chapter]" class="link" @click="openChapter(clueNow.clue.chapter)">
                위키: {{ chapterById[clueNow.clue.chapter]!.title }}
              </button>
            </p>
            <form @submit.prevent="send">
              <input
                v-model="answer"
                :placeholder="clueNow.clue.ask"
                aria-label="단서의 답"
                autocomplete="off"
                spellcheck="false"
                @input="wrong = false"
              />
              <button class="main" :disabled="busy || !answer.trim()">적기</button>
              <button v-if="!hint" type="button" class="link" @click="hint = true">힌트</button>
            </form>
            <p v-if="hint" class="hint"><RichText :text="clueNow.clue.hint" /></p>
            <p v-if="wrong" class="miss" role="status">아직 아니에요. 다시 살펴봐요.</p>
          </div>
        </li>
        <li v-for="i in ahead" :key="`a${i}`" class="later">
          <span class="no">{{ store.side.solved + (clueNow ? 1 : 0) + i }}</span>
          <p>{{ i === 1 && !clueNow ? '내일 아침에 와요' : '아직 몰라요' }}</p>
        </li>
      </ol>

      <section v-if="readyToName" class="name">
        <h2>원인은 무엇일까요?</h2>
        <label
          v-for="(s, i) in sideWorld!.suspects"
          :key="i"
          :class="{ on: picked === i, out: store.side.wrong.includes(i) }"
        >
          <input v-model="picked" type="radio" name="cause" :value="i" :disabled="store.side.wrong.includes(i)" />
          <span
            >{{ s.label }}<small v-if="store.side.wrong.includes(i)">{{ s.no }}</small></span
          >
        </label>
        <div class="row">
          <button class="main" :disabled="picked === null || busy" @click="name">이것이 원인이에요</button>
          <p v-if="no" class="miss" role="status">아니에요. 단서를 다시 읽어 봐요.</p>
        </div>
      </section>
    </template>

    <template v-else>
      <header v-if="justClosed" class="solved">
        <p class="kicker">해결했어요</p>
        <h1>{{ sideCaseById[justClosed]!.title }}</h1>
        <p class="intro">{{ sideCaseById[justClosed]!.truth }}</p>
        <p class="habit"><b>앞으로 지킬 것</b> {{ sideCaseById[justClosed]!.habit }}</p>
      </header>
      <header v-else>
        <h1>지금 쫓는 사건이 없어요</h1>
        <p class="intro">
          {{
            closed.length === casesHere().length
              ? '사건을 모두 해결했어요.'
              : '주니어가 되고 DB 를 쓸 수 있으면 동료들이 이상한 일을 들고 와요. 하루에 단서 하나씩, 미뤄도 사라지지 않아요.'
          }}
        </p>
      </header>
      <section v-if="closed.length" class="shelf">
        <h2>해결한 사건 {{ closed.length }}/{{ casesHere().length }}</h2>
        <details v-for="c in closed" :key="c.id">
          <summary>
            {{ c.def.title }} <small>Day {{ c.day }}{{ c.clean ? ' · 한 번에 맞힘' : '' }}</small>
          </summary>
          <p>{{ c.def.truth }}</p>
          <p class="habit"><b>앞으로 지킬 것</b> {{ c.def.habit }}</p>
        </details>
      </section>
    </template>
    <footer>터미널에서는 <code>case</code>, <code>case answer 답</code></footer>
  </div>
</template>

<style scoped>
.book {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  line-height: 1.6;
}
header {
  padding: 20px 24px 18px;
  background: #121417;
  color: #fff;
}
.kicker {
  margin: 0 0 2px;
  color: #8fcdf0;
  font-size: 12px;
  font-weight: 700;
}
h1 {
  margin: 0;
  font-size: 22px;
  line-height: 1.3;
}
h2 {
  margin: 0;
  font-size: 15px;
}
.intro {
  max-width: 60ch;
  margin: 6px 0 0;
  color: #c9d1d9;
}
header .habit {
  max-width: 60ch;
  margin: 12px 0 0;
}
header .habit b {
  color: #8fcdf0;
}
.hell header {
  background: var(--hell-night);
}
.hell .intro {
  color: var(--hell-dim);
}
.hell .kicker,
.hell header .habit b {
  color: #ff8296;
}
.hell .got .no {
  border-color: var(--hell);
  background: var(--hell);
}
.hell .trail .got:not(:last-child)::before {
  background: var(--hell);
}
.hell .name label.on {
  border-color: var(--hell);
  background: color-mix(in srgb, var(--hell) 10%, var(--surface));
}
.trail {
  margin: 0;
  padding: 18px 24px 4px;
  list-style: none;
}
.trail li {
  position: relative;
  display: flex;
  gap: 14px;
  padding-bottom: 18px;
}
/* The thread that ties the clues together. */
.trail li:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 26px;
  bottom: 0;
  left: 12px;
  width: 2px;
  background: var(--line);
}
.trail .got:not(:last-child)::before {
  background: var(--sky-strong);
}
.no {
  display: grid;
  flex: none;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 2px solid var(--line);
  border-radius: 50%;
  background: var(--surface);
  font-size: 13px;
  font-weight: 800;
}
.got .no {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
  color: #fff;
}
.now .no {
  border-color: var(--text);
}
.trail li > div {
  flex: 1;
  min-width: 0;
}
.trail p {
  max-width: 62ch;
  margin: 3px 0 0;
}
.later,
.quote,
.where,
footer {
  color: var(--muted);
}
.where {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: center;
}
code {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--surface-2);
  color: var(--text);
  font-family: var(--mono);
  font-size: 12.5px;
}
form,
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 10px;
}
form input {
  flex: 0 1 240px;
  min-width: 0;
  padding: 8px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: inherit;
  font: inherit;
}
.main {
  padding: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: #121417;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.main:disabled {
  opacity: 0.4;
  cursor: default;
}
.link {
  padding: 4px 2px;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
:is(.main, .link, form input, summary):focus-visible,
label:focus-within {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.miss {
  font-weight: 700;
}
.row .miss {
  margin: 0;
}
.name,
.shelf {
  padding: 4px 24px 18px;
}
.shelf {
  padding-top: 18px;
}
.name label {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
}
.name label.on {
  border-color: var(--sky-strong);
  background: var(--sky);
}
.name label.out {
  color: var(--muted);
  cursor: default;
}
.name input {
  margin: 5px 0 0;
  accent-color: #121417;
}
.name small {
  display: block;
  font-size: 13px;
}
details {
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
summary {
  font-weight: 700;
  cursor: pointer;
}
summary small {
  margin-left: 6px;
  color: var(--muted);
  font-weight: 400;
}
details p {
  max-width: 62ch;
  margin: 6px 0 0;
}
footer {
  margin-top: auto;
  padding: 10px 24px;
  border-top: 1px solid var(--line);
  font-size: 12px;
}
</style>
