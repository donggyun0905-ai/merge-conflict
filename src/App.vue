<script setup lang="ts">
import { computed } from 'vue'
import { store, totalUnread } from './game/store'
import OfficeScene from './components/OfficeScene.vue'
import ComputerScreen from './components/os/ComputerScreen.vue'

const player = { rank: '인턴', day: 1 }
const unread = computed(() => totalUnread())
</script>

<template>
  <div class="root">
    <OfficeScene
      v-show="store.view === 'office'"
      class="layer"
      :visible="store.view === 'office'"
      :unread="unread"
      :rank="player.rank"
      :day="player.day"
      @enter="store.view = 'computer'"
    />
    <Transition name="screen">
      <ComputerScreen
        v-show="store.view === 'computer'"
        class="layer"
        :visible="store.view === 'computer'"
        @stand-up="store.view = 'office'"
      />
    </Transition>
  </div>
</template>

<style scoped>
.root {
  position: relative;
  height: 100vh;
  overflow: hidden;
}
.layer {
  position: absolute;
  inset: 0;
}
.screen-enter-active { transition: opacity 0.35s ease, transform 0.35s ease; }
.screen-enter-from { opacity: 0; transform: scale(1.03); }
</style>
