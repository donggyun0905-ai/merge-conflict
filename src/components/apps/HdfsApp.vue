<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  BYTES_PER_OBJECT,
  DEAD_AFTER,
  DEFAULT_REP,
  HADOOP_VERSION,
  HDFS_HOME,
  blockHealth,
  fileSize,
  freshState,
  fsckSummary,
  hdfs,
  hsize,
  readState,
} from '../../hdfs/engine'
import type { BlockHealth, HdfsState } from '../../hdfs/engine'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand } from '../../terminal/workspace'

/**
 * HDFS: what the NameNode web UI shows (overview, DataNodes, a file browser with each file's blocks)
 * plus the buttons a data engineer uses (mkdir, put, rm with or without the trash, setrep, merge a
 * folder's files into one, empty the trash). Every button runs the same `hdfs …` line as the terminal.
 */
const props = defineProps<{ active: boolean }>()
const ws = mainWorkspace
type Tab = 'overview' | 'files' | 'nodes'
const tab = ref<Tab>('files')
const s = ref<HdfsState>(freshState())
const now = ref(Date.now())
const path = ref(HDFS_HOME)
const pathInput = ref(HDFS_HOME)
const picked = ref('')
const output = ref('')
const busy = ref(false)

const newDir = ref('')
const localPath = ref('~/edu-hdfs/visits.csv')
const putRep = ref(DEFAULT_REP)
const force = ref(false)
const skipTrash = ref(false)
const setRep = ref(DEFAULT_REP)
const mergeTarget = ref('')

async function refresh() {
  s.value = await readState(ws.disk)
  now.value = Date.now()
}

const quote = (a: string) => (/^[\w./:=~@,*-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)
const line = (args: string[]) => ['hdfs', ...args].map(quote).join(' ')

async function run(args: string[], stdin: string | null = null, shown?: string) {
  busy.value = true
  logCommand(ws, shown ?? line(args), 'shell')
  const r = await hdfs(ws.disk, args, ws.cwd, Date.now(), stdin)
  output.value = [`$ ${shown ?? line(args)}`, r.out, r.err].filter(Boolean).join('\n')
  await refresh()
  busy.value = false
  // Missions and the stuck hints look again after every change, as after a terminal command.
  await ws.afterChange()
  return r
}

const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`)
const parentOf = (p: string) => (p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/')

interface Row {
  name: string
  path: string
  dir: boolean
  rep: number | null
  size: number
  blocks: number
  bad: boolean
}

const rows = computed<Row[]>(() => {
  const st = s.value
  const names = new Map<string, Row>()
  for (const d of st.dirs)
    if (d !== path.value && parentOf(d) === path.value) {
      const name = d.slice(d.lastIndexOf('/') + 1)
      names.set(name, { name, path: d, dir: true, rep: null, size: 0, blocks: 0, bad: false })
    }
  for (const [p, f] of Object.entries(st.files))
    if (parentOf(p) === path.value) {
      const name = p.slice(p.lastIndexOf('/') + 1)
      const hs = blockHealth(st, p, now.value)
      names.set(name, {
        name,
        path: p,
        dir: false,
        rep: f.rep,
        size: fileSize(f),
        blocks: f.blocks.length,
        bad: hs.some((h) => h.missing),
      })
    }
  return [...names.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
})

const pickedRow = computed(() => rows.value.find((r) => r.path === picked.value) ?? null)
const pickedBlocks = computed<BlockHealth[]>(() =>
  pickedRow.value && !pickedRow.value.dir && s.value.files[picked.value]
    ? blockHealth(s.value, picked.value, now.value)
    : [],
)
const preview = computed(() => {
  const f = s.value.files[picked.value]
  if (!f || pickedBlocks.value.some((h) => h.missing)) return ''
  return f.text.split('\n').slice(0, 8).join('\n')
})

function go(p: string) {
  path.value = p
  pathInput.value = p
  picked.value = ''
}

async function openRow(r: Row) {
  if (r.dir) {
    picked.value = picked.value === r.path ? '' : r.path
    mergeTarget.value = `${r.path}.log`
    return
  }
  picked.value = r.path
  setRep.value = r.rep ?? DEFAULT_REP
  await run(['fsck', r.path, '-files', '-blocks', '-locations'])
}

function goPath() {
  const p = pathInput.value.trim() || '/'
  if (s.value.dirs.includes(p)) go(p)
  else output.value = `\`${p}': No such file or directory`
}

const mkdir = () => newDir.value.trim() && run(['dfs', '-mkdir', '-p', join(path.value, newDir.value.trim())])
const put = () =>
  run([
    'dfs',
    ...(putRep.value !== DEFAULT_REP ? ['-D', `dfs.replication=${putRep.value}`] : []),
    '-put',
    ...(force.value ? ['-f'] : []),
    localPath.value.trim(),
    path.value,
  ])

async function remove() {
  const r = pickedRow.value
  if (!r) return
  await run(['dfs', '-rm', ...(r.dir ? ['-r'] : []), ...(skipTrash.value ? ['-skipTrash'] : []), r.path])
  picked.value = ''
}

const setrep = () => picked.value && run(['dfs', '-setrep', '-w', String(setRep.value), picked.value])
const expunge = () => run(['dfs', '-expunge'])

async function merge() {
  const dir = picked.value
  const to = mergeTarget.value.trim()
  if (!dir || !to) return
  busy.value = true
  const shown = `hdfs dfs -cat ${dir}/* | hdfs dfs -put - ${to}`
  const cat = await hdfs(ws.disk, ['dfs', '-cat', `${dir}/*`], ws.cwd, Date.now())
  if (cat.code) {
    logCommand(ws, shown, 'shell')
    output.value = `$ ${shown}\n${cat.err}`
    busy.value = false
    return
  }
  busy.value = false
  await run(['dfs', '-put', '-', to], cat.out + '\n', shown)
}

// ── overview · nodes ─────────────────────────────────────────────────────────────────
const summary = computed(() => fsckSummary(s.value, '/', now.value))
const objects = computed(() => {
  const st = s.value
  const files = Object.keys(st.files).length
  const blocks = Object.values(st.files).reduce((a, f) => a + f.blocks.length, 0)
  return { files, dirs: st.dirs.length, blocks, total: files + st.dirs.length + blocks }
})

const nodes = computed(() =>
  s.value.nodes.map((n) => {
    const down = n.downAt !== null && n.downAt <= now.value
    const dead = down && now.value - n.downAt! >= DEAD_AFTER
    const blocks = Object.values(s.value.files).flatMap((f) => f.blocks.filter((b) => b.locs.includes(n.name)))
    return {
      ...n,
      state: dead ? '죽음 (Dead)' : down ? '응답 없음' : '살아 있음',
      last: down ? `${Math.round((now.value - n.downAt!) / 1000)}초 전` : '1초 전',
      blocks: dead ? 0 : blocks.length,
      used: dead ? 0 : blocks.reduce((a, b) => a + b.len, 0),
    }
  }),
)

async function openTab(t: Tab) {
  tab.value = t
  if (t === 'nodes') await run(['dfsadmin', '-report'])
  else if (t === 'overview') await run(['fsck', '/'])
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  await refresh()
  timer = setInterval(() => props.active && refresh(), 3000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">HDFS</strong>
      <span class="ver">NameNode · Hadoop {{ HADOOP_VERSION }}</span>
      <nav role="tablist">
        <button
          v-for="[id, label] in [
            ['overview', '개요'],
            ['files', '파일'],
            ['nodes', `데이터노드 ${nodes.filter((n) => n.state === '살아 있음').length}/${nodes.length}`],
          ] as [Tab, string][]"
          :key="id"
          role="tab"
          :aria-selected="tab === id"
          :class="{ on: tab === id }"
          @click="openTab(id)"
        >
          {{ label }}
        </button>
      </nav>
    </header>

    <div class="body">
      <section v-if="tab === 'overview'" class="overview">
        <p class="status" aria-label="파일 시스템 상태">
          파일 시스템: <strong>{{ summary.status }}</strong>
          <span v-if="summary.missing">
            · 잃은 블록 {{ summary.missing }} · 깨진 파일 {{ summary.corruptFiles.length }}</span
          >
        </p>
        <table aria-label="요약">
          <tbody>
            <tr>
              <th>파일 · 폴더 · 블록</th>
              <td>
                {{ objects.files }} · {{ objects.dirs }} · {{ objects.blocks }} (NameNode 메모리 약
                {{ hsize(objects.total * BYTES_PER_OBJECT) }})
              </td>
            </tr>
            <tr>
              <th>복제가 모자란 블록</th>
              <td>{{ summary.under }}</td>
            </tr>
            <tr>
              <th>복제 3 미만 파일</th>
              <td>{{ summary.lowRep.length }}</td>
            </tr>
            <tr>
              <th>데이터노드</th>
              <td>
                살아 있음 {{ nodes.filter((n) => n.state === '살아 있음').length }} · 죽음
                {{ nodes.filter((n) => n.state.startsWith('죽음')).length }}
              </td>
            </tr>
          </tbody>
        </table>
        <ul v-if="summary.corruptFiles.length" class="bad" aria-label="깨진 파일">
          <li v-for="f in summary.corruptFiles" :key="f">{{ f }}</li>
        </ul>
      </section>

      <section v-else-if="tab === 'nodes'">
        <table aria-label="데이터노드 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>주소</th>
              <th>랙</th>
              <th>상태</th>
              <th>마지막 연락</th>
              <th>블록</th>
              <th>사용</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="n in nodes" :key="n.name" :class="{ dead: n.state !== '살아 있음' }">
              <td>{{ n.name }}</td>
              <td>{{ n.ip }}:9866</td>
              <td>{{ n.rack }}</td>
              <td>{{ n.state }}</td>
              <td>{{ n.last }}</td>
              <td>{{ n.blocks }}</td>
              <td>{{ hsize(n.used) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="note">
          데이터노드가 10분 30초 동안 연락이 없으면 죽은 것으로 보고, 남은 복제본에서 블록을 다시 복제해요.
        </p>
      </section>

      <section v-else class="files">
        <div class="bar">
          <button :disabled="path === '/'" @click="go(parentOf(path))">위로</button>
          <input v-model="pathInput" class="grow" aria-label="위치" @keyup.enter="goPath" />
          <button @click="goPath">이동</button>
          <button @click="go(`${HDFS_HOME}/.Trash`)">휴지통 보기</button>
          <button :disabled="busy" @click="expunge">휴지통 비우기</button>
        </div>
        <div class="bar">
          <input v-model="newDir" aria-label="새 폴더 이름" placeholder="새 폴더 이름" />
          <button :disabled="busy" @click="mkdir">폴더 만들기</button>
          <span class="sep" />
          <input v-model="localPath" class="grow" aria-label="올릴 파일" placeholder="~/내 파일" />
          <label
            >복제
            <input v-model.number="putRep" type="number" min="1" max="6" class="short" aria-label="올릴 때 복제 수"
          /></label>
          <label><input v-model="force" type="checkbox" /> 덮어쓰기</label>
          <button class="primary" :disabled="busy" @click="put">올리기</button>
        </div>

        <div class="split">
          <table aria-label="파일 목록">
            <thead>
              <tr>
                <th>이름</th>
                <th>복제</th>
                <th>크기</th>
                <th>블록</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!rows.length">
                <td colspan="4" class="note">비어 있어요</td>
              </tr>
              <tr v-for="r in rows" :key="r.path" :class="{ on: picked === r.path, bad: r.bad }">
                <td>
                  <button class="link" @click="openRow(r)">{{ r.dir ? `${r.name}/` : r.name }}</button>
                  <button v-if="r.dir" class="mini" @click="go(r.path)">열기</button>
                </td>
                <td>{{ r.rep ?? '-' }}</td>
                <td>{{ r.dir ? '' : hsize(r.size) }}</td>
                <td>{{ r.dir ? '' : r.bad ? `${r.blocks} (잃음)` : r.blocks }}</td>
              </tr>
            </tbody>
          </table>

          <aside v-if="pickedRow" aria-label="고른 것">
            <p class="title">{{ pickedRow.path }}</p>
            <div class="bar">
              <label><input v-model="skipTrash" type="checkbox" /> 휴지통 건너뛰기 (-skipTrash)</label>
              <button :disabled="busy" @click="remove">지우기</button>
            </div>
            <div class="bar">
              <label
                >복제 수
                <input v-model.number="setRep" type="number" min="1" max="6" class="short" aria-label="복제 수"
              /></label>
              <button :disabled="busy" @click="setrep">복제 수 바꾸기</button>
            </div>
            <div v-if="pickedRow.dir" class="bar">
              <input v-model="mergeTarget" class="grow" aria-label="합칠 파일 이름" />
              <button :disabled="busy" @click="merge">폴더 합쳐 올리기</button>
            </div>
            <table v-if="pickedBlocks.length" aria-label="블록">
              <thead>
                <tr>
                  <th>블록</th>
                  <th>크기</th>
                  <th>살아 있는 복제</th>
                  <th>데이터노드</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="h in pickedBlocks" :key="h.block.id" :class="{ bad: h.missing }">
                  <td>blk_{{ h.block.id }}</td>
                  <td>{{ hsize(h.block.len) }}</td>
                  <td>{{ h.missing ? '없음 (MISSING)' : h.liveRepl }}</td>
                  <td>{{ h.block.locs.join(', ') }}</td>
                </tr>
              </tbody>
            </table>
            <pre v-if="preview" class="text" aria-label="미리 보기">{{ preview }}</pre>
          </aside>
        </div>
      </section>

      <pre v-if="output" class="out" aria-label="명령 결과">{{ output }}</pre>
    </div>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
}
.logo {
  font-size: 16px;
}
.ver {
  color: var(--muted);
}
nav {
  display: flex;
  gap: 4px;
  margin-left: auto;
}
nav button.on {
  border-color: var(--accent);
  background: var(--sky-soft);
  font-weight: 600;
}
select,
button,
input {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: #111418;
  font: inherit;
}
input[type='checkbox'] {
  padding: 0;
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
button.link {
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  text-decoration: underline;
}
button.mini {
  margin-left: 6px;
  padding: 0 6px;
  font-size: 12px;
}
.body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.bar label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
}
.grow {
  flex: 1;
  min-width: 160px;
}
.short {
  width: 56px;
}
.sep {
  width: 1px;
  height: 20px;
  background: var(--line);
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  gap: 12px;
  align-items: start;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}
th {
  color: var(--muted);
  font-weight: 500;
}
tr.on {
  background: var(--sky-soft);
}
tr.bad td,
tr.dead td,
.bad li {
  font-weight: 600;
}
tr.dead td {
  color: var(--muted);
}
aside {
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px;
}
.title {
  margin: 0 0 8px;
  font-weight: 600;
  word-break: break-all;
}
.note {
  color: var(--muted);
}
.status {
  font-size: 15px;
}
.overview table {
  max-width: 560px;
}
.overview th {
  width: 160px;
}
pre {
  margin: 10px 0 0;
  padding: 8px 10px;
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-all;
  font-variant-ligatures: none;
}
pre.text {
  background: #f3f9fd;
}
pre.out {
  background: #121417;
  color: #e8edf2;
  max-height: 220px;
  overflow: auto;
}
</style>
