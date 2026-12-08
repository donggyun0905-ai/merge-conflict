import { beforeEach, describe, expect, it } from 'vitest'
import {
  desktop,
  focusApp,
  focusedApp,
  logOut,
  openApp,
  runShortcut,
  switcher,
  switcherCommit,
  winShortcut,
} from '../os/windows'

const key = (code: string, more: Partial<KeyboardEvent> = {}) => ({
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  code,
  ...more,
})

describe('PC 창', () => {
  beforeEach(() => logOut())

  it('창을 아무리 앞으로 가져와도 z 는 창 개수를 넘지 않는다 (방문 · 장면보다 위로 안 감)', () => {
    openApp('terminal')
    openApp('editor')
    openApp('wiki')
    for (let i = 0; i < 200; i++) focusApp((['terminal', 'editor', 'wiki'] as const)[i % 3]!)
    expect(Math.max(...desktop.windows.map((w) => w.z))).toBe(3)
    expect(new Set(desktop.windows.map((w) => w.z)).size).toBe(3)
  })

  it('Alt+` 는 바로 전 창으로, 계속 누르면 그다음 창으로 (Alt 를 떼면 고름)', () => {
    openApp('terminal')
    openApp('editor')
    openApp('wiki')
    runShortcut(winShortcut(key('Backquote'))!)
    expect(switcher.open).toBe(true)
    switcherCommit()
    expect(focusedApp.value).toBe('editor')
    runShortcut('switch')
    runShortcut('switch')
    switcherCommit()
    expect(focusedApp.value).toBe('terminal')
    runShortcut(winShortcut(key('Backquote', { shiftKey: true }))!)
    switcherCommit()
    expect(focusedApp.value).toBe('wiki')
  })

  it('Alt+W 닫기 · Alt+M 내리기 · Alt+D 바탕화면, 브라우저 단축키는 건드리지 않음', () => {
    openApp('terminal')
    openApp('editor')
    runShortcut(winShortcut(key('KeyW'))!)
    expect(desktop.windows.map((w) => w.app)).toEqual(['terminal'])
    runShortcut(winShortcut(key('KeyM'))!)
    expect(focusedApp.value).toBeNull()
    openApp('wiki')
    runShortcut(winShortcut(key('KeyD'))!)
    expect(desktop.windows.every((w) => w.minimized)).toBe(true)
    expect(winShortcut(key('KeyW', { ctrlKey: true }))).toBeNull()
    expect(winShortcut(key('KeyW', { altKey: false }))).toBeNull()
  })
})
