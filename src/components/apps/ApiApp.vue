<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { curl } from '../../http/curl'
import type { CurlExchange } from '../../http/curl'
import { jq, pretty } from '../../http/jq'
import { REASON, TOKEN_FILE, ensureToken } from '../../http/server'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand, noteHttp } from '../../terminal/workspace'

/**
 * API 클라이언트: what Postman or Insomnia shows (a request on top, the answer below, saved requests and
 * history on the left). Send builds the same `curl …` line the terminal would run and runs it through the
 * same engine, so a mission sees one request either way. "curl 로 보기" shows that line.
 */
const ws = mainWorkspace
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'] as const
type Method = (typeof METHODS)[number]

interface Header {
  on: boolean
  name: string
  value: string
}

interface Saved {
  group: string
  name: string
  method: Method
  url: string
  body?: string
  auth?: boolean
}

const SAVED: Saved[] = [
  { group: '맑은 출근길 API', name: '헬스 체크', method: 'GET', url: 'http://localhost:8080/actuator/health' },
  { group: '맑은 출근길 API', name: '정류장 목록', method: 'GET', url: 'http://localhost:8080/api/stations' },
  {
    group: '맑은 출근길 API',
    name: '버스 도착',
    method: 'GET',
    url: 'http://localhost:8080/api/bus?station=228000710',
  },
  { group: '맑은 출근길 API', name: '미세먼지', method: 'GET', url: 'http://localhost:8080/api/dust?region=수원' },
  { group: '맑은 출근길 API', name: '즐겨찾기 목록', method: 'GET', url: 'http://localhost:8080/api/favorites' },
  {
    group: '맑은 출근길 API',
    name: '즐겨찾기 추가',
    method: 'POST',
    url: 'http://localhost:8080/api/favorites',
    body: '{"station":"228000710"}',
  },
  { group: '사내 API', name: '내 정보', method: 'GET', url: 'https://api.dativus.internal/v1/me', auth: true },
  {
    group: '사내 API',
    name: '팀원 목록',
    method: 'GET',
    url: 'https://api.dativus.internal/v1/staff?team=서비스개발팀',
    auth: true,
  },
  { group: '사내 API', name: '공지', method: 'GET', url: 'https://api.dativus.internal/v1/notices', auth: true },
]

const method = ref<Method>('GET')
const url = ref(SAVED[0]!.url)
const headers = ref<Header[]>([{ on: true, name: 'Accept', value: 'application/json' }])
const body = ref('')
const jsonBody = ref(true)
const token = ref('')
const reqTab = ref<'params' | 'headers' | 'body' | 'auth'>('params')
const resTab = ref<'body' | 'headers' | 'curl'>('body')
const busy = ref(false)
const last = ref<{ ex: CurlExchange | null; err: string; line: string } | null>(null)
const history = ref<{ method: string; url: string; status: number | null }[]>([])

onMounted(() => ensureToken(ws.disk))

const groups = computed(() => {
  const out = new Map<string, Saved[]>()
  for (const s of SAVED) out.set(s.group, [...(out.get(s.group) ?? []), s])
  return [...out]
})

function load(s: Saved) {
  method.value = s.method
  url.value = s.url
  body.value = s.body ?? ''
  jsonBody.value = true
  headers.value = [{ on: true, name: 'Accept', value: 'application/json' }]
  if (s.body) reqTab.value = 'body'
  else if (s.auth) reqTab.value = 'auth'
  else reqTab.value = 'params'
}

// Query parameters: a table over the part after "?", kept in step with the address.
const params = computed(() => {
  const q = url.value.split('?')[1]
  if (!q) return [] as [string, string][]
  return [...new URLSearchParams(q)]
})

function setParam(i: number, key: string, value: string) {
  const [base] = url.value.split('?')
  const ps = params.value.map((p) => [...p] as [string, string])
  if (i >= ps.length) ps.push([key, value])
  else ps[i] = [key, value]
  const kept = ps.filter(([k]) => k)
  url.value = kept.length ? `${base}?${kept.map(([k, v]) => `${k}=${v}`).join('&')}` : base!
}

const newParam = ref({ key: '', value: '' })
function addParam() {
  if (!newParam.value.key) return
  setParam(params.value.length, newParam.value.key, newParam.value.value)
  newParam.value = { key: '', value: '' }
}

const newHeader = ref({ name: '', value: '' })
function addHeader() {
  if (!newHeader.value.name.trim()) return
  headers.value.push({ on: true, name: newHeader.value.name.trim(), value: newHeader.value.value })
  newHeader.value = { name: '', value: '' }
}

async function myToken() {
  await ensureToken(ws.disk)
  token.value = (await ws.disk.readText(TOKEN_FILE)).trim()
}

const quote = (a: string) => (/^[\w./:=~@,%+-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)

/** The curl arguments for what is on screen. */
const args = computed(() => {
  const a: string[] = ['-s']
  if (method.value === 'HEAD') a.push('-I')
  // curl sends POST by itself when there is a body, like the line a developer would type.
  else if (method.value !== 'GET' && !(method.value === 'POST' && body.value)) a.push('-X', method.value)
  for (const h of headers.value) if (h.on && h.name.trim()) a.push('-H', `${h.name.trim()}: ${h.value}`)
  if (token.value.trim()) a.push('-H', `Authorization: Bearer ${token.value.trim()}`)
  if (body.value && method.value !== 'GET' && method.value !== 'HEAD') {
    if (jsonBody.value) a.push('-H', 'Content-Type: application/json')
    a.push('-d', body.value)
  }
  a.push(url.value.trim())
  return a
})

const line = computed(() => ['curl', ...args.value].map((x, i) => (i ? quote(x) : x)).join(' '))

async function send() {
  if (!url.value.trim() || busy.value) return
  busy.value = true
  const shown = line.value
  logCommand(ws, shown, 'shell')
  const r = await curl(ws.disk, args.value, ws.cwd, true)
  noteHttp(ws, r.exchanges)
  const ex = r.exchanges[r.exchanges.length - 1] ?? null
  last.value = { ex, err: r.err, line: shown }
  filtered.value = null
  history.value.unshift({ method: method.value, url: url.value, status: ex?.res?.status ?? null })
  history.value = history.value.slice(0, 12)
  if (resTab.value === 'curl') resTab.value = 'body'
  busy.value = false
  // Missions look again after every request, as after a terminal command.
  await ws.afterChange()
}

const res = computed(() => last.value?.ex?.res ?? null)
const kind = computed(() => {
  const s = res.value?.status ?? 0
  return s >= 500 ? 'bad' : s >= 400 ? 'warn' : s >= 300 ? 'redirect' : s ? 'ok' : ''
})
const size = computed(() => (res.value ? new TextEncoder().encode(res.value.body).length : 0))

// jq on the answer: the same as piping the request into jq in the terminal.
const filter = ref('')
const filtered = ref<{ out: string; err: string } | null>(null)
async function applyJq() {
  if (!res.value || !last.value || !filter.value.trim()) return
  const f = filter.value.trim()
  const r = jq([f], res.value.body, () => null)
  filtered.value = { out: r.out, err: r.err }
  logCommand(ws, `${last.value.line} | jq ${quote(f)}`, 'shell')
  await ws.afterChange()
}

function fromHistory(h: { method: string; url: string }) {
  method.value = h.method as Method
  url.value = h.url
}
</script>

<template>
  <div class="ui">
    <aside>
      <section v-for="[group, items] in groups" :key="group">
        <h4>{{ group }}</h4>
        <button v-for="s in items" :key="s.name" class="saved" @click="load(s)">
          <span class="m" :class="s.method.toLowerCase()">{{ s.method }}</span>
          {{ s.name }}
        </button>
      </section>
      <section>
        <h4>기록</h4>
        <p v-if="!history.length" class="muted">보낸 요청이 여기 남아요</p>
        <button v-for="(h, i) in history" :key="i" class="saved" @click="fromHistory(h)">
          <span class="m" :class="h.method.toLowerCase()">{{ h.method }}</span>
          <span class="code">{{ h.status ?? '실패' }}</span>
          <span class="u">{{ h.url.replace(/^https?:\/\//, '') }}</span>
        </button>
      </section>
    </aside>

    <main>
      <div class="bar">
        <select v-model="method" aria-label="메서드">
          <option v-for="m in METHODS" :key="m">{{ m }}</option>
        </select>
        <input
          v-model="url"
          class="url"
          aria-label="주소"
          placeholder="http://localhost:8080/…"
          @keydown.enter="send"
        />
        <button class="primary" :disabled="busy" @click="send">보내기</button>
      </div>

      <nav>
        <button :class="{ on: reqTab === 'params' }" @click="reqTab = 'params'">
          파라미터 <span v-if="params.length" class="n">{{ params.length }}</span>
        </button>
        <button :class="{ on: reqTab === 'headers' }" @click="reqTab = 'headers'">
          헤더 <span class="n">{{ headers.filter((h) => h.on).length }}</span>
        </button>
        <button :class="{ on: reqTab === 'body' }" @click="reqTab = 'body'">본문</button>
        <button :class="{ on: reqTab === 'auth' }" @click="reqTab = 'auth'">인증</button>
      </nav>

      <div class="req">
        <table v-if="reqTab === 'params'">
          <tr>
            <th>이름</th>
            <th>값</th>
          </tr>
          <tr v-for="([k, v], i) in params" :key="i">
            <td>
              <input
                :value="k"
                aria-label="파라미터 이름"
                @change="setParam(i, ($event.target as HTMLInputElement).value, v)"
              />
            </td>
            <td>
              <input
                :value="v"
                aria-label="파라미터 값"
                @change="setParam(i, k, ($event.target as HTMLInputElement).value)"
              />
            </td>
          </tr>
          <tr>
            <td><input v-model="newParam.key" placeholder="station" aria-label="새 파라미터 이름" /></td>
            <td>
              <input
                v-model="newParam.value"
                placeholder="228000710"
                aria-label="새 파라미터 값"
                @keydown.enter="addParam"
              />
              <button @click="addParam">더하기</button>
            </td>
          </tr>
        </table>

        <table v-else-if="reqTab === 'headers'">
          <tr>
            <th></th>
            <th>이름</th>
            <th>값</th>
          </tr>
          <tr v-for="(h, i) in headers" :key="i">
            <td><input v-model="h.on" type="checkbox" aria-label="이 헤더 보내기" /></td>
            <td><input v-model="h.name" aria-label="헤더 이름" /></td>
            <td>
              <input v-model="h.value" aria-label="헤더 값" />
              <button class="link" @click="headers.splice(i, 1)">빼기</button>
            </td>
          </tr>
          <tr>
            <td></td>
            <td><input v-model="newHeader.name" placeholder="Content-Type" aria-label="새 헤더 이름" /></td>
            <td>
              <input
                v-model="newHeader.value"
                placeholder="application/json"
                aria-label="새 헤더 값"
                @keydown.enter="addHeader"
              />
              <button @click="addHeader">더하기</button>
            </td>
          </tr>
          <tr v-if="token">
            <td></td>
            <td class="muted">Authorization</td>
            <td class="muted">Bearer … (인증 탭)</td>
          </tr>
        </table>

        <div v-else-if="reqTab === 'body'" class="body">
          <label><input v-model="jsonBody" type="checkbox" /> JSON (Content-Type: application/json 붙이기)</label>
          <textarea v-model="body" spellcheck="false" placeholder='{"station":"228000710"}' aria-label="본문" />
          <p v-if="method === 'GET' || method === 'HEAD'" class="muted">GET · HEAD 요청은 본문을 보내지 않아요.</p>
        </div>

        <div v-else class="auth">
          <p>사내 API 는 <code>Authorization: Bearer &lt;토큰&gt;</code> 헤더가 있어야 답해요.</p>
          <input v-model="token" class="token" placeholder="토큰" aria-label="토큰" spellcheck="false" />
          <button @click="myToken">내 토큰 넣기 (~/.dativus/token)</button>
          <button class="link" @click="token = ''">지우기</button>
        </div>
      </div>

      <div class="res">
        <div class="meta">
          <template v-if="res">
            <span class="status" :class="kind">{{ res.status }} {{ REASON[res.status] ?? '' }}</span>
            <span>{{ res.ms }} ms</span>
            <span>{{ size }} B</span>
            <span class="muted">{{ res.version }}</span>
          </template>
          <span v-else-if="last" class="status bad">응답 없음</span>
          <span v-else class="muted">보내기를 누르면 응답이 여기 나와요</span>
          <nav>
            <button :class="{ on: resTab === 'body' }" @click="resTab = 'body'">본문</button>
            <button :class="{ on: resTab === 'headers' }" @click="resTab = 'headers'">헤더</button>
            <button :class="{ on: resTab === 'curl' }" @click="resTab = 'curl'">curl 로 보기</button>
          </nav>
        </div>
        <pre v-if="resTab === 'curl'">{{ line }}</pre>
        <pre v-else-if="last && !res" class="err">{{ last.err || '응답이 없어요' }}</pre>
        <template v-else-if="res && resTab === 'body'">
          <div class="jq">
            <input
              v-model="filter"
              placeholder=".arrivals[0]"
              aria-label="jq 필터"
              spellcheck="false"
              @keydown.enter="applyJq"
            />
            <button :disabled="!filter.trim()" @click="applyJq">jq 필터 적용</button>
            <button v-if="filtered" class="link" @click="filtered = null">전체 보기</button>
          </div>
          <pre v-if="filtered" :class="{ err: !!filtered.err }">{{ filtered.err || filtered.out }}</pre>
          <pre v-else>{{ pretty(res.body) || '(본문 없음)' }}</pre>
        </template>
        <table v-else-if="res" class="rh">
          <tr v-for="([k, v], i) in res.headers" :key="i">
            <th>{{ k }}</th>
            <td>{{ v }}</td>
          </tr>
        </table>
      </div>
    </main>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
  color: #111418;
}
aside {
  width: 230px;
  flex: none;
  overflow: auto;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
  padding: 8px;
}
h4 {
  margin: 10px 4px 4px;
  font-size: 12px;
  color: var(--muted);
}
.saved {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.saved:hover {
  background: var(--sky-soft);
}
.m {
  width: 44px;
  flex: none;
  font-size: 11px;
  font-weight: 700;
}
.code {
  font-size: 11px;
  font-weight: 600;
}
.u {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--muted);
}
main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.bar {
  display: flex;
  gap: 6px;
  padding: 10px;
  border-bottom: 1px solid var(--line);
}
.url {
  flex: 1;
  font-family: var(--mono, monospace);
}
select,
button,
input,
textarea {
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
}
button.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
button.link {
  border: 0;
  background: none;
  color: var(--muted);
  text-decoration: underline;
}
nav {
  display: flex;
  gap: 4px;
  padding: 6px 10px 0;
}
nav button.on {
  border-color: var(--accent);
  background: var(--sky-soft);
  font-weight: 600;
}
.n {
  color: var(--muted);
  font-size: 11px;
}
.req {
  height: 190px;
  flex: none;
  overflow: auto;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
}
table {
  width: 100%;
  border-collapse: collapse;
}
th {
  padding: 4px;
  text-align: left;
  font-weight: 600;
  color: var(--muted);
}
td {
  padding: 2px 4px;
}
td input:not([type='checkbox']) {
  width: calc(100% - 70px);
  font-family: var(--mono, monospace);
}
.body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
}
textarea {
  flex: 1;
  min-height: 100px;
  font-family: var(--mono, monospace);
  resize: none;
}
.auth {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.auth p {
  width: 100%;
  margin: 0;
}
.token {
  width: 260px;
  font-family: var(--mono, monospace);
}
.res {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.meta {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
}
.meta nav {
  margin-left: auto;
  padding: 0;
}
.status {
  padding: 2px 8px;
  border-radius: 6px;
  font-weight: 700;
}
.status.ok {
  background: var(--sky-soft);
  color: #0d4f7a;
}
.status.redirect {
  background: #eef2f5;
}
.status.warn,
.status.bad {
  background: #111418;
  color: #fff;
}
pre {
  flex: 1;
  margin: 0;
  padding: 10px;
  overflow: auto;
  background: #0e1217;
  color: #e4f2fb;
  font-family: var(--mono, monospace);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
.rh {
  margin: 0 10px;
}
.jq {
  display: flex;
  gap: 6px;
  padding: 0 10px 6px;
}
.jq input {
  flex: 1;
  font-family: var(--mono, monospace);
}
.rh th {
  width: 220px;
  font-family: var(--mono, monospace);
}
.rh td {
  font-family: var(--mono, monospace);
}
.muted {
  color: var(--muted);
}
code {
  font-family: var(--mono, monospace);
}
</style>
