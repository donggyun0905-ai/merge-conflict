import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { STEPS_PER_BAR, loopSteps, midi, playStep, stepEvents, stepSeconds, trackIds, tracks } from '../audio/music'
import { epics } from '../audio/epic'
import { letterNote, voiceOf, voiced, voices } from '../audio/voice'
import { scenes } from '../data/scenes'
import { ending } from '../game/ending'
import { music, musicFor, resetMusic, scheduleMusic, setTrack } from '../game/music'
import { stage } from '../game/scene'
import { SOUND_DEFAULTS, resetSound, soundSettings, unlockAudio } from '../game/sound'
import { initialProgress, store } from '../game/store'
import { blips, readLine, voiceLetter, voiceLine } from '../game/voice'
import { FakeContext, FakeNode, calls, clearCalls, installFakeAudio, removeFakeAudio } from './fakeAudio'

beforeEach(() => {
  localStorage.clear()
  Object.assign(soundSettings, SOUND_DEFAULTS)
  Object.assign(store, initialProgress(), { title: false, incident: null, paused: false })
  ending.open = false
  stage.scene = null
  resetSound()
  resetMusic()
  clearCalls()
  blips.length = 0
})
afterEach(() => {
  removeFakeAudio()
  delete (globalThis as { speechSynthesis?: unknown }).speechSynthesis
  delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
})

describe('브금 악보', () => {
  it('음 이름을 MIDI 로', () => {
    expect([midi('C4'), midi('A4'), midi('F#3'), midi('Bb2')]).toEqual([60, 69, 54, 46])
    expect(() => midi('H2')).toThrow()
  })

  it('모든 곡은 마디가 딱 맞고, 한 바퀴가 2초~40초', () => {
    for (const id of trackIds) {
      const t = tracks[id]
      expect(t.chords.length * STEPS_PER_BAR, id).toBe(loopSteps(t))
      if (t.lead) expect(t.lead.notes.length, id).toBe(loopSteps(t))
      for (const p of [t.arp?.pattern, t.bass?.pattern]) if (p) expect(p.length, id).toBe(STEPS_PER_BAR)
      const seconds = loopSteps(t) * stepSeconds(t)
      expect(seconds, id).toBeGreaterThan(2)
      expect(seconds, id).toBeLessThan(40)
    }
  })

  it('모든 음이 들리는 범위 안이고, 한 바퀴 뒤에는 똑같이 반복한다', () => {
    for (const id of trackIds) {
      const t = tracks[id]
      const n = loopSteps(t)
      let notes = 0
      for (let s = 0; s < n; s++) {
        const ev = stepEvents(t, s)
        expect(stepEvents(t, s + n), `${id} ${s}`).toEqual(ev)
        for (const e of ev) {
          expect(e.steps, id).toBeGreaterThan(0)
          expect(e.gain, id).toBeGreaterThan(0)
          expect(e.gain, id).toBeLessThan(0.3)
          if (e.note !== undefined) {
            notes++
            expect(e.note, id).toBeGreaterThanOrEqual(midi('A1'))
            expect(e.note, id).toBeLessThanOrEqual(96)
          }
        }
      }
      expect(notes, id).toBeGreaterThan(n / 4)
    }
  })

  it('긴급 장애는 빠르고 꾸중은 느리다', () => {
    expect(epics.incident.bpm).toBeGreaterThan(tracks.morning.bpm)
    expect(tracks.scold.bpm).toBeLessThan(tracks.overtime.bpm)
  })

  it('한 걸음을 실제로 소리로 만든다 (드럼 포함)', () => {
    const fake = new FakeContext()
    playStep(
      { ctx: fake as unknown as BaseAudioContext, out: new FakeNode() as unknown as AudioNode, t: 1 },
      stepEvents(tracks.overtime, 0),
      0.2,
    )
    // A chord of four, arp, bass and kick on the first step (the hi-hat is on the off-beats).
    expect(calls.filter((c) => c.kind === 'start').length).toBe(7)
  })
})

describe('어떤 브금을 틀까', () => {
  it('타이틀 · 시간대 · 집 · 장애 · 엔딩 · 장면에 따라', () => {
    store.title = true
    expect(musicFor()).toBe('title')
    store.title = false
    store.clock = 9 * 60
    expect(musicFor()).toBe('morning')
    store.clock = 14 * 60
    expect(musicFor()).toBe('afternoon')
    store.clock = 20 * 60
    expect(musicFor()).toBe('overtime')
    store.view = 'home'
    expect(musicFor()).toBe('home')
    store.view = 'office'
    store.incident = { id: 'x' } as never
    expect(musicFor()).toBe('incident')
    stage.scene = scenes.find((s) => s.id === 'preview-scold')!
    expect(musicFor()).toBe('scold')
    // A scene without its own music leaves the music as it was.
    stage.scene = scenes.find((s) => s.id === 'preview-praise')!
    expect(musicFor()).toBe('incident')
    ending.open = true
    expect(musicFor()).toBe('ending')
  })

  it('진급 브금은 잠깐만', () => {
    music.cue = { id: 'promotion', until: 1000 }
    expect(musicFor(500)).toBe('promotion')
    expect(musicFor(2000)).toBe('morning')
  })
})

describe('브금 재생기', () => {
  it('곡을 바꾸면 이전 곡은 줄이고 새 곡은 키운다', () => {
    const fake = installFakeAudio()
    unlockAudio()
    setTrack('morning')
    expect(music.track).toBe('morning')
    scheduleMusic()
    const first = calls.filter((c) => c.kind === 'start').length
    expect(first).toBeGreaterThan(0)
    clearCalls()
    setTrack('incident')
    // The old track's gain heads to 0, the new one's to 1.
    const targets = calls.filter((c) => c.kind === 'target').map((c) => c.value)
    expect(targets).toContain(0)
    expect(targets).toContain(1)
    fake.last()!.currentTime += 1
    scheduleMusic()
    expect(calls.filter((c) => c.kind === 'start').length).toBeGreaterThan(0)
  })

  it('브금 음량이 0 이면 음을 만들지 않지만 박자는 계속 간다', () => {
    installFakeAudio()
    unlockAudio()
    soundSettings.music = 0
    setTrack('morning')
    clearCalls()
    scheduleMusic()
    expect(calls.filter((c) => c.kind === 'start')).toEqual([])
  })

  it('소리가 허락되기 전에는 곡 이름만 기억한다', () => {
    expect(() => setTrack('title')).not.toThrow()
    expect(music.track).toBe('title')
    expect(() => scheduleMusic()).not.toThrow()
  })
})

describe('목소리', () => {
  it('실장은 낮고 빠르게, 한결 팀장은 부드럽게, 나머지도 저마다 다르게', () => {
    expect(voices.devil!.base).toBeLessThan(voices.angel!.base)
    expect(voices.devil!.every).toBeLessThan(voices.angel!.every)
    expect(voices.angel!.wave).toBe('sine')
    expect(voiceOf('park')).toEqual(voiceOf('park'))
    expect(voiceOf('park')).not.toEqual(voiceOf('yuna'))
  })

  it('같은 글자는 같은 사람에게서 늘 같은 음', () => {
    const v = voiceOf('angel')
    expect(letterNote(v, '가')).toBe(letterNote(v, '가'))
    expect(voiced('가')).toBe(true)
    expect(voiced(' ')).toBe(false)
    expect(voiced('?')).toBe(false)
  })

  it('글자가 나올 때 사람마다 정해진 간격으로 소리를 낸다 (공백 · 문장부호는 조용히)', () => {
    const text = '운영 DB 를 지웠다고요?'
    ;[...text].forEach((ch, i) => voiceLetter('devil', ch, i))
    expect(blips.length).toBe([...text].filter(voiced).length)
    blips.length = 0
    ;[...text].forEach((ch, i) => voiceLetter('angel', ch, i))
    expect(blips.length).toBeLessThan([...text].filter(voiced).length)
  })

  it('한 번에 보이는 대사(방문)는 앞 몇 글자만 말한다', () => {
    voiceLine('angel', '방금 장애, 10분 만에 끝냈다면서요? 로그부터 본 게 정말 좋았어요.')
    expect(blips.length).toBe(10)
  })

  it('허락된 뒤에는 목소리 버스로 실제 소리를 낸다', () => {
    installFakeAudio()
    unlockAudio()
    voiceLetter('angel', '안', 0)
    expect(calls.filter((c) => c.kind === 'start').length).toBe(1)
    soundSettings.voice = 0
    clearCalls()
    voiceLetter('angel', '녕', 2)
    expect(calls.filter((c) => c.kind === 'start').length).toBe(0)
  })
})

describe('대사 읽어 주기', () => {
  function fakeSpeech() {
    const spoken: { text: string; lang: string; rate: number; pitch: number }[] = []
    let cancels = 0
    ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class {
      lang = ''
      rate = 1
      pitch = 1
      volume = 1
      text: string
      constructor(text: string) {
        this.text = text
      }
    }
    ;(globalThis as Record<string, unknown>).speechSynthesis = {
      speak: (u: (typeof spoken)[number]) => spoken.push(u),
      cancel: () => cancels++,
    }
    return { spoken, cancels: () => cancels }
  }

  it('기본은 꺼짐: 켜기 전에는 읽지 않는다', () => {
    const s = fakeSpeech()
    expect(readLine('devil', '앉아요')).toBe(false)
    expect(s.spoken).toEqual([])
  })

  it('켜면 한국어로, 사람마다 빠르기 · 높낮이를 달리 읽고, 그동안 톡톡 소리는 쉰다', async () => {
    const s = fakeSpeech()
    soundSettings.readAloud = true
    await nextTick()
    voiceLine('devil', '앉아요')
    voiceLetter('angel', '안', 0)
    expect(s.spoken).toHaveLength(1)
    expect(s.spoken[0]).toMatchObject({
      text: '앉아요',
      lang: 'ko-KR',
      rate: voices.devil!.rate,
      pitch: voices.devil!.pitch,
    })
    expect(blips).toEqual([])
    // A new line cuts the old one off.
    expect(s.cancels()).toBe(1)
  })

  it('소리를 모두 끄면 읽지 않는다', () => {
    const s = fakeSpeech()
    soundSettings.readAloud = true
    soundSettings.muted = true
    expect(readLine('angel', '안녕하세요')).toBe(false)
    expect(s.spoken).toEqual([])
  })
})
