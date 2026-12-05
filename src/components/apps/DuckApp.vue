<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { appSession } from '../../duck/session'
import type { DuckSession } from '../../duck/session'
import { mainWorkspace } from '../../game/workspaces'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'
import DuckCli from './DuckCli.vue'
import DuckNotebook from './DuckNotebook.vue'

/** Analysis SQL on DuckDB: a notebook (the way the DuckDB UI works) and the duckdb CLI, one database. */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const mode = ref('gui')
const session = shallowRef<DuckSession | null>(null)
const error = ref('')
const cli = ref<InstanceType<typeof DuckCli> | null>(null)
const MODES = [
  { id: 'gui', label: '노트북', hint: 'DuckDB UI 같은 노트북 방식' },
  { id: 'cli', label: 'duckdb', hint: '명령어로' },
]

onMounted(async () => {
  try {
    session.value = await appSession(ws.disk, ws.cwd)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
})

/** Type a line at the CLI (missions and tests use this). */
function submit(line: string) {
  mode.value = 'cli'
  return cli.value?.submit(line)
}
defineExpose({ submit, mode, session })
</script>

<template>
  <DbModeTabs
    v-model="mode"
    :modes="MODES"
    note="데이터 팀은 보통 노트북(DuckDB UI · Jupyter)에서 파일째 SQL 로 분석하고, 배치 스크립트 · 서버에서는 duckdb CLI 를 써요. 둘 다 같은 DB 예요."
  >
    <p v-if="error" class="fail" role="alert">DuckDB 를 불러오지 못했어요: {{ error }}</p>
    <template v-else>
      <DuckNotebook v-show="mode === 'gui'" :ws="ws" :session="session" :active="active && mode === 'gui'" />
      <DuckCli v-show="mode === 'cli'" ref="cli" :ws="ws" :session="session" :active="active && mode === 'cli'" />
    </template>
  </DbModeTabs>
</template>

<style scoped>
.fail {
  margin: 0;
  padding: 16px;
  font-family: var(--mono);
}
</style>
