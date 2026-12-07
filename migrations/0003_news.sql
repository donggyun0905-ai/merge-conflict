-- 기술 소식 (src/cloud/news.ts). The function creates these itself on the first /api/news request;
-- this file is the same SQL, for running by hand with `wrangler d1 execute`.
CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  topic TEXT NOT NULL,
  tech TEXT NOT NULL,
  summary TEXT NOT NULL,
  added_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS news_date ON news (date);
-- One row per collecting try: "<date>#<n>" and when it started (ms).
CREATE TABLE IF NOT EXISTS news_runs (key TEXT PRIMARY KEY, at BIGINT NOT NULL);
