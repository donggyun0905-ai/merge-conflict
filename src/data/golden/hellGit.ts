import git from 'isomorphic-git'
import { runSetup } from '../bank/run'
import { one } from './types'
import type { RushTemplate } from './types'

const conf = (n: number) => `max.connections=${n}\nkeep.alive=on\n`

/** 지옥의 2분: the bad commit is not the last one. */
export const revertSecond: RushTemplate = {
  id: 'hell-night-revert',
  dir: 'hell-night-revert',
  stack: 'git',
  chapter: 'collab-revert',
  part: 'act',
  level: 3,
  title: '마지막이 아닌 커밋 되돌리기',
  make(r) {
    const good = r.int(20, 60) * 10
    return {
      text: '**마지막에서 두 번째** 커밋이 연결 수를 1 로 줄였어요. 마지막 커밋은 살리고, 그 커밋만 되돌리는 새 커밋을 만들어 주세요.',
      hint: '`git revert --no-edit HEAD~1`',
      setup: (c) =>
        runSetup(c, {
          git: {
            commits: [
              { message: 'feat: 서버 설정', files: { 'server.conf': conf(good) } },
              { message: 'perf: 연결을 하나로 줄이기', files: { 'server.conf': conf(1) } },
              { message: 'fix: 로그인 안내 고치기', files: { 'LOGIN.md': '# 로그인 안내\n' } },
            ],
          },
        }),
      async check(c) {
        const at = { fs: c.ws.disk.fs, dir: c.dir }
        const log = await git.log(at).catch(() => [])
        if (log.length < 4 || !log.some((x) => x.commit.message.startsWith('perf:'))) return false
        const read = async (filepath: string) => {
          const { blob } = await git.readBlob({ ...at, oid: log[0]!.oid, filepath })
          return new TextDecoder().decode(blob).trim()
        }
        return (await read('server.conf')) === conf(good).trim() && (await read('LOGIN.md')) === '# 로그인 안내'
      },
      solve: one('git revert --no-edit HEAD~1'),
    }
  },
}
