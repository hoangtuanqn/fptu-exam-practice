-- Text of every exam question picture (one row per question). Additive: one new table, no change to existing rows.

CREATE TABLE `exam_question_texts` (
    `exam_question_id` INTEGER NOT NULL,
    `text` MEDIUMTEXT NOT NULL,
    `stem` TEXT NULL,
    `options` JSON NULL,
    `choose_count` TINYINT NULL,
    `has_figure` BOOLEAN NOT NULL DEFAULT false,
    `source` VARCHAR(10) NOT NULL,
    `check_state` VARCHAR(12) NULL,

    PRIMARY KEY (`exam_question_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `exam_question_texts` ADD CONSTRAINT `exam_question_texts_exam_question_id_fkey` FOREIGN KEY (`exam_question_id`) REFERENCES `exam_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
