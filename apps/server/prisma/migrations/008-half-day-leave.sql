-- ---------------------------------------------------------------------------
-- Half-day leave (morning or afternoon) and prorated entitlement, per leave type.
--
-- Additive only: seven columns, every one either nullable or defaulted. Nothing
-- is dropped, no type is changed and no existing row is rewritten.
--
-- ## Both switches start OFF
--
-- `leave_types.allowHalfDay` and `leave_types.prorata` default to 0 on every
-- type already in the database. Until somebody turns one on, nobody can file a
-- half day and every balance is exactly what it was before this migration.
--
-- ## A half day is a whole-day count plus a flag
--
-- `leave_requests.days` stays an integer: the whole days charged. A half-day
-- request has `days` = 0 and `halfDay` = 'am' or 'pm', and is charged 0.5.
-- So days + 0.5 when halfDay is set is the figure every reader uses.
--
-- `roster_entries.leaveHalf` marks a working day with half of it on leave: the
-- shift stays, and attendance is measured against the half still worked.
-- `attendance_records.leaveHalf` carries the same mark onto the computed day so
-- the monthly figures count it as half a day of leave.
--
-- ## Payslips
--
-- The day counts on a payslip stay whole numbers (the whole-day part).
-- `halfDayLeaves` and `halfDayAbsences` count the half days beside them, so the
-- exact figure is the column plus half the counter. Payslips already built
-- have both at 0, which is what they were.
--
-- ## Re-running this is safe
--
-- Each column is guarded through `information_schema`: MySQL 8 has no
-- `ADD COLUMN IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- leave_types.allowHalfDay -----------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_types' AND COLUMN_NAME = 'allowHalfDay') = 0,
  'ALTER TABLE `leave_types` ADD COLUMN `allowHalfDay` TINYINT(1) NOT NULL DEFAULT 0 AFTER `requiresApproval`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- leave_types.prorata ----------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_types' AND COLUMN_NAME = 'prorata') = 0,
  'ALTER TABLE `leave_types` ADD COLUMN `prorata` TINYINT(1) NOT NULL DEFAULT 0 AFTER `allowHalfDay`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- leave_requests.halfDay -------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_requests' AND COLUMN_NAME = 'halfDay') = 0,
  'ALTER TABLE `leave_requests` ADD COLUMN `halfDay` VARCHAR(2) NULL AFTER `days`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- roster_entries.leaveHalf -----------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roster_entries' AND COLUMN_NAME = 'leaveHalf') = 0,
  'ALTER TABLE `roster_entries` ADD COLUMN `leaveHalf` VARCHAR(2) NULL AFTER `entryType`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- attendance_records.leaveHalf -------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_records' AND COLUMN_NAME = 'leaveHalf') = 0,
  'ALTER TABLE `attendance_records` ADD COLUMN `leaveHalf` VARCHAR(2) NULL AFTER `status`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- payroll_payslips.halfDayLeaves -----------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payroll_payslips' AND COLUMN_NAME = 'halfDayLeaves') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `halfDayLeaves` INT NOT NULL DEFAULT 0 AFTER `leaveDays`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- payroll_payslips.halfDayAbsences ---------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payroll_payslips' AND COLUMN_NAME = 'halfDayAbsences') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `halfDayAbsences` INT NOT NULL DEFAULT 0 AFTER `halfDayLeaves`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
