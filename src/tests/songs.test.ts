import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { epicIds, epics } from '../audio/epic'
import {
  chordNotes,
  loopedStep,
  moods,
  playNote,
  songChain,
  songEvents,
  songSeconds,
  songSteps,
  songs,
  stepsPerBar,
} from '../audio/songs'
import type { Score } from '../audio/songs'
import { staffById } from '../data/staff'
import { golden } from '../game/goldenState'
import { music, musicFor, resetMusic, scheduleMusic, setTrack } from '../game/music'
import { player, playSong, runMusic, seekSong, songEnded } from '../game/player'
import { SOUND_DEFAULTS, resetSound, soundSettings, unlockAudio } from '../game/sound'
import { initialProgress, store } from '../game/store'
import { plainText } from '../terminal/io'
import { FakeContext, FakeNode, calls, clearCalls, installFakeAudio, removeFakeAudio } from './fakeAudio'

const all: Score[] = [...songs, ...epicIds.map((id) => epics[id])]

beforeEach(() => {
  localStorage.clear()
  Object.assign(soundSettings, SOUND_DEFAULTS)
  Object.assign(store, initialProgress(), { title: false, view: 'computer', incident: null, paused: false })
  golden.phase = 'idle'
  resetSound()
  resetMusic()
  clearCalls()
  player.song = songs[0]!.id
  player.mode = 'all'
})
afterEach(removeFakeAudio)

describe('곡의 악보', () => {
  it('마디가 맞고, 모든 음이 들리는 높이이고, 음악 앱의 곡은 1분 30초 ~ 5분', () => {
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length)
    for (const s of all) {
      const bar = stepsPerBar(s)
      const bars = [
        s.comp.bar,
        s.bass.bar,
        s.drums?.kick,
        s.drums?.snare,
        s.drums?.hat,
        ...(s.drive ?? []).map((d) => d.bar),
      ]
      for (const b of bars) if (b !== undefined) expect(b.length, `${s.id} ${b}`).toBe(bar)
      for (const part of [s.parts.A, s.parts.B]) {
        const tokens = part.tune.trim().split(/\s+/)
        expect(tokens.length * 2, `${s.id} 가락`).toBe(part.chords.length * bar)
        for (const c of part.chords) expect(chordNotes(c).notes.length).toBeGreaterThanOrEqual(3)
      }
      let notes = 0
      for (let i = 0; i < songSteps(s); i++)
        for (const e of songEvents(s, i)) {
          expect(e.steps).toBeGreaterThan(0)
          expect(e.gain).toBeGreaterThan(0)
          if (e.note === undefined) continue
          notes++
          expect(e.note, `${s.id} ${i} ${e.by}`).toBeGreaterThanOrEqual(33)
          expect(e.note, `${s.id} ${i} ${e.by}`).toBeLessThanOrEqual(108)
        }
      expect(notes, s.id).toBeGreaterThan(100)
      expect(songEvents(s, songSteps(s))).toEqual([])
    }
    for (const s of songs) {
      expect(songSeconds(s), s.id).toBeGreaterThan(90)
      expect(songSeconds(s), s.id).toBeLessThan(300)
      expect(moods[s.mood]).toBeTruthy()
      expect(staffById[s.by].name).toBeTruthy()
    }
  })

  it('길게 끄는 가락은 그 마디 화음의 음이다 (안 어울리는 소리가 안 난다)', () => {
    for (const s of all) {
      const bar = stepsPerBar(s)
      let at = 0
      for (const f of s.form) {
        const chords = s.parts[f.part].chords
        for (let i = 0; i < chords.length * bar; i++) {
          const chord = chordNotes(chords[Math.floor(i / bar)]!).notes.map((n) => n % 12)
          for (const e of songEvents(s, at + i))
            if (e.part === 'tune' && e.steps >= 6) expect(chord, `${s.id} ${at + i}`).toContain(e.note! % 12)
        }
        at += chords.length * bar
      }
    }
  })

  it('장면의 곡은 끝나지 않고 이어지고, 갈수록 악기가 늘어난다', () => {
    for (const id of epicIds) {
      const s = epics[id]
      const n = songSteps(s)
      for (const step of [n, n + 7, n * 5 + 3]) {
        expect(loopedStep(s, step)).toBeLessThan(n)
        expect(loopedStep(s, step)).toBeGreaterThanOrEqual(0)
      }
      const count = (from: number) =>
        Array.from({ length: 128 }, (_, i) => songEvents(s, from + i).length).reduce((a, b) => a + b, 0)
      if (s.loopFrom) expect(count(n - 128), id).toBeGreaterThan(count(0))
    }
  })

  it('모든 악기가 실제로 소리를 만든다', () => {
    const ctx = new FakeContext() as unknown as BaseAudioContext
    const kinds = new Set<string>()
    for (const s of all) {
      const chain = songChain(ctx, s, new FakeNode() as unknown as AudioNode)
      for (let i = 0; i < songSteps(s); i++)
        for (const e of songEvents(s, i)) {
          if (kinds.has(e.by)) continue
          kinds.add(e.by)
          clearCalls()
          playNote({ ctx, out: chain.input, t: 1 }, e, 0.12)
          expect(calls.filter((c) => c.kind === 'start').length, e.by).toBeGreaterThan(0)
          expect(
            calls.every((c) => Number.isFinite(c.time) && (c.value ?? 1) > 0),
            e.by,
          ).toBe(true)
        }
      chain.stop()
    }
    expect(kinds.size).toBeGreaterThan(15)
  })
})

describe('음악 앱', () => {
  it('고른 곡이 배경 음악 대신 나오고, 장애 · 시험 · 보스전에는 자리를 내준다', () => {
    expect(musicFor()).toBe('morning')
    playSong('lunch-walk')
    expect(musicFor()).toBe('song:lunch-walk')
    store.incident = { id: 'x' } as never
    expect(musicFor()).toBe('incident')
    store.incident = null
    store.examOpen = true
    expect(musicFor()).toBe('exam')
    store.examOpen = false
    store.boss.id = store.work.current = 'black-boss' as never
    expect(musicFor()).toBe('boss')
    store.boss.lostDay = 3
    expect(musicFor()).toBe('song:lunch-walk')
  })

  it('다른 음악에 밀려났다가 듣던 곳부터 이어지고, 끝나면 다음 곡', () => {
    const fake = installFakeAudio()
    unlockAudio()
    playSong('two-am-commit')
    seekSong(0.5)
    const half = player.step
    setTrack(musicFor())
    scheduleMusic()
    expect(player.step).toBeGreaterThan(half)
    const stopped = player.step
    setTrack('incident')
    fake.last()!.currentTime += 5
    scheduleMusic()
    expect(player.step).toBe(stopped)
    setTrack(musicFor())
    scheduleMusic()
    expect(player.step).toBeGreaterThanOrEqual(stopped)
    expect(player.step).toBeLessThan(stopped + 20)
    songEnded()
    expect(player.song).toBe(songs[1]!.id)
    expect(player.step).toBe(0)
    player.mode = 'one'
    songEnded()
    expect(player.song).toBe(songs[1]!.id)
    expect(music.track).toBe('song:two-am-commit')
  })

  it('music 명령', () => {
    const out: string[] = []
    const run = (line: string) => {
      out.length = 0
      const ok = runMusic(line.split(' ').filter(Boolean), { write: (s) => out.push(s), clear: () => {} })
      return { ok, text: plainText(out.join('')) }
    }
    expect(run('list').text.trim().split('\n')).toHaveLength(songs.length)
    expect(run('play 3').text).toContain(songs[2]!.name)
    expect(player).toMatchObject({ playing: true, song: songs[2]!.id })
    expect(run('play 버그').text).toContain('8비트 버그 사냥')
    expect(run('next').ok).toBe(true)
    expect(run('pause').text).toContain('멈춤')
    expect(player.playing).toBe(false)
    expect(run('mode shuffle').text).toContain('섞어서')
    expect(run('play 없는노래').ok).toBe(false)
    expect(run('mode 이상').ok).toBe(false)
    expect(run('뭐').ok).toBe(false)
  })
})
