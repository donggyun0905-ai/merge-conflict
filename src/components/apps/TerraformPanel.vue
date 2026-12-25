<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { held, readTfState, sources } from '../../terraform/engine'
import { runTerraform } from '../../terraform/cli'
import { TfError } from '../../terraform/hcl'
import { mainWorkspace } from '../../game/workspaces'
import { HOME } from '../../terminal/fs'
import { resolvePath } from '../../terminal/io'
import { logCommand } from '../../terminal/workspace'

/**
 * The cloud console's Terraform tab: the folder with the *.tf files, what the state holds, and init · plan ·
 * apply · import as buttons. Each runs the line the terminal would (`cd ~/… && terraform plan -out=tfplan`), so the
 * apply button carries out exactly the plan shown above it.
 */
const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const ws = mainWorkspace
const folder = ref('~/edu-terraform')
const folders = ref<string[]>([])
const files = ref<string[]>([])
const kept = ref<{ addr: string; id: string }[]>([])
const out = ref<string[]>([])
const ran = ref('')
const busy = ref(false)
const planned = ref(false)
const importTo = ref('')
const importId = ref('')
const lockId = ref('')
const locked = ref(false)

const dir = computed(() => resolvePath(folder.value.trim() || '~', HOME))
const short = (p: string) => (p.startsWith(HOME) ? `~${p.slice(HOME.length)}` : p)

/** Folders with a *.tf file, two levels under home (jobs of the subsidiary live in ~/black/<job>). */
async function look() {
  const found: string[] = []
  const walk = async (at: string, depth: number) => {
    const names = await ws.disk.pfs.readdir(at).catch(() => [] as string[])
    if (names.some((n) => n.endsWith('.tf'))) found.push(short(at))
    if (depth)
      for (const n of names)
        if (!n.startsWith('.') && n !== 'node_modules' && (await ws.disk.isDir(`${at}/${n}`)))
          await walk(`${at}/${n}`, depth - 1)
  }
  await walk(HOME, 2)
  folders.value = found
  if (!found.includes(folder.value) && found.length) folder.value = found[0]!
}

async function refresh() {
  files.value = Object.keys(await sources(ws.disk, dir.value))
  locked.value = await ws.disk.exists(`${dir.value}/.terraform.tfstate.lock.info`)
  try {
    kept.value = held(await readTfState(ws.disk, dir.value)).map((h) => ({
      addr: h.addr,
      id: String(h.inst.attributes.id),
    }))
  } catch (e) {
    if (!(e instanceof TfError)) throw e
    kept.value = []
  }
}

const quote = (a: string) => (/^[\w./:=~@,*-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)

async function run(args: string[]) {
  busy.value = true
  const line = `cd ${quote(short(dir.value))} && terraform ${args.map(quote).join(' ')}`
  logCommand(ws, line, 'shell')
  const r = await runTerraform(ws.disk, dir.value, args)
  ran.value = line
  out.value = r.lines
  await refresh()
  emit('changed')
  busy.value = false
  await ws.afterChange()
  return r
}

const planNow = async () => {
  planned.value = !(await run(['plan', '-out=tfplan'])).code
}
const applyNow = async () => {
  await run(['apply', 'tfplan'])
  planned.value = false
}
async function importNow() {
  const to = importTo.value.trim()
  const id = importId.value.trim()
  if (!to || !id) return
  if (!(await run(['import', to, id])).code) importTo.value = ''
}
async function unlock() {
  if (!lockId.value.trim()) return
  if (!(await run(['force-unlock', lockId.value.trim()])).code) lockId.value = ''
}
async function pickFolder() {
  planned.value = false
  out.value = []
  ran.value = ''
  await refresh()
}

/** The lines worth reading first: what is made (+), changed (~), destroyed (-), and the count. */
const mark = (l: string) => {
  const m = /^\s*(-\/\+|\+|-|~) /.exec(l)?.[1]
  if (/^Plan: |^No changes|Apply complete!/.test(l)) return 'sum'
  return m === '+' ? 'add' : m === '~' ? 'chg' : m ? 'del' : ''
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  await look()
  await refresh()
  timer = setInterval(async () => {
    if (!props.active || busy.value) return
    await look()
    await refresh()
  }, 4000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <section class="split">
    <div>
      <div class="bar">
        <label class="grow"
          >폴더
          <input v-model="folder" class="grow" list="tf-folders" aria-label="Terraform 폴더" @change="pickFolder" />
        </label>
        <datalist id="tf-folders">
          <option v-for="f in folders" :key="f" :value="f" />
        </datalist>
      </div>
      <p class="note">{{ files.length ? files.join(' · ') : '이 폴더에는 *.tf 파일이 없어요.' }}</p>
      <h4>terraform 이 맡은 것 ({{ kept.length }})</h4>
      <table aria-label="상태 목록">
        <tbody>
          <tr v-if="!kept.length">
            <td class="note">아직 없어요</td>
          </tr>
          <tr v-for="k in kept" :key="k.addr">
            <td>
              <code>{{ k.addr }}</code>
              <small>{{ k.id }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div>
      <div class="bar">
        <button :disabled="busy" @click="run(['init'])">init</button>
        <button class="primary" :disabled="busy" @click="planNow">plan</button>
        <button :disabled="busy || !planned" @click="applyNow">apply</button>
        <button :disabled="busy" @click="run(['state', 'list'])">state list</button>
        <button :disabled="busy" @click="run(['fmt'])">fmt</button>
        <span class="note">apply 는 바로 앞에서 본 plan 을 그대로 실행해요.</span>
      </div>
      <div class="bar">
        <input v-model="importTo" class="grow" aria-label="가져올 주소" placeholder="aws_s3_bucket.이름" />
        <input v-model="importId" class="grow" aria-label="가져올 id" placeholder="진짜 이름 (id)" />
        <button :disabled="busy || !importTo.trim() || !importId.trim()" @click="importNow">import</button>
      </div>
      <div v-if="locked" class="bar">
        <strong>상태가 잠겨 있어요.</strong>
        <input v-model="lockId" class="grow" aria-label="잠금 ID" placeholder="plan 오류에 나온 ID" />
        <button :disabled="busy || !lockId.trim()" @click="unlock">force-unlock</button>
      </div>
      <div v-if="ran" class="out" role="log" aria-label="terraform 결과">
        <div class="cmd">$ {{ ran }}</div>
        <div v-for="(l, i) in out" :key="i" :class="mark(l)">{{ l || ' ' }}</div>
      </div>
      <p v-else class="note">
        코드는 <strong>코드</strong> 앱에서 고쳐요. init 은 폴더마다 한 번, 그다음은 plan 을 읽고 apply 예요.
      </p>
    </div>
  </section>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.6fr);
  gap: 14px;
  align-items: start;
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
  gap: 6px;
  color: var(--muted);
}
.grow {
  flex: 1;
  min-width: 140px;
}
button,
input {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: #111418;
  font: inherit;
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
h4 {
  margin: 12px 0 6px;
  font-size: 13px;
}
.note {
  color: var(--muted);
}
table {
  width: 100%;
  border-collapse: collapse;
}
td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--line);
  word-break: break-all;
}
td small {
  display: block;
  color: var(--muted);
}
.out {
  padding: 8px 10px;
  border-radius: 6px;
  background: #121417;
  color: #aeb8c2;
  font-family: var(--mono, monospace);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
  font-variant-ligatures: none;
}
.out .cmd,
.out .chg {
  color: #e8edf2;
}
.out .add {
  color: #8fd3ff;
}
.out .del {
  color: #fff;
  font-weight: 600;
}
.out .sum {
  margin: 4px 0;
  color: #fff;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
