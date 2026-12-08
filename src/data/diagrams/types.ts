/**
 * Moving diagrams for the wiki textbook (8-13). A diagram is data only: the first
 * picture (`nodes`) and a list of steps, each one line of explanation plus what changes.
 * `DiagramPlayer.vue` draws it as SVG; `frameAt` (frame.ts) works out each step's picture.
 */

export type Tone = 'plain' | 'sky' | 'dark' | 'muted' | 'warn'
export const tones: Tone[] = ['plain', 'sky', 'dark', 'muted', 'warn']

export type DNode =
  /** `top`: the label sits at the top (an area that holds other boxes). */
  | { id: string; kind: 'box'; x: number; y: number; w: number; h: number; label: string; tone?: Tone; top?: boolean }
  /** A commit circle (centre at x, y). */
  | { id: string; kind: 'commit'; x: number; y: number; label?: string; tone?: Tone }
  /** A branch or HEAD tag stuck above a commit. */
  | { id: string; kind: 'ref'; at: string; label: string; head?: boolean }
  /** A line between two nodes, with an arrow head at `to`. */
  | { id: string; kind: 'edge'; from: string; to: string; label?: string; dashed?: boolean }
  /** Code, one string per line; steps can light up lines (`lines`). Top-left at x, y. */
  | { id: string; kind: 'code'; x: number; y: number; lines: string[] }
  /** A bar that grows to value / max of its width w, for speed and count comparisons. */
  | { id: string; kind: 'bar'; x: number; y: number; w: number; value: number; max: number; label: string }

export interface DStep {
  /** The line under the picture (RichText: `code`, **bold**). At most 80 characters. */
  say: string
  /** The command typed at this step, shown as one terminal line. */
  cmd?: string
  add?: DNode[]
  remove?: string[]
  /** Moves a box, commit or code node; a ref moves to another commit with `at`. */
  move?: { id: string; x?: number; y?: number; at?: string }[]
  /** Dots that run through these nodes in order (requests, messages, rows). */
  token?: { along: string[]; label?: string; count?: number }
  glow?: string[]
  dim?: string[]
  lines?: { node: string; lines: number[] }
  bars?: { id: string; value: number }[]
  /** A box's text changes (a status, a counter). */
  relabel?: { id: string; label: string }[]
  /** Recolour a box or commit. */
  tone?: { id: string; tone: Tone }[]
}

export interface DiagramDef {
  id: string
  title: string
  /** viewBox; usually 640 × 300. */
  width: number
  height: number
  nodes: DNode[]
  steps: DStep[]
}

export const SAY_MAX = 80
