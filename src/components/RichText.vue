<script setup lang="ts">
import { computed } from 'vue'

/** Text with `code` and **bold** spans. */
const props = defineProps<{ text: string }>()
const parts = computed(() =>
  props.text
    .split(/(`[^`]+`|\*\*[^*]+\*\*)/)
    .map((t) =>
      t.startsWith('`')
        ? { kind: 'code', t: t.slice(1, -1) }
        : t.startsWith('**')
          ? { kind: 'b', t: t.slice(2, -2) }
          : { kind: 'text', t },
    ),
)
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <code v-if="p.kind === 'code'">{{ p.t }}</code>
    <b v-else-if="p.kind === 'b'">{{ p.t }}</b>
    <template v-else>{{ p.t }}</template>
  </template>
</template>

<style scoped>
/* Here, not in the parent: a parent's scoped style does not reach into this component's spans. */
code {
  font-family: var(--mono);
  color: var(--code);
  font-size: 0.92em;
}
</style>
