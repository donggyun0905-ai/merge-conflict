import type { ChartNode, DiagramDef, DNode, DStep, Tone } from './types'

const isArea = (n: DNode) => n.kind === 'box' && !!n.top

/** What the picture looks like at one step: steps up to it applied in order. */
export interface Frame {
  index: number
  step: DStep
  /** In drawing order: edges, areas (`top` boxes), then everything else. */
  nodes: DNode[]
  glow: Set<string>
  dim: Set<string>
  /** code node id → lit line numbers (1-based). */
  lines: Map<string, Set<number>>
  token: DStep['token'] | null
}

/**
 * Applies steps 0..index. `add` · `remove` · `move` · `bars` · `relabel` · `tone` · `chart` stay;
 * `glow` · `dim` · `lines` · `token` are only for their own step.
 */
export function frameAt(def: DiagramDef, index: number): Frame {
  const i = Math.max(0, Math.min(index, def.steps.length - 1))
  const nodes = new Map<string, DNode>(def.nodes.map((n) => [n.id, { ...n }]))
  for (const s of def.steps.slice(0, i + 1)) {
    for (const id of s.remove ?? []) nodes.delete(id)
    for (const n of s.add ?? []) nodes.set(n.id, { ...n })
    for (const m of s.move ?? []) {
      const n = nodes.get(m.id)
      if (!n) continue
      if (n.kind === 'ref' && m.at) nodes.set(n.id, { ...n, at: m.at })
      else if ('x' in n) nodes.set(n.id, { ...n, x: m.x ?? n.x, y: m.y ?? n.y })
    }
    for (const b of s.bars ?? []) {
      const n = nodes.get(b.id)
      if (n?.kind === 'bar') nodes.set(n.id, { ...n, value: b.value })
    }
    for (const r of s.relabel ?? []) {
      const n = nodes.get(r.id)
      if (n && 'label' in n) nodes.set(n.id, { ...n, label: r.label } as DNode)
    }
    for (const c of s.chart ?? []) {
      const n = nodes.get(c.id)
      if (n?.kind === 'chart') nodes.set(n.id, { ...n, ...c, kind: 'chart' })
    }
    for (const t of s.tone ?? []) {
      const n = nodes.get(t.id)
      if (n?.kind === 'box' || n?.kind === 'commit') nodes.set(n.id, { ...n, tone: t.tone })
    }
  }
  const step = def.steps[i]!
  const list = [...nodes.values()]
  return {
    index: i,
    step,
    // Edges first so boxes cover their ends, then areas so the boxes put in them stay on top.
    nodes: [
      ...list.filter((n) => n.kind === 'edge'),
      ...list.filter(isArea),
      ...list.filter((n) => n.kind !== 'edge' && !isArea(n)),
    ],
    glow: new Set(step.glow ?? []),
    dim: new Set(step.dim ?? []),
    lines: new Map(step.lines ? [[step.lines.node, new Set(step.lines.lines)]] : []),
    token: step.token ?? null,
  }
}

// ---- Geometry (shared by the player and the tests) ----

export const COMMIT_R = 11
export const CODE_LINE = 17
export const CODE_PAD = 8

/** Rough text width: Hangul and other wide letters count about double. */
export function textWidth(s: string, size = 12, mono = false): number {
  let w = 0
  for (const ch of s) w += ch.charCodeAt(0) > 0x2e80 ? size : size * (mono ? 0.6 : 0.56)
  return w
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Where a node sits; null for edges and for refs whose commit is gone. */
export function rectOf(n: DNode, all: Map<string, DNode>): Rect | null {
  switch (n.kind) {
    case 'box':
      return { x: n.x, y: n.y, w: n.w, h: n.h }
    case 'commit':
      return { x: n.x - COMMIT_R, y: n.y - COMMIT_R, w: COMMIT_R * 2, h: COMMIT_R * 2 }
    case 'code': {
      const w = Math.max(...n.lines.map((l) => textWidth(l, 12, true)), 40) + CODE_PAD * 2 + 22
      return { x: n.x, y: n.y, w, h: n.lines.length * CODE_LINE + CODE_PAD * 2 }
    }
    case 'bar':
      return { x: n.x, y: n.y, w: n.w, h: 16 }
    case 'chart':
      return { x: n.x, y: n.y, w: n.w, h: n.h }
    case 'ref': {
      const c = all.get(n.at)
      if (!c || c.kind !== 'commit') return null
      // Several tags on one commit stack upwards.
      const same = [...all.values()].filter((o) => o.kind === 'ref' && o.at === n.at)
      const k = same.findIndex((o) => o.id === n.id)
      const w = textWidth(n.label, 11) + 14
      return { x: c.x - w / 2, y: c.y - COMMIT_R - 24 - k * 20, w, h: 17 }
    }
    case 'edge':
      return null
  }
}

export const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** The point where the line from the rect's centre towards (tx, ty) leaves the rect. */
export function edgePoint(r: Rect, tx: number, ty: number, round = false): { x: number; y: number } {
  const c = centre(r)
  const dx = tx - c.x
  const dy = ty - c.y
  if (!dx && !dy) return c
  if (round) {
    const d = Math.hypot(dx, dy)
    return { x: c.x + (dx / d) * (r.w / 2), y: c.y + (dy / d) * (r.h / 2) }
  }
  const s = Math.min(dx ? r.w / 2 / Math.abs(dx) : Infinity, dy ? r.h / 2 / Math.abs(dy) : Infinity)
  return { x: c.x + dx * s, y: c.y + dy * s }
}

/** The two ends of an edge, or null when one end is missing. */
export function edgeEnds(e: Extract<DNode, { kind: 'edge' }>, all: Map<string, DNode>) {
  const a = all.get(e.from)
  const b = all.get(e.to)
  const ra = a && rectOf(a, all)
  const rb = b && rectOf(b, all)
  if (!ra || !rb) return null
  const ca = centre(ra)
  const cb = centre(rb)
  return {
    from: edgePoint(ra, cb.x, cb.y, a.kind === 'commit'),
    to: edgePoint(rb, ca.x, ca.y, b.kind === 'commit'),
  }
}

export const toneOf = (n: DNode): Tone => ('tone' in n && n.tone) || 'plain'

// ---- Charts ----

const CHART_TOP = 26
const CHART_BOTTOM = 18
const CHART_LEFT = 22
/** Room at the right for reference line labels. */
const CHART_RIGHT = 64

export interface ChartPoint {
  x: number
  y: number
  value: number
  label: string | null
  marked: boolean
}

/** Where everything in a chart goes, relative to its top-left corner. */
export function chartLayout(n: ChartNode) {
  const lines = n.lines ?? []
  const all = [...n.values, ...lines.map((l) => l.value)]
  const lo0 = n.min ?? Math.min(...all)
  const hi0 = n.max ?? Math.max(...all)
  const pad = n.min === undefined || n.max === undefined ? (hi0 - lo0 || 1) * 0.12 : 0
  const lo = n.min ?? (n.type === 'column' ? Math.min(0, lo0) : lo0 - pad)
  const hi = n.max ?? hi0 + pad
  const plot = {
    x: CHART_LEFT,
    y: CHART_TOP,
    w: n.w - CHART_LEFT - (lines.length ? CHART_RIGHT : CHART_LEFT),
    h: n.h - CHART_TOP - CHART_BOTTOM,
  }
  const yOf = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo || 1)) * plot.h
  const count = n.values.length
  const slot = plot.w / Math.max(1, count)
  const xOf = (i: number) =>
    n.type === 'column' ? plot.x + slot * (i + 0.5) : plot.x + (count > 1 ? (i / (count - 1)) * plot.w : plot.w / 2)
  const shown = Math.max(0, Math.min(count, n.show ?? count))
  const few = count <= 8
  const marks = new Set(n.mark ?? [])
  const points: ChartPoint[] = n.values.slice(0, shown).map((value, i) => ({
    x: xOf(i),
    y: yOf(value),
    value,
    label: n.labels?.[i] !== undefined && (few || i === 0 || i === count - 1) ? n.labels[i]! : null,
    marked: marks.has(i),
  }))
  return {
    plot,
    points,
    base: yOf(Math.max(lo, Math.min(hi, 0))),
    column: Math.min(36, slot * 0.6),
    lines: lines.map((l) => ({ ...l, y: yOf(l.value) })),
    split: n.split
      ? { x: n.split.at > 0 ? (xOf(n.split.at - 1) + xOf(n.split.at)) / 2 : xOf(0), label: n.split.label }
      : null,
    showValues: n.valueLabels ?? (n.type === 'column' && few),
  }
}
