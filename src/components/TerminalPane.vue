<script setup lang="ts">
import { cast } from '../data/blackCast'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { gameReady, saveInfo } from '../game/save'
import { createShell } from '../terminal/shell'
import { charWidth, color, plainText, println } from '../terminal/io'
import type { KeyApp, TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { mainWorkspace } from '../game/workspaces'
import { emit as emitGame } from '../game/events'
import { sfx } from '../game/sound'
import { sweep } from '../game/typeFx'
import { commandSound } from '../audio/terminalSound'

const props = defineProps<{
  active: boolean
  workspace?: Workspace
  /** Lines shown before the first prompt (in place of the usual greeting). */
  intro?: string[]
  /** Command lines typed in by themselves once the terminal is ready (reference examples). */
  script?: string[]
}>()
const emit = defineEmits<{ scriptDone: []; ran: [cmd: string] }>()
const ws = props.workspace ?? mainWorkspace
const host = ref<HTMLDivElement>()

let term: Terminal | null = null
/** Set once the terminal is ready: a click on the input line moves the cursor there. */
let clickToPlace: ((e: MouseEvent) => void) | null = null
/** Set once the terminal is ready: types a whole line at the prompt and runs it (the folder panel's buttons). */
let typeIn: ((cmd: string) => Promise<void>) | null = null
function onMouseUp(e: MouseEvent) {
  clickToPlace?.(e)
  term?.focus()
}

/** A merge conflict just showed up: the markers flash over the terminal (a new number replays it). */
const conflict = ref(0)
let conflictTimer: ReturnType<typeof setTimeout> | undefined
function flashConflict() {
  conflict.value += 1
  clearTimeout(conflictTimer)
  const n = conflict.value
  conflictTimer = setTimeout(() => {
    if (conflict.value === n) conflict.value = 0
  }, 1300)
}
let fit: FitAddon | null = null
let observer: ResizeObserver | null = null

function refit() {
  if (fit && host.value && host.value.offsetWidth > 0) fit.fit()
}

onMounted(async () => {
  const t = new Terminal({
    fontFamily: "'D2Coding', Consolas, 'Malgun Gothic', monospace",
    fontSize: 14,
    cursorBlink: true,
    convertEol: false,
    lineHeight: 1.25,
    theme: {
      background: '#0e1217',
      foreground: '#e8eef4',
      cursor: '#8fcdf0',
      selectionBackground: '#23384a',
      red: '#e5776b',
      green: '#8cc085',
      yellow: '#e3b964',
      blue: '#8fb4e8',
      brightBlue: '#9fc2f0',
      cyan: '#7cc4c4',
    },
  })
  term = t
  fit = new FitAddon()
  t.loadAddon(fit)
  t.open(host.value!)
  refit()
  observer = new ResizeObserver(refit)
  observer.observe(host.value!)

  /** What the running command printed, to pick its sound. */
  let printed = ''
  /** A full-screen program (vim) holding the keys, and how to tell its command that it closed. */
  let app: KeyApp | null = null
  let appClosed: (() => void) | null = null
  let appQueue: Promise<void> = Promise.resolve()
  const io: TermIO = {
    write: (s) => {
      printed += s
      t.write(s)
    },
    clear: () => t.clear(),
    size: () => ({ rows: t.rows, cols: t.cols }),
    attach: (a) =>
      new Promise<void>((resolve) => {
        app = a
        appClosed = resolve
        // Esc belongs to the program now (vim's normal mode), not to the game's pause (PauseOverlay).
        if (host.value) host.value.dataset.holdsKeys = 'true'
        // The alternate screen: the shell's lines come back as they were when it closes.
        t.write('\x1b[?1049h' + a.render())
      }),
  }
  /** Keys while a full-screen program is open go to it, not to the (waiting) command line. */
  function appKey(data: string) {
    appQueue = appQueue
      .then(async () => {
        if (!app) return
        const { done } = await app.key(data)
        if (!done) return t.write(app.render())
        t.write('\x1b[?1049l')
        app = null
        if (host.value) delete host.value.dataset.holdsKeys
        appClosed?.()
        appClosed = null
      })
      .catch((e) => println(io, color.red(String(e))))
  }
  t.onResize(({ rows, cols }) => {
    if (!app) return
    app.resize?.(rows, cols)
    t.write(app.render())
  })
  const shell = createShell(io, ws)

  if (props.intro) {
    for (const l of props.intro) println(io, color.dim(l))
  } else if (ws.practice) {
    println(io, color.dim('연습용 PC — 여기서 한 일은 본 업무에 영향을 주지 않아요.'))
    println(io, `${color.bold('help')} 로 명령어를 볼 수 있어요.`)
  } else {
    println(io, color.dim(`${cast.black ? 'Helltivus' : 'Dativus'} OS 1.0 — 사내 개발 PC`))
    io.write(color.dim('디스크 준비 중...'))
    await gameReady
    println(io, color.dim(' 완료'))
    if (saveInfo.resumed) {
      println(io, `다시 오셨군요! 지난번 작업을 ${color.bold('이어서')} 진행합니다.`)
    } else {
      println(io, `환영합니다! ${color.bold('help')} 를 입력하면 명령어를 볼 수 있어요.`)
    }
  }
  println(io)

  let line = ''
  /** Where the cursor is in the line, counted in characters (a Hangul syllable is one). */
  let pos = 0
  let currentPrompt = ''
  const history: string[] = []
  let historyIndex = 0

  const chars = (s: string) => [...s]

  async function showPrompt() {
    currentPrompt = await shell.prompt()
    pos = 0
    t.write(currentPrompt)
  }

  /** Where text written from the prompt's first column ends, as xterm wraps it (wide letters never split). */
  function linePlace(text: string) {
    let row = 0
    let col = 0
    for (const ch of text) {
      const w = charWidth(ch)
      if (col + w > t.cols) {
        row++
        col = 0
      }
      col += w
    }
    return { row, col }
  }

  /** The row and column the cursor shows at when it sits before character `at` of the line. */
  function caretPlace(text: string, at: number) {
    const all = chars(text)
    const p = linePlace(plainText(currentPrompt) + all.slice(0, at).join(''))
    // The next letter does not fit on this row: the cursor shows at the start of the next one.
    const next = all[at]
    if (next !== undefined && p.col + charWidth(next) > t.cols) return { row: p.row + 1, col: 0 }
    return p
  }

  /** Redraw the input line (also when it has wrapped onto more rows) and put the cursor at `at`. */
  function replaceLine(next: string, at = chars(next).length) {
    const up = caretPlace(line, pos).row
    let out = (up > 0 ? `\x1b[${up}A` : '') + '\r\x1b[J' + currentPrompt + next
    const n = chars(next).length
    if (at < n) {
      const end = linePlace(plainText(currentPrompt) + next).row
      const to = caretPlace(next, at)
      out += (end > to.row ? `\x1b[${end - to.row}A` : '') + '\r' + (to.col > 0 ? `\x1b[${to.col}C` : '')
    }
    t.write(out)
    line = next
    pos = at
  }

  /** Put the cursor somewhere else in the line without changing it. */
  function moveTo(at: number) {
    const n = chars(line).length
    at = Math.max(0, Math.min(n, at))
    if (at !== pos) replaceLine(line, at)
  }

  /** Type text where the cursor is. */
  function insert(text: string) {
    const all = chars(line)
    if (pos === all.length) {
      line += text
      pos += chars(text).length
      t.write(text)
      return
    }
    all.splice(pos, 0, ...chars(text))
    replaceLine(all.join(''), pos + chars(text).length)
  }

  /** Remove `count` characters starting at `from`. */
  function cut(from: number, count: number) {
    const all = chars(line)
    if (from < 0 || from >= all.length || count <= 0) return
    all.splice(from, count)
    replaceLine(all.join(''), from)
  }

  /** A click on the input line puts the cursor on the letter under the mouse, as in a real console. */
  function placeFromClick(e: MouseEvent) {
    const screen = host.value?.querySelector('.xterm-screen') as HTMLElement | null
    if (!screen || t.hasSelection()) return
    const box = screen.getBoundingClientRect()
    if (e.clientX < box.left || e.clientY < box.top || e.clientX > box.right || e.clientY > box.bottom) return
    const cellW = box.width / t.cols
    const cellH = box.height / t.rows
    // The prompt's first row, found back from where the cursor is now (stays right after clear or resize).
    const b = t.buffer.active
    const promptRow = b.baseY + b.cursorY - caretPlace(line, pos).row
    const row = b.viewportY + Math.floor((e.clientY - box.top) / cellH) - promptRow
    const col = (e.clientX - box.left) / cellW
    if (row < 0) return
    const all = chars(line)
    const end = caretPlace(line, all.length)
    if (row > end.row) return
    // The first letter whose middle is past the click, on the clicked row.
    let at = all.length
    for (let i = 0; i < all.length; i++) {
      const p = caretPlace(line, i)
      if (p.row > row || (p.row === row && p.col + charWidth(all[i]) / 2 > col)) {
        at = i
        break
      }
    }
    if (caretPlace(line, at).row < row && at < all.length) at = all.length
    moveTo(at)
  }
  clickToPlace = (e) => {
    queue = queue.then(() => placeFromClick(e))
  }

  async function submit() {
    // Leave the cursor below the whole line, even when it sat in the middle of it.
    const end = linePlace(plainText(currentPrompt) + line).row
    const at = caretPlace(line, pos).row
    t.write((end > at ? `\x1b[${end - at}B` : '') + '\r\n')
    const cmd = line
    line = ''
    pos = 0
    if (cmd.trim()) {
      history.push(cmd)
      printed = ''
      try {
        await shell.run(cmd)
      } catch (e) {
        println(io, color.red(String(e)))
      }
      // Examples typed by themselves in the reference books stay quiet.
      const sound = props.script?.length ? null : commandSound(cmd, printed)
      if (sound) sfx(sound)
      if (!props.script?.length)
        sweep(
          host.value?.parentElement,
          sound === 'error' ? 'bad' : sound === 'commit' || sound === 'push' ? 'good' : 'run',
        )
      if (sound === 'conflict') {
        flashConflict()
        if (!ws.practice) emitGame('git.conflict', {})
      }
      emit('ran', cmd)
    }
    historyIndex = history.length
    await showPrompt()
  }

  async function tabComplete() {
    // Completion works on the whole word at the end of the line.
    moveTo(chars(line).length)
    const { insert: more, options } = await shell.complete(line)
    if (more) {
      insert(more)
    } else if (options.length) {
      t.write('\r\n' + options.join('  ') + '\r\n')
      const text = line
      await showPrompt()
      line = ''
      insert(text)
    }
  }

  // As in a Windows console: Ctrl+V pastes, and Ctrl+C copies while text is selected (^C otherwise).
  // `false` leaves the key to the browser, whose paste and copy events xterm already understands.
  t.attachCustomKeyEventHandler((e) => {
    if (e.type !== 'keydown' || !e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || app) return true
    if (e.code === 'KeyC' && t.hasSelection()) {
      setTimeout(() => t.clearSelection())
      return false
    }
    return e.code !== 'KeyV'
  })

  // Handle keystrokes strictly in order, even while a command is still running.
  let queue: Promise<void> = Promise.resolve()
  t.onData((data) => {
    if (app) return appKey(data)
    // Key sounds come from the page-wide typing listener (game/sound.ts): xterm types into a textarea.
    queue = queue.then(() => handleInput(data)).catch((e) => println(io, color.red(String(e))))
  })

  async function handleInput(data: string) {
    switch (data) {
      case '\x1b[A':
        if (historyIndex > 0) replaceLine(history[--historyIndex])
        return
      case '\x1b[B':
        if (historyIndex < history.length - 1) replaceLine(history[++historyIndex])
        else {
          historyIndex = history.length
          replaceLine('')
        }
        return
      // Left and right, also a word at a time with Ctrl (as in cmd and bash).
      case '\x1b[D':
        moveTo(pos - 1)
        return
      case '\x1b[C':
        moveTo(pos + 1)
        return
      case '\x1b[1;5D':
      case '\x1bb':
        moveTo(wordStart(pos))
        return
      case '\x1b[1;5C':
      case '\x1bf':
        moveTo(wordEnd(pos))
        return
      case '\x1b[H':
      case '\x1bOH':
      case '\x1b[1~':
      case '\x01':
        moveTo(0)
        return
      case '\x1b[F':
      case '\x1bOF':
      case '\x1b[4~':
      case '\x05':
        moveTo(chars(line).length)
        return
      case '\x1b[3~':
      case '\x04':
        cut(pos, 1)
        return
      case '\x15':
        // Ctrl+U: everything before the cursor.
        if (pos > 0) replaceLine(chars(line).slice(pos).join(''), 0)
        return
      case '\x0b':
        // Ctrl+K: everything after it.
        cut(pos, chars(line).length - pos)
        return
      case '\x17':
        // Ctrl+W: the word before it.
        cut(wordStart(pos), pos - wordStart(pos))
        return
      case '\x03':
        moveTo(chars(line).length)
        t.write('^C\r\n')
        line = ''
        shell.cancel()
        await showPrompt()
        return
      case '\x0c':
        t.clear()
        return
      case '\t':
        await tabComplete()
        return
    }
    if (data.startsWith('\x1b')) return

    let typed = ''
    const flush = () => {
      if (typed) insert(typed)
      typed = ''
    }
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        flush()
        await submit()
      } else if (ch === '\x7f' || ch === '\b') {
        flush()
        cut(pos - 1, 1)
      } else if (ch >= ' ') {
        typed += ch
      }
    }
    flush()
  }

  /** Where the word before `at` starts (spaces before it are skipped first). */
  function wordStart(at: number) {
    const all = chars(line)
    let i = at
    while (i > 0 && all[i - 1] === ' ') i--
    while (i > 0 && all[i - 1] !== ' ') i--
    return i
  }
  /** Where the word after `at` ends. */
  function wordEnd(at: number) {
    const all = chars(line)
    let i = at
    while (i < all.length && all[i] === ' ') i++
    while (i < all.length && all[i] !== ' ') i++
    return i
  }

  await showPrompt()
  if (props.active) t.focus()

  typeIn = async (cmd) => {
    // Whatever was half typed is cleared first (Ctrl+U · Ctrl+K), then the line goes in like keys.
    queue = queue.then(async () => {
      if (line) replaceLine('')
      shell.cancel()
      await handleInput(cmd)
      await handleInput('\r')
    })
    await queue
  }

  // Type the script as a person would, one key at a time, through the same input path.
  if (props.script?.length) {
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
    for (const cmd of props.script) {
      await pause(350)
      for (const ch of cmd) {
        queue = queue.then(() => handleInput(ch))
        await queue
        await pause(18)
      }
      queue = queue.then(() => handleInput('\r'))
      await queue
    }
    emit('scriptDone')
  }
})

watch(
  () => props.active,
  async (active) => {
    if (!active) return
    await nextTick()
    refit()
    // After the click that brought the window forward has finished moving focus.
    setTimeout(() => term?.focus())
  },
)

/** Type a command at the prompt and run it, as if keyed in (resolves once it has finished). */
async function type(cmd: string) {
  await typeIn?.(cmd)
}
defineExpose({ type })

onBeforeUnmount(() => {
  typeIn = null
  observer?.disconnect()
  term?.dispose()
})
</script>

<template>
  <div class="frame" @mouseup="onMouseUp">
    <div ref="host" class="terminal" />
    <div v-if="conflict" :key="conflict" class="conflict" aria-hidden="true">
      <span>&lt;&lt;&lt;&lt;&lt;&lt;&lt; CONFLICT &gt;&gt;&gt;&gt;&gt;&gt;&gt;</span>
    </div>
  </div>
</template>

<style scoped>
.frame {
  position: relative;
  height: 100%;
  padding: 14px 6px 8px 16px;
  background: var(--term-bg);
  overflow: hidden;
}
.terminal {
  height: 100%;
}
/* A merge conflict: the markers flash once over the terminal (the game's own name). */
.conflict {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  border: 3px solid #f2c14e;
  animation: conflict-flash 1.2s ease-out forwards;
}
.conflict span {
  padding: 6px 14px;
  border-radius: 6px;
  background: #f2c14e;
  color: #111418;
  font-family: var(--mono, monospace);
  font-weight: 800;
  letter-spacing: 0.04em;
}
@keyframes conflict-flash {
  0% {
    opacity: 0;
  }
  12%,
  60% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
</style>
