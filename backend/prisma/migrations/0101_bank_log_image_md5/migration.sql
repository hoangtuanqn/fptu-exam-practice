-- The content of the picture a question was linked with: a picture overwritten under the same name must not keep its link. Additive.

ALTER TABLE `bank_merge_log` ADD COLUMN `image_md5` CHAR(32) NULL;
