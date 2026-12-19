import { REPO_DIR } from '../terminal/fs'
import type { PrComment, ReviewContext, ReviewRule } from './engine'
import { KEY_RE, PROJECT } from '../tickets/tracker'

/**
 * What coworkers look at in a PR (pr/engine.ts). Each rule is small and says exactly what to change;
 * a rule that finds nothing stays quiet. The jobs that teach them: `bus-cache-timeout` (a number
 * with no name) and `revert-test-server` (a revert with no reason).
 */

export const BUS_FILE = 'src/BusService.java'

/** `new Cache<>(10)`: a bare number where the cache's lifetime is set, on a line the PR changed. */
const magicCache: ReviewRule = {
  id: 'bus-cache-magic-number',
  from: '박지훈',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR || !ctx.changed.includes(BUS_FILE)) return []
    const lines = ((await ctx.file(BUS_FILE)) ?? '').split('\n')
    const at = lines.findIndex((l) => /new Cache<>\(\s*\d+\s*\)/.test(l))
    if (at < 0) return []
    // Only a line this PR changed (someone else's old number is not this PR's to fix).
    if (((await ctx.base(BUS_FILE)) ?? '').split('\n').includes(lines[at]!)) return []
    const n = /new Cache<>\(\s*(\d+)\s*\)/.exec(lines[at]!)![1]
    return [
      {
        file: BUS_FILE,
        line: at + 1,
        text: `${n} 이 무슨 숫자인지 이름이 없어요 (매직 넘버). 상수로 빼 주세요.\n예) private static final int CACHE_SECONDS = ${n};  그리고 new Cache<>(CACHE_SECONDS)`,
      },
    ]
  },
}

/** A `Revert "…"` commit that does not say why. */
const revertReason: ReviewRule = {
  id: 'revert-reason',
  from: '한결',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR) return []
    const bare = ctx.messages.find((m) => {
      const [title = '', ...rest] = m.trim().split('\n')
      if (!/^revert\b/i.test(title)) return false
      return !rest.some((l) => l.trim() && !/^This reverts commit/.test(l.trim()))
    })
    if (!bare) return []
    const title = bare.trim().split('\n')[0]!
    return [
      {
        file: null,
        line: null,
        text: `되돌린 이유가 커밋에 없어요. 나중에 기록을 보는 사람이 왜 되돌렸는지 알 수 있게 본문에 한 줄 써 주세요.\n예) git commit --amend -m '${title}' -m '운영 날씨 API 대신 테스트 서버를 보고 있어서 되돌림'\n그다음 git push --force-with-lease origin ${ctx.branch}`,
      },
    ]
  },
}

/**
 * 주니어부터 (docs/GAPS_PLAN.md G-2d): every commit to the team repo names its ticket, so the history
 * links back to why. Interns are only told about it (the tracker app says so); the rule is on once the
 * game sets `keyRule`.
 */
const ticketKey: ReviewRule = {
  id: 'ticket-key',
  from: '최유나',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR || !ctx.tracker.keyRule) return []
    const bare = ctx.messages.find((m) => !KEY_RE.test(m))
    if (!bare) return []
    const title = bare.trim().split('\n')[0]!
    const key = ctx.tracker.openKeys.at(-1) ?? `${PROJECT}-101`
    const typed = /^(\w+)(\(.+\))?!?:\s*(.*)$/.exec(title)
    const fixed = typed ? `${typed[1]}${typed[2] ?? ''}: ${key} ${typed[3]}` : `${key} ${title}`
    return [
      {
        file: null,
        line: null,
        text: `커밋 메시지에 티켓 키가 없어요: "${title}". 어느 티켓 일인지 알 수 있게 키를 넣어 주세요 (이슈 트래커에서 확인).\n예) git commit --amend -m '${fixed}'\n그다음 git push --force-with-lease origin ${ctx.branch}`,
      },
    ]
  },
}

/** Lines of `path` this PR added (not on main), with their 1-based line numbers. */
async function addedLines(ctx: ReviewContext, path: string): Promise<{ line: number; text: string }[]> {
  const head = ((await ctx.file(path)) ?? '').split('\n')
  const base = new Set(((await ctx.base(path)) ?? '').split('\n'))
  return head.flatMap((text, i) => (base.has(text) ? [] : [{ line: i + 1, text }]))
}

const javaSources = (ctx: ReviewContext) =>
  ctx.changed.filter((p) => p.endsWith('.java') && !/(^|\/)test\/|Test\.java$/.test(p))

/**
 * 주니어 리뷰 (docs/GAPS_PLAN.md G-8b): SQL built by gluing a value into the string. 강보라 (보안)
 * asks for a placeholder (`?`) and `PreparedStatement`, the one fix that stops injection.
 */
const sqlInjection: ReviewRule = {
  id: 'sql-injection',
  from: '강보라',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR) return []
    const out: Omit<PrComment, 'rule' | 'resolved'>[] = []
    for (const path of javaSources(ctx))
      for (const l of await addedLines(ctx, path))
        if (/"[^"]*\b(SELECT|INSERT|UPDATE|DELETE|WHERE)\b[^"]*"\s*\+/i.test(l.text))
          out.push({
            file: path,
            line: l.line,
            text: '사용자가 넣은 값을 SQL 글자에 그대로 이어 붙였어요. 검색어에 `\' OR \'1\'=\'1` 같은 걸 넣으면 쿼리가 바뀌어요 (SQL 인젝션).\n자리 표시자 `?` 와 PreparedStatement 로 바꿔 주세요.\n예) PreparedStatement ps = conn.prepareStatement("SELECT name FROM stations WHERE name LIKE ?");\n    ps.setString(1, "%" + keyword + "%");',
          })
    return out
  },
}

/** Names that say nothing about what they hold. */
const VAGUE =
  /\b(?:String|int|long|boolean|var|List<[^>]*>|ResultSet|Map<[^>]*>)\s+(tmp|temp|data\d*|foo|bar|aaa|res\d+|list\d+|x)\b/

/** 주니어 리뷰 (G-8b): a variable named `tmp` · `data2` on a line this PR added. */
const vagueName: ReviewRule = {
  id: 'vague-name',
  from: '박지훈',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR) return []
    const out: Omit<PrComment, 'rule' | 'resolved'>[] = []
    for (const path of javaSources(ctx))
      for (const l of await addedLines(ctx, path)) {
        const m = VAGUE.exec(l.text)
        if (m)
          out.push({
            file: path,
            line: l.line,
            text: `\`${m[1]}\` 만 봐서는 무엇이 들었는지 몰라요. 담긴 것을 이름으로 써 주세요.\n예) 검색어면 keyword, 찾은 이름 목록이면 names. 쓰는 곳도 같이 바꿔요.`,
          })
      }
    return out
  },
}

/** 주니어 리뷰 (G-8b): a new class with public methods and no test changed alongside it. */
const missingTest: ReviewRule = {
  id: 'missing-test',
  from: '박지훈',
  async check(ctx) {
    if (ctx.dir !== REPO_DIR) return []
    if (ctx.changed.some((p) => /(^|\/)test\/|Test\.java$/.test(p))) return []
    for (const path of javaSources(ctx)) {
      // A new class: changes to old classes that never had tests are not this rule's to judge.
      if ((await ctx.base(path)) !== null) continue
      const added = (await addedLines(ctx, path)).find(
        (l) => /^\s*public\s+[\w<>,\s]+\s+(\w+)\s*\(/.test(l.text) && !/\bclass\b/.test(l.text),
      )
      if (!added) continue
      const name = /(\w+)\s*\(/.exec(added.text)![1]
      const cls = path
        .split('/')
        .pop()!
        .replace(/\.java$/, '')
      return [
        {
          file: path,
          line: added.line,
          text: `새 메서드 ${name} 에 테스트가 없어요. 다음 사람이 고칠 때 깨진 걸 알 수 있게 test/${cls}Test.java 에 하나 넣어 주세요.\n예) @Test void ${name}_찾는다() { … assertEquals(…) }  (빈 결과 · 특수 문자도 하나씩 있으면 좋아요)`,
        },
      ]
    }
    return []
  },
}

export const reviewers: ReviewRule[] = [magicCache, revertReason, ticketKey, sqlInjection, vagueName, missingTest]
