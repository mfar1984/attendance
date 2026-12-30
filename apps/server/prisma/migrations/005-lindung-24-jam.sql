-- ---------------------------------------------------------------------------
-- LINDUNG 24 Jam: the employee's own contribution under the Employees' Social
-- Security (Amendment) Act 2026 [Act A1788], in force from 1 June 2026.
--
-- Additive only. One new table, three new columns, nothing dropped and nothing
-- rewritten. Every existing payslip keeps the figures it was approved with: the
-- new payslip column defaults to 0, which is exactly what those payslips
-- deducted, and no statement here touches a row that already exists apart from
-- giving it that default.
--
-- ## What PERKESO says (FAQ Ver2.3/FAQL24/JUN26, checked 30 Dec 2026)
--
--   - Paid entirely by the employee. The employer pays nothing to this scheme.
--   - Rate by phase: 0.75% from 1 Jun 2026 to 31 May 2028, 1.00% from 1 Jun 2028
--     to 31 May 2031, 1.25% from 1 Jun 2031, "tertakluk kepada ketetapan dan
--     tarikh kuat kuasanya". Wages capped at RM6,000 "pada ketika ini".
--   - Mandatory for foreign workers under Act 4. Voluntary for local workers from
--     8 Jul 2026: participating by default, opt-out through Portal Lindung
--     Faedah between 13 Jul and 31 Aug 2026, and no opt-out after that.
--   - June 2026 is mandatory for everybody and is not refundable. A shortfall for
--     June has to be deducted from the employee's wages.
--   - With more than one employer, only one employer deducts.
--
-- ## Why the rates are rows and not settings
--
-- The rate changes on a date the law sets, and a payroll run for May 2028 run in
-- June 2028 must still use 0.75%. A flat setting holds one value, so correcting
-- it for June would reprice May. Each row says when it starts; a period takes the
-- latest row that has started by its own month.
--
-- Only phase 1 is seeded. Phases 2 and 3 are announced "subject to" a gazetted
-- date, and a row that switched on automatically in 2028 would over-deduct if
-- that date moved. Finance adds them on the settings screen when they are fixed.
--
-- ## Re-running this is safe
--
-- `CREATE TABLE IF NOT EXISTS` is guarded by a separate check for its index, the
-- lesson from `001`. Each column is guarded through `information_schema`: MySQL 8
-- has no `ADD COLUMN IF NOT EXISTS`. The seed row is inserted only into an empty
-- table, so a rate finance has corrected is never put back.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `payroll_lindung_rates` (
  `id` INT NOT NULL AUTO_INCREMENT,

  -- The first day of the contribution month the rate applies from. Always the 1st:
  -- the route refuses anything else, because contributions are by month.
  `effectiveFrom` DATE NOT NULL,

  -- Percent of capped wages, not a fraction. 0.75 means 0.75%.
  `employeeRate` DECIMAL(5, 2) NOT NULL,

  -- Wages above this attract no more contribution.
  `wageCeiling` DECIMAL(12, 2) NOT NULL,

  -- Where the figure came from, for whoever checks it next.
  `note` VARCHAR(255) NULL,

  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  -- Who last changed it. Not a foreign key, following `hr_module_settings`.
  `updatedBy` INT NULL,

  PRIMARY KEY (`id`)
) ENGINE = InnoDB
  DEFAULT CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

-- One rate per starting month. Two rows for one month would make the rate a
-- period gets depend on which row the database returned first.
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_lindung_rates'
       AND INDEX_NAME   = 'payroll_lindung_rates_effectiveFrom_key') = 0,
  'CREATE UNIQUE INDEX `payroll_lindung_rates_effectiveFrom_key`
     ON `payroll_lindung_rates` (`effectiveFrom`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Phase 1, and only into an empty table.
INSERT INTO `payroll_lindung_rates`
  (`effectiveFrom`, `employeeRate`, `wageCeiling`, `note`, `updatedAt`)
SELECT '2026-06-01', 0.75, 6000.00,
       'Fasa 1 (1 Jun 2026 hingga 31 Mei 2028). Sumber: FAQ PERKESO Ver2.3/FAQL24/JUN26.',
       CURRENT_TIMESTAMP(3)
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `payroll_lindung_rates`);

-- ---------------------------------------------------------------------------
-- The amount deducted on each payslip.
--
-- Its own column rather than folded into `socsoEmployee`, because it is reported
-- and refunded separately: an opt-out refund from July 2026 is claimed per
-- employee per month, and nobody can claim back a figure that was never kept
-- apart. Defaults to 0, which is what every existing payslip deducted.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_payslips'
       AND COLUMN_NAME  = 'lindungEmployee') = 0,
  'ALTER TABLE `payroll_payslips`
     ADD COLUMN `lindungEmployee` DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER `eisEmployee`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- Each person's standing with the scheme.
--
-- `participating` is the default because it is the law's default: a local
-- employee who did nothing is participating, and a foreign worker always is.
-- `optedOut` is a local employee's recorded opt-out; it never reaches June 2026.
-- `otherEmployer` is somebody whose contribution another employer deducts.
--
-- `lindungStatusFrom` is the date the status took effect. Months before it are
-- deducted as before; null means from the start.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'staff'
       AND COLUMN_NAME  = 'lindungStatus') = 0,
  'ALTER TABLE `staff`
     ADD COLUMN `lindungStatus` VARCHAR(16) NOT NULL DEFAULT ''participating'' AFTER `basicSalary`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'staff'
       AND COLUMN_NAME  = 'lindungStatusFrom') = 0,
  'ALTER TABLE `staff`
     ADD COLUMN `lindungStatusFrom` DATE NULL AFTER `lindungStatus`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
