import { beforeEach, describe, expect, it } from 'vitest'
import { PLAYER, setPlayerName } from '../terminal/account'
import { REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { DUST_GRADE_PATH, seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
async function run(line: string): Promise<string> {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trimEnd()
}
const file = (path: string) => t.ws.disk.readText(`${REPO_DIR}/${path}`)
const write = (path: string, text: string) => t.ws.disk.writeText(`${REPO_DIR}/${path}`, text)

beforeEach(async () => {
  setPlayerName(null)
  t = testWorkspace(freshDisk())
  await seedCommuteApp(t.ws.disk)
  t.ws.cwd = REPO_DIR
})

describe('git log 옵션', () => {
  it('-n · -숫자 로 개수를 줄인다', async () => {
    expect((await run('git log --oneline')).split('\n')).toHaveLength(3)
    expect(await run('git log --oneline -n 1')).toMatch(/^[0-9a-f]{7} feat: 미세먼지 등급 표시$/)
    expect((await run('git log --oneline -2')).split('\n')).toHaveLength(2)
    expect(await run('git log -n x')).toContain('보여 줄 커밋 수')
    expect(await run('git log --frobnicate')).toBe('fatal: unrecognized argument: --frobnicate')
  })

  it('--graph: 한 줄 기록은 별 하나로, 합친 기록은 갈라졌다 모인다', async () => {
    expect(await run('git log --oneline --graph')).toMatch(/^\* [0-9a-f]{7} feat: 미세먼지 등급 표시\n\* /)
    await run('git switch -c feat/a')
    await write('a.txt', 'a\n')
    await run('git add .')
    await run('git commit -m "feat: a"')
    await run('git switch main')
    await write('b.txt', 'b\n')
    await run('git add .')
    await run('git commit -m "feat: b"')
    await run('git merge feat/a')
    const graph = (await run('git log --oneline --graph')).split('\n').map((l) => l.replace(/[0-9a-f]{7} /, ''))
    expect(graph[0]).toBe("* Merge branch 'feat/a' into main")
    expect(graph[1]).toBe('|\\')
    // Like real git: the merged-in branch first, then the main line.
    expect(graph.slice(2, 5)).toEqual(['| * feat: a', '* | feat: b', '|/'])
    expect(graph.at(-1)).toBe('* feat: 출근길 앱 초기 구조')
  })

  it('--graph 순서는 커밋 시각과 상관없이 같다 (같은 초 · 브랜치 쪽이 더 늦어도)', async () => {
    await run('git branch feat/a')
    await write('b.txt', 'b\n')
    await run('git add .')
    await run('git commit -m "feat: b"')
    await run('git switch feat/a')
    await write('a.txt', 'a\n')
    await run('git add .')
    await run('git commit -m "feat: a"')
    await run('git switch main')
    await run('git merge feat/a')
    const graph = (await run('git log --oneline --graph')).split('\n').map((l) => l.replace(/[0-9a-f]{7} /, ''))
    expect(graph.slice(0, 5)).toEqual(["* Merge branch 'feat/a' into main", '|\\', '| * feat: a', '* | feat: b', '|/'])
  })

  it('태그 · HEAD~1 로도 기록을 본다', async () => {
    await run('git tag v0.1 HEAD~1')
    expect(await run('git log --oneline v0.1 -n 1')).toContain('에어코리아')
    expect(await run('git log nope')).toContain("ambiguous argument 'nope'")
  })
})

describe('git show', () => {
  it('커밋 정보와 그 커밋이 바꾼 내용', async () => {
    const out = await run('git show')
    expect(out).toMatch(/^commit [0-9a-f]{40}\nAuthor: .+\nDate: /)
    expect(out).toContain('    feat: 미세먼지 등급 표시')
    expect(out).toContain(`--- /dev/null\n+++ b/${DUST_GRADE_PATH}`)
    expect(out).toMatch(/@@ -0,0 \+1,\d+ @@/)
  })

  it('수정한 커밋은 앞뒤 차이만, 커밋:파일 은 그때의 파일', async () => {
    const before = await file('README.md')
    await write('README.md', before + '추가 줄\n')
    await run('git commit -am "docs: 한 줄 추가"')
    const out = await run('git show HEAD')
    expect(out).toContain('--- a/README.md\n+++ b/README.md')
    expect(out).toContain('+추가 줄')
    expect(out).not.toContain(DUST_GRADE_PATH)
    expect(await run('git show HEAD~1:README.md')).toBe(before.replace(/\n$/, ''))
    expect(await run('git show HEAD:nope.txt')).toBe("fatal: path 'nope.txt' does not exist in 'HEAD'")
  })
})

describe('git stash', () => {
  it('변경을 치워 두고(push) 목록을 보고 다시 꺼낸다(pop)', async () => {
    const original = await file(DUST_GRADE_PATH)
    expect(await run('git stash')).toBe('No local changes to save')
    await write(DUST_GRADE_PATH, original + '// 하던 일\n')
    expect(await run('git stash')).toMatch(
      /^Saved working directory and index state WIP on main: [0-9a-f]{7} feat: 미세먼지 등급 표시$/,
    )
    expect(await file(DUST_GRADE_PATH)).toBe(original)
    expect(await run('git status')).toContain('nothing to commit, working tree clean')
    expect(await run('git stash list')).toMatch(/^stash@\{0\}: WIP on main/)
    const popped = await run('git stash pop')
    expect(popped).toContain(`modified:   ${DUST_GRADE_PATH}`)
    expect(popped).toContain('Dropped refs/stash@{0}')
    expect(await file(DUST_GRADE_PATH)).toBe(original + '// 하던 일\n')
    expect(await run('git stash list')).toBe('')
    expect(await run('git stash pop')).toBe('No stash entries found.')
  })

  it('-m 메모 · drop · 이름은 플레이어', async () => {
    setPlayerName('하늘')
    await write('README.md', 'x\n')
    expect(await run('git stash -m "README 실험"')).toBe('Saved working directory and index state On main: README 실험')
    expect(await run('git stash list')).toBe('stash@{0}: On main: README 실험')
    expect(await run('git config user.name')).toBe('하늘') // 저장소 설정은 그대로 비어 있음
    expect(await run('git stash drop')).toBe('Dropped stash@{0}')
    expect(await run('git stash list')).toBe('')
    expect(await run('git stash fly')).toContain('error: unknown subcommand: fly')
  })
})

describe('git tag', () => {
  it('가벼운 태그 · 설명 태그 · 목록 · 지우기', async () => {
    expect(await run('git tag')).toBe('')
    await run('git tag v1.0')
    await run('git tag -a v1.1 -m "첫 배포"')
    expect(await run('git tag')).toBe('v1.0\nv1.1')
    const show = await run('git show v1.1')
    expect(show).toMatch(/^tag v1.1\nTagger: .+\nDate: .+\n\n첫 배포\n\ncommit /)
    expect(await run('git tag v1.0')).toBe("fatal: tag 'v1.0' already exists")
    expect(await run('git tag -a v2')).toContain('태그 설명이 필요해요')
    expect(await run('git tag -d v1.0')).toMatch(/^Deleted tag 'v1.0' \(was [0-9a-f]{7}\)$/)
    expect(await run('git tag -d v9')).toBe("error: tag 'v9' not found.")
    expect(await run('git tag')).toBe('v1.1')
  })
})

describe('git config', () => {
  it('이름 · 메일을 보고 바꾸면 다음 커밋부터 그 이름으로 남는다', async () => {
    expect(await run('git config user.name')).toBe(PLAYER.name)
    expect(await run('git config user.email')).toBe(PLAYER.email)
    await run('git config user.name "김하늘"')
    expect(await run('git config user.name')).toBe('김하늘')
    await write('README.md', 'y\n')
    await run('git commit -am "docs: y"')
    expect(await run('git log -n 1')).toContain(`Author: 김하늘 <${PLAYER.email}>`)
    const list = await run('git config --list')
    expect(list).toContain('user.name=김하늘')
    expect(list).toContain('remote.origin.url=https://git.dativus.example/dativus/commute-app.git')
    await run('git config --unset user.name')
    expect(await run('git config user.name')).toBe(PLAYER.name)
  })

  it('정해 둔 것 말고는 바꿀 수 없다', async () => {
    expect(await run('git config remote.origin.url x')).toContain('바꿀 수 없어요')
    expect(await run('git config alias.co checkout')).toContain('만 바꿀 수 있어요')
  })
})

describe('git diff 모양', () => {
  it('진짜 git 처럼 @@ 줄에 위치가 나온다', async () => {
    const text = await file(DUST_GRADE_PATH)
    await write(DUST_GRADE_PATH, text.replace('pm10 <= 80) return "좋음"', 'pm10 <= 30) return "좋음"'))
    const out = await run('git diff')
    expect(out).toMatch(/@@ -\d+,\d+ \+\d+,\d+ @@/)
    expect(out).toMatch(/^-.*pm10 <= 80\) return "좋음"/m)
    expect(out).toMatch(/^\+.*pm10 <= 30\) return "좋음"/m)
  })
})

describe('빠른 연속 수정 (racy git)', () => {
  it('같은 밀리초 안에 같은 크기로 고쳐도 변경으로 잡힌다', async () => {
    for (const word of ['퇴근길', '등굣길', '출근길']) {
      await run(`sed -i 's/[가-힣]*길/${word}/' README.md`)
      expect(await run('git status')).toContain('modified:   README.md')
      await run(`git commit -am "docs: ${word}"`)
      expect(await run('git status')).toContain('nothing to commit')
    }
    // Two writes in a row never share a time stamp.
    await write('x.txt', '1')
    const a = (await t.ws.disk.pfs.stat(`${REPO_DIR}/x.txt`)).mtimeMs
    await write('x.txt', '2')
    expect((await t.ws.disk.pfs.stat(`${REPO_DIR}/x.txt`)).mtimeMs).toBeGreaterThan(a)
  })
})

describe('git merge 충돌', () => {
  it('충돌 없이 합쳐진 파일은 스테이징돼서, 충돌만 고쳐 커밋하면 함께 들어간다', async () => {
    await write('log.txt', 'base\n')
    await run('git add .')
    await run('git commit -m "chore: log"')
    await run('git switch -c feat/a')
    await write('log.txt', 'from a\n')
    await write('new.txt', 'new\n')
    await run('git add .')
    await run('git commit -m "feat: a"')
    await run('git switch main')
    await write('log.txt', 'from main\n')
    await run('git add .')
    await run('git commit -m "fix: main"')
    expect(await run('git merge feat/a')).toContain('CONFLICT (content): Merge conflict in log.txt')
    await write('log.txt', 'both\n')
    await run('git add log.txt')
    await run('git commit -m "merge: a"')
    expect(await run('git status')).toContain('nothing to commit')
    expect(await run('git show main:new.txt')).toBe('new')
  })
})
