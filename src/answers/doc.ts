/**
 * A small document model for the walkthrough (답지): built once, written out as Markdown and as a
 * self-contained HTML page (no script: /admin serves it under a CSP that runs none). Inline text
 * knows `code` and **bold** only.
 */
export type Block =
  | { h: 1 | 2 | 3; text: string; id?: string }
  | { p: string }
  | { quote: string }
  | { code: string; lang: string }
  | { list: Item[]; ordered?: boolean }
  | { table: string[][] }
  | { details: string; blocks: Block[] }

/** A list item: a line of text, then any blocks under it (code, a nested list). */
export type Item = string | { text: string; blocks: Block[] }

const itemText = (i: Item) => (typeof i === 'string' ? i : i.text)
const itemBlocks = (i: Item) => (typeof i === 'string' ? [] : i.blocks)

/** The anchor GitHub gives a heading (lower case, spaces → -, most punctuation dropped). */
export function anchor(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

const fence = (code: string) => {
  let f = '```'
  while (code.includes(f)) f += '`'
  return f
}

function mdBlocks(blocks: Block[], indent = ''): string[] {
  const out: string[] = []
  const push = (lines: string) => {
    out.push(...lines.split('\n').map((l) => (l ? indent + l : '')), '')
  }
  for (const b of blocks) {
    if ('h' in b) push(`${'#'.repeat(b.h)} ${b.text}`)
    else if ('p' in b) push(b.p)
    else if ('quote' in b)
      push(
        b.quote
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n'),
      )
    else if ('code' in b) {
      const f = fence(b.code)
      push(`${f}${b.lang}\n${b.code.replace(/\n+$/, '')}\n${f}`)
    } else if ('list' in b) {
      b.list.forEach((it, n) => {
        const mark = b.ordered ? `${n + 1}. ` : '- '
        const pad = ' '.repeat(mark.length)
        const [first, ...rest] = itemText(it).split('\n')
        out.push(indent + mark + first, ...rest.map((l) => indent + pad + l))
        const under = itemBlocks(it)
        if (under.length) {
          out.push('')
          out.push(...mdBlocks(under, indent + pad))
        }
      })
      out.push('')
    } else if ('table' in b) {
      const [head, ...rows] = b.table
      const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
      const line = (r: string[]) => `| ${r.map(cell).join(' | ')} |`
      push([line(head!), `|${head!.map(() => '---').join('|')}|`, ...rows.map(line)].join('\n'))
    } else {
      push(`<details><summary>${b.details}</summary>`)
      out.push(...mdBlocks(b.blocks, indent))
      push('</details>')
    }
  }
  return out
}

export function toMarkdown(blocks: Block[]): string {
  return (
    mdBlocks(blocks)
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** `code`, **bold** and [text](#anchor) links, everything else escaped. */
export function inline(s: string): string {
  const codes: string[] = []
  // Code is set aside first, so that **bold** may hold some and nothing inside it is read as a mark.
  const text = s.replace(/`([^`]+)`/g, (_, code: string) => `\u0000${codes.push(code) - 1}\u0000`)
  return (
    esc(text)
      // Three in a row (a masked name) is no mark.
      .replace(/(?<!\*)\*\*(?!\*)(.+?)(?<!\*)\*\*(?!\*)/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\((#[^)\s]+)\)/g, '<a href="$2">$1</a>')
      // eslint-disable-next-line no-control-regex
      .replace(/\u0000(\d+)\u0000/g, (_, n: string) => `<code>${esc(codes[Number(n)]!)}</code>`)
  )
}

/** Short tags (`<b>`, no `</li>`): /admin takes a page up to ADMIN_LIMITS.docBytes. */
function htmlBlocks(blocks: Block[]): string {
  return blocks
    .map((b) => {
      if ('h' in b) return `<h${b.h} id="${esc(b.id ?? anchor(b.text))}">${inline(b.text)}</h${b.h}>`
      if ('p' in b) return `<p>${inline(b.p).replace(/\n/g, '<br>')}</p>`
      if ('quote' in b) return `<blockquote>${inline(b.quote).replace(/\n/g, '<br>')}</blockquote>`
      if ('code' in b) return `<pre>${esc(b.code.replace(/\n+$/, ''))}</pre>`
      if ('list' in b) {
        const tag = b.ordered ? 'ol' : 'ul'
        const items = b.list.map((it) => `<li>${inline(itemText(it))}${htmlBlocks(itemBlocks(it))}`)
        return `<${tag}>\n${items.join('\n')}\n</${tag}>`
      }
      if ('table' in b) {
        const [head, ...rows] = b.table
        const tr = (r: string[], t: string) => `<tr>${r.map((c) => `<${t}>${inline(c)}</${t}>`).join('')}</tr>`
        return `<table>${tr(head!, 'th')}${rows.map((r) => tr(r, 'td')).join('')}</table>`
      }
      return `<details><summary>${inline(b.details)}</summary>\n${htmlBlocks(b.blocks)}\n</details>`
    })
    .join('\n')
}

const STYLE = `:root{--sky:#e3f2fd;--sky2:#9fd3f5;--ink:#0b0b0b;--sub:#555}
*{box-sizing:border-box}body{margin:0;background:#f3f9ff;color:var(--ink);font:15px/1.7 system-ui,"Malgun Gothic",sans-serif}
main{max-width:920px;margin:0 auto;padding:32px 16px 80px}
h1{font-size:28px;border-bottom:4px solid var(--ink);padding-bottom:8px}
h2{font-size:22px;margin-top:48px;padding:6px 12px;background:var(--ink);color:#fff;border-radius:6px}
h3{font-size:17px;margin-top:36px;padding-left:10px;border-left:5px solid var(--sky2)}
a{color:#0a6fb5}code{background:var(--sky);padding:1px 5px;border-radius:4px;font-size:13.5px}
pre{line-height:1.5;background:#0b0b0b;color:#e8f4fd;padding:12px 14px;border-radius:8px;overflow-x:auto}
table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid var(--sky2);padding:6px 8px;text-align:left;vertical-align:top}th{background:var(--sky)}
blockquote{margin:0;padding:8px 14px;background:#fff;border-left:4px solid var(--sky2);color:var(--sub)}
details{background:#fff;border:1px solid var(--sky2);border-radius:6px;padding:6px 12px;margin:8px 0}summary{cursor:pointer;font-weight:600}`

export function toHtml(title: string, blocks: Block[]): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>
${STYLE}
</style></head><body><main>${htmlBlocks(blocks)}
</main></body></html>
`
}
