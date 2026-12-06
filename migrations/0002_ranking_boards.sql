-- Stage 4 ranking boards: new columns on `ranks` (Cloudflare D1 / SQLite).
-- The server runs the same statements itself on first use (src/cloud/server.ts migrateRanks)
-- and fills them from each player's cloud save, so running this by hand is optional:
--   npx wrangler d1 execute <database> --remote --file migrations/0002_ranking_boards.sql
ALTER TABLE ranks ADD COLUMN score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN mastery_sum INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN hard INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN incidents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN reach_junior INTEGER;
ALTER TABLE ranks ADD COLUMN reach_mid INTEGER;
ALTER TABLE ranks ADD COLUMN reach_senior INTEGER;
ALTER TABLE ranks ADD COLUMN reach_lead INTEGER;
ALTER TABLE ranks ADD COLUMN reach_cto INTEGER;
ALTER TABLE ranks ADD COLUMN m_linux INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_git INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_sql INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_python INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_kafka INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_redis INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_mongo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_duck INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_security INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ranks ADD COLUMN m_leadership INTEGER NOT NULL DEFAULT 0;
