/**
 * 힌트만 보고 풀기 검사 (G-10 대신): a player who reads nothing but the step hints copies the commands
 * in backticks, in order. This module decides what to run and why a step still did not pass; the
 * runner is src/audit/hints.test.ts (npm run audit:hints).
 */
import type { MissionDef } from '../missions/types'

/** Starts of a terminal command as hints write them. */
export const CMD =
  /^(\.\/[\w.-]+|uname|beeline|yarn|parquet|bash|sh|nc|dig|ping|ip|ss|netstat|less|more|vim|vi|nano|stat|file|date|sleep|sudo|tree|code|cd|ls|cat|git|gh|echo|mkdir|grep|curl|python3?|pytest|psql|systemctl|journalctl|gw|vpn|ssh|scp|ssh-keygen|ssh-copy-id|cp|mv|rm|touch|chmod|head|tail|wc|sort|uniq|awk|sed|cut|find|du|df|ps|kill|docker|kubectl|hdfs|spark-submit|airflow|redis-cli|mongosh|kafka-[a-z-]+(\.sh)?|duckdb|aws|logcli|promtool|amtool|terraform|jq|doccheck|mmdc|erd|dbt|hive|trino|crontab|tar|gzip|zcat|sha256sum|diff|tee|xargs|env|export|pwd|whoami|hostname|spc|ticket|exit)\b/
export const SQL =
  /^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|BEGIN|COMMIT|ROLLBACK|EXPLAIN|GRANT|REVOKE|COPY)\b/i
/** Commands that open a session the next lines are typed into. */
export const SESSION = /^(beeline|trino|mongosh|redis-cli|psql|hive)\b(?!.*\s(-e|-f|-c|--execute)\s)/

/** The code spans of a hint, in order. */
export function codes(hint: string): string[] {
  return [...hint.matchAll(/`([^`]+)`/g)].map((m) => m[1]!.trim())
}

/**
 * A span the player has to fill in rather than copy: <이름>, …, or a bare Korean word standing for a
 * value (\`echo 해시 > cause.txt\`, \`gh run view 번호\`). Korean inside quotes is text to type.
 */
export const isHole = (c: string) => /<[^>]+>|…/.test(c) || /[가-힣]/.test(c.replace(/'[^']*'|"[^"]*"/g, ''))

export type Blocked =
  | 'no-command' // nothing to copy: the hint only describes
  | 'placeholder' // the commands have blanks to fill in
  | 'needs-edit' // the player writes something: a change in the editor, lines of a file
  | 'sql-where' // SQL with no word on where to run it
  | 'ran-but-failed' // everything copied ran and the step still fails

/** Where the work starts: the mission's own folder if it names one, else the company repository. */
export function startDir(def: MissionDef): string | null {
  const dir = (def.names ?? []).find((n) => /^~\/[\w./-]+$/.test(n) && !/\.\w+$/.test(n))
  return dir ?? null
}

/** How the mission's model answer runs SQL that a hint writes bare. */
export function sqlRunner(def: MissionDef): 'console' | 'duckdb' {
  const cmds = def.solution.flatMap((s) => s.commands ?? [])
  if (def.solution.some((s) => s.sql?.length) || !cmds.some((c) => /^duckdb\b/.test(c))) return 'console'
  return 'duckdb'
}

/** Whether a player reading the hints so far was told to run SQL with duckdb. */
export const toldDuckdb = (hintsSoFar: string[]) => hintsSoFar.some((h) => /duckdb|DuckDB|분석 SQL/.test(h))

export function classify(hint: string, run: string[]): Blocked {
  if (!run.length) return 'no-command'
  if (run.some(isHole)) return 'placeholder'
  if (
    run.some((c) => /^code\b/.test(c)) ||
    /고치|바꾸|저장|Ctrl\+S|에디터|편집|더해요|만들어요|적어요|덧붙|>>/.test(hint)
  )
    return 'needs-edit'
  return 'ran-but-failed'
}
