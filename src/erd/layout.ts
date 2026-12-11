import { pkOf } from './dbml'
import type { ErdModel, ErdRef, ErdTable } from './dbml'

/** Box sizes of the ERD drawing (the app and its tests share them). */
export const BOX_W = 210
export const HEAD_H = 28
export const ROW_H = 22

export interface Pos {
  x: number
  y: number
}

export const boxHeight = (t: ErdTable) => HEAD_H + Math.max(1, t.columns.length) * ROW_H + 6

/**
 * Where each table goes when it has no place yet: tables with lines first, in rows of two, each
 * row as tall as its tallest box. Places already set (dragged by the player) are kept.
 */
export function autoLayout(model: ErdModel, known: Record<string, Pos> = {}): Record<string, Pos> {
  const out: Record<string, Pos> = {}
  const degree = (t: ErdTable) => model.refs.filter((r) => r.from.table === t.name || r.to.table === t.name).length
  const order = [...model.tables].sort((a, b) => degree(b) - degree(a))
  let y = 20
  for (let i = 0; i < order.length; i += 2) {
    const row = order.slice(i, i + 2)
    row.forEach((t, j) => (out[t.name] = known[t.name] ?? { x: 20 + j * (BOX_W + 90), y }))
    y += Math.max(...row.map(boxHeight)) + 50
  }
  return out
}

/** Middle of a column's row, on the left and right edge of its box. */
export function columnAnchor(t: ErdTable, at: Pos, column: string) {
  const i = Math.max(
    0,
    t.columns.findIndex((c) => c.name === column),
  )
  const y = at.y + HEAD_H + i * ROW_H + ROW_H / 2 + 3
  return { left: { x: at.x, y }, right: { x: at.x + BOX_W, y } }
}

/** An FK that is part of its table's key: an identifying relationship (solid line in ERDCloud). */
export function identifying(model: ErdModel, r: ErdRef): boolean {
  const t = model.tables.find((x) => x.name === r.from.table)
  return !!t && r.from.columns.every((c) => pkOf(t).includes(c))
}

/** The FK side must have a row on the other side: not null (or part of the key). */
export function required(model: ErdModel, r: ErdRef): boolean {
  const t = model.tables.find((x) => x.name === r.from.table)
  return !!t && r.from.columns.every((c) => pkOf(t).includes(c) || !!t.columns.find((x) => x.name === c)?.notNull)
}

export interface Line {
  ref: ErdRef
  /** SVG path of the line itself. */
  d: string
  /** End marks: crow's foot, bars and circles, as small paths. */
  marks: string[]
  circles: Pos[]
  dashed: boolean
  /** Where the label goes. */
  mid: Pos
}

/**
 * The line of one relationship in crow's foot notation: the "many" end (FK side of `>`, both ends
 * of `<>`) gets a crow's foot, the "one" end two bars (required) or a bar and a circle (optional).
 */
export function lineFor(model: ErdModel, pos: Record<string, Pos>, r: ErdRef): Line | null {
  const a = model.tables.find((t) => t.name === r.from.table)
  const b = model.tables.find((t) => t.name === r.to.table)
  const pa = a && pos[a.name]
  const pb = b && pos[b.name]
  if (!a || !b || !pa || !pb) return null
  const ea = columnAnchor(a, pa, r.from.columns[0]!)
  const eb = columnAnchor(b, pb, r.to.columns[0]!)
  const STUB = 22
  let from: Pos, to: Pos, fromDir: number, toDir: number
  if (a === b) {
    from = ea.right
    to = eb.right
    fromDir = 1
    toDir = 1
  } else if (pa.x + BOX_W / 2 <= pb.x + BOX_W / 2) {
    // a is left of b: leave a on the right, enter b on the left.
    from = ea.right
    to = eb.left
    fromDir = 1
    toDir = -1
    if (pa.x + BOX_W > pb.x - 2 * STUB) {
      // Overlapping columns of boxes: go round on the same side.
      to = eb.right
      toDir = 1
    }
  } else {
    from = ea.left
    to = eb.right
    fromDir = -1
    toDir = 1
    if (pb.x + BOX_W > pa.x - 2 * STUB) {
      to = eb.left
      toDir = -1
    }
  }
  const f1 = { x: from.x + fromDir * STUB, y: from.y }
  const t1 = { x: to.x + toDir * STUB, y: to.y }
  let d: string
  if (fromDir === toDir) {
    const x = fromDir > 0 ? Math.max(f1.x, t1.x) + 14 : Math.min(f1.x, t1.x) - 14
    d = `M${from.x},${from.y} H${x} V${to.y} H${to.x}`
  } else {
    const midX = (f1.x + t1.x) / 2
    d = `M${from.x},${from.y} H${midX} V${to.y} H${to.x}`
  }
  const marks: string[] = []
  const circles: Pos[] = []
  const crow = (p: Pos, dir: number, optional: boolean) => {
    // Three lines meeting 14px out, spreading to the box edge.
    const tip = { x: p.x + dir * 14, y: p.y }
    marks.push(
      `M${tip.x},${tip.y} L${p.x},${p.y - 7} M${tip.x},${tip.y} L${p.x},${p.y + 7} M${tip.x},${tip.y} L${p.x},${p.y}`,
    )
    if (optional) circles.push({ x: p.x + dir * 19, y: p.y })
    else marks.push(`M${p.x + dir * 17},${p.y - 7} V${p.y + 7}`)
  }
  const one = (p: Pos, dir: number, optional: boolean) => {
    marks.push(`M${p.x + dir * 7},${p.y - 7} V${p.y + 7}`)
    if (optional) circles.push({ x: p.x + dir * 15, y: p.y })
    else marks.push(`M${p.x + dir * 12},${p.y - 7} V${p.y + 7}`)
  }
  const req = required(model, r)
  if (r.kind === '<>') {
    crow(from, fromDir, true)
    crow(to, toDir, true)
  } else {
    // The FK end: many (or one, for 1:1); the target end: one, optional when the FK may be null.
    if (r.kind === '>') crow(from, fromDir, true)
    else one(from, fromDir, true)
    one(to, toDir, !req)
  }
  return {
    ref: r,
    d,
    marks,
    circles,
    dashed: r.kind === '<>' || !identifying(model, r),
    mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 6 },
  }
}
