import type { PGlite } from '@electric-sql/pglite'
import type { Db } from './db'

/**
 * Dativus's service database: members of the 맑은 출근길 app and their commute reports.
 * Deterministic, so missions can rely on exact numbers.
 */
export const MEMBER_COUNT = 120

const SCHEMA = `
CREATE TABLE members (
  id         integer PRIMARY KEY,
  name       text NOT NULL,
  email      text NOT NULL UNIQUE,
  grade      text NOT NULL DEFAULT 'BASIC',
  joined_at  timestamp NOT NULL
);

CREATE TABLE signup_log (
  member_id     integer NOT NULL,
  name          text NOT NULL,
  email         text NOT NULL,
  signed_up_at  timestamp NOT NULL
);

CREATE TABLE commute_reports (
  id          serial PRIMARY KEY,
  member_id   integer NOT NULL,
  station     text NOT NULL,
  pm10        integer NOT NULL,
  reported_at timestamp NOT NULL
);

INSERT INTO members (id, name, email, grade, joined_at)
SELECT i,
       (ARRAY['김','이','박','최','정','강','조','윤','장','임'])[1 + i % 10]
         || (ARRAY['민준','서연','도윤','하은','지호','수아','예준','지유','시우','하린','주원','서윤'])[1 + (i * 7) % 12],
       'user' || i || '@mail.example',
       CASE WHEN i % 10 = 0 THEN 'VIP' ELSE 'BASIC' END,
       timestamp '2024-01-01 09:00' + (i * 5) * interval '1 day'
FROM generate_series(1, ${MEMBER_COUNT}) AS i;

INSERT INTO signup_log (member_id, name, email, signed_up_at)
SELECT id, name, email, joined_at FROM members;

INSERT INTO commute_reports (member_id, station, pm10, reported_at)
SELECT 1 + (i * 13) % ${MEMBER_COUNT},
       (ARRAY['강남','판교','여의도','홍대입구','잠실'])[1 + i % 5],
       20 + (i * 37) % 140,
       timestamp '2026-11-01 08:00' + i * interval '3 hour'
FROM generate_series(1, 300) AS i;
`

/** The service's own tables: breaking one at work is an accident (game/accidents.ts). */
export const PROTECTED_TABLES = ['members', 'signup_log', 'commute_reports'] as const

/** The CREATE TABLE statement of one company table (to rebuild it from a backup after a DROP). */
export function tableDdl(table: string): string | null {
  const start = SCHEMA.indexOf(`CREATE TABLE ${table} (`)
  if (start < 0) return null
  return SCHEMA.slice(start, SCHEMA.indexOf('\n);', start) + 3)
}

/** Create the company tables and data unless they are already there (a marker table remembers it). */
export async function prepareCompanyDb(pg: PGlite) {
  const { rows } = await pg.query<{ t: string | null }>(`SELECT to_regclass('public._seeded')::text AS t`)
  if (rows[0]?.t) return
  await pg.exec(
    `BEGIN; ${SCHEMA}; CREATE TABLE _seeded (at timestamp DEFAULT now()); INSERT INTO _seeded DEFAULT VALUES; COMMIT;`,
  )
}

/** Count rows of a table (0 if it does not exist). */
export async function countRows(db: Db, table: string): Promise<number> {
  try {
    const [row] = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)
    return row?.n ?? 0
  } catch {
    return 0
  }
}
