<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { AiError, askProvider, providerById, providers } from '../../founder/providers'
import type { ProviderId } from '../../founder/providers'
import type { ChatMessage } from '../../founder/rubric'
import { aiSettings, askPair, forgetAiKey, hasOwnKey, pairLeft, saveAiSettings } from '../../game/ai'
import { founderTopic, materialOf } from '../../game/founder'
import { mainWorkspace } from '../../game/workspaces'

/** AI 짝꿍: questions about the founder's project, and the AI key settings. The key stays in this browser. */

const tab = ref<'pair' | 'settings'>(hasOwnKey() ? 'pair' : 'settings')

// ── 짝꿍 ──
const history = reactive<ChatMessage[]>([])
const question = ref('')
const busy = ref(false)
const error = ref('')
const left = ref(pairLeft())
const log = ref<HTMLElement | null>(null)

async function send() {
  const q = question.value.trim()
  const t = founderTopic.value
  if (!q || busy.value || !t) return
  busy.value = true
  error.value = ''
  try {
    const answer = await askPair(await materialOf(mainWorkspace.disk, t), [...history], q)
    history.push({ role: 'user', content: q }, { role: 'assistant', content: answer })
    question.value = ''
  } catch (e) {
    error.value = e instanceof AiError ? e.message : '답을 받지 못했어요.'
  } finally {
    busy.value = false
    left.value = pairLeft()
    await nextTick()
    log.value?.scrollTo({ top: log.value.scrollHeight })
  }
}

// ── 설정 ──
const form = reactive({
  provider: aiSettings.provider as ProviderId,
  key: aiSettings.key,
  model: aiSettings.model,
  remember: aiSettings.remember,
})
const status = ref('')
const testing = ref(false)
const provider = computed(() => providerById[form.provider])

function save() {
  saveAiSettings({ ...form })
  left.value = pairLeft()
  status.value = aiSettings.key
    ? aiSettings.remember
      ? '저장했어요. 이 기기의 브라우저에 남아요.'
      : '저장했어요. 이 탭을 닫으면 잊어요.'
    : '키를 비웠어요. 서버 AI 를 써요.'
}

function forget() {
  forgetAiKey()
  Object.assign(form, { key: '', model: '', remember: false })
  left.value = pairLeft()
  status.value = '키를 지웠어요.'
}

async function test() {
  if (!form.key.trim()) return
  testing.value = true
  status.value = ''
  try {
    await askProvider([{ role: 'user', content: '연결 확인이에요. "확인" 한 단어로만 답해요.' }], {
      provider: form.provider,
      key: form.key.trim(),
      model: form.model,
      maxTokens: 20,
    })
    status.value = `${provider.value.name} 에 연결됐어요.`
  } catch (e) {
    status.value = e instanceof AiError ? e.message : '연결하지 못했어요.'
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="pair">
    <nav class="tabs" role="tablist">
      <button role="tab" :aria-selected="tab === 'pair'" :class="{ on: tab === 'pair' }" @click="tab = 'pair'">
        짝꿍
      </button>
      <button
        role="tab"
        :aria-selected="tab === 'settings'"
        :class="{ on: tab === 'settings' }"
        @click="tab = 'settings'"
      >
        AI 설정
      </button>
      <span class="who">{{
        hasOwnKey() ? `내 키 · ${providerById[aiSettings.provider].name}` : '서버 AI (Groq)'
      }}</span>
    </nav>

    <section v-if="tab === 'pair'" class="chat">
      <div ref="log" class="log">
        <p v-if="!founderTopic" class="empty">프로젝트 보드에서 주제를 고르면 그 프로젝트에 대해 물어볼 수 있어요.</p>
        <p v-else-if="!history.length" class="empty">
          「{{ founderTopic.title }}」 의 SPEC · README · 코드 · ADR 을 읽고 답해요. 정답 코드 대신 어디를 보면 되는지
          알려 줘요. 대화는 점수에 들어가지 않아요.
        </p>
        <p v-for="(m, i) in history" :key="i" :class="['bubble', m.role]">{{ m.content }}</p>
        <p v-if="busy" class="bubble assistant wait">생각하는 중…</p>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <form class="ask" @submit.prevent="send">
        <textarea
          v-model="question"
          rows="2"
          maxlength="500"
          :disabled="!founderTopic || busy"
          placeholder="예: 빈 문자열 시각은 어디서 막는 게 좋을까요?"
          @keydown.enter.exact.prevent="send"
        />
        <button class="primary" :disabled="!founderTopic || busy || !question.trim() || left <= 0">묻기</button>
      </form>
      <p class="left">오늘 남은 질문 {{ Math.max(0, left) }}번</p>
    </section>

    <section v-else class="settings">
      <p class="lead">
        본인 키를 넣으면 AI 심사와 짝꿍이 그 키로 바로 공급자에게 가요. 우리 서버를 거치지 않고, 세이브 · 갤러리 · 오류
        보고 · 통계 어디에도 들어가지 않아요. 키가 없으면 서버 AI 가 하루에 심사 1번, 질문 5번까지 해 줘요.
      </p>
      <label>
        <span>공급자</span>
        <select v-model="form.provider">
          <option v-for="p in providers" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </label>
      <label>
        <span>API 키</span>
        <input
          v-model="form.key"
          type="password"
          autocomplete="off"
          spellcheck="false"
          placeholder="키를 붙여 넣어요"
        />
        <small>{{ provider.keysAt }} 에서 만들 수 있어요.</small>
      </label>
      <label>
        <span>모델 (비우면 기본값)</span>
        <input v-model="form.model" type="text" spellcheck="false" :placeholder="provider.model" />
      </label>
      <label class="check">
        <input v-model="form.remember" type="checkbox" />
        <span>이 기기에 저장</span>
      </label>
      <p v-if="form.remember" class="warn">
        이 브라우저의 저장소에 키가 남아요. 함께 쓰는 컴퓨터라면 저장하지 마세요. 끄면 이 탭을 닫을 때 잊어요.
      </p>
      <div class="row">
        <button class="primary" @click="save">저장</button>
        <button class="ghost" :disabled="!form.key.trim() || testing" @click="test">
          {{ testing ? '확인 중…' : '연결 확인' }}
        </button>
        <button class="ghost" :disabled="!aiSettings.key" @click="forget">키 지우기</button>
      </div>
      <p v-if="status" class="status" role="status">{{ status }}</p>
    </section>
  </div>
</template>

<style scoped>
.pair {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg);
}
.tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 10px 14px 0;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}
.tabs button {
  padding: 8px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}
.tabs button.on {
  border-color: var(--accent);
  color: var(--text);
}
.who {
  margin-left: auto;
  font-size: 12px;
  color: var(--sky-strong);
  font-weight: 600;
}
.chat {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 14px;
  gap: 8px;
}
.log {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.empty {
  margin: auto 0;
  padding: 0 20px;
  text-align: center;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}
.bubble {
  max-width: 82%;
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}
.bubble.user {
  align-self: flex-end;
  background: var(--accent);
  color: #fff;
}
.bubble.assistant {
  align-self: flex-start;
  border: 1px solid var(--line);
  background: var(--surface);
}
.bubble.wait {
  color: var(--muted);
}
.error {
  margin: 0;
  font-size: 12px;
  color: var(--devil);
}
.ask {
  display: flex;
  gap: 8px;
}
.ask textarea {
  flex: 1;
  resize: none;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 13px;
}
.left {
  margin: 0;
  font-size: 11px;
  color: var(--faint);
}
.settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
  overflow-y: auto;
}
.lead {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}
label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
}
label small {
  font-weight: 400;
  color: var(--faint);
}
select,
input[type='password'],
input[type='text'] {
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  font-size: 13px;
}
label.check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.warn {
  margin: 0;
  padding: 8px 12px;
  border-left: 3px solid var(--accent);
  background: var(--sky-soft);
  font-size: 12px;
  line-height: 1.5;
}
.row {
  display: flex;
  gap: 8px;
}
.primary,
.ghost {
  padding: 8px 16px;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.primary {
  border: 0;
  background: var(--accent);
  color: #fff;
}
.ghost {
  border: 1px solid var(--line);
  background: var(--surface);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.status {
  margin: 0;
  font-size: 12px;
  color: var(--sky-strong);
  font-weight: 600;
}
</style>
