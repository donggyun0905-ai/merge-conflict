<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LEVELS } from '../../registry/avro'
import type { Level } from '../../registry/avro'
import { REGISTRY_URL, levelOf, readRegistry, registryApi, schemaText } from '../../registry/engine'
import type { RegistryState } from '../../registry/engine'
import { logCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'

/**
 * Kafka UI's Schema Registry page: subjects, their versions and schemas, the compatibility level,
 * and a box to check or register a new version. Every action is the registry's REST call that curl
 * makes (registry/engine.ts `registryApi`), and the curl line is shown and kept in the command log.
 */
const props = defineProps<{ ws: Workspace; active: boolean }>()
const emit = defineEmits<{ ran: [cmd: string, out: string, bad: boolean] }>()

const state = ref<RegistryState | null>(null)
const subject = ref<string | null>(null)
const version = ref<number | null>(null)
const draft = ref('')
const verdict = ref<{ ok: boolean; text: string } | null>(null)

async function refresh() {
  state.value = await readRegistry(props.ws.disk)
}
watch(
  () => props.active,
  (on) => {
    if (on) void refresh()
  },
  { immediate: true },
)

const subjects = computed(() =>
  Object.entries(state.value?.subjects ?? {})
    .filter(([, s]) => s.versions.length)
    .map(([name, s]) => ({ name, latest: s.versions.at(-1)!, count: s.versions.length }))
    .sort((a, b) => a.name.localeCompare(b.name)),
)
const current = computed(() => (subject.value ? state.value?.subjects[subject.value] : undefined))
const shown = computed(() => {
  const v = current.value?.versions.find((x) => x.version === version.value) ?? current.value?.versions.at(-1)
  if (!v || !state.value) return null
  return { ...v, schema: JSON.stringify(JSON.parse(schemaText(state.value, v.id)!), null, 2) }
})

function open(name: string) {
  subject.value = name
  version.value = null
  verdict.value = null
  draft.value = ''
  void call('GET', `/subjects/${name}/versions/latest`)
}

const H = "-H 'Content-Type: application/vnd.schemaregistry.v1+json'"
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

/** One REST call, as curl would make it: logged, then the page reloads. */
async function call(method: string, path: string, body?: unknown) {
  const text = body === undefined ? '' : JSON.stringify(body)
  const cmd =
    method === 'GET'
      ? `curl -s ${REGISTRY_URL}${path}`
      : `curl -s -X ${method} ${REGISTRY_URL}${path} ${H} -d ${quote(text)}`
  const [p, q] = path.split('?')
  const res = await registryApi(props.ws.disk, {
    method,
    path: p!,
    query: new URLSearchParams(q ?? ''),
    headers: { 'content-type': 'application/vnd.schemaregistry.v1+json' },
    body: text,
  })
  const bad = res.status >= 400
  emit('ran', cmd, res.body.length > 300 ? `${res.body.slice(0, 300)}…` : res.body, bad)
  logCommand(props.ws, cmd, 'shell')
  await refresh()
  await props.ws.afterChange()
  return res
}

/** The draft as a schema string (compact), or why it isn't JSON. */
function draftSchema(): string | null {
  try {
    return JSON.stringify(JSON.parse(draft.value))
  } catch (e) {
    verdict.value = { ok: false, text: `JSON 이 아니에요: ${(e as Error).message}` }
    return null
  }
}

async function check() {
  const schema = draftSchema()
  if (!schema || !subject.value) return
  const res = await call('POST', `/compatibility/subjects/${subject.value}/versions/latest?verbose=true`, { schema })
  const r = JSON.parse(res.body) as { is_compatible?: boolean; messages?: string[]; message?: string }
  verdict.value =
    res.status >= 400
      ? { ok: false, text: r.message ?? res.body }
      : { ok: !!r.is_compatible, text: r.is_compatible ? '호환돼요. 등록할 수 있어요.' : (r.messages ?? []).join('\n') }
}

async function registerDraft() {
  const schema = draftSchema()
  if (!schema || !subject.value) return
  const res = await call('POST', `/subjects/${subject.value}/versions`, { schema })
  const r = JSON.parse(res.body) as { id?: number; message?: string }
  verdict.value =
    res.status >= 400 ? { ok: false, text: r.message ?? res.body } : { ok: true, text: `등록됐어요 (id ${r.id}).` }
  version.value = null
}

async function setLevel(level: Level) {
  if (!subject.value) return
  await call('PUT', `/config/${subject.value}`, { compatibility: level })
}

function copyLatest() {
  if (shown.value) draft.value = shown.value.schema
}
</script>

<template>
  <section class="pad">
    <template v-if="!subject">
      <h1>Schema Registry</h1>
      <p class="muted small">
        {{ REGISTRY_URL }} · 전체 호환성 <strong>{{ state?.level }}</strong> · 주제 (subject) 이름은 보통
        <code>토픽-value</code>
      </p>
      <table class="grid click">
        <thead>
          <tr>
            <th>Subject</th>
            <th class="num">버전 수</th>
            <th class="num">최신 버전</th>
            <th class="num">Schema id</th>
            <th>호환성</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in subjects" :key="s.name" @click="open(s.name)">
            <td class="mono strong">{{ s.name }}</td>
            <td class="num">{{ s.count }}</td>
            <td class="num">{{ s.latest.version }}</td>
            <td class="num">{{ s.latest.id }}</td>
            <td>{{ state ? levelOf(state, s.name) : '' }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <template v-else>
      <p class="crumb"><button class="link" @click="subject = null">Schema Registry</button> / {{ subject }}</p>
      <div class="head">
        <h1 class="mono">{{ subject }}</h1>
        <label class="small"
          >호환성
          <select
            :value="state ? levelOf(state, subject) : 'BACKWARD'"
            aria-label="호환성 단계"
            @change="setLevel(($event.target as HTMLSelectElement).value as Level)"
          >
            <option v-for="l in LEVELS" :key="l" :value="l">{{ l }}</option>
          </select>
        </label>
      </div>
      <div class="row versions" role="tablist" aria-label="버전">
        <button
          v-for="v in current?.versions ?? []"
          :key="v.version"
          :class="{ on: shown?.version === v.version }"
          @click="((version = v.version), call('GET', `/subjects/${subject}/versions/${v.version}`))"
        >
          v{{ v.version }} (id {{ v.id }})
        </button>
      </div>
      <pre v-if="shown" class="schema mono">{{ shown.schema }}</pre>

      <h2>새 버전</h2>
      <p class="muted small">
        스키마 JSON 을 넣고 먼저 호환성을 검사해요. 필드를 더할 때는 <code>"default"</code> 를 같이 둬요.
        <button class="link" @click="copyLatest">최신 버전 복사해 오기</button>
      </p>
      <textarea v-model="draft" class="mono draft" rows="10" spellcheck="false" aria-label="새 스키마" />
      <div class="row">
        <button class="btn" :disabled="!draft.trim()" @click="check">호환성 검사</button>
        <button class="btn primary" :disabled="!draft.trim()" @click="registerDraft">등록</button>
      </div>
      <pre v-if="verdict" :class="['verdict', { bad: !verdict.ok }]">{{ verdict.text }}</pre>
    </template>
  </section>
</template>

<style scoped>
.pad {
  padding: 16px 20px 24px;
}
h1 {
  margin: 0 0 12px;
  font-size: 20px;
}
h2 {
  margin: 16px 0 6px;
  font-size: 14px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.crumb {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: #1d6fa5;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
}
.mono {
  font-family: var(--mono);
}
.strong {
  font-weight: 700;
}
.muted {
  color: var(--muted);
}
.small {
  font-size: 12px;
}
.num {
  text-align: right;
}
.grid {
  width: 100%;
  border-collapse: collapse;
}
.grid th,
.grid td {
  padding: 6px 8px;
  border-bottom: 1px solid #e3e8ed;
  text-align: left;
}
.grid th.num,
.grid td.num {
  text-align: right;
}
.grid.click tbody tr {
  cursor: pointer;
}
.grid.click tbody tr:hover {
  background: #eef7fd;
}
.versions button {
  padding: 4px 10px;
  border: 1px solid #c9d6e1;
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
.versions button.on {
  background: #8fcdf0;
  border-color: #8fcdf0;
  font-weight: 700;
}
.schema,
.verdict {
  margin: 8px 0;
  padding: 10px 12px;
  border-radius: 6px;
  background: #f4f7fa;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
.verdict.bad {
  background: #111418;
  color: #fff;
}
.draft {
  width: 100%;
  box-sizing: border-box;
  padding: 8px;
  border: 1px solid #c9d6e1;
  border-radius: 6px;
  font-size: 12px;
}
.btn {
  padding: 6px 12px;
  border: 1px solid #c9d6e1;
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
.btn.primary {
  background: #8fcdf0;
  border-color: #8fcdf0;
  font-weight: 700;
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
