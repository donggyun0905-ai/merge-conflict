import type { ChatMessage } from './rubric'

/**
 * The AI providers a player can use with their own key, called straight from the browser (the key
 * never reaches our server). Each one is a plain fetch, so the tests pass a fake one.
 */

export type ProviderId = 'groq' | 'openai' | 'anthropic' | 'gemini'

export interface Provider {
  id: ProviderId
  name: string
  /** A model that is cheap and good enough; the player can type another. */
  model: string
  /** Where keys are made (shown in the settings). */
  keysAt: string
}

export const providers: Provider[] = [
  { id: 'groq', name: 'Groq', model: 'openai/gpt-oss-120b', keysAt: 'console.groq.com/keys' },
  { id: 'openai', name: 'OpenAI', model: 'gpt-4.1-mini', keysAt: 'platform.openai.com/api-keys' },
  { id: 'anthropic', name: 'Anthropic', model: 'claude-haiku-5-5', keysAt: 'console.anthropic.com' },
  { id: 'gemini', name: 'Google Gemini', model: 'gemini-2.5-flash', keysAt: 'aistudio.google.com/apikey' },
]

export const providerById = Object.fromEntries(providers.map((p) => [p.id, p])) as Record<ProviderId, Provider>

export interface AskOptions {
  provider: ProviderId
  key: string
  model?: string
  maxTokens?: number
  /** Ask for a JSON object (where the provider supports it). */
  json?: boolean
  fetchFn?: typeof fetch
  timeoutMs?: number
}

export interface AiRequest {
  url: string
  headers: Record<string, string>
  body: unknown
}

/** The HTTP request for one provider (separate from sending, so it can be tested). */
export function buildRequest(messages: ChatMessage[], o: AskOptions): AiRequest {
  const model = o.model?.trim() || providerById[o.provider].model
  const maxTokens = o.maxTokens ?? 1500
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n')
  const turns = messages.filter((m) => m.role !== 'system')
  switch (o.provider) {
    case 'groq':
    case 'openai': {
      const thinks = model.startsWith('openai/gpt-oss')
      return {
        url:
          o.provider === 'groq'
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${o.key}` },
        body: {
          model,
          messages,
          // gpt-oss models think before answering: they get room for it.
          max_completion_tokens: thinks ? maxTokens + 1500 : maxTokens,
          ...(thinks ? { reasoning_effort: 'low' } : {}),
          ...(o.json ? { response_format: { type: 'json_object' } } : {}),
        },
      }
    }
    case 'anthropic':
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: {
          'content-type': 'application/json',
          'x-api-key': o.key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: { model, max_tokens: maxTokens, system, messages: turns },
      }
    case 'gemini':
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': o.key },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            maxOutputTokens: maxTokens,
            ...(o.json ? { responseMimeType: 'application/json' } : {}),
          },
        },
      }
  }
}

/** The text of a reply, whichever provider sent it. */
export function replyText(provider: ProviderId, data: unknown): string {
  const d = data as Record<string, unknown>
  if (provider === 'anthropic') {
    const content = (d?.content ?? []) as { type?: string; text?: string }[]
    return content
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('')
  }
  if (provider === 'gemini') {
    const parts = ((d?.candidates as { content?: { parts?: { text?: string }[] } }[])?.[0]?.content?.parts ?? []) as {
      text?: string
    }[]
    return parts.map((p) => p.text ?? '').join('')
  }
  return String((d?.choices as { message?: { content?: string } }[])?.[0]?.message?.content ?? '')
}

export class AiError extends Error {
  readonly kind: 'key' | 'limit' | 'network' | 'other'
  constructor(message: string, kind: AiError['kind']) {
    super(message)
    this.kind = kind
  }
}

/** Send one request with the player's key. Errors say what to do, never echo the key. */
export async function askProvider(messages: ChatMessage[], o: AskOptions): Promise<string> {
  const req = buildRequest(messages, o)
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), o.timeoutMs ?? 60_000)
  let res: Response
  try {
    res = await (o.fetchFn ?? fetch)(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: abort.signal,
    })
  } catch {
    throw new AiError('AI 서비스에 연결하지 못했어요. 네트워크를 확인해 주세요.', 'network')
  } finally {
    clearTimeout(timer)
  }
  // Gemini answers a wrong key with 400 API_KEY_INVALID.
  const badKey =
    res.status === 401 ||
    res.status === 403 ||
    (res.status === 400 &&
      /API_KEY_INVALID|API key not valid/.test(
        await res
          .clone()
          .text()
          .catch(() => ''),
      ))
  if (badKey) throw new AiError('키가 맞지 않아요. AI 설정에서 키를 다시 넣어 주세요.', 'key')
  if (res.status === 429) throw new AiError('사용량 한도에 걸렸어요. 잠시 뒤에 다시 해 주세요.', 'limit')
  if (!res.ok) throw new AiError(`AI 서비스가 오류를 돌려줬어요 (${res.status}).`, 'other')
  return replyText(o.provider, await res.json())
}
