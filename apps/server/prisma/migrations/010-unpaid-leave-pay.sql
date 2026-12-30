-- ---------------------------------------------------------------------------
-- Unpaid leave deducted from pay, per leave type, OFF until somebody turns it on.
--
-- Additive only: three columns, every one defaulted. Nothing is dropped, no type
-- is changed and no existing row is rewritten.
--
-- ## The switch starts OFF on every type
--
-- `leave_types.deductPay` defaults to 0, so no payslip changes until finance
-- ticks it on a type. It only acts on a type that is also unpaid (`paid` = 0):
-- the route clears it on a paid type.
--
-- ## How the day is costed, and why a day is never docked twice
--
-- basic salary / the payroll day divisor (26 unless changed) x days, the same
-- day rate the absence deduction uses. A day counts from its attendance record:
-- a whole day on approved leave is `on_leave`, never `absent`, so the absence
-- deduction cannot also take it. A half day is one record with half the day on
-- leave: the leave half is costed here, and the absence deduction only ever
-- takes the other half if that half was missed.
--
-- ## Payslips
--
-- `unpaidLeaveDays` (to the half day) and `unpaidLeaveDeduction` sit beside the
-- other deductions. Payslips already built have both at 0, which is what they
-- deducted.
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
       AND TABLE_NAME   = 'leave_types'
       AND COLUMN_NAME  = 'deductPay') = 0,
  'ALTER TABLE `leave_types` ADD COLUMN `deductPay` TINYINT(1) NOT NULL DEFAULT 0 AFTER `paid`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_payslips'
       AND COLUMN_NAME  = 'unpaidLeaveDays') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `unpaidLeaveDays` DECIMAL(6, 1) NOT NULL DEFAULT 0 AFTER `otherDeductions`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_payslips'
       AND COLUMN_NAME  = 'unpaidLeaveDeduction') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `unpaidLeaveDeduction` DECIMAL(12, 2) NOT NULL DEFAULT 0 AFTER `unpaidLeaveDays`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
