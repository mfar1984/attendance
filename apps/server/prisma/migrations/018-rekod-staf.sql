-- ---------------------------------------------------------------------------
-- Staff records: documents, expiry dates, company assets, insurance, rank and
-- salary history, and announcements with read acknowledgement.
--
-- Additive only: eleven new tables. Nothing is dropped, no type is changed, no
-- column is added to an existing table and no existing row is rewritten.
--
-- ## Documents
--
-- `staff_documents` holds one uploaded file per row (IC copy, contract,
-- certificate, permit and so on). The file lives under STORAGE_DIR with a
-- random name; the type is decided from the bytes, never from the name or the
-- type the browser declared, and the original file name is not stored at all.
-- `visibleToStaff` (default 0) is what lets the person see that one document
-- in Saya. `staff_document_access_logs` records every upload, change, view,
-- download and removal, and is kept when the document itself is removed.
--
-- ## Expiry dates
--
-- `staff_permits` (passport, work permit, visa; the number is stored
-- encrypted), `staff_probations` (one row per person) and the end date of
-- `staff_insurances` drive the reminders. Training certificates keep their
-- own table from migration 014 and are only read here.
--
-- ## Company assets
--
-- `company_assets` and `asset_loans`. An asset is lent to one person at a
-- time: the server locks the asset's row while it checks, so two people
-- lending the same asset at the same moment cannot both succeed. Returned
-- loans are kept as the history.
--
-- ## Rank and salary history
--
-- `staff_career_entries`. A row is written when the staff form changes the
-- basic salary, and by hand for history before that. Writing a row never
-- changes the staff record, a payslip or a payroll period.
--
-- ## Announcements
--
-- `announcements`, `announcement_targets` (departments and locations; none
-- means everybody) and `announcement_acks` (who pressed "Saya sudah baca", and
-- when). Nothing here sends an email, an SMS or a push.
--
-- ## Re-running this is safe
--
-- Every table is `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- Documents -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `staff_documents` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `category` VARCHAR(24) NOT NULL,
  `title` VARCHAR(190) NOT NULL,
  `storedName` VARCHAR(80) NOT NULL,
  `mime` VARCHAR(40) NOT NULL,
  `sizeBytes` INT NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `visibleToStaff` TINYINT(1) NOT NULL DEFAULT 0,
  `note` VARCHAR(500) NULL,
  `uploadedBy` INT NULL,
  `uploadedByLabel` VARCHAR(190) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `staff_documents_storedName_key` (`storedName`),
  INDEX `staff_documents_staffId_idx` (`staffId`),
  CONSTRAINT `staff_documents_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_document_access_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `documentId` INT NULL,
  `staffId` INT NOT NULL,
  `documentLabel` VARCHAR(190) NOT NULL,
  `accountId` INT NULL,
  `actorLabel` VARCHAR(190) NOT NULL,
  `action` VARCHAR(16) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `staff_document_access_logs_documentId_idx` (`documentId`),
  INDEX `staff_document_access_logs_staffId_idx` (`staffId`, `createdAt`),
  CONSTRAINT `staff_document_access_logs_documentId_fkey` FOREIGN KEY (`documentId`)
    REFERENCES `staff_documents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Expiry dates ----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `staff_permits` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `numberEncrypted` TEXT NULL,
  `issuer` VARCHAR(120) NULL,
  `issuedOn` DATE NULL,
  `expiresOn` DATE NULL,
  `documentId` INT NULL,
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `staff_permits_staffId_idx` (`staffId`),
  INDEX `staff_permits_expiresOn_idx` (`expiresOn`),
  CONSTRAINT `staff_permits_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `staff_permits_documentId_fkey` FOREIGN KEY (`documentId`)
    REFERENCES `staff_documents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_probations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `startsOn` DATE NULL,
  `endsOn` DATE NOT NULL,
  `originalEndsOn` DATE NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'onProbation',
  `confirmedOn` DATE NULL,
  `note` VARCHAR(500) NULL,
  `updatedBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `staff_probations_staffId_key` (`staffId`),
  INDEX `staff_probations_status_endsOn_idx` (`status`, `endsOn`),
  CONSTRAINT `staff_probations_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Company assets --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `company_assets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `assetType` VARCHAR(60) NOT NULL,
  `tag` VARCHAR(60) NOT NULL,
  `name` VARCHAR(190) NOT NULL,
  `serialNo` VARCHAR(80) NULL,
  `assetCondition` VARCHAR(16) NOT NULL DEFAULT 'good',
  `status` VARCHAR(16) NOT NULL DEFAULT 'active',
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `company_assets_tag_key` (`tag`),
  INDEX `company_assets_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `asset_loans` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `assetId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `lentOn` DATE NOT NULL,
  `dueOn` DATE NULL,
  `lentCondition` VARCHAR(16) NOT NULL,
  `lentNote` VARCHAR(500) NULL,
  `lentBy` INT NULL,
  `lentByLabel` VARCHAR(190) NOT NULL,
  `returnedOn` DATE NULL,
  `returnCondition` VARCHAR(16) NULL,
  `returnNote` VARCHAR(500) NULL,
  `receivedBy` INT NULL,
  `receivedByLabel` VARCHAR(190) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `asset_loans_assetId_returnedOn_idx` (`assetId`, `returnedOn`),
  INDEX `asset_loans_staffId_returnedOn_idx` (`staffId`, `returnedOn`),
  CONSTRAINT `asset_loans_assetId_fkey` FOREIGN KEY (`assetId`)
    REFERENCES `company_assets` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `asset_loans_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insurance -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `staff_insurances` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `insurer` VARCHAR(120) NOT NULL,
  `policyNo` VARCHAR(80) NOT NULL,
  `kind` VARCHAR(24) NOT NULL,
  `coverage` VARCHAR(300) NULL,
  `startsOn` DATE NOT NULL,
  `endsOn` DATE NULL,
  `beneficiaries` JSON NULL,
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `staff_insurances_staffId_idx` (`staffId`),
  INDEX `staff_insurances_endsOn_idx` (`endsOn`),
  CONSTRAINT `staff_insurances_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rank and salary history -----------------------------------------------------

CREATE TABLE IF NOT EXISTS `staff_career_entries` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `effectiveOn` DATE NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `position` VARCHAR(120) NULL,
  `grade` VARCHAR(40) NULL,
  `basicSalary` DECIMAL(10, 2) NULL,
  `previousSalary` DECIMAL(10, 2) NULL,
  `source` VARCHAR(8) NOT NULL DEFAULT 'manual',
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `createdByLabel` VARCHAR(190) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `staff_career_entries_staffId_effectiveOn_idx` (`staffId`, `effectiveOn`),
  CONSTRAINT `staff_career_entries_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Announcements ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `kind` VARCHAR(12) NOT NULL DEFAULT 'announcement',
  `title` VARCHAR(190) NOT NULL,
  `body` TEXT NOT NULL,
  `audience` VARCHAR(12) NOT NULL DEFAULT 'all',
  `requiresAck` TINYINT(1) NOT NULL DEFAULT 1,
  `status` VARCHAR(12) NOT NULL DEFAULT 'draft',
  `expiresOn` DATE NULL,
  `attachmentStoredName` VARCHAR(80) NULL,
  `attachmentName` VARCHAR(120) NULL,
  `attachmentBytes` INT NULL,
  `attachmentSha256` CHAR(64) NULL,
  `publishedAt` DATETIME(3) NULL,
  `publishedBy` INT NULL,
  `publishedByLabel` VARCHAR(190) NULL,
  `archivedAt` DATETIME(3) NULL,
  `createdBy` INT NULL,
  `createdByLabel` VARCHAR(190) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `announcements_attachmentStoredName_key` (`attachmentStoredName`),
  INDEX `announcements_status_publishedAt_idx` (`status`, `publishedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `announcement_targets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `announcementId` INT NOT NULL,
  `departmentId` INT NULL,
  `locationId` INT NULL,
  PRIMARY KEY (`id`),
  INDEX `announcement_targets_announcementId_idx` (`announcementId`),
  CONSTRAINT `announcement_targets_announcementId_fkey` FOREIGN KEY (`announcementId`)
    REFERENCES `announcements` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `announcement_acks` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `announcementId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `acknowledgedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `announcement_acks_announcement_staff_key` (`announcementId`, `staffId`),
  INDEX `announcement_acks_staffId_idx` (`staffId`),
  CONSTRAINT `announcement_acks_announcementId_fkey` FOREIGN KEY (`announcementId`)
    REFERENCES `announcements` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `announcement_acks_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
