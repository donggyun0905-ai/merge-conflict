import { computed } from 'vue'
import { balance } from '../config/balance'
import { expertFor } from '../data/staff'
import { redisReadOnly } from '../redis/engine'
import type { MissionDef } from '../missions'
import { hintTiers } from '../missions/hintTiers'
import type { MissionStep } from '../missions/types'
import { emit } from './events'
import { activeIncident } from './incidents'
import { solutionLines } from './solution'
import { adjustAffinity, say, sayMine, store } from './store'
import { currentMission, hasOpenWork } from './work'
import { hintGiven, hintRefused } from './black'

/**
 * Getting unstuck at work:
 * - ask 한결 팀장 in the messenger for a hint on the step you are on;
 * - keep failing (balance.help.revealAfter tries on the same step) and 마도진 실장 loses patience,
 *   spells out the whole solution and thinks much less of you.
 */

/** What the player is working on right now: an emergency first, else today's mission. */
export const stuckOn = computed<{ mission: MissionDef; step: MissionStep; index: number } | null>(() => {
  const incident = activeIncident.value
  const [mission, done] =
    incident && store.incident
      ? [incident.mission, store.incident.done]
      : currentMission.value && hasOpenWork()
        ? [currentMission.value, store.work.done]
        : [null, []]
  if (!mission) return null
  const index = mission.steps.findIndex((_, i) => !done[i])
  const step = mission.steps[index]
  return step ? { mission, step, index } : null
})

const key = () => (stuckOn.value ? `${stuckOn.value.mission.id}#${stuckOn.value.index}` : null)

/** Tries without progress on the current step (resets when the step or mission changes). */
export const failedTries = computed(() => (store.help.at === key() ? store.help.fails : 0))

/** The devil already gave the answer for this mission. */
export const revealed = (missionId: string) => store.help.revealed.includes(missionId)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A redis-cli line (without the program name) whose command changes data. */
const redisWrites = (line: string) => {
  const words = line.split(/\s+/).filter(Boolean)
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!
    if (w === '--scan') return false
    if (/^-(h|p|n|a|u|-pattern|-count)$/.test(w)) i++
    else if (!w.startsWith('-')) return !redisReadOnly(w)
  }
  return false
}

/** Mongo shell calls that write: inserts, updates, deletes, index changes, $out / $merge. */
const MONGO_WRITE =
  /\.(insert(One|Many)?|update(One|Many)?|replaceOne|delete(One|Many)|remove|drop|dropIndex(es)?|createIndex(es)?|renameCollection|bulkWrite|findOneAnd\w+)\s*\(|\$out\b|\$merge\b|dropDatabase/

/** DuckDB SQL that makes or changes something (COPY · CREATE · INSERT …), not a query or a dot command. */
const duckWrites = (sql: string) =>
  sql
    .split(';')
    .map((s) => s.trim())
    .some(
      (s) =>
        s &&
        !s.startsWith('.') &&
        !/^(\(|(SELECT|WITH|FROM|VALUES|TABLE|DESCRIBE|DESC|SHOW|SUMMARIZE|EXPLAIN|PRAGMA|CALL)\b)/i.test(s),
    )

/** Kafka tool runs that change the cluster: create · delete · alter · reset offsets · produce. */
const KAFKA_WRITE = /--(create|delete|delete-offsets|alter)\b|--reset-offsets\b.*--execute\b|kafka-console-producer/

/** Commands that try to change something (reading and looking around do not count as a wrong try). */
export function isAttempt(
  input: string,
  kind: 'shell' | 'sql' | 'redis' | 'mongo' | 'duck' | 'kafka' | 'python' | 'save',
): boolean {
  if (kind === 'save' || kind === 'python') return true // running code, as `python3` in the terminal
  const text = input.trim()
  if (kind === 'sql') return !/^(select|explain|show|with)\b/i.test(text)
  if (kind === 'redis') return redisWrites(text)
  if (kind === 'mongo') return MONGO_WRITE.test(text)
  if (kind === 'duck') return duckWrites(text)
  if (kind === 'kafka') return KAFKA_WRITE.test(text)
  const [cmd, sub] = text.split(/\s+/)
  const toFile = (line: string) => /(^|[^>])>{1,2}[^>]/.test(line)
  if (cmd === 'duckdb') {
    const quoted = /-c\s+(["'])([\s\S]*?)\1/.exec(text)
    return duckWrites(quoted?.[2] ?? '') || toFile(quoted ? text.replace(quoted[0], '') : text)
  }
  if (toFile(text)) return true // writing to a file
  if (/^(\S*\/)?kafka-[a-z-]+(\.sh)?$/.test(cmd ?? '')) return KAFKA_WRITE.test(text)
  if (/\bredis-cli\b/.test(text)) return [...text.matchAll(/\bredis-cli\b([^|]*)/g)].some((m) => redisWrites(m[1]!))
  if (cmd === 'mongosh') return MONGO_WRITE.test(text)
  if (cmd === 'git')
    return /^(commit|push|merge|switch|checkout|restore|revert|rm|reset|stash|cherry-pick|rebase|pull|mv)$/.test(
      sub ?? '',
    )
  return /^(python3?|rm|mv|cp|touch|mkdir|systemctl|truncate|chmod)$/.test(cmd ?? '')
}

/**
 * After an action at work: if it was a try and the step did not move, count it.
 * `before` is the step key from before the action ran.
 */
export async function noteTry(before: string | null, tried: boolean) {
  const now = key()
  if (now !== store.help.at) {
    store.help.at = now
    store.help.fails = 0
  }
  if (!tried || !now || now !== before) return
  store.help.fails += 1
  const at = stuckOn.value
  if (at) emit('mission.tried', { missionId: at.mission.id })
  if (at && store.help.fails >= balance.help.revealAfter && !revealed(at.mission.id)) await reveal(at.mission)
}

/** The step key right now (take it before an action, pass it to noteTry after). */
export const stepKey = key

/** 마도진 실장 has had enough: the whole solution, and a big drop in affinity. */
export async function reveal(mission: MissionDef) {
  store.help.revealed.push(mission.id)
  emit('mission.revealed', { missionId: mission.id })
  const steps = solutionLines(mission)
  // One long message, so the answer does not eat an hour of the clock.
  say(
    'devil',
    [
      `…보다 못해서 말한다. 같은 데서 ${store.help.fails}번째 헛손질이야. 순서대로 따라 해.`,
      ...steps,
      '이번엔 내가 알려 줬지만, 실력은 내가 대신 키워 줄 수 없어.',
    ].join('\n'),
  )
  adjustAffinity('devil', -balance.help.revealPenalty)
}

/** The parts of the hint for the step you are stuck on, and how many of them were told. */
export const hintParts = computed(() => {
  const at = stuckOn.value
  const parts = at ? hintTiers(at.mission, at.step) : []
  return { parts, told: at && store.hintPart.at === key() ? Math.min(store.hintPart.n, parts.length) : 0 }
})

/** What an asked person says about the step: the next part of its hint (the last one again when all were told). */
export function nextHint(): string | null {
  const { parts, told } = hintParts.value
  if (!parts.length) return null
  const n = Math.min(told + 1, parts.length)
  store.hintPart = { at: key()!, n }
  return parts[n - 1]!
}

/** Ask 한결 팀장 for a hint on the step you are stuck on. */
export async function askAngelForHint(): Promise<boolean> {
  const at = stuckOn.value
  if (!at) return false
  sayMine('angel', `팀장님, 「${at.step.label}」 단계에서 막혔어요. 힌트 좀 주실 수 있을까요?`)
  store.typing = 'angel'
  await sleep(900)
  store.typing = null
  // At the subsidiary (블랙기업 루트) she can help only once a day.
  const asked = `${at.mission.id}#${at.index}`
  const refused = hintRefused(asked, hintParts.value.told < hintParts.value.parts.length)
  if (refused) {
    say('angel', refused)
    return true
  }
  hintGiven(asked)
  const again = store.help.hinted.includes(asked)
  if (!again) {
    store.help.hinted.push(asked)
    emit('mission.hinted', { missionId: at.mission.id })
  }
  const { parts, told } = hintParts.value
  const text = nextHint() ?? at.step.hint
  // The same words again only once every part was told.
  const lead = !again || !told ? '' : told < parts.length ? '그럼 조금 더 알려 드릴게요. ' : '다시 볼게요. '
  const left = parts.length - hintParts.value.told
  say('angel', `${lead}${text}${left ? '\n해 보고 그래도 막히면 한 번 더 물어봐요.' : ''}`)
  if (!again && at.index === 0) {
    const e = expertFor(at.mission.skill)
    say('angel', `이 분야는 ${e.name} ${e.title}님이 제일 잘 알아요. 사내 주소록에 있으니 기억해 둬요.`)
  }
  return true
}
