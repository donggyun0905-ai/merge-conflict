import type { DNode, Tone } from './types'

export const ROW_H = 28
export const ROW_GAP = 6

/** The y of the i-th row in a column that starts at y. */
export const rowY = (y: number, i: number, h = ROW_H, gap = ROW_GAP) => y + i * (h + gap)

/** A column of row boxes, ids `${prefix}1`, `${prefix}2`, … (a table's rows, log lines, queue items). */
export function rows(
  prefix: string,
  x: number,
  y: number,
  w: number,
  labels: string[],
  o: { h?: number; gap?: number; tone?: Tone } = {},
): DNode[] {
  return labels.map((label, i) => ({
    id: `${prefix}${i + 1}`,
    kind: 'box',
    x,
    y: rowY(y, i, o.h, o.gap),
    w,
    h: o.h ?? ROW_H,
    label,
    ...(o.tone ? { tone: o.tone } : {}),
  }))
}

/** Ids `${prefix}1` … `${prefix}n`. */
export const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)
