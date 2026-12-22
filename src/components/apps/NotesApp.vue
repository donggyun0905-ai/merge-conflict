<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NOTES_MAX_CHARS, NOTES_MAX_COUNT, NOTES_REVIEW_CAP, noteTemplates } from '../../data/notes'
import type { TemplateId } from '../../data/notes'
import {
  allTags,
  backlinks,
  createNote,
  dateLabel,
  deleteNote,
  downloadNotes,
  noteByTitle,
  notesReviewPoints,
  notesUsed,
  searchNotes,
  updateNote,
} from '../../game/notes'
import type { Note } from '../../game/notes'
import { store } from '../../game/store'
import { toggleTodo } from '../../notes/markdown'
import type { GameLinkKind } from '../../notes/markdown'
import { openApp } from '../../os/windows'
import MdView from '../notes/MdView.vue'
import { followCaret } from '../../notes/follow'

const query = ref('')
const tag = ref<string | null>(null)
const openId = ref<string | null>(store.notes.items[0]?.id ?? null)
const mode = ref<'split' | 'edit' | 'view'>('split')
const picking = ref(false)
const problem = ref<string | null>(null)
const confirmDelete = ref(false)
const textBox = ref<HTMLTextAreaElement>()
const previewBox = ref<HTMLDivElement>()

/** 나란히: keep the preview at the part being written. */
function follow() {
  if (mode.value !== 'split') return
  void nextTick(() => {
    if (textBox.value && previewBox.value) followCaret(textBox.value, previewBox.value)
  })
}

const shown = computed(() => searchNotes(query.value, tag.value))
const current = computed(() => store.notes.items.find((n) => n.id === openId.value) ?? null)
const linkedFrom = computed(() => (current.value ? backlinks(current.value) : []))

/** The list grouped by the day each note was written. */
const groups = computed(() => {
  const out: { day: number; notes: Note[] }[] = []
  for (const n of [...shown.value].sort((a, b) => b.created - a.created)) {
    const last = out[out.length - 1]
    if (last?.day === n.created) last.notes.push(n)
    else out.push({ day: n.created, notes: [n] })
  }
  return out
})

const usedPct = computed(() => Math.min(100, Math.round((notesUsed.value / NOTES_MAX_CHARS) * 100)))
const templateName = Object.fromEntries(noteTemplates.map((t) => [t.id, t.name])) as Record<TemplateId, string>

function open(id: string) {
  openId.value = id
  problem.value = null
  confirmDelete.value = false
}

function create(t: TemplateId) {
  picking.value = false
  const made = createNote(t)
  if (typeof made === 'string') problem.value = made
  else {
    query.value = ''
    tag.value = null
    open(made.id)
    if (mode.value === 'view') mode.value = 'split'
  }
}

function edit(change: { title?: string; body?: string }) {
  if (!current.value) return
  problem.value = updateNote(current.value.id, change)
}

function toggle(line: number) {
  if (current.value) edit({ body: toggleTodo(current.value.body, line) })
}

/** [[제목]]: open that note, or make it (a blank note with that title). */
function followLink(title: string) {
  const found = noteByTitle(title)
  if (found) return open(found.id)
  const made = createNote('blank')
  if (typeof made === 'string') return (problem.value = made)
  updateNote(made.id, { title })
  open(made.id)
}

function game(kind: GameLinkKind) {
  openApp(kind === '문제' ? 'portal' : 'archive')
}

function remove() {
  if (!current.value) return
  if (!confirmDelete.value) return (confirmDelete.value = true)
  deleteNote(current.value.id)
  open(store.notes.items[0]?.id ?? '')
}
</script>

<template>
  <div class="notes">
    <aside>
      <div class="top">
        <input v-model="query" type="search" placeholder="노트 검색" aria-label="노트 검색" />
        <div class="new">
          <button class="primary" :aria-expanded="picking" @click="picking = !picking">새 노트</button>
          <ul v-if="picking" class="templates" role="menu">
            <li v-for="t in noteTemplates" :key="t.id" role="none">
              <button role="menuitem" @click="create(t.id)">
                <strong>{{ t.name }}</strong>
                <span>{{ t.desc }}</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
      <div v-if="allTags.length" class="tags" aria-label="태그로 거르기">
        <button
          v-for="t in allTags.slice(0, 12)"
          :key="t.tag"
          :aria-pressed="tag === t.tag"
          @click="tag = tag === t.tag ? null : t.tag"
        >
          #{{ t.tag }} <span>{{ t.n }}</span>
        </button>
      </div>
      <nav class="list" aria-label="노트 목록">
        <p v-if="!store.notes.items.length" class="empty">
          아직 노트가 없어요. 새 노트에서 개발일지를 골라 오늘 한 일을 남겨 보세요.
        </p>
        <p v-else-if="!groups.length" class="empty">맞는 노트가 없어요.</p>
        <section v-for="g in groups" :key="g.day">
          <h3>Day {{ g.day }} · {{ dateLabel(g.day).slice(5) }}</h3>
          <button
            v-for="n in g.notes"
            :key="n.id"
            :aria-current="n.id === openId ? 'true' : undefined"
            @click="open(n.id)"
          >
            <strong>{{ n.title || '제목 없음' }}</strong>
            <span>{{ templateName[n.template] }}</span>
          </button>
        </section>
      </nav>
      <footer>
        <div
          class="bar"
          role="meter"
          :aria-valuenow="usedPct"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label="저장 공간"
        >
          <i :style="{ width: `${usedPct}%` }" />
        </div>
        <p>
          {{ notesUsed.toLocaleString() }} / {{ NOTES_MAX_CHARS.toLocaleString() }}자 · 노트
          {{ store.notes.items.length }}/{{ NOTES_MAX_COUNT }}
        </p>
        <p>이번 분기 평가 +{{ notesReviewPoints() }}/{{ NOTES_REVIEW_CAP }}점 (개발일지 · ADR 쓴 날)</p>
      </footer>
    </aside>

    <main v-if="current">
      <header>
        <input
          class="title"
          :value="current.title"
          aria-label="노트 제목"
          @input="edit({ title: ($event.target as HTMLInputElement).value })"
        />
        <div class="modes" role="group" aria-label="보기">
          <button :aria-pressed="mode === 'edit'" @click="mode = 'edit'">편집</button>
          <button :aria-pressed="mode === 'split'" @click="mode = 'split'">나란히</button>
          <button :aria-pressed="mode === 'view'" @click="mode = 'view'">읽기</button>
        </div>
        <button class="ghost" :disabled="!store.notes.items.length" @click="downloadNotes">내보내기</button>
        <button class="ghost" :class="{ danger: confirmDelete }" @click="remove">
          {{ confirmDelete ? '정말 지울까요?' : '지우기' }}
        </button>
      </header>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <div class="panes" :class="mode">
        <textarea
          v-if="mode !== 'view'"
          ref="textBox"
          :value="current.body"
          spellcheck="false"
          aria-label="노트 내용 (마크다운)"
          placeholder="마크다운으로 적어요. [[노트 제목]]으로 다른 노트를, #태그로 분류를."
          @input="(edit({ body: ($event.target as HTMLTextAreaElement).value }), follow())"
          @click="follow"
          @keyup="follow"
        />
        <div v-if="mode !== 'edit'" ref="previewBox" class="preview">
          <MdView
            :src="current.body"
            @wiki="followLink"
            @game="game"
            @tag="(t) => ((tag = t), (query = ''))"
            @toggle="toggle"
          />
          <p v-if="!current.body.trim()" class="empty">내용을 적으면 여기에 보여요.</p>
        </div>
      </div>
      <footer class="meta">
        <span
          >Day {{ current.created }}에 씀<template v-if="current.updated !== current.created">
            · Day {{ current.updated }}에 고침</template
          ></span
        >
        <span v-if="linkedFrom.length" class="back">
          이 노트를 가리키는 노트
          <button v-for="n in linkedFrom" :key="n.id" @click="open(n.id)">{{ n.title }}</button>
        </span>
      </footer>
    </main>
    <main v-else class="blank">
      <p>노트를 고르거나 새로 만들어 보세요.</p>
      <p class="hint">개발일지와 ADR은 쓴 날마다 분기 평가에 1점씩 더해져요 (분기에 {{ NOTES_REVIEW_CAP }}점까지).</p>
    </main>
  </div>
</template>

<style scoped>
.notes {
  display: grid;
  grid-template-columns: 250px 1fr;
  height: 100%;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}
aside {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--line);
  background: var(--sky);
  /* The grey of the rest of the app is too faint on this blue. */
  --muted: #24323e;
}
.top {
  display: flex;
  gap: 6px;
  padding: 12px 12px 8px;
}
.top input {
  flex: 1;
  min-width: 0;
  padding: 6px 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
}
.new {
  position: relative;
}
button {
  font: inherit;
  cursor: pointer;
}
button:focus-visible,
input:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 1px;
}
.primary {
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: var(--text);
  color: var(--surface);
  font-weight: 700;
  white-space: nowrap;
}
.templates {
  position: absolute;
  z-index: 3;
  top: calc(100% + 6px);
  left: 0;
  width: 250px;
  margin: 0;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 10px 30px rgb(18 20 23 / 18%);
  list-style: none;
}
.templates button {
  display: block;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 7px;
  background: none;
  text-align: left;
}
.templates button:hover {
  background: var(--sky);
}
.templates strong {
  display: block;
}
.templates span {
  font-size: 11.5px;
  color: var(--muted);
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0 12px 8px;
}
.tags button {
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 11.5px;
  font-weight: 700;
}
.tags button span {
  color: var(--muted);
  font-weight: 500;
}
.tags button[aria-pressed='true'] {
  border-color: var(--text);
  background: var(--text);
  color: var(--surface);
}
.tags button[aria-pressed='true'] span {
  color: inherit;
}
.list {
  flex: 1;
  min-height: 0;
  padding: 0 8px;
  overflow: auto;
}
.list h3 {
  margin: 10px 6px 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}
.list button {
  display: block;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 7px;
  background: none;
  text-align: left;
}
.list button:hover {
  background: rgb(255 255 255 / 55%);
}
.list button[aria-current='true'] {
  background: var(--surface);
  box-shadow: inset 3px 0 0 var(--text);
}
.list strong {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.list span {
  font-size: 11px;
  color: var(--muted);
}
.empty {
  margin: 12px 6px;
  color: var(--muted);
  line-height: 1.6;
}
aside footer {
  padding: 10px 12px 12px;
  border-top: 1px solid var(--line);
}
.bar {
  height: 5px;
  border-radius: 3px;
  background: var(--surface);
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--text);
}
aside footer p {
  margin: 5px 0 0;
  font-size: 11px;
  color: var(--muted);
}
main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
main > header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
}
.title {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: none;
  font: inherit;
  font-size: 17px;
  font-weight: 800;
}
.title:hover {
  border-color: var(--line);
}
.modes {
  display: flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--sky);
}
.modes button {
  padding: 4px 9px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--muted);
  font-weight: 700;
}
.modes button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--text);
}
.ghost {
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: none;
  font-weight: 700;
  white-space: nowrap;
}
.ghost.danger {
  border-color: var(--text);
  background: var(--text);
  color: var(--surface);
}
.problem {
  margin: 0;
  padding: 6px 14px;
  background: var(--text);
  color: var(--surface);
  font-weight: 700;
}
.panes {
  display: grid;
  flex: 1;
  min-height: 0;
}
.panes.split {
  grid-template-columns: 1fr 1fr;
}
textarea {
  min-height: 0;
  padding: 14px 16px;
  border: 0;
  border-right: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  font: 13px/1.65 var(--mono, ui-monospace, monospace);
  resize: none;
  tab-size: 2;
}
.preview {
  min-height: 0;
  padding: 14px 18px;
  overflow: auto;
}
.edit textarea {
  border-right: 0;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  padding: 7px 14px;
  border-top: 1px solid var(--line);
  font-size: 11.5px;
  color: var(--muted);
}
.back button {
  margin-left: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font-weight: 700;
  text-decoration: underline;
}
.blank {
  justify-content: center;
  align-items: center;
  padding: 24px;
  color: var(--muted);
  text-align: center;
}
.blank .hint {
  font-size: 12px;
}
</style>
