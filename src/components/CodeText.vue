<script setup lang="ts">
import { computed } from 'vue'
import { codeParts } from '../text/codeParts'

/** Code with the parts to replace in blue, comments grey, and in blocks strings and keywords (text/codeParts.ts). */
const props = defineProps<{ code: string; inline?: boolean }>()
const parts = computed(() => codeParts(props.code, props.inline))
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <span v-if="p.kind === 'var'" class="code-var">{{ p.t }}</span>
    <span v-else-if="p.kind === 'comment'" class="code-comment">{{ p.t }}</span>
    <span v-else-if="p.kind === 'string'" class="code-string">{{ p.t }}</span>
    <b v-else-if="p.kind === 'keyword'" class="code-keyword">{{ p.t }}</b>
    <template v-else>{{ p.t }}</template>
  </template>
</template>
