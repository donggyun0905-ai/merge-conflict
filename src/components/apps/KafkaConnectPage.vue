<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { AVRO_CONVERTER, CONNECT_URL, DEBEZIUM_CLASS, connectApi, pumpCdc, readConnect } from '../../cdc/engine'
import type { ConnectState } from '../../cdc/engine'
import { logCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'

/**
 * Kafka UI's Kafka Connect page: the Debezium connectors on the company DB (status, the task's
 * error, pause · resume · restart · delete) and a form that builds a new connector's config. Every
 * action is the Connect REST call curl makes (cdc/engine.ts `connectApi`), shown and logged.
 */
const props = defineProps<{ ws: Workspace; active: boolean }>()
const emit = defineEmits<{ ran: [cmd: string, out: string, bad: boolean] }>()

const state = ref<ConnectState | null>(null)
async function refresh() {
  await pumpCdc(props.ws).catch((e) => console.error(e))
  state.value = await readConnect(props.ws.disk)
}
watch(
  () => props.active,
  (on) => {
    if (on) void refresh()
  },
  { immediate: true },
)

const list = computed(() => Object.entries(state.value?.connectors ?? {}).sort(([a], [b]) => a.localeCompare(b)))

const form = reactive({
  name: '',
  prefix: 'dtv',
  tables: 'public.members',
  snapshot: 'initial',
  avro: false,
})
const config = computed(() => ({
  name: form.name,
  config: {
    'connector.class': DEBEZIUM_CLASS,
    'database.hostname': 'db-01',
    'database.port': '5432',
    'database.user': 'debezium',
    'database.password': '${file:/etc/connect/secrets.properties:db.password}',
    'database.dbname': 'postgres',
    'topic.prefix': form.prefix,
    'table.include.list': form.tables,
    'snapshot.mode': form.snapshot,
    'plugin.name': 'pgoutput',
    ...(form.avro
      ? { 'value.converter': AVRO_CONVERTER, 'value.converter.schema.registry.url': 'http://schema-registry:8081' }
      : {}),
  },
}))
const preview = computed(() => JSON.stringify(config.value, null, 2))
const message = ref<{ ok: boolean; text: string } | null>(null)

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

async function call(method: string, path: string, body?: unknown) {
  const text = body === undefined ? '' : JSON.stringify(body)
  const head = method === 'GET' ? 'curl -s' : `curl -s -X ${method}`
  const cmd = `${head} ${CONNECT_URL}${path}${text ? ` -H 'Content-Type: application/json' -d ${quote(text)}` : ''}`
  const res = await connectApi(props.ws.disk, props.ws.db, {
    method,
    path,
    query: new URLSearchParams(),
    headers: { 'content-type': 'application/json' },
    body: text,
  })
  const bad = res.status >= 400
  emit(
    'ran',
    cmd,
    res.body ? (res.body.length > 300 ? `${res.body.slice(0, 300)}…` : res.body) : `HTTP ${res.status}`,
    bad,
  )
  logCommand(props.ws, cmd, 'shell')
  await refresh()
  await props.ws.afterChange()
  return res
}

async function create() {
  const res = await call('POST', '/connectors', config.value)
  const r = JSON.parse(res.body || '{}') as { message?: string }
  message.value =
    res.status >= 400
      ? { ok: false, text: r.message ?? res.body }
      : { ok: true, text: '만들었어요. 스냅샷이 토픽에 들어갔어요.' }
}
</script>

<template>
  <section class="pad">
    <h1>Kafka Connect</h1>
    <p class="muted small">
      {{ CONNECT_URL }} · Debezium PostgreSQL 커넥터가 회사 DB (db-01) 의 변경을 토픽
      &lt;접두사&gt;.&lt;스키마&gt;.&lt;표&gt; 로 보내요
    </p>
    <table class="grid">
      <thead>
        <tr>
          <th>Name</th>
          <th>Tables</th>
          <th>Topic prefix</th>
          <th>Task</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <template v-for="[name, c] in list" :key="name">
          <tr>
            <td class="mono strong">{{ name }}</td>
            <td class="mono">{{ c.config['table.include.list'] ?? '(public 전체)' }}</td>
            <td class="mono">{{ c.config['topic.prefix'] }}</td>
            <td>
              <strong>{{ c.state }}</strong>
            </td>
            <td class="row">
              <button v-if="c.state === 'RUNNING'" class="btn" @click="call('PUT', `/connectors/${name}/pause`)">
                Pause
              </button>
              <button v-if="c.state === 'PAUSED'" class="btn" @click="call('PUT', `/connectors/${name}/resume`)">
                Resume
              </button>
              <button v-if="c.state === 'FAILED'" class="btn" @click="call('POST', `/connectors/${name}/restart`)">
                Restart
              </button>
              <button class="btn" @click="call('GET', `/connectors/${name}/status`)">Status</button>
              <button class="btn" @click="call('DELETE', `/connectors/${name}`)">Delete</button>
            </td>
          </tr>
          <tr v-if="c.trace">
            <td colspan="5">
              <pre class="verdict bad">{{ c.trace }}</pre>
            </td>
          </tr>
        </template>
        <tr v-if="!list.length">
          <td colspan="5" class="muted">커넥터가 없어요</td>
        </tr>
      </tbody>
    </table>

    <h2>새 커넥터 (Debezium PostgreSQL)</h2>
    <div class="form">
      <label>이름 <input v-model="form.name" placeholder="orders-cdc" /></label>
      <label>topic.prefix <input v-model="form.prefix" /></label>
      <label>table.include.list <input v-model="form.tables" class="wide" /></label>
      <label
        >snapshot.mode
        <select v-model="form.snapshot">
          <option value="initial">initial (지금 있는 줄부터)</option>
          <option value="no_data">no_data (이제부터 바뀌는 것만)</option>
        </select>
      </label>
      <label><input v-model="form.avro" type="checkbox" /> 값은 Avro (스키마 레지스트리)</label>
    </div>
    <pre class="schema mono">{{ preview }}</pre>
    <button class="btn primary" :disabled="!form.name.trim()" @click="create">만들기 (POST /connectors)</button>
    <pre v-if="message" :class="['verdict', { bad: !message.ok }]">{{ message.text }}</pre>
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

.form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 12px;
}
.form input:not([type='checkbox']),
.form select {
  margin-left: 4px;
  padding: 4px 6px;
  border: 1px solid #c9d6e1;
  border-radius: 6px;
  font: inherit;
}
.form input.wide {
  width: 240px;
}
</style>
