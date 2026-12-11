/**
 * The small Mermaid the 문서 작업실 draws: flowcharts (흐름도 · 구조도) and sequence diagrams, the text
 * format GitHub · Notion · Confluence render as pictures. Parsing gives errors the way mermaid-cli
 * does (`Parse error on line N`); `layoutDiagram` places the boxes and `toSvg` writes the picture that
 * `mmdc -o x.svg` saves. Pure: no DOM, so tests and the terminal use the same code as the app.
 *
 * Flowchart: `flowchart TD|TB|LR|BT|RL` (or `graph`), nodes `A[글]` `A(글)` `A([글])` `A((글))`
 * `A{글}` `A[(글)]`, links `-->` `---` `-.->` `==>` with `-->|라벨|` or `-- 라벨 -->`, chains
 * `A --> B --> C`, `A & B --> C`, `subgraph id [제목]` … `end`, `%%` comments.
 * Sequence: `participant A as 이름` / `actor`, `A->>B: 글` `A-->>B: 글` `A->B` `A-->B` `A-)B` `A-xB`,
 * `Note over|left of|right of A[,B]: 글`, `loop|alt|opt|par 글` … `else 글` … `end`, `autonumber`.
 */

export type Shape = 'rect' | 'round' | 'stadium' | 'circle' | 'diamond' | 'db'
export type Direction = 'TD' | 'LR' | 'BT' | 'RL'

export interface FlowNode {
  id: string
  label: string
  shape: Shape
  /** The subgraph it sits in (innermost), if any. */
  group: string | null
}
export interface FlowEdge {
  from: string
  to: string
  label: string
  style: 'solid' | 'dotted' | 'thick'
  arrow: boolean
}
export interface FlowGroup {
  id: string
  label: string
  parent: string | null
}
export interface Flowchart {
  type: 'flowchart'
  direction: Direction
  nodes: FlowNode[]
  edges: FlowEdge[]
  groups: FlowGroup[]
}

export interface SeqParticipant {
  id: string
  label: string
  actor: boolean
}
export type SeqItem =
  | { t: 'msg'; from: string; to: string; text: string; reply: boolean; arrow: 'arrow' | 'open' | 'cross' | 'async' }
  | { t: 'note'; over: string[]; text: string; place: 'over' | 'left' | 'right' }
  | { t: 'block'; kind: string; text: string }
  | { t: 'else'; text: string }
  | { t: 'end' }
export interface Sequence {
  type: 'sequence'
  participants: SeqParticipant[]
  items: SeqItem[]
  autonumber: boolean
}

export type Diagram = Flowchart | Sequence

export class MermaidError extends Error {
  readonly line: number
  readonly reason: string
  constructor(line: number, reason: string) {
    super(`Parse error on line ${line}: ${reason}`)
    this.line = line
    this.reason = reason
  }
}

const ID = '[\\p{L}\\p{N}_][\\p{L}\\p{N}_-]*'
/** Node shapes: opening, closing, shape. Longer openings first. */
const SHAPES: [string, string, Shape][] = [
  ['[(', ')]', 'db'],
  ['([', '])', 'stadium'],
  ['((', '))', 'circle'],
  ['[', ']', 'rect'],
  ['(', ')', 'round'],
  ['{', '}', 'diamond'],
]
const unquote = (s: string) => s.trim().replace(/^"(.*)"$/, '$1')

/** Parse Mermaid text. Throws MermaidError with the line (1-based) that is wrong. */
export function parseMermaid(text: string): Diagram {
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length && (!lines[i]!.trim() || lines[i]!.trim().startsWith('%%'))) i++
  const head = lines[i]?.trim() ?? ''
  if (/^(flowchart|graph)\b/.test(head)) return parseFlow(lines, i)
  if (/^sequenceDiagram\b/.test(head)) return parseSeq(lines, i)
  throw new MermaidError(
    i + 1,
    `첫 줄은 그림 종류예요: "flowchart TD" (흐름도 · 구조도) 또는 "sequenceDiagram" (시퀀스). 지금: "${head || '(빈 글)'}"`,
  )
}

function parseFlow(lines: string[], start: number): Flowchart {
  const m = /^(?:flowchart|graph)(?:\s+(TD|TB|LR|BT|RL))?\s*;?$/.exec(lines[start]!.trim())
  if (!m) throw new MermaidError(start + 1, '방향은 TD (위 → 아래) · LR (왼쪽 → 오른쪽) · BT · RL 중 하나예요.')
  const dir = (m[1] === 'TB' ? 'TD' : (m[1] ?? 'TD')) as Direction
  const chart: Flowchart = { type: 'flowchart', direction: dir, nodes: [], edges: [], groups: [] }
  const byId = new Map<string, FlowNode>()
  const stack: string[] = []

  /** One node reference at `s` (id, optional shape + label). Returns the node and the rest. */
  const nodeAt = (s: string, ln: number): [FlowNode, string] => {
    const idm = new RegExp(`^(${ID})`, 'u').exec(s)
    if (!idm) throw new MermaidError(ln, `상자 이름이 와야 해요: "${s.slice(0, 20)}"`)
    const id = idm[1]!
    let rest = s.slice(id.length)
    let label: string | null = null
    let shape: Shape = 'rect'
    for (const [open, close, sh] of SHAPES) {
      if (!rest.startsWith(open)) continue
      const end = rest.indexOf(close, open.length)
      if (end < 0) throw new MermaidError(ln, `"${id}${open}" 를 "${close}" 로 닫지 않았어요.`)
      label = unquote(rest.slice(open.length, end))
      shape = sh
      rest = rest.slice(end + close.length)
      break
    }
    if (['end', 'subgraph'].includes(id)) throw new MermaidError(ln, `"${id}" 는 상자 이름으로 쓸 수 없어요.`)
    let node = byId.get(id)
    if (!node) {
      node = { id, label: label ?? id, shape, group: stack[stack.length - 1] ?? null }
      byId.set(id, node)
      chart.nodes.push(node)
    } else {
      if (label !== null) {
        node.label = label
        node.shape = shape
      }
      // Named inside a subgraph: it belongs there (as in Mermaid), even if it was first met outside.
      if (!node.group && stack.length) node.group = stack[stack.length - 1]!
    }
    return [node, rest.trimStart()]
  }
  /** `A & B` */
  const nodesAt = (s: string, ln: number): [FlowNode[], string] => {
    const out: FlowNode[] = []
    let rest = s
    for (;;) {
      const [n, r] = nodeAt(rest, ln)
      out.push(n)
      if (!r.startsWith('&')) return [out, r]
      rest = r.slice(1).trimStart()
    }
  }
  const LINK =
    /^(?:(-\.->|-\.-|==>|===|-->|---)(?:\|([^|]*)\|)?|--\s+([^-][^>]*?)\s+-->|==\s+([^=][^>]*?)\s+==>|-\.\s+([^.][^>]*?)\s+\.->)\s*/

  for (let i = start + 1; i < lines.length; i++) {
    const ln = i + 1
    const raw = lines[i]!.replace(/%%.*$/, '').trim().replace(/;$/, '')
    if (!raw) continue
    const sub = /^subgraph\s+(.+)$/.exec(raw)
    if (sub) {
      const body = sub[1]!.trim()
      const named = new RegExp(`^(${ID})\\s*\\[(.+)\\]$`, 'u').exec(body)
      const id = named ? named[1]! : body.replace(/\s+/g, '_')
      const label = named ? unquote(named[2]!) : unquote(body)
      chart.groups.push({ id, label, parent: stack[stack.length - 1] ?? null })
      stack.push(id)
      continue
    }
    if (raw === 'end') {
      if (!stack.length) throw new MermaidError(ln, '"end" 가 있는데 열린 subgraph 가 없어요.')
      stack.pop()
      continue
    }
    if (/^direction\s+(TD|TB|LR|BT|RL)$/.test(raw) || /^(classDef|class|style|click|linkStyle)\b/.test(raw)) continue
    let [from, rest] = nodesAt(raw, ln)
    while (rest) {
      const lm = LINK.exec(rest)
      if (!lm) throw new MermaidError(ln, `화살표 (-->, ---, -.->, ==>) 가 와야 하는 곳이에요: "${rest.slice(0, 24)}"`)
      const op = lm[1] ?? (lm[3] ? '-->' : lm[4] ? '==>' : '-.->')
      const label = (lm[2] ?? lm[3] ?? lm[4] ?? lm[5] ?? '').trim()
      rest = rest.slice(lm[0].length)
      if (!rest) throw new MermaidError(ln, '화살표 뒤에 이어질 상자가 없어요.')
      const [to, r] = nodesAt(rest, ln)
      for (const a of from)
        for (const b of to)
          chart.edges.push({
            from: a.id,
            to: b.id,
            label: unquote(label),
            style: op.includes('.') ? 'dotted' : op.startsWith('=') ? 'thick' : 'solid',
            arrow: op.endsWith('>'),
          })
      from = to
      rest = r
    }
  }
  if (stack.length)
    throw new MermaidError(lines.length, `subgraph "${stack[stack.length - 1]}" 를 "end" 로 닫지 않았어요.`)
  return chart
}

function parseSeq(lines: string[], start: number): Sequence {
  const seq: Sequence = { type: 'sequence', participants: [], items: [], autonumber: false }
  const known = new Map<string, SeqParticipant>()
  const who = (id: string) => {
    let p = known.get(id)
    if (!p) {
      p = { id, label: id, actor: false }
      known.set(id, p)
      seq.participants.push(p)
    }
    return p
  }
  let depth = 0
  for (let i = start + 1; i < lines.length; i++) {
    const ln = i + 1
    const raw = lines[i]!.replace(/%%.*$/, '').trim()
    if (!raw) continue
    let m: RegExpExecArray | null
    if (raw === 'autonumber') seq.autonumber = true
    else if ((m = /^(participant|actor)\s+(\S+?)(?:\s+as\s+(.+))?$/.exec(raw))) {
      if (known.has(m[2]!)) {
        const p = known.get(m[2]!)!
        if (m[3]) p.label = m[3].trim()
      } else {
        const p = { id: m[2]!, label: (m[3] ?? m[2]!).trim(), actor: m[1] === 'actor' }
        known.set(p.id, p)
        seq.participants.push(p)
      }
    } else if ((m = /^Note\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/i.exec(raw))) {
      const over = m[2]!.split(',').map((s) => s.trim())
      for (const o of over) who(o)
      const place = m[1]!.toLowerCase().startsWith('left')
        ? 'left'
        : m[1]!.toLowerCase().startsWith('right')
          ? 'right'
          : 'over'
      seq.items.push({ t: 'note', over, text: m[3]!, place })
    } else if ((m = /^(loop|alt|opt|par|critical|rect)\b\s*(.*)$/.exec(raw))) {
      depth++
      seq.items.push({ t: 'block', kind: m[1]!, text: m[2]!.trim() })
    } else if ((m = /^(else|and)\b\s*(.*)$/.exec(raw))) {
      if (!depth) throw new MermaidError(ln, `"${m[1]}" 는 alt · par 안에서만 써요.`)
      seq.items.push({ t: 'else', text: m[2]!.trim() })
    } else if (raw === 'end') {
      if (!depth) throw new MermaidError(ln, '"end" 가 있는데 열린 loop · alt · opt 가 없어요.')
      depth--
      seq.items.push({ t: 'end' })
    } else if ((m = /^([^\s:>-]+)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*([+-]?)([^\s:]+)\s*:\s*(.*)$/.exec(raw))) {
      const op = m[2]!
      who(m[1]!)
      who(m[4]!)
      seq.items.push({
        t: 'msg',
        from: m[1]!,
        to: m[4]!,
        text: m[5]!.trim(),
        reply: op.startsWith('--'),
        arrow: op.endsWith('>>') ? 'arrow' : op.endsWith('x') ? 'cross' : op.endsWith(')') ? 'async' : 'open',
      })
    } else if (/^\S+\s*-/.test(raw) && !raw.includes(':'))
      throw new MermaidError(ln, `메시지에는 ":" 뒤에 글이 있어야 해요 (예: A->>B: 로그인 요청).`)
    else
      throw new MermaidError(
        ln,
        `알 수 없는 줄이에요: "${raw.slice(0, 30)}" (participant · A->>B: 글 · Note · loop/alt/end)`,
      )
  }
  if (depth) throw new MermaidError(lines.length, 'loop · alt · opt 를 "end" 로 닫지 않았어요.')
  if (!seq.participants.length) throw new MermaidError(start + 1, '참가자 (participant) 나 메시지가 하나도 없어요.')
  return seq
}

// ── Questions the checks ask about a flowchart ──

/** Nodes whose label contains the word (case-insensitive). */
export const nodesLabelled = (c: Flowchart, word: string) =>
  c.nodes.filter((n) => n.label.toLowerCase().includes(word.toLowerCase()) || n.id.toLowerCase() === word.toLowerCase())

/** A path of edges (following arrows) from any node labelled `a` to any labelled `b`. */
export function reaches(c: Flowchart, a: string, b: string): boolean {
  const targets = new Set(nodesLabelled(c, b).map((n) => n.id))
  const seen = new Set<string>()
  const todo = c.edges.filter((e) => nodesLabelled(c, a).some((n) => n.id === e.from)).map((e) => e.to)
  while (todo.length) {
    const id = todo.pop()!
    if (targets.has(id)) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const e of c.edges) if (e.from === id) todo.push(e.to)
  }
  return false
}

/** An edge (either direction) between a node labelled `a` and one labelled `b`. */
export function linked(c: Flowchart, a: string, b: string): boolean {
  const A = new Set(nodesLabelled(c, a).map((n) => n.id))
  const B = new Set(nodesLabelled(c, b).map((n) => n.id))
  return c.edges.some((e) => (A.has(e.from) && B.has(e.to)) || (B.has(e.from) && A.has(e.to)))
}

// ── Layout ──

export interface LaidNode extends FlowNode {
  x: number
  y: number
  w: number
  h: number
}
export interface LaidEdge extends FlowEdge {
  points: [number, number][]
  /** Where the label sits. */
  lx: number
  ly: number
}
export interface LaidGroup extends FlowGroup {
  x: number
  y: number
  w: number
  h: number
}
export interface FlowLayout {
  type: 'flowchart'
  width: number
  height: number
  nodes: LaidNode[]
  edges: LaidEdge[]
  groups: LaidGroup[]
}
export interface SeqLayout {
  type: 'sequence'
  width: number
  height: number
  heads: { id: string; label: string; actor: boolean; x: number; w: number }[]
  lifeTop: number
  lifeBottom: number
  rows: (
    | { t: 'msg'; y: number; x1: number; x2: number; text: string; reply: boolean; arrow: string; n: number | null }
    | { t: 'note'; y: number; x: number; w: number; text: string }
    | {
        t: 'frame'
        y: number
        y2: number
        x: number
        w: number
        kind: string
        text: string
        elses: { y: number; text: string }[]
      }
  )[]
}
export type Layout = FlowLayout | SeqLayout

/** Text width in px for 13px text (Hangul is wide). */
export const textWidth = (s: string) => [...s].reduce((w, ch) => w + (/[ᄀ-ￜ]/.test(ch) ? 13 : 7.5), 0)

const PAD = 24
const GAP_MAIN = 60
const GAP_CROSS = 28

export function layoutDiagram(d: Diagram): Layout {
  return d.type === 'flowchart' ? layoutFlow(d) : layoutSeq(d)
}

/** Layers by longest path (cycles broken where they close), then one barycentre pass for order. */
function layoutFlow(c: Flowchart): FlowLayout {
  const ids = c.nodes.map((n) => n.id)
  const outs = new Map(ids.map((id) => [id, [] as string[]]))
  for (const e of c.edges) outs.get(e.from)!.push(e.to)
  // Back edges (to a node on the DFS stack) are left out of the layering.
  const back = new Set<string>()
  const state = new Map<string, number>()
  const dfs = (id: string) => {
    state.set(id, 1)
    for (const to of outs.get(id)!) {
      if (state.get(to) === 1) back.add(`${id}>${to}`)
      else if (!state.get(to)) dfs(to)
    }
    state.set(id, 2)
  }
  for (const id of ids) if (!state.get(id)) dfs(id)
  const layer = new Map(ids.map((id) => [id, 0]))
  for (let pass = 0; pass < ids.length; pass++) {
    let moved = false
    for (const e of c.edges) {
      if (back.has(`${e.from}>${e.to}`) || e.from === e.to) continue
      const want = layer.get(e.from)! + 1
      if (layer.get(e.to)! < want) {
        layer.set(e.to, want)
        moved = true
      }
    }
    if (!moved) break
  }
  const layers: string[][] = []
  for (const id of ids) (layers[layer.get(id)!] ??= []).push(id)
  // Keep a group's nodes together in a layer, then order by the parents' average position.
  const groupOf = new Map(c.nodes.map((n) => [n.id, n.group ?? '']))
  const pos = new Map<string, number>()
  layers.forEach((l, li) => {
    if (li > 0) {
      const ins = (id: string) => c.edges.filter((e) => e.to === id && pos.has(e.from)).map((e) => pos.get(e.from)!)
      const score = (id: string) => {
        const p = ins(id)
        return p.length ? p.reduce((a, b) => a + b, 0) / p.length : l.indexOf(id)
      }
      l.sort((a, b) => groupOf.get(a)!.localeCompare(groupOf.get(b)!) || score(a) - score(b))
    } else l.sort((a, b) => groupOf.get(a)!.localeCompare(groupOf.get(b)!))
    l.forEach((id, i) => pos.set(id, i))
  })

  const horizontal = c.direction === 'LR' || c.direction === 'RL'
  const size = (n: FlowNode) => {
    const tw = Math.max(...n.label.split(/<br\s*\/?>|\\n/).map(textWidth))
    const lines = n.label.split(/<br\s*\/?>|\\n/).length
    let w = Math.max(64, tw + 28)
    let h = 22 + lines * 17
    if (n.shape === 'diamond') {
      w = Math.max(90, tw + 56)
      h = Math.max(56, h + 22)
    }
    if (n.shape === 'circle') w = h = Math.max(w, h)
    if (n.shape === 'db') h += 12
    return { w, h }
  }
  const sizes = new Map(c.nodes.map((n) => [n.id, size(n)]))
  // Main axis: one band per layer, as thick as its thickest node.
  const band = layers.map((l) => Math.max(...l.map((id) => (horizontal ? sizes.get(id)!.w : sizes.get(id)!.h))))
  const crossOf = (id: string) => (horizontal ? sizes.get(id)!.h : sizes.get(id)!.w)
  const groupPad = c.groups.length ? 26 : 0
  // Lanes across the main axis: one per (innermost) group, so a group's boxes stay together in a band
  // its frame can wrap without covering anyone else. Groups follow their parents (DFS), in order of
  // appearance; boxes in no group get their own lane where they first appear.
  const laneOrder: string[] = []
  const visit = (g: string) => {
    if (!laneOrder.includes(g)) laneOrder.push(g)
    for (const ch of c.groups.filter((x) => x.parent === g)) visit(ch.id)
  }
  for (const n of c.nodes) {
    let top = n.group
    while (top && c.groups.find((x) => x.id === top)?.parent) top = c.groups.find((x) => x.id === top)!.parent
    if (top === null) {
      if (!laneOrder.includes('')) laneOrder.push('')
    } else visit(top)
  }
  for (const g of c.groups) visit(g.id)
  const laneSize = new Map(
    laneOrder.map((g) => [
      g,
      Math.max(
        0,
        ...layers.map((l) => {
          const ids = l.filter((id) => groupOf.get(id) === g)
          return ids.reduce((sum, id) => sum + crossOf(id), 0) + GAP_CROSS * Math.max(0, ids.length - 1)
        }),
      ),
    ]),
  )
  const laneStart = new Map<string, number>()
  let acc = PAD + groupPad
  for (const g of laneOrder) {
    laneStart.set(g, acc)
    if (laneSize.get(g)) acc += laneSize.get(g)! + GAP_CROSS + (g ? groupPad : 0)
  }
  const widest = acc - GAP_CROSS - PAD - groupPad
  const laid = new Map<string, LaidNode>()
  let main = PAD + groupPad
  layers.forEach((l, li) => {
    for (const g of laneOrder) {
      const ids = l.filter((id) => groupOf.get(id) === g)
      const used = ids.reduce((sum, id) => sum + crossOf(id), 0) + GAP_CROSS * Math.max(0, ids.length - 1)
      let at = laneStart.get(g)! + (laneSize.get(g)! - used) / 2
      for (const id of ids) {
        const { w, h } = sizes.get(id)!
        const n = c.nodes.find((x) => x.id === id)!
        const [x, y] = horizontal ? [main + (band[li]! - w) / 2, at] : [at, main + (band[li]! - h) / 2]
        laid.set(id, { ...n, x, y, w, h })
        at += crossOf(id) + GAP_CROSS
      }
    }
    main += band[li]! + GAP_MAIN
  })
  let width = (horizontal ? main - GAP_MAIN : widest) + PAD + groupPad
  let height = (horizontal ? widest : main - GAP_MAIN) + PAD + groupPad
  for (const n of laid.values()) {
    width = Math.max(width, n.x + n.w + PAD + groupPad)
    height = Math.max(height, n.y + n.h + PAD + groupPad)
  }
  // Flip for BT · RL.
  if (c.direction === 'BT') for (const n of laid.values()) n.y = height - n.y - n.h
  if (c.direction === 'RL') for (const n of laid.values()) n.x = width - n.x - n.w

  const groups: LaidGroup[] = []
  const members = (g: string): LaidNode[] => [
    ...[...laid.values()].filter((n) => n.group === g),
    ...c.groups.filter((x) => x.parent === g).flatMap((x) => members(x.id)),
  ]
  for (const g of c.groups) {
    const ns = members(g.id)
    if (!ns.length) continue
    // Outer groups leave room for the ones inside them.
    const nested = (id: string): number =>
      Math.max(0, ...c.groups.filter((x) => x.parent === id).map((x) => 1 + nested(x.id)))
    const pad = 12 + nested(g.id) * 12
    const x = Math.min(...ns.map((n) => n.x)) - pad
    const y = Math.min(...ns.map((n) => n.y)) - pad - 18
    groups.push({
      ...g,
      x,
      y,
      w: Math.max(...ns.map((n) => n.x + n.w)) + pad - x,
      h: Math.max(...ns.map((n) => n.y + n.h)) + pad - y,
    })
  }
  for (const g of groups) {
    width = Math.max(width, g.x + g.w + PAD)
    height = Math.max(height, g.y + g.h + PAD)
  }

  const centre = (n: LaidNode) => [n.x + n.w / 2, n.y + n.h / 2] as const
  /** Where the line from the centre toward (tx, ty) leaves the box. */
  const port = (n: LaidNode, tx: number, ty: number): [number, number] => {
    const [cx, cy] = centre(n)
    const dx = tx - cx
    const dy = ty - cy
    if (!dx && !dy) return [cx, cy]
    const sx = n.w / 2 / Math.abs(dx || 1e-9)
    const sy = n.h / 2 / Math.abs(dy || 1e-9)
    const s = Math.min(sx, sy)
    return [cx + dx * s, cy + dy * s]
  }
  const edges: LaidEdge[] = c.edges.map((e) => {
    const a = laid.get(e.from)!
    const b = laid.get(e.to)!
    if (a === b) {
      const pts: [number, number][] = [
        [a.x + a.w, a.y + a.h / 2 - 6],
        [a.x + a.w + 22, a.y + a.h / 2 - 6],
        [a.x + a.w + 22, a.y + a.h / 2 + 6],
        [a.x + a.w, a.y + a.h / 2 + 6],
      ]
      return { ...e, points: pts, lx: a.x + a.w + 26, ly: a.y + a.h / 2 }
    }
    const [ax, ay] = centre(a)
    const [bx, by] = centre(b)
    const p1 = port(a, bx, by)
    const p2 = port(b, ax, ay)
    return { ...e, points: [p1, p2], lx: (p1[0] + p2[0]) / 2, ly: (p1[1] + p2[1]) / 2 }
  })
  return {
    type: 'flowchart',
    width: Math.ceil(width),
    height: Math.ceil(height),
    nodes: [...laid.values()],
    edges,
    groups,
  }
}

function layoutSeq(s: Sequence): SeqLayout {
  const heads: SeqLayout['heads'] = []
  let x = PAD
  for (const p of s.participants) {
    const w = Math.max(90, textWidth(p.label) + 28)
    heads.push({ id: p.id, label: p.label, actor: p.actor, x, w })
    x += w + 60
  }
  // Wide messages between neighbours push the columns apart.
  const mid = (id: string) => {
    const h = heads.find((x) => x.id === id)!
    return h.x + h.w / 2
  }
  for (const it of s.items)
    if (it.t === 'msg' && it.from !== it.to) {
      const [a, b] = [heads.findIndex((h) => h.id === it.from), heads.findIndex((h) => h.id === it.to)].sort()
      const need = textWidth(it.text) + 30 - (mid(heads[b!]!.id) - mid(heads[a!]!.id))
      if (need > 0) for (const h of heads.slice(b)) h.x += need
    }
  const lifeTop = PAD + 40
  let y = lifeTop + 30
  const rows: SeqLayout['rows'] = []
  const open: Extract<SeqLayout['rows'][number], { t: 'frame' }>[] = []
  let n = 0
  const left = heads[0]?.x ?? PAD
  const right = heads.length ? heads[heads.length - 1]!.x + heads[heads.length - 1]!.w : PAD
  for (const it of s.items) {
    if (it.t === 'msg') {
      n++
      const self = it.from === it.to
      rows.push({
        t: 'msg',
        y,
        x1: mid(it.from),
        x2: self ? mid(it.from) + 40 : mid(it.to),
        text: it.text,
        reply: it.reply,
        arrow: it.arrow,
        n: s.autonumber ? n : null,
      })
      y += self ? 52 : 40
    } else if (it.t === 'note') {
      const xs = it.over.map(mid)
      const w = Math.max(textWidth(it.text) + 20, Math.max(...xs) - Math.min(...xs) + 60)
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2
      const nx =
        it.place === 'left' ? Math.min(...xs) - w - 10 : it.place === 'right' ? Math.max(...xs) + 10 : cx - w / 2
      rows.push({ t: 'note', y: y - 12, x: nx, w, text: it.text })
      y += 40
    } else if (it.t === 'block') {
      const f = {
        t: 'frame' as const,
        y: y - 14,
        y2: 0,
        x: left - 12 - open.length * 6,
        w: right - left + 24 + open.length * 12,
        kind: it.kind,
        text: it.text,
        elses: [] as { y: number; text: string }[],
      }
      open.push(f)
      rows.push(f)
      y += 30
    } else if (it.t === 'else') {
      open[open.length - 1]!.elses.push({ y: y - 8, text: it.text })
      y += 28
    } else {
      const f = open.pop()!
      f.y2 = y - 8
      y += 16
    }
  }
  const lifeBottom = y + 4
  const width = Math.max(right + PAD, ...rows.map((r) => (r.t === 'note' ? r.x + r.w + PAD : 0)))
  return {
    type: 'sequence',
    width: Math.ceil(width),
    height: Math.ceil(lifeBottom + 50 + PAD),
    heads,
    lifeTop,
    lifeBottom,
    rows,
  }
}

// ── SVG (what `mmdc -o x.svg` writes; the app draws the same layout with Vue) ──

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const labelLines = (s: string) => s.split(/<br\s*\/?>|\\n/)

/** The outline of a node shape as an SVG path (`d`). */
export function shapePath(n: { x: number; y: number; w: number; h: number; shape: Shape }): string {
  const { x, y, w, h } = n
  switch (n.shape) {
    case 'diamond':
      return `M${x + w / 2},${y} L${x + w},${y + h / 2} L${x + w / 2},${y + h} L${x},${y + h / 2} Z`
    case 'round':
      return roundRect(x, y, w, h, 10)
    case 'stadium':
      return roundRect(x, y, w, h, h / 2)
    case 'circle':
      return `M${x},${y + h / 2} a${w / 2},${h / 2} 0 1,0 ${w},0 a${w / 2},${h / 2} 0 1,0 ${-w},0`
    case 'db': {
      const r = 6
      return `M${x},${y + r} a${w / 2},${r} 0 0,0 ${w},0 a${w / 2},${r} 0 0,0 ${-w},0 L${x},${y + h - r} a${w / 2},${r} 0 0,0 ${w},0 L${x + w},${y + r}`
    }
    default:
      return roundRect(x, y, w, h, 3)
  }
}
const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`

export function toSvg(l: Layout): string {
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.width} ${l.height}" width="${l.width}" height="${l.height}" font-family="sans-serif" font-size="13">`,
    '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#111418"/></marker></defs>',
    `<rect width="${l.width}" height="${l.height}" fill="#ffffff"/>`,
  ]
  const text = (x: number, y: number, s: string, extra = '') =>
    labelLines(s)
      .map(
        (line, i, all) =>
          `<text x="${x}" y="${y + (i - (all.length - 1) / 2) * 17}" text-anchor="middle" dominant-baseline="middle"${extra}>${esc(line)}</text>`,
      )
      .join('')
  if (l.type === 'flowchart') {
    for (const g of l.groups)
      out.push(
        `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="6" fill="#f3f9fd" stroke="#8fcdf0"/>`,
        `<text x="${g.x + 8}" y="${g.y + 15}" font-weight="600">${esc(g.label)}</text>`,
      )
    for (const e of l.edges) {
      const d = e.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
      const dash = e.style === 'dotted' ? ' stroke-dasharray="4 4"' : ''
      out.push(
        `<path d="${d}" fill="none" stroke="#111418" stroke-width="${e.style === 'thick' ? 3 : 1.4}"${dash}${e.arrow ? ' marker-end="url(#a)"' : ''}/>`,
      )
      if (e.label)
        out.push(
          `<rect x="${e.lx - textWidth(e.label) / 2 - 4}" y="${e.ly - 10}" width="${textWidth(e.label) + 8}" height="20" fill="#ffffff"/>`,
          text(e.lx, e.ly, e.label),
        )
    }
    for (const n of l.nodes)
      out.push(
        `<path d="${shapePath(n)}" fill="${n.shape === 'diamond' ? '#e4f2fb' : '#ffffff'}" stroke="#111418" stroke-width="1.4"/>`,
        text(n.x + n.w / 2, n.y + n.h / 2 + (n.shape === 'db' ? 4 : 0), n.label),
      )
  } else {
    for (const h of l.heads) {
      const cx = h.x + h.w / 2
      out.push(
        `<line x1="${cx}" y1="${l.lifeTop}" x2="${cx}" y2="${l.lifeBottom}" stroke="#8a96a3" stroke-dasharray="3 3"/>`,
      )
      for (const y of [l.lifeTop - 36, l.lifeBottom])
        out.push(
          `<rect x="${h.x}" y="${y}" width="${h.w}" height="36" rx="3" fill="#e4f2fb" stroke="#111418"/>`,
          text(cx, y + 18, h.label),
        )
    }
    for (const r of l.rows) {
      if (r.t === 'frame')
        out.push(
          `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.y2 - r.y}" fill="none" stroke="#2f8fd0"/>`,
          `<text x="${r.x + 6}" y="${r.y + 14}" font-weight="600">${esc(`${r.kind} ${r.text}`.trim())}</text>`,
          ...r.elses.map(
            (e) =>
              `<line x1="${r.x}" y1="${e.y}" x2="${r.x + r.w}" y2="${e.y}" stroke="#2f8fd0" stroke-dasharray="4 3"/><text x="${r.x + 6}" y="${e.y + 14}">${esc(`[${e.text}]`)}</text>`,
          ),
        )
      else if (r.t === 'note')
        out.push(
          `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="26" fill="#fbf1d6" stroke="#111418"/>`,
          text(r.x + r.w / 2, r.y + 13, r.text),
        )
      else {
        const self = r.x2 === r.x1 + 40
        const d = self ? `M${r.x1},${r.y} H${r.x2} V${r.y + 14} H${r.x1}` : `M${r.x1},${r.y} H${r.x2}`
        out.push(
          `<path d="${d}" fill="none" stroke="#111418"${r.reply ? ' stroke-dasharray="4 3"' : ''}${r.arrow === 'arrow' || r.arrow === 'async' ? ' marker-end="url(#a)"' : ''}/>`,
        )
        out.push(text((r.x1 + (self ? r.x1 + 80 : r.x2)) / 2, r.y - 10, r.n ? `${r.n}. ${r.text}` : r.text))
      }
    }
  }
  out.push('</svg>')
  return out.join('\n') + '\n'
}

/** Parse, lay out and draw, or the parse error. */
export function render(text: string): { svg: string; layout: Layout; diagram: Diagram } | { error: MermaidError } {
  try {
    const diagram = parseMermaid(text)
    const layout = layoutDiagram(diagram)
    return { diagram, layout, svg: toSvg(layout) }
  } catch (e) {
    if (e instanceof MermaidError) return { error: e }
    throw e
  }
}
