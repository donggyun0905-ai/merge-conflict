/**
 * The markdown the notes app understands, parsed into plain data that Vue renders (no HTML strings,
 * so nothing a note says can run as code). Obsidian-flavoured: [[링크]], #태그, - [ ] checklists.
 *
 * Blocks: # headings (1–3), paragraphs, - / 1. lists, - [ ] / - [x] checklists, ``` code fences,
 * | tables |, > quotes, --- rules.
 * Inline: **bold**, *italic*, `code`, [[note]], [[업무:id]] (a link into the game), [text](https://…),
 * #tag.
 */

export type Inline =
  | { t: 'text'; text: string }
  | { t: 'b'; text: string }
  | { t: 'i'; text: string }
  | { t: 'code'; text: string }
  /** A link to another note (by title); `label` from [[title|label]]. */
  | { t: 'wiki'; target: string; label: string }
  /** A link to something in the game, e.g. [[업무:first-commit]]. */
  | { t: 'game'; kind: GameLinkKind; id: string; label: string }
  | { t: 'url'; href: string; text: string }
  | { t: 'tag'; tag: string }

export type GameLinkKind = '업무' | '장애' | '문제'
const GAME_KINDS: GameLinkKind[] = ['업무', '장애', '문제']

export type Block = (
  | { t: 'h'; level: 1 | 2 | 3; inl: Inline[] }
  | { t: 'p'; inl: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][] }
  /** `line`: the line in the note's text, so ticking a box can change it. */
  | { t: 'todo'; items: { done: boolean; inl: Inline[]; line: number }[] }
  | { t: 'code'; lang: string; text: string }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'quote'; inl: Inline[] }
  | { t: 'hr' }
) & { from?: number }

const INLINE =
  /(\*\*([^*]+)\*\*)|(\*([^*\s][^*]*)\*)|(`([^`]+)`)|(\[\[([^\]|]+)(?:\|([^\]]+))?\]\])|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|((?:^|(?<=\s))#([\p{L}\p{N}_/-]+))/gu

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let at = 0
  const push = (x: Inline) => {
    const last = out[out.length - 1]
    if (x.t === 'text' && last?.t === 'text') last.text += x.text
    else out.push(x)
  }
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > at) push({ t: 'text', text: text.slice(at, m.index) })
    at = m.index! + m[0].length
    if (m[1]) push({ t: 'b', text: m[2]! })
    else if (m[3]) push({ t: 'i', text: m[4]! })
    else if (m[5]) push({ t: 'code', text: m[6]! })
    else if (m[7]) {
      const target = m[8]!.trim()
      const label = (m[9] ?? '').trim()
      const game = /^(업무|장애|문제):(.+)$/.exec(target)
      if (game && GAME_KINDS.includes(game[1] as GameLinkKind))
        push({ t: 'game', kind: game[1] as GameLinkKind, id: game[2]!.trim(), label: label || game[2]!.trim() })
      else push({ t: 'wiki', target, label: label || target })
    } else if (m[10]) push({ t: 'url', text: m[11]!, href: m[12]! })
    else if (m[13]) push({ t: 'tag', tag: m[14]! })
  }
  if (at < text.length) push({ t: 'text', text: text.slice(at) })
  return out
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => parseInline(c.trim()))

const TODO = /^\s*[-*] \[( |x|X)\] (.*)$/
const UL = /^\s*[-*] (.*)$/
const OL = /^\s*\d+[.)] (.*)$/

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  let start = 0
  // Each block remembers the line it starts on (\`from\`), so a preview can follow the writing.
  const add = (b: Block) => blocks.push({ ...b, from: start })
  while (i < lines.length) {
    const line = lines[i]!
    if (!line.trim()) {
      i++
      continue
    }
    start = i
    const fence = /^```\s*([\w+-]*)\s*$/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !/^```\s*$/.test(lines[i]!)) body.push(lines[i++]!)
      i++ // the closing fence (or the end)
      add({ t: 'code', lang: fence[1] ?? '', text: body.join('\n') })
      continue
    }
    const h = /^(#{1,3}) (.*)$/.exec(line)
    if (h) {
      add({ t: 'h', level: h[1]!.length as 1 | 2 | 3, inl: parseInline(h[2]!.trim()) })
      i++
      continue
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      add({ t: 'hr' })
      i++
      continue
    }
    if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line)
      const rows: Inline[][][] = []
      i += 2
      while (i < lines.length && lines[i]!.trim().startsWith('|')) rows.push(cells(lines[i++]!))
      add({ t: 'table', head, rows })
      continue
    }
    if (line.startsWith('>')) {
      const body: string[] = []
      while (i < lines.length && lines[i]!.startsWith('>')) body.push(lines[i++]!.replace(/^>\s?/, ''))
      add({ t: 'quote', inl: parseInline(body.join(' ')) })
      continue
    }
    if (TODO.test(line)) {
      const items: { done: boolean; inl: Inline[]; line: number }[] = []
      while (i < lines.length && TODO.test(lines[i]!)) {
        const m = TODO.exec(lines[i]!)!
        items.push({ done: m[1] !== ' ', inl: parseInline(m[2]!), line: i })
        i++
      }
      add({ t: 'todo', items })
      continue
    }
    if (UL.test(line) || OL.test(line)) {
      const ordered = !UL.test(line)
      const re = ordered ? OL : UL
      const items: Inline[][] = []
      while (i < lines.length && re.test(lines[i]!) && !TODO.test(lines[i]!))
        items.push(parseInline(re.exec(lines[i++]!)![1]!))
      add(ordered ? { t: 'ol', items } : { t: 'ul', items })
      continue
    }
    const para: string[] = []
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !/^(#{1,3} |```|>|\s*[-*] |\s*\d+[.)] |\s*\|)/.test(lines[i]!) &&
      !/^\s*(-{3,}|\*{3,})\s*$/.test(lines[i]!)
    )
      para.push(lines[i++]!.trim())
    if (!para.length) {
      // A line no rule took (e.g. a lone "|"): keep it as text.
      para.push(lines[i++]!.trim())
    }
    add({ t: 'p', inl: parseInline(para.join(' ')) })
  }
  return blocks
}

/** Tick or untick the checklist item on `line` of `src`. */
export function toggleTodo(src: string, line: number): string {
  const lines = src.split('\n')
  const m = TODO.exec(lines[line] ?? '')
  if (!m) return src
  lines[line] = lines[line]!.replace(/\[( |x|X)\]/, m[1] === ' ' ? '[x]' : '[ ]')
  return lines.join('\n')
}

/** Every #tag in a note (lower-cased, in order of first use). */
export function tagsOf(src: string): string[] {
  const seen = new Set<string>()
  for (const b of parseMarkdown(src))
    for (const inl of inlinesOf(b)) if (inl.t === 'tag') seen.add(inl.tag.toLowerCase())
  return [...seen]
}

/** Titles of the notes a note links to with [[…]]. */
export function linksOf(src: string): string[] {
  const seen = new Set<string>()
  for (const b of parseMarkdown(src)) for (const inl of inlinesOf(b)) if (inl.t === 'wiki') seen.add(inl.target)
  return [...seen]
}

function inlinesOf(b: Block): Inline[] {
  switch (b.t) {
    case 'h':
    case 'p':
    case 'quote':
      return b.inl
    case 'ul':
    case 'ol':
      return b.items.flat()
    case 'todo':
      return b.items.flatMap((x) => x.inl)
    case 'table':
      return [...b.head.flat(), ...b.rows.flat(2)]
    default:
      return []
  }
}
