<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { displayPath, humanSize, plainText } from '../../terminal/io'
import { HOME } from '../../terminal/fs'
import { UNAME_A, overview } from '../../terminal/linuxTools'
import { createShell } from '../../terminal/shell'
import { listFolder, preview, services } from '../../terminal/serverView'
import type { FileRow, ServiceView } from '../../terminal/serverView'
import { USER, atLeast, journal, processes } from '../../terminal/system'
import type { JournalLine, Priority, Proc } from '../../terminal/system'
import { LOG_MOUNT } from '../../terminal/server'
import { logCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import { shellWord } from '../../terminal/gitView'
import { serverList } from '../../net/ssh'
import DbModeTabs from './DbModeTabs.vue'
import TextTools from './TextTools.vue'

/**
 * Server admin, the way a web console such as Cockpit shows a Linux box: overview and services,
 * processes, the journal, files, and a terminal. Every button runs the shell command it stands for.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace

const MODES = [
  { id: 'overview', label: '개요', hint: '부하 · 메모리 · 디스크 · 서비스' },
  { id: 'procs', label: '프로세스', hint: 'ps · top · kill' },
  { id: 'logs', label: '로그', hint: 'journalctl' },
  { id: 'files', label: '파일', hint: 'ls · du · rm' },
  { id: 'hosts', label: '서버 목록', hint: 'ssh · 키 등록 · 접속' },
  { id: 'cli', label: '터미널', hint: '명령으로 직접' },
]
const mode = ref('overview')

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => (consoleLog.value = []) }, ws)
const busy = ref(false)
const lastCommand = ref('')
const lastOutput = ref('')
interface Entry {
  id: number
  cmd: string
  out: string
}
const consoleLog = ref<Entry[]>([])
let nextId = 0

async function run(line: string): Promise<string> {
  if (busy.value) return ''
  busy.value = true
  buffer = ''
  try {
    await shell.run(line)
  } finally {
    busy.value = false
  }
  const out = plainText(buffer).replace(/\r/g, '').trimEnd()
  lastCommand.value = line
  lastOutput.value = out
  consoleLog.value.push({ id: nextId++, cmd: line, out })
  await refresh()
  return out
}
const cmd = (...words: string[]) => run(words.map(shellWord).join(' '))

// ---- servers (net/ssh.ts) ----

type ServerRow = Awaited<ReturnType<typeof serverList>>[number]
const servers = ref<ServerRow[]>([])
/** The machine the console's next line runs on (after `ssh`, a server). */
const here = ref<string | null>(null)
async function readServers() {
  servers.value = await serverList(ws)
  here.value = shell.where()
}
/** How the PC gets to a server: the bastion directly, the rest through it. */
const via = (s: ServerRow) => (s.public ? [] : ['-J', 'bastion'])
async function makeKey() {
  await cmd('ssh-keygen', '-t', 'ed25519', '-N', '')
  await readServers()
}
async function addKey(s: ServerRow) {
  await cmd('ssh-copy-id', ...via(s), s.name)
  await readServers()
}
/** Log in, then show the console: its next lines run on that server until `exit`. */
async function login(s: ServerRow) {
  await cmd('ssh', ...via(s), s.name)
  await readServers()
  mode.value = 'cli'
}

// ---- data ----

type Overview = Awaited<ReturnType<typeof overview>>
const info = ref<Overview | null>(null)
const units = ref<ServiceView[]>([])
const procs = ref<Proc[]>([])
const lines = ref<JournalLine[]>([])

/** The overview shows what `uname -a` says: opening it is that read (logged once, not counted as typed). */
let unameLogged = false
async function refresh() {
  ;[info.value, units.value, procs.value] = await Promise.all([overview(ws), services(ws), processes(ws.disk)])
  if (mode.value === 'overview' && props.active && !unameLogged) {
    unameLogged = true
    logCommand(ws, 'uname -a', 'shell')
    await ws.afterChange()
  }
  if (mode.value === 'logs') await readLogs()
  if (mode.value === 'files') await openFolder(folder.value, false)
  await readServers()
}

let timer: ReturnType<typeof setInterval> | null = null
function startTimer() {
  stopTimer()
  timer = setInterval(() => {
    if (props.active && !busy.value && mode.value !== 'cli' && mode.value !== 'files') void refresh()
  }, 3000)
}
function stopTimer() {
  if (timer) clearInterval(timer)
  timer = null
}
onMounted(() => {
  void refresh()
  startTimer()
})
onBeforeUnmount(stopTimer)
watch(
  () => props.active,
  (on) => on && void refresh(),
)
watch(mode, () => void refresh())

function openLogs(unit: string) {
  logUnit.value = unit
  mode.value = 'logs'
}
const bar = (pct: number) => ({ width: `${Math.min(100, Math.max(0, pct))}%` })

// ---- processes ----

const sortBy = ref<'cpu' | 'mem' | 'pid'>('cpu')
const filter = ref('')
const confirmKill = ref<number | null>(null)
const shownProcs = computed(() => {
  const f = filter.value.trim().toLowerCase()
  return procs.value
    .filter((p) => !f || p.command.toLowerCase().includes(f) || p.user.includes(f) || String(p.pid) === f)
    .sort((a, b) => (sortBy.value === 'pid' ? a.pid - b.pid : b[sortBy.value] - a[sortBy.value]))
})
const canKill = (p: Proc) => p.user === USER && !!p.unit
async function killProc(p: Proc, force: boolean) {
  if (confirmKill.value !== p.pid) {
    confirmKill.value = p.pid
    return
  }
  confirmKill.value = null
  await (force ? cmd('kill', '-9', String(p.pid)) : cmd('kill', String(p.pid)))
}

// ---- logs ----

const logUnit = ref('')
const logLevel = ref<Priority | ''>('')
const logSearch = ref('')
const follow = ref(true)
const logBox = ref<HTMLElement | null>(null)
async function readLogs() {
  let all = await journal(ws.disk, logUnit.value || undefined)
  if (logLevel.value) all = all.filter((l) => atLeast(l, logLevel.value as Priority))
  const q = logSearch.value.trim().toLowerCase()
  if (q) all = all.filter((l) => l.text.toLowerCase().includes(q))
  lines.value = all.slice(-500)
  if (follow.value) {
    await nextTick()
    logBox.value?.scrollTo({ top: logBox.value.scrollHeight })
  }
}
watch([logUnit, logLevel, logSearch], () => void readLogs())
const journalLine = computed(() => {
  const parts = ['journalctl']
  if (logUnit.value) parts.push('-u', logUnit.value)
  if (logLevel.value) parts.push('-p', logLevel.value)
  if (logSearch.value.trim()) parts.push('--grep', shellWord(logSearch.value.trim()))
  return parts.join(' ')
})

// ---- files ----

const folder = ref(LOG_MOUNT)
const files = ref<FileRow[]>([])
const picked = ref<FileRow | null>(null)
const pickedText = ref('')
const confirmRm = ref<string | null>(null)
const crumbs = computed(() => {
  const parts = folder.value.split('/').filter(Boolean)
  return [{ name: '/', path: '/' }, ...parts.map((p, i) => ({ name: p, path: `/${parts.slice(0, i + 1).join('/')}` }))]
})
const folderTotal = computed(() => files.value.reduce((n, f) => n + f.size, 0))

async function openFolder(path: string, reset = true) {
  folder.value = path
  files.value = await listFolder(ws, path)
  if (reset) picked.value = null
  else if (picked.value) {
    const again = files.value.find((f) => f.path === picked.value!.path) ?? null
    picked.value = again
    if (again && !again.dir) pickedText.value = await preview(ws, again.path)
  }
}
async function pick(f: FileRow) {
  if (f.dir) return openFolder(f.path)
  picked.value = f
  confirmRm.value = null
  pickedText.value = await preview(ws, f.path)
}
async function removeFile(f: FileRow) {
  if (confirmRm.value !== f.path) {
    confirmRm.value = f.path
    return
  }
  confirmRm.value = null
  await (f.dir ? cmd('rm', '-r', f.path) : cmd('rm', f.path))
  if (picked.value?.path === f.path) picked.value = null
}
const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/'
const canRun = (f: FileRow) => !f.dir && f.mode[3] === 'x'
const looksLikeScript = (f: FileRow) => !f.dir && /\.(sh|bash)$/.test(f.name)
/** The file by the path a person would type (`~/edu-pipes/count.sh`). */
const typed = (f: FileRow) => shellWord(displayPath(f.path))

// ---- terminal ----

const input = ref('')
const history: string[] = []
let historyAt = -1
const consoleBox = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)
async function submit() {
  const text = input.value.trim()
  if (!text) return
  history.unshift(text)
  historyAt = -1
  input.value = ''
  if (text === 'clear') return void (consoleLog.value = [])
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
    consoleBox.value?.scrollTo({ top: consoleBox.value.scrollHeight })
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
const isError = (out: string) => /그런 파일|허용하지 않음|failed|명령을 찾을 수 없|sudoers|^(fatal|error)/m.test(out)

/** Type a command in the terminal tab (tests use this). */
function command(line: string) {
  mode.value = 'cli'
  input.value = line
  return submit()
}
defineExpose({ command, mode, refresh, openFolder, pick, files })
</script>

<template>
  <DbModeTabs
    v-model="mode"
    :modes="MODES"
    note="버튼은 모두 실제 명령(systemctl · kill · rm …)으로 실행돼요. 아래 줄과 터미널 탭에서 어떤 명령이었는지 볼 수 있어요."
  >
    <div class="srv">
      <!-- overview -->
      <div v-if="mode === 'overview' && info" class="overview">
        <section class="host">
          <h3>{{ info.host }}</h3>
          <p class="dim">Ubuntu 24.04 · 4 vCPU · {{ info.uptime }} · load {{ info.load.join(' ') }}</p>
          <p class="dim">
            <code>{{ UNAME_A }}</code>
          </p>
        </section>
        <section class="meters">
          <div class="meter">
            <span class="name">CPU</span>
            <div class="track"><div class="fill" :class="{ hot: info.cpu >= 80 }" :style="bar(info.cpu)" /></div>
            <span class="val">{{ info.cpu.toFixed(0) }}%</span>
          </div>
          <div class="meter">
            <span class="name">메모리</span>
            <div class="track">
              <div class="fill" :style="bar((info.mem.used / info.mem.total) * 100)" />
            </div>
            <span class="val">{{ info.mem.label }}</span>
          </div>
          <div v-for="d in info.disks" :key="d.mount" class="meter">
            <span class="name"
              >디스크 <code>{{ d.mount }}</code></span
            >
            <div class="track"><div class="fill" :class="{ hot: d.pct >= 90 }" :style="bar(d.pct)" /></div>
            <span class="val">{{ d.label }} ({{ d.pct }}%)</span>
          </div>
          <p v-if="info.disks.some((d) => d.pct >= 90)" class="warnline">
            디스크가 거의 찼어요. 파일 탭에서 큰 파일을 찾아 정리해요.
          </p>
        </section>
        <section class="units">
          <h3>서비스</h3>
          <ul>
            <li v-for="u in units" :key="u.unit" :class="u.status">
              <span class="dot" :title="u.status" />
              <div class="what">
                <b>{{ u.unit }}</b> <span class="dim">{{ u.description }}</span>
                <p class="state">
                  {{ u.status === 'active' ? '실행 중' : u.status === 'failed' ? '실패' : '멈춤' }}
                  <span v-if="u.reason" class="reason">{{ u.reason }}</span>
                </p>
              </div>
              <span class="acts">
                <button :disabled="busy" @click="cmd('systemctl', 'status', u.unit)">상태</button>
                <button :disabled="busy" @click="cmd('systemctl', 'restart', u.unit)">
                  {{ u.status === 'active' ? '재시작' : '시작' }}
                </button>
                <button v-if="u.status === 'active'" :disabled="busy" @click="cmd('systemctl', 'stop', u.unit)">
                  중지
                </button>
                <button :disabled="busy" @click="openLogs(u.unit)">로그</button>
              </span>
            </li>
          </ul>
        </section>
      </div>

      <!-- processes -->
      <div v-else-if="mode === 'procs'" class="procs">
        <header class="tools">
          <input v-model="filter" placeholder="이름 · 사용자 · PID 로 거르기" aria-label="프로세스 거르기" />
          <span class="seg" role="group" aria-label="정렬">
            <button :aria-pressed="sortBy === 'cpu'" @click="sortBy = 'cpu'">CPU 순</button>
            <button :aria-pressed="sortBy === 'mem'" @click="sortBy = 'mem'">메모리 순</button>
            <button :aria-pressed="sortBy === 'pid'" @click="sortBy = 'pid'">PID 순</button>
          </span>
          <span class="dim">3초마다 새로 읽어요 · 내 계정({{ USER }})의 서비스만 끝낼 수 있어요</span>
        </header>
        <div class="table">
          <table>
            <thead>
              <tr>
                <th>PID</th>
                <th>사용자</th>
                <th class="num">CPU %</th>
                <th class="num">메모리 %</th>
                <th>명령</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in shownProcs" :key="p.pid" :class="{ hot: p.cpu >= 30, mine: canKill(p) }">
                <td>
                  <code>{{ p.pid }}</code>
                </td>
                <td>{{ p.user }}</td>
                <td class="num">
                  <span class="mini"><i :style="bar(p.cpu)" /></span>{{ p.cpu.toFixed(1) }}
                </td>
                <td class="num">{{ p.mem.toFixed(1) }}</td>
                <td class="cmd" :title="p.command">{{ p.command }}</td>
                <td class="acts">
                  <template v-if="canKill(p)">
                    <button :class="{ warn: confirmKill === p.pid }" :disabled="busy" @click="killProc(p, false)">
                      {{ confirmKill === p.pid ? '정말 끝내기' : '끝내기' }}
                    </button>
                    <button v-if="confirmKill === p.pid" class="warn" :disabled="busy" @click="killProc(p, true)">
                      강제 (-9)
                    </button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- logs -->
      <div v-else-if="mode === 'logs'" class="logs">
        <header class="tools">
          <select v-model="logUnit" aria-label="서비스">
            <option value="">모든 서비스</option>
            <option v-for="u in units" :key="u.unit" :value="u.unit">{{ u.unit }}</option>
          </select>
          <span class="seg" role="group" aria-label="수준">
            <button :aria-pressed="logLevel === ''" @click="logLevel = ''">전체</button>
            <button :aria-pressed="logLevel === 'warning'" @click="logLevel = 'warning'">경고 이상</button>
            <button :aria-pressed="logLevel === 'err'" @click="logLevel = 'err'">오류만</button>
          </span>
          <input v-model="logSearch" placeholder="글자로 찾기 (예: timeout)" aria-label="로그 검색" />
          <label class="follow"><input v-model="follow" type="checkbox" /> 따라가기 (-f)</label>
        </header>
        <p class="same">
          <code>$ {{ journalLine }}</code> <span class="dim">· {{ lines.length }}줄</span>
        </p>
        <div ref="logBox" class="journal">
          <p v-for="(l, i) in lines" :key="i" class="jl" :class="l.priority">
            <span class="t">{{ l.time }}</span> <span class="u">{{ l.unit }}</span> {{ l.text }}
          </p>
          <p v-if="!lines.length" class="dim pad">-- No entries --</p>
        </div>
      </div>

      <!-- files -->
      <div v-else-if="mode === 'files'" class="files">
        <section class="list">
          <header class="tools">
            <nav class="crumbs" aria-label="경로">
              <button class="crumb home" title="내 홈 폴더" @click="openFolder(HOME)">~ 홈</button>
              <button v-for="c in crumbs" :key="c.path" class="crumb" @click="openFolder(c.path)">{{ c.name }}</button>
            </nav>
            <span class="dim">합계 {{ humanSize(folderTotal) }} · 큰 것부터</span>
          </header>
          <ul>
            <li v-if="folder !== '/'">
              <button class="row" @click="openFolder(parentOf(folder))"><span class="ic">..</span>상위 폴더</button>
            </li>
            <li v-for="f in files" :key="f.path" :class="{ on: picked?.path === f.path }">
              <button class="row" @click="pick(f)">
                <span class="ic">{{ f.dir ? '▸' : '' }}</span>
                <span class="fname">{{ f.name }}{{ f.dir ? '/' : '' }}</span>
                <span class="size">
                  <span class="mini"><i :style="bar(folderTotal ? (f.size / folderTotal) * 100 : 0)" /></span
                  >{{ f.label }}
                </span>
              </button>
            </li>
            <li v-if="!files.length" class="dim pad">빈 폴더예요.</li>
          </ul>
        </section>
        <section class="detail">
          <template v-if="picked">
            <header class="tools">
              <b class="path">{{ picked.path }}</b>
              <code class="mode" title="권한 (ls -l)">{{ picked.mode }}</code>
              <span class="dim">{{ picked.label }}</span>
            </header>
            <div class="acts pad">
              <button :disabled="busy" @click="ws.openFile(picked.path)">편집기로 열기</button>
              <button :disabled="busy" @click="run(`ls -l ${typed(picked)}`)">권한 보기 (ls -l)</button>
              <button v-if="!canRun(picked)" :disabled="busy" @click="run(`chmod +x ${typed(picked)}`)">
                실행 권한 주기 (chmod +x)
              </button>
              <button v-if="canRun(picked) || looksLikeScript(picked)" :disabled="busy" @click="run(typed(picked))">
                실행 ({{ displayPath(picked.path) }})
              </button>
              <button :disabled="busy" @click="cmd('truncate', '-s', '0', picked.path)">내용 비우기 (truncate)</button>
              <button :class="{ warn: confirmRm === picked.path }" :disabled="busy" @click="removeFile(picked)">
                {{ confirmRm === picked.path ? '되살릴 수 없어요. 정말 지우기' : '지우기 (rm)' }}
              </button>
            </div>
            <TextTools :path="picked.path" :busy="busy" :run="run" />
            <p class="dim pad">마지막 40줄</p>
            <pre class="peek">{{ pickedText || '(빈 파일)' }}</pre>
          </template>
          <p v-else class="dim pad">
            파일을 고르면 끝부분을 보여 줘요. 폴더 크기는 <code>du -sh</code> 와 같고, 큰 것부터 놓여 있어요.
          </p>
        </section>
      </div>

      <!-- servers -->
      <div v-else-if="mode === 'hosts'" class="hosts">
        <header class="tools">
          <span class="dim">
            PC 에서는 bastion 만 열려요. 나머지는 bastion 을 거쳐 들어가요 (<code>ssh -J bastion 서버</code>). 서버
            계정도 PC 와 같은 계정이에요.
          </span>
          <button v-if="servers[0] && !servers[0].hasKey" :disabled="busy" @click="makeKey">내 키 만들기</button>
        </header>
        <div class="table">
          <table>
            <thead>
              <tr>
                <th>서버</th>
                <th>IP</th>
                <th>역할</th>
                <th>열린 포트</th>
                <th>내 키</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in servers" :key="s.name" :class="{ mine: s.keyed }">
                <td>
                  <code>{{ s.name }}</code>
                </td>
                <td>
                  <code>{{ s.ip }}</code>
                </td>
                <td>{{ s.role }}</td>
                <td>22 (ssh){{ s.public ? ' · PC 에서 바로' : ' · bastion 에서만' }}</td>
                <td>{{ s.keyed ? '등록됨' : s.hasKey ? '없음' : '키 먼저' }}</td>
                <td class="acts">
                  <button v-if="s.hasKey && !s.keyed" :disabled="busy" @click="addKey(s)">키 등록</button>
                  <button :disabled="busy" @click="login(s)">접속</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- terminal -->
      <div v-else-if="mode === 'cli'" class="console">
        <div ref="consoleBox" class="log">
          <p class="note">
            터미널 앱과 같은 셸이에요. 위 탭의 버튼이 실행한 명령도 여기에 쌓여요. ↑/↓ 로 이전 명령, clear 로 지우기.
          </p>
          <div v-for="e in consoleLog" :key="e.id" class="entry">
            <p class="cmdline"><span class="ps">$</span> {{ e.cmd }}</p>
            <pre v-if="e.out" :class="{ err: isError(e.out) }">{{ e.out }}</pre>
          </div>
        </div>
        <form class="prompt" @submit.prevent="submit">
          <span class="ps">{{ here ? `dev@${here}` : 'intern@dativus-dev' }} $</span>
          <input
            ref="field"
            v-model="input"
            spellcheck="false"
            autocomplete="off"
            aria-label="명령"
            placeholder="ps aux --sort=-%cpu | head -n 5"
            @keydown.up.prevent="recall(1)"
            @keydown.down.prevent="recall(-1)"
          />
        </form>
      </div>

      <footer v-if="mode !== 'cli'" class="foot" :class="{ err: isError(lastOutput) }">
        <template v-if="lastCommand">
          <code>$ {{ lastCommand }}</code>
          <span class="out">{{ lastOutput.split('\n').filter(Boolean).slice(-1)[0] ?? '' }}</span>
        </template>
        <span v-else class="dim">{{ info?.host }} · 버튼을 누르면 실행한 명령이 여기에 떠요</span>
      </footer>
    </div>
  </DbModeTabs>
</template>

<style scoped>
.srv {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  background: #fff;
  color: #111418;
  font-size: 13px;
}
.dim {
  color: #6b7785;
  font-size: 12px;
}
.pad {
  padding: 8px 14px;
  margin: 0;
}
code,
pre,
.path,
.fname,
.cmd,
.journal {
  font-family: 'JetBrains Mono', 'D2Coding', Consolas, monospace;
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
button.warn {
  border-color: #111418;
  background: #e4f2fb;
  font-weight: 700;
}
button:focus-visible,
input:focus-visible,
select:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 1px;
}
input,
select {
  padding: 4px 8px;
  border: 1px solid #c9d6e1;
  border-radius: 5px;
  font: inherit;
  font-size: 12px;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid #e1e8ee;
}
.seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 6px;
  background: #eef2f5;
}
.seg button {
  border: 0;
  background: none;
}
.seg button[aria-pressed='true'] {
  background: #111418;
  color: #8fcdf0;
  font-weight: 700;
}
.mini {
  display: inline-block;
  width: 36px;
  height: 5px;
  margin-right: 6px;
  border-radius: 3px;
  background: #e1e8ee;
  vertical-align: middle;
}
.mini i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: #2f8fd0;
}

/* overview */
.overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  gap: 0;
  min-height: 0;
  overflow: auto;
}
.host {
  grid-column: 1 / -1;
  padding: 14px 16px 8px;
}
.host h3 {
  margin: 0;
  font-size: 18px;
}
.host p {
  margin: 2px 0 0;
}
.meters {
  padding: 6px 16px 16px;
}
.meter {
  display: grid;
  grid-template-columns: 110px 1fr auto;
  align-items: center;
  gap: 10px;
  margin: 10px 0;
}
.meter .name {
  font-weight: 700;
}
.meter .val {
  min-width: 120px;
  color: #3d4650;
  font-size: 12px;
  text-align: right;
}
.track {
  height: 10px;
  border-radius: 5px;
  background: #e8eef3;
  overflow: hidden;
}
.fill {
  height: 100%;
  border-radius: 5px;
  background: #8fcdf0;
  transition: width 0.4s;
}
.fill.hot {
  background: #111418;
}
.warnline {
  margin: 6px 0 0;
  padding: 6px 10px;
  border-left: 3px solid #111418;
  background: #e4f2fb;
}
.units {
  padding: 6px 16px 16px;
  border-left: 1px solid #e1e8ee;
}
.units h3 {
  margin: 4px 0 8px;
  font-size: 13px;
}
.units ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.units li {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr);
  gap: 4px 10px;
  margin-bottom: 8px;
  padding: 10px;
  border: 1px solid #e1e8ee;
  border-radius: 7px;
}
.units li.failed {
  border-color: #111418;
}
.dot {
  width: 10px;
  height: 10px;
  margin-top: 4px;
  border-radius: 50%;
  background: #8fcdf0;
}
.failed .dot {
  background: #111418;
}
.inactive .dot {
  background: #c9d6e1;
}
.state {
  margin: 2px 0 0;
  font-size: 12px;
}
.failed .state {
  font-weight: 700;
}
.reason {
  display: block;
  color: #3d4650;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-weight: 400;
  font-size: 11px;
}
.units .acts {
  display: flex;
  flex-wrap: wrap;
  grid-column: 2;
  gap: 4px;
}

/* processes */
.procs,
.hosts,
.logs {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 0;
}
.logs {
  grid-template-rows: auto auto minmax(0, 1fr);
}
.procs input {
  width: 200px;
}
.table {
  min-height: 0;
  overflow: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
th {
  position: sticky;
  top: 0;
  padding: 6px 10px;
  border-bottom: 1px solid #e1e8ee;
  background: #f6f9fb;
  text-align: left;
}
td {
  padding: 5px 10px;
  border-bottom: 1px solid #f0f3f6;
}
.num {
  text-align: right;
  white-space: nowrap;
}
td.cmd {
  max-width: 380px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
tr.hot td {
  font-weight: 700;
}
tr.mine td:first-child {
  box-shadow: inset 3px 0 0 #8fcdf0;
}
td.acts {
  white-space: nowrap;
}

/* logs */
.logs input {
  width: 200px;
}
.follow {
  color: #3d4650;
  font-size: 12px;
}
.same {
  margin: 0;
  padding: 5px 12px;
  background: #f6f9fb;
  font-size: 12px;
}
.journal {
  min-height: 0;
  overflow: auto;
  padding: 6px 0;
  background: #0e1217;
  color: #c9d6e1;
  font-size: 12px;
}
.jl {
  margin: 0;
  padding: 1px 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
.jl .t {
  color: #7d8b98;
}
.jl .u {
  color: #8fcdf0;
}
.jl.warning {
  color: #fff;
}
.jl.err {
  background: #1d2a36;
  color: #fff;
  font-weight: 700;
}

/* files */
.files {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 0;
}
.list,
.detail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
}
.detail {
  border-left: 1px solid #e1e8ee;
}
.crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
.crumb {
  border-color: transparent;
  background: none;
  color: #2f8fd0;
}
.crumb.home {
  margin-right: 6px;
  border-color: #c9d6e1;
  color: #111418;
}
.mode {
  color: #3d4650;
  font-size: 12px;
}
.crumb:nth-child(n + 4)::before {
  content: '/';
  margin-right: 4px;
  color: #a3adb7;
}
.list ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.list li.on .row {
  background: #e4f2fb;
}
.row {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 6px 12px;
  border: 0;
  border-radius: 0;
  border-bottom: 1px solid #f0f3f6;
  background: none;
  text-align: left;
}
.ic {
  width: 18px;
  color: #6b7785;
}
.fname {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.size {
  flex: none;
  color: #3d4650;
  font-size: 12px;
}
.detail .acts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.peek {
  flex: 1;
  margin: 0 14px 14px;
  padding: 8px 10px;
  border-radius: 6px;
  background: #0e1217;
  color: #c9d6e1;
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-all;
}

/* terminal */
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
.cmdline {
  margin: 6px 0 2px;
  color: #8fcdf0;
}
.entry pre {
  margin: 0;
  white-space: pre-wrap;
  font: inherit;
}
.entry pre.err {
  color: #fff;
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
