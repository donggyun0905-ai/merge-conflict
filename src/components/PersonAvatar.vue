<script setup lang="ts">
import { computed } from 'vue'
import type { RoomId } from '../data/messages'
import { deptById, isBossRoom, roomName, staffById } from '../data/staff'
import BossAvatar from './BossAvatar.vue'

/** Anyone in the company: the bosses' drawn faces, or a colleague's initial on their department color. */
const props = withDefaults(defineProps<{ id: RoomId; size?: number | string }>(), { size: '1.4em' })
const person = computed(() => staffById[props.id])
const px = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
</script>

<template>
  <BossAvatar v-if="isBossRoom(id)" :boss="id" :size="size" />
  <span
    v-else
    class="person-avatar"
    role="img"
    :aria-label="roomName(id)"
    :style="{ width: px, height: px, background: deptById[person.dept].color }"
  >
    <svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true">
      <text x="16" y="21.5" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">
        {{ person.name[0] }}
      </text>
    </svg>
  </span>
</template>

<style scoped>
.person-avatar {
  display: inline-block;
  flex: none;
  border-radius: 50%;
  vertical-align: middle;
  overflow: hidden;
}
</style>
