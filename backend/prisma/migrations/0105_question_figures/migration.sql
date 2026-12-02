-- The figure of a question picture, saved as its own file. Additive: one nullable column on two tables, no data change.

ALTER TABLE `bank_questions` ADD COLUMN `figure_path` VARCHAR(255) NULL;

ALTER TABLE `exam_question_texts` ADD COLUMN `figure_path` VARCHAR(255) NULL;
