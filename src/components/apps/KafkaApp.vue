<script setup lang="ts">
import { ref } from 'vue'
import { readCluster } from '../../game/kafkaView'
import { mainWorkspace } from '../../game/workspaces'
import type { Workspace } from '../../terminal/workspace'
import DbModeTabs from './DbModeTabs.vue'
import KafkaCli from './KafkaCli.vue'
import KafkaMissionConsole from './KafkaMissionConsole.vue'
import KafkaUi from './KafkaUi.vue'

/**
 * Kafka: the cluster in a web UI (the way most teams look at it), the bin/kafka-*.sh tools on a
 * broker, and the event console that watches the Python simulations of the Engram tasks.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const mode = ref('gui')
const cli = ref<InstanceType<typeof KafkaCli> | null>(null)
const MODES = [
  { id: 'gui', label: 'Kafka UI', hint: 'Kafbat UI 같은 웹 콘솔' },
  { id: 'cli', label: '명령어', hint: 'kafka-topics.sh 같은 기본 도구' },
  { id: 'mission', label: '업무 시뮬레이션', hint: 'Engram 업무의 파이썬 시뮬레이션 보기' },
]

// Someone in the middle of an Engram task opens the window to watch it: start there.
void readCluster(ws.disk).then((c) => {
  if (c.groups.length || c.logs.length) mode.value = 'mission'
})

/** Type a line at the broker's shell (missions and tests use this). */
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
    note="회사에서는 보통 Kafbat UI · AKHQ 같은 웹 콘솔로 토픽과 Lag 을 보고, 오프셋 리셋 같은 작업은 브로커에서 kafka-*.sh 로 해요. 같은 클러스터예요."
  >
    <KafkaUi v-show="mode === 'gui'" :ws="ws" :active="active && mode === 'gui'" />
    <KafkaCli v-show="mode === 'cli'" ref="cli" :ws="ws" :active="active && mode === 'cli'" />
    <KafkaMissionConsole v-show="mode === 'mission'" :active="active && mode === 'mission'" />
  </DbModeTabs>
</template>
