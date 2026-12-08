<script setup lang="ts">
import { computed } from 'vue'
import type { DeskShape } from '../../data/deskItems'

/** One shape of a desk thing's drawing (data/deskItems.ts); groups draw their children. */
defineOptions({ name: 'DeskShape' })
const props = defineProps<{
  s: DeskShape
  /** The thing is switched on (lamp, fan). */
  on?: boolean
  /** The plant bloomed. */
  bloom?: boolean
  /** Text for `@name` placeholders (the whiteboard). */
  texts?: Record<string, string>
}>()

const shown = computed(() => {
  const w = props.s.when
  if (!w) return true
  if (w === 'on') return !!props.on
  if (w === 'off') return !props.on
  return !!props.bloom
})
const words = computed(() => {
  const t = props.s.text ?? ''
  return t.startsWith('@') ? (props.texts?.[t.slice(1)] ?? '') : t
})
</script>

<template>
  <template v-if="shown">
    <g v-if="s.t === 'g'" v-bind="s.a">
      <DeskShape v-for="(k, i) in s.kids" :key="i" :s="k" :on="on" :bloom="bloom" :texts="texts" />
      <animateTransform
        v-if="s.spin && on"
        attributeName="transform"
        type="rotate"
        :from="`0 ${s.spin[0]} ${s.spin[1]}`"
        :to="`360 ${s.spin[0]} ${s.spin[1]}`"
        dur="0.5s"
        repeatCount="indefinite"
      />
    </g>
    <text v-else-if="s.t === 'text'" v-bind="s.a">{{ words }}</text>
    <component :is="s.t" v-else v-bind="s.a">
      <animate
        v-if="s.blink !== undefined"
        attributeName="opacity"
        values="1;0.15;1"
        dur="1.6s"
        :begin="`${s.blink}s`"
        repeatCount="indefinite"
      />
    </component>
  </template>
</template>
