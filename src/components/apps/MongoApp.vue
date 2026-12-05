<script setup lang="ts">
import { ref } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'
import MongoCli from './MongoCli.vue'
import MongoExplorer from './MongoExplorer.vue'

/** MongoDB: a collection explorer (the way GUI clients work) and mongosh, on the same server. */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const mode = ref('gui')
const cli = ref<InstanceType<typeof MongoCli> | null>(null)
const MODES = [
  { id: 'gui', label: '컬렉션', hint: 'MongoDB Compass 같은 GUI 방식' },
  { id: 'cli', label: 'mongosh', hint: '명령어로' },
]

/** Type a line at mongosh (missions and tests use this). */
function submit(line: string) {
  mode.value = 'cli'
  return cli.value?.submit(line)
}
defineExpose({ submit, mode })
</script>

<template>
  <DbModeTabs
    v-model="mode"
    :modes="MODES"
    note="회사에서는 보통 MongoDB Compass 같은 GUI 로 문서 · 집계 · 인덱스를 보고, 스크립트 · 서버 작업은 mongosh 로 해요. 둘 다 같은 서버예요."
  >
    <MongoExplorer v-show="mode === 'gui'" :ws="ws" :active="active && mode === 'gui'" />
    <MongoCli v-show="mode === 'cli'" ref="cli" :workspace="ws" :active="active && mode === 'cli'" />
  </DbModeTabs>
</template>
