import { beforeEach, describe, expect, it } from 'vitest'
import { setPlayerName } from '../terminal/account'
import { REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
async function run(line: string): Promise<string> {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trimEnd()
}
const write = (path: string, text: string) => t.ws.disk.writeText(`${REPO_DIR}/${path}`, text)
const exists = (path: string) => t.ws.disk.exists(`${REPO_DIR}/${path}`)

async function commitFile(path: string, text: string, message: string) {
  await write(path, text)
  await run(`git add ${path}`)
  await run(`git commit -m "${message}"`)
}

beforeEach(async () => {
  setPlayerName(null)
  t = testWorkspace(freshDisk())
  await seedCommuteApp(t.ws.disk)
  t.ws.cwd = REPO_DIR
})

describe('git init', () => {
  it('새 폴더에 저장소를 만들고 -b 로 첫 브랜치 이름을 정한다', async () => {
    t.ws.cwd = '/home'
    expect(await run('git init side -b trunk')).toBe('Initialized empty Git repository in /home/side/.git/')
    t.ws.cwd = '/home/side'
    await t.ws.disk.writeText('/home/side/a.txt', 'a\n')
    await run('git add a.txt')
    expect(await run('git commit -m "first"')).toMatch(/^\[trunk [0-9a-f]{7}\] first/)
    expect(await run('git init')).toContain('Reinitialized existing')
  })
})

describe('git reflog', () => {
  it('commit · switch · reset 을 적고, HEAD@{n} 으로 잃은 커밋을 되찾는다', async () => {
    await commitFile('a.txt', 'a\n', 'feat: a')
    await run('git switch -c feat/x')
    await run('git switch main')
    await run('git reset --hard HEAD~1')
    const log = await run('git reflog')
    expect(log.split('\n')[0]).toMatch(/^[0-9a-f]{7} \(HEAD -> main\) HEAD@\{0\}: reset: moving to HEAD~1$/)
    expect(log).toContain('checkout: moving from feat/x to main')
    expect(log).toContain('checkout: moving from main to feat/x')
    expect(log).toContain('commit: feat: a')
    expect(await exists('a.txt')).toBe(false)
    await run('git reset --hard HEAD@{1}')
    expect(await exists('a.txt')).toBe(true)
    expect(await run('git log --oneline -n 1')).toMatch(/feat: a$/)
  })

  it('switch - 는 바로 전 브랜치로 돌아간다', async () => {
    await run('git switch -c feat/y')
    await run('git switch main')
    await run('git switch -')
    expect(await run('git branch')).toContain('* feat/y')
  })
})

describe('git blame', () => {
  it('줄마다 마지막으로 바꾼 커밋과 사람을 보여 준다', async () => {
    await commitFile('note.txt', 'one\ntwo\n', 'docs: note')
    await commitFile('note.txt', 'one\nTWO\nthree\n', 'docs: note 2')
    await write('note.txt', 'one\nTWO\nthree\nfour\n')
    const lines = (await run('git blame note.txt')).split('\n')
    expect(lines).toHaveLength(4)
    const first = lines[0]!.split(' ')[0]
    const second = lines[1]!.split(' ')[0]
    expect(first).not.toBe(second)
    expect(lines[1]!.split(' ')[0]).toBe(lines[2]!.split(' ')[0])
    expect(lines[3]).toContain('Not Committed Yet')
    expect(lines[3]).toMatch(/^00000000 /)
    expect(await run('git blame nothing.txt')).toContain('no such path')
  })
})

describe('git log · diff 옵션', () => {
  it('--stat · -p · --author · --grep · 파일 · 범위', async () => {
    expect(await run('git log --stat -n 1')).toContain('1 file changed, 16 insertions(+)')
    expect(await run('git log -p -n 1')).toContain('+++ b/src/DustGrade.java')
    expect((await run('git log --oneline --author=한결')).split('\n')).toHaveLength(2)
    expect(await run('git log --oneline --grep=등급')).toMatch(/등급 표시$/)
    expect((await run('git log --oneline -- src/DustService.java')).split('\n')).toHaveLength(1)
    await run('git switch -c feat/r')
    await commitFile('r.txt', 'r\n', 'feat: r')
    expect(await run('git log --oneline main..feat/r')).toMatch(/^[0-9a-f]{7} feat: r$/)
    expect(await run('git log --oneline --decorate -n 1')).toContain('(HEAD -> feat/r)')
    expect(await run('git log --oneline --all -n 5')).toContain('feat: r')
  })

  it('두 커밋 사이 diff · --stat · --name-only · --name-status', async () => {
    await commitFile('d.txt', 'd\n', 'feat: d')
    expect(await run('git diff HEAD~1 HEAD --name-only')).toBe('d.txt')
    expect(await run('git diff HEAD~1..HEAD --name-status')).toBe('A\td.txt')
    expect(await run('git diff HEAD~1 HEAD --stat')).toContain('1 file changed, 1 insertion(+)')
    await write('d.txt', 'd\ne\n')
    expect(await run('git diff HEAD --name-only')).toBe('d.txt')
    expect(await run('git diff -- d.txt')).toContain('+e')
    expect(await run('git diff -- src')).toBe('')
  })
})

describe('git branch · mv · clean · shortlog', () => {
  it('branch -m 으로 이름을 바꾸고 -v 로 마지막 커밋을 본다', async () => {
    await run('git branch old')
    await run('git branch -m old new')
    expect(await run('git branch')).toContain('new')
    expect(await run('git branch')).not.toContain('old')
    expect(await run('git branch -m main x')).toContain('main')
    expect(await run('git branch -v')).toMatch(/\* main\s+[0-9a-f]{7} feat: 미세먼지 등급 표시/)
  })

  it('mv 는 이름을 바꾸고 스테이징한다', async () => {
    await run('git mv src/DustGrade.java src/Grade.java')
    expect(await exists('src/Grade.java')).toBe(true)
    expect(await exists('src/DustGrade.java')).toBe(false)
    const status = await run('git status')
    expect(status).toContain('src/Grade.java')
    expect(status).toContain('deleted')
  })

  it('clean -n 은 보여 주기만, -f 는 지운다, 옵션 없으면 거절', async () => {
    await write('tmp.log', 'x\n')
    expect(await run('git clean')).toContain('refusing to clean')
    expect(await run('git clean -n')).toBe('Would remove tmp.log')
    expect(await exists('tmp.log')).toBe(true)
    expect(await run('git clean -f')).toBe('Removing tmp.log')
    expect(await exists('tmp.log')).toBe(false)
  })

  it('shortlog -sn 은 사람마다 커밋 수를 센다', async () => {
    const lines = (await run('git shortlog -sn')).split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatch(/^\s+2\t/)
  })
})

describe('git rebase · push --force-with-lease', () => {
  it('내 커밋을 main 끝으로 옮기고, push 한 브랜치는 force 없이 거절된다', async () => {
    await run('git switch -c feat/z')
    await commitFile('z.txt', 'z\n', 'feat: z')
    expect(await run('git push origin feat/z')).toContain('feat/z -> feat/z')
    await run('git switch main')
    await commitFile('m.txt', 'm\n', 'feat: m')
    await run('git switch feat/z')
    const out = await run('git rebase main')
    expect(out).toContain('Successfully rebased and updated refs/heads/feat/z.')
    expect(out).toContain('--force-with-lease')
    expect((await run('git log --oneline -n 2')).split('\n').map((l) => l.slice(8))).toEqual(['feat: z', 'feat: m'])
    expect(await run('git rebase main')).toBe('Current branch feat/z is up to date.')
    expect(await run('git push origin feat/z')).toContain('non-fast-forward')
    expect(await run('git push origin feat/z --force-with-lease')).toContain('(forced update)')
    expect(await run('git reflog -n 1')).toContain('rebase (finish)')
  })

  it('충돌이 나면 원래대로 되돌린다', async () => {
    await run('git switch -c feat/c')
    await commitFile('c.txt', 'mine\n', 'feat: c')
    await run('git switch main')
    await commitFile('c.txt', 'theirs\n', 'feat: c main')
    await run('git switch feat/c')
    const before = await run('git log --oneline -n 1')
    const out = await run('git rebase main')
    expect(out).toContain('CONFLICT')
    expect(await run('git log --oneline -n 1')).toBe(before)
    expect(await run('git rebase -i main')).toContain('지원하지 않아요')
  })
})

describe('소스 제어 앱이 읽는 것 (gitView)', () => {
  it('변경 상태 · 스테이징 diff · restore --staged .', async () => {
    const { repoStatus, workingDiff } = await import('../terminal/gitView')
    const fs = t.ws.disk.fs
    await write('src/DustGrade.java', 'changed\n')
    await write('new.txt', 'n\n')
    let st = await repoStatus(fs, REPO_DIR)
    expect(st.files.map((f) => [f.file, f.staged, f.unstaged])).toEqual([
      ['new.txt', null, '?'],
      ['src/DustGrade.java', null, 'M'],
    ])
    await run('git add .')
    st = await repoStatus(fs, REPO_DIR)
    expect(st.files.every((f) => f.staged && !f.unstaged)).toBe(true)
    const d = await workingDiff(fs, REPO_DIR, 'src/DustGrade.java', true)
    expect(d.add).toBe(1)
    expect(d.del).toBeGreaterThan(1)
    await run('git restore --staged .')
    st = await repoStatus(fs, REPO_DIR)
    expect(st.files.every((f) => !f.staged)).toBe(true)
  })

  it('git checkout <커밋> -- 파일: 그 파일만 그때 모습으로 돌아가고 스테이징된다', async () => {
    const { repoStatus } = await import('../terminal/gitView')
    const before = await t.ws.disk.readText(`${REPO_DIR}/src/DustGrade.java`)
    await write('src/DustGrade.java', 'broken\n')
    await run('git commit -am "docs: 오타"')
    expect(await run('git checkout 없는곳 -- src/DustGrade.java')).toContain('invalid reference')
    await run('git checkout HEAD~1 -- src/DustGrade.java')
    expect(await t.ws.disk.readText(`${REPO_DIR}/src/DustGrade.java`)).toBe(before)
    expect((await repoStatus(t.ws.disk.fs, REPO_DIR)).files.map((f) => [f.file, f.staged])).toEqual([
      ['src/DustGrade.java', 'M'],
    ])
    // Without a commit it undoes the change not staged yet.
    await write('README.md', 'x\n')
    await run('git checkout -- README.md')
    expect(await t.ws.disk.readText(`${REPO_DIR}/README.md`)).not.toBe('x\n')
  })

  it('갈라졌다 합친 기록은 두 줄(lane)로 그린다', async () => {
    const { historyGraph } = await import('../terminal/gitView')
    await run('git switch -c feat/g')
    await commitFile('g.txt', 'g\n', 'feat: g')
    await run('git switch main')
    await commitFile('h.txt', 'h\n', 'feat: h')
    await run('git merge feat/g -m "Merge feat/g"')
    const g = await historyGraph(t.ws.disk.fs, REPO_DIR)
    expect(g.commits[0]!.parents).toHaveLength(2)
    expect(g.commits[0]!.refs).toContain('main')
    expect(g.width).toBe(2)
    expect(new Set(g.commits.map((c) => c.col))).toEqual(new Set([0, 1]))
  })

  it('branch 이름 커밋 · 소스 제어 앱은 인턴부터 (입사 교육을 앱으로도)', async () => {
    const { appsFor } = await import('../os/windows')
    await run('git branch old-point HEAD~1')
    expect(await run('git log --oneline -n 1 old-point')).toMatch(/에어코리아/)
    expect(appsFor('intern').map((a) => a.id)).toContain('git')
  })
})
