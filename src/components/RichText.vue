<script setup lang="ts">
import { computed } from 'vue'
import CodeText from './CodeText.vue'

/**
 * Text with `code` and **bold** spans. In code the parts to replace are blue (CodeText); bold is a
 * key phrase, drawn with a sky marker (and in the warning colour inside a warning).
 */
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
    <code v-if="p.kind === 'code'" class="rt-code"><CodeText :code="p.t" inline /></code>
    <b v-else-if="p.kind === 'b'" class="rt-key">{{ p.t }}</b>
    <template v-else>{{ p.t }}</template>
  </template>
</template>
