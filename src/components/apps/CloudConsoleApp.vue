<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  ACCOUNT,
  ME,
  CLASSES,
  PRICE,
  REGION,
  USAGE_TYPE,
  aws,
  bucketCost,
  forecast,
  freshState,
  hasPublicPolicy,
  human,
  isPublic,
  money,
  readState,
  stamp,
} from '../../objstore/engine'
import type { CloudState, StorageClass } from '../../objstore/engine'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand } from '../../terminal/workspace'
import TerraformPanel from './TerraformPanel.vue'

/**
 * 클라우드 콘솔: what a data engineer opens in the cloud provider's web console. S3 (buckets, objects
 * under a prefix, upload, delete, presigned URL, Block Public Access, the bucket policy, tags and
 * lifecycle rules), IAM (users, their policies, the policy simulator) and the bill (last month by
 * team and by storage class, next month's forecast), and Terraform (TerraformPanel.vue). Every button runs the same `aws …` line as
 * the terminal and lands in the command log.
 */
const props = defineProps<{ active: boolean }>()
const ws = mainWorkspace
type Tab = 's3' | 'iam' | 'cost' | 'tf'
type Sub = 'objects' | 'perm' | 'life'
const tab = ref<Tab>('s3')
const sub = ref<Sub>('objects')
const s = ref<CloudState>(freshState())
const output = ref('')
const busy = ref(false)

const bucket = ref('')
const prefix = ref('')
const allKeys = ref(false)
const picked = ref('')
const newBucket = ref('')
const localPath = ref('~/edu-cloud/sales.csv')
const uploadKey = ref('')
const uploadClass = ref<StorageClass>('STANDARD')
const expires = ref(86400)

async function refresh() {
  s.value = await readState(ws.disk)
}

/** Terraform may have changed the open bucket: its permission and lifecycle forms are read again. */
async function applied() {
  await refresh()
  loadPerm()
  loadRules()
}

const quote = (a: string) => (/^[\w./:=~@,*-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)
const line = (args: string[]) => ['aws', ...args].map(quote).join(' ')

async function run(args: string[]) {
  busy.value = true
  logCommand(ws, line(args), 'shell')
  const r = await aws(ws.disk, args, ws.cwd, Date.now())
  output.value = [`$ ${line(args)}`, r.out, r.err].filter(Boolean).join('\n')
  await refresh()
  busy.value = false
  // Missions and the stuck hints look again after every change, as after a terminal command.
  await ws.afterChange()
  return r
}

// ── S3 ───────────────────────────────────────────────────────────────────────────────
const buckets = computed(() =>
  Object.entries(s.value.buckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, b]) => ({
      name,
      b,
      public: isPublic(b),
      cost: Object.values(bucketCost(b)).reduce((x, y) => x + y, 0),
    })),
)
const cur = computed(() => s.value.buckets[bucket.value] ?? null)

interface Row {
  name: string
  key: string
  dir: boolean
  size: number
  cls: string
  mtime: number
}

const rows = computed<Row[]>(() => {
  const b = cur.value
  if (!b) return []
  const keys = Object.keys(b.objects)
    .filter((k) => k.startsWith(prefix.value))
    .sort()
  if (allKeys.value)
    return keys.map((k) => {
      const o = b.objects[k]!
      return { name: k, key: k, dir: false, size: o.size, cls: o.cls, mtime: o.mtime }
    })
  const out = new Map<string, Row>()
  for (const k of keys) {
    const rest = k.slice(prefix.value.length)
    const cut = rest.indexOf('/')
    if (cut >= 0) {
      const name = rest.slice(0, cut + 1)
      const prev = out.get(name)
      const o = b.objects[k]!
      out.set(name, {
        name,
        key: prefix.value + name,
        dir: true,
        size: (prev?.size ?? 0) + o.size,
        cls: '',
        mtime: Math.max(prev?.mtime ?? 0, o.mtime),
      })
    } else {
      const o = b.objects[k]!
      out.set(rest, { name: rest, key: k, dir: false, size: o.size, cls: o.cls, mtime: o.mtime })
    }
  }
  return [...out.values()].slice(0, 200)
})
const shownTotal = computed(() => {
  const b = cur.value
  if (!b) return { n: 0, size: 0 }
  const ks = Object.keys(b.objects).filter((k) => k.startsWith(prefix.value))
  return { n: ks.length, size: ks.reduce((a, k) => a + b.objects[k]!.size, 0) }
})
const preview = computed(() => {
  const o = cur.value?.objects[picked.value]
  if (!o || o.cls === 'GLACIER' || o.cls === 'DEEP_ARCHIVE') return ''
  return o.text.split('\n').slice(0, 8).join('\n')
})

function openBucket(name: string) {
  bucket.value = name
  prefix.value = ''
  picked.value = ''
  allKeys.value = false
  loadPerm()
  loadRules()
}

const makeBucket = () => newBucket.value.trim() && run(['s3', 'mb', `s3://${newBucket.value.trim()}`])

async function toggleAll() {
  allKeys.value = !allKeys.value
  if (allKeys.value)
    await run(['s3', 'ls', `s3://${bucket.value}/${prefix.value}`, '--recursive', '--human-readable', '--summarize'])
}

const goUp = () => {
  const p = prefix.value.replace(/[^/]*\/$/, '')
  prefix.value = p
  picked.value = ''
}

function openRow(r: Row) {
  if (r.dir) {
    prefix.value = r.key
    picked.value = ''
  } else picked.value = r.key
}

function upload() {
  const key = uploadKey.value.trim() || prefix.value
  return run([
    's3',
    'cp',
    localPath.value.trim(),
    `s3://${bucket.value}/${key}`,
    ...(uploadClass.value !== 'STANDARD' ? ['--storage-class', uploadClass.value] : []),
  ])
}

async function removeObject() {
  if (!picked.value) return
  await run(['s3', 'rm', `s3://${bucket.value}/${picked.value}`])
  if (!cur.value?.objects[picked.value]) picked.value = ''
}

const presign = () =>
  picked.value && run(['s3', 'presign', `s3://${bucket.value}/${picked.value}`, '--expires-in', String(expires.value)])

// ── permissions ──────────────────────────────────────────────────────────────────────
const pab = reactive({
  BlockPublicAcls: true,
  IgnorePublicAcls: true,
  BlockPublicPolicy: true,
  RestrictPublicBuckets: true,
})
const pabLabels: [keyof typeof pab, string][] = [
  ['BlockPublicAcls', '새 공개 ACL 막기'],
  ['IgnorePublicAcls', '있는 공개 ACL 무시'],
  ['BlockPublicPolicy', '공개 정책 넣기 막기'],
  ['RestrictPublicBuckets', '공개 정책 효과 막기'],
]
const tags = ref<{ k: string; v: string }[]>([])

function loadPerm() {
  const b = cur.value
  const p = b?.pab
  for (const [k] of pabLabels) pab[k] = p ? p[k] : false
  tags.value = Object.entries(b?.tags ?? {}).map(([k, v]) => ({ k, v }))
}

const policyText = computed(() => (cur.value?.policy ? JSON.stringify(JSON.parse(cur.value.policy), null, 2) : ''))

async function savePab() {
  await run([
    's3api',
    'put-public-access-block',
    '--bucket',
    bucket.value,
    '--public-access-block-configuration',
    pabLabels.map(([k]) => `${k}=${pab[k]}`).join(','),
  ])
  loadPerm()
}
const deletePolicy = () => run(['s3api', 'delete-bucket-policy', '--bucket', bucket.value])
const policyStatus = () => run(['s3api', 'get-bucket-policy-status', '--bucket', bucket.value])

async function saveTags() {
  const set = tags.value.filter((t) => t.k.trim()).map((t) => `{Key=${t.k.trim()},Value=${t.v.trim()}}`)
  await run(['s3api', 'put-bucket-tagging', '--bucket', bucket.value, '--tagging', `TagSet=[${set.join(',')}]`])
  loadPerm()
}

// ── lifecycle ────────────────────────────────────────────────────────────────────────
interface RuleRow {
  id: string
  prefix: string
  days: number | ''
  cls: StorageClass
  exp: number | ''
}
const ruleRows = ref<RuleRow[]>([])

function loadRules() {
  ruleRows.value = (cur.value?.lifecycle ?? []).map((r, i) => ({
    id: r.ID ?? `rule-${i + 1}`,
    prefix: r.Filter?.Prefix ?? r.Prefix ?? '',
    days: r.Transitions?.[0]?.Days ?? '',
    cls: r.Transitions?.[0]?.StorageClass ?? 'GLACIER_IR',
    exp: r.Expiration?.Days ?? '',
  }))
}
const addRule = () =>
  ruleRows.value.push({ id: `rule-${ruleRows.value.length + 1}`, prefix: '', days: '', cls: 'GLACIER_IR', exp: '' })

async function saveRules() {
  if (!ruleRows.value.length) {
    await run(['s3api', 'delete-bucket-lifecycle', '--bucket', bucket.value])
    return
  }
  const Rules = ruleRows.value.map((r) => ({
    ID: r.id,
    Filter: { Prefix: r.prefix },
    Status: 'Enabled',
    ...(r.days !== '' ? { Transitions: [{ Days: Number(r.days), StorageClass: r.cls }] } : {}),
    ...(r.exp !== '' ? { Expiration: { Days: Number(r.exp) } } : {}),
  }))
  const res = await run([
    's3api',
    'put-bucket-lifecycle-configuration',
    '--bucket',
    bucket.value,
    '--lifecycle-configuration',
    JSON.stringify({ Rules }),
  ])
  if (!res.code) loadRules()
}

// ── IAM ──────────────────────────────────────────────────────────────────────────────
const user = ref('analyst')
const users = computed(() => Object.keys(s.value.users))
const userPolicies = computed(() => {
  const u = s.value.users[user.value]
  if (!u) return []
  return [
    ...u.managed.map((n) => ({ name: n, text: 'AWS 관리형 정책 (모든 동작 허용)' })),
    ...Object.entries(u.policies).map(([name, t]) => ({ name, text: JSON.stringify(JSON.parse(t), null, 2) })),
  ]
})
const simActions = ref('s3:GetObject s3:DeleteObject')
const simResources = ref('arn:aws:s3:::mc-data-lake/mart/x arn:aws:s3:::mc-data-lake/raw/y')
const simResult = ref<{ EvalActionName: string; EvalResourceName: string; EvalDecision: string }[]>([])

async function simulate() {
  const r = await run([
    'iam',
    'simulate-principal-policy',
    '--policy-source-arn',
    `arn:aws:iam::${ACCOUNT}:user/${user.value}`,
    '--action-names',
    ...simActions.value.split(/\s+/).filter(Boolean),
    '--resource-arns',
    ...simResources.value.split(/\s+/).filter(Boolean),
  ])
  simResult.value = r.code ? [] : JSON.parse(r.out).EvaluationResults
}
const decisionLabel: Record<string, string> = {
  allowed: '허용',
  implicitDeny: '거부 (허용한 문장 없음)',
  explicitDeny: '거부 (Deny 문장)',
}

// ── cost ─────────────────────────────────────────────────────────────────────────────
interface Group {
  Keys: string[]
  Metrics: { UnblendedCost: { Amount: string } }
}
const byTeam = ref<Group[]>([])
const byType = ref<Group[]>([])
const period = ref('')
const nextTotal = ref('')
const nextByBucket = computed(() =>
  Object.entries(forecast(s.value))
    .sort((a, b) => b[1] - a[1])
    .map(([n, v]) => ({ n, v })),
)
const typeLabel = Object.fromEntries(Object.entries(USAGE_TYPE).map(([c, t]) => [t, c]))

async function loadCost() {
  const a = await run(['ce', 'get-cost-and-usage', '--group-by', 'Type=TAG,Key=team'])
  const r = JSON.parse(a.out).ResultsByTime[0]
  byTeam.value = r.Groups
  period.value = `${r.TimePeriod.Start} ~ ${r.TimePeriod.End}`
  byType.value = JSON.parse(
    (await run(['ce', 'get-cost-and-usage', '--group-by', 'Type=DIMENSION,Key=USAGE_TYPE'])).out,
  ).ResultsByTime[0].Groups
  nextTotal.value = JSON.parse((await run(['ce', 'get-cost-forecast'])).out).Total.Amount
}

async function openTab(t: Tab) {
  tab.value = t
  if (t === 'cost') await loadCost()
  else if (t === 'iam') await run(['iam', 'list-users'])
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  await refresh()
  timer = setInterval(() => props.active && !busy.value && refresh(), 4000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">클라우드 콘솔</strong>
      <span class="ver">계정 {{ ACCOUNT }} · {{ REGION }} (서울) · IAM 사용자 {{ ME }}</span>
      <nav role="tablist">
        <button
          v-for="[id, label] in [
            ['s3', 'S3'],
            ['iam', 'IAM'],
            ['cost', '비용'],
            ['tf', 'Terraform'],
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
      <section v-if="tab === 's3'" class="split">
        <div>
          <div class="bar">
            <input v-model="newBucket" class="grow" aria-label="새 버킷 이름" placeholder="새 버킷 이름" />
            <button :disabled="busy" @click="makeBucket">버킷 만들기</button>
          </div>
          <table aria-label="버킷 목록">
            <thead>
              <tr>
                <th>버킷</th>
                <th>공개</th>
                <th>월 비용</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in buckets" :key="r.name" :class="{ on: bucket === r.name, bad: r.public }">
                <td>
                  <button class="link" @click="openBucket(r.name)">{{ r.name }}</button>
                </td>
                <td>{{ r.public ? '공개' : '비공개' }}</td>
                <td>{{ money(r.cost) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="cur">
          <p class="title">s3://{{ bucket }}/{{ prefix }}</p>
          <nav class="subtabs" role="tablist" aria-label="버킷 메뉴">
            <button
              v-for="[id, label] in [
                ['objects', '객체'],
                ['perm', '권한'],
                ['life', '수명 주기'],
              ] as [Sub, string][]"
              :key="id"
              role="tab"
              :aria-selected="sub === id"
              :class="{ on: sub === id }"
              @click="sub = id"
            >
              {{ label }}
            </button>
          </nav>

          <template v-if="sub === 'objects'">
            <div class="bar">
              <button :disabled="!prefix || allKeys" @click="goUp">위로</button>
              <label><input type="checkbox" :checked="allKeys" @change="toggleAll" /> 전체 키 보기</label>
              <span class="note">객체 {{ shownTotal.n }}개 · {{ human(shownTotal.size) }}</span>
            </div>
            <div class="bar">
              <input v-model="localPath" class="grow" aria-label="올릴 파일" placeholder="~/내 파일" />
              <input
                v-model="uploadKey"
                class="grow"
                aria-label="키"
                placeholder="키 (비우면 지금 접두사 + 파일 이름)"
              />
              <select v-model="uploadClass" aria-label="저장 등급">
                <option v-for="c in CLASSES" :key="c" :value="c">{{ c }}</option>
              </select>
              <button class="primary" :disabled="busy" @click="upload">올리기</button>
            </div>
            <table aria-label="객체 목록">
              <thead>
                <tr>
                  <th>키</th>
                  <th>크기</th>
                  <th>등급</th>
                  <th>바뀐 때</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!rows.length">
                  <td colspan="4" class="note">비어 있어요</td>
                </tr>
                <tr v-for="r in rows" :key="r.key" :class="{ on: picked === r.key }">
                  <td>
                    <button class="link" @click="openRow(r)">{{ r.name }}</button>
                  </td>
                  <td>{{ human(r.size) }}</td>
                  <td>{{ r.cls }}</td>
                  <td>{{ stamp(r.mtime) }}</td>
                </tr>
              </tbody>
            </table>
            <aside v-if="picked" aria-label="고른 객체">
              <p class="title">{{ picked }}</p>
              <div class="bar">
                <button :disabled="busy" @click="removeObject">지우기</button>
                <span class="sep" />
                <label
                  >유효 시간 (초)
                  <input v-model.number="expires" type="number" min="1" max="604800" class="mid" aria-label="유효 시간"
                /></label>
                <button :disabled="busy" @click="presign">서명된 주소 만들기</button>
              </div>
              <pre v-if="preview" class="text" aria-label="미리 보기">{{ preview }}</pre>
            </aside>
          </template>

          <template v-else-if="sub === 'perm'">
            <h4>공개 차단 (Block Public Access)</h4>
            <div class="bar">
              <label v-for="[k, label] in pabLabels" :key="k"
                ><input v-model="pab[k]" type="checkbox" /> {{ label }}</label
              >
              <button class="primary" :disabled="busy" @click="savePab">공개 차단 저장</button>
            </div>
            <h4>버킷 정책</h4>
            <p class="note">
              {{
                cur.policy
                  ? hasPublicPolicy(cur)
                    ? 'Principal "*" (누구나) 문장이 있어요.'
                    : '공개 문장은 없어요.'
                  : '정책 없음'
              }}
              · 지금 {{ isPublic(cur) ? '공개' : '비공개' }}
            </p>
            <pre v-if="policyText" class="text" aria-label="버킷 정책">{{ policyText }}</pre>
            <div class="bar">
              <button :disabled="busy || !cur.policy" @click="deletePolicy">정책 지우기</button>
              <button :disabled="busy || !cur.policy" @click="policyStatus">공개 여부 확인</button>
            </div>
            <h4>태그</h4>
            <div v-for="(t, i) in tags" :key="i" class="bar">
              <input v-model="t.k" aria-label="태그 키" placeholder="키" />
              <input v-model="t.v" aria-label="태그 값" placeholder="값" />
              <button @click="tags.splice(i, 1)">빼기</button>
            </div>
            <div class="bar">
              <button @click="tags.push({ k: '', v: '' })">태그 더하기</button>
              <button class="primary" :disabled="busy" @click="saveTags">태그 저장</button>
              <span class="note">저장하면 태그 전체가 이 목록으로 바뀌어요.</span>
            </div>
          </template>

          <template v-else>
            <p class="note">
              접두사마다 "며칠 뒤 어느 등급으로", "며칠 뒤 지우기". 저장하면 규칙 전체가 이 목록으로 바뀌어요.
              <span v-if="cur.lockDays"
                >이 버킷은 {{ cur.lockPrefix || '모든 키' }} 에 Object Lock {{ cur.lockDays }}일.</span
              >
            </p>
            <table aria-label="수명 주기 규칙">
              <thead>
                <tr>
                  <th>접두사</th>
                  <th>옮길 날 (일)</th>
                  <th>등급</th>
                  <th>지울 날 (일)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in ruleRows" :key="i">
                  <td><input v-model="r.prefix" aria-label="규칙 접두사" placeholder="tmp/" /></td>
                  <td><input v-model.number="r.days" type="number" min="0" class="short" aria-label="옮길 날" /></td>
                  <td>
                    <select v-model="r.cls" aria-label="옮길 등급">
                      <option v-for="c in CLASSES.slice(1)" :key="c" :value="c">{{ c }}</option>
                    </select>
                  </td>
                  <td><input v-model.number="r.exp" type="number" min="1" class="short" aria-label="지울 날" /></td>
                  <td><button @click="ruleRows.splice(i, 1)">빼기</button></td>
                </tr>
              </tbody>
            </table>
            <div class="bar">
              <button @click="addRule">규칙 더하기</button>
              <button class="primary" :disabled="busy" @click="saveRules">규칙 저장</button>
            </div>
          </template>
        </div>
        <p v-else class="note">왼쪽에서 버킷을 고르세요.</p>
      </section>

      <section v-else-if="tab === 'iam'" class="split">
        <div>
          <table aria-label="사용자 목록">
            <thead>
              <tr>
                <th>사용자</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in users" :key="u" :class="{ on: user === u }">
                <td>
                  <button class="link" @click="user = u">{{ u }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div>
          <p class="title">{{ user }} 의 정책</p>
          <div v-for="p in userPolicies" :key="p.name">
            <h4>{{ p.name }}</h4>
            <pre class="text">{{ p.text }}</pre>
          </div>
          <h4>권한 시험 (정책 시뮬레이터)</h4>
          <div class="bar">
            <input v-model="simActions" class="grow" aria-label="동작" placeholder="s3:GetObject" />
          </div>
          <div class="bar">
            <input v-model="simResources" class="grow" aria-label="리소스" placeholder="arn:aws:s3:::버킷/키" />
            <button class="primary" :disabled="busy" @click="simulate">시험</button>
          </div>
          <table v-if="simResult.length" aria-label="시험 결과">
            <thead>
              <tr>
                <th>동작</th>
                <th>리소스</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in simResult" :key="i" :class="{ bad: r.EvalDecision !== 'allowed' }">
                <td>{{ r.EvalActionName }}</td>
                <td>{{ r.EvalResourceName }}</td>
                <td>{{ decisionLabel[r.EvalDecision] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <TerraformPanel v-else-if="tab === 'tf'" :active="active" @changed="applied" />

      <section v-else class="cost">
        <p class="status">
          다음 달 예상 <strong>{{ nextTotal || '-' }} USD</strong>
          <button class="mini" :disabled="busy" @click="loadCost">새로 보기</button>
        </p>
        <div class="split">
          <div>
            <h4>지난달 ({{ period }}) 팀별 (태그 team)</h4>
            <table aria-label="팀별 비용">
              <tbody>
                <tr v-for="g in byTeam" :key="g.Keys[0]">
                  <td>{{ g.Keys[0]!.replace('team$', '') || '(태그 없음)' }}</td>
                  <td>{{ g.Metrics.UnblendedCost.Amount }} USD</td>
                </tr>
              </tbody>
            </table>
            <h4>지난달 저장 등급별</h4>
            <table aria-label="등급별 비용">
              <tbody>
                <tr v-for="g in byType" :key="g.Keys[0]">
                  <td>{{ typeLabel[g.Keys[0]!] ?? g.Keys[0] }}</td>
                  <td>{{ g.Metrics.UnblendedCost.Amount }} USD</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <h4>다음 달 예상 (버킷별, 수명 주기 규칙 반영)</h4>
            <table aria-label="버킷별 예상">
              <tbody>
                <tr v-for="r in nextByBucket" :key="r.n">
                  <td>{{ r.n }}</td>
                  <td>{{ money(r.v) }} USD</td>
                </tr>
              </tbody>
            </table>
            <h4>단가 (GB-월, 서울 리전 가격표 2026-12)</h4>
            <table aria-label="단가">
              <tbody>
                <tr v-for="c in CLASSES" :key="c">
                  <td>{{ c }}</td>
                  <td>{{ PRICE[c] }} USD</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <pre v-if="output && tab !== 'tf'" class="out" aria-label="명령 결과">{{ output }}</pre>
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
nav.subtabs {
  margin: 0 0 8px;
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
  word-break: break-all;
}
button.mini {
  margin-left: 8px;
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
  min-width: 140px;
}
.short {
  width: 72px;
}
.mid {
  width: 96px;
}
.sep {
  width: 1px;
  height: 20px;
  background: var(--line);
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.6fr);
  gap: 14px;
  align-items: start;
}
.cost .split {
  grid-template-columns: 1fr 1fr;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8px;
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
tr.bad td {
  font-weight: 600;
}
aside {
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px;
}
h4 {
  margin: 12px 0 6px;
  font-size: 13px;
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
pre {
  margin: 6px 0 0;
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
