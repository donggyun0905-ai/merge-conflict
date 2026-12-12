import { REPO_DIR } from '../terminal/fs'
import type { ReviewRule } from './engine'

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

export const reviewers: ReviewRule[] = [magicCache, revertReason]
