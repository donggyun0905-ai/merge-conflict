import { charWidth } from './io'

/**
 * A small vim (docs/GAPS_PLAN.md G-7a) for the terminal: normal, insert and command-line modes with
 * the keys a first week on a server needs. It is a pure state machine: `key()` takes what xterm sent
 * and `render()` draws the whole screen, so the terminal only passes keys through and tests can drive
 * it without a terminal. Saving goes through `save`, which the shell gives (the disk it is on).
 *
 * Normal: h j k l (and arrows) · 0 $ · gg G · w b · x · dd · yy · p P · u · i a A I o O · / n N · :
 * Command: :w · :q · :wq · :x · :q! · :w! · :<숫자> · :set nu
 */

export type VimMode = 'normal' | 'insert' | 'command' | 'search'

export interface VimOptions {
  path: string
  /** null: a new file. */
  text: string | null
  rows: number
  cols: number
  /** Write the file; resolves with an error message, or null when saved. */
  save(text: string): Promise<string | null>
}

export interface VimResult {
  /** The editor closed; the terminal should leave the screen. */
  done: boolean
}

interface Snapshot {
  lines: string[]
  row: number
  col: number
}

const chars = (s: string) => [...s]
const ESC = String.fromCharCode(27)
/** An arrow or other key that xterm sends as an escape sequence. */
const ESCAPE_KEY = new RegExp(`^${ESC}\\[[0-9;]*[A-Za-z~]|^${ESC}O[A-Za-z]`)
/** Color codes, to measure what a line shows. */
const COLOR = new RegExp(`${ESC}\\[[0-9;]*m`, 'g')
const width = (s: string) => chars(s).reduce((n, ch) => n + charWidth(ch), 0)

export class Vim {
  lines: string[]
  row = 0
  col = 0
  mode: VimMode = 'normal'
  /** The command line being typed (after `:` or `/`). */
  input = ''
  /** The message at the bottom (written, errors). */
  message = ''
  modified = false
  numbers = false
  /** What yy / dd took (whole lines). */
  register: string[] = []
  lastSearch = ''
  private top = 0
  private pending = ''
  private undo: Snapshot[] = []
  private readonly opts: VimOptions

  constructor(opts: VimOptions) {
    this.opts = opts
    this.lines = opts.text === null ? [''] : opts.text.replace(/\n$/, '').split('\n')
    const name = opts.path.split('/').pop()
    this.message = opts.text === null ? `"${name}" [새 파일]` : `"${name}" ${this.lines.length}L, ${opts.text.length}B`
  }

  get text() {
    return this.lines.join('\n') + '\n'
  }

  resize(rows: number, cols: number) {
    this.opts.rows = rows
    this.opts.cols = cols
  }

  private get height() {
    return Math.max(1, this.opts.rows - 1)
  }
  private line(r = this.row) {
    return chars(this.lines[r] ?? '')
  }
  private clampCol(insert = this.mode === 'insert') {
    const n = this.line().length
    this.col = Math.max(0, Math.min(this.col, insert ? n : Math.max(0, n - 1)))
  }
  private snapshot() {
    this.undo.push({ lines: [...this.lines], row: this.row, col: this.col })
    if (this.undo.length > 100) this.undo.shift()
  }
  private changed() {
    this.modified = true
  }

  /** One chunk of keys from the terminal (pasted text arrives as many keys at once). */
  async key(data: string): Promise<VimResult> {
    // Arrow keys and other escape sequences are whole keys; a lone ESC is Esc.
    const keys: string[] = []
    for (let i = 0; i < data.length;) {
      const m = ESCAPE_KEY.exec(data.slice(i))
      if (m) {
        keys.push(m[0])
        i += m[0].length
        continue
      }
      const ch = String.fromCodePoint(data.codePointAt(i)!)
      keys.push(ch)
      i += ch.length
    }
    for (const k of keys) if ((await this.one(k)).done) return { done: true }
    return { done: false }
  }

  private move(k: string): boolean {
    switch (k) {
      case 'h':
      case '\x1b[D':
        this.col--
        break
      case 'l':
      case '\x1b[C':
        this.col++
        break
      case 'k':
      case '\x1b[A':
        this.row = Math.max(0, this.row - 1)
        break
      case 'j':
      case '\x1b[B':
        this.row = Math.min(this.lines.length - 1, this.row + 1)
        break
      case '0':
      case '\x1b[H':
        this.col = 0
        break
      case '$':
      case '\x1b[F':
        this.col = this.line().length
        break
      case 'G':
        this.row = this.lines.length - 1
        this.col = 0
        break
      case 'w': {
        const s = this.line()
        let i = this.col
        while (i < s.length && s[i] !== ' ') i++
        while (i < s.length && s[i] === ' ') i++
        if (i >= s.length && this.row < this.lines.length - 1) {
          this.row++
          this.col = 0
        } else this.col = i
        break
      }
      case 'b': {
        const s = this.line()
        let i = this.col
        while (i > 0 && s[i - 1] === ' ') i--
        while (i > 0 && s[i - 1] !== ' ') i--
        this.col = i
        break
      }
      default:
        return false
    }
    this.clampCol()
    return true
  }

  private async one(k: string): Promise<VimResult> {
    if (this.mode === 'insert') return this.insertKey(k)
    if (this.mode === 'command' || this.mode === 'search') return this.lineKey(k)
    return this.normalKey(k)
  }

  private insertKey(k: string): VimResult {
    if (k === '\x1b') {
      this.mode = 'normal'
      this.col--
      this.clampCol(false)
      this.message = ''
      return { done: false }
    }
    if (k.startsWith('\x1b')) {
      this.move(k)
      this.clampCol(true)
      return { done: false }
    }
    const s = this.line()
    if (k === '\r' || k === '\n') {
      this.lines[this.row] = s.slice(0, this.col).join('')
      this.lines.splice(this.row + 1, 0, s.slice(this.col).join(''))
      this.row++
      this.col = 0
    } else if (k === '\x7f' || k === '\b') {
      if (this.col > 0) {
        s.splice(this.col - 1, 1)
        this.lines[this.row] = s.join('')
        this.col--
      } else if (this.row > 0) {
        const prev = this.line(this.row - 1)
        this.lines[this.row - 1] = prev.join('') + s.join('')
        this.lines.splice(this.row, 1)
        this.row--
        this.col = prev.length
      }
    } else if (k === '\t') {
      s.splice(this.col, 0, ' ', ' ', ' ', ' ')
      this.lines[this.row] = s.join('')
      this.col += 4
    } else if (k >= ' ') {
      s.splice(this.col, 0, k)
      this.lines[this.row] = s.join('')
      this.col++
    } else return { done: false }
    this.changed()
    return { done: false }
  }

  private enterInsert(where: 'i' | 'a' | 'A' | 'I' | 'o' | 'O') {
    this.snapshot()
    this.mode = 'insert'
    this.message = '-- 입력 (INSERT) --'
    if (where === 'a') this.col = Math.min(this.col + 1, this.line().length)
    if (where === 'A') this.col = this.line().length
    if (where === 'I') this.col = 0
    if (where === 'o' || where === 'O') {
      const at = where === 'o' ? this.row + 1 : this.row
      this.lines.splice(at, 0, '')
      this.row = at
      this.col = 0
      this.changed()
    }
  }

  private normalKey(k: string): VimResult {
    const two = this.pending + k
    this.pending = ''
    if (two === 'dd') {
      this.snapshot()
      this.register = [this.lines[this.row]!]
      this.lines.splice(this.row, 1)
      if (!this.lines.length) this.lines = ['']
      this.row = Math.min(this.row, this.lines.length - 1)
      this.col = 0
      this.changed()
      return { done: false }
    }
    if (two === 'yy') {
      this.register = [this.lines[this.row]!]
      this.message = '1줄 복사했어요 (p 로 붙이기)'
      return { done: false }
    }
    if (two === 'gg') {
      this.row = 0
      this.col = 0
      return { done: false }
    }
    if (k === 'd' || k === 'y' || k === 'g') {
      this.pending = k
      return { done: false }
    }
    if (this.move(k)) return { done: false }
    switch (k) {
      case 'i':
      case 'a':
      case 'A':
      case 'I':
      case 'o':
      case 'O':
        this.enterInsert(k)
        break
      case 'x': {
        const s = this.line()
        if (!s.length) break
        this.snapshot()
        s.splice(this.col, 1)
        this.lines[this.row] = s.join('')
        this.clampCol()
        this.changed()
        break
      }
      case 'p':
      case 'P':
        if (!this.register.length) break
        this.snapshot()
        this.lines.splice(k === 'p' ? this.row + 1 : this.row, 0, ...this.register)
        if (k === 'p') this.row++
        this.col = 0
        this.changed()
        break
      case 'u': {
        const s = this.undo.pop()
        if (!s) {
          this.message = '이미 가장 오래된 변경이에요'
          break
        }
        this.lines = s.lines
        this.row = s.row
        this.col = s.col
        this.clampCol()
        this.message = '1 변경 되돌림'
        break
      }
      case ':':
      case '/':
        this.mode = k === ':' ? 'command' : 'search'
        this.input = ''
        break
      case 'n':
      case 'N':
        this.find(this.lastSearch, k === 'n' ? 1 : -1)
        break
      case '\x1b':
        this.message = ''
        break
    }
    return { done: false }
  }

  /** The next (or previous) place `word` is, from the cursor on, round the end of the file. */
  private find(word: string, dir: 1 | -1) {
    if (!word) return
    const n = this.lines.length
    for (let step = 0; step <= n; step++) {
      const r = (((this.row + dir * step) % n) + n) % n
      const s = this.lines[r]!
      const prefix = (cp: number) => chars(s).slice(0, cp).join('').length
      let at: number
      if (dir === 1) at = s.indexOf(word, step === 0 ? prefix(this.col + 1) : 0)
      else if (step === 0) at = this.col > 0 ? s.lastIndexOf(word, prefix(this.col - 1)) : -1
      else at = s.lastIndexOf(word)
      if (at >= 0) {
        this.row = r
        this.col = chars(s.slice(0, at)).length
        this.message = `/${word}`
        return
      }
    }
    this.message = `E486: 찾는 글자가 없어요: ${word}`
  }

  private async lineKey(k: string): Promise<VimResult> {
    if (k === '\x1b') {
      this.mode = 'normal'
      this.input = ''
      return { done: false }
    }
    if (k === '\x7f' || k === '\b') {
      if (!this.input) this.mode = 'normal'
      else this.input = chars(this.input).slice(0, -1).join('')
      return { done: false }
    }
    if (k !== '\r' && k !== '\n') {
      if (k >= ' ' && !k.startsWith('\x1b')) this.input += k
      return { done: false }
    }
    const typed = this.input.trim()
    const kind = this.mode
    this.mode = 'normal'
    this.input = ''
    if (kind === 'search') {
      this.lastSearch = typed || this.lastSearch
      this.find(this.lastSearch, 1)
      return { done: false }
    }
    return this.command(typed)
  }

  private async write(): Promise<boolean> {
    const err = await this.opts.save(this.text)
    if (err) {
      this.message = err
      return false
    }
    this.modified = false
    this.message = `"${this.opts.path.split('/').pop()}" ${this.lines.length}L, ${this.text.length}B 저장됨`
    return true
  }

  private async command(c: string): Promise<VimResult> {
    if (/^\d+$/.test(c)) {
      this.row = Math.max(0, Math.min(this.lines.length - 1, Number(c) - 1))
      this.col = 0
      return { done: false }
    }
    switch (c) {
      case 'w':
      case 'w!':
        await this.write()
        return { done: false }
      case 'wq':
      case 'x':
      case 'wq!':
        return { done: await this.write() }
      case 'q':
        if (this.modified) {
          this.message = 'E37: 저장하지 않은 변경이 있어요 (:wq 저장하고 나가기, :q! 버리고 나가기)'
          return { done: false }
        }
        return { done: true }
      case 'q!':
        return { done: true }
      case 'set nu':
      case 'set number':
        this.numbers = true
        return { done: false }
      case 'set nonu':
      case 'set nonumber':
        this.numbers = false
        return { done: false }
      case '':
        return { done: false }
    }
    this.message = `E492: 모르는 명령이에요: ${c}`
    return { done: false }
  }

  /** The whole screen, as escape codes for xterm (the alternate screen is the terminal's job). */
  render(): string {
    const h = this.height
    if (this.row < this.top) this.top = this.row
    if (this.row >= this.top + h) this.top = this.row - h + 1
    const gutter = this.numbers ? String(this.lines.length).length + 1 : 0
    const out: string[] = ['\x1b[H\x1b[2J']
    for (let i = 0; i < h; i++) {
      const r = this.top + i
      const text = this.lines[r]
      let row =
        text === undefined
          ? '\x1b[34m~\x1b[0m'
          : (this.numbers ? `\x1b[33m${String(r + 1).padStart(gutter - 1)} \x1b[0m` : '') + this.fit(text, gutter)
      if (i < h - 1) row += '\r\n'
      out.push(row)
    }
    const bottom =
      this.mode === 'command'
        ? `:${this.input}`
        : this.mode === 'search'
          ? `/${this.input}`
          : this.mode === 'insert'
            ? '\x1b[1m-- 입력 (INSERT) --\x1b[0m'
            : this.message
    const where = `${this.row + 1},${this.col + 1}`
    const room = this.opts.cols - width(bottom.replace(COLOR, '')) - where.length - 1
    out.push(`\r\n${bottom}${room > 0 ? ' '.repeat(room) : ' '}${where}`)
    // Put the cursor where it belongs.
    if (this.mode === 'command' || this.mode === 'search') {
      out.push(`\x1b[${this.opts.rows};${width(this.input) + 2}H`)
    } else {
      const before = chars(this.lines[this.row] ?? '')
        .slice(0, this.col)
        .join('')
      out.push(`\x1b[${this.row - this.top + 1};${gutter + width(before) + 1}H`)
    }
    return out.join('')
  }

  /** A line cut to the screen width (wide letters count two). */
  private fit(text: string, gutter: number) {
    let w = 0
    let out = ''
    for (const ch of text) {
      const cw = charWidth(ch)
      if (w + cw > this.opts.cols - gutter) break
      out += ch
      w += cw
    }
    return out
  }
}
