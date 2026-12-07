<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ensureLake } from '../../duck/lake'
import { mainWorkspace } from '../../game/workspaces'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'
import PyNotebook from './PyNotebook.vue'
import PyRepl from './PyRepl.vue'

/** Python: a notebook (the way Jupyter works) and the interactive python3 prompt, on one kernel. */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const mode = ref('gui')
const repl = ref<InstanceType<typeof PyRepl> | null>(null)
const MODES = [
  { id: 'gui', label: '노트북', hint: 'Jupyter 같은 노트북 방식' },
  { id: 'cli', label: 'python3', hint: '대화형 프롬프트' },
]

// The data lake's files are there to read from the first cell.
onMounted(() => void ensureLake(ws.disk))

/** Type a line at the prompt (tests use this). */
function submit(line: string) {
  mode.value = 'cli'
  return repl.value?.submit(line)
}
defineExpose({ submit, mode })
</script>

<template>
  <DbModeTabs
    v-model="mode"
    :modes="MODES"
    note="데이터를 살펴볼 때는 노트북(Jupyter)에서 셀 단위로, 잠깐 확인할 때는 python3 프롬프트에서 해요. 둘은 같은 커널이라 변수를 같이 써요. 배치 · 서버 작업은 터미널의 python3 파일.py 로 해요."
  >
    <PyNotebook v-show="mode === 'gui'" :ws="ws" :active="active && mode === 'gui'" />
    <PyRepl v-show="mode === 'cli'" ref="repl" :ws="ws" :active="active && mode === 'cli'" />
  </DbModeTabs>
</template>
