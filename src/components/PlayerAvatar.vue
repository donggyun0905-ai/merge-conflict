<script setup lang="ts">
import { playerLook } from '../game/look'
import FaceAvatar from './FaceAvatar.vue'

/** The player, as they chose to look in the mirror. */
withDefaults(defineProps<{ size?: number | string }>(), { size: '1.4em' })
</script>

<template>
  <FaceAvatar :look="playerLook" :size="size" label="나" />
</template>
