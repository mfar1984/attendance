-- ---------------------------------------------------------------------------
-- Staff fields a payroll needs: date of birth, citizenship, the statutory
-- numbers, the bank account, and the household details PCB will read.
--
-- Additive only. Nine new columns on `staff`, every one NULL-able, nothing
-- dropped and nothing rewritten. Existing rows read "not recorded" for each,
-- which is true: nothing here is derived or guessed into place.
--
-- ## Date of birth is never filled in by this migration
--
-- A MyKad number begins with the date of birth, and the screen offers it as a
-- suggestion. It is not written here because the century is a guess (`88` is
-- 1988, `05` could be 2005 or 1905) and a wrong birth date moves EPF and SOCSO
-- age rules later. An administrator confirms it by saving the form.
--
-- ## The bank account is ciphertext
--
-- `bankAccountEncrypted` holds `v1:<iv>:<tag>:<ciphertext>` from `crypto.ts`,
-- the same AES-256-GCM format as the door PIN. A database dump does not yield
-- an account number. The screen shows it masked; only a role with the salary
-- grant reads or changes it, and the audit log records the masked form only.
--
-- ## Re-running this is safe
--
-- Each column is guarded through `information_schema`: MySQL 8 has no
-- `ADD COLUMN IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- Calendar date, no time zone. Confirmed by an administrator, never derived.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'dateOfBirth') = 0,
  'ALTER TABLE `staff` ADD COLUMN `dateOfBirth` DATE NULL AFTER `gender`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- `citizen`, `pr` or `foreign`. A string rather than an ENUM, as every status
-- column here is. `foreign` makes LINDUNG 24 Jam mandatory whatever the opt-out.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'citizenship') = 0,
  'ALTER TABLE `staff` ADD COLUMN `citizenship` VARCHAR(16) NULL AFTER `dateOfBirth`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- `single`, `married`, `divorced` or `widowed`.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'maritalStatus') = 0,
  'ALTER TABLE `staff` ADD COLUMN `maritalStatus` VARCHAR(16) NULL AFTER `citizenship`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Only meaningful while married. NULL is "not recorded", not "no".
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'spouseWorking') = 0,
  'ALTER TABLE `staff` ADD COLUMN `spouseWorking` TINYINT(1) NULL AFTER `maritalStatus`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'childrenCount') = 0,
  'ALTER TABLE `staff` ADD COLUMN `childrenCount` INT NULL AFTER `spouseWorking`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- The statutory numbers, as the agencies issue them. Plain text: they are
-- identifiers printed on every payslip and return, not secrets.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'epfNo') = 0,
  'ALTER TABLE `staff` ADD COLUMN `epfNo` VARCHAR(20) NULL AFTER `lindungStatusFrom`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'socsoNo') = 0,
  'ALTER TABLE `staff` ADD COLUMN `socsoNo` VARCHAR(20) NULL AFTER `epfNo`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'taxNo') = 0,
  'ALTER TABLE `staff` ADD COLUMN `taxNo` VARCHAR(20) NULL AFTER `socsoNo`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'bankName') = 0,
  'ALTER TABLE `staff` ADD COLUMN `bankName` VARCHAR(80) NULL AFTER `taxNo`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Ciphertext only. TEXT because the encoded envelope is longer than the number.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'bankAccountEncrypted') = 0,
  'ALTER TABLE `staff` ADD COLUMN `bankAccountEncrypted` TEXT NULL AFTER `bankName`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
