-- ---------------------------------------------------------------------------
-- KPI self-assessment, chosen per period, OFF until somebody turns it on.
--
-- Additive only: five columns, every one defaulted or nullable. Nothing is
-- dropped, no type is changed and no existing row is rewritten.
--
-- ## The switch starts OFF on every period
--
-- `kpi_periods.selfAssessment` defaults to 0, so no period asks anybody to
-- score themselves until HR ticks it on that period.
--
-- ## Where the answers go
--
-- `kpi_scores.selfScore` and `selfComment` sit beside the reviewer's `score` and
-- `comment` on the same snapshot line, so the reviewer reads the two side by
-- side. `kpi_assignments.selfStatus` is NULL (not started), `draft` or
-- `submitted`, and `selfSubmittedAt` records when it was sent.
--
-- ## The final result does not move
--
-- The weighted total and the grade are still computed from the reviewer's
-- `score` only. Existing assignments have every self column NULL, which is
-- exactly what they had before.
--
-- ## Re-running this is safe
--
-- Each column is guarded through `information_schema`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'kpi_periods'
       AND COLUMN_NAME  = 'selfAssessment') = 0,
  'ALTER TABLE `kpi_periods` ADD COLUMN `selfAssessment` TINYINT(1) NOT NULL DEFAULT 0 AFTER `dueOn`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'kpi_assignments'
       AND COLUMN_NAME  = 'selfStatus') = 0,
  'ALTER TABLE `kpi_assignments` ADD COLUMN `selfStatus` VARCHAR(16) NULL AFTER `status`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'kpi_assignments'
       AND COLUMN_NAME  = 'selfSubmittedAt') = 0,
  'ALTER TABLE `kpi_assignments` ADD COLUMN `selfSubmittedAt` DATETIME(3) NULL AFTER `selfStatus`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'kpi_scores'
       AND COLUMN_NAME  = 'selfScore') = 0,
  'ALTER TABLE `kpi_scores` ADD COLUMN `selfScore` DECIMAL(5, 2) NULL AFTER `comment`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'kpi_scores'
       AND COLUMN_NAME  = 'selfComment') = 0,
  'ALTER TABLE `kpi_scores` ADD COLUMN `selfComment` VARCHAR(500) NULL AFTER `selfScore`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
