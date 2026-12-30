-- ---------------------------------------------------------------------------
-- Approved claims and expenses paid through the payslip, as a reimbursement.
--
-- Additive only: one column on the payslip, one nullable link on each of
-- claim_requests and expense_requests, an index and a foreign key for each.
-- Nothing is dropped and no existing row is rewritten. Every claim already in
-- the database starts unlinked, which is what it is: no payslip has paid it.
--
-- ## A reimbursement is not a wage
--
-- `reimbursementAmount` sits outside `gross`, so EPF, SOCSO, EIS and LINDUNG
-- 24 Jam never see it. Net pay is gross less deductions PLUS this.
--
-- ## Paid once, released when a draft payslip goes
--
-- `payslipId` on a claim or an expense names the payslip that pays it. A run
-- only takes rows where it is NULL, so nothing is paid twice. The foreign key
-- is ON DELETE SET NULL: when a draft payslip is deleted, by a rebuild or with
-- its draft period, the database itself puts the claim back as unpaid. No code
-- path can delete a payslip and forget to do that.
--
-- ## Re-running this is safe
--
-- Each column, index and key is guarded through `information_schema`: MySQL 8
-- has no `ADD COLUMN IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payroll_payslips' AND COLUMN_NAME = 'reimbursementAmount') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `reimbursementAmount` DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER `totalDeductions`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- claim_requests.payslipId ---------------------------------------------------

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'claim_requests' AND COLUMN_NAME = 'payslipId') = 0,
  'ALTER TABLE `claim_requests` ADD COLUMN `payslipId` INT NULL AFTER `decisionNote`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'claim_requests' AND INDEX_NAME = 'claim_requests_payslipId_idx') = 0,
  'CREATE INDEX `claim_requests_payslipId_idx` ON `claim_requests` (`payslipId`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'claim_requests'
       AND CONSTRAINT_NAME = 'claim_requests_payslipId_fkey' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0,
  'ALTER TABLE `claim_requests` ADD CONSTRAINT `claim_requests_payslipId_fkey` FOREIGN KEY (`payslipId`) REFERENCES `payroll_payslips` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- expense_requests.payslipId -------------------------------------------------

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_requests' AND COLUMN_NAME = 'payslipId') = 0,
  'ALTER TABLE `expense_requests` ADD COLUMN `payslipId` INT NULL AFTER `decisionNote`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_requests' AND INDEX_NAME = 'expense_requests_payslipId_idx') = 0,
  'CREATE INDEX `expense_requests_payslipId_idx` ON `expense_requests` (`payslipId`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_requests'
       AND CONSTRAINT_NAME = 'expense_requests_payslipId_fkey' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0,
  'ALTER TABLE `expense_requests` ADD CONSTRAINT `expense_requests_payslipId_fkey` FOREIGN KEY (`payslipId`) REFERENCES `payroll_payslips` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
