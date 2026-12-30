-- ---------------------------------------------------------------------------
-- Shifts and leave: flexible hours, automatic shift detection, delegate
-- approvers and bulk staff updates.
--
-- Additive only: eight new tables and three new columns on
-- `hr_approval_records`. Nothing is dropped, no type is changed and no
-- existing row is rewritten.
--
-- ## Flexible working hours (`shift_flexi_rules`)
--
-- One optional rule per work pattern: an arrival window, core hours and the
-- minutes to be worked each day. The engine reads it only while the switch
-- `shiftLeave.flexiEnabled` in `hr_module_settings` is on (absent means off),
-- only from the date the switch names, never for a day inside a payroll
-- period that is approved, paid or closed, and never on a half-day leave day.
-- A rule row is created disabled (`enabled` = 0).
--
-- ## Automatic shift detection
--
-- `shift_detect_groups` names the shifts a group of staff may work and the
-- tolerance in minutes; `shift_detect_group_shifts` lists the shifts and
-- `shift_detect_members` puts a person in one group. For a day with no roster
-- entry the engine picks the shift whose start is nearest the first scan,
-- within the tolerance, and writes what it chose and why to
-- `shift_detections`. Off until `shiftLeave.autoShiftEnabled` is turned on,
-- and never for a locked payroll period. A supervisor's correction is written
-- as a roster entry, which outranks detection, and is noted on the row.
--
-- ## Delegate approvers (`approval_delegations`)
--
-- Approver A hands their place in an approval chain to B from one date to
-- another. Revoked delegations are kept. Decisions taken by a delegate are
-- marked on `hr_approval_records` with the account and name of the person
-- they acted for, and the delegation used.
--
-- ## Bulk staff updates (`staff_bulk_batches`)
--
-- One row per confirmed batch. The before and after of each person is in
-- `audit_log` and `activity_log`; this only numbers the batch.
--
-- ## Re-running this is safe
--
-- Every table is `CREATE TABLE IF NOT EXISTS` and each new column is guarded
-- through `information_schema`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- Flexible hours ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `shift_flexi_rules` (
  `workPatternId` INT NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `flexStartFrom` VARCHAR(5) NOT NULL,
  `flexStartTo` VARCHAR(5) NOT NULL,
  `coreStart` VARCHAR(5) NOT NULL,
  `coreEnd` VARCHAR(5) NOT NULL,
  `requiredMinutes` INT NOT NULL,
  `updatedBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`workPatternId`),
  CONSTRAINT `shift_flexi_rules_workPatternId_fkey` FOREIGN KEY (`workPatternId`)
    REFERENCES `work_patterns` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Automatic shift detection ---------------------------------------------------

CREATE TABLE IF NOT EXISTS `shift_detect_groups` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `toleranceMinutes` INT NOT NULL DEFAULT 90,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `shift_detect_groups_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shift_detect_group_shifts` (
  `groupId` INT NOT NULL,
  `shiftId` INT NOT NULL,
  PRIMARY KEY (`groupId`, `shiftId`),
  INDEX `shift_detect_group_shifts_shiftId_idx` (`shiftId`),
  CONSTRAINT `shift_detect_group_shifts_groupId_fkey` FOREIGN KEY (`groupId`)
    REFERENCES `shift_detect_groups` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `shift_detect_group_shifts_shiftId_fkey` FOREIGN KEY (`shiftId`)
    REFERENCES `shifts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shift_detect_members` (
  `staffId` INT NOT NULL,
  `groupId` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`staffId`),
  INDEX `shift_detect_members_groupId_idx` (`groupId`),
  CONSTRAINT `shift_detect_members_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `shift_detect_members_groupId_fkey` FOREIGN KEY (`groupId`)
    REFERENCES `shift_detect_groups` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shift_detections` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `workDate` DATE NOT NULL,
  `groupId` INT NULL,
  `shiftId` INT NULL,
  `reason` VARCHAR(32) NOT NULL,
  `firstPunchAt` DATETIME(3) NULL,
  `diffMinutes` INT NULL,
  `candidates` VARCHAR(255) NULL,
  `overrideShiftId` INT NULL,
  `overriddenBy` INT NULL,
  `overriddenByLabel` VARCHAR(150) NULL,
  `overriddenAt` DATETIME(3) NULL,
  `overrideNote` VARCHAR(255) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `shift_detections_staffId_workDate_key` (`staffId`, `workDate`),
  INDEX `shift_detections_workDate_idx` (`workDate`),
  CONSTRAINT `shift_detections_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `shift_detections_shiftId_fkey` FOREIGN KEY (`shiftId`)
    REFERENCES `shifts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Delegate approvers ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `approval_delegations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `module` VARCHAR(24) NOT NULL,
  `delegatorAccountId` INT NOT NULL,
  `delegateAccountId` INT NOT NULL,
  `fromDate` DATE NOT NULL,
  `toDate` DATE NOT NULL,
  `reason` VARCHAR(255) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'active',
  `createdBy` INT NULL,
  `createdByLabel` VARCHAR(150) NULL,
  `revokedBy` INT NULL,
  `revokedByLabel` VARCHAR(150) NULL,
  `revokedAt` DATETIME(3) NULL,
  `revokeNote` VARCHAR(255) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `approval_delegations_delegate_idx` (`module`, `delegateAccountId`, `status`),
  INDEX `approval_delegations_delegator_idx` (`module`, `delegatorAccountId`, `status`),
  CONSTRAINT `approval_delegations_delegatorAccountId_fkey` FOREIGN KEY (`delegatorAccountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `approval_delegations_delegateAccountId_fkey` FOREIGN KEY (`delegateAccountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'hr_approval_records'
       AND COLUMN_NAME  = 'onBehalfOfAccountId') = 0,
  'ALTER TABLE `hr_approval_records` ADD COLUMN `onBehalfOfAccountId` INT NULL AFTER `actorLabel`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'hr_approval_records'
       AND COLUMN_NAME  = 'onBehalfOfLabel') = 0,
  'ALTER TABLE `hr_approval_records` ADD COLUMN `onBehalfOfLabel` VARCHAR(150) NULL AFTER `onBehalfOfAccountId`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'hr_approval_records'
       AND COLUMN_NAME  = 'delegationId') = 0,
  'ALTER TABLE `hr_approval_records` ADD COLUMN `delegationId` INT NULL AFTER `onBehalfOfLabel`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Bulk staff updates -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `staff_bulk_batches` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `fields` VARCHAR(255) NOT NULL,
  `staffCount` INT NOT NULL,
  `reason` VARCHAR(255) NULL,
  `accountId` INT NULL,
  `actorLabel` VARCHAR(150) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `staff_bulk_batches_createdAt_idx` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
