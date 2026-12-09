import gen from './git.gen.json'
import { gitSources } from './gitSources'
import type { GitDiagramSource, GitFile, GitGen, GitSnapshot } from './gitTypes'
import type { DiagramDef, DNode, DStep, Tone } from './types'

/**
 * Turns the engine's states (git.gen.json) into an ordinary diagram: commit circles left to
 * right in the order they were made, branch tags on them (the checked-out one dark), and with
 * `areas` the three areas with file chips. Each step is the difference from the step before,
 * so commits, tags and files glide to their new places.
 */

const W = 640
const AREA_Y = 8
const AREA_H = 112
const AREA_W = 200
const CHIP_H = 22
const LANE_GAP_AREAS = 50
const LANE_GAP = 72
/** Room above the line for up to three stacked tags. */
const BASE_Y = 85

const areas = [
  { id: 'area:work', label: '작업 폴더', x: 10 },
  { id: 'area:stage', label: '스테이징', x: 220 },
  { id: 'area:repo', label: '저장소 (커밋한 파일)', x: 430 },
] as const

const num = (id: string) => Number(id.slice(1))

function chipLabel(f: GitFile | null, file: string, where: 'work' | 'stage' | 'repo'): [string, Tone] {
  if (f?.conflicted) return [`${file} (충돌)`, 'warn']
  if (where === 'repo') return [file, 'muted']
  const change = where === 'stage' ? f?.staged : f?.unstaged
  const word = change === '?' || change === 'A' ? '새 파일' : change === 'D' ? '지움' : '고침'
  return [`${file} (${word})`, where === 'stage' ? 'sky' : 'plain']
}

/** The picture of one state, as a node list (order matters only for tag stacking). */
export function gitNodes(src: Pick<GitDiagramSource, 'areas'>, s: GitSnapshot, maxCommit: number): DNode[] {
  const nodes: DNode[] = []
  const baseY = src.areas ? 205 : BASE_Y
  const gap = src.areas ? LANE_GAP_AREAS : LANE_GAP
  const space = maxCommit > 1 ? Math.min(110, (W - 100) / (maxCommit - 1)) : 0
  const x = (id: string) => Math.round(50 + (num(id) - 1) * space)

  if (src.areas) {
    for (const a of areas)
      nodes.push({
        id: a.id,
        kind: 'box',
        x: a.x,
        y: AREA_Y,
        w: AREA_W,
        h: AREA_H,
        label: a.label,
        tone: 'muted',
        top: true,
      })
    const slots = { work: 0, stage: 0, repo: 0 }
    const chip = (id: string, file: string, f: GitFile | null, where: 'work' | 'stage' | 'repo') => {
      const area = areas[where === 'work' ? 0 : where === 'stage' ? 1 : 2]
      const [label, tone] = chipLabel(f, file, where)
      nodes.push({
        id,
        kind: 'box',
        x: area.x + 12,
        y: AREA_Y + 32 + slots[where]++ * (CHIP_H + 4),
        w: AREA_W - 24,
        h: CHIP_H,
        label,
        tone,
      })
    }
    const names = [...new Set([...s.tracked, ...s.files.map((f) => f.file)])].sort()
    for (const file of names) {
      const f = s.files.find((x) => x.file === file) ?? null
      if (f?.conflicted) chip(`f:${file}`, file, f, 'work')
      else if (f?.staged && f.unstaged) {
        chip(`f:${file}`, file, f, 'stage')
        chip(`f2:${file}`, file, f, 'work')
      } else if (f?.staged) chip(`f:${file}`, file, f, 'stage')
      else if (f?.unstaged) chip(`f:${file}`, file, f, 'work')
      else chip(`f:${file}`, file, null, 'repo')
    }
  }

  for (const c of s.commits) {
    nodes.push({ id: c.id, kind: 'commit', x: x(c.id), y: baseY + c.lane * gap, label: c.title })
    for (const p of c.parents)
      if (s.commits.some((o) => o.id === p)) nodes.push({ id: `e:${p}:${c.id}`, kind: 'edge', from: p, to: c.id })
  }
  // The checked-out branch is the dark tag; a detached HEAD gets its own.
  for (const b of [...s.branches].sort((a, b) => Number(a.name === s.branch) - Number(b.name === s.branch)))
    nodes.push({ id: `b:${b.name}`, kind: 'ref', at: b.at, label: b.name, head: b.name === s.branch })
  if (!s.branch && s.head) nodes.push({ id: 'HEAD', kind: 'ref', at: s.head, label: 'HEAD', head: true })
  return nodes
}

const same = (a: DNode, b: DNode) => JSON.stringify(a) === JSON.stringify(b)

/** Builds the diagram from a source and its engine states. */
export function fromGit(src: GitDiagramSource, snaps: GitSnapshot[]): DiagramDef {
  const maxCommit = Math.max(1, ...snaps.flatMap((s) => s.commits.map((c) => num(c.id))))
  const pictures = snaps.map((s) => gitNodes(src, s, maxCommit))
  const steps: DStep[] = src.steps.map((st, i) => {
    const cmd = st.show ?? st.run.at(-1)
    const step: DStep = { say: st.say, ...(cmd ? { cmd } : {}) }
    const now = pictures[i]!
    const glow = new Set(st.glow ?? [])
    if (i > 0) {
      const before = new Map(pictures[i - 1]!.map((n) => [n.id, n]))
      const after = new Map(now.map((n) => [n.id, n]))
      const remove = [...before.keys()].filter((id) => !after.has(id))
      const add: DNode[] = []
      const move: NonNullable<DStep['move']> = []
      const relabel: NonNullable<DStep['relabel']> = []
      const tone: NonNullable<DStep['tone']> = []
      for (const n of now) {
        const b = before.get(n.id)
        if (!b) {
          add.push(n)
          if (n.kind !== 'edge' && !n.id.startsWith('area:')) glow.add(n.id)
          continue
        }
        if (same(b, n)) continue
        if (n.kind === 'ref' && b.kind === 'ref' && b.head === n.head && b.label === n.label)
          move.push({ id: n.id, at: n.at })
        else if ((n.kind === 'box' || n.kind === 'commit') && b.kind === n.kind) {
          if (b.x !== n.x || b.y !== n.y) move.push({ id: n.id, x: n.x, y: n.y })
          if (b.label !== n.label) relabel.push({ id: n.id, label: n.label ?? '' })
          if (b.tone !== n.tone) tone.push({ id: n.id, tone: n.tone ?? 'plain' })
        } else {
          // A tag that changes colour (switching branches) is put back as itself.
          remove.push(n.id)
          add.push(n)
        }
        glow.add(n.id)
      }
      if (remove.length) step.remove = remove
      if (add.length) step.add = add
      if (move.length) step.move = move
      if (relabel.length) step.relabel = relabel
      if (tone.length) step.tone = tone
    }
    if (glow.size) step.glow = [...glow].filter((id) => now.some((n) => n.id === id))
    return step
  })
  const lanes = Math.max(0, ...snaps.flatMap((s) => s.commits.map((c) => c.lane)))
  const height = src.areas ? 300 : BASE_Y + lanes * LANE_GAP + 50
  return { id: src.id, title: src.title, width: W, height, nodes: pictures[0] ?? [], steps }
}

export const gitDiagrams: DiagramDef[] = gitSources.flatMap((src) => {
  const snaps = (gen as GitGen)[src.id]
  return snaps ? [fromGit(src, snaps)] : []
})
