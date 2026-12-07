<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { plainText } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import {
  commitFiles,
  foldDiff,
  historyGraph,
  refsView,
  repoRoot,
  repoStatus,
  shellWord,
  workingDiff,
} from '../../terminal/gitView'
import type { CommitFile, DiffView, FileChange, Graph, GraphCommit, RefsView, RepoStatus } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'

/**
 * Source control: what changed, the commit graph and the branches, as a GUI client shows them.
 * Every button runs a real `git` command in the shell (shown at the bottom and in the console
 * tab), so it is the same engine as the terminal and missions see it the same way.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace

const MODES = [
  { id: 'changes', label: '변경 사항', hint: '스테이징 · 커밋' },
  { id: 'history', label: '기록', hint: '커밋 그래프' },
  { id: 'branches', label: '브랜치', hint: '브랜치 · 태그 · stash' },
  { id: 'cli', label: 'git 콘솔', hint: '명령으로 직접' },
]
const mode = ref('changes')

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)

const dir = ref<string | null>(null)
const status = ref<RepoStatus | null>(null)
const graph = ref<Graph | null>(null)
const refs = ref<RefsView | null>(null)
const busy = ref(false)
const lastCommand = ref('')
const lastOutput = ref('')

interface ConsoleEntry {
  id: number
  cmd: string
  out: string
}
const consoleLog = ref<ConsoleEntry[]>([])
let nextId = 0

/** Run one shell line in the repository folder, keep its output, then read everything again. */
async function run(line: string): Promise<string> {
  if (!dir.value || busy.value) return ''
  busy.value = true
  const back = ws.cwd
  ws.cwd = dir.value
  buffer = ''
  try {
    await shell.run(line)
  } finally {
    // The terminal keeps the folder it was in (unless the command itself moved it).
    if (ws.cwd === dir.value) ws.cwd = back
    busy.value = false
  }
  const out = plainText(buffer).replace(/\r/g, '').trimEnd()
  lastCommand.value = line
  lastOutput.value = out
  consoleLog.value.push({ id: nextId++, cmd: line, out })
  await refresh()
  return out
}
const gitLine = (...args: string[]) => `git ${args.map(shellWord).join(' ')}`
const runGit = (...args: string[]) => run(gitLine(...args))

async function refresh() {
  dir.value = await repoRoot(ws)
  if (!dir.value) return
  const fs = ws.disk.fs
  status.value = await repoStatus(fs, dir.value)
  graph.value = await historyGraph(fs, dir.value)
  refs.value = await refsView(ws, dir.value)
  if (selectedFile.value) await showFile(selectedFile.value.file, selectedFile.value.staged)
  if (selectedCommit.value) {
    const still = graph.value.commits.find((c) => c.oid === selectedCommit.value!.oid)
    if (still) await pickCommit(still)
    else selectedCommit.value = null
  }
}

onMounted(refresh)
watch(
  () => props.active,
  (on) => on && void refresh(),
)

// ---- changes ----

const staged = computed(() => status.value?.files.filter((f) => f.staged && !f.conflicted) ?? [])
const unstaged = computed(() => status.value?.files.filter((f) => f.unstaged && !f.conflicted) ?? [])
const conflicted = computed(() => status.value?.files.filter((f) => f.conflicted) ?? [])
const selectedFile = ref<{ file: string; staged: boolean } | null>(null)
const fileDiff = ref<DiffView | null>(null)
const message = ref('')
const amend = ref(false)
const confirmDiscard = ref<string | null>(null)

async function showFile(file: string, isStaged: boolean) {
  if (!dir.value) return
  selectedFile.value = { file, staged: isStaged }
  fileDiff.value = await workingDiff(ws.disk.fs, dir.value, file, isStaged)
}

const label: Record<string, string> = { A: '새 파일', M: '수정', D: '삭제', '?': '새 파일 (추적 안 함)', U: '충돌' }

async function discard(f: FileChange) {
  if (confirmDiscard.value !== f.file) {
    confirmDiscard.value = f.file
    return
  }
  confirmDiscard.value = null
  if (f.unstaged === '?') await run(`rm ${shellWord(f.file)}`)
  else await runGit('restore', f.file)
  if (selectedFile.value?.file === f.file) selectedFile.value = null
}

async function commit() {
  const text = message.value.trim()
  if (!text && !amend.value) return
  const args = ['commit']
  if (amend.value) args.push('--amend')
  if (text) args.push('-m', text)
  else args.push('--no-edit')
  const out = await runGit(...args)
  if (/^\[/.test(out)) {
    message.value = ''
    amend.value = false
    selectedFile.value = null
  }
}

// ---- history ----

const ROW = 28
const LANE = 16
const laneColors = ['#2f8fd0', '#111418', '#7fb8da', '#6b7785', '#a9c9dc', '#3d4650']
const laneColor = (i: number) => laneColors[i % laneColors.length]!
const x = (col: number) => 12 + col * LANE
const y = (row: number) => ROW / 2 + row * ROW

function edgePath(points: [number, number][]): string {
  let d = `M ${x(points[0]![0])} ${y(points[0]![1])}`
  for (let i = 1; i < points.length; i++) {
    const [c0, r0] = points[i - 1]!
    const [c1, r1] = points[i]!
    if (c0 === c1) d += ` L ${x(c1)} ${y(r1)}`
    else {
      // Bend within one row, then run straight.
      const bend = Math.min(r1, r0 + 1)
      const mid = (y(r0) + y(bend)) / 2
      d += ` C ${x(c0)} ${mid} ${x(c1)} ${mid} ${x(c1)} ${y(bend)}`
      if (bend !== r1) d += ` L ${x(c1)} ${y(r1)}`
    }
  }
  return d
}

const selectedCommit = ref<GraphCommit | null>(null)
const commitDetail = ref<CommitFile[]>([])
const openCommitFile = ref<string | null>(null)
const refName = ref('')
const refKind = ref<'branch' | 'tag' | null>(null)
const confirmReset = ref(false)

async function pickCommit(c: GraphCommit) {
  if (!dir.value) return
  if (selectedCommit.value?.oid !== c.oid) {
    openCommitFile.value = null
    refKind.value = null
    confirmReset.value = false
  }
  selectedCommit.value = c
  commitDetail.value = await commitFiles(ws.disk.fs, dir.value, c.oid)
  if (commitDetail.value.length === 1) openCommitFile.value = commitDetail.value[0]!.file
}

const when = (t: number) => {
  const d = new Date(t * 1000)
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const short = (oid: string) => oid.slice(0, 7)

async function makeRef() {
  const name = refName.value.trim()
  if (!name || !selectedCommit.value) return
  const at = short(selectedCommit.value.oid)
  const out = refKind.value === 'tag' ? await runGit('tag', name, at) : await runGit('branch', name, at)
  if (!/fatal|error/.test(out)) {
    refName.value = ''
    refKind.value = null
  }
}

async function resetHere() {
  if (!selectedCommit.value) return
  if (!confirmReset.value) {
    confirmReset.value = true
    return
  }
  confirmReset.value = false
  await runGit('reset', '--hard', short(selectedCommit.value.oid))
}

const isHead = computed(() => selectedCommit.value?.oid === graph.value?.head)

// ---- branches ----

const newBranch = ref('')
const renaming = ref<string | null>(null)
const renameTo = ref('')
const stashMessage = ref('')
const confirmDelete = ref<string | null>(null)

async function createBranch() {
  const name = newBranch.value.trim()
  if (!name) return
  const out = await runGit('switch', '-c', name)
  if (!/fatal|error/.test(out)) newBranch.value = ''
}
function startRename(name: string) {
  renaming.value = name
  renameTo.value = name
}
async function rename(from: string) {
  const to = renameTo.value.trim()
  if (!to || to === from) return (renaming.value = null)
  const out = await runGit('branch', '-m', from, to)
  if (!/fatal|error/.test(out)) renaming.value = null
}
async function removeBranch(name: string) {
  if (confirmDelete.value !== name) {
    confirmDelete.value = name
    return
  }
  confirmDelete.value = null
  await runGit('branch', '-d', name)
}
async function stashPush() {
  const m = stashMessage.value.trim()
  await (m ? runGit('stash', 'push', '-m', m) : runGit('stash'))
  stashMessage.value = ''
}
const current = computed(() => refs.value?.branches.find((b) => b.current) ?? null)

// ---- console ----

const input = ref('')
const history: string[] = []
let historyAt = -1
const logBox = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)

async function submit(line = input.value) {
  const text = line.trim()
  if (!text) return
  history.unshift(text)
  historyAt = -1
  input.value = ''
  if (text === 'clear') {
    consoleLog.value = []
    return
  }
  if (!/^git(\s|$)/.test(text)) {
    consoleLog.value.push({ id: nextId++, cmd: text, out: '이 콘솔은 git 명령만 받아요. 다른 명령은 터미널에서 해요.' })
    return
  }
  await run(text)
}
function recall(step: number) {
  historyAt = Math.max(-1, Math.min(history.length - 1, historyAt + step))
  input.value = historyAt < 0 ? '' : history[historyAt]!
}
watch(
  () => consoleLog.value.length,
  async () => {
    await nextTick()
    logBox.value?.scrollTo({ top: logBox.value.scrollHeight })
  },
)
watch(
  () => props.active && mode.value === 'cli',
  async (on) => {
    if (!on) return
    await nextTick()
    field.value?.focus()
  },
)

const isError = (out: string) => /^(fatal|error)|CONFLICT|\[rejected\]/m.test(out)

/** Type a line in the console (tests use this). */
function command(line: string) {
  mode.value = 'cli'
  return submit(line)
}
defineExpose({ command, mode, refresh })
</script>

<template>
  <DbModeTabs
    v-model="mode"
    :modes="MODES"
    note="버튼은 모두 실제 git 명령으로 실행돼요. 아래 줄과 git 콘솔 탭에서 어떤 명령이었는지 볼 수 있어요."
  >
    <div class="git">
      <p v-if="!dir" class="empty">
        이 폴더에는 git 저장소가 없어요. 터미널에서 git init 이나 cd 로 저장소에 들어가 보세요.
      </p>

      <!-- changes -->
      <div v-else-if="mode === 'changes' && status" class="split">
        <aside class="side">
          <header class="bar">
            <span class="branch">{{ status.branch }}</span>
            <button class="ghost" :disabled="busy" @click="refresh">새로 읽기</button>
          </header>

          <section v-if="status.merging" class="merging">
            <p>
              <b>{{ short(status.merging) }}</b> 를 합치는 중이에요.
              {{
                conflicted.length
                  ? '충돌을 고친 파일은 해결됨으로 표시하고 커밋해요.'
                  : '모든 충돌을 해결했어요. 커밋하면 끝나요.'
              }}
            </p>
            <button class="ghost" :disabled="busy" @click="runGit('merge', '--abort')">합치기 취소</button>
          </section>

          <section v-if="conflicted.length" class="group">
            <h3>
              충돌 <small>{{ conflicted.length }}</small>
            </h3>
            <ul>
              <li v-for="f in conflicted" :key="f.file" :class="{ on: selectedFile?.file === f.file }">
                <button class="name" @click="showFile(f.file, false)"><i class="tag u">U</i>{{ f.file }}</button>
                <span class="acts">
                  <button @click="ws.openFile(`${dir}/${f.file}`)">편집기</button>
                  <button :disabled="busy" @click="runGit('add', f.file)">해결됨</button>
                </span>
              </li>
            </ul>
          </section>

          <section class="group">
            <h3>
              스테이징됨 <small>{{ staged.length }}</small>
              <button v-if="staged.length" class="ghost" :disabled="busy" @click="runGit('restore', '--staged', '.')">
                모두 내리기
              </button>
            </h3>
            <ul>
              <li
                v-for="f in staged"
                :key="f.file"
                :class="{ on: selectedFile?.file === f.file && selectedFile.staged }"
              >
                <button class="name" :title="label[f.staged!]" @click="showFile(f.file, true)">
                  <i class="tag" :class="f.staged!.toLowerCase()">{{ f.staged }}</i>{{ f.file }}
                </button>
                <span class="acts">
                  <button :disabled="busy" @click="runGit('restore', '--staged', f.file)">내리기</button>
                </span>
              </li>
            </ul>
          </section>

          <section class="group">
            <h3>
              변경됨 <small>{{ unstaged.length }}</small>
              <button v-if="unstaged.length" class="ghost" :disabled="busy" @click="runGit('add', '.')">
                모두 올리기
              </button>
            </h3>
            <ul>
              <li
                v-for="f in unstaged"
                :key="f.file"
                :class="{ on: selectedFile?.file === f.file && !selectedFile.staged }"
              >
                <button class="name" :title="label[f.unstaged!]" @click="showFile(f.file, false)">
                  <i class="tag" :class="f.unstaged === '?' ? 'n' : f.unstaged!.toLowerCase()">{{
                    f.unstaged === '?' ? 'U' : f.unstaged
                  }}</i>{{ f.file }}
                </button>
                <span class="acts">
                  <button :class="{ warn: confirmDiscard === f.file }" :disabled="busy" @click="discard(f)">
                    {{ confirmDiscard === f.file ? '정말 버리기' : '버리기' }}
                  </button>
                  <button :disabled="busy" @click="runGit('add', f.file)">올리기</button>
                </span>
              </li>
            </ul>
            <p v-if="!unstaged.length && !staged.length && !conflicted.length" class="hint">
              바뀐 파일이 없어요. 작업 폴더가 깨끗해요.
            </p>
          </section>

          <form class="commit" @submit.prevent="commit">
            <textarea
              v-model="message"
              rows="3"
              :placeholder="
                amend ? '비워 두면 메시지는 그대로 두고 내용만 고쳐요' : '커밋 메시지 (예: fix: 미세먼지 등급 경계값)'
              "
              @keydown.ctrl.enter.prevent="commit"
            />
            <label><input v-model="amend" type="checkbox" /> 마지막 커밋 고치기 (--amend)</label>
            <button
              class="primary"
              :disabled="busy || (!message.trim() && !amend) || (!staged.length && !amend && !status.merging)"
            >
              {{ amend ? '마지막 커밋 고치기' : `${status.branch} 에 커밋` }}
            </button>
          </form>
        </aside>

        <section class="main">
          <template v-if="selectedFile && fileDiff">
            <header class="bar">
              <b class="path">{{ selectedFile.file }}</b>
              <span class="dim">{{
                selectedFile.staged ? '스테이징된 내용 (HEAD → 인덱스)' : '아직 안 올린 내용'
              }}</span>
              <span class="count"
                ><b>+{{ fileDiff.add }}</b> −{{ fileDiff.del }}</span
              >
            </header>
            <div class="diff">
              <div
                v-for="(r, i) in foldDiff(fileDiff.ops)"
                :key="i"
                class="line"
                :class="r.t === 'fold' ? 'fold' : `op${r.t === '+' ? 'a' : r.t === '-' ? 'd' : 'c'}`"
              >
                <template v-if="r.t === 'fold'">… 바뀌지 않은 {{ r.n }}줄</template>
                <template v-else
                  ><span class="mark">{{ r.t }}</span
                  >{{ r.s }}</template
                >
              </div>
              <p v-if="!fileDiff.ops.length" class="hint">빈 파일이에요.</p>
            </div>
          </template>
          <p v-else class="empty">왼쪽에서 파일을 고르면 바뀐 줄을 보여 줘요.</p>
        </section>
      </div>

      <!-- history -->
      <div v-else-if="mode === 'history' && graph" class="split wide">
        <section class="graphBox">
          <div class="graphInner" :style="{ height: `${graph.commits.length * ROW}px` }">
            <svg :width="x(graph.width) + 4" :height="graph.commits.length * ROW" class="lines" aria-hidden="true">
              <path
                v-for="(e, i) in graph.edges"
                :key="i"
                :d="edgePath(e.points)"
                :stroke="laneColor(e.lane)"
                stroke-width="2"
                fill="none"
              />
              <circle
                v-for="(c, r) in graph.commits"
                :key="c.oid"
                :cx="x(c.col)"
                :cy="y(r)"
                :r="c.oid === graph.head ? 6 : 4.5"
                :fill="c.oid === graph.head ? '#8fcdf0' : '#fff'"
                :stroke="laneColor(c.col)"
                stroke-width="2"
              />
            </svg>
            <ul class="rows" :style="{ paddingLeft: `${x(graph.width) + 8}px` }">
              <li
                v-for="c in graph.commits"
                :key="c.oid"
                :class="{ on: selectedCommit?.oid === c.oid }"
                :style="{ height: `${ROW}px` }"
              >
                <button @click="pickCommit(c)">
                  <span
                    v-for="r in c.refs"
                    :key="r"
                    class="ref"
                    :class="{ cur: r === graph.branch, tagref: r.startsWith('tag:') }"
                    >{{ r }}</span
                  >
                  <span class="title">{{ c.title }}</span>
                  <span class="meta">{{ c.author }} · {{ short(c.oid) }}</span>
                </button>
              </li>
            </ul>
          </div>
        </section>

        <section class="main detail">
          <template v-if="selectedCommit">
            <header class="commitHead">
              <h3>{{ selectedCommit.title }}</h3>
              <pre v-if="selectedCommit.message !== selectedCommit.title" class="body">{{
                selectedCommit.message.split('\n').slice(1).join('\n').trim()
              }}</pre>
              <p class="dim">
                {{ selectedCommit.author }} · {{ when(selectedCommit.time) }} ·
                <code>{{ short(selectedCommit.oid) }}</code>
                <template v-if="selectedCommit.parents.length > 1">
                  · 합친 커밋 ({{ selectedCommit.parents.map(short).join(' + ') }})</template
                >
              </p>
            </header>
            <div class="actions">
              <button
                :disabled="busy || selectedCommit.parents.length > 1"
                @click="runGit('revert', short(selectedCommit.oid))"
              >
                되돌리는 커밋 (revert)
              </button>
              <button
                :disabled="busy || isHead || selectedCommit.parents.length > 1"
                @click="runGit('cherry-pick', short(selectedCommit.oid))"
              >
                {{ graph.branch }} 로 가져오기 (cherry-pick)
              </button>
              <button :disabled="busy" @click="refKind = refKind === 'branch' ? null : 'branch'">여기서 브랜치</button>
              <button :disabled="busy" @click="refKind = refKind === 'tag' ? null : 'tag'">태그 달기</button>
              <button :class="{ warn: confirmReset }" :disabled="busy || isHead" @click="resetHere">
                {{ confirmReset ? '이후 커밋이 사라져요. 정말 reset --hard' : '여기로 reset --hard' }}
              </button>
            </div>
            <form v-if="refKind" class="inline" @submit.prevent="makeRef">
              <input
                v-model="refName"
                :placeholder="refKind === 'tag' ? '태그 이름 (예: v1.2.0)' : '브랜치 이름 (예: fix/dust-grade)'"
              />
              <button class="primary" :disabled="busy || !refName.trim()">만들기</button>
            </form>
            <ul class="files">
              <li v-for="f in commitDetail" :key="f.file">
                <button
                  class="fileRow"
                  :class="{ on: openCommitFile === f.file }"
                  @click="openCommitFile = openCommitFile === f.file ? null : f.file"
                >
                  <i class="tag" :class="f.change.toLowerCase()">{{ f.change }}</i>
                  <span class="path">{{ f.file }}</span>
                  <span class="count"
                    ><b>+{{ f.diff.add }}</b> −{{ f.diff.del }}</span
                  >
                </button>
                <div v-if="openCommitFile === f.file" class="diff">
                  <div
                    v-for="(r, i) in foldDiff(f.diff.ops)"
                    :key="i"
                    class="line"
                    :class="r.t === 'fold' ? 'fold' : `op${r.t === '+' ? 'a' : r.t === '-' ? 'd' : 'c'}`"
                  >
                    <template v-if="r.t === 'fold'">… 바뀌지 않은 {{ r.n }}줄</template>
                    <template v-else
                      ><span class="mark">{{ r.t }}</span
                      >{{ r.s }}</template
                    >
                  </div>
                </div>
              </li>
              <li v-if="!commitDetail.length" class="hint">
                이 커밋은 파일을 바꾸지 않았어요 (합친 커밋은 따로 보여 주지 않아요).
              </li>
            </ul>
          </template>
          <p v-else class="empty">커밋을 고르면 무엇이 바뀌었는지와 할 수 있는 일을 보여 줘요.</p>
        </section>
      </div>

      <!-- branches -->
      <div v-else-if="mode === 'branches' && refs" class="refs">
        <section class="col">
          <form class="inline" @submit.prevent="createBranch">
            <input v-model="newBranch" placeholder="새 브랜치 이름 (예: feat/alert)" />
            <button class="primary" :disabled="busy || !newBranch.trim()">만들고 이동</button>
          </form>
          <ul class="branches">
            <li v-for="b in refs.branches" :key="b.name" :class="{ cur: b.current }">
              <div class="row1">
                <template v-if="renaming === b.name">
                  <form class="inline grow" @submit.prevent="rename(b.name)">
                    <input v-model="renameTo" />
                    <button class="primary" :disabled="busy">바꾸기</button>
                    <button type="button" @click="renaming = null">취소</button>
                  </form>
                </template>
                <template v-else>
                  <b class="bname">{{ b.name }}</b>
                  <span v-if="b.current" class="pill dark">지금 브랜치</span>
                  <span v-if="b.pushed === 'same'" class="pill">push 됨</span>
                  <span v-else-if="b.pushed === 'behind'" class="pill">push 뒤 새 커밋</span>
                  <span v-if="b.name !== 'main'" class="dim">main 보다 {{ b.ahead }}개 앞 · {{ b.behind }}개 뒤</span>
                </template>
              </div>
              <p class="tip">
                <code>{{ short(b.oid) }}</code> {{ b.title }}
              </p>
              <div class="acts">
                <button v-if="!b.current" :disabled="busy" @click="runGit('switch', b.name)">이동</button>
                <button v-if="!b.current && current" :disabled="busy" @click="runGit('merge', b.name)">
                  {{ current.name }} 에 합치기
                </button>
                <button v-if="!b.current && current" :disabled="busy" @click="runGit('rebase', b.name)">
                  {{ current.name }} 를 이 위로 rebase
                </button>
                <button v-if="b.current" :disabled="busy" @click="runGit('push', 'origin', b.name)">push</button>
                <button
                  v-if="b.current && b.pushed === 'behind'"
                  :disabled="busy"
                  @click="runGit('push', 'origin', b.name, '--force-with-lease')"
                >
                  push --force-with-lease
                </button>
                <button v-if="b.name !== 'main'" :disabled="busy" @click="startRename(b.name)">이름 바꾸기</button>
                <button
                  v-if="!b.current && b.name !== 'main'"
                  :class="{ warn: confirmDelete === b.name }"
                  :disabled="busy"
                  @click="removeBranch(b.name)"
                >
                  {{ confirmDelete === b.name ? '정말 지우기' : '지우기' }}
                </button>
              </div>
            </li>
          </ul>
        </section>
        <section class="col narrow">
          <h3>태그</h3>
          <ul class="plain">
            <li v-for="t in refs.tags" :key="t.name">
              <b>{{ t.name }}</b> <code>{{ short(t.oid) }}</code>
              <button class="ghost" :disabled="busy" @click="runGit('tag', '-d', t.name)">지우기</button>
            </li>
            <li v-if="!refs.tags.length" class="hint">태그가 없어요. 기록 탭에서 커밋을 골라 달 수 있어요.</li>
          </ul>
          <h3>stash</h3>
          <form class="inline" @submit.prevent="stashPush">
            <input v-model="stashMessage" placeholder="메모 (비워도 돼요)" />
            <button class="primary" :disabled="busy">지금 변경 넣어 두기</button>
          </form>
          <ul class="plain">
            <li v-for="(s, i) in refs.stashes" :key="s">
              <span class="grow">{{ s }}</span>
              <button v-if="i === 0" class="ghost" :disabled="busy" @click="runGit('stash', 'pop')">
                꺼내기 (pop)
              </button>
            </li>
            <li v-if="!refs.stashes.length" class="hint">넣어 둔 변경이 없어요.</li>
          </ul>
        </section>
      </div>

      <!-- console -->
      <div v-else-if="mode === 'cli'" class="console">
        <div ref="logBox" class="log">
          <p class="note">
            git 명령을 직접 쳐요. 위 탭의 버튼이 실행한 명령도 여기에 쌓여요. ↑/↓ 로 이전 명령, clear 로 지우기.
          </p>
          <div v-for="e in consoleLog" :key="e.id" class="entry">
            <p class="cmd"><span class="ps">$</span> {{ e.cmd }}</p>
            <pre v-if="e.out" :class="{ err: isError(e.out) }">{{ e.out }}</pre>
          </div>
        </div>
        <form class="prompt" @submit.prevent="submit()">
          <span class="ps">{{ status?.branch ?? '' }} $</span>
          <input
            ref="field"
            v-model="input"
            spellcheck="false"
            autocomplete="off"
            aria-label="git 명령"
            placeholder="git log --oneline --graph --all"
            @keydown.up.prevent="recall(1)"
            @keydown.down.prevent="recall(-1)"
          />
        </form>
      </div>

      <footer v-if="dir && mode !== 'cli'" class="foot" :class="{ err: isError(lastOutput) }">
        <template v-if="lastCommand">
          <code>$ {{ lastCommand }}</code>
          <span class="out">{{ lastOutput.split('\n').slice(-1)[0] }}</span>
        </template>
        <span v-else class="dim">{{ dir }}</span>
      </footer>
    </div>
  </DbModeTabs>
</template>

<style scoped>
.git {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  background: #fff;
  color: #111418;
  font-size: 13px;
}
.empty {
  margin: 0;
  padding: 28px;
  color: #6b7785;
}
.hint {
  margin: 6px 0;
  color: #6b7785;
  font-size: 12px;
}
.dim {
  color: #6b7785;
  font-size: 12px;
}
button {
  padding: 3px 9px;
  border: 1px solid #c9d6e1;
  border-radius: 5px;
  background: #fff;
  color: #111418;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #2f8fd0;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button:focus-visible,
input:focus-visible,
textarea:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 1px;
}
button.primary {
  border-color: #111418;
  background: #111418;
  color: #8fcdf0;
  font-weight: 700;
}
button.ghost {
  border-color: transparent;
  background: none;
  color: #2f8fd0;
}
button.warn {
  border-color: #111418;
  background: #e4f2fb;
  font-weight: 700;
}
input,
textarea {
  box-sizing: border-box;
  padding: 5px 8px;
  border: 1px solid #c9d6e1;
  border-radius: 5px;
  font: inherit;
}
code,
pre,
.diff,
.path,
.bname {
  font-family: 'JetBrains Mono', 'D2Coding', Consolas, monospace;
}

.split {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  min-height: 0;
}
.split.wide {
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
}
.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  border-right: 1px solid #e1e8ee;
  background: #f6f9fb;
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid #e1e8ee;
}
.bar .count {
  margin-left: auto;
}
.branch {
  padding: 1px 8px;
  border-radius: 10px;
  background: #111418;
  color: #8fcdf0;
  font-weight: 700;
  font-size: 12px;
}
.bar .ghost {
  margin-left: auto;
}
.merging {
  margin: 8px;
  padding: 8px 10px;
  border-left: 3px solid #111418;
  background: #e4f2fb;
}
.merging p {
  margin: 0 0 6px;
}
.group {
  padding: 6px 10px;
}
.group h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0;
  font-size: 12px;
}
.group h3 small {
  color: #6b7785;
  font-weight: 400;
}
.group h3 .ghost {
  margin-left: auto;
}
.group ul,
.files,
.plain,
.branches,
.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}
.group li {
  display: flex;
  align-items: center;
  gap: 4px;
  border-radius: 5px;
}
.group li.on {
  background: #e4f2fb;
}
.group li .name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  border: 0;
  background: none;
  text-align: left;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.group li .acts {
  display: none;
  gap: 3px;
}
.group li:hover .acts,
.group li.on .acts,
.group li:focus-within .acts {
  display: flex;
}
.tag {
  display: inline-block;
  width: 16px;
  margin-right: 6px;
  border-radius: 3px;
  background: #e1e8ee;
  color: #3d4650;
  font-style: normal;
  font-weight: 700;
  font-size: 11px;
  text-align: center;
}
.tag.a,
.tag.n {
  background: #8fcdf0;
  color: #111418;
}
.tag.d {
  background: #6b7785;
  color: #fff;
}
.tag.u {
  background: #111418;
  color: #8fcdf0;
}
.commit {
  display: grid;
  gap: 6px;
  margin-top: auto;
  padding: 10px;
  border-top: 1px solid #e1e8ee;
}
.commit textarea {
  resize: vertical;
}
.commit label {
  color: #3d4650;
  font-size: 12px;
}
.main {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
}
.diff {
  padding: 6px 0;
  font-size: 12px;
  line-height: 1.55;
}
.line {
  padding: 0 12px 0 0;
  white-space: pre-wrap;
  word-break: break-all;
}
.mark {
  display: inline-block;
  width: 22px;
  color: #6b7785;
  text-align: center;
  user-select: none;
}
.opa {
  background: #e4f2fb;
}
.opa .mark {
  color: #2f8fd0;
  font-weight: 700;
}
.opd {
  background: #eef0f2;
  color: #6b7785;
  text-decoration: line-through;
  text-decoration-color: #a3adb7;
}
.fold {
  padding: 2px 22px;
  background: #f6f9fb;
  color: #6b7785;
  font-style: italic;
}
.count {
  color: #6b7785;
  font-size: 12px;
}
.count b {
  color: #2f8fd0;
}

.graphBox {
  min-height: 0;
  overflow: auto;
  border-right: 1px solid #e1e8ee;
}
.graphInner {
  position: relative;
}
.lines {
  position: absolute;
  top: 0;
  left: 0;
}
.rows li button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 0 10px 0 0;
  border: 0;
  border-radius: 0;
  background: none;
  text-align: left;
}
.rows li.on button {
  background: #e4f2fb;
}
.rows .title {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.rows .meta {
  flex: none;
  margin-left: auto;
  color: #6b7785;
  font-size: 11px;
}
.ref {
  flex: none;
  padding: 0 6px;
  border: 1px solid #2f8fd0;
  border-radius: 9px;
  color: #2f8fd0;
  font-size: 11px;
}
.ref.cur {
  border-color: #111418;
  background: #111418;
  color: #8fcdf0;
}
.ref.tagref {
  border-style: dashed;
  border-color: #6b7785;
  color: #3d4650;
}
.detail {
  padding: 0 0 12px;
}
.commitHead {
  padding: 12px 14px 6px;
}
.commitHead h3 {
  margin: 0 0 4px;
  font-size: 15px;
}
.commitHead .body {
  margin: 4px 0;
  white-space: pre-wrap;
  font-size: 12px;
}
.commitHead p {
  margin: 0;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 4px 14px 8px;
}
.inline {
  display: flex;
  gap: 5px;
  padding: 0 14px 8px;
}
.inline input {
  flex: 1;
  min-width: 0;
}
.files li {
  border-top: 1px solid #eef2f5;
}
.fileRow {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 6px 14px;
  border: 0;
  border-radius: 0;
  background: none;
  text-align: left;
}
.fileRow.on {
  background: #f6f9fb;
}
.fileRow .count {
  margin-left: auto;
}

.refs {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  min-height: 0;
}
.col {
  min-height: 0;
  overflow: auto;
  padding: 12px 0;
}
.col.narrow {
  padding: 12px 14px;
  border-left: 1px solid #e1e8ee;
  background: #f6f9fb;
}
.col.narrow .inline {
  padding: 0 0 8px;
}
.col h3 {
  margin: 4px 0 8px;
  font-size: 13px;
}
.branches li {
  margin: 0 14px 8px;
  padding: 8px 10px;
  border: 1px solid #e1e8ee;
  border-radius: 7px;
}
.branches li.cur {
  border-color: #111418;
  box-shadow: inset 3px 0 0 #8fcdf0;
}
.row1 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.row1 .grow {
  flex: 1;
  padding: 0;
}
.pill {
  padding: 0 7px;
  border: 1px solid #2f8fd0;
  border-radius: 9px;
  color: #2f8fd0;
  font-size: 11px;
}
.pill.dark {
  border-color: #111418;
  background: #111418;
  color: #8fcdf0;
}
.tip {
  margin: 4px 0 6px;
  overflow: hidden;
  color: #3d4650;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.branches .acts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.plain li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
}
.plain .grow {
  flex: 1;
  min-width: 0;
}
.plain .ghost {
  margin-left: auto;
}

.console {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 0;
  background: #0e1217;
  color: #d6e2ec;
  font-family: 'JetBrains Mono', 'D2Coding', Consolas, monospace;
  font-size: 12.5px;
}
.log {
  overflow: auto;
  padding: 10px 12px;
}
.log .note {
  margin: 0 0 8px;
  color: #7d8b98;
}
.entry .cmd {
  margin: 6px 0 2px;
  color: #8fcdf0;
}
.entry pre {
  margin: 0;
  white-space: pre-wrap;
  font: inherit;
}
.entry pre.err {
  color: #ffffff;
  font-weight: 700;
}
.ps {
  color: #8fcdf0;
}
.prompt {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid #222830;
}
.prompt input {
  flex: 1;
  border: 0;
  background: none;
  color: #fff;
  font: inherit;
}

.foot {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 5px 10px;
  background: #111418;
  color: #9fb3c4;
  font-size: 12px;
}
.foot code {
  flex: none;
  color: #8fcdf0;
}
.foot .out {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.foot.err .out {
  color: #fff;
  font-weight: 700;
}
</style>
