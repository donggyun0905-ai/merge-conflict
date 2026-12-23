<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { cleanName } from '../../cloud/server'
import { paths } from '../../data/paths'

/**
 * Asks the player's name for a save slot: for a new game, or for a game started before names
 * were asked. The same rule as the ranking board, so the name can go on it as it is.
 */
const props = defineProps<{ slotNumber: number; fresh: boolean; initial: string; busy: boolean; error: string }>()
const emit = defineEmits<{ done: [name: string, mode: 'black' | null]; cancel: [] }>()

/** A new game picks its mode: the usual career, or 블랙기업 from the first day as a 경력직 미들. */
const mode = ref<'normal' | 'black'>('normal')
const modes = [
  { id: 'normal' as const, name: '일반', desc: '처음 배우는 사람에게. 인턴에서 기초 교육부터 시작해 CTO 까지.' },
  {
    id: 'black' as const,
    name: '지옥회사 (하드)',
    desc: '기초를 아는 사람에게. 악마들이 다니는 자회사 (주)헬티부스에 경력직 미들로 들어가요. 업무는 일반과 다르고 더 어렵고, 진급할 때마다 보스전이 있어요. 교육은 선택, 연봉은 낮고, 퇴근은 늦고, 장애는 잦아요. 본사로는 시니어부터 옮길 수 있어요.',
  },
]

const name = ref(props.initial)
const invalid = ref(false)
const input = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  await nextTick()
  input.value?.focus()
  input.value?.select()
})

function submit() {
  const clean = cleanName(name.value)
  invalid.value = !clean
  if (clean) emit('done', clean, props.fresh && mode.value === 'black' ? 'black' : null)
}
</script>

<template>
  <div class="veil" @keydown.esc.stop="emit('cancel')">
    <form class="card" role="dialog" aria-labelledby="name-title" @submit.prevent="submit">
      <p class="number">슬롯 {{ slotNumber }}</p>
      <h2 id="name-title">{{ fresh ? '이름을 알려 주세요' : '이 슬롯의 주인 이름을 정해 주세요' }}</h2>
      <p class="lead">
        <template v-if="!fresh">이름을 묻기 전에 시작한 게임이에요. </template>사원증 · 커밋 작성자 · 랭킹에 쓰여요.
      </p>
      <label for="player-name">이름</label>
      <input
        id="player-name"
        ref="input"
        v-model="name"
        maxlength="24"
        autocomplete="nickname"
        spellcheck="false"
        :aria-invalid="invalid"
        aria-describedby="name-rule"
      />
      <p id="name-rule" class="rule" :class="{ bad: invalid }">2~12자, 글자 · 숫자 · 공백 · _ · - 만 쓸 수 있어요.</p>
      <fieldset v-if="fresh && paths.black.playable" class="modes">
        <legend>모드</legend>
        <label v-for="m in modes" :key="m.id" class="mode" :class="{ on: mode === m.id }">
          <input v-model="mode" type="radio" name="mode" :value="m.id" />
          <span>
            <strong>{{ m.name }}</strong>
            <small>{{ m.desc }}</small>
          </span>
        </label>
      </fieldset>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row">
        <button type="submit" class="primary" :disabled="busy">{{ fresh ? '첫 출근하기' : '이어하기' }}</button>
        <button type="button" class="quiet" @click="emit('cancel')">취소</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(7, 11, 16, 0.6);
  backdrop-filter: blur(4px);
}
.card {
  width: min(420px, 100%);
  padding: 24px 24px 20px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}
.number {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--sky-strong);
}
h2 {
  margin: 4px 0 8px;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.01em;
}
.lead {
  margin: 0 0 18px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--muted);
}
label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 700;
}
input {
  width: 100%;
  height: 46px;
  padding: 0 14px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
  background: var(--surface-2);
}
input:focus {
  outline: none;
  border-color: var(--sky-strong);
  background: #fff;
}
input[aria-invalid='true'] {
  border-color: var(--devil);
}
.rule {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}
.rule.bad,
.error {
  color: var(--devil);
}
.error {
  margin: 8px 0 0;
  font-size: 13.5px;
}
.row {
  display: flex;
  gap: 8px;
  margin-top: 20px;
}
.modes {
  margin: 18px 0 0;
  padding: 0;
  border: 0;
  display: grid;
  gap: 8px;
}
.modes legend {
  margin-bottom: 6px;
  padding: 0;
  font-size: 13px;
  font-weight: 700;
}
.mode {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 0;
  padding: 10px 12px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.mode.on {
  border-color: var(--sky-strong);
  background: var(--surface-2);
}
.mode input {
  width: auto;
  height: auto;
  margin: 3px 0 0;
  accent-color: #121417;
}
.mode strong {
  display: block;
  font-size: 14.5px;
}
.mode small {
  display: block;
  margin-top: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--muted);
}
.mode:focus-within {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
.row > button {
  flex: 1;
}
button {
  min-height: 44px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
}
.primary {
  background: var(--accent);
  color: #fff;
}
.quiet {
  background: transparent;
  border-color: var(--line);
  color: var(--text);
}
button:focus-visible {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
</style>
