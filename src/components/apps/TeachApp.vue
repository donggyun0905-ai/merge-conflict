<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { cast } from '../../data/blackCast'
import { lessonById } from '../../data/teach'
import { chapterById } from '../../data/textbook'
import { openChapter } from '../../game/textbook'
import {
  aloneCount,
  cardsOf,
  checkFix,
  explain,
  fileOf,
  fixedText,
  growthName,
  judge,
  layLesson,
  lesson,
  lessonsHere,
  pointAt,
  pupil,
  showFix,
  toGrow,
  tryNow,
} from '../../game/teach'
import type { Told, Try } from '../../game/teach'
import { store } from '../../game/store'
import { mainWorkspace } from '../../game/workspaces'
import { openInEditor } from '../../game/store'
import { openApp } from '../../os/windows'
import PersonAvatar from '../PersonAvatar.vue'

/** 멘토링: the intern's code. Point at the line, put it right, say why; `teach` does the same from the terminal. */
const text = ref('')
const crossed = ref<number[]>([])
const hint = ref(false)
const says = ref('')
const picked = ref<number[]>([])
const busy = ref(false)
/** What just ended, kept on screen until the next thing. */
const told = ref<(Told & { title: string }) | null>(null)
const judged = ref<(Try & { right: boolean }) | null>(null)

const cards = computed(() => (lesson.value ? cardsOf(lesson.value) : []))
const stages = ['find', 'fix', 'why'] as const
const stageName = { find: '틀린 줄 짚기', fix: '고치기', why: '까닭 설명하기' }
const taught = computed(() =>
  Object.entries(store.teach.taught)
    .filter(([id]) => lessonsHere().includes(lessonById[id]!))
    .map(([id, t]) => ({ ...t, title: lessonById[id]!.title })),
)

async function read() {
  const l = lesson.value
  if (!l) return
  await layLesson(mainWorkspace)
  text.value = (await mainWorkspace.disk.readText(fileOf(l))).trimEnd()
}
onMounted(read)
watch(
  () => store.teach.id,
  (id) => {
    crossed.value = []
    picked.value = []
    hint.value = false
    says.value = ''
    if (id) {
      told.value = judged.value = null
      void read()
    }
  },
)
watch(
  () => store.teach.stage,
  () => {
    hint.value = false
    says.value = ''
    void read()
  },
)

function point(i: number) {
  if (pointAt(i)) return
  if (!crossed.value.includes(i)) crossed.value.push(i)
  says.value = '그 줄은 괜찮아요. 다시 읽어 봐요.'
}
async function save() {
  if (lesson.value) await mainWorkspace.disk.writeText(fileOf(lesson.value), `${text.value.trimEnd()}\n`)
}
async function check() {
  if (busy.value) return
  busy.value = true
  await save()
  const r = await checkFix(mainWorkspace)
  if (!r.ok) says.value = r.error || '돌려 보니 아직 원하는 대로 되지 않아요.'
  busy.value = false
}
async function inEditor() {
  if (!lesson.value) return
  await save()
  openInEditor(fileOf(lesson.value))
  openApp('editor')
}
function tell() {
  const title = lesson.value?.title ?? ''
  const r = explain(picked.value)
  if (r) told.value = { ...r, title }
}
function answer(good: boolean) {
  const t = tryNow.value
  if (t) judged.value = { ...t, right: judge(good) }
}
</script>

<template>
  <div class="teach" :class="{ hell: cast.black }">
    <header>
      <PersonAvatar id="seojun" :size="52" />
      <div>
        <h1>{{ cast.black ? '도하빈 사원' : '이서준 인턴' }}</h1>
        <p>
          {{ growthName }} · 혼자 해낸 것 {{ aloneCount }}개<template v-if="toGrow">
            · {{ toGrow }}개 더 해내면 {{ cast.black ? '뿔이 작아져요' : '자라요' }}</template
          >
        </p>
      </div>
      <ol v-if="lesson" class="stages">
        <li
          v-for="(s, i) in stages"
          :key="s"
          :class="{ on: s === store.teach.stage, past: i < stages.indexOf(store.teach.stage) }"
        >
          {{ stageName[s] }}
        </li>
      </ol>
    </header>

    <main v-if="lesson">
      <p class="bubble">{{ store.teach.stage === 'why' ? lesson.why : lesson.ask }}</p>

      <template v-if="store.teach.stage === 'find'">
        <h2>어느 줄이 틀렸을까요?</h2>
        <div class="code">
          <button
            v-for="(line, i) in lesson.code"
            :key="i"
            :class="{ fine: crossed.includes(i) }"
            :disabled="crossed.includes(i) || !line.trim()"
            @click="point(i)"
          >
            <span class="n">{{ i + 1 }}</span><code>{{ line || ' ' }}</code>
          </button>
        </div>
      </template>

      <template v-else-if="store.teach.stage === 'fix'">
        <h2>{{ lesson.bad + 1 }}번째 줄이에요. 파일을 고쳐 주세요</h2>
        <textarea
          v-model="text"
          :rows="Math.max(4, text.split('\n').length + 1)"
          spellcheck="false"
          :aria-label="lesson.file"
          @input="says = ''"
        />
        <pre v-if="store.teach.shown" class="model">{{ fixedText(lesson) }}</pre>
        <div class="row">
          <button class="main" :disabled="busy" @click="check">돌려 보기</button>
          <button class="link" @click="inEditor">코드 편집기로 열기</button>
          <button v-if="!store.teach.shown" class="link" @click="showFix">모범 답 보기</button>
        </div>
      </template>

      <template v-else>
        <h2>설명이 되는 문장을 모두 골라 주세요</h2>
        <label v-for="(c, i) in cards" :key="i" :class="{ on: picked.includes(i) }">
          <input v-model="picked" type="checkbox" :value="i" />
          <span>{{ c.text }}</span>
        </label>
        <div class="row">
          <button class="main" :disabled="!picked.length" @click="tell">이렇게 설명하기</button>
        </div>
      </template>

      <p v-if="says" class="miss" role="status">{{ says }}</p>
      <div v-if="store.teach.stage !== 'why'" class="row">
        <p v-if="hint" class="hint">{{ lesson.hint }}</p>
        <button v-else class="link" @click="hint = true">힌트</button>
        <button v-if="chapterById[lesson.chapter ?? '']" class="link" @click="openChapter(lesson.chapter!)">
          위키: {{ chapterById[lesson.chapter!]!.title }}
        </button>
      </div>
    </main>

    <main v-else-if="told">
      <h2>{{ told.title }}</h2>
      <p class="score">
        이해한 정도 <b>{{ told.score }}</b>
      </p>
      <div class="bar"><i :style="{ width: `${told.score}%` }" /></div>
      <p v-for="b in told.back" :key="b" class="bubble">{{ b }}</p>
      <template v-if="told.left.length">
        <h3>빠뜨린 말</h3>
        <ul>
          <li v-for="t in told.left" :key="t">{{ t }}</li>
        </ul>
      </template>
      <p>며칠 뒤 {{ pupil() }}이 비슷한 것을 혼자 해 와요. 잘 알아들었을수록 제대로 해 와요.</p>
    </main>

    <main v-else-if="judged">
      <h2>{{ judged.right ? '잘 봐 줬어요' : '놓쳤어요' }}</h2>
      <pre>{{ judged.code }}</pre>
      <p>{{ judged.good ? '맞는 코드였어요.' : '틀린 코드였어요.' }} {{ judged.lesson.again.because }}</p>
    </main>

    <main v-else-if="tryNow">
      <p class="bubble">{{ tryNow.lesson.again.ask }}</p>
      <h2>{{ pupil() }}이 혼자 쓴 코드예요. 이대로 돌려도 될까요?</h2>
      <pre>{{ tryNow.code }}</pre>
      <div class="row">
        <button class="main" @click="answer(true)">돌려도 돼요</button>
        <button class="main plain" @click="answer(false)">잠깐, 고쳐야 해요</button>
      </div>
    </main>

    <main v-else>
      <h2>지금은 물어볼 것이 없대요</h2>
      <p>
        {{
          taught.length >= lessonsHere().length
            ? `${pupil()}에게 가르칠 것을 다 가르쳤어요.`
            : `며칠에 한 번, ${pupil()}이 막힌 코드를 들고 와요.`
        }}
      </p>
    </main>

    <section v-if="!lesson && taught.length" class="shelf">
      <h3>가르친 것 {{ taught.length }}/{{ lessonsHere().length }}</h3>
      <ul>
        <li v-for="t in taught" :key="t.title">
          {{ t.title }} <small>{{ t.alone ? '혼자 해냄' : `이해 ${t.score}` }}</small>
        </li>
      </ul>
    </section>
    <footer>터미널에서는 <code>teach</code>, 파일은 <code>~/teach</code></footer>
  </div>
</template>

<style scoped>
.teach {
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
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  padding: 16px 24px;
  background: var(--sky);
}
h1 {
  margin: 0;
  font-size: 18px;
}
header p {
  margin: 0;
}
.stages {
  display: flex;
  gap: 6px;
  margin: 0 0 0 auto;
  padding: 0;
  list-style: none;
  font-size: 12.5px;
}
.stages li {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--muted);
}
.stages .past {
  color: var(--text);
}
.stages .on {
  background: #121417;
  color: #fff;
  font-weight: 700;
}
main,
.shelf {
  padding: 18px 24px;
}
main > p {
  max-width: 62ch;
}
h2 {
  margin: 14px 0 8px;
  font-size: 16px;
}
main > h2:first-child {
  margin-top: 0;
}
h3 {
  margin: 12px 0 4px;
  font-size: 14px;
}
.bubble {
  width: fit-content;
  margin: 0 0 8px;
  padding: 10px 14px;
  border-radius: 4px 14px 14px 14px;
  background: var(--surface-2);
}
.code,
pre,
textarea {
  border-radius: 10px;
  background: #0f1722;
  color: #e6edf3;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.7;
}
.code {
  padding: 8px 0;
  overflow-x: auto;
}
.code button {
  display: flex;
  gap: 14px;
  width: 100%;
  padding: 3px 14px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  white-space: pre;
  cursor: pointer;
}
.code button:not(:disabled):is(:hover, :focus-visible) {
  background: #22384f;
}
.code .fine {
  opacity: 0.45;
  cursor: default;
}
.code code {
  font-family: inherit;
}
.n {
  flex: none;
  width: 18px;
  color: #7f8c99;
  text-align: right;
}
pre,
textarea {
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  white-space: pre;
}
textarea {
  border: 0;
  resize: vertical;
}
.model {
  margin-top: 8px;
  border: 1px solid #8fcdf0;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  margin-top: 12px;
}
.main {
  padding: 8px 16px;
  border: 1px solid #121417;
  border-radius: 8px;
  background: #121417;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.plain {
  background: var(--surface);
  color: var(--text);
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
:is(.main, .link, textarea):focus-visible,
label:focus-within {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
label {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
}
label.on {
  border-color: var(--sky-strong);
  background: var(--sky);
}
label input {
  margin: 5px 0 0;
  accent-color: #121417;
}
.miss {
  margin: 10px 0 0;
  font-weight: 700;
}
.hint {
  margin: 0;
}
.score {
  margin: 0 0 6px;
}
.bar {
  height: 8px;
  max-width: 320px;
  margin-bottom: 14px;
  border-radius: 999px;
  background: var(--surface-2);
}
.bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--sky-strong);
}
ul {
  margin: 0 0 10px;
  padding-left: 18px;
}
small {
  color: var(--muted);
}
footer {
  margin-top: auto;
  padding: 10px 24px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
}
footer code {
  color: var(--text);
  font-family: var(--mono);
}
</style>
