import { describe, expect, it } from 'vitest'
import { campaign } from '../data/campaign'
import { namingNote } from '../game/naming'
import {
  branchPractice,
  cloneCompany,
  COMPANY_URL,
  firstRepo,
  gitSetup,
  onboardingMissions,
} from '../missions/onboarding'
import { REPO_DIR } from '../terminal/fs'
import { readAtRef } from '../terminal/git'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function setup(def = gitSetup) {
  const disk = freshDisk()
  await def.setup(disk)
  const t = testWorkspace(disk)
  const run = async (line: string) => {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  return { ...t, disk, run }
}

describe('입사 교육 (Day 1)', { timeout: 60_000 }, () => {
  it('0일차는 첫날 행정 · 터미널 기초 · Git 교육 1 · 2, 1일차는 Git 교육 3 · 4 다음에 첫 업무', () => {
    const git = onboardingMissions.map((m) => m.id)
    expect(campaign.find((p) => p.day === 0)?.missions).toEqual([
      'edu-first-day',
      'edu-terminal-basics',
      ...git.slice(0, 2),
    ])
    expect(campaign.find((p) => p.day === 1)?.missions).toEqual([...git.slice(2), 'commute-dust-grade'])
  })

  it('git --version 과 git config --global 은 저장소 밖에서도 된다', async () => {
    const { ws, run } = await setup()
    expect(await run('git --version')).toMatch(/^git version \d/)
    expect(await run('git config user.name "김인턴"')).toContain('--global')
    await run('git config --global user.name "김인턴"')
    expect(await passedSteps(gitSetup, ws)).toBe(1)
    await run('git config --global user.email intern@dativus.example')
    expect(await passedSteps(gitSetup, ws)).toBe(2)
    expect(await run('git config --global --list')).toBe('user.name=김인턴\nuser.email=intern@dativus.example')
    expect(await run('git config --global user.name')).toBe('김인턴')
  })

  it('--global 로 등록한 이름이 커밋 작성자로 남는다', async () => {
    const { run } = await setup(firstRepo)
    await run('git config --global user.name "김인턴"')
    for (const c of ['mkdir git-practice', 'cd git-practice', 'git init', 'echo hi > hello.txt', 'git add hello.txt'])
      await run(c)
    await run('git commit -m "첫 커밋"')
    expect(await run('git log')).toContain('Author: 김인턴')
  })

  it('브랜치 연습은 main 에서 커밋하면 왜 안 되는지 알려 준다', async () => {
    const { ws, run } = await setup(branchPractice)
    await run('cd ~/git-practice')
    await run('git branch practice/hello')
    await run('echo x > branch.txt')
    await run('git add branch.txt')
    await run('git commit -m "main 에 커밋"')
    expect(await passedSteps(branchPractice, ws)).toBe(1)
    expect(await branchPractice.steps[1]!.stuck!(ws)).toContain('git switch practice/hello')
  })

  it('교육은 이름을 모두 정해 주므로 "브랜치 이름은 자유" 를 붙이지 않는다', () => {
    expect(namingNote(branchPractice)).toEqual({
      fixed: ['~/git-practice', 'practice/hello', 'branch.txt'],
      free: null,
    })
  })

  it('git clone 은 회사 저장소의 main 과 기록을 받고 origin 을 둔다', async () => {
    const { ws, run } = await setup(cloneCompany)
    await run(`cd ${REPO_DIR}`)
    await run('git switch -c fix/local')
    await run('echo local > local.txt')
    await run('git add local.txt')
    await run('git commit -m "로컬 전용"')
    await run('cd ~')
    expect(await run('git clone https://git.dativus.example/dativus/nope.git')).toContain('not found')
    expect(await run(`git clone ${COMPANY_URL}`)).toContain('already exists')
    const out = await run(`git clone ${COMPANY_URL} commute-copy`)
    expect(out).toContain("Cloning into 'commute-copy'...")
    expect(await passedSteps(cloneCompany, ws)).toBe(1)
    await run('cd commute-copy')
    expect(await passedSteps(cloneCompany, ws)).toBe(2)
    expect(await run('git branch')).toBe('* main')
    expect(await run('ls')).not.toContain('local.txt')
    expect(await run('git log --oneline')).toContain('미세먼지 등급 표시')
    expect(await readAtRef(ws.disk.fs, '/home/intern/commute-copy', 'main', 'src/DustGrade.java')).not.toBeNull()
    await run('cd ~')
    expect(await run(`git clone ${COMPANY_URL} commute-copy`)).toContain('already exists')
  })

  it('폴더를 먼저 만들고 그 안에서 clone 하면 어디에 받았는지 알려 준다', async () => {
    const { ws, run } = await setup(cloneCompany)
    await run('mkdir commute-copy')
    await run('cd commute-copy')
    await run(`git clone ${COMPANY_URL}`)
    expect(await passedSteps(cloneCompany, ws)).toBe(0)
    expect(await cloneCompany.steps[0]!.stuck!(ws)).toContain('cd ~')
  })
})
