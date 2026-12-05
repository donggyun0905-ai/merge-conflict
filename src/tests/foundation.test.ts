import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clockRunning } from '../game/clock'
import { closeCrash, crash, reportBody, sendReport, showCrash, worthShowing } from '../game/crash'
import { deviceNotice, isPhone, leaveToTitle, playOnPhone, setupDeviceNotice } from '../game/device'
import { store } from '../game/store'
import indexHtml from '../../index.html?raw'
import manifestText from '../../public/manifest.webmanifest?raw'
import swText from '../../public/sw.js?raw'

/** The files in public/, as served (`/icon-192.png`). */
const publicFiles = new Set(Object.keys(import.meta.glob('../../public/*')).map((p) => p.replace('../../public', '')))

/** A browser window as a phone or a PC would report it. */
function stubScreen(touch: boolean, width: number, height: number) {
  vi.stubGlobal('window', {
    matchMedia: (q: string) => ({ matches: q === '(pointer: coarse)' && touch }),
    screen: { width, height },
    innerWidth: width,
    innerHeight: height,
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  closeCrash()
  deviceNotice.open = false
})

describe('설치형 웹앱', () => {
  it('매니페스트의 아이콘 파일이 모두 있고, 게임 페이지가 매니페스트를 연결한다', () => {
    const manifest = JSON.parse(manifestText) as {
      start_url: string
      display: string
      icons: { src: string; sizes: string; purpose?: string }[]
    }
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')
    for (const icon of manifest.icons) expect(publicFiles.has(icon.src), icon.src).toBe(true)
    expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true)
    expect(indexHtml).toContain('rel="manifest"')
  })

  it('서비스 워커는 /api 를 캐시하지 않고, 처음 받는 파일 목록이 실제로 있다', () => {
    const sw = swText
    expect(sw).toContain("url.pathname.startsWith('/api/')) return")
    const shell = JSON.parse(sw.match(/const SHELL = (\[[^\]]+\])/)![1]!.replace(/'/g, '"')) as string[]
    for (const p of shell) if (p !== '/') expect(publicFiles.has(p), p).toBe(true)
  })
})

describe('오류 화면', () => {
  it('브라우저 · 확장 프로그램 · 끊긴 연결 같은 잡음은 띄우지 않는다', () => {
    expect(worthShowing(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(true)
    expect(worthShowing('ResizeObserver loop completed with undelivered notifications.')).toBe(false)
    expect(worthShowing('Script error.')).toBe(false)
    expect(worthShowing(new TypeError('Failed to fetch'))).toBe(false)
    expect(worthShowing(new Error('boom'), 'chrome-extension://abc/content.js')).toBe(false)
  })

  it('첫 오류를 띄우고 이후 것은 개수만 센다. 화면 · 버전도 함께 기록', () => {
    store.title = false
    store.view = 'computer'
    showCrash(new RangeError('first'))
    showCrash(new Error('second'))
    expect(crash.open).toBe(true)
    expect(crash.message).toBe('RangeError: first')
    expect(crash.count).toBe(2)
    expect(reportBody()).toMatchObject({ message: 'RangeError: first', place: 'computer', build: 'dev' })
    expect(Object.keys(reportBody()).sort()).toEqual(['build', 'message', 'place', 'stack'])
    closeCrash()
    expect(crash.open).toBe(false)
  })

  it('신고: 성공하면 다시 보내지 않고, 실패하면 다시 누를 수 있다', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetch)
    showCrash(new Error('x'))
    await sendReport()
    expect(crash.report).toBe('failed')
    await sendReport()
    expect(crash.report).toBe('sent')
    await sendReport()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(JSON.parse(fetch.mock.calls[1]![1].body as string)).toEqual(reportBody())
  })

  it('오류 화면 · 휴대폰 안내가 떠 있는 동안 회사 시계는 멈춘다', () => {
    Object.assign(store, { title: false, introSeen: true, paused: false, visit: null, banner: null, examOpen: false })
    store.bookOpen = false
    expect(clockRunning()).toBe(true)
    showCrash(new Error('x'))
    expect(clockRunning()).toBe(false)
    closeCrash()
    deviceNotice.open = true
    expect(clockRunning()).toBe(false)
  })
})

describe('휴대폰 안내', () => {
  beforeEach(() => localStorage.removeItem('merge-conflict:phone-ok'))

  it('터치 화면에 짧은 변이 600px 미만이면 휴대폰. 태블릿 · PC 는 아니다', () => {
    stubScreen(true, 390, 844)
    expect(isPhone()).toBe(true)
    stubScreen(true, 820, 1180)
    expect(isPhone()).toBe(false)
    stubScreen(false, 1280, 720)
    expect(isPhone()).toBe(false)
  })

  it('휴대폰에서 게임에 들어가면 한 번 묻고, 계속하기를 고르면 다시 묻지 않는다', async () => {
    stubScreen(true, 390, 844)
    store.title = true
    setupDeviceNotice()
    expect(deviceNotice.open).toBe(false)
    store.title = false
    await nextTick()
    expect(deviceNotice.open).toBe(true)
    leaveToTitle()
    expect(store.title).toBe(true)
    await nextTick()
    store.title = false
    await nextTick()
    expect(deviceNotice.open).toBe(true)
    playOnPhone()
    store.title = true
    await nextTick()
    store.title = false
    await nextTick()
    expect(deviceNotice.open).toBe(false)
  })
})
