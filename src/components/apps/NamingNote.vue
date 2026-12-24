<script setup lang="ts">
import { computed } from 'vue'
import type { MissionDef } from '../../missions'
import { namingNote } from '../../game/naming'
import { whereNote } from '../../game/where'
import { store } from '../../game/store'

/**
 * Which names on this ticket must be typed exactly, which are the player's to choose,
 * and (인턴 · 주니어) where to look.
 */
const props = defineProps<{ mission: MissionDef }>()
const note = computed(() => namingNote(props.mission))
const where = computed(() => whereNote(props.mission, store.career.rank))
</script>

<template>
  <div v-if="note.fixed.length || note.free || where.length" class="naming">
    <p v-if="where.length">
      <span class="label">볼 곳</span>
      <code v-for="p in where" :key="p">{{ p }}</code>
    </p>
    <p v-if="note.fixed.length">
      <span class="label">그대로 쓸 이름</span>
      <code v-for="n in note.fixed" :key="n">{{ n }}</code>
    </p>
    <p v-if="note.free" class="free">{{ note.free }}</p>
  </div>
</template>

<style scoped>
.naming {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0;
  font-size: 12px;
}
.naming p {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
}
.label {
  font-weight: 600;
  color: var(--muted);
}
code {
  padding: 1px 6px;
  border: 1px solid var(--sky);
  border-radius: 6px;
  background: var(--sky-soft);
  color: var(--text);
  font-size: 12px;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.free {
  color: var(--muted);
}
</style>
