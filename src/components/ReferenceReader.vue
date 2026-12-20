<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { refBookById, refBooks, refEntryById } from '../data/reference'
import type { RefBookId, RefExample } from '../data/reference'
import { chapterById } from '../data/textbook'
import {
  closeReference,
  missionsUsing,
  openReference,
  prepareExample,
  reader,
  runExample,
  sandboxWorkspace,
  searchEntries,
  showEntry,
} from '../game/reference'
import { openChapter } from '../game/textbook'
import { store } from '../game/store'
import { createShell } from '../terminal/shell'
import DiagramPlayer from './diagram/DiagramPlayer.vue'
import CodeText from './CodeText.vue'
import RichText from './RichText.vue'
import TerminalPane from './TerminalPane.vue'
import SqlApp from './apps/SqlApp.vue'
import { parseSqlTable } from '../sql/format'

/**
 * The reference books from the bookshelf: a command dictionary per stack. Runnable examples are
 * typed into a practice PC of their own beside the page; nothing there touches the workday.
 */

const query = ref('')
const book = computed(() => refBookById[reader.book])
const list = computed(() => searchEntries(reader.book, query.value))
const entry = computed(() => (book.value.soon ? null : (refEntryById[reader.entry] ?? book.value.entries[0] ?? null)))
const usedIn = computed(() => (entry.value ? missionsUsing(entry.value) : []))
const page = ref<HTMLElement | null>(null)

watch(
  () => reader.entry,
  () => {
    page.value?.scrollTo({ top: 0 })
    void nextTick(() => document.querySelector('.ref .entry-list .on')?.scrollIntoView({ block: 'nearest' }))
  },
)

function pickBook(id: RefBookId) {
  query.value = ''
  openReference(id)
}

// ── Running an example ──
const ws = sandboxWorkspace()
const quiet = createShell({ write: () => {}, clear: () => {} }, ws)
const running = computed(() => {
  const r = reader.run
  const e = r && refEntryById[r.entryId]
  return e && r ? { entry: e, book: e.book, example: e.examples[r.index]!, runId: r.runId } : null
})
/** The sandbox is set up before the terminal is shown (its id changes with every run). */
const readyRun = ref<number | null>(null)
const typing = ref(false)

watch(
  () => reader.run?.runId,
  async () => {
    readyRun.value = null
    const r = running.value
    if (!r) return
    await prepareExample(ws, r.example, (line) => quiet.run(line), r.book)
    if (reader.run?.runId === r.runId) {
      typing.value = true
      readyRun.value = r.runId
    }
  },
)

const introFor = (ex: RefExample) => [
  `연습용 PC — "${ex.title}" 예시를 실행해요. 여기서 한 일은 본 업무에 영향을 주지 않아요.`,
  ...(ex.setup?.length ? [`미리 해 둔 것: ${ex.setup.join(' ; ')}`] : []),
  ...(ex.files ? [`미리 만들어 둔 파일: ${Object.keys(ex.files).join(', ')} (cat 으로 볼 수 있어요)`] : []),
  '예시가 끝나면 직접 이어서 입력해 보세요.',
]

function openWiki(id: string) {
  closeReference()
  store.view = 'computer'
  openChapter(id)
}
const canOpenWiki = computed(() => !store.home.at)

/** The prompt shown before each typed line of an example. */
const promptOf = (ex: RefExample) => (reader.book === 'sql' ? 'SQL>' : ex.cwd === 'repo' ? '~/commute-app$' : '~$')

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.repeat) return
  e.preventDefault()
  e.stopPropagation()
  if (reader.run) reader.run = null
  else closeReference()
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="ref" role="dialog" aria-label="레퍼런스 책">
    <header class="bar">
      <div class="shelf" role="tablist" aria-label="책장">
        <button
          v-for="b in refBooks"
          :key="b.id"
          role="tab"
          class="spine"
          :class="{ on: b.id === reader.book, soon: b.soon }"
          :style="{ '--spine': b.color, '--spine-ink': b.ink }"
          :aria-selected="b.id === reader.book"
          @click="pickBook(b.id)"
        >
          <span class="spine-title">{{ b.title }}</span>
          <span class="spine-sub">{{ b.soon ? '준비 중' : `${b.entries.length}개 항목` }}</span>
        </button>
      </div>
      <button class="close" @click="closeReference">닫기 <kbd>Esc</kbd></button>
    </header>

    <div v-if="book.soon" class="soon-page">
      <h1>{{ book.title }}</h1>
      <p>{{ book.subtitle }}</p>
      <p class="muted">이 책은 아직 쓰는 중이에요. Linux 셸 · Git 책을 먼저 펼쳐 보세요.</p>
    </div>

    <div v-else class="body" :class="{ split: !!running }">
      <aside class="entry-list">
        <input v-model="query" class="search" :placeholder="`${book.title}에서 찾기`" aria-label="명령 찾기" />
        <p class="book-sub">{{ book.subtitle }}</p>
        <p v-if="!list.length" class="empty">찾는 명령이 없어요.</p>
        <button v-for="e in list" :key="e.id" class="item" :class="{ on: entry?.id === e.id }" @click="showEntry(e.id)">
          <code>{{ e.name }}</code>
          <span>{{ e.summary }}</span>
        </button>
      </aside>

      <article v-if="entry" ref="page" class="page">
        <h1>
          <code>{{ entry.name }}</code>
        </h1>
        <p class="summary">{{ entry.summary }}</p>
        <p v-if="entry.danger" class="danger">
          <b>회사에서 이러면 불려 가요</b>
          <RichText :text="entry.danger" />
        </p>
        <pre class="syntax"><code v-for="s in entry.syntax" :key="s"><CodeText :code="s" inline />
</code></pre>
        <p class="text"><RichText :text="entry.body" /></p>
        <DiagramPlayer v-if="entry.anim" :id="entry.anim" />

        <section v-if="entry.options.length">
          <h2>자주 쓰는 옵션</h2>
          <table class="options">
            <tbody>
              <tr v-for="[opt, desc] in entry.options" :key="opt">
                <th>
                  <code>{{ opt }}</code>
                </th>
                <td><RichText :text="desc" /></td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>예시</h2>
          <div v-for="(ex, i) in entry.examples" :key="i" class="example">
            <div class="ex-head">
              <h3>{{ ex.title }}</h3>
              <span v-if="ex.readOnly" class="badge">읽기 전용</span>
              <button v-else class="run" @click="runExample(entry.id, i)">실행해 보기</button>
            </div>
            <p v-if="ex.setup?.length" class="setup">
              미리 해 둔 것: <code v-for="s in ex.setup" :key="s">{{ s }}</code>
            </p>
            <p v-if="ex.readOnly" class="setup">이 PC의 Git 으로는 실행되지 않아요. 실제 Git 에서 나오는 결과예요.</p>
            <div v-for="(text, name) in ex.files" :key="name" class="file">
              <p class="file-name">{{ name }}</p>
              <pre>{{ text }}</pre>
            </div>
            <div v-if="reader.book === 'sql'" class="transcript sql">
              <template v-for="(s, k) in ex.steps" :key="k">
                <p class="line">
                  <span class="prompt">SQL&gt;</span> <b>{{ s.cmd }}</b>
                </p>
                <template v-if="parseSqlTable(s.out)">
                  <table class="result">
                    <thead>
                      <tr>
                        <th v-for="c in parseSqlTable(s.out)!.columns" :key="c">{{ c }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, j) in parseSqlTable(s.out)!.rows" :key="j">
                        <td v-for="(v, m) in row" :key="m" :class="{ null: v === 'NULL' }">{{ v }}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p class="footer">{{ parseSqlTable(s.out)!.footer }}</p>
                </template>
                <p v-else-if="s.out" class="msg" :class="{ err: s.out.startsWith('ERROR') }">{{ s.out }}</p>
              </template>
            </div>
            <pre
              v-else
              class="transcript"
            ><template v-for="(s, k) in ex.steps" :key="k"><span class="prompt">{{ promptOf(ex) }}</span> <b>{{ s.cmd }}</b>
<template v-if="s.out">{{ s.out }}
</template></template></pre>
          </div>
        </section>

        <section v-if="entry.cautions.length">
          <h2>주의할 점</h2>
          <ul class="cautions">
            <li v-for="c in entry.cautions" :key="c"><RichText :text="c" /></li>
          </ul>
        </section>

        <section class="links">
          <div v-if="usedIn.length">
            <h2>이 명령을 쓰는 업무</h2>
            <p class="chips">
              <span v-for="m in usedIn" :key="m.id" class="chip"
                >{{ m.title }} <small>{{ m.rank }}</small></span
              >
            </p>
          </div>
          <div v-if="entry.chapters.length">
            <h2>사내 위키에서 배우기</h2>
            <p class="chips">
              <template v-for="c in entry.chapters" :key="c">
                <button v-if="canOpenWiki" class="chip link" @click="openWiki(c)">{{ chapterById[c]?.title }}</button>
                <span v-else class="chip">{{ chapterById[c]?.title }}</span>
              </template>
            </p>
          </div>
          <div v-if="entry.seeAlso.length">
            <h2>함께 보기</h2>
            <p class="chips">
              <button v-for="s in entry.seeAlso" :key="s" class="chip link" @click="showEntry(s)">
                <code>{{ refEntryById[s]?.name }}</code>
              </button>
            </p>
          </div>
        </section>
      </article>

      <section v-if="running" class="sandbox" aria-label="연습용 PC">
        <header>
          <strong>연습용 PC</strong>
          <span>{{ running.entry.name }} · {{ running.example.title }}</span>
          <span v-if="typing" class="typing">입력 중…</span>
          <button class="ghost" @click="runExample(running.entry.id, reader.run!.index)">처음부터</button>
          <button class="ghost" @click="reader.run = null">닫기</button>
        </header>
        <div class="term">
          <p v-if="readyRun !== running.runId" class="loading">연습용 PC 준비 중…</p>
          <SqlApp
            v-else-if="running.book === 'sql'"
            :key="`sql-${running.runId}`"
            class="sql-sandbox"
            :workspace="ws"
            db-label="연습용 DB"
            :script="running.example.steps.map((s) => s.cmd)"
            @script-done="typing = false"
          />
          <TerminalPane
            v-else
            :key="running.runId"
            :active="true"
            :workspace="ws"
            :intro="introFor(running.example)"
            :script="running.example.steps.map((s) => s.cmd)"
            @script-done="typing = false"
          />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ref {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
}
.bar {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  padding: 14px 22px 0;
  background: var(--accent);
}
.shelf {
  flex: 1;
  display: flex;
  gap: 8px;
  overflow-x: auto;
}
.spine {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  /* Nine books share one row: each spine is as wide as its title (the row scrolls on narrow screens). */
  flex: 0 0 auto;
  min-width: 92px;
  padding: 10px 14px 12px;
  border: 2px solid #121417;
  border-bottom: 0;
  border-radius: 8px 8px 0 0;
  background: var(--spine);
  color: var(--spine-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transform: translateY(6px);
  transition: transform 0.15s;
}
.spine.on {
  transform: translateY(0);
  box-shadow: 0 0 0 2px var(--sky);
}
.spine.soon {
  opacity: 0.6;
}
.spine-title {
  font-weight: 800;
  font-size: 15px;
  white-space: nowrap;
}
.spine-sub {
  font-size: 11.5px;
  white-space: nowrap;
  opacity: 0.8;
}
.close {
  margin-bottom: 10px;
  padding: 8px 14px;
  border: 1px solid rgba(143, 205, 240, 0.4);
  border-radius: var(--radius-sm);
  background: transparent;
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
kbd {
  margin-left: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 11px;
}

.soon-page {
  margin: 80px auto;
  max-width: 520px;
  text-align: center;
}
.soon-page h1 {
  margin: 0 0 6px;
}
.muted {
  color: var(--muted);
}

.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 270px 1fr;
}
.body.split {
  grid-template-columns: 250px minmax(0, 1fr) minmax(0, 1fr);
}

.entry-list {
  overflow-y: auto;
  padding: 16px 12px;
  border-right: 1px solid var(--line);
  background: var(--surface);
}
.search {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 14px;
}
.book-sub {
  margin: 10px 4px 8px;
  font-size: 12.5px;
  color: var(--muted);
}
.empty {
  padding: 8px 4px;
  color: var(--faint);
  font-size: 13px;
}
.item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.item code {
  font-family: var(--mono);
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
}
.item span {
  font-size: 12.5px;
  color: var(--muted);
}
.item:hover {
  background: var(--surface-2);
}
.item.on {
  background: var(--sky-soft);
  box-shadow: inset 3px 0 0 var(--sky-strong);
}

.page {
  overflow-y: auto;
  padding: 26px 34px 60px;
  max-width: 860px;
}
h1 {
  margin: 0;
  font-size: 28px;
}
h1 code {
  font-family: var(--mono);
}
.summary {
  margin: 4px 0 16px;
  font-size: 16px;
  color: var(--muted);
}
.danger {
  margin: 0 0 16px;
  padding: 10px 14px;
  border-left: 3px solid var(--warn);
  border-radius: 6px;
  background: var(--warn-soft);
  font-size: 14px;
  line-height: 1.6;
}
.danger b {
  display: block;
  color: var(--warn);
}
.syntax {
  margin: 0 0 16px;
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--sky);
  font-family: var(--mono);
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
}
.text {
  font-size: 15px;
  line-height: 1.75;
}
h2 {
  margin: 26px 0 10px;
  font-size: 16px;
}
.options {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.options th,
.options td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}
.options th {
  width: 30%;
  white-space: nowrap;
}
.options code,
.text :deep(code),
.cautions :deep(code),
.options :deep(code) {
  font-family: var(--mono);
  color: var(--code);
}
.example {
  margin-bottom: 18px;
  padding: 14px 16px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.ex-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
h3 {
  flex: 1;
  margin: 0;
  font-size: 14.5px;
}
.run {
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.badge {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
  font-weight: 700;
}
.setup {
  margin: 0 0 8px;
  font-size: 12.5px;
  color: var(--muted);
}
.setup code {
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
}
.transcript {
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--term-bg);
  color: #e8eef4;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-x: auto;
}
.file {
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  overflow: hidden;
}
.file-name {
  margin: 0;
  padding: 5px 12px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 700;
}
.file pre {
  margin: 0;
  padding: 10px 12px;
  background: var(--surface);
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.55;
  overflow-x: auto;
}
.transcript.sql {
  white-space: normal;
}
.transcript.sql .line {
  margin: 0 0 6px;
}
.transcript.sql .line:not(:first-child) {
  margin-top: 12px;
}
.result {
  border-collapse: collapse;
  font-size: 12.5px;
}
.result th,
.result td {
  padding: 3px 10px;
  border: 1px solid #2c3742;
  text-align: left;
  white-space: nowrap;
}
.result th {
  background: #1b2530;
  color: var(--sky);
}
.result td.null {
  color: #7f8e9b;
  font-style: italic;
}
.transcript.sql .footer,
.transcript.sql .msg {
  margin: 4px 0 0;
  color: #9fb0bf;
}
.transcript.sql .msg.err {
  color: #ff9b8f;
}
.transcript .prompt {
  color: #8cc085;
}
.transcript b {
  color: #fff;
}
.cautions {
  margin: 0;
  padding-left: 20px;
  font-size: 14px;
  line-height: 1.7;
}
.links > div {
  margin-top: 4px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
}
.chip {
  padding: 5px 10px;
  border: 0;
  border-radius: 999px;
  background: var(--sky-soft);
  font: inherit;
  font-size: 13px;
}
.chip small {
  margin-left: 4px;
  color: var(--muted);
}
.chip.link {
  cursor: pointer;
  color: var(--code);
  font-weight: 600;
}
.chip code {
  font-family: var(--mono);
}

.sandbox {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--line);
  background: var(--term-bg);
}
.sandbox header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: #151b22;
  color: #e8eef4;
  font-size: 13px;
}
.sandbox header span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #9fb0bf;
}
.sandbox header .typing {
  flex: none;
  color: var(--sky);
}
.ghost {
  padding: 5px 10px;
  border: 1px solid #2c3742;
  border-radius: 8px;
  background: transparent;
  color: #e8eef4;
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.term {
  flex: 1;
  min-height: 0;
}
.sql-sandbox {
  background: var(--surface);
  color: var(--text);
}
.loading {
  padding: 16px;
  color: #9fb0bf;
  font-size: 13px;
}
button:focus-visible,
.search:focus-visible {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
@media (max-width: 900px) {
  .body,
  .body.split {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
  }
  .entry-list {
    max-height: 180px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
  .body.split .page {
    display: none;
  }
}
</style>
