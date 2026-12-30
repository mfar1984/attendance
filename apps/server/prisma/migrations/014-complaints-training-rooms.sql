-- ---------------------------------------------------------------------------
-- Staff complaints, training and certificates, and room booking.
--
-- Additive only: thirteen new tables. Nothing is dropped, no type is changed
-- and no existing row is rewritten.
--
-- ## Complaints
--
-- `complaint_handlers` lists the accounts appointed to read complaints. Holding
-- a role permission is not enough: only an appointed handler sees a complaint,
-- and never one in which they are the person complained about. Every
-- appointment and removal is kept in `complaint_handler_history`, which every
-- handler can read.
--
-- An anonymous complaint stores no identity anywhere: `complainantStaffId` is
-- NULL, there is no creation timestamp (only `submittedOn`, a date, for every
-- complaint so anonymous ones do not stand out), an attachment keeps a generic
-- name and no uploader, and the complainant follows up with a code whose
-- SHA-256 alone is stored (`followUpHash`). Messages from the complainant carry
-- a date only.
--
-- `complaint_access_logs` records each time a handler opens a complaint or one
-- of its attachments, or changes it.
--
-- ## Training
--
-- `training_courses`, `training_sessions` and `training_attendees` hold the
-- courses, their dated sessions and who was registered and who attended.
-- `staff_certificates` holds certificates with an optional expiry date, which
-- drives the reminder shown before a certificate lapses.
--
-- ## Rooms
--
-- `rooms` and `room_bookings`. Overlapping bookings are refused by the server,
-- which locks the room's row while it checks, so two people booking the same
-- slot at the same moment cannot both succeed. A cancelled booking is kept.
--
-- ## Re-running this is safe
--
-- Every table is `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

-- Complaints ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `complaint_categories` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `sortOrder` INT NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `complaint_categories_name_key` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaint_handlers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `accountId` INT NOT NULL,
  `appointedBy` INT NULL,
  `appointedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `complaint_handlers_accountId_key` (`accountId`),
  CONSTRAINT `complaint_handlers_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaint_handler_history` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `accountId` INT NULL,
  `accountLabel` VARCHAR(190) NOT NULL,
  `action` VARCHAR(16) NOT NULL,
  `byAccountId` INT NULL,
  `byLabel` VARCHAR(190) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `complaint_handler_history_createdAt_idx` (`createdAt`),
  CONSTRAINT `complaint_handler_history_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaints` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `refNo` VARCHAR(24) NOT NULL,
  `categoryId` INT NULL,
  `subject` VARCHAR(190) NOT NULL,
  `description` TEXT NOT NULL,
  `anonymous` TINYINT(1) NOT NULL DEFAULT 0,
  `complainantStaffId` INT NULL,
  `accusedStaffId` INT NULL,
  `handlerAccountId` INT NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'new',
  `followUpHash` CHAR(64) NULL,
  `submittedOn` DATE NOT NULL,
  `outcome` TEXT NULL,
  `closedOn` DATE NULL,
  `lastActionAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `complaints_refNo_key` (`refNo`),
  UNIQUE INDEX `complaints_followUpHash_key` (`followUpHash`),
  INDEX `complaints_status_idx` (`status`),
  INDEX `complaints_complainantStaffId_idx` (`complainantStaffId`),
  INDEX `complaints_accusedStaffId_idx` (`accusedStaffId`),
  CONSTRAINT `complaints_categoryId_fkey` FOREIGN KEY (`categoryId`)
    REFERENCES `complaint_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_complainantStaffId_fkey` FOREIGN KEY (`complainantStaffId`)
    REFERENCES `staff` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_accusedStaffId_fkey` FOREIGN KEY (`accusedStaffId`)
    REFERENCES `staff` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `complaints_handlerAccountId_fkey` FOREIGN KEY (`handlerAccountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaint_attachments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `complaintId` INT NOT NULL,
  `storedName` VARCHAR(80) NOT NULL,
  `displayName` VARCHAR(120) NOT NULL,
  `mime` VARCHAR(40) NOT NULL,
  `sizeBytes` INT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `complaint_attachments_storedName_key` (`storedName`),
  INDEX `complaint_attachments_complaintId_idx` (`complaintId`),
  CONSTRAINT `complaint_attachments_complaintId_fkey` FOREIGN KEY (`complaintId`)
    REFERENCES `complaints` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaint_actions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `complaintId` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `body` TEXT NULL,
  `fromStatus` VARCHAR(16) NULL,
  `toStatus` VARCHAR(16) NULL,
  `accountId` INT NULL,
  `actorLabel` VARCHAR(190) NOT NULL,
  `onDate` DATE NOT NULL,
  `createdAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  INDEX `complaint_actions_complaintId_idx` (`complaintId`),
  CONSTRAINT `complaint_actions_complaintId_fkey` FOREIGN KEY (`complaintId`)
    REFERENCES `complaints` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `complaint_actions_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `complaint_access_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `complaintId` INT NOT NULL,
  `accountId` INT NULL,
  `actorLabel` VARCHAR(190) NOT NULL,
  `action` VARCHAR(24) NOT NULL,
  `detail` VARCHAR(190) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `complaint_access_logs_complaintId_idx` (`complaintId`),
  CONSTRAINT `complaint_access_logs_complaintId_fkey` FOREIGN KEY (`complaintId`)
    REFERENCES `complaints` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `complaint_access_logs_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Training --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `training_courses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(190) NOT NULL,
  `provider` VARCHAR(190) NULL,
  `description` TEXT NULL,
  `certificateMonths` INT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `training_sessions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `courseId` INT NOT NULL,
  `startsOn` DATE NOT NULL,
  `endsOn` DATE NOT NULL,
  `location` VARCHAR(190) NULL,
  `trainer` VARCHAR(190) NULL,
  `capacity` INT NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'scheduled',
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `training_sessions_courseId_idx` (`courseId`),
  INDEX `training_sessions_startsOn_idx` (`startsOn`),
  CONSTRAINT `training_sessions_courseId_fkey` FOREIGN KEY (`courseId`)
    REFERENCES `training_courses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `training_attendees` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `sessionId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'registered',
  `markedBy` INT NULL,
  `markedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `training_attendees_sessionId_staffId_key` (`sessionId`, `staffId`),
  INDEX `training_attendees_staffId_idx` (`staffId`),
  CONSTRAINT `training_attendees_sessionId_fkey` FOREIGN KEY (`sessionId`)
    REFERENCES `training_sessions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `training_attendees_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_certificates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staffId` INT NOT NULL,
  `courseId` INT NULL,
  `sessionId` INT NULL,
  `title` VARCHAR(190) NOT NULL,
  `certificateNo` VARCHAR(80) NULL,
  `issuer` VARCHAR(190) NULL,
  `issuedOn` DATE NOT NULL,
  `expiresOn` DATE NULL,
  `note` VARCHAR(500) NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `staff_certificates_staffId_idx` (`staffId`),
  INDEX `staff_certificates_expiresOn_idx` (`expiresOn`),
  CONSTRAINT `staff_certificates_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `staff_certificates_courseId_fkey` FOREIGN KEY (`courseId`)
    REFERENCES `training_courses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `staff_certificates_sessionId_fkey` FOREIGN KEY (`sessionId`)
    REFERENCES `training_sessions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rooms -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `rooms` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `locationId` INT NULL,
  `capacity` INT NULL,
  `facilities` VARCHAR(300) NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `rooms_name_key` (`name`),
  CONSTRAINT `rooms_locationId_fkey` FOREIGN KEY (`locationId`)
    REFERENCES `locations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `room_bookings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `roomId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `accountId` INT NULL,
  `title` VARCHAR(190) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `endsAt` DATETIME(3) NOT NULL,
  `attendees` INT NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'confirmed',
  `cancelledAt` DATETIME(3) NULL,
  `cancelledBy` INT NULL,
  `cancelReason` VARCHAR(300) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `room_bookings_roomId_startsAt_idx` (`roomId`, `startsAt`),
  INDEX `room_bookings_staffId_idx` (`staffId`),
  CONSTRAINT `room_bookings_roomId_fkey` FOREIGN KEY (`roomId`)
    REFERENCES `rooms` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `room_bookings_staffId_fkey` FOREIGN KEY (`staffId`)
    REFERENCES `staff` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `room_bookings_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
