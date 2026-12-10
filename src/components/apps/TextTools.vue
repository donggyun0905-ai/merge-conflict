<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { displayPath } from '../../terminal/io'
import { buildPipeline, STAGE_KINDS } from '../../terminal/pipeline'
import type { Stage, StageKind } from '../../terminal/pipeline'

/**
 * 명령 잇기: build a text pipeline on one file with buttons (grep · cut · sort · uniq · head · tail ·
 * wc, and `>` to save), see the command line it makes, and run it. The command is run by the shell,
 * so a step that asks for `grep -c` or a pipe is done the same way as typing it.
 */
const props = defineProps<{ path: string; busy: boolean; run: (line: string) => Promise<string> }>()

const stages = ref<Stage[]>([])
const save = reactive({ on: false, to: '' })
const output = ref<string | null>(null)
const adding = ref<StageKind | ''>('')

watch(
  () => props.path,
  (p) => {
    stages.value = []
    save.on = false
    save.to = `${displayPath(p.slice(0, p.lastIndexOf('/')))}/result.txt`
    output.value = null
  },
  { immediate: true },
)

const line = computed(() =>
  buildPipeline(displayPath(props.path), stages.value, save.on && save.to.trim() ? save.to.trim() : null),
)

function add(kind: StageKind) {
  stages.value.push(STAGE_KINDS[kind].make())
  adding.value = ''
}
watch(adding, (k) => k && add(k))
/** sort | uniq -c | sort -rn: what shows up most, first. */
function addCounting() {
  stages.value.push({ kind: 'sort', reverse: false }, { kind: 'uniq', count: true }, { kind: 'sort', reverse: true })
}
const remove = (i: number) => stages.value.splice(i, 1)
const quick = (s: Stage[]) => (stages.value = s)

async function go() {
  const out = await props.run(line.value)
  output.value = save.on ? `${out ? out + '\n' : ''}(${save.to.trim()} 에 저장했어요)` : out
}
defineExpose({ stages, save, go })
</script>

<template>
  <section class="tt" aria-label="명령 잇기">
    <p class="title">
      <b>명령 잇기</b>
      <span class="dim">파일 한 개를 거르고 · 세고 · 저장해요. 단계 사이는 파이프 (|) 예요.</span>
    </p>
    <div class="quick">
      <button :disabled="busy" @click="quick([{ kind: 'wc' }])">줄 수 (wc -l)</button>
      <button :disabled="busy" @click="quick([{ kind: 'tail', n: 5 }])">끝 5줄 (tail)</button>
      <button :disabled="busy" @click="quick([{ kind: 'grep', pattern: 'ERROR', count: true, invert: false }])">
        글자가 든 줄 세기 (grep -c)
      </button>
      <button :disabled="busy" @click="quick([])">비우기</button>
    </div>

    <ol class="stages">
      <li class="src">
        <span class="k">파일</span> <code>{{ displayPath(path) }}</code>
      </li>
      <li v-for="(s, i) in stages" :key="i">
        <span class="pipe" aria-hidden="true">|</span>
        <span class="k">{{ STAGE_KINDS[s.kind].label }}</span>
        <template v-if="s.kind === 'grep'">
          <input v-model="s.pattern" class="mono" aria-label="찾을 글자" placeholder="찾을 글자" />
          <label><input v-model="s.count" type="checkbox" /> 개수만 (-c)</label>
          <label><input v-model="s.invert" type="checkbox" /> 빼기 (-v)</label>
        </template>
        <template v-else-if="s.kind === 'cut'">
          <span class="dim">띄어쓰기로 나눈</span>
          <input v-model.number="s.field" type="number" min="1" class="num" aria-label="몇 번째 칸" />
          <span class="dim">번째 칸</span>
        </template>
        <template v-else-if="s.kind === 'sort'">
          <label><input v-model="s.reverse" type="checkbox" /> 숫자 큰 것부터 (-rn)</label>
        </template>
        <template v-else-if="s.kind === 'uniq'">
          <label><input v-model="s.count" type="checkbox" /> 몇 번인지 세기 (-c)</label>
        </template>
        <template v-else-if="s.kind === 'head' || s.kind === 'tail'">
          <input v-model.number="s.n" type="number" min="1" class="num" aria-label="줄 수" />
          <span class="dim">줄</span>
        </template>
        <button class="x" :aria-label="`${i + 1}번째 단계 빼기`" @click="remove(i)">×</button>
      </li>
    </ol>

    <div class="adds">
      <select v-model="adding" aria-label="단계 더하기">
        <option value="">+ 단계 더하기</option>
        <option v-for="(k, id) in STAGE_KINDS" :key="id" :value="id">{{ k.label }} ({{ k.cli }})</option>
      </select>
      <button :disabled="busy" @click="addCounting">+ 많이 나온 순 (sort | uniq -c | sort -rn)</button>
    </div>

    <div class="save">
      <label><input v-model="save.on" type="checkbox" /> 화면 대신 파일로 저장 (&gt;)</label>
      <input v-if="save.on" v-model="save.to" class="mono" aria-label="저장할 파일" spellcheck="false" />
    </div>

    <div class="runline">
      <code>$ {{ line }}</code>
      <button class="go" :disabled="busy" @click="go">실행</button>
    </div>
    <pre v-if="output !== null" class="out">{{ output || '(출력 없음)' }}</pre>
  </section>
</template>

<style scoped>
.tt {
  display: grid;
  gap: 6px;
  margin: 0 14px 10px;
  padding: 10px;
  border: 1px solid #e1e8ee;
  border-radius: 7px;
  background: #f6f9fb;
  font-size: 12px;
}
.title {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
  margin: 0;
}
.dim {
  color: #6b7785;
  font-size: 11.5px;
}
.mono,
code,
pre {
  font-family: 'JetBrains Mono', 'D2Coding', Consolas, monospace;
}
.quick,
.adds,
.save {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.stages {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.stages li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid #e1e8ee;
  border-radius: 5px;
  background: #fff;
}
.stages .src {
  background: #e4f2fb;
}
.k {
  font-weight: 700;
}
.pipe {
  color: #2f8fd0;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-weight: 700;
}
.x {
  margin-left: auto;
  padding: 0 6px;
}
input,
select {
  padding: 3px 6px;
  border: 1px solid #c9d6e1;
  border-radius: 5px;
  font: inherit;
  font-size: 12px;
}
input.num {
  width: 52px;
}
input[type='checkbox'] {
  padding: 0;
}
label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.save input.mono {
  flex: 1;
  min-width: 160px;
}
.runline {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 5px;
  background: #111418;
}
.runline code {
  flex: 1;
  min-width: 0;
  color: #8fcdf0;
  word-break: break-all;
}
.go {
  flex: none;
  border-color: #8fcdf0;
  background: #8fcdf0;
  color: #111418;
  font-weight: 700;
}
.out {
  max-height: 140px;
  margin: 0;
  padding: 6px 8px;
  overflow: auto;
  border-radius: 5px;
  background: #0e1217;
  color: #c9d6e1;
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
