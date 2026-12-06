import git from 'isomorphic-git'
import { readOr } from './types'
import type { DailyCtx, DailyTemplate } from './types'

/**
 * Git problems start inside a repository made for them (the game's git cannot `init`):
 * a few commits by a coworker, sometimes a branch or an unfinished change.
 */
const AUTHOR = { name: '최유나', email: 'yuna@commute.dev' }
const WORDS = ['search', 'alarm', 'favorite', 'dark-mode', 'share', 'coupon', 'report', 'notice', 'profile', 'filter']

async function init(c: DailyCtx) {
  await git.init({ fs: c.ws.disk.fs, dir: c.dir, defaultBranch: 'main' })
}

let tick = 0
/** Write `files` and commit them all. */
async function commit(c: DailyCtx, message: string, files: Record<string, string>): Promise<string> {
  const fs = c.ws.disk.fs
  for (const [path, text] of Object.entries(files)) {
    const full = `${c.dir}/${path}`
    await c.ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await c.ws.disk.writeText(full, text)
    await git.add({ fs, dir: c.dir, filepath: path })
  }
  const timestamp = 1772755200 + ++tick * 60
  return git.commit({ fs, dir: c.dir, message, author: { ...AUTHOR, timestamp, timezoneOffset: -540 } })
}

const resolve = (c: DailyCtx, ref: string) =>
  git.resolveRef({ fs: c.ws.disk.fs, dir: c.dir, ref }).catch(() => null as string | null)

/** A file's text as committed in `ref`, or null. */
async function fileAt(c: DailyCtx, ref: string, filepath: string): Promise<string | null> {
  const oid = await resolve(c, ref)
  if (!oid) return null
  try {
    const { blob } = await git.readBlob({ fs: c.ws.disk.fs, dir: c.dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

const README = (what: string) => `# commute-${what}\n\n맑은 출근길 ${what} 기능 저장소예요.\n`

const featureBranch: DailyTemplate = {
  id: 'git-feature-branch',
  stack: 'git',
  level: 1,
  title: '기능 브랜치에 커밋하기',
  dir: 'feature-branch',
  make(r) {
    const word = r.pick(WORDS)
    const branch = `feature/${word}`
    const file = `docs/${word}.md`
    return {
      text: `${branch} 브랜치를 만들어 ${file} 파일을 커밋해 주세요 (내용은 자유). main 에는 커밋하지 않아요.`,
      hint: 'git switch -c 로 브랜치를 만들고 옮겨 가요. 파일을 만든 뒤 git add, git commit -m "…".',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 저장소 시작', { 'README.md': README(word) })
      },
      async check(c) {
        return (await fileAt(c, branch, file)) !== null && (await fileAt(c, 'main', file)) === null
      },
      solve: [
        { sh: `git switch -c ${branch}` },
        { sh: 'mkdir -p docs' },
        { sh: `echo "# ${word}" > ${file}` },
        { sh: `git add ${file}` },
        { sh: `git commit -m "docs: ${word} 문서"` },
      ],
    }
  },
}

const tagRelease: DailyTemplate = {
  id: 'git-tag-release',
  stack: 'git',
  level: 1,
  title: '릴리스 태그 달기',
  dir: 'tag-release',
  make(r) {
    const version = `v${r.int(1, 3)}.${r.int(0, 12)}.${r.int(0, 9)}`
    const word = r.pick(WORDS)
    return {
      text: `main 의 가장 최근 커밋에 ${version} 태그를 달아 주세요.`,
      hint: 'git log --oneline 으로 최근 커밋을 보고, git tag 이름 으로 지금 커밋에 태그를 달아요.',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 저장소 시작', { 'README.md': README(word) })
        await commit(c, `feat: ${word} 화면`, { [`src/${word}.ts`]: `export const ${word.replace('-', '_')} = true\n` })
        await commit(c, 'fix: 오타 수정', { 'README.md': README(word) + '\n배포 준비 완료\n' })
      },
      async check(c) {
        const main = await resolve(c, 'main')
        let tag = await resolve(c, `refs/tags/${version}`)
        if (!main || !tag) return false
        if (tag !== main) {
          try {
            tag = (await git.readTag({ fs: c.ws.disk.fs, dir: c.dir, oid: tag })).tag.object
          } catch {
            return false
          }
        }
        return tag === main
      },
      solve: [{ sh: `git tag ${version}` }],
    }
  },
}

const restoreFile: DailyTemplate = {
  id: 'git-restore-file',
  stack: 'git',
  level: 1,
  title: '망가진 설정 되돌리기',
  dir: 'restore-file',
  make(r) {
    const timeout = r.int(3, 9)
    const conf = `server:\n  port: ${r.pick([8080, 8081, 9000])}\n  timeout: ${timeout}s\nretry: ${r.int(2, 5)}\n`
    const note = `- 오늘 할 일: ${r.pick(WORDS)} 정리\n`
    return {
      text: 'config.yml 을 실수로 망가뜨렸어요. 마지막 커밋 상태로 되돌리되, notes.md 에 적은 내용은 남겨 주세요.',
      hint: 'git status 로 바뀐 파일을 보고, git restore 파일 로 그 파일만 되돌려요.',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 설정 추가', { 'config.yml': conf, 'notes.md': '# 메모\n' })
        await c.ws.disk.writeText(`${c.dir}/config.yml`, conf.replace(`${timeout}s`, '0s') + 'retry: -1\n')
        await c.ws.disk.writeText(`${c.dir}/notes.md`, '# 메모\n' + note)
      },
      async check(c) {
        return (await readOr(c, 'config.yml')) === conf && (await readOr(c, 'notes.md')) === '# 메모\n' + note
      },
      solve: [{ sh: 'git restore config.yml' }],
    }
  },
}

const stashWork: DailyTemplate = {
  id: 'git-stash',
  stack: 'git',
  level: 1,
  title: '하던 작업 잠깐 치우기',
  dir: 'stash',
  make(r) {
    const word = r.pick(WORDS)
    const draft = `# ${word} 기획\n\n- 초안\n`
    const doing = `- 작업 중: ${r.pick(WORDS)} 연동\n`
    return {
      text: '급한 일이 생겼어요. draft.md 에 하던 수정을 버리지 말고 stash 로 치워서 작업 폴더를 깨끗하게 만들어 주세요.',
      hint: 'git stash 는 커밋하지 않은 수정을 따로 보관해요. git stash list 로 확인하고, 나중에 git stash pop 으로 꺼내요.',
      async setup(c) {
        await init(c)
        await commit(c, `docs: ${word} 기획 초안`, { 'draft.md': draft })
        await c.ws.disk.writeText(`${c.dir}/draft.md`, draft + doing)
      },
      async check(c) {
        return (await resolve(c, 'refs/stash')) !== null && (await readOr(c, 'draft.md')) === draft
      },
      solve: [{ sh: 'git stash' }],
    }
  },
}

const revertBad: DailyTemplate = {
  id: 'git-revert-bad',
  stack: 'git',
  level: 2,
  title: '잘못된 커밋 되돌리기',
  dir: 'revert-bad',
  make(r) {
    const price = r.int(12, 30) * 100
    const good = `PRICE = ${price}\nCURRENCY = "KRW"\n`
    const bad = `PRICE = ${price * 10}\nCURRENCY = "KRW"\n`
    return {
      text: `마지막 커밋이 가격을 ${price * 10}원으로 잘못 올렸어요. 이미 공유된 기록이니 지우지 말고, 되돌리는 커밋을 새로 만들어 주세요.`,
      hint: 'git log --oneline 으로 커밋을 보고, git revert 는 그 커밋을 거꾸로 하는 새 커밋을 만들어요 (--no-edit: 메시지 그대로).',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 저장소 시작', { 'README.md': README('pass') })
        await commit(c, 'feat: 정기권 가격', { 'price.py': good })
        await commit(c, 'chore: 가격 조정', { 'price.py': bad })
      },
      async check(c) {
        const log = await git.log({ fs: c.ws.disk.fs, dir: c.dir, ref: 'main' }).catch(() => [])
        const kept = log.some((e) => e.commit.message.startsWith('chore: 가격 조정'))
        return log.length >= 4 && kept && (await fileAt(c, 'main', 'price.py')) === good
      },
      solve: [{ sh: 'git revert --no-edit HEAD' }],
    }
  },
}

const mergeFeature: DailyTemplate = {
  id: 'git-merge-feature',
  stack: 'git',
  level: 2,
  title: '기능 브랜치 합치기',
  dir: 'merge-feature',
  make(r) {
    const [a, b] = r.sample(WORDS, 2) as [string, string]
    const branch = `feature/${a}`
    return {
      text: `리뷰가 끝난 ${branch} 를 main 에 합쳐 주세요. main 에 그사이 들어온 커밋도 남아 있어야 해요.`,
      hint: 'main 에 있는지 git branch 로 보고, git merge 브랜치 로 합쳐요.',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 저장소 시작', { 'README.md': README(a) })
        const fs = c.ws.disk.fs
        await git.branch({ fs, dir: c.dir, ref: branch, checkout: true })
        await commit(c, `feat: ${a}`, { [`src/${a}.ts`]: `export const ready = true\n` })
        await git.checkout({ fs, dir: c.dir, ref: 'main' })
        await commit(c, `feat: ${b}`, { [`src/${b}.ts`]: `export const ready = true\n` })
      },
      async check(c) {
        const fs = c.ws.disk.fs
        const main = await resolve(c, 'main')
        const feat = await resolve(c, branch)
        if (!main || !feat) return false
        const merged =
          main === feat || (await git.isDescendent({ fs, dir: c.dir, oid: main, ancestor: feat }).catch(() => false))
        return (
          merged &&
          (await fileAt(c, 'main', `src/${a}.ts`)) !== null &&
          (await fileAt(c, 'main', `src/${b}.ts`)) !== null
        )
      },
      solve: [{ sh: 'git switch main' }, { sh: `git merge ${branch}` }],
    }
  },
}

const cherryPick: DailyTemplate = {
  id: 'git-cherry-pick',
  stack: 'git',
  level: 3,
  title: '버그 수정만 골라 가져오기',
  dir: 'cherry-pick',
  make(r) {
    const [a, b] = r.sample(WORDS, 2) as [string, string]
    const limit = r.int(3, 9)
    const util = (n: number) => `export const MAX_RETRY = ${n}\n`
    const fix = `fix: 재시도 횟수 ${limit}회로`
    return {
      text: `develop 에는 커밋이 셋 있어요. 그중 "${fix}" 커밋만 main 으로 가져와 주세요. 나머지 기능은 아직 배포하면 안 돼요.`,
      hint: 'git log --oneline develop 으로 커밋 번호를 찾고, main 에서 git cherry-pick 번호 로 그 커밋 하나만 가져와요.',
      async setup(c) {
        await init(c)
        await commit(c, 'chore: 저장소 시작', { 'src/retry.ts': util(1), 'README.md': README(a) })
        const fs = c.ws.disk.fs
        await git.branch({ fs, dir: c.dir, ref: 'develop', checkout: true })
        await commit(c, `feat: ${a}`, { [`src/${a}.ts`]: 'export const beta = true\n' })
        await commit(c, fix, { 'src/retry.ts': util(limit) })
        await commit(c, `feat: ${b}`, { [`src/${b}.ts`]: 'export const beta = true\n' })
        await git.checkout({ fs, dir: c.dir, ref: 'main' })
      },
      async check(c) {
        return (
          (await fileAt(c, 'main', 'src/retry.ts')) === util(limit) &&
          (await fileAt(c, 'main', `src/${a}.ts`)) === null &&
          (await fileAt(c, 'main', `src/${b}.ts`)) === null
        )
      },
      async solve(c) {
        const log = await git.log({ fs: c.ws.disk.fs, dir: c.dir, ref: 'develop' })
        const oid = log.find((e) => e.commit.message.startsWith(fix))!.oid
        return [{ sh: 'git switch main' }, { sh: `git cherry-pick ${oid.slice(0, 7)}` }]
      },
    }
  },
}

export const gitTemplates = [featureBranch, tagRelease, restoreFile, stashWork, revertBad, mergeFeature, cherryPick]
