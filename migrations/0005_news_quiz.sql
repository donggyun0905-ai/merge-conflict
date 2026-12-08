-- 8-12: a three-choice question per news item (JSON: {"q","choices":[3],"answer","why"}), written by
-- Groq from the title and summary. The function adds it itself on the first /api/news request
-- (src/cloud/news.ts migrateQuiz); this file is the same SQL, for running by hand:
--   npx wrangler d1 execute <database> --remote --file migrations/0005_news_quiz.sql
ALTER TABLE news ADD COLUMN quiz TEXT;
