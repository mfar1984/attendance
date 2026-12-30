-- ---------------------------------------------------------------------------
-- Offer letters, joining and leaving checklists, and the reporting line.
--
-- Additive only: six new tables and one nullable column on `staff`. Nothing is
-- dropped, no type is changed and no existing row is rewritten.
--
-- ## Offer letters
--
-- `offer_letter_templates` holds the wording HR edits. `offer_letters` holds one
-- letter per candidate: a copy of the wording, the salary offered, the start
-- date and the date the offer lapses.
--
-- The candidate answers through a link. Only the SHA-256 of the link's token is
-- stored (`tokenHash`), never the token itself, so a copy of this database
-- cannot be used to answer anybody's offer. The link stops working at the end
-- of `expiresOn`, after one answer, when the letter is withdrawn, and when it is
-- sent again (a new token replaces the old hash).
--
-- Nothing is mailed by itself: a letter is sent only when somebody presses send.
--
-- ## Checklists
--
-- `checklist_templates` and `checklist_template_items` are the lists HR
-- prepares, one kind for joining (`onboarding`) and one for leaving
-- (`offboarding`). `staff_checklists` and `staff_checklist_tasks` are the copies
-- started for one person, with an assignee, a due date and a status per task.
--
-- Completing a leaving checklist does not deactivate anybody and deletes
-- nothing. Those stay separate, deliberate actions on the staff record.
--
-- ## Reporting line
--
-- `staff.reportsToId` points at the person's manager, NULL for nobody. The
-- server refuses a change that would make somebody their own manager, directly
-- or through a chain. Removing a staff row sets the line under them to NULL.
--
-- ## Re-running this is safe
--
-- Tables are `CREATE TABLE IF NOT EXISTS`; the column, its index and its foreign
-- key are each guarded through `information_schema`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `offer_letter_templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `subject` VARCHAR(190) NOT NULL,
  `body` TEXT NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `offer_letters` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `letterNo` VARCHAR(24) NOT NULL,
  `applicantId` INT NULL,
  `templateId` INT NULL,
  `departmentId` INT NULL,
  `candidateName` VARCHAR(190) NOT NULL,
  `candidateEmail` VARCHAR(190) NULL,
  `position` VARCHAR(190) NOT NULL,
  `offeredSalary` DECIMAL(10, 2) NOT NULL,
  `startDate` DATE NOT NULL,
  `expiresOn` DATE NOT NULL,
  `subject` VARCHAR(190) NOT NULL,
  `body` TEXT NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'draft',
  `tokenHash` CHAR(64) NULL,
  `sentAt` DATETIME(3) NULL,
  `sentBy` INT NULL,
  `sentTo` VARCHAR(190) NULL,
  `respondedAt` DATETIME(3) NULL,
  `responseNote` VARCHAR(500) NULL,
  `withdrawnAt` DATETIME(3) NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `offer_letters_letterNo_key` (`letterNo`),
  UNIQUE KEY `offer_letters_tokenHash_key` (`tokenHash`),
  KEY `offer_letters_status_idx` (`status`),
  KEY `offer_letters_applicantId_idx` (`applicantId`),
  CONSTRAINT `offer_letters_applicantId_fkey` FOREIGN KEY (`applicantId`)
    REFERENCES `job_applicants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `offer_letters_templateId_fkey` FOREIGN KEY (`templateId`)
    REFERENCES `offer_letter_templates` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `offer_letters_departmentId_fkey` FOREIGN KEY (`departmentId`)
    REFERENCES `departments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `checklist_templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `kind` VARCHAR(12) NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `checklist_templates_kind_idx` (`kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `checklist_template_items` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `templateId` INT NOT NULL,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `title` VARCHAR(190) NOT NULL,
  `detail` VARCHAR(500) NULL,
  `assigneeAccountId` INT NULL,
  `dueOffsetDays` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `checklist_template_items_templateId_idx` (`templateId`),
  CONSTRAINT `checklist_template_items_templateId_fkey` FOREIGN KEY (`templateId`)
    REFERENCES `checklist_templates` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `checklist_template_items_assigneeAccountId_fkey` FOREIGN KEY (`assigneeAccountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_checklists` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `templateId` INT NULL,
  `kind` VARCHAR(12) NOT NULL,
  `title` VARCHAR(190) NOT NULL,
  `referenceDate` DATE NOT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'open',
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `completedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `staff_checklists_staffId_idx` (`staffId`),
  KEY `staff_checklists_kind_status_idx` (`kind`, `status`),
  CONSTRAINT `staff_checklists_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `staff_checklists_templateId_fkey` FOREIGN KEY (`templateId`)
    REFERENCES `checklist_templates` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_checklist_tasks` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `checklistId` INT NOT NULL,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `title` VARCHAR(190) NOT NULL,
  `detail` VARCHAR(500) NULL,
  `assigneeAccountId` INT NULL,
  `dueOn` DATE NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending',
  `note` VARCHAR(500) NULL,
  `doneAt` DATETIME(3) NULL,
  `doneBy` INT NULL,
  PRIMARY KEY (`id`),
  KEY `staff_checklist_tasks_checklistId_idx` (`checklistId`),
  KEY `staff_checklist_tasks_assignee_status_idx` (`assigneeAccountId`, `status`),
  CONSTRAINT `staff_checklist_tasks_checklistId_fkey` FOREIGN KEY (`checklistId`)
    REFERENCES `staff_checklists` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `staff_checklist_tasks_assigneeAccountId_fkey` FOREIGN KEY (`assigneeAccountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'staff'
       AND COLUMN_NAME  = 'reportsToId') = 0,
  'ALTER TABLE `staff` ADD COLUMN `reportsToId` INT NULL AFTER `locationId`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'staff'
       AND INDEX_NAME   = 'staff_reportsToId_idx') = 0,
  'CREATE INDEX `staff_reportsToId_idx` ON `staff` (`reportsToId`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA    = DATABASE()
       AND TABLE_NAME      = 'staff'
       AND CONSTRAINT_NAME = 'staff_reportsToId_fkey') = 0,
  'ALTER TABLE `staff` ADD CONSTRAINT `staff_reportsToId_fkey` FOREIGN KEY (`reportsToId`) REFERENCES `staff` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
