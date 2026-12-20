/**
 * Colours inside code (inline `code` and code blocks): the parts a reader replaces with their own
 * value are "var" (blue), comments are "comment" (grey), the rest is plain. A part to replace is a
 * `<이름>`, a `…`, a shell `$VAR` / `${VAR}`, or a bare Korean word outside quotes
 * in inline code (`echo 해시 > cause.txt`, `gh run view 번호`). Korean inside quotes is text to type.
 */
export type CodePartKind = 'plain' | 'var' | 'comment' | 'string' | 'keyword'
export interface CodePart {
  t: string
  kind: CodePartKind
}

/**
 * `<…>` not glued to a word (so Java generics like List<Arrival> stay plain), `…`, a shell variable
 * in capitals ($HOME, ${USER}: $exists · $labels are MongoDB and Prometheus words), a Korean word.
 */
const HOLE = /(?<![\w<])<[^<>\s=][^<>\n]*>|…|\$\{[A-Z_][A-Z0-9_]*\}|\$[A-Z_][A-Z0-9_]*\b|[가-힣][가-힣\w]*/g

function push(out: CodePart[], t: string, kind: CodePartKind) {
  if (!t) return
  const last = out.at(-1)
  if (last && last.kind === kind) last.t += t
  else out.push({ t, kind })
}

/** Where a comment starts on a line: `#` · `--` · `//` at the start, or after two spaces. Not inside quotes. */
function commentAt(line: string): number {
  let quote: string | null = null
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    if (quote) {
      if (c === quote) quote = null
      continue
    }
    if (c === "'" || c === '"') {
      quote = c
      continue
    }
    const lead = line.slice(0, i)
    const starts = !lead.trim() || /\s{2,}$/.test(lead)
    if (!starts) continue
    if (c === '#' && line[i + 1] !== '!') return i
    if ((c === '-' && line[i + 1] === '-' && line[i + 2] === ' ') || (c === '/' && line[i + 1] === '/')) return i
  }
  return -1
}

/** Holes outside quotes; inside quotes only `<…>` and `…` count (Korean there is literal text). */
function holes(out: CodePart[], text: string, korean: boolean, inline: boolean) {
  const re = /'[^'\n]*'|"[^"\n]*"/g
  let at = 0
  for (const m of text.matchAll(re)) {
    marks(out, text.slice(at, m.index), korean, inline)
    marks(out, m[0], false, inline, true)
    at = m.index + m[0].length
  }
  marks(out, text.slice(at), korean, inline)
}

/** Words drawn bold in code blocks: Python, SQL (in capitals) and Java keywords. */
const KEYWORDS = new Set(
  (
    'def class return import from as with if elif else for in while try except finally raise lambda None True False and or not yield pass ' +
    'SELECT FROM WHERE IN LIKE BETWEEN EXISTS GROUP BY ORDER HAVING JOIN LEFT RIGHT INNER ON INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE VIEW ALTER DROP WITH AS AND OR NOT NULL IS LIMIT UNION ALL DISTINCT CASE WHEN THEN ELSE END BEGIN COMMIT ROLLBACK COPY TO EXPLAIN INDEX PRIMARY KEY REFERENCES DESC ASC OVER PARTITION ' +
    'public private protected static final void new this'
  ).split(' '),
)

function plain(out: CodePart[], text: string, inline: boolean, quoted: boolean) {
  if (quoted && !inline) return push(out, text, 'string')
  if (inline) return push(out, text, 'plain')
  let at = 0
  for (const m of text.matchAll(/[A-Za-z_]\w*/g)) {
    if (!KEYWORDS.has(m[0])) continue
    // `ls -a` · `cut -d,` · `x.from`: flags and attributes are not keywords.
    const before = text[m.index - 1]
    if (before === '-' || before === '.') continue
    push(out, text.slice(at, m.index), 'plain')
    push(out, m[0], 'keyword')
    at = m.index + m[0].length
  }
  push(out, text.slice(at), 'plain')
}

function marks(out: CodePart[], text: string, korean: boolean, inline: boolean, quoted = false) {
  let at = 0
  for (const m of text.matchAll(HOLE)) {
    const hit = m[0]
    if (!korean && /^[가-힣]/.test(hit)) continue
    // In a code block only a Korean <이름> is a blank: <module> in a traceback is output.
    if (!inline && hit.startsWith('<') && !/[가-힣]/.test(hit)) continue
    plain(out, text.slice(at, m.index), inline, quoted)
    push(out, hit, 'var')
    at = m.index + hit.length
  }
  plain(out, text.slice(at), inline, quoted)
}

/**
 * `inline`: a short `code` span in prose, where a bare Korean word stands for a value. In a code
 * block Korean outside quotes is usually content (a Markdown template, printed output), so only
 * `<…>`, `…` and $VAR count there.
 */
export function codeParts(code: string, inline = false): CodePart[] {
  const out: CodePart[] = []
  // Korean words stand for values in a command (`cd 폴더`, `echo 글 > 파일`), not in a span that is
  // all Korean (a tab name: `탐색`) or that is a sentence (a commit message: `fix: 버스 캐시 단축`).
  const words = code.match(/[가-힣][가-힣\w]*/g)?.length ?? 0
  const korean = inline && /[A-Za-z~/\\]/.test(code) && words <= 2
  const lines = code.split('\n')
  lines.forEach((line, i) => {
    const c = commentAt(line)
    if (c < 0) holes(out, line, korean, inline)
    else {
      holes(out, line.slice(0, c), korean, inline)
      push(out, line.slice(c), 'comment')
    }
    if (i < lines.length - 1) push(out, '\n', 'plain')
  })
  return out
}
