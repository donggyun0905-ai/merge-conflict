<script setup lang="ts">
import type { GameLinkKind, Inline } from '../../notes/markdown'

defineProps<{ inl: Inline[] }>()
defineEmits<{ wiki: [target: string]; game: [kind: GameLinkKind, id: string]; tag: [tag: string] }>()
</script>

<template>
  <template v-for="(x, i) in inl" :key="i">
    <template v-if="x.t === 'text'">{{ x.text }}</template>
    <strong v-else-if="x.t === 'b'">{{ x.text }}</strong>
    <em v-else-if="x.t === 'i'">{{ x.text }}</em>
    <code v-else-if="x.t === 'code'">{{ x.text }}</code>
    <button v-else-if="x.t === 'wiki'" class="md-link wiki" type="button" @click="$emit('wiki', x.target)">
      {{ x.label }}
    </button>
    <button
      v-else-if="x.t === 'game'"
      class="md-link game"
      type="button"
      :title="`${x.kind}: ${x.id}`"
      @click="$emit('game', x.kind, x.id)"
    >
      <span class="kind">{{ x.kind }}</span>{{ x.label }}
    </button>
    <a v-else-if="x.t === 'url'" :href="x.href" target="_blank" rel="noopener noreferrer">{{ x.text }}</a>
    <button v-else-if="x.t === 'tag'" class="md-tag" type="button" @click="$emit('tag', x.tag.toLowerCase())">
      #{{ x.tag }}
    </button>
  </template>
</template>
