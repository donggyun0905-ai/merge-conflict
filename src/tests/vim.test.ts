import { describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import type { KeyApp } from '../terminal/io'
import { plainText } from '../terminal/io'
import { createShell } from '../terminal/shell'
import { Vim } from '../terminal/vim'
import { freshDisk, testWorkspace } from './helpers'

const ESC = '\x1b'

function editor(text: string | null) {
  const saved: string[] = []
  const v = new Vim({
    path: '/tmp/a.txt',
    text,
    rows: 10,
    cols: 60,
    save: async (t) => {
      saved.push(t)
      return null
    },
  })
  return { v, saved }
}

describe('vim (G-7a)', () => {
  it('i 로 입력하고 Esc · :wq 로 저장하고 나간다', async () => {
    const { v, saved } = editor('hello\n')
    await v.key('A world')
    expect(v.mode).toBe('insert')
    await v.key(ESC)
    expect(v.mode).toBe('normal')
    expect((await v.key(':wq\r')).done).toBe(true)
    expect(saved).toEqual(['hello world\n'])
  })

  it(':q 는 바뀐 게 있으면 막고, :q! 는 버리고 나간다', async () => {
    const { v, saved } = editor('a\n')
    await v.key('x')
    expect((await v.key(':q\r')).done).toBe(false)
    expect(v.message).toContain('E37')
    expect((await v.key(':q!\r')).done).toBe(true)
    expect(saved).toEqual([])
  })

  it('dd · yy · p · u · o · :숫자 · / 찾기 · n', async () => {
    const { v } = editor('one\ntwo\nthree\ntwo again\n')
    await v.key('dd')
    expect(v.lines).toEqual(['two', 'three', 'two again'])
    await v.key('u')
    expect(v.lines).toEqual(['one', 'two', 'three', 'two again'])
    await v.key('yyGp')
    expect(v.lines.at(-1)).toBe('one')
    await v.key(':1\r')
    expect(v.row).toBe(0)
    await v.key('/two\r')
    expect(v.row).toBe(1)
    await v.key('n')
    expect(v.row).toBe(3)
    await v.key('n')
    expect(v.row).toBe(1)
    await v.key(`oNEW${ESC}`)
    expect(v.lines[2]).toBe('NEW')
    await v.key('/없는말\r')
    expect(v.message).toContain('E486')
  })

  it('화면: 파일 끝 뒤는 ~, 아래 줄에 모드와 위치', async () => {
    const { v } = editor('가나다\n')
    expect(plainText(v.render())).toContain('~')
    await v.key('i')
    expect(plainText(v.render())).toContain('-- 입력 (INSERT) --')
    await v.key(`${ESC}:set nu\r`)
    expect(plainText(v.render())).toMatch(/1 가나다/)
  })

  it('셸의 vim 은 진짜 터미널에서만 열리고, 저장하면 파일이 바뀐다', async () => {
    const t = testWorkspace(freshDisk())
    await t.ws.disk.mkdirp(HOME)
    await t.ws.disk.writeText(`${HOME}/conf.txt`, 'level=DEBUG\n')
    await t.shell.run('vim conf.txt')
    expect(plainText(t.output.join(''))).toContain('터미널 앱에서')
    const typed = [`$xxxxxAINFO${ESC}`, ':wq\r']
    const io = {
      write: () => {},
      clear: () => {},
      size: () => ({ rows: 24, cols: 80 }),
      attach: async (app: KeyApp) => {
        for (const k of typed) if ((await app.key(k)).done) return
      },
    }
    await createShell(io, t.ws).run('vim conf.txt')
    expect(await t.ws.disk.readText(`${HOME}/conf.txt`)).toBe('level=INFO\n')
  })

  it('서버 안에서 code 는 vim 을 쓰라고 한다', async () => {
    const t = testWorkspace(freshDisk())
    t.output.length = 0
    await t.shell.run("ssh-keygen -N ''")
    await t.shell.run('ssh-copy-id bastion')
    await t.shell.run('ssh bastion')
    t.output.length = 0
    await t.shell.run('code /etc/motd')
    expect(plainText(t.output.join(''))).toContain('vim /etc/motd')
  })
})
