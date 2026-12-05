<script setup lang="ts">
import { computed } from 'vue'
import { staffLooks } from '../data/looks'
import type { RoomId } from '../data/messages'
import { deptById, isBossRoom, roomName, staffById } from '../data/staff'
import BossAvatar from './BossAvatar.vue'
import FaceAvatar from './FaceAvatar.vue'

/** Anyone in the company: the bosses' own faces, or a colleague drawn on their department color. */
const props = withDefaults(defineProps<{ id: RoomId; size?: number | string }>(), { size: '1.4em' })
const person = computed(() => staffById[props.id])
const look = computed(() => (isBossRoom(props.id) ? null : staffLooks[props.id]))
</script>

<template>
  <BossAvatar v-if="isBossRoom(id)" :boss="id" :size="size" />
  <FaceAvatar v-else-if="look" :look="look" :size="size" :bg="deptById[person.dept].color" :label="roomName(id)" />
</template>
