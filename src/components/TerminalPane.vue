<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { gameReady, saveInfo } from '../game/save'
import { createShell } from '../terminal/shell'
import { charWidth, color, plainText, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { mainWorkspace } from '../game/workspaces'

const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const host = ref<HTMLDivElement>()

let term: Terminal | null = null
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

  const io: TermIO = { write: (s) => t.write(s), clear: () => t.clear() }
  const shell = createShell(io, ws)

  if (ws.practice) {
    println(io, color.dim('연습용 PC — 여기서 한 일은 본 업무에 영향을 주지 않아요.'))
    println(io, `${color.bold('help')} 로 명령어를 볼 수 있어요.`)
  } else {
    println(io, color.dim('Dativus OS 1.0 — 사내 개발 PC'))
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
  let currentPrompt = ''
  const history: string[] = []
  let historyIndex = 0

  async function showPrompt() {
    currentPrompt = await shell.prompt()
    t.write(currentPrompt)
  }

  /** The row (counted from the prompt's first row) the cursor sits on after prompt + text, as xterm wraps it. */
  function cursorRow(text: string) {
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
    return row
  }

  /** Redraw the input line, also when it has wrapped onto more than one row. */
  function replaceLine(next: string) {
    const up = cursorRow(plainText(currentPrompt) + line)
    t.write((up > 0 ? `\x1b[${up}A` : '') + '\r\x1b[J' + currentPrompt + next)
    line = next
  }

  async function submit() {
    t.write('\r\n')
    const cmd = line
    line = ''
    if (cmd.trim()) {
      history.push(cmd)
      try {
        await shell.run(cmd)
      } catch (e) {
        println(io, color.red(String(e)))
      }
    }
    historyIndex = history.length
    await showPrompt()
  }

  async function tabComplete() {
    const { insert, options } = await shell.complete(line)
    if (insert) {
      line += insert
      t.write(insert)
    } else if (options.length) {
      t.write('\r\n' + options.join('  ') + '\r\n' + currentPrompt + line)
    }
  }

  // Handle keystrokes strictly in order, even while a command is still running.
  let queue: Promise<void> = Promise.resolve()
  t.onData((data) => {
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
      case '\x03':
        t.write('^C\r\n')
        line = ''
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

    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        await submit()
      } else if (ch === '\x7f' || ch === '\b') {
        const chars = [...line]
        if (chars.pop()) replaceLine(chars.join(''))
      } else if (ch >= ' ') {
        line += ch
        t.write(ch)
      }
    }
  }

  await showPrompt()
  if (props.active) t.focus()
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

onBeforeUnmount(() => {
  observer?.disconnect()
  term?.dispose()
})
</script>

<template>
  <div class="frame" @mouseup="term?.focus()">
    <div ref="host" class="terminal" />
  </div>
</template>

<style scoped>
.frame {
  height: 100%;
  padding: 14px 6px 8px 16px;
  background: var(--term-bg);
  overflow: hidden;
}
.terminal {
  height: 100%;
}
</style>
