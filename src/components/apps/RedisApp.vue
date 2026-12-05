<script setup lang="ts">
import { ref } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'
import RedisBrowser from './RedisBrowser.vue'
import RedisCli from './RedisCli.vue'

/** Redis: a key browser (the way GUI clients work) and redis-cli, on the same server. */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const mode = ref('gui')
const cli = ref<InstanceType<typeof RedisCli> | null>(null)
const MODES = [
  { id: 'gui', label: '키 브라우저', hint: 'Redis Insight 같은 GUI 방식' },
  { id: 'cli', label: 'redis-cli', hint: '명령어로' },
]

/** Type a line at the CLI (missions and tests use this). */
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
    note="회사에서는 보통 Redis Insight 같은 GUI 로 키를 둘러보고, 서버 작업 · 스크립트는 redis-cli 로 해요. 둘 다 같은 서버예요."
  >
    <RedisBrowser v-show="mode === 'gui'" :ws="ws" :active="active && mode === 'gui'" />
    <RedisCli v-show="mode === 'cli'" ref="cli" :workspace="ws" :active="active && mode === 'cli'" />
  </DbModeTabs>
</template>
