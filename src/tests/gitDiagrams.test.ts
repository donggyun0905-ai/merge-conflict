/**
 * Git diagrams come from the real engine (8-13b). This test runs every source again and
 * checks the saved git.gen.json still matches; `npm run diagrams` (DIAGRAMS_WRITE=1) rewrites it.
 */
import { writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import saved from '../data/diagrams/git.gen.json'
import { gitSources } from '../data/diagrams/gitSources'
import type { GitGen, GitSnapshot } from '../data/diagrams/gitTypes'
import { runGitDiagram } from './gitDiagramRun'

const WRITE = !!process.env.DIAGRAMS_WRITE
const fresh: GitGen = {}

beforeAll(async () => {
  // Hashes change with the clock, so snapshots hold ids (c1, c2 …) in commit order instead;
  // the engine makes each commit at least a second after the last, so that order is fixed.
  for (const src of gitSources) fresh[src.id] = await runGitDiagram(src)
  if (WRITE) writeFileSync('src/data/diagrams/git.gen.json', `${JSON.stringify(fresh, null, 2)}\n`)
}, 600_000)

const last = (id: string) => fresh[id]!.at(-1)!
const at = (id: string, i: number): GitSnapshot => fresh[id]![i]!

describe('진짜 엔진으로 만든 Git 그림', () => {
  it.skipIf(WRITE)('저장된 git.gen.json 이 엔진을 다시 돌린 결과와 같아요 (다르면 npm run diagrams)', () => {
    expect(saved).toEqual(fresh)
  })

  it('단계 수가 같고, 명령이 에러 없이 돌았어요', () => {
    for (const src of gitSources) {
      expect(fresh[src.id]!.length, src.id).toBe(src.steps.length)
      for (const s of fresh[src.id]!)
        for (const line of s.out) expect(line, src.id).not.toMatch(/not a git command|command not found|fatal:|error:/i)
    }
  })

  it('세 칸: 만든 파일 → 스테이징 → 커밋', () => {
    expect(at('git-why', 1).files).toEqual([{ file: 'weather.txt', staged: null, unstaged: '?', conflicted: false }])
    expect(at('git-why', 2).files[0]!.staged).toBe('A')
    expect(at('git-why', 3).files).toEqual([])
    expect(at('git-why', 3).tracked).toEqual(['weather.txt'])
    expect(last('git-why').commits.map((c) => c.title)).toEqual(['feat: 날씨', 'fix: 흐림'])
  })

  it('버그 수정: main 은 그대로 있다가 마지막에 고친 커밋으로', () => {
    const before = at('git-bugfix', 4)
    expect(before.branch).toBe('fix/dust')
    expect(before.branches.find((b) => b.name === 'main')!.at).toBe('c2')
    expect(last('git-bugfix').branches.find((b) => b.name === 'main')!.at).toBe('c3')
  })

  it('merge: 충돌로 멈췄다가 부모가 둘인 커밋', () => {
    const conflict = at('collab-merge', 2)
    expect(conflict.files[0]!.conflicted).toBe(true)
    expect(conflict.out.join('\n')).toMatch(/CONFLICT|충돌/)
    const merge = last('collab-merge').commits.at(-1)!
    expect(merge.parents).toHaveLength(2)
  })

  it('revert 는 커밋이 늘고, reset 은 커밋이 사라져요', () => {
    expect(at('collab-revert', 1).commits).toHaveLength(4)
    expect(at('collab-revert', 1).commits.at(-1)!.title).toMatch(/^Revert/)
    expect(at('collab-revert', 2).commits).toHaveLength(5)
    expect(last('collab-revert').commits).toHaveLength(4)
  })

  it('cherry-pick 은 같은 메시지의 새 커밋을 지금 브랜치에', () => {
    const s = last('collab-cherry-pick')
    const copies = s.commits.filter((c) => c.title.startsWith('fix: 시간 초과'))
    expect(copies).toHaveLength(2)
    expect(s.branches.find((b) => b.name === 'release/2.1')!.at).toBe(copies[1]!.id)
    expect(copies[1]!.parents).toEqual(['c1'])
  })

  it('비밀 파일: 저장소에서 빠지고, .gitignore 뒤엔 add 해도 안 들어가요', () => {
    expect(at('collab-secret', 1).files.find((f) => f.file === 'push.env')!.staged).toBe('D')
    expect(at('collab-secret', 3).files).toEqual([])
    expect(at('collab-secret', 3).tracked).not.toContain('push.env')
  })
})
