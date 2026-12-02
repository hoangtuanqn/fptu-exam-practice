-- DESTRUCTIVE: drops the AI/manual provenance label of bank answers (owner decision; exams.answer_source stays).
-- Before deploy: stop the API (pm2 stop fepass-api) and back up the database, because the old build still selects this column.
-- Ship the backend first, then the frontend.

ALTER TABLE `bank_questions` DROP COLUMN `answer_source`;
