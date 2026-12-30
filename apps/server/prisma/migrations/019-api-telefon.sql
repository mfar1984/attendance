-- ---------------------------------------------------------------------------
-- Mobile app API: app tokens, app punches with optional selfie, push devices
-- and push providers.
--
-- Additive only: five new tables. Nothing is dropped, no type is changed, no
-- existing column is added to and no existing row is rewritten.
--
-- ## Everything starts OFF
--
-- The app is switched on per organisation in `hr_module_settings` (module
-- `mobile`, key `enabled`), and app check-in per person with the existing
-- `user_accounts.allowAppCheckIn`. With no row there, no token is issued, no
-- punch is accepted, no selfie is stored and no push is sent. Nothing in this
-- file writes those settings.
--
-- ## app_tokens
--
-- One row per access + refresh pair issued to one installation of the app.
-- Only SHA-256 hashes of the two tokens are stored. A refresh rotates the
-- pair: the old row gets `rotatedAt` and a new row is written. Presenting a
-- refresh token whose row is already rotated revokes every row of that
-- account and installation (`revokeReason` = `refresh_reuse`).
-- `passwordStamp` is the first 16 hex characters of SHA-256 over the account's
-- password hash when the pair was issued: a changed password no longer
-- matches, and the pair is refused and revoked on its next use.
--
-- ## app_punches
--
-- The app-only facts about a punch whose own row is in `punches` (source
-- `app`, with `latitude`, `longitude` and `distanceM` in the columns that
-- table already had). `(staffId, clientPunchId)` is unique, which is what
-- makes an offline queue safe to resend. `flags` lists the exception kinds the
-- punch raised. The selfie, when there is one, is named by `photoName` (random,
-- encrypted file under STORAGE_DIR/selfies) and removed after the retention
-- period; `photoDeletedAt` records when.
--
-- ## app_photo_access_logs
--
-- Every opening of a selfie, and every removal by the retention pass. No
-- foreign key, so the log outlives the photo and the punch.
--
-- ## push_devices and push_providers
--
-- One push token per account and installation, encrypted, with its SHA-256
-- for uniqueness. Provider credentials are encrypted in `push_providers`; every
-- provider starts disabled with no credentials.
--
-- ## Re-running this is safe
--
-- Every table is `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `app_tokens` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `accountId` INT NOT NULL,
  `appClientId` INT NULL,
  `installationId` VARCHAR(128) NOT NULL,
  `deviceName` VARCHAR(120) NULL,
  `platform` VARCHAR(16) NOT NULL,
  `appVersion` VARCHAR(32) NULL,
  `accessTokenHash` CHAR(64) NOT NULL,
  `accessExpiresAt` DATETIME(3) NOT NULL,
  `refreshTokenHash` CHAR(64) NOT NULL,
  `refreshExpiresAt` DATETIME(3) NOT NULL,
  `passwordStamp` CHAR(16) NOT NULL,
  `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `rotatedAt` DATETIME(3) NULL,
  `revokedAt` DATETIME(3) NULL,
  `revokeReason` VARCHAR(32) NULL,
  `ipAddress` VARCHAR(45) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `app_tokens_accessTokenHash_key` (`accessTokenHash`),
  UNIQUE INDEX `app_tokens_refreshTokenHash_key` (`refreshTokenHash`),
  INDEX `app_tokens_accountId_installationId_idx` (`accountId`, `installationId`),
  INDEX `app_tokens_refreshExpiresAt_idx` (`refreshExpiresAt`),
  CONSTRAINT `app_tokens_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_punches` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `punchId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `accountId` INT NULL,
  `clientPunchId` VARCHAR(64) NOT NULL,
  `installationId` VARCHAR(128) NOT NULL,
  `deviceTime` DATETIME(3) NULL,
  `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `timeBasis` VARCHAR(12) NOT NULL,
  `ageSeconds` INT NULL,
  `clockDriftS` INT NULL,
  `accuracyM` INT NULL,
  `isMock` TINYINT(1) NOT NULL DEFAULT 0,
  `locationId` INT NULL,
  `radiusM` INT NULL,
  `flags` VARCHAR(255) NOT NULL DEFAULT '',
  `photoName` VARCHAR(64) NULL,
  `photoMime` VARCHAR(16) NULL,
  `photoBytes` INT NULL,
  `photoAt` DATETIME(3) NULL,
  `photoDeletedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `app_punches_punchId_key` (`punchId`),
  UNIQUE INDEX `app_punches_staffId_clientPunchId_key` (`staffId`, `clientPunchId`),
  INDEX `app_punches_receivedAt_idx` (`receivedAt`),
  INDEX `app_punches_photoAt_idx` (`photoAt`),
  CONSTRAINT `app_punches_punchId_fkey` FOREIGN KEY (`punchId`)
    REFERENCES `punches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_photo_access_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `appPunchId` INT NOT NULL,
  `staffId` INT NOT NULL,
  `accountId` INT NULL,
  `actorLabel` VARCHAR(190) NOT NULL,
  `action` VARCHAR(16) NOT NULL,
  `ipAddress` VARCHAR(45) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `app_photo_access_logs_appPunchId_idx` (`appPunchId`),
  INDEX `app_photo_access_logs_staffId_idx` (`staffId`),
  INDEX `app_photo_access_logs_createdAt_idx` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `push_devices` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `accountId` INT NOT NULL,
  `installationId` VARCHAR(128) NOT NULL,
  `provider` VARCHAR(8) NOT NULL,
  `tokenEncrypted` TEXT NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  `lastSentAt` DATETIME(3) NULL,
  `lastError` VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `push_devices_tokenHash_key` (`tokenHash`),
  UNIQUE INDEX `push_devices_accountId_installationId_key` (`accountId`, `installationId`),
  CONSTRAINT `push_devices_accountId_fkey` FOREIGN KEY (`accountId`)
    REFERENCES `user_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `push_providers` (
  `provider` VARCHAR(8) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `configEncrypted` TEXT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  `updatedBy` INT NULL,
  PRIMARY KEY (`provider`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
