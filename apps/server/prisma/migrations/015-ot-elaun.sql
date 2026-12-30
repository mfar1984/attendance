-- ---------------------------------------------------------------------------
-- Overtime rules and automatic allowances driven by attendance.
--
-- Additive only: one new table. Nothing is dropped, no type is changed and no
-- existing row is rewritten.
--
-- ## Overtime rules
--
-- Need no table. Their settings (rounding, minimum and maximum, early overtime,
-- lateness offset, after-midnight rate, dinner break) are rows in the existing
-- `hr_module_settings` table under module `otAllow`, written only when an
-- administrator saves them. With no row present every rule is off, and the
-- payroll run pays approved overtime exactly as before.
--
-- ## Automatic allowances
--
-- `attendance_allowance_rules` holds the rules an administrator writes: a shift
-- allowance per qualifying shift worked, a meal allowance per day whose overtime
-- reaches a number of minutes, and a full-attendance allowance per payroll
-- period. Each rule names the kinds of day it applies on (normal day, rostered
-- rest day, public holiday) and the amount, which the administrator enters.
--
-- A new rule is inactive (`active` = 0), and the whole feature is off until the
-- `otAllow.allowancesEnabled` setting is turned on. No rule is seeded.
--
-- `shiftId` is deliberately not a foreign key: a shift that is later removed
-- must not be blocked by an allowance rule, and a rule whose shift has gone
-- simply matches nothing (the rules screen says so).
--
-- ## Re-running this is safe
--
-- The table is `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `attendance_allowance_rules` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(16) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `amount` DECIMAL(10, 2) NOT NULL,
  `shiftId` INT NULL,
  `minOtMinutes` INT NULL,
  `onWeekday` TINYINT(1) NOT NULL DEFAULT 1,
  `onRestDay` TINYINT(1) NOT NULL DEFAULT 1,
  `onHoliday` TINYINT(1) NOT NULL DEFAULT 1,
  `epfLiable` TINYINT(1) NOT NULL DEFAULT 1,
  `active` TINYINT(1) NOT NULL DEFAULT 0,
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `updatedBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `attendance_allowance_rules_code_key` (`code`),
  INDEX `attendance_allowance_rules_active_idx` (`active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
