<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { DOCKER_VERSION, ago, docker, imageSize, readState, sizeText } from '../../docker/engine'
import type { DockerState, Image } from '../../docker/engine'
import { mainWorkspace } from '../../game/workspaces'
import { HOME } from '../../terminal/fs'
import { displayPath, resolvePath } from '../../terminal/io'
import { logCommand } from '../../terminal/workspace'

/**
 * Docker Desktop, small: build an image from a folder's Dockerfile, see images and their layers,
 * run one (env, a folder mounted in, --rm), tag and push to the company registry, read a finished
 * container's logs. Every button runs the same `docker …` line as the terminal and logs it.
 */
const props = defineProps<{ active: boolean }>()
const ws = mainWorkspace
const tab = ref<'build' | 'images' | 'containers'>('build')
const state = ref<DockerState | null>(null)
const busy = ref(false)
const output = ref('')
const now = ref(Date.now())

const folder = ref('~')
const tag = ref('')
const noCache = ref(false)
const dockerfile = ref<string | null>(null)

const pickedImage = ref('')
const runName = ref('')
const runEnv = ref('')
const runHost = ref('')
const runTarget = ref('/data')
const runRm = ref(true)
const runCmd = ref('')
const pushRef = ref('')

const pickedContainer = ref('')

async function load() {
  // The image list is what `docker images` prints: logged like the terminal line (opening the app is reading it).
  await docker(ws.disk, ['images'], ws.cwd)
  logCommand(ws, 'docker images', 'shell')
  state.value = await readState(ws.disk)
  now.value = Date.now()
  await readDockerfile()
  await ws.afterChange()
}
onMounted(() => {
  if (ws.cwd !== HOME) folder.value = displayPath(ws.cwd)
  void load()
})
watch(
  () => props.active,
  (on) => on && !busy.value && void load(),
)

async function readDockerfile() {
  const path = `${resolvePath(folder.value.trim() || '.', ws.cwd)}/Dockerfile`
  dockerfile.value = (await ws.disk.exists(path)) ? await ws.disk.readText(path) : null
}
watch(folder, () => void readDockerfile())

const quote = (a: string) => (/^[\w./:=~@-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)

async function run(args: string[]) {
  if (busy.value) return
  busy.value = true
  const line = `docker ${args.map(quote).join(' ')}`
  logCommand(ws, line, 'shell')
  output.value = `$ ${line}\n…`
  try {
    const r = await docker(ws.disk, args, ws.cwd)
    output.value = `$ ${line}\n${r.out}${r.code ? `\n(종료 코드 ${r.code})` : ''}`
    state.value = await readState(ws.disk)
    now.value = Date.now()
    await ws.afterChange()
  } finally {
    busy.value = false
  }
}

const images = computed(() =>
  [...(state.value?.images ?? [])]
    .sort((a, b) => b.created - a.created)
    .flatMap((im) => im.tags.map((t) => ({ ref: t, im }))),
)
const image = computed<Image | undefined>(() => images.value.find((x) => x.ref === pickedImage.value)?.im)
const containers = computed(() => [...(state.value?.containers ?? [])].reverse())
const container = computed(() => containers.value.find((c) => c.id === pickedContainer.value))

function build() {
  const t = tag.value.trim()
  void run(['build', ...(t ? ['-t', t] : []), ...(noCache.value ? ['--no-cache'] : []), folder.value.trim() || '.'])
}

function startContainer() {
  const ref = pickedImage.value
  if (!ref) return
  const args = ['run']
  if (runRm.value) args.push('--rm')
  if (runName.value.trim()) args.push('--name', runName.value.trim())
  for (const l of runEnv.value.split('\n').map((x) => x.trim())) if (l.includes('=')) args.push('-e', l)
  if (runHost.value.trim()) {
    const host = resolvePath(runHost.value.trim(), ws.cwd)
    args.push('-v', `${host}:${runTarget.value.trim() || '/data'}`)
  }
  args.push(ref)
  if (runCmd.value.trim()) args.push(...runCmd.value.trim().split(/\s+/))
  void run(args)
}

async function push() {
  const src = pickedImage.value
  const dst = pushRef.value.trim()
  if (!src || !dst) return
  if (dst !== src) await run(['tag', src, dst])
  pickedImage.value = dst.includes(':') ? dst : `${dst}:latest`
  await run(['push', dst])
}

const layerMax = computed(() => Math.max(1, ...(image.value?.layers.map((l) => l.size) ?? [1])))
const statusText = (code: number) => (code === 0 ? '끝남 (0)' : `실패 (${code})`)
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">Docker</strong>
      <span class="ver">{{ DOCKER_VERSION }}</span>
      <nav role="tablist">
        <button role="tab" :aria-selected="tab === 'build'" :class="{ on: tab === 'build' }" @click="tab = 'build'">
          빌드
        </button>
        <button role="tab" :aria-selected="tab === 'images'" :class="{ on: tab === 'images' }" @click="tab = 'images'">
          이미지 {{ images.length }}
        </button>
        <button
          role="tab"
          :aria-selected="tab === 'containers'"
          :class="{ on: tab === 'containers' }"
          @click="tab = 'containers'"
        >
          컨테이너 {{ containers.length }}
        </button>
      </nav>
    </header>

    <div class="body">
      <section v-if="tab === 'build'" class="main">
        <div class="form">
          <label>폴더 <input v-model="folder" aria-label="빌드할 폴더" placeholder="~/edu-docker" /></label>
          <label>이름:태그 <input v-model="tag" aria-label="이미지 이름과 태그" placeholder="edu-hello:1.0" /></label>
          <label class="check"><input v-model="noCache" type="checkbox" /> 캐시 없이 (--no-cache)</label>
          <button class="primary" :disabled="busy" @click="build">빌드</button>
        </div>
        <h3>{{ folder }}/Dockerfile</h3>
        <pre v-if="dockerfile !== null" class="file" aria-label="Dockerfile">{{ dockerfile }}</pre>
        <p v-else class="empty">이 폴더에 Dockerfile 이 없어요. 코드 앱으로 만들어요.</p>
      </section>

      <section v-else-if="tab === 'images'" class="main split">
        <table class="list" aria-label="이미지 목록">
          <thead>
            <tr>
              <th>이름:태그</th>
              <th>ID</th>
              <th>크기</th>
              <th>만든 때</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="x in images"
              :key="x.ref"
              :class="{ on: pickedImage === x.ref }"
              @click="((pickedImage = x.ref), (pushRef = x.ref))"
            >
              <td>
                <button class="link" @click.stop="((pickedImage = x.ref), (pushRef = x.ref))">{{ x.ref }}</button>
              </td>
              <td class="mono">{{ x.im.id }}</td>
              <td>{{ sizeText(imageSize(x.im)) }}</td>
              <td>{{ ago(x.im.created, now) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="image" class="side">
          <h3>{{ pickedImage }} · 층 {{ image.layers.length }}개 · {{ sizeText(imageSize(image)) }}</h3>
          <ol class="layers" aria-label="이미지 층">
            <li v-for="l in image.layers" :key="l.key">
              <span class="bar" :style="{ width: `${Math.max(2, (l.size / layerMax) * 100)}%` }" />
              <code>{{ l.createdBy.replace(' # buildkit', '') }}</code>
              <b>{{ sizeText(l.size) }}</b>
            </li>
          </ol>
          <p class="meta">작업 폴더 {{ image.workdir }} · 실행 명령 {{ image.cmd.join(' ') }}</p>

          <h3>실행 (docker run)</h3>
          <div class="grid2">
            <label>환경 변수 (줄마다 키=값)<textarea v-model="runEnv" rows="2" aria-label="환경 변수" /></label>
            <label>
              폴더 붙이기 (-v)
              <span class="row">
                <input v-model="runHost" aria-label="붙일 내 폴더" placeholder="~/edu-docker/data" />
                <span>→</span>
                <input v-model="runTarget" aria-label="컨테이너 안 경로" class="short" />
              </span>
            </label>
            <label>이름 (비우면 자동)<input v-model="runName" aria-label="컨테이너 이름" /></label>
            <label
              >명령 (비우면 이미지의 CMD)<input v-model="runCmd" aria-label="실행할 명령" placeholder="ls -a"
            /></label>
          </div>
          <div class="row">
            <label class="check"><input v-model="runRm" type="checkbox" /> 끝나면 지우기 (--rm)</label>
            <button class="primary" :disabled="busy" @click="startContainer">실행</button>
          </div>

          <h3>사내 레지스트리에 올리기</h3>
          <div class="row">
            <input v-model="pushRef" aria-label="올릴 이름" class="wide" />
            <button :disabled="busy" @click="push">태그 붙이고 올리기 (push)</button>
          </div>
          <div class="row">
            <button :disabled="busy" @click="run(['rmi', pickedImage])">이 태그 지우기 (rmi)</button>
          </div>
        </div>
        <p v-else class="empty side">이미지를 고르면 층 · 실행 · 올리기가 나와요.</p>
      </section>

      <section v-else class="main split">
        <table class="list" aria-label="컨테이너 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>이미지</th>
              <th>상태</th>
              <th>만든 때</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in containers"
              :key="c.id"
              :class="{ on: pickedContainer === c.id }"
              @click="pickedContainer = c.id"
            >
              <td>
                <button class="link" @click.stop="pickedContainer = c.id">{{ c.name }}</button>
              </td>
              <td>{{ c.image }}</td>
              <td :class="{ bad: c.exitCode }">{{ statusText(c.exitCode) }}</td>
              <td>{{ ago(c.created, now) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!containers.length" class="empty">
          컨테이너가 없어요. --rm 으로 돌린 컨테이너는 끝나면 지워져서 여기 남지 않아요.
        </p>
        <div v-if="container" class="side">
          <h3>{{ container.name }} · {{ container.cmd.join(' ') }}</h3>
          <p class="meta">
            <span v-for="(v, k) in container.env" :key="k">{{ k }}={{ v }} </span>
            <span v-for="[h, c] in container.volumes" :key="c">{{ displayPath(h) }} → {{ c }} </span>
          </p>
          <pre class="file" aria-label="컨테이너 로그">{{ container.logs || '(출력 없음)' }}</pre>
          <div class="row">
            <button :disabled="busy" @click="run(['logs', container.name])">로그 (logs)</button>
            <button :disabled="busy" @click="run(['rm', container.name])">지우기 (rm)</button>
          </div>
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
  margin-left: 12px;
}
nav button.on {
  border-color: var(--accent);
  background: var(--sky-soft);
  font-weight: 600;
}
select,
button,
input,
textarea {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
}
button {
  cursor: pointer;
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
  color: var(--ink);
  text-align: left;
}
button:disabled {
  cursor: default;
  opacity: 0.6;
}
button:focus-visible,
input:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--sky-strong);
}
.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.main {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 10px 12px;
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 440px;
  gap: 12px;
}
.form,
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}
.form label,
.grid2 label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--muted);
  font-size: 12px;
}
.form input:not([type='checkbox']) {
  width: 220px;
}
label.check {
  flex-direction: row;
  align-items: center;
  gap: 4px;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 10px;
}
.grid2 input,
.grid2 textarea {
  width: 100%;
  box-sizing: border-box;
  color: var(--ink);
}
.grid2 .row {
  margin: 0;
  flex-wrap: nowrap;
}
input.short {
  width: 70px;
  flex: none;
}
input.wide {
  flex: 1;
  min-width: 0;
}
h3 {
  margin: 10px 0 4px;
  font-size: 13px;
}
.file,
.out {
  margin: 4px 0 0;
  padding: 8px;
  overflow: auto;
  border-radius: 6px;
  background: var(--term-bg);
  color: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
  font-variant-ligatures: none;
  white-space: pre-wrap;
}
.out {
  max-height: 34%;
  margin: 0;
  border-radius: 0;
}
.empty {
  color: var(--muted);
}
.list {
  width: 100%;
  border-collapse: collapse;
  align-self: start;
}
.list th,
.list td {
  padding: 4px 6px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.list th {
  color: var(--muted);
  font-weight: 400;
  font-size: 12px;
}
.list tbody tr {
  cursor: pointer;
}
.list tr.on {
  background: var(--sky-soft);
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
td.bad {
  font-weight: 600;
}
.side {
  min-width: 0;
}
.layers {
  margin: 0;
  padding: 0;
  list-style: none;
}
.layers li {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 6px;
  border-bottom: 1px solid var(--line);
}
.layers .bar {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--sky-soft);
  z-index: 0;
}
.layers code,
.layers b {
  position: relative;
  z-index: 1;
  overflow: hidden;
  font-family: var(--mono);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  margin: 4px 0;
  color: var(--muted);
  font-size: 12px;
  word-break: break-all;
}
</style>
