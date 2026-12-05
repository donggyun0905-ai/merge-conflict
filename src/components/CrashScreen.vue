<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { closeCrash, crash, reportBody, sendReport } from '../game/crash'

/** Shown when something the game did not expect goes wrong. */
const sendButton = ref<HTMLButtonElement | null>(null)
watch(
  () => crash.open,
  async (open) => {
    if (!open) return
    await nextTick()
    sendButton.value?.focus()
  },
)
const reload = () => window.location.reload()
const preview = computed(() => JSON.stringify(reportBody(), null, 2))
const status = computed(
  () =>
    ({
      idle: '',
      sending: '보내는 중…',
      sent: '보냈어요. 고칠게요, 고마워요.',
      failed: '보내지 못했어요. 인터넷 연결을 확인하거나 나중에 다시 눌러 주세요.',
    })[crash.report],
)
</script>

<template>
  <div v-if="crash.open" class="crash" role="alertdialog" aria-labelledby="crash-title" aria-describedby="crash-desc">
    <div class="card">
      <h2 id="crash-title">문제가 생겼어요</h2>
      <p id="crash-desc">
        게임이 예상하지 못한 오류가 났어요. 진행은 바뀔 때마다 저장되고 있어서 세이브는 안전해요. 새로고침하면 대부분
        그대로 이어서 할 수 있어요.
      </p>
      <p class="error">
        <code>{{ crash.message }}</code>
        <small v-if="crash.count > 1"> 외 {{ crash.count - 1 }}건</small>
      </p>
      <details>
        <summary>신고하면 보내는 내용</summary>
        <p class="note">
          오류 내용 · 게임 버전 · 어느 화면이었는지만 보내요. 이름 · 세이브 · 입력한 명령은 보내지 않아요.
        </p>
        <pre>{{ preview }}</pre>
      </details>
      <div class="actions">
        <button
          ref="sendButton"
          class="primary"
          :disabled="crash.report === 'sending' || crash.report === 'sent'"
          @click="sendReport"
        >
          {{ crash.report === 'sent' ? '신고했어요' : '신고하기' }}
        </button>
        <button @click="reload">새로고침</button>
        <button class="quiet" @click="closeCrash">무시하고 계속하기</button>
      </div>
      <p v-if="status" class="status" :class="crash.report" role="status">{{ status }}</p>
    </div>
  </div>
</template>

<style scoped>
.crash {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(14, 18, 23, 0.72);
}
.card {
  width: min(520px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 24px 26px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.35);
}
h2 {
  margin: 0 0 8px;
  font-size: 22px;
}
p {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.6;
}
.error {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  overflow-wrap: anywhere;
}
.error code {
  font-family: var(--mono);
  font-size: 12.5px;
}
.error small {
  color: var(--muted);
}
details {
  margin-bottom: 14px;
  font-size: 13px;
}
summary {
  cursor: pointer;
  color: var(--muted);
}
.note {
  margin: 8px 0 6px;
  font-size: 12.5px;
  color: var(--muted);
}
pre {
  max-height: 160px;
  margin: 0;
  padding: 10px 12px;
  overflow: auto;
  border-radius: var(--radius-sm);
  background: var(--term-bg);
  color: #e8eef4;
  font-family: var(--mono);
  font-size: 11.5px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
button {
  padding: 9px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
button.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
button.quiet {
  border-color: transparent;
  color: var(--muted);
}
button:disabled {
  opacity: 0.6;
  cursor: default;
}
button:focus-visible {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
.status {
  margin: 12px 0 0;
  font-size: 13px;
}
.status.sent {
  color: var(--ok);
}
.status.failed {
  color: var(--devil);
}
</style>
