<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { books, chapterById, chapters, chapterText } from '../data/textbook'
import { answerCheck, isLearned, isRead, learnedCount, markRead, wiki } from '../game/textbook'
import RichText from './RichText.vue'
import CodeText from './CodeText.vue'
import LessonVideo from './LessonVideo.vue'
import LessonShelf from './LessonShelf.vue'
import DiagramPlayer from './diagram/DiagramPlayer.vue'
import { lessonCount } from '../data/lessonShelf'
import { refEntries } from '../data/reference'
import { openReference } from '../game/reference'

const query = ref('')
/** The page of all films, in place of a chapter. */
const shelf = ref(false)
const chapter = computed(() => chapterById[wiki.chapter] ?? chapters[0]!)
const index = computed(() => chapters.findIndex((c) => c.id === chapter.value.id))

/** SmartDoc search: chapter titles and text. */
const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return null
  return chapters.filter((c) => `${c.book.title} ${c.title} ${chapterText(c)}`.toLowerCase().includes(q))
})

// The check question: answer once per visit, retry after reading again.
const picked = ref<number | null>(null)
const right = ref(false)
const body = ref<HTMLElement | null>(null)
watch(
  () => wiki.chapter,
  (id) => {
    shelf.value = false
    markRead(id)
    picked.value = null
    right.value = false
    body.value?.scrollTo({ top: 0 })
    // Keep the open chapter visible in the list.
    void nextTick(() => document.querySelector('.wiki .ch.on')?.scrollIntoView({ block: 'nearest' }))
  },
  { immediate: true },
)

// "그림으로 보기" (mission hints): after the chapter is shown, bring its first diagram into view.
watch(
  () => wiki.toDiagram,
  (on) => {
    if (!on) return
    shelf.value = false
    wiki.toDiagram = false
    void nextTick(() => body.value?.querySelector('figure.diagram')?.scrollIntoView({ block: 'start' }))
  },
  { immediate: true },
)

function pick(i: number) {
  if (picked.value !== null && right.value) return
  picked.value = i
  right.value = answerCheck(chapter.value.id, i)
}
const go = (id: string) => {
  shelf.value = false
  wiki.chapter = id
  query.value = ''
}
/** Reference book entries that this chapter teaches. */
const related = computed(() => refEntries.filter((e) => e.chapters.includes(chapter.value.id)))
const status = (id: string) => (isLearned(id) ? '✓' : isRead(id) ? '•' : '')
</script>

<template>
  <div class="wiki">
    <aside>
      <input v-model="query" class="search" placeholder="SmartDoc 검색" />
      <p class="progress">
        익힌 장 <b>{{ learnedCount }}</b> / {{ chapters.length }}
        <span class="bar"><span :style="{ width: `${(learnedCount / chapters.length) * 100}%` }" /></span>
      </p>
      <button class="ch films" :class="{ on: shelf }" @click="shelf = true">
        <span class="mark" /><span>교육 영상 모아 보기 ({{ lessonCount }})</span>
      </button>
      <nav v-if="results">
        <p v-if="!results.length" class="empty">검색 결과가 없어요</p>
        <button v-for="c in results" :key="c.id" class="ch" @click="go(c.id)">
          <span class="mark" />
          <span>
            {{ c.title }}<small>{{ c.book.title }}</small>
          </span>
        </button>
      </nav>
      <nav v-else>
        <section v-for="b in books" :key="b.id">
          <h4>{{ b.title }}</h4>
          <button
            v-for="c in b.chapters"
            :key="c.id"
            class="ch"
            :class="{ on: !shelf && c.id === chapter.id, learned: isLearned(c.id) }"
            @click="go(c.id)"
          >
            <span class="mark">{{ status(c.id) }}</span>
            <span>{{ c.title }}</span>
          </button>
        </section>
      </nav>
    </aside>

    <article v-if="shelf">
      <p class="crumb">사내 위키 › 교육 영상</p>
      <h1>교육 영상 모아 보기</h1>
      <LessonShelf />
    </article>
    <article v-else ref="body">
      <p class="crumb">사내 위키 › {{ chapter.book.title }} — {{ chapter.book.subtitle }}</p>
      <h1>{{ chapter.title }}</h1>
      <template v-for="(b, i) in chapter.blocks" :key="i">
        <p v-if="'p' in b"><RichText :text="b.p" /></p>
        <pre v-else-if="'code' in b"><CodeText :code="b.code" /></pre>
        <p v-else-if="'tip' in b" class="tip"><GameIcon name="bulb" /> <RichText :text="b.tip" /></p>
        <p v-else-if="'warn' in b" class="warn"><GameIcon name="warn" /> <RichText :text="b.warn" /></p>
        <ol v-else-if="'list' in b && b.ordered">
          <li v-for="(l, j) in b.list" :key="j"><RichText :text="l" /></li>
        </ol>
        <ul v-else-if="'list' in b">
          <li v-for="(l, j) in b.list" :key="j"><RichText :text="l" /></li>
        </ul>
        <DiagramPlayer v-else-if="'anim' in b" :id="b.anim" :caption="b.caption" />
        <LessonVideo v-else-if="'video' in b" :id="b.video" :key="b.video" :caption="b.caption" />
        <table v-else-if="'table' in b">
          <tbody>
            <tr v-for="(row, j) in b.table" :key="j">
              <td><RichText :text="row[0]" /></td>
              <td><RichText :text="row[1]" /></td>
            </tr>
          </tbody>
        </table>
      </template>

      <section v-if="related.length" class="related">
        <h3>레퍼런스 책에서 명령 찾아보기</h3>
        <p>
          <button v-for="e in related" :key="e.id" class="ref-link" @click="openReference(e.book, e.id)">
            <code>{{ e.name }}</code>
          </button>
        </p>
      </section>

      <section class="check" :class="{ done: isLearned(chapter.id) }">
        <h3><GameIcon name="pencil" /> 확인 문제 <span v-if="isLearned(chapter.id)" class="badge">익힘</span></h3>
        <p><RichText :text="chapter.check.question" /></p>
        <div class="choices">
          <button
            v-for="(c, i) in chapter.check.choices"
            :key="i"
            :class="{
              right: picked !== null && i === chapter.check.answer && right,
              wrong: picked === i && !right,
            }"
            @click="pick(i)"
          >
            <RichText :text="c" />
          </button>
        </div>
        <p v-if="picked !== null" class="explain" :class="right ? 'ok' : 'bad'">
          {{ right ? '정답!' : '아쉬워요. 본문을 다시 보고 골라 보세요.' }}
          <template v-if="right"> <RichText :text="chapter.check.explain" /></template>
        </p>
        <p v-if="!isLearned(chapter.id)" class="why">
          맞히면 이 장을 익혀요: 공부 +1, 관련 업무의 단계별 힌트가 포털에 열려요.
        </p>
      </section>

      <footer class="pager">
        <button v-if="index > 0" @click="go(chapters[index - 1]!.id)">← {{ chapters[index - 1]!.title }}</button>
        <span />
        <button v-if="index < chapters.length - 1" @click="go(chapters[index + 1]!.id)">
          {{ chapters[index + 1]!.title }} →
        </button>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.wiki {
  display: flex;
  height: 100%;
  min-height: 0;
}
aside {
  display: flex;
  flex-direction: column;
  width: 210px;
  flex: none;
  padding: 12px 10px;
  border-right: 1px solid var(--line);
  background: var(--surface-2);
  overflow-y: auto;
}
.search {
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
  font-size: 13px;
}
.progress {
  margin: 10px 2px 4px;
  font-size: 12px;
  color: var(--muted);
}
.bar {
  display: block;
  height: 4px;
  margin-top: 4px;
  border-radius: 2px;
  background: var(--line);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--sky-strong);
}
h4 {
  margin: 12px 4px 4px;
  font-size: 11px;
  color: var(--faint);
  letter-spacing: 0.02em;
}
.ch {
  display: flex;
  gap: 6px;
  width: 100%;
  padding: 6px 6px;
  border: 0;
  border-radius: 6px;
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ch:hover {
  background: var(--sky-soft);
}
.ch.on {
  background: var(--surface);
  font-weight: 700;
  box-shadow: inset 0 0 0 1px var(--sky-strong);
}
.ch small {
  display: block;
  font-size: 11px;
  color: var(--muted);
}
.mark {
  width: 12px;
  flex: none;
  color: var(--sky-strong);
  font-weight: 800;
}
.ch.learned .mark {
  color: var(--ok);
}
.empty {
  font-size: 12px;
  color: var(--faint);
}
article {
  flex: 1;
  min-width: 0;
  padding: 14px 26px 40px;
  overflow-y: auto;
  line-height: 1.7;
  font-size: 15px;
}
.crumb {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}
h1 {
  font-size: 22px;
  margin: 4px 0 16px;
}
pre {
  padding: 12px 14px;
  background: var(--surface-2);
  border-radius: 8px;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.55;
  overflow-x: auto;
}
code {
  font-family: var(--mono);
  color: var(--code);
  font-size: 0.92em;
}
.tip,
.warn {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 14px;
}
.warn {
  background: var(--warn-soft);
}
table {
  border-collapse: collapse;
  width: 100%;
}
td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}
td:first-child {
  white-space: nowrap;
}
ul,
ol {
  padding-left: 22px;
}
.check {
  margin-top: 26px;
  padding: 14px 16px;
  border: 1px solid var(--sky-strong);
  border-radius: var(--radius);
  background: var(--surface);
}
.check.done {
  border-color: var(--ok);
}
.check h3 {
  margin: 0 0 6px;
  font-size: 15px;
}
.badge {
  margin-left: 6px;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--ok-soft);
  color: var(--ok);
  font-size: 12px;
}
.check > p {
  margin: 0 0 8px;
}
.choices {
  display: grid;
  gap: 6px;
}
.choices button {
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}
.choices button:hover {
  border-color: var(--sky-strong);
}
.choices button.right {
  border-color: var(--ok);
  background: var(--ok-soft);
}
.choices button.wrong {
  border-color: var(--devil);
  background: var(--devil-soft);
}
.explain {
  margin: 10px 0 0 !important;
  font-size: 14px;
}
.explain.ok {
  color: var(--ok);
}
.explain.bad {
  color: var(--devil);
}
.why {
  margin: 10px 0 0 !important;
  font-size: 12px;
  color: var(--muted);
}
.pager {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: 22px;
}
.pager button {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.related {
  margin-top: 22px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--sky-soft);
}
.related h3 {
  margin: 0 0 8px;
  font-size: 14px;
}
.related p {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
}
.ref-link {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--code);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.ref-link code {
  font-family: var(--mono);
}
</style>
