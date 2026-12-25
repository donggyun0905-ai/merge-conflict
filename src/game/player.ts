import { reactive, watch } from 'vue'
import { moods, songById, songSeconds, songSteps, songs } from '../audio/songs'
import type { Mood } from '../audio/songs'
import { charWidth, color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'

/**
 * The music app's player: what the player chose to work to. The app and the `music` command change the same
 * state; game/music.ts plays it in place of the usual background music, and an emergency, an exam or a
 * scene takes over and gives it back where it was. Kept on this device, like the sound settings.
 */
export type RepeatMode = 'all' | 'one' | 'shuffle'
export const repeatModes: Record<RepeatMode, string> = { all: '차례로', one: '한 곡만', shuffle: '섞어서' }

const KEY = 'merge-conflict:music'
interface Kept {
  song: string
  mode: RepeatMode
  liked: string[]
}
function kept(): Kept {
  const d: Kept = { song: songs[0]!.id, mode: 'all', liked: [] }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>
    return {
      song: songById[v.song ?? ''] ? v.song! : d.song,
      mode: v.mode && v.mode in repeatModes ? v.mode : d.mode,
      liked: Array.isArray(v.liked) ? v.liked.filter((id) => !!songById[id]) : [],
    }
  } catch {
    return d
  }
}

export const player = reactive({
  ...kept(),
  /** On, unless the player stops it: it stays on under an emergency's own music. */
  playing: false,
  /** Sixteenth notes from the start of the song. */
  step: 0,
})
watch(
  () => JSON.stringify({ song: player.song, mode: player.mode, liked: player.liked }),
  (now) => {
    try {
      localStorage.setItem(KEY, now)
    } catch {
      // Not kept: this visit only.
    }
  },
)

export function playSong(id: string) {
  if (!songById[id]) return
  if (id !== player.song || player.step >= songSteps(songById[id]!)) player.step = 0
  player.song = id
  player.playing = true
}
export const pauseSong = () => void (player.playing = false)
export const toggleSong = () => (player.playing ? pauseSong() : playSong(player.song))

/** The song after this one (or before it, with -1), in the list's order or by chance. */
export function moveSong(by: 1 | -1 = 1) {
  const at = songs.findIndex((s) => s.id === player.song)
  if (player.mode === 'shuffle' && by === 1) {
    const others = songs.filter((s) => s.id !== player.song)
    player.song = others[Math.floor(Math.random() * others.length)]!.id
  } else player.song = songs[(at + by + songs.length) % songs.length]!.id
  player.step = 0
}
/** The song came to its end. */
export function songEnded() {
  if (player.mode === 'one') player.step = 0
  else moveSong(1)
}
export function seekSong(share: number) {
  player.step = Math.floor(Math.min(0.999, Math.max(0, share)) * songSteps(songById[player.song]!))
}
export function likeSong(id: string) {
  const at = player.liked.indexOf(id)
  if (at >= 0) player.liked.splice(at, 1)
  else player.liked.push(id)
}

export const clockOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const HELP = `사용법: music [명령]
  music            지금 나오는 곡
  music list       곡 목록 (집중 · 느긋 · 신남)
  music play [번호|이름]   틀기
  music pause      멈추기
  music next | prev        다음 곡 · 이전 곡
  music mode all|one|shuffle   차례로 · 한 곡만 · 섞어서`

/** Padded to `n` columns (a Hangul syllable takes two). */
const padded = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - [...s].reduce((w, c) => w + charWidth(c), 0)))

const nowPlaying = () => {
  const s = songById[player.song]!
  return `${player.playing ? '재생 중' : '멈춤'}  ${s.name} (${moods[s.mood]}, ${clockOf(songSeconds(s))})  ${repeatModes[player.mode]}`
}

/** `music` in the work terminal. False on a wrong command. */
export function runMusic(args: string[], io: TermIO): boolean {
  const [sub, ...rest] = args
  switch (sub) {
    case undefined:
    case 'status':
      break
    case 'help':
    case '--help':
    case '-h':
      println(io, HELP)
      return true
    case 'list':
    case 'ls':
      songs.forEach((s, i) =>
        println(
          io,
          `${s.id === player.song ? color.cyan('▸') : ' '} ${String(i + 1).padStart(2)}  ${padded(s.name, 22)} ${moods[s.mood as Mood]}  ${clockOf(songSeconds(s))}`,
        ),
      )
      return true
    case 'play': {
      const word = rest.join(' ')
      if (word) {
        const found =
          songs[Number(word) - 1] ??
          songs.find((s) => s.id === word || s.name.replace(/\s/g, '').includes(word.replace(/\s/g, '')))
        if (!found) {
          println(io, `music: 그런 곡이 없어요: ${word} (music list 로 볼 수 있어요)`)
          return false
        }
        playSong(found.id)
      } else playSong(player.song)
      break
    }
    case 'pause':
    case 'stop':
      pauseSong()
      break
    case 'next':
    case 'prev':
      moveSong(sub === 'next' ? 1 : -1)
      player.playing = true
      break
    case 'mode':
      if (!(rest[0]! in repeatModes)) {
        println(io, 'music: mode 는 all · one · shuffle 가운데 하나예요')
        return false
      }
      player.mode = rest[0] as RepeatMode
      break
    default:
      println(io, `music: 모르는 명령이에요: ${sub} (music help)`)
      return false
  }
  println(io, nowPlaying())
  return true
}
