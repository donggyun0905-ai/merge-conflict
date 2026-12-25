<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { latestReviews, prChecks, readPrs } from '../../pr/engine'
import type { Pr } from '../../pr/engine'
import { readAt } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'

/**
 * PR: the pull requests of the open repository (pr/engine.ts), as a code host shows them. Making one
 * runs `gh pr create` in the shell (the `create` event), so it is the same as typing it. A comment
 * shows the line it is about, from the PR's head.
 */
const props = defineProps<{ ws: Workspace; tick: number; dir: string; branch: string }>()
const emit = defineEmits<{ create: [title: string, body: string] }>()

const prs = ref<Pr[]>([])
const picked = ref<number | null>(null)
const checks = ref('')
const codeLines = ref<Record<string, string>>({})
const title = ref('')
const body = ref('')

async function load() {
  prs.value = [...(await readPrs(props.ws.disk))].filter((p) => p.dir === props.dir).reverse()
  const mine = prs.value.find((p) => p.branch === props.branch)
  if (picked.value === null || !prs.value.some((p) => p.number === picked.value))
    picked.value = (mine ?? prs.value[0])?.number ?? null
  await loadDetail()
}

const pr = computed(() => prs.value.find((p) => p.number === picked.value) ?? null)
const hasPr = computed(() => prs.value.some((p) => p.branch === props.branch))
const comments = computed(() =>
  (pr.value?.reviews ?? []).flatMap((r) => r.comments.map((c) => ({ ...c, from: r.from }))),
)

async function loadDetail() {
  const p = pr.value
  if (!p) return
  checks.value = (await prChecks(props.ws.disk, p)).text
  const lines: Record<string, string> = {}
  for (const c of comments.value) {
    if (!c.file || !c.line) continue
    const text = await readAt(props.ws.disk.fs, p.dir, p.sha, c.file)
    lines[`${c.file}:${c.line}`] = text?.split('\n')[c.line - 1] ?? ''
  }
  codeLines.value = lines
}

onMounted(load)
watch(() => [props.tick, props.dir, props.branch], load)
watch(picked, loadDetail)

function create() {
  if (!title.value.trim()) return
  emit('create', title.value.trim(), body.value.trim())
  title.value = ''
  body.value = ''
}
</script>

<template>
  <div class="prs">
    <aside>
      <form v-if="branch && branch !== 'main' && !hasPr" class="new" @submit.prevent="create">
        <b>{{ branch }} → main</b>
        <input v-model="title" placeholder="제목 (커밋 메시지 규칙처럼 fix: …)" />
        <textarea v-model="body" rows="3" placeholder="무엇을 왜 바꿨는지" />
        <button :disabled="!title.trim()">PR 만들기</button>
        <small>push 한 브랜치만 PR 이 돼요.</small>
      </form>
      <p v-if="!prs.length" class="empty">이 저장소에는 PR 이 없어요.</p>
      <button
        v-for="p in prs"
        :key="p.number"
        class="item"
        :class="{ on: p.number === picked }"
        @click="picked = p.number"
      >
        <span class="badge" :class="p.state">{{ p.state === 'approved' ? '승인됨' : '열림' }}</span>
        <b>{{ p.title }}</b>
        <small>#{{ p.number }} · {{ p.branch }}</small>
      </button>
    </aside>
    <section v-if="pr" class="detail">
      <header>
        <h3>{{ pr.title }} #{{ pr.number }}</h3>
        <span class="badge" :class="pr.state">{{ pr.state === 'approved' ? '승인됨' : '열림' }}</span>
      </header>
      <p class="meta">
        {{ pr.branch }} → main · {{ pr.sha.slice(0, 7) }}
        <template v-if="pr.state === 'approved'"> · 머지는 팀장이 해요</template>
      </p>
      <p class="body">{{ pr.body || '(본문 없음)' }}</p>
      <h4>리뷰</h4>
      <p v-for="r in latestReviews(pr)" :key="r.from" class="review">
        <span class="badge" :class="r.state">{{ r.state === 'approved' ? '승인' : '변경 요청' }}</span>
        <b>{{ r.from }}</b> {{ r.summary }}
      </p>
      <h4>코멘트</h4>
      <p v-if="!comments.length" class="empty">코멘트가 없어요.</p>
      <div v-for="(c, i) in comments" :key="i" class="comment" :class="{ resolved: c.resolved }">
        <div class="where">
          <b>{{ c.from }}</b> · {{ c.file ? `${c.file}${c.line ? `:${c.line}` : ''}` : '커밋 메시지' }}
          <span v-if="c.resolved" class="badge">해결됨</span>
        </div>
        <!-- After a fix the line can be gone (a shorter file): a bare number says nothing. -->
        <pre v-if="c.file && c.line && codeLines[`${c.file}:${c.line}`]?.trim()" class="code"
          >{{ c.line }}  {{ codeLines[`${c.file}:${c.line}`] }}</pre>
        <p class="text">{{ c.text }}</p>
      </div>
      <h4>체크 (CI)</h4>
      <pre class="checks">{{ checks }}</pre>
      <p class="cli">
        터미널에서는 <code>gh pr view {{ pr.number }} --comments</code> · <code>gh pr checks {{ pr.number }}</code
        >. 고친 커밋을 같은 브랜치에 push 하면 다시 리뷰해요.
      </p>
    </section>
  </div>
</template>

<style scoped>
.prs {
  display: flex;
  height: 100%;
  min-height: 0;
}
aside {
  width: 290px;
  flex: none;
  overflow: auto;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
  padding: 8px;
}
.new {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  margin-bottom: 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
}
.new input,
.new textarea {
  font: inherit;
  padding: 4px 6px;
  border: 1px solid var(--line);
  border-radius: 4px;
}
.new small,
.empty,
.meta,
.item small {
  color: var(--muted);
  font-size: 12px;
}
.item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.item.on {
  background: var(--sky-soft);
}
.detail {
  flex: 1;
  overflow: auto;
  padding: 12px 16px;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
}
h3 {
  margin: 0;
  font-size: 15px;
}
h4 {
  margin: 14px 0 6px;
  font-size: 13px;
}
.body {
  white-space: pre-wrap;
}
.badge {
  display: inline-block;
  align-self: flex-start;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  border: 1px solid var(--line);
  background: #fff;
}
.badge.approved {
  background: var(--sky-soft);
  border-color: #8fcdf0;
}
.badge.changes {
  background: #121417;
  color: #fff;
  border-color: #121417;
}
.review {
  margin: 4px 0;
}
.review .badge {
  margin-right: 6px;
}
.comment {
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 8px;
  margin-bottom: 8px;
  background: #fff;
}
.comment.resolved {
  opacity: 0.6;
}
.where {
  font-size: 12px;
}
.text {
  margin: 6px 0 0;
  white-space: pre-wrap;
}
pre {
  margin: 6px 0 0;
  padding: 6px 8px;
  background: #0e1217;
  color: #dfe8ef;
  border-radius: 6px;
  font-size: 12px;
  white-space: pre-wrap;
}
button {
  font: inherit;
}
.new button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--sky-soft);
  cursor: pointer;
}
.cli {
  margin-top: 16px;
  font-size: 12px;
  color: var(--muted);
}
code {
  background: #f0f3f6;
  padding: 1px 4px;
  border-radius: 4px;
}
</style>
