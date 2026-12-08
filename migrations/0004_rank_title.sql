-- 8-8: the title (칭호) worn, shown under the name on the ranking boards (a title id like `t-push-20`).
-- The server adds it itself on first use (src/cloud/server.ts migrateTitle) and fills it from each
-- player's cloud save, so running this by hand is optional:
--   npx wrangler d1 execute <database> --remote --file migrations/0004_rank_title.sql
ALTER TABLE ranks ADD COLUMN title TEXT;
