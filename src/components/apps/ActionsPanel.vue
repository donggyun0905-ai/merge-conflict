<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { readRuns } from '../../ci/engine'
import type { CiRun, Conclusion } from '../../ci/engine'
import type { Workspace } from '../../terminal/workspace'

/**
 * Actions: the CI runs of the repositories on this PC (ci/engine.ts), as GitHub's Actions tab shows
 * them. A run on the left, its jobs and steps on the right, a step's log under it. "다시 실행" runs
 * `gh run rerun` in the shell, so it is the same as typing it. Showing a failed run counts as reading its
 * failed log (`viewed`), for lessons that ask for it.
 */
const props = defineProps<{ ws: Workspace; dir: string | null; tick: number }>()
const emit = defineEmits<{ rerun: [run: CiRun]; viewed: [id: number] }>()

const runs = ref<CiRun[]>([])
/** `dir#id`: each repository counts its runs from 1. */
const picked = ref<string | null>(null)
const openStep = ref<string | null>(null)

const key = (r: CiRun) => `${r.dir}#${r.id}`
async function load() {
  // The open repository's runs; with none open, everything on this PC.
  runs.value = (await readRuns(props.ws.disk)).filter((r) => !props.dir || r.dir === props.dir).reverse()
  if (!runs.value.some((r) => key(r) === picked.value)) picked.value = runs.value[0] ? key(runs.value[0]) : null
}
onMounted(load)
watch(() => [props.tick, props.dir], load)

const run = computed(() => runs.value.find((r) => key(r) === picked.value) ?? null)
// A failed run shows its failing step's log at once: that is reading `gh run view N --log-failed`.
watch(
  () => (run.value?.status === 'failure' ? key(run.value) : null),
  (failed) => {
    if (failed !== null) emit('viewed', run.value!.id)
  },
)
const word = (c: Conclusion) => (c === 'success' ? '통과' : c === 'failure' ? '실패' : '건너뜀')
function toggle(key: string) {
  openStep.value = openStep.value === key ? null : key
}
</script>

<template>
  <div class="actions">
    <aside>
      <p v-if="!runs.length" class="empty">
        아직 실행된 워크플로가 없어요. 저장소에 <code>.github/workflows/*.yml</code> 이 있는 커밋을 push 하면 돌아요.
      </p>
      <button
        v-for="r in runs"
        :key="key(r)"
        class="run"
        :class="[r.status, { on: key(r) === picked }]"
        @click="picked = key(r)"
      >
        <span class="badge">{{ word(r.status) }}</span>
        <b>{{ r.message }}</b>
        <small
          >{{ r.workflow }} #{{ r.id }} · <template v-if="!dir">{{ r.dir.split('/').at(-1) }} · </template
          >{{ r.branch }} · {{ r.sha.slice(0, 7) }}</small
        >
      </button>
    </aside>
    <section v-if="run" class="detail">
      <header>
        <h3>{{ run.workflow }} #{{ run.id }}</h3>
        <span class="badge" :class="run.status">{{ word(run.status) }}</span>
        <small v-if="run.attempt > 1">시도 {{ run.attempt }}</small>
        <button @click="emit('rerun', run)">다시 실행</button>
      </header>
      <p v-if="run.error" class="error">{{ run.error }}</p>
      <div v-for="j in run.jobs" :key="j.id" class="job">
        <h4>
          <span class="badge" :class="j.status">{{ word(j.status) }}</span> {{ j.name }}
          <small v-if="j.status === 'skipped'">(needs 의 잡이 실패해서 건너뜀)</small>
        </h4>
        <div v-for="(s, i) in j.steps" :key="i" class="step" :class="s.status">
          <button class="title" @click="toggle(`${j.id}/${i}`)">
            <span class="badge" :class="s.status">{{ word(s.status) }}</span> {{ s.name }}
          </button>
          <pre v-if="openStep === `${j.id}/${i}` || (s.status === 'failure' && openStep === null)">{{
            s.log || '(로그 없음)'
          }}</pre>
        </div>
      </div>
      <p class="cli">
        터미널에서는 <code>gh run list</code> · <code>gh run view {{ run.id }} --log-failed</code> ·
        <code>gh run rerun {{ run.id }}</code>
      </p>
    </section>
  </div>
</template>

<style scoped>
.actions {
  display: flex;
  height: 100%;
  min-height: 0;
}
aside {
  width: 280px;
  flex: none;
  overflow: auto;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
  padding: 8px;
}
.empty {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
.run {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.run.on {
  background: var(--sky-soft);
}
.run small {
  color: var(--muted);
}
.detail {
  flex: 1;
  overflow: auto;
  padding: 12px 16px;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
}
h3 {
  margin: 0;
  font-size: 15px;
}
h4 {
  margin: 14px 0 6px;
  font-size: 13px;
}
.badge {
  display: inline-block;
  align-self: flex-start;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  border: 1px solid var(--line);
  background: #fff;
}
.badge.success {
  background: var(--sky-soft);
  border-color: #8fcdf0;
}
.badge.failure {
  background: #121417;
  color: #fff;
  border-color: #121417;
}
.badge.skipped {
  color: var(--muted);
}
.step .title {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  text-align: left;
  font: inherit;
  padding: 3px 0;
  cursor: pointer;
}
pre {
  margin: 2px 0 8px;
  padding: 8px;
  background: #0e1217;
  color: #dfe8ef;
  border-radius: 6px;
  font-size: 12px;
  white-space: pre-wrap;
}
.error {
  padding: 8px;
  background: #eceef1;
  border-radius: 6px;
  font-weight: 600;
}
button {
  font: inherit;
}
header button {
  margin-left: auto;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
.cli {
  margin-top: 16px;
  font-size: 12px;
  color: var(--muted);
}
code {
  background: #f0f3f6;
  padding: 1px 4px;
  border-radius: 4px;
}
</style>
