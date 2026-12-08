import type { DiagramDef, DNode } from './types'

const row = (n: number, label: string): DNode => ({
  id: `r${n}`,
  kind: 'box',
  x: 400,
  y: 16 + (n - 1) * 38,
  w: 200,
  h: 30,
  label,
  tone: 'plain',
})
const rows = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']

/** Without an index: every row is read (Seq Scan). */
const sqlIndexSeq: DiagramDef = {
  id: 'sql-index-seq',
  title: '인덱스 없이: 전체 훑기 (Seq Scan)',
  width: 640,
  height: 260,
  nodes: [
    { id: 'q', kind: 'code', x: 20, y: 20, lines: ['SELECT * FROM commute_reports', "WHERE station = '강남';"] },
    row(1, '1행 · 신도림'),
    row(2, '2행 · 강남'),
    row(3, '3행 · 잠실'),
    row(4, '4행 · 홍대입구'),
    row(5, '5행 · 강남'),
    { ...row(6, '… 1,000행까지'), tone: 'muted' } as DNode,
    { id: 'read', kind: 'bar', x: 20, y: 200, w: 280, value: 0, max: 1000, label: '읽은 행' },
  ],
  steps: [
    {
      say: '인덱스가 없으면 `강남` 을 찾으려고 표를 **처음부터 끝까지** 훑어요.',
      lines: { node: 'q', lines: [2] },
    },
    {
      say: '한 행씩 꺼내 조건에 맞는지 봐요. 맞는 행은 2행 · 5행 둘뿐인데…',
      token: { along: rows, label: '확인 중' },
      glow: ['r2', 'r5'],
      bars: [{ id: 'read', value: 300 }],
    },
    {
      say: '…뒤에 또 있을지 모르니 **1,000행을 전부** 읽어야 끝나요.',
      token: { along: rows },
      glow: ['r6'],
      bars: [{ id: 'read', value: 1000 }],
    },
    {
      cmd: "EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';",
      say: '`EXPLAIN` 에 **Seq Scan** 이 보이면 이렇게 다 훑는 중이에요. 행이 늘면 그만큼 느려져요.',
      add: [
        { id: 'plan', kind: 'box', x: 20, y: 110, w: 280, h: 34, label: 'Seq Scan on commute_reports', tone: 'warn' },
      ],
      glow: ['plan', 'read'],
    },
  ],
}

/** With an index: down the tree in three hops (Index Scan). */
const sqlIndexTree: DiagramDef = {
  id: 'sql-index-tree',
  title: '인덱스로: 나무 타고 내려가기 (Index Scan)',
  width: 640,
  height: 290,
  nodes: [
    {
      id: 'ddl',
      kind: 'code',
      x: 20,
      y: 20,
      lines: ['CREATE INDEX idx_reports_station', '  ON commute_reports (station);'],
    },
    { id: 'root', kind: 'box', x: 410, y: 16, w: 110, h: 30, label: 'ㄱ ~ ㅎ', tone: 'sky' },
    { id: 'm1', kind: 'box', x: 300, y: 90, w: 90, h: 30, label: 'ㄱ ~ ㄷ' },
    { id: 'm2', kind: 'box', x: 420, y: 90, w: 90, h: 30, label: 'ㄹ ~ ㅅ' },
    { id: 'm3', kind: 'box', x: 540, y: 90, w: 90, h: 30, label: 'ㅇ ~ ㅎ' },
    { id: 'l1', kind: 'box', x: 290, y: 165, w: 80, h: 30, label: '강남' },
    { id: 'l2', kind: 'box', x: 380, y: 165, w: 80, h: 30, label: '교대' },
    { id: 'hit', kind: 'box', x: 290, y: 240, w: 150, h: 30, label: '2행 · 5행', tone: 'muted' },
    { id: 'e-r1', kind: 'edge', from: 'root', to: 'm1' },
    { id: 'e-r2', kind: 'edge', from: 'root', to: 'm2' },
    { id: 'e-r3', kind: 'edge', from: 'root', to: 'm3' },
    { id: 'e-m1', kind: 'edge', from: 'm1', to: 'l1' },
    { id: 'e-m2', kind: 'edge', from: 'm1', to: 'l2' },
    { id: 'e-hit', kind: 'edge', from: 'l1', to: 'hit', dashed: true },
    { id: 'seq', kind: 'bar', x: 20, y: 140, w: 200, value: 1000, max: 1000, label: 'Seq Scan: 읽은 행' },
    { id: 'idx', kind: 'bar', x: 20, y: 205, w: 200, value: 0, max: 1000, label: 'Index Scan: 읽은 칸' },
  ],
  steps: [
    {
      say: '`CREATE INDEX` 는 `station` 값으로 **찾아보기 나무**를 미리 만들어 둬요.',
      lines: { node: 'ddl', lines: [1, 2] },
      glow: ['root', 'm1', 'm2', 'm3', 'l1', 'l2'],
    },
    {
      say: '`강남` 은 ㄱ 으로 시작하니 맨 위에서 **왼쪽 칸**으로 내려가요.',
      token: { along: ['root', 'm1'], label: '강남' },
      glow: ['root', 'e-r1'],
      dim: ['m2', 'm3'],
      bars: [{ id: 'idx', value: 1 }],
    },
    {
      say: '다음 칸에서 `강남` 을 바로 찾아요. 다른 가지는 쳐다보지도 않아요.',
      token: { along: ['m1', 'l1'], label: '강남' },
      glow: ['m1', 'e-m1'],
      dim: ['m2', 'm3', 'l2'],
      bars: [{ id: 'idx', value: 2 }],
    },
    {
      say: '찾은 칸이 행 위치 (2행 · 5행) 를 알려 줘요. **3번** 만에 도착!',
      token: { along: ['l1', 'hit'] },
      glow: ['l1', 'hit'],
      tone: [{ id: 'hit', tone: 'sky' }],
      bars: [{ id: 'idx', value: 3 }],
    },
    {
      cmd: "EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';",
      say: '이제 **Index Scan**. 1,000 대 3. 대신 쓰기 (INSERT · UPDATE) 는 나무도 고치느라 조금 느려요.',
      glow: ['seq', 'idx'],
    },
  ],
}

export const sqlDiagrams: DiagramDef[] = [sqlIndexSeq, sqlIndexTree]
