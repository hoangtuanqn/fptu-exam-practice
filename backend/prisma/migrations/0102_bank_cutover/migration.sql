-- Question bank phase 2. Additive: one index (access check of shared pictures) and one column (cutover progress).

CREATE INDEX `exam_questions_image_path_idx` ON `exam_questions`(`image_path`);

ALTER TABLE `bank_merge_log` ADD COLUMN `applied_at` DATETIME(3) NULL;
