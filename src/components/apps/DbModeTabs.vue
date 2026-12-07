<script setup lang="ts">
/**
 * The two ways a team works with a database, side by side: a GUI client (what most people
 * open day to day) and the command line (scripts, servers over SSH, incident work).
 */
defineProps<{ modes: { id: string; label: string; hint: string }[]; note: string }>()
const mode = defineModel<string>({ required: true })
</script>

<template>
  <div class="frame">
    <header class="modes">
      <div class="tabs" role="tablist" aria-label="쓰는 방식">
        <button
          v-for="m in modes"
          :key="m.id"
          role="tab"
          :aria-selected="mode === m.id"
          :title="m.hint"
          @click="mode = m.id"
        >
          {{ m.label }}
        </button>
      </div>
      <p class="note">{{ note }}</p>
    </header>
    <div class="body"><slot /></div>
  </div>
</template>

<style scoped>
.frame {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  grid-template-rows: auto 1fr;
  height: 100%;
  min-height: 0;
}
.modes {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 10px;
  background: #111418;
  color: #9fb3c4;
  font-size: 12px;
}
.tabs {
  display: flex;
  flex: none;
  padding: 2px;
  border-radius: 7px;
  background: #222830;
}
.tabs button {
  padding: 4px 12px;
  border: 0;
  border-radius: 5px;
  background: none;
  color: #c9d6e1;
  font: inherit;
  cursor: pointer;
}
.tabs button {
  white-space: nowrap;
}
.tabs button[aria-selected='true'] {
  background: #8fcdf0;
  color: #111418;
  font-weight: 700;
}
.tabs button:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 2px;
}
.note {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.body {
  min-height: 0;
}
.body > :deep(*) {
  height: 100%;
}
</style>
