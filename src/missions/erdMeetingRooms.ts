import { checkDbml } from '../erd/check'
import { pkOf } from '../erd/dbml'
import type { ErdModel } from '../erd/dbml'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dbForeignKeys, linked, tablesExist } from './training/erd'
import type { MissionDef } from './types'

/**
 * 주니어 업무 · 회의실 예약 ERD: a feature spec (기획서) comes in, and the data model is the first
 * thing built, as at a real company. 1) the tables the spec names, each with a key; 2) the lines
 * between them, required ones not null, the many-to-many attendees as a junction table, `erd check`
 * clean; 3) the DDL kept as a migration file for review (Flyway's V1__ naming) and applied.
 */
export const ERD_DIR = `${HOME}/erd`
export const SPEC = `${HOME}/specs/meeting-rooms.md`
export const ROOMS_DBML = `${ERD_DIR}/meeting_rooms.dbml`
export const MIGRATION = `${ERD_DIR}/V1__meeting_rooms.sql`
export const ROOM_TABLES = ['employees', 'rooms', 'reservations', 'reservation_attendees'] as const

const SPEC_TEXT = `# 회의실 예약 기능 기획서 (v1.0)

작성: 경영지원팀 · 데이터 설계 리뷰: 데이터팀 윤성호

## 배경

회의실 예약을 공유 엑셀로 하다 보니 같은 시간에 두 팀이 들어오는 일이 잦아요.
사내 포털에 예약 기능을 만들어요. 화면보다 데이터 모델 (ERD) 을 먼저 정하고 리뷰를 받아요.

## 요구사항

1. 회의실: 이름 (회의실끼리 겹치지 않음), 층, 정원
2. 직원: 이름, 팀 (ERD 초안에 이미 있어요)
3. 예약: 어느 회의실을, 누가 (주최자), 언제부터 언제까지, 회의 제목
   - 예약은 회의실과 주최자 없이는 있을 수 없어요.
4. 참석자: 한 예약에 직원 여러 명이 오고, 한 직원은 여러 예약에 참석해요.

## 표 · 열 이름 (백엔드와 맞춘 이름, 이대로 써 주세요)

| 표                    | 열                                                           |
| --------------------- | ------------------------------------------------------------ |
| employees             | id, name, team                                               |
| rooms                 | id, name (겹치지 않음), floor, capacity                      |
| reservations          | id, room_id, organizer_id, title, starts_at, ends_at         |
| reservation_attendees | reservation_id, employee_id                                  |

## 산출물

- ERD: ~/erd/meeting_rooms.dbml  (erd check 가 "문제 없음")
- 마이그레이션: ~/erd/V1__meeting_rooms.sql  (erd sql 결과를 저장, 코드 리뷰에 올림)
- 개발 DB 에 적용 (erd apply)
`

export const ROOMS_START = `// 회의실 예약 ERD 초안. 기획서: ~/specs/meeting-rooms.md
Table employees {
  id integer [pk, increment]
  name varchar [not null]
  team varchar [not null]
}
`

async function prepare(disk: Disk) {
  await disk.mkdirp(`${HOME}/specs`)
  await disk.mkdirp(ERD_DIR)
  await disk.writeText(SPEC, SPEC_TEXT)
  if (!(await disk.exists(ROOMS_DBML))) await disk.writeText(ROOMS_DBML, ROOMS_START)
}

async function read(ws: Workspace) {
  const text = await ws.disk.readText(ROOMS_DBML).catch(() => null)
  return text === null ? null : checkDbml(text)
}

const NEED: Record<(typeof ROOM_TABLES)[number], string[]> = {
  employees: ['id', 'name', 'team'],
  rooms: ['id', 'name', 'floor', 'capacity'],
  reservations: ['id', 'room_id', 'organizer_id', 'title', 'starts_at', 'ends_at'],
  reservation_attendees: ['reservation_id', 'employee_id'],
}

/** What is still missing from the tables the spec names (empty: all there). */
export function missingTables(m: ErdModel): string[] {
  const out: string[] = []
  for (const [name, cols] of Object.entries(NEED)) {
    const t = m.tables.find((x) => x.name === name)
    if (!t) {
      out.push(`표 ${name}`)
      continue
    }
    for (const c of cols) if (!t.columns.some((x) => x.name === c)) out.push(`${name}.${c}`)
    if (!pkOf(t).length) out.push(`${name} 의 PK`)
  }
  const name = m.tables.find((t) => t.name === 'rooms')?.columns.find((c) => c.name === 'name')
  if (name && !name.unique) out.push('rooms.name 의 unique (회의실 이름은 겹치지 않음)')
  return out
}

const LINES: [string, string, string][] = [
  ['reservations', 'room_id', 'rooms'],
  ['reservations', 'organizer_id', 'employees'],
  ['reservation_attendees', 'reservation_id', 'reservations'],
  ['reservation_attendees', 'employee_id', 'employees'],
]

/** Lines still missing or not required (empty: all there). */
export function missingLines(m: ErdModel): string[] {
  const out: string[] = []
  for (const [from, col, to] of LINES) {
    if (!linked(m, from, col, to)) out.push(`${from}.${col} > ${to}.id`)
    const t = m.tables.find((x) => x.name === from)
    const c = t?.columns.find((x) => x.name === col)
    if (t && c && !c.notNull && !pkOf(t).includes(col)) out.push(`${from}.${col} 의 not null`)
  }
  return out
}

async function designOk(ws: Workspace) {
  const r = await read(ws)
  return !!r && !r.findings.some((f) => f.level === 'error') && !missingTables(r.model).length
}

async function linesOk(ws: Workspace) {
  const r = await read(ws)
  return !!r && !r.findings.length && !missingLines(r.model).length && !r.model.refs.some((x) => x.kind === '<>')
}

async function migratedOk(ws: Workspace) {
  const sql = await ws.disk.readText(MIGRATION).catch(() => '')
  if (!/create table reservation_attendees/i.test(sql) || !/foreign key/i.test(sql)) return false
  if (!(await tablesExist(ws.db, ROOM_TABLES))) return false
  const fks = await dbForeignKeys(ws.db, ROOM_TABLES)
  const has = (child: string, parent: string) => (fks.get(child) ?? []).includes(parent)
  return LINES.every(([from, , to]) => has(from, to))
}

const ROOMS_DONE = `// 회의실 예약 ERD. 기획서: ~/specs/meeting-rooms.md
Table employees {
  id integer [pk, increment]
  name varchar [not null]
  team varchar [not null]
}

Table rooms {
  id integer [pk, increment]
  name varchar [unique, not null]
  floor integer [not null]
  capacity integer [not null]
}

Table reservations {
  id integer [pk, increment]
  room_id integer [not null]
  organizer_id integer [not null]
  title varchar [not null]
  starts_at timestamp [not null]
  ends_at timestamp [not null]
}

Table reservation_attendees {
  reservation_id integer [not null]
  employee_id integer [not null]

  indexes {
    (reservation_id, employee_id) [pk]
  }
}
`
const ROOMS_REFS = `
Ref: reservations.room_id > rooms.id
Ref: reservations.organizer_id > employees.id
Ref: reservation_attendees.reservation_id > reservations.id [delete: cascade]
Ref: reservation_attendees.employee_id > employees.id
`

export const erdMeetingRooms: MissionDef = {
  id: 'erd-meeting-rooms',
  title: '회의실 예약 기능: ERD 설계하고 표 만들기',
  summary:
    '기획서 (~/specs/meeting-rooms.md) 를 읽고 ~/erd/meeting_rooms.dbml 에 표 · 키 · 관계를 설계한다. 검사를 통과하면 SQL 을 마이그레이션 파일로 남기고 개발 DB 에 적용한다.',
  rank: '주니어',
  skill: 'SQL · ERD',
  service: '사내 포털',
  from: 'angel',
  chapter: 'erd-basics',
  names: ['~/erd/meeting_rooms.dbml', '~/erd/V1__meeting_rooms.sql', ...ROOM_TABLES],
  parSeconds: 900,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,
  async setupDb(db) {
    await db.exec(`DROP TABLE IF EXISTS ${[...ROOM_TABLES].reverse().join(', ')} CASCADE;`)
  },

  steps: [
    {
      id: 'tables',
      label: '기획서의 표 4개와 열을 ERD 에 (표마다 PK, rooms.name 은 unique)',
      hint: '`cat ~/specs/meeting-rooms.md` 의 "표 · 열 이름" 표대로 `~/erd/meeting_rooms.dbml` 에 Table 을 더해요. 참석자 표 reservation_attendees 는 (reservation_id, employee_id) 를 합친 복합 키가 PK 예요.',
      gui: '바탕화면 **ERD 편집기** → `열기` 에 `~/erd/meeting_rooms.dbml` → `+ 표` 로 rooms · reservations · reservation_attendees → 표를 누르고 속성에서 `+ 열` (PK · not null · unique 체크) → `저장`.',
      check: designOk,
      async stuck(ws) {
        const r = await read(ws)
        if (!r) return null
        const miss = missingTables(r.model)
        return miss.length && miss.length <= 4 ? `기획서와 비교하면 아직 없어요: ${miss.join(', ')}` : null
      },
    },
    {
      id: 'lines',
      label: '관계 4개 (FK 는 not null), 다대다는 참석자 표로, erd check 문제 없음',
      hint: '`Ref: reservations.room_id > rooms.id`, `Ref: reservations.organizer_id > employees.id`, 참석자 표에서 reservations · employees 로 하나씩. 기획서에 "회의실 · 주최자 없이는 없다" 고 했으니 FK 는 not null (그림에서 선택 o 가 아니라 필수 |).',
      gui: 'ERD 편집기 → `관계 잇기` 로 FK 열 → 가리킬 표의 id 를 차례로 4번 → 아래 검사가 "문제 없음" 이면 `저장`.',
      check: linesOk,
      async stuck(ws) {
        const r = await read(ws)
        if (!r) return null
        if (r.model.refs.some((x) => x.kind === '<>'))
          return '`<>` 다대다 선은 표로 못 만들어요. 참석자 표 (reservation_attendees) 의 1:N 두 개로 바꿔요.'
        const miss = missingLines(r.model)
        if (miss.length && miss.length <= 4) return `아직 없는 것: ${miss.join(', ')}`
        if (r.findings.length) return `\`erd check ~/erd/meeting_rooms.dbml\` 에 남은 것: ${r.findings[0]!.message}`
        return null
      },
    },
    {
      id: 'migrate',
      label: 'SQL 을 ~/erd/V1__meeting_rooms.sql 로 저장하고 개발 DB 에 적용',
      hint: '`erd sql ~/erd/meeting_rooms.dbml > ~/erd/V1__meeting_rooms.sql` 로 마이그레이션 파일을 남기고 (리뷰 받을 것), `erd apply ~/erd/meeting_rooms.dbml`.',
      gui: 'ERD 편집기 → 아래 `SQL` 탭 → `SQL 파일로 저장` 에 `~/erd/V1__meeting_rooms.sql` → `DB 에 적용`.',
      check: migratedOk,
    },
  ],

  solution: [
    {
      title: '기획서 읽고 표 그리기',
      commands: ['cat ~/specs/meeting-rooms.md', 'erd show ~/erd/meeting_rooms.dbml'],
      edit: { file: ROOMS_DBML, find: ROOMS_START, replace: ROOMS_DONE },
      text: '명사가 표가 돼요 (회의실 · 직원 · 예약 · 참석). 예약은 "언제 · 누가 · 어디서" 가 모인 사건이라 표 하나, 참석자는 예약과 직원 사이의 다대다라서 중간 표예요.',
    },
    {
      title: '관계 잇기',
      commands: [
        ...ROOMS_REFS.trim()
          .split('\n')
          .map((l) => `echo '${l}' >> ~/erd/meeting_rooms.dbml`),
        'erd check ~/erd/meeting_rooms.dbml',
      ],
      text: 'FK 는 N 쪽 (예약 · 참석자) 이 가져요. 예약이 지워지면 참석자 줄도 같이 지우려면 [delete: cascade]. 회의실이나 직원은 예약이 있으면 못 지우게 두었어요.',
    },
    {
      title: '마이그레이션 파일 · 적용',
      commands: [
        'erd sql ~/erd/meeting_rooms.dbml > ~/erd/V1__meeting_rooms.sql',
        'erd apply ~/erd/meeting_rooms.dbml',
      ],
      text: '실무에선 표를 손으로 만들지 않고 V1__, V2__ 처럼 번호 붙은 마이그레이션 파일로 남겨 코드 리뷰를 받은 뒤 배포 때 차례로 적용해요 (Flyway · Liquibase).',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '경영지원팀에서 회의실 예약 기능 기획서가 왔어요! `~/specs/meeting-rooms.md` 예요. 화면 만들기 전에 ERD 부터 그려서 {{sungho}} 님 리뷰를 받아요. 초안은 `~/erd/meeting_rooms.dbml`.',
      },
    ],
    steps: {
      tables: [
        {
          from: 'sungho',
          text: '표는 다 있네요… 이제 선이에요. 기획서에 "회의실과 주최자 없이는 없다" 고 했죠? 그럼 그 FK 는 not null 이에요.',
        },
      ],
      lines: [
        {
          from: 'sungho',
          text: '리뷰 통과예요. SQL 은 마이그레이션 파일로 남겨야 다른 사람 DB 에도 똑같이 만들어져요: `~/erd/V1__meeting_rooms.sql`. 그다음 개발 DB 에 적용해요.',
        },
      ],
    },
    complete: [
      {
        from: 'angel',
        text: '표가 생겼네요! 백엔드는 이 ERD 보고 API 를 만들 거예요. 기획서 → ERD → 리뷰 → 마이그레이션, 이 순서 기억해 둬요.',
      },
    ],
  },
}
