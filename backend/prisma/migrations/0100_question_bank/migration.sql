-- Question bank per subject, phase 1. Additive: two new tables, one nullable column on exam_questions, no data change.

CREATE TABLE `bank_questions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `subject_code` VARCHAR(20) NOT NULL,
    `match_key` CHAR(40) NOT NULL,
    `image_path` VARCHAR(255) NOT NULL,
    `answer` VARCHAR(20) NOT NULL DEFAULT '',
    `answer_source` VARCHAR(10) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'OK',
    `topic` VARCHAR(255) NULL,
    `image_hash` VARBINARY(192) NULL,
    `stem` TEXT NOT NULL,
    `options` JSON NOT NULL,
    `choose_count` TINYINT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bank_questions_subject_code_match_key_key`(`subject_code`, `match_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `exam_questions` ADD COLUMN `bank_question_id` INTEGER NULL;

CREATE INDEX `exam_questions_bank_question_id_idx` ON `exam_questions`(`bank_question_id`);

ALTER TABLE `exam_questions` ADD CONSTRAINT `exam_questions_bank_question_id_fkey` FOREIGN KEY (`bank_question_id`) REFERENCES `bank_questions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE `bank_merge_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bank_question_id` INTEGER NOT NULL,
    `exam_question_id` INTEGER NOT NULL,
    `old_image_path` VARCHAR(255) NOT NULL,
    `old_answer` VARCHAR(20) NOT NULL,
    `letter_map` VARCHAR(120) NOT NULL,
    `reason` VARCHAR(10) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `bank_merge_log_exam_question_id_key`(`exam_question_id`),
    INDEX `bank_merge_log_bank_question_id_idx`(`bank_question_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `bank_merge_log` ADD CONSTRAINT `bank_merge_log_bank_question_id_fkey` FOREIGN KEY (`bank_question_id`) REFERENCES `bank_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
