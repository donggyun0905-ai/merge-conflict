<script setup lang="ts">
import { computed } from 'vue'
import { blackLead, staffLooks } from '../data/looks'
import type { RoomId } from '../data/messages'
import { deptById, isBossRoom, roomName, staffById } from '../data/staff'
import BossAvatar from './BossAvatar.vue'
import { hellFace } from '../game/hellArt'
import HellFace from './HellFace.vue'
import FaceAvatar from './FaceAvatar.vue'

/** Anyone in the company: the bosses' own faces, or a colleague drawn on their department color. */
const props = withDefaults(defineProps<{ id: RoomId; size?: number | string }>(), { size: '1.4em' })
const person = computed(() => staffById[props.id])
/** On the 블랙기업 path the 팀장 room is 구태호's: a drawn face, not 한결's. */
const lead = computed(() => (props.id === 'angel' ? blackLead() : null))
const look = computed(() => lead.value ?? (isBossRoom(props.id) ? null : staffLooks[props.id]))
</script>

<template>
  <HellFace v-if="hellFace(id)" :src="hellFace(id)!" :size="size" :label="roomName(id)" />
  <BossAvatar v-else-if="isBossRoom(id) && !lead" :boss="id" :size="size" />
  <FaceAvatar v-else-if="look" :look="look" :size="size" :bg="deptById[person.dept].color" :label="roomName(id)" />
</template>
