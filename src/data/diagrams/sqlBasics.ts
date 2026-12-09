import { ids, rows, rowY } from './helpers'
import type { DiagramDef, DNode } from './types'

const header = (id: string, x: number, y: number, w: number, label: string): DNode => ({
  id,
  kind: 'box',
  x,
  y,
  w,
  h: 28,
  label,
  tone: 'dark',
})

/** The order a SELECT really runs in: FROM → WHERE → SELECT → ORDER BY → LIMIT. */
const sqlSelect: DiagramDef = {
  id: 'sql-select',
  title: 'SELECT 가 실제로 도는 순서',
  width: 640,
  height: 240,
  nodes: [
    {
      id: 'q',
      kind: 'code',
      x: 16,
      y: 20,
      lines: ['SELECT station, pm10', 'FROM commute_reports', 'WHERE pm10 >= 50', 'ORDER BY pm10 DESC', 'LIMIT 2;'],
    },
    header('h', 300, 20, 320, 'id · station · pm10'),
    ...rows('r', 300, 56, 320, [
      '1 · 강남 · 80',
      '2 · 잠실 · 30',
      '3 · 홍대입구 · 120',
      '4 · 신도림 · 55',
      '5 · 교대 · 20',
    ]),
  ],
  steps: [
    {
      say: '쓰는 순서와 도는 순서가 달라요. 먼저 `FROM` 으로 표를 가져와요.',
      lines: { node: 'q', lines: [2] },
      glow: ['h'],
    },
    {
      say: '`WHERE` 가 행마다 조건을 봐요. 30 · 20 인 행은 탈락이에요.',
      lines: { node: 'q', lines: [3] },
      token: { along: ids('r', 5), label: 'pm10 >= 50 ?' },
      tone: [
        { id: 'r2', tone: 'warn' },
        { id: 'r5', tone: 'warn' },
      ],
    },
    {
      say: '걸러진 행은 빠지고 3행이 남아요.',
      lines: { node: 'q', lines: [3] },
      remove: ['r2', 'r5'],
      move: [
        { id: 'r3', y: rowY(56, 1) },
        { id: 'r4', y: rowY(56, 2) },
      ],
    },
    {
      say: '`SELECT station, pm10` 은 보여 줄 **열**을 골라요. 행이 아니라 열이에요.',
      lines: { node: 'q', lines: [1] },
      relabel: [
        { id: 'h', label: 'station · pm10' },
        { id: 'r1', label: '강남 · 80' },
        { id: 'r3', label: '홍대입구 · 120' },
        { id: 'r4', label: '신도림 · 55' },
      ],
      glow: ['h'],
    },
    {
      say: '`ORDER BY pm10 DESC` 로 큰 값부터 줄을 세워요.',
      lines: { node: 'q', lines: [4] },
      move: [
        { id: 'r3', y: rowY(56, 0) },
        { id: 'r1', y: rowY(56, 1) },
      ],
      glow: ['r3'],
    },
    {
      say: '`LIMIT 2` 로 앞 2줄만. 미세먼지가 가장 나쁜 역 2곳이에요.',
      lines: { node: 'q', lines: [5] },
      remove: ['r4'],
      glow: ['r3', 'r1'],
    },
  ],
}

/** GROUP BY gathers rows into groups; HAVING filters the groups afterwards. */
const groupSlot = (gx: number, k: number) => ({ x: gx + 10, y: 138 + k * 34 })
const sqlGroup: DiagramDef = {
  id: 'sql-group',
  title: '묶어서 세기: GROUP BY · HAVING',
  width: 640,
  height: 320,
  nodes: [
    {
      id: 'q',
      kind: 'code',
      x: 16,
      y: 10,
      lines: ['SELECT member_id, count(*)', 'FROM commute_reports', 'GROUP BY member_id', 'HAVING count(*) >= 2;'],
    },
    ...rows('r', 16, 110, 110, [
      '제보 1 · 회원 7',
      '제보 2 · 회원 3',
      '제보 3 · 회원 7',
      '제보 4 · 회원 9',
      '제보 5 · 회원 3',
      '제보 6 · 회원 7',
    ]),
  ],
  steps: [
    { say: '제보 6행이에요. 같은 회원이 여러 번 제보했어요.', lines: { node: 'q', lines: [2] } },
    {
      say: '`GROUP BY member_id` 는 같은 회원의 행을 한 **그룹**으로 모아요.',
      lines: { node: 'q', lines: [3] },
      add: [
        { id: 'g7', kind: 'box', x: 210, y: 110, w: 130, h: 150, label: '회원 7', tone: 'muted', top: true },
        { id: 'g3', kind: 'box', x: 355, y: 110, w: 130, h: 150, label: '회원 3', tone: 'muted', top: true },
        { id: 'g9', kind: 'box', x: 500, y: 110, w: 130, h: 150, label: '회원 9', tone: 'muted', top: true },
      ],
      move: [
        { id: 'r1', ...groupSlot(210, 0) },
        { id: 'r3', ...groupSlot(210, 1) },
        { id: 'r6', ...groupSlot(210, 2) },
        { id: 'r2', ...groupSlot(355, 0) },
        { id: 'r5', ...groupSlot(355, 1) },
        { id: 'r4', ...groupSlot(500, 0) },
      ],
    },
    {
      say: '`count(*)` 가 그룹마다 행을 세요. 결과는 **그룹 하나당 한 줄**이에요.',
      lines: { node: 'q', lines: [1] },
      relabel: [
        { id: 'g7', label: '회원 7 · count 3' },
        { id: 'g3', label: '회원 3 · count 2' },
        { id: 'g9', label: '회원 9 · count 1' },
      ],
      glow: ['g7', 'g3', 'g9'],
    },
    {
      say: '`HAVING count(*) >= 2` 는 묶은 **뒤** 그룹을 걸러요. 회원 9 는 탈락.',
      lines: { node: 'q', lines: [4] },
      tone: [{ id: 'g9', tone: 'warn' }],
    },
    {
      say: '`WHERE` 는 묶기 **전** 행을, `HAVING` 은 묶은 **뒤** 그룹을 걸러요.',
      remove: ['g9', 'r4'],
      glow: ['g7', 'g3'],
    },
  ],
}

/** INSERT · UPDATE · DELETE, and DELETE without WHERE. */
const sqlChange: DiagramDef = {
  id: 'sql-change',
  title: '바꾸기와 WHERE 없는 DELETE',
  width: 640,
  height: 200,
  nodes: [
    { id: 'cnt', kind: 'box', x: 20, y: 20, w: 180, h: 40, label: '행 3개', tone: 'sky' },
    header('h', 240, 20, 380, 'id · name · grade'),
    ...rows('m', 240, 56, 380, ['1 · 김하늘 · 일반', '2 · 문재현 · VIP', '3 · 강보라 · 일반']),
  ],
  steps: [
    { say: '`members` 표에 3행이 있어요. 바꾸는 명령 셋을 차례로 봐요.', glow: ['cnt'] },
    {
      cmd: "INSERT INTO members (id, name) VALUES (999, '홍길동');",
      say: '`INSERT` 는 새 행을 **더해요**.',
      add: [{ id: 'm4', kind: 'box', x: 240, y: rowY(56, 3), w: 380, h: 28, label: '999 · 홍길동 · 일반' }],
      relabel: [{ id: 'cnt', label: '행 4개' }],
      glow: ['m4'],
    },
    {
      cmd: "UPDATE members SET grade = 'VIP' WHERE id = 999;",
      say: '`UPDATE … WHERE` 는 조건에 맞는 행의 **칸만** 바꿔요.',
      relabel: [{ id: 'm4', label: '999 · 홍길동 · VIP' }],
      glow: ['m4'],
    },
    {
      cmd: 'DELETE FROM members WHERE id = 999;',
      say: '`DELETE … WHERE` 는 맞는 행만 지워요.',
      remove: ['m4'],
      relabel: [{ id: 'cnt', label: '행 3개' }],
    },
    {
      cmd: 'DELETE FROM members;',
      say: '**WHERE 가 없으면?** 조건이 없으니 **모든 행**이 대상이에요.',
      tone: ['m1', 'm2', 'm3'].map((id) => ({ id, tone: 'warn' as const })),
    },
    {
      say: '전부 사라졌어요. 먼저 같은 WHERE 로 `SELECT` 해서 몇 행인지 봐요.',
      remove: ['m1', 'm2', 'm3'],
      relabel: [{ id: 'cnt', label: '행 0개' }],
      tone: [{ id: 'cnt', tone: 'warn' }],
      glow: ['cnt'],
    },
  ],
}

/** A transaction rolls back; a committed mistake is restored from the backup table. */
const restoreRow = (n: number) => ({ id: `m${n}`, kind: 'box' as const, x: 30, w: 272, h: 28 })
const sqlRestore: DiagramDef = {
  id: 'sql-restore',
  title: '트랜잭션과 백업 표',
  width: 640,
  height: 240,
  nodes: [
    { id: 'tbl', kind: 'box', x: 16, y: 16, w: 300, h: 150, label: 'members', tone: 'muted', top: true },
    { ...restoreRow(1), y: rowY(50, 0), label: '41 · 김하늘' },
    { ...restoreRow(2), y: rowY(50, 1), label: '42 · 문재현' },
    { ...restoreRow(3), y: rowY(50, 2), label: '43 · 강보라' },
    { id: 'bak', kind: 'box', x: 340, y: 16, w: 284, h: 150, label: 'members_backup', tone: 'muted', top: true },
    ...rows('b', 354, 50, 256, ['41 · 김하늘', '42 · 문재현', '43 · 강보라']),
    { id: 'cnt', kind: 'box', x: 16, y: 186, w: 300, h: 34, label: 'count = 3' },
  ],
  steps: [
    {
      cmd: 'BEGIN;',
      say: '무서운 작업은 `BEGIN` 부터. 안의 변경은 `COMMIT` 전까지 **확정이 아니에요**.',
      relabel: [{ id: 'tbl', label: 'members (트랜잭션 안)' }],
      tone: [{ id: 'tbl', tone: 'sky' }],
    },
    {
      cmd: 'DELETE FROM members WHERE id = 42;',
      say: 'id 42 를 지웠어요. 아직은 나만 보는 **임시** 변경이에요.',
      remove: ['m2'],
      move: [{ id: 'm3', y: rowY(50, 1) }],
    },
    {
      cmd: 'SELECT count(*) FROM members;',
      say: '`SELECT` 로 확인해요. 생각과 다르면 아직 되돌릴 수 있어요.',
      relabel: [{ id: 'cnt', label: 'count = 2' }],
      glow: ['cnt'],
    },
    {
      cmd: 'ROLLBACK;',
      say: '`ROLLBACK` 하면 `BEGIN` 전으로 **원래대로**. 맞으면 `COMMIT` 으로 확정해요.',
      add: [{ ...restoreRow(2), y: rowY(50, 1), label: '42 · 문재현' }],
      move: [{ id: 'm3', y: rowY(50, 2) }],
      relabel: [
        { id: 'cnt', label: 'count = 3' },
        { id: 'tbl', label: 'members' },
      ],
      tone: [{ id: 'tbl', tone: 'muted' }],
      glow: ['m2'],
    },
    {
      cmd: 'DELETE FROM members WHERE id = 42;  COMMIT;',
      say: '이번엔 `COMMIT` 까지 했어요. 확정이라 `ROLLBACK` 으로는 못 돌려요.',
      remove: ['m2'],
      move: [{ id: 'm3', y: rowY(50, 1) }],
      relabel: [{ id: 'cnt', label: 'count = 2' }],
      tone: [{ id: 'cnt', tone: 'warn' }],
    },
    {
      cmd: 'INSERT INTO members SELECT * FROM members_backup WHERE id = 42;',
      say: '그럴 땐 **백업 표**에서 그 행을 골라 다시 넣어요.',
      add: [{ ...restoreRow(2), y: rowY(50, 1), label: '42 · 문재현' }],
      move: [{ id: 'm3', y: rowY(50, 2) }],
      relabel: [{ id: 'cnt', label: 'count = 3' }],
      tone: [{ id: 'cnt', tone: 'plain' }],
      token: { along: ['b2', 'm2'] },
      glow: ['b2', 'm2'],
    },
  ],
}

/** UPDATE … FROM: audit rows find their member and write the old value back. */
const sqlUpdateFrom: DiagramDef = {
  id: 'sql-update-from',
  title: '이력 표로 되돌리기: UPDATE … FROM',
  width: 640,
  height: 190,
  nodes: [
    header('mh', 16, 20, 250, 'members (사고 뒤)'),
    ...rows('m', 16, 56, 250, ['1 · 김하늘 · 일반', '2 · 문재현 · 일반', '3 · 강보라 · 일반']),
    header('ah', 330, 20, 294, 'grade_audit (이력)'),
    ...rows('a', 330, 56, 294, [
      '회원 2 · 예전 VIP · jihoon',
      '회원 3 · 예전 VIP · jihoon',
      '회원 3 · 예전 일반 · bora',
    ]),
  ],
  steps: [
    {
      say: '사고로 등급이 `일반` 이 됐어요. 이력 표에 **예전 값**이 남아 있어요.',
      tone: [
        { id: 'm2', tone: 'warn' },
        { id: 'm3', tone: 'warn' },
      ],
    },
    {
      cmd: 'UPDATE members m SET grade = a.old_grade FROM grade_audit a',
      say: '`UPDATE … FROM` 은 이력 표와 **이어 붙여** 그 값으로 고쳐요.',
      add: [
        { id: 'e1', kind: 'edge', from: 'a1', to: 'm2', dashed: true },
        { id: 'e2', kind: 'edge', from: 'a2', to: 'm3', dashed: true },
        { id: 'e3', kind: 'edge', from: 'a3', to: 'm3', dashed: true },
      ],
      glow: ['e1', 'e2', 'e3'],
    },
    {
      cmd: "WHERE a.member_id = m.id AND a.changed_by = 'jihoon';",
      say: "`changed_by = 'jihoon'` 으로 **이번 사고 줄만** 골라요.",
      remove: ['e3'],
      dim: ['a3'],
      glow: ['a1', 'a2'],
    },
    {
      say: '짝을 찾은 줄의 예전 값이 본 표의 칸을 **덮어써요**.',
      relabel: [
        { id: 'm2', label: '2 · 문재현 · VIP' },
        { id: 'm3', label: '3 · 강보라 · VIP' },
      ],
      tone: [
        { id: 'm2', tone: 'sky' },
        { id: 'm3', tone: 'sky' },
      ],
      token: { along: ['a1', 'm2'] },
      glow: ['m2', 'm3'],
    },
    {
      say: '조건이 없었다면 회원 3 은 이력 줄이 둘이라 **어느 값이 들어갈지 몰라요**.',
      add: [{ id: 'e3', kind: 'edge', from: 'a3', to: 'm3', dashed: true }],
      tone: [{ id: 'a3', tone: 'warn' }],
      glow: ['a2', 'a3', 'm3'],
      dim: ['m1', 'm2', 'a1'],
    },
  ],
}

/** JOIN keeps pairs; LEFT JOIN keeps every left row and fills NULL. */
const sqlJoin: DiagramDef = {
  id: 'sql-join',
  title: 'JOIN 과 LEFT JOIN',
  width: 640,
  height: 320,
  nodes: [
    header('rh', 16, 16, 250, 'commute_reports (r)'),
    ...rows('r', 16, 50, 250, ['강남 · member_id 1', '잠실 · member_id 2', '홍대 · member_id 9']),
    header('mh', 374, 16, 250, 'members (m)'),
    ...rows('m', 374, 50, 250, ['id 1 · VIP', 'id 2 · 일반', 'id 3 · 일반']),
  ],
  steps: [
    { say: '제보 표와 회원 표. 제보의 `member_id` 가 회원의 `id` 를 가리켜요.' },
    {
      cmd: 'SELECT r.station, m.grade FROM commute_reports r JOIN members m ON m.id = r.member_id;',
      say: '`ON m.id = r.member_id`: 같은 키끼리 선이 이어져요. 9번은 짝이 없어요.',
      add: [
        { id: 'e1', kind: 'edge', from: 'r1', to: 'm1' },
        { id: 'e2', kind: 'edge', from: 'r2', to: 'm2' },
      ],
      glow: ['e1', 'e2'],
      dim: ['r3', 'm3'],
    },
    {
      say: '`JOIN` 은 양쪽에 **짝이 있는 행만** 남겨요. 홍대 제보는 빠졌어요.',
      add: [
        { id: 'xh', kind: 'box', x: 130, y: 175, w: 380, h: 28, label: '결과 (JOIN)', tone: 'dark' },
        ...rows('x', 130, 209, 380, ['강남 · VIP', '잠실 · 일반']),
      ],
      token: { along: ['r1', 'm1'], count: 2 },
      glow: ['x1', 'x2'],
    },
    {
      cmd: '… FROM commute_reports r LEFT JOIN members m ON m.id = r.member_id;',
      say: '`LEFT JOIN` 은 왼쪽 행을 **모두** 남기고, 짝이 없으면 **NULL** 로 채워요.',
      add: [{ id: 'x3', kind: 'box', x: 130, y: rowY(209, 2), w: 380, h: 28, label: '홍대 · NULL', tone: 'muted' }],
      relabel: [{ id: 'xh', label: '결과 (LEFT JOIN)' }],
      glow: ['x3', 'r3'],
    },
    {
      cmd: '… WHERE m.id IS NULL;',
      say: '`WHERE m.id IS NULL` 이면 **짝 없는 제보**만 남아요.',
      dim: ['x1', 'x2'],
      tone: [{ id: 'x3', tone: 'sky' }],
      glow: ['x3'],
    },
  ],
}

export const sqlBasicDiagrams: DiagramDef[] = [sqlSelect, sqlGroup, sqlChange, sqlRestore, sqlUpdateFrom, sqlJoin]
