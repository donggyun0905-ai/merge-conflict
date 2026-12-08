<script setup lang="ts">
import { computed } from 'vue'
import { parseMarkdown } from '../../notes/markdown'
import type { GameLinkKind } from '../../notes/markdown'
import MdInline from './MdInline.vue'

const props = defineProps<{ src: string }>()
const emit = defineEmits<{
  wiki: [target: string]
  game: [kind: GameLinkKind, id: string]
  tag: [tag: string]
  toggle: [line: number]
}>()
const blocks = computed(() => parseMarkdown(props.src))
const on = {
  wiki: (t: string) => emit('wiki', t),
  game: (k: GameLinkKind, id: string) => emit('game', k, id),
  tag: (t: string) => emit('tag', t),
}
</script>

<template>
  <div class="md">
    <template v-for="(b, i) in blocks" :key="i">
      <component :is="`h${b.level + 1}`" v-if="b.t === 'h'" :data-line="b.from"
        ><MdInline :inl="b.inl" v-on="on"
      /></component>
      <p v-else-if="b.t === 'p'" :data-line="b.from"><MdInline :inl="b.inl" v-on="on" /></p>
      <ul v-else-if="b.t === 'ul'" :data-line="b.from">
        <li v-for="(it, j) in b.items" :key="j"><MdInline :inl="it" v-on="on" /></li>
      </ul>
      <ol v-else-if="b.t === 'ol'" :data-line="b.from">
        <li v-for="(it, j) in b.items" :key="j"><MdInline :inl="it" v-on="on" /></li>
      </ol>
      <ul v-else-if="b.t === 'todo'" :data-line="b.from" class="todo">
        <li v-for="it in b.items" :key="it.line" :class="{ done: it.done }">
          <label>
            <input type="checkbox" :checked="it.done" @change="emit('toggle', it.line)" />
            <span><MdInline :inl="it.inl" v-on="on" /></span>
          </label>
        </li>
      </ul>
      <pre v-else-if="b.t === 'code'" :data-line="b.from"><code>{{ b.text }}</code></pre>
      <div v-else-if="b.t === 'table'" :data-line="b.from" class="table">
        <table>
          <thead>
            <tr>
              <th v-for="(c, j) in b.head" :key="j"><MdInline :inl="c" v-on="on" /></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, j) in b.rows" :key="j">
              <td v-for="(c, k) in r" :key="k"><MdInline :inl="c" v-on="on" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <blockquote v-else-if="b.t === 'quote'" :data-line="b.from"><MdInline :inl="b.inl" v-on="on" /></blockquote>
      <hr v-else-if="b.t === 'hr'" :data-line="b.from" />
    </template>
  </div>
</template>

<style scoped>
.md {
  font-size: 14px;
  line-height: 1.7;
  color: var(--text);
  overflow-wrap: anywhere;
}
.md :is(h2, h3, h4) {
  margin: 1.1em 0 0.35em;
  line-height: 1.35;
  letter-spacing: -0.01em;
}
.md h2 {
  font-size: 20px;
}
.md h3 {
  font-size: 16px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--line);
}
.md h4 {
  font-size: 14.5px;
}
.md > :first-child {
  margin-top: 0;
}
.md p,
.md ul,
.md ol {
  margin: 0.4em 0;
}
.md ul,
.md ol {
  padding-left: 1.4em;
}
.md .todo {
  padding-left: 0;
  list-style: none;
}
.md .todo label {
  display: flex;
  align-items: baseline;
  gap: 8px;
  cursor: pointer;
}
.md .todo input {
  accent-color: var(--text);
}
.md .todo .done span {
  color: var(--muted);
  text-decoration: line-through;
}
.md pre {
  margin: 0.6em 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--text);
  color: var(--surface);
  font-size: 12.5px;
  overflow: auto;
}
.md :not(pre) > code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--sky);
  font-size: 0.92em;
}
.md .table {
  overflow: auto;
}
.md table {
  border-collapse: collapse;
  font-size: 13px;
}
.md th,
.md td {
  padding: 5px 10px;
  border: 1px solid var(--line);
  text-align: left;
}
.md th {
  background: var(--sky);
}
.md blockquote {
  margin: 0.6em 0;
  padding: 2px 12px;
  border-left: 3px solid var(--sky-strong);
  color: var(--muted);
}
.md hr {
  border: 0;
  border-top: 1px solid var(--line);
}
.md :deep(.md-link),
.md :deep(.md-tag) {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}
.md :deep(.md-link.wiki) {
  color: var(--sky-strong);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.md :deep(.md-link.game) {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--sky);
  font-weight: 700;
}
.md :deep(.md-link.game .kind) {
  font-size: 11px;
  color: var(--muted);
}
.md :deep(.md-tag) {
  color: var(--muted);
  font-weight: 700;
}
.md :deep(a) {
  color: var(--sky-strong);
}
.md :deep(button:focus-visible) {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
</style>
