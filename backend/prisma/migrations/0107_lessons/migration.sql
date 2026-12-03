CREATE TABLE `lessons` (
  `id` CHAR(36) NOT NULL,
  `subject_code` VARCHAR(20) NOT NULL,
  `chapter` INTEGER NOT NULL,
  `slug` VARCHAR(80) NOT NULL,
  `position` INTEGER NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `content` MEDIUMTEXT NOT NULL,
  `published` BOOLEAN NOT NULL DEFAULT false,
  UNIQUE INDEX `lessons_subject_code_chapter_slug_key` (`subject_code`, `chapter`, `slug`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `lesson_questions` (
  `bank_question_id` INTEGER NOT NULL,
  `lesson_id` CHAR(36) NOT NULL,
  `position` INTEGER NOT NULL,
  `graded` BOOLEAN NOT NULL DEFAULT true,
  INDEX `lesson_questions_lesson_id_idx` (`lesson_id`),
  PRIMARY KEY (`bank_question_id`),
  CONSTRAINT `lesson_questions_lesson_id_fkey` FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `lesson_questions_bank_question_id_fkey` FOREIGN KEY (`bank_question_id`) REFERENCES `bank_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
