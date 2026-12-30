-- ---------------------------------------------------------------------------
-- Statutory payroll: TP1/TP3 declarations, PCB suggestions, payment file
-- templates and a log of every statutory or bank file generated.
--
-- Additive only: five new tables. Nothing is dropped, no type is changed and
-- no existing row is rewritten. No column is added to an existing table.
--
-- ## TP1 and TP3 (`statutory_tax_years`, `statutory_tax_reliefs`)
--
-- One row per staff member per year holds what HR records for monthly tax
-- deduction: residency, disability, the children breakdown, and the previous
-- employer's figures for the year (TP3). `statutory_tax_reliefs` holds the
-- deductions and rebates a staff member declares month by month (TP1). The
-- categories are typed by HR from the official form; no relief amount or cap is
-- stored by this migration.
--
-- ## PCB suggestions (`statutory_pcb_suggestions`)
--
-- A calculated PCB figure for one payslip, waiting for the payroll officer to
-- accept or override it. It never writes the payslip by itself, and the screen
-- refuses any period that is approved, paid or closed. The feature is OFF until
-- an administrator turns it on (`hr_module_settings`, module `statutory`, key
-- `pcbEnabled`, absent = off), and the calculation itself stays unavailable
-- until the LHDN specification has been obtained and implemented. A suggestion
-- is removed with its payslip (a draft period that is processed again).
--
-- ## Payment files (`statutory_file_templates`, `statutory_file_logs`)
--
-- A template describes a bank's own file layout, typed by an administrator from
-- the bank's document. No bank layout is shipped. Every file generated (bank,
-- PERKESO, yearly remuneration statement) is logged with who generated it, the
-- number of rows, the total and the SHA-256 of the file; the file itself and the
-- account numbers in it are never stored.
--
-- ## Re-running this is safe
--
-- Every table is `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- TP1 / TP3 -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `statutory_tax_years` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `year` INT NOT NULL,
  `residency` VARCHAR(16) NULL,
  `disabledSelf` TINYINT(1) NULL,
  `spouseDisabled` TINYINT(1) NULL,
  `childrenUnder18` INT NULL,
  `childrenStudying` INT NULL,
  `childrenDisabled` INT NULL,
  `prevEmployerName` VARCHAR(190) NULL,
  `prevEmployerTaxNo` VARCHAR(32) NULL,
  `prevFrom` DATE NULL,
  `prevTo` DATE NULL,
  `prevGross` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `prevEpf` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `prevPcb` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `prevZakat` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `prevOtherDeductions` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  `updatedBy` INT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `statutory_tax_years_staff_year_key` (`staffId`, `year`),
  CONSTRAINT `statutory_tax_years_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `statutory_tax_reliefs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `year` INT NOT NULL,
  `month` INT NOT NULL,
  `kind` VARCHAR(12) NOT NULL,
  `category` VARCHAR(120) NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  `createdBy` INT NULL,
  `updatedBy` INT NULL,
  PRIMARY KEY (`id`),
  INDEX `statutory_tax_reliefs_staff_year_idx` (`staffId`, `year`),
  CONSTRAINT `statutory_tax_reliefs_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- PCB suggestions -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `statutory_pcb_suggestions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `payslipId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `periodId` INT NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `engine` VARCHAR(64) NOT NULL,
  `inputDigest` CHAR(64) NOT NULL,
  `breakdown` TEXT NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'suggested',
  `decidedAmount` DECIMAL(12, 2) NULL,
  `decidedBy` INT NULL,
  `decidedAt` DATETIME(3) NULL,
  `computedBy` INT NULL,
  `computedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `statutory_pcb_suggestions_payslipId_key` (`payslipId`),
  INDEX `statutory_pcb_suggestions_periodId_idx` (`periodId`),
  CONSTRAINT `statutory_pcb_suggestions_payslipId_fkey` FOREIGN KEY (`payslipId`)
    REFERENCES `payroll_payslips` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Payment file templates and the generation log -------------------------------

CREATE TABLE IF NOT EXISTS `statutory_file_templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `purpose` VARCHAR(12) NOT NULL DEFAULT 'bank',
  `name` VARCHAR(120) NOT NULL,
  `bankName` VARCHAR(120) NULL,
  `sourceDocument` VARCHAR(255) NOT NULL,
  `layout` VARCHAR(12) NOT NULL,
  `delimiter` VARCHAR(4) NULL,
  `quoting` VARCHAR(12) NOT NULL DEFAULT 'none',
  `lineEnding` VARCHAR(4) NOT NULL DEFAULT 'crlf',
  `fileNamePattern` VARCHAR(120) NULL,
  `headerJson` TEXT NULL,
  `columnsJson` TEXT NOT NULL,
  `footerJson` TEXT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  `createdBy` INT NULL,
  `updatedBy` INT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `statutory_file_templates_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `statutory_file_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `kind` VARCHAR(16) NOT NULL,
  `periodId` INT NULL,
  `templateId` INT NULL,
  `staffId` INT NULL,
  `year` INT NULL,
  `fileName` VARCHAR(190) NOT NULL,
  `rowCount` INT NOT NULL DEFAULT 0,
  `totalAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0,
  `skipped` INT NOT NULL DEFAULT 0,
  `sha256` CHAR(64) NOT NULL,
  `note` VARCHAR(500) NULL,
  `generatedBy` INT NULL,
  `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `statutory_file_logs_kind_idx` (`kind`, `generatedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
