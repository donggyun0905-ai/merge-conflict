import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { keyRecipes, keySounds, recipes, sfxNames, isSfx } from '../audio/recipes'
import { ambienceLevel, ambiencePlace } from '../game/ambience'
import { commandSound } from '../audio/terminalSound'
import {
  SOUND_DEFAULTS,
  heard,
  loadSoundSettings,
  resetSound,
  setupSound,
  sfx,
  soundSettings,
  typingSound,
  unlockAudio,
} from '../game/sound'
import { emit } from '../game/events'
import { playScene, advance, stage } from '../game/scene'
import { initialProgress, note, say, sayMine, store } from '../game/store'
import { REPO_DIR } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'
import { FakeContext, FakeNode, audit, calls, clearCalls, installFakeAudio, removeFakeAudio } from './fakeAudio'

const tick = () => new Promise((r) => setTimeout(r, 0))

beforeAll(() => setupSound())
beforeEach(() => {
  localStorage.clear()
  Object.assign(soundSettings, SOUND_DEFAULTS)
  Object.assign(store, initialProgress(), { title: false, incident: null })
  resetSound()
  clearCalls()
})
afterEach(() => removeFakeAudio())

describe('효과음 레시피', () => {
  it('이름표에 있는 소리는 모두 만드는 법이 있다', () => {
    expect(Object.keys(recipes).sort()).toEqual([...sfxNames].sort())
    expect(isSfx('desk-slam')).toBe(true)
    expect(isSfx('없는소리')).toBe(false)
  })

  it('모든 소리가 바로 시작해 3초 안에 끝나고, 0 으로 지수 감소하지 않는다 (브라우저 오류)', () => {
    const ctx = new FakeContext()
    for (const name of sfxNames) {
      calls.length = 0
      recipes[name]({ ctx: ctx as unknown as BaseAudioContext, out: new FakeNode() as unknown as AudioNode, t: 10 })
      const starts = calls.filter((c) => c.kind === 'start')
      const stops = calls.filter((c) => c.kind === 'stop')
      expect(starts.length, name).toBeGreaterThan(0)
      expect(stops.length, name).toBe(starts.length)
      for (const c of calls) expect(Number.isFinite(c.time) && c.time >= 10, name).toBe(true)
      expect(Math.max(...stops.map((c) => c.time)) - 10, name).toBeLessThan(3)
      for (const c of calls.filter((c) => c.kind === 'exp')) expect(c.value!, name).toBeGreaterThan(0)
    }
  })
})

describe('소리 엔진', () => {
  it('브라우저가 소리를 허락하기 전에는 기록만 하고 오류 없이 넘어간다', () => {
    unlockAudio() // no AudioContext here
    expect(() => sfx('message')).not.toThrow()
    expect(heard).toEqual(['message'])
  })

  it('허락된 뒤에는 실제로 소리를 만들고, 모두 끄면 만들지 않는다', () => {
    installFakeAudio()
    unlockAudio()
    const base = audit.nodes
    sfx('success')
    expect(audit.nodes).toBeGreaterThan(base)
    soundSettings.muted = true
    const after = audit.nodes
    sfx('error')
    expect(audit.nodes).toBe(after)
    expect(heard).toEqual(['success', 'error'])
  })

  it('같은 소리를 아주 빠르게 반복하면 한 번만 낸다 (타자 · 이벤트 몰림)', () => {
    sfx('key')
    sfx('key')
    sfx('message')
    expect(heard).toEqual(['key', 'message'])
  })

  it('설정은 기기에 저장되고, 이상한 값은 기본값 · 범위 안으로', async () => {
    soundSettings.master = 0.3
    soundSettings.muted = true
    await nextTick()
    expect(loadSoundSettings()).toEqual({ ...SOUND_DEFAULTS, master: 0.3, muted: true })
    localStorage.setItem('merge-conflict:sound', JSON.stringify({ master: 7, sfx: 'loud', muted: 'yes' }))
    expect(loadSoundSettings()).toEqual({ ...SOUND_DEFAULTS, master: 1 })
    localStorage.setItem('merge-conflict:sound', '{broken')
    expect(loadSoundSettings()).toEqual(SOUND_DEFAULTS)
    // A setting saved before music and voices existed keeps its values and gets the new defaults.
    localStorage.setItem('merge-conflict:sound', JSON.stringify({ master: 0.5, sfx: 0.2, muted: false }))
    expect(loadSoundSettings()).toEqual({ ...SOUND_DEFAULTS, master: 0.5, sfx: 0.2 })
    // An unknown keyboard falls back to the pebble; ambience is clamped.
    localStorage.setItem('merge-conflict:sound', JSON.stringify({ keySound: 'banjo', ambience: 3 }))
    expect(loadSoundSettings()).toEqual({ ...SOUND_DEFAULTS, ambience: 1 })
    localStorage.setItem('merge-conflict:sound', JSON.stringify({ keySound: 'typewriter' }))
    expect(loadSoundSettings().keySound).toBe('typewriter')
  })
})

describe('키보드 소리', () => {
  it('기본은 조약돌이고, 고를 수 있는 키보드마다 일반 키와 엔터 소리가 바르게 만들어진다', () => {
    expect(SOUND_DEFAULTS.keySound).toBe('pebble')
    const ctx = new FakeContext()
    for (const k of keySounds) {
      if (k === 'off') continue
      for (const which of ['key', 'enter'] as const) {
        calls.length = 0
        keyRecipes[k][which]({
          ctx: ctx as unknown as BaseAudioContext,
          out: new FakeNode() as unknown as AudioNode,
          t: 10,
        })
        const stops = calls.filter((c) => c.kind === 'stop')
        expect(stops.length, `${k} ${which}`).toBeGreaterThan(0)
        expect(Math.max(...stops.map((c) => c.time)) - 10, `${k} ${which}`).toBeLessThan(1)
        for (const c of calls.filter((c) => c.kind === 'exp')) expect(c.value!).toBeGreaterThan(0)
      }
    }
  })

  it('고른 키보드로 소리를 내고, 끄기면 타자 소리만 조용하다', () => {
    installFakeAudio()
    unlockAudio()
    soundSettings.keySound = 'off'
    const before = audit.nodes
    sfx('key')
    expect(audit.nodes).toBe(before)
    soundSettings.keySound = 'thock'
    sfx('enter')
    expect(audit.nodes).toBeGreaterThan(before)
  })

  it('글자 입력 칸에서 친 글자 · 지우기 · 엔터만 소리 낸다 (단축키 · 화살표 · 입력 칸 밖은 조용)', () => {
    const k = (key: string, mod: Partial<KeyboardEvent> = {}) => ({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      ...mod,
    })
    expect(typingSound(k('a'), true)).toBe('key')
    expect(typingSound(k('한'), true)).toBe('key')
    expect(typingSound(k('Process'), true)).toBe('key')
    expect(typingSound(k('Backspace'), true)).toBe('key')
    expect(typingSound(k('Enter'), true)).toBe('enter')
    expect(typingSound(k('ArrowUp'), true)).toBeNull()
    expect(typingSound(k('c', { ctrlKey: true }), true)).toBeNull()
    expect(typingSound(k('a'), false)).toBeNull()
  })
})

describe('환경음', () => {
  it('있는 곳에 따라 방이 바뀌고, PC 앞에서는 작게, 끄면 0', () => {
    store.introSeen = true
    store.view = 'office'
    expect(ambiencePlace()).toBe('office')
    const office = ambienceLevel('office', false)
    expect(office).toBeGreaterThan(0)
    expect(ambienceLevel('office', true)).toBeLessThan(office)
    store.home.at = true
    expect(ambiencePlace()).toBe('home')
    store.home.at = false
    store.title = true
    expect(ambiencePlace()).toBe('none')
    expect(ambienceLevel('none', false)).toBe(0)
    soundSettings.ambience = 0
    expect(ambienceLevel('office', false)).toBe(0)
  })
})

describe('게임과 연결', () => {
  it('게임 이벤트마다 맞는 소리', () => {
    emit('mission.completed', { missionId: 'x' })
    emit('incident.started', { incidentId: 'x' })
    emit('money.changed', { amount: -1000, label: '점심' })
    emit('money.changed', { amount: 3000000, label: '월급' })
    emit('visit.started', { visitId: 'x' })
    expect(heard).toEqual(['missionDone', 'alarm', 'money', 'door'])
  })

  it('누가 메시지를 보내면 알림음, 내가 보낸 말 · 안내 줄은 조용히', async () => {
    say('angel', '안녕하세요')
    await nextTick()
    expect(heard).toEqual(['message'])
    resetSound()
    sayMine('angel', '네!')
    note('angel', '호감도 +1')
    await nextTick()
    expect(heard).toEqual([])
  })

  it('타이틀 화면에서는 메시지 알림음이 나지 않는다', async () => {
    store.title = true
    say('angel', '안녕하세요')
    await nextTick()
    expect(heard).toEqual([])
  })

  it('장면이 부른 소리를 낸다 (모르는 이름은 무시)', async () => {
    const p = playScene(
      {
        id: 't-sound',
        title: '테스트',
        steps: [
          { sound: 'door' },
          { sound: '없는소리' },
          { enter: 'devil', at: 'right' },
          { sound: 'desk-slam' },
          { say: 'devil', text: '앉아요' },
        ],
      },
      { delay: () => Promise.resolve() },
    )
    for (let i = 0; i < 20 && !stage.line; i++) await tick()
    await nextTick()
    expect(heard).toEqual(['door', 'desk-slam'])
    advance()
    await p
  })
})

describe('터미널 명령 소리', () => {
  async function runIn(t: ReturnType<typeof testWorkspace>, line: string) {
    const from = t.output.length
    await t.shell.run(line)
    return commandSound(line, t.output.slice(from).join(''))
  }

  it('실제 셸 출력으로 성공 · 실패 · 커밋 · push · 충돌을 가린다', async () => {
    const t = testWorkspace(freshDisk())
    await seedCommuteApp(t.ws.disk)
    t.ws.cwd = REPO_DIR
    expect(await runIn(t, 'ls')).toBeNull()
    expect(await runIn(t, 'cat 없는파일.txt')).toBe('error')
    expect(await runIn(t, 'gti status')).toBe('error')
    expect(await runIn(t, 'git push origin main')).toBe('error')

    await t.ws.disk.writeText(`${REPO_DIR}/README.md`, '바뀐 내용\n')
    // git diff and git status print in red, but nothing failed.
    expect(await runIn(t, 'git diff')).toBeNull()
    expect(await runIn(t, 'git status')).toBeNull()
    await runIn(t, 'git switch -c docs/readme')
    await runIn(t, 'git add .')
    expect(await runIn(t, 'git commit -m "docs: readme"')).toBe('commit')
    expect(await runIn(t, 'git push origin docs/readme')).toBe('push')

    await runIn(t, 'git switch main')
    await t.ws.disk.writeText(`${REPO_DIR}/README.md`, '다른 내용\n')
    await runIn(t, 'git add .')
    await runIn(t, 'git commit -m "docs: other"')
    expect(await runIn(t, 'git merge docs/readme')).toBe('conflict')
  })

  it('파이썬 오류 · SQL 오류도 실패로 듣는다', () => {
    expect(commandSound('python3 a.py', 'Traceback (most recent call last):\r\n  File "a.py"')).toBe('error')
    expect(commandSound('psql', 'ERROR: relation "x" does not exist')).toBe('error')
    expect(commandSound('echo error', 'error\r\n')).toBeNull()
  })
})
