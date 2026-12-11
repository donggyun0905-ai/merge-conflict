import { describe, expect, it } from 'vitest'
import { MermaidError, layoutDiagram, linked, nodesLabelled, parseMermaid, reaches, render } from '../docs/mermaid'
import type { FlowLayout, Flowchart, Sequence } from '../docs/mermaid'

const FLOW = `flowchart TD
  %% 새벽 배치
  start([새벽 5시]) --> read[복제 DB 에서 어제 주문 읽기]
  read --> check{주문이 있나?}
  check -->|없음| alert[담당자에게 알림]
  check -->|있음| agg[매출 집계] --> save[(daily_sales 저장)]
  save -.-> dash[대시보드 새로 고침]
`

describe('Mermaid 흐름도', () => {
  it('상자 모양 · 화살표 · 라벨 · 이어 쓰기', () => {
    const c = parseMermaid(FLOW) as Flowchart
    expect(c.direction).toBe('TD')
    expect(c.nodes.map((n) => [n.id, n.shape])).toEqual([
      ['start', 'stadium'],
      ['read', 'rect'],
      ['check', 'diamond'],
      ['alert', 'rect'],
      ['agg', 'rect'],
      ['save', 'db'],
      ['dash', 'rect'],
    ])
    expect(c.edges.filter((e) => e.from === 'check').map((e) => e.label)).toEqual(['없음', '있음'])
    expect(c.edges.find((e) => e.to === 'dash')!.style).toBe('dotted')
    expect(reaches(c, '새벽', '대시보드')).toBe(true)
    expect(reaches(c, '대시보드', '새벽')).toBe(false)
    expect(linked(c, '집계', 'daily_sales')).toBe(true)
  })

  it('subgraph · & · -- 라벨 --> · graph LR', () => {
    const c = parseMermaid(`graph LR
  subgraph svc [서비스]
    web[웹 서버] -- 요청 --> api[API]
  end
  subgraph data [데이터]
    db[(주문 DB)]
    replica[(복제 DB)]
  end
  api & web --> db
  db ==> replica`) as Flowchart
    expect(c.direction).toBe('LR')
    expect(c.groups.map((g) => g.label)).toEqual(['서비스', '데이터'])
    expect(nodesLabelled(c, '복제')[0]!.group).toBe('data')
    expect(c.edges.find((e) => e.from === 'web' && e.to === 'api')!.label).toBe('요청')
    expect(c.edges.filter((e) => e.to === 'db')).toHaveLength(2)
    expect(c.edges.at(-1)!.style).toBe('thick')
  })

  it('틀린 글은 진짜 mermaid 처럼 줄 번호와 함께 알려 줘요', () => {
    const err = (t: string) => {
      try {
        parseMermaid(t)
      } catch (e) {
        return e as MermaidError
      }
      throw new Error('통과하면 안 됨')
    }
    expect(err('A --> B').message).toMatch(/^Parse error on line 1: 첫 줄은 그림 종류/)
    expect(err('flowchart TD\n  A[열기 --> B').line).toBe(2)
    expect(err('flowchart TD\n  A --> ').reason).toMatch(/이어질 상자/)
    expect(err('flowchart TD\n  A >> B').reason).toMatch(/화살표/)
    expect(err('flowchart TD\n subgraph x\n A').reason).toMatch(/end/)
    expect(err('flowchart XY').line).toBe(1)
  })

  it('배치: 층마다 위에서 아래로, 겹치지 않고, 묶음은 안의 상자를 감싸요', () => {
    const l = layoutDiagram(parseMermaid(FLOW)) as FlowLayout
    const at = (id: string) => l.nodes.find((n) => n.id === id)!
    expect(at('read').y).toBeGreaterThan(at('start').y)
    expect(at('agg').y).toBeGreaterThan(at('check').y)
    for (const a of l.nodes)
      for (const b of l.nodes)
        if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
    for (const n of l.nodes) {
      expect(n.x + n.w).toBeLessThanOrEqual(l.width)
      expect(n.y + n.h).toBeLessThanOrEqual(l.height)
    }
    const lr = layoutDiagram(parseMermaid('flowchart LR\n subgraph g [묶음]\n a --> b\n end\n b --> c')) as FlowLayout
    const g = lr.groups[0]!
    for (const id of ['a', 'b']) {
      const n = lr.nodes.find((x) => x.id === id)!
      expect(n.x >= g.x && n.y >= g.y && n.x + n.w <= g.x + g.w && n.y + n.h <= g.y + g.h).toBe(true)
    }
    expect(lr.nodes.find((x) => x.id === 'c')!.x).toBeGreaterThan(lr.nodes.find((x) => x.id === 'b')!.x)
  })

  it('돌아오는 화살표 (반복) 가 있어도 그려요', () => {
    const r = render('flowchart TD\n a --> b --> c\n c -->|다시| a\n a --> a')
    expect('svg' in r && r.svg).toContain('<svg')
  })
})

describe('Mermaid 시퀀스', () => {
  const SEQ = `sequenceDiagram
  autonumber
  actor U as 사용자
  participant App as 앱
  participant API
  U->>App: 로그인 누름
  App->>API: POST /login
  alt 비밀번호 맞음
    API-->>App: 200 토큰
  else 틀림
    API-->>App: 401
  end
  Note over App,API: HTTPS
  App-->>U: 화면 이동`

  it('참가자 · 메시지 · 응답 · alt/else/end · Note', () => {
    const s = parseMermaid(SEQ) as Sequence
    expect(s.participants.map((p) => [p.id, p.label, p.actor])).toEqual([
      ['U', '사용자', true],
      ['App', '앱', false],
      ['API', 'API', false],
    ])
    const msgs = s.items.filter((i) => i.t === 'msg')
    expect(msgs).toHaveLength(5)
    expect(msgs.filter((m) => m.t === 'msg' && m.reply)).toHaveLength(3)
    const r = render(SEQ)
    expect('svg' in r && r.svg).toContain('1. 로그인 누름')
  })

  it('틀린 줄', () => {
    expect(() => parseMermaid('sequenceDiagram\n A->>B 글')).toThrow(/":" 뒤에 글/)
    expect(() => parseMermaid('sequenceDiagram\n loop 매일\n A->>B: x')).toThrow(/end/)
  })
})

describe('SVG', () => {
  it('글자는 이스케이프해요', () => {
    const r = render('flowchart TD\n a["<b>&"] --> b')
    expect('svg' in r && r.svg).toContain('&lt;b&gt;&amp;')
  })
})
