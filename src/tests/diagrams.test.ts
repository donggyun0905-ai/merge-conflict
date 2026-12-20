import { describe, expect, it } from 'vitest'
import { diagramById, diagrams } from '../data/diagrams'
import { chartLayout, edgeEnds, frameAt, rectOf } from '../data/diagrams/frame'
import type { Rect } from '../data/diagrams/frame'
import { SAY_MAX, tones } from '../data/diagrams/types'
import type { ChartNode, DiagramDef, DNode } from '../data/diagrams/types'
import { gitSources } from '../data/diagrams/gitSources'
import { chapters, chapterText } from '../data/textbook'
import { refEntries } from '../data/reference'

const animIds = chapters.flatMap((c) => c.blocks.flatMap((b) => ('anim' in b ? [b.anim] : [])))
const map = (nodes: DNode[]) => new Map(nodes.map((n) => [n.id, n]))
const inside = (r: Rect, o: Rect) => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('위키 그림 연결', () => {
  it('교과서의 anim 은 모두 있는 그림이고, 모든 그림이 어딘가에 쓰여요', () => {
    for (const id of animIds) expect(diagramById[id], id).toBeDefined()
    for (const d of diagrams) expect(animIds, d.id).toContain(d.id)
    expect(new Set(diagrams.map((d) => d.id)).size).toBe(diagrams.length)
  })

  it('8-13a: 터미널 책 두 장과 인덱스 장에 그림 (인덱스는 2개)', () => {
    const of = (id: string) => chapters.find((c) => c.id === id)!.blocks.filter((b) => 'anim' in b).length
    expect(of('term-move')).toBe(1)
    expect(of('term-files')).toBe(1)
    expect(of('sql-index')).toBe(2)
  })

  it('8-13b: git · collab 책은 모든 장에 그림 (Git 그림은 엔진에서 만든 것)', () => {
    for (const c of chapters.filter((x) => x.book.id === 'git' || x.book.id === 'collab'))
      expect(
        c.blocks.some((b) => 'anim' in b),
        c.id,
      ).toBe(true)
    for (const id of gitSources.map((g) => g.id)) expect(diagramById[id]?.steps.length, id).toBeGreaterThan(1)
  })

  it('8-13c · d · e: sql · linux · incident · security · python · events · ai · dataplatform · bigdata 책도 모든 장에 그림', () => {
    for (const c of chapters.filter((x) =>
      ['sql', 'linux', 'incident', 'security', 'python', 'events', 'ai', 'dataplatform', 'bigdata'].includes(x.book.id),
    ))
      expect(
        c.blocks.some((b) => 'anim' in b),
        c.id,
      ).toBe(true)
  })

  it('검색에는 그림 설명 글만 들어가요', () => {
    const c = chapters.find((x) => x.id === 'sql-index')!
    expect(chapterText(c)).toContain('위 그림과 막대를 비교해 보세요')
    expect(chapterText(c)).not.toContain('sql-index-tree')
  })

  it('8-13f: 모든 챕터에 그림이 하나 이상', () => {
    for (const c of chapters)
      expect(
        c.blocks.some((b) => 'anim' in b),
        c.id,
      ).toBe(true)
  })

  it('8-13f: 레퍼런스 책 항목의 그림도 모두 있어요 (git 몇 개)', () => {
    const refAnims = refEntries.flatMap((e) => (e.anim ? [e.anim] : []))
    expect(refAnims.length).toBeGreaterThanOrEqual(5)
    for (const id of refAnims) expect(diagramById[id], id).toBeDefined()
  })
})

/** Every step of every diagram, checked against the picture it is applied to. */
describe.each(diagrams.map((d) => [d.id, d] as [string, DiagramDef]))('그림 %s', (_, d) => {
  it('단계마다 설명 한 줄 (80자 이내), 단계는 2개 이상', () => {
    expect(d.steps.length).toBeGreaterThanOrEqual(2)
    for (const s of d.steps) {
      expect(s.say.trim().length, s.say).toBeGreaterThan(0)
      expect(s.say.length, s.say).toBeLessThanOrEqual(SAY_MAX)
    }
  })

  it('단계가 가리키는 것은 그 순간 그림에 있어요', () => {
    for (let i = 0; i < d.steps.length; i++) {
      const s = d.steps[i]!
      const before = i ? map(frameAt(d, i - 1).nodes) : map(d.nodes)
      for (const id of s.remove ?? []) expect(before.has(id), `${i}: remove ${id}`).toBe(true)
      for (const n of s.add ?? [])
        expect(before.has(n.id) && !(s.remove ?? []).includes(n.id), `${i}: add ${n.id} 겹침`).toBe(false)
      const now = map(frameAt(d, i).nodes)
      const ids = [
        ...(s.glow ?? []),
        ...(s.dim ?? []),
        ...(s.move ?? []).map((m) => m.id),
        ...(s.bars ?? []).map((b) => b.id),
        ...(s.relabel ?? []).map((r) => r.id),
        ...(s.tone ?? []).map((t) => t.id),
        ...(s.token?.along ?? []),
        ...(s.lines ? [s.lines.node] : []),
        ...(s.chart ?? []).map((c) => c.id),
      ]
      for (const id of ids) expect(now.has(id), `${i}: ${id}`).toBe(true)
      if (s.token) expect(s.token.along.length, `${i}: token`).toBeGreaterThanOrEqual(2)
      for (const b of s.bars ?? []) expect(now.get(b.id)!.kind, `${i}: ${b.id}`).toBe('bar')
      for (const c of s.chart ?? []) expect(now.get(c.id)!.kind, `${i}: ${c.id}`).toBe('chart')
      if (s.lines) {
        const code = now.get(s.lines.node)!
        expect(code.kind).toBe('code')
        if (code.kind === 'code')
          for (const l of s.lines.lines) expect(l >= 1 && l <= code.lines.length, `${i}: 줄 ${l}`).toBe(true)
      }
      for (const m of s.move ?? []) if (m.at) expect(now.get(m.at)?.kind, `${i}: ${m.at}`).toBe('commit')
    }
  })

  it('색은 Tone 만, 선은 양 끝이 있고, 모든 것이 그림 안에 있고 상자끼리 겹치지 않아요', () => {
    for (let i = 0; i < d.steps.length; i++) {
      const f = frameAt(d, i)
      const all = map(f.nodes)
      const solid: [string, Rect][] = []
      for (const n of f.nodes) {
        if ('tone' in n && n.tone) expect(tones, n.id).toContain(n.tone)
        if (n.kind === 'edge') {
          expect(edgeEnds(n, all), `${i}: ${n.id}`).not.toBeNull()
          continue
        }
        const r = rectOf(n, all)!
        expect(r, `${i}: ${n.id}`).not.toBeNull()
        const right = n.kind === 'bar' ? r.x + r.w + 50 : r.x + r.w
        const top = n.kind === 'bar' ? r.y - 16 : r.y
        expect(r.x >= 0 && top >= 0 && right <= d.width && r.y + r.h <= d.height, `${i}: ${n.id} 밖`).toBe(true)
        if (n.kind !== 'ref') solid.push([n.id, n.kind === 'bar' ? { ...r, y: top, h: r.h + 16, w: r.w + 50 } : r])
      }
      // An area box (label at the top) holds other boxes; anything else must not touch.
      const holds = (outer: string, r: Rect) => {
        const n = all.get(outer)
        return n?.kind === 'box' && !!n.top && inside(r, rectOf(n, all)!)
      }
      for (let a = 0; a < solid.length; a++)
        for (let b = a + 1; b < solid.length; b++) {
          const [ia, ra] = solid[a]!
          const [ib, rb] = solid[b]!
          if (holds(ia, rb) || holds(ib, ra)) continue
          expect(overlap(ra, rb), `${i}: ${ia} ↔ ${ib}`).toBe(false)
        }
    }
  })
})

describe('frameAt', () => {
  const d: DiagramDef = {
    id: 't',
    title: 't',
    width: 100,
    height: 100,
    nodes: [
      { id: 'a', kind: 'box', x: 0, y: 0, w: 10, h: 10, label: 'A' },
      { id: 'n', kind: 'bar', x: 0, y: 50, w: 50, value: 0, max: 10, label: 'n' },
    ],
    steps: [
      { say: '1', glow: ['a'] },
      { say: '2', move: [{ id: 'a', x: 40 }], bars: [{ id: 'n', value: 4 }], relabel: [{ id: 'a', label: 'B' }] },
      { say: '3', add: [{ id: 'e', kind: 'edge', from: 'a', to: 'n' }], tone: [{ id: 'a', tone: 'sky' }] },
      { say: '4', remove: ['e'] },
    ],
  }

  it('더하기 · 옮기기 · 막대 · 글은 남고, 강조는 그 단계만', () => {
    expect(frameAt(d, 0).glow.has('a')).toBe(true)
    const f = frameAt(d, 2)
    expect(f.glow.size).toBe(0)
    expect(f.nodes[0]!.id).toBe('e') // edges are drawn first
    expect(f.nodes.find((n) => n.id === 'a')).toMatchObject({ x: 40, y: 0, label: 'B', tone: 'sky' })
    expect(f.nodes.find((n) => n.id === 'n')).toMatchObject({ value: 4 })
    expect(frameAt(d, 3).nodes.map((n) => n.id)).toEqual(['a', 'n'])
    // The definition itself is never changed.
    expect(d.nodes[0]).toMatchObject({ x: 0, label: 'A' })
  })

  it('그리는 순서: 선 → 담는 칸 (top) → 나머지. 나중에 생긴 칸도 안의 상자를 가리지 않아요', () => {
    const g: DiagramDef = {
      ...d,
      nodes: [{ id: 'row', kind: 'box', x: 10, y: 30, w: 20, h: 10, label: 'r' }],
      steps: [
        { say: '1' },
        {
          say: '2',
          add: [
            { id: 'area', kind: 'box', x: 0, y: 0, w: 90, h: 90, label: 'A', top: true },
            { id: 'e', kind: 'edge', from: 'row', to: 'area' },
          ],
        },
      ],
    }
    expect(frameAt(g, 1).nodes.map((n) => n.id)).toEqual(['e', 'area', 'row'])
  })

  it('범위 밖 단계 번호는 처음 · 끝으로', () => {
    expect(frameAt(d, -3).index).toBe(0)
    expect(frameAt(d, 99).index).toBe(3)
  })

  it('ref 는 commit 위에 쌓이고, commit 을 옮기면 따라가요', () => {
    const g: DNode[] = [
      { id: 'c1', kind: 'commit', x: 50, y: 80 },
      { id: 'main', kind: 'ref', at: 'c1', label: 'main' },
      { id: 'HEAD', kind: 'ref', at: 'c1', label: 'HEAD', head: true },
    ]
    const all = map(g)
    const a = rectOf(g[1]!, all)!
    const b = rectOf(g[2]!, all)!
    expect(b.y).toBeLessThan(a.y)
    expect(a.y + a.h).toBeLessThan(80 - 11)
    expect(rectOf({ id: 'x', kind: 'ref', at: 'nope', label: 'x' }, all)).toBeNull()
  })
})

describe('차트 (chart)', () => {
  const d: DiagramDef = {
    id: 'c',
    title: 'c',
    width: 300,
    height: 200,
    nodes: [
      {
        id: 'ch',
        kind: 'chart',
        x: 0,
        y: 0,
        w: 300,
        h: 160,
        title: '실패율',
        type: 'line',
        values: [1, 2, 3, 9],
        labels: ['a', 'b', 'c', 'd'],
        min: 0,
        max: 10,
        show: 2,
        lines: [{ value: 5, label: '기준', tone: 'warn' }],
      },
    ],
    steps: [
      { say: '1' },
      { say: '2', chart: [{ id: 'ch', show: 4, mark: [3] }] },
      { say: '3', chart: [{ id: 'ch', split: { at: 3, label: '배포' } }] },
    ],
  }
  const chart = (i: number) => frameAt(d, i).nodes.find((n) => n.id === 'ch') as ChartNode

  it('보이는 점은 show 만큼, 바꾼 것은 다음 단계에도 남아요', () => {
    expect(chartLayout(chart(0)).points).toHaveLength(2)
    expect(chartLayout(chart(1)).points.map((p) => p.marked)).toEqual([false, false, false, true])
    const last = chartLayout(chart(2))
    expect(last.points).toHaveLength(4)
    expect(last.points[3]!.marked).toBe(true)
    expect(last.split!.label).toBe('배포')
  })

  it('점과 기준선은 그림 칸 안에, 큰 값일수록 위에', () => {
    const l = chartLayout(chart(2))
    for (const p of l.points) {
      expect(p.x >= l.plot.x && p.x <= l.plot.x + l.plot.w).toBe(true)
      expect(p.y >= l.plot.y && p.y <= l.plot.y + l.plot.h).toBe(true)
    }
    expect(l.points[3]!.y).toBeLessThan(l.points[0]!.y)
    expect(l.lines[0]!.y).toBeLessThan(l.points[2]!.y)
    expect(l.lines[0]!.y).toBeGreaterThan(l.points[3]!.y)
    expect(l.split!.x).toBeGreaterThan(l.points[2]!.x)
    expect(l.split!.x).toBeLessThan(l.points[3]!.x)
  })
})
