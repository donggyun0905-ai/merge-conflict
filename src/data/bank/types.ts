import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { StackId } from '../stacks'

/**
 * The problem bank (문제 은행): daily problems written by hand, kept as plain data so the same
 * shape can live in the repository, in D1 and (later) come from the AI pipeline. Nothing here is
 * code: setup and checks are small declarative steps that src/data/bank/run.ts carries out.
 *
 * Paths are relative to the problem's folder (~/daily/<id>). Redis keys start with `daily:`,
 * Mongo uses the database `daily`, Kafka topics start with `daily-`, SQL tables with `daily_`,
 * so each morning can clear yesterday's problems without touching company data.
 */
export interface BankCommit {
  message: string
  files: Record<string, string>
  /** Commit on this branch (made from the current one if new); default: the current branch. */
  branch?: string
}

export type BankSetup =
  /** A repository in the problem folder: commits in order, then `checkout`, then uncommitted `dirty` files. */
  | {
      git: {
        commits: BankCommit[]
        checkout?: string
        dirty?: Record<string, string>
        /** Tag name → index of the commit in `commits`. */
        tags?: Record<string, number>
        /**
         * This branch's commits were on main until someone force-pushed over them: the branch is gone,
         * and only the reflog (commits in the order given, then the reset) still knows their hashes.
         */
        overwritten?: string
      }
    }
  /** SQL run on the company database (daily_* tables only). */
  | { sql: string }
  /** Redis commands, e.g. ["SET", "daily:a", "1"]. */
  | { redis: string[][] }
  /** Documents put into daily.<coll>. */
  | { mongo: { coll: string; docs: Record<string, unknown>[] } }
  /** A Kafka topic with some records, configs, and stopped consumer groups (`offsets[p]`: next to read in partition p). */
  | {
      kafka: {
        topic: string
        partitions: number
        records?: { key: string | null; value: string; partition?: number }[]
        configs?: Record<string, string>
        groups?: { id: string; offsets: number[] }[]
      }
    }
  /**
   * For work written in this repository only (missions/black/tools*.ts), where a tool keeps its own
   * state: Kubernetes, Docker, Airflow, Hive, S3 … Problems kept as data (D1, AI) cannot have it.
   */
  | { prepare: (disk: Disk, dir: string) => Promise<void> }

export type BankCheck =
  /** answer.txt (or `file`) holds this (its last line, if there is a header above). */
  | { answer: string; file?: string }
  /** A file's non-empty lines, trimmed, are exactly these in any order. */
  | { lines: { file: string; equals: string[] } }
  /** A file: its whole text, a part of it, or whether it is there. */
  | { file: string; equals?: string; contains?: string; missing?: boolean }
  /** A query's rows, every value as text (null as null), in order. */
  | { sql: string; rows: (string | null)[][] }
  /** Two queries give the same rows in the same order (e.g. the player's view against a reference). */
  | { sqlSame: { sql: string; expected: string } }
  /** A file in a commit (`ref`): its text, or `null` for "not there". */
  | { git: { ref: string; file: string; equals: string | null } }
  /** A file in a commit holds every one of these texts. */
  | { gitFile: { ref: string; file: string; contains: string[] } }
  /** A file in a commit is the same as the one in the folder now (the change was committed). */
  | { gitSame: { ref: string; file: string } }
  /**
   * `ref` exists; with `contains` / `lacks` a commit whose message starts so is (not) in its
   * history; `commits` is the history's length. `absent`: the ref must not exist.
   */
  | { gitRef: { ref: string; contains?: string; lacks?: string; commits?: number; absent?: boolean } }
  /** A Redis key: present or not, its value, and TTL rules. */
  | { redis: { key: string; exists?: boolean; value?: string; ttlMax?: number; persist?: boolean } }
  /** A Redis command's reply as `redis-cli --raw` prints it (lines joined by 
), e.g. ["ZSCORE", "daily:rank", "a"] → "25". */
  | { redisCmd: { cmd: string[]; reply: string } }
  /** Documents of daily.<coll> matching `filter`. */
  | { mongo: { coll: string; filter: Record<string, unknown>; count: number } }
  /** daily.<coll> has an index on exactly these fields, in order (`unique`: and it is a unique one). */
  | { mongoIndex: { coll: string; fields: string[]; unique?: boolean } }
  /** A topic: gone (`absent`), its partition count, a config value, or a record whose value has this text. */
  | {
      kafka: {
        topic: string
        absent?: boolean
        partitions?: number
        config?: string
        value?: string
        contains?: string
      }
    }
  /** A consumer group: gone (`absent`), or its next offset in each partition of `topic`. */
  | { kafkaGroup: { group: string; topic?: string; offsets?: number[]; absent?: boolean } }
  /** The state a tool keeps, read by code (like `prepare`, only for work written in this repository). */
  | {
      state: (ws: Workspace, dir: string) => Promise<boolean>
      /** What still differs, when the player has tried and it does not show elsewhere. */
      say?: (ws: Workspace, dir: string) => Promise<string | null>
    }
  /** This Python test file (unchanged) was run and passed after the problem was laid out. */
  | { pythonPass: string }

export type BankStep = { sh: string } | { sql: string } | { edit: { file: string; find: string; replace: string } }

export interface BankProblem {
  /** `bank-<stack>-<number>` for the repository, `ai-…` for generated ones. */
  id: string
  stack: StackId
  level: 1 | 2 | 3
  title: string
  text: string
  hint: string
  /** The wiki chapter that teaches it. */
  chapter?: string
  files?: Record<string, string>
  setup?: BankSetup[]
  /** All must hold. */
  check: BankCheck[]
  /** A solution, run from the problem folder; the tests run it for every problem. */
  solve: BankStep[]
}

const STACKS = ['linux', 'git', 'sql', 'python', 'kafka', 'redis', 'mongo', 'duck']
const isStr = (v: unknown): v is string => typeof v === 'string'
const isRecordOfStr = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(isStr)

/** Why a problem (from D1 or the AI) cannot be used, or null if it is sound. */
export function problemError(p: unknown): string | null {
  if (!p || typeof p !== 'object') return '객체가 아니에요'
  const x = p as Partial<BankProblem>
  if (!isStr(x.id) || !/^(bank|ai)-[a-z]+-[a-z0-9-]+$/.test(x.id)) return `id 형식: ${String(x.id)}`
  if (!STACKS.includes(x.stack as string)) return `${x.id}: 스택 ${String(x.stack)}`
  if (x.level !== 1 && x.level !== 2 && x.level !== 3) return `${x.id}: 난이도`
  for (const k of ['title', 'text', 'hint'] as const) if (!isStr(x[k]) || !x[k]!.trim()) return `${x.id}: ${k} 없음`
  if (x.chapter !== undefined && !isStr(x.chapter)) return `${x.id}: chapter`
  if (x.files !== undefined && !isRecordOfStr(x.files)) return `${x.id}: files`
  for (const path of Object.keys(x.files ?? {}))
    if (path.startsWith('/') || path.includes('..')) return `${x.id}: 파일 경로 ${path}`
  if (!Array.isArray(x.check) || !x.check.length) return `${x.id}: check 없음`
  if (!Array.isArray(x.solve) || !x.solve.length) return `${x.id}: solve 없음`
  for (const s of x.setup ?? []) {
    if ('sql' in s) {
      const names = [
        ...s.sql.matchAll(/\b(?:TABLE(?:\s+IF\s+(?:NOT\s+)?EXISTS)?|INTO|UPDATE|VIEW|ON)\s+([a-z_][a-z0-9_.]*)/gi),
      ].map((m) => m[1]!.toLowerCase())
      if (!names.length || names.some((n) => !n.startsWith('daily_'))) return `${x.id}: daily_ 표만 쓸 수 있어요`
    }
    if ('redis' in s && !s.redis.every((c) => c.length < 2 || c[1]!.startsWith('daily:'))) return `${x.id}: daily: 키만`
    if ('kafka' in s && !s.kafka.topic.startsWith('daily-')) return `${x.id}: daily- 토픽만`
    if ('kafka' in s && !(s.kafka.groups ?? []).every((g) => g.id.startsWith('daily-'))) return `${x.id}: daily- 그룹만`
  }
  return null
}
