-- ---------------------------------------------------------------------------
-- `device_roster_readings` and `device_roster_people`: what a terminal holds in
-- its own user list, read at a particular moment.
--
-- Additive only. Two new tables, no column added to anything that exists, and
-- nothing dropped. Nothing writes a row here until somebody presses read on the
-- Staff Directory's terminal tab, so applying this changes no behaviour at all.
--
-- ## Why two tables
--
-- The attempt has to be durable separately from its result. A full unit holds up
-- to 1500 people and reading one over a hospital link takes longer than any
-- browser request can wait, so the pull runs in the background and the header row
-- is both its status and its single-flight guard — `status = 'pending'` for a
-- device is what refuses a second pull. An in-memory flag shows a dead pull as
-- running forever, which is the lesson `device_sync_state.syncingSince` records.
--
-- The people rows hang off the reading rather than off the device. "This unit
-- held 1001 at 14:30 today" is a fact about a moment: a successful pull deletes
-- the previous reading and the whole set goes with it, so these rows need no
-- status columns and nothing has to be reconciled person by person.
--
-- ## This is a cache, and the delete path says so
--
-- `apps/server/src/devices/removal.ts` classifies both tables on the swept side,
-- for the reason `device_snapshots` and `unmapped_device_users` already are: a
-- reading is what a terminal said, re-readable by definition, and it carries
-- nothing a human wrote. The decision lands in `device_enrolments`, which blocks.
--
-- ## Re-running this is safe
--
-- `CREATE TABLE IF NOT EXISTS` is not enough on its own, which is a lesson from
-- `001`: a half-applied first run leaves the table present and the guard then
-- reports success without creating the index or the constraint the code needs. So
-- each foreign key and each index is guarded through `information_schema`
-- separately.
--
-- MySQL 8 has no `ADD ... IF NOT EXISTS` (MariaDB does, and the driver package
-- name here is misleading on that point), hence PREPARE/EXECUTE.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `device_roster_readings` (
  `id`       INT NOT NULL AUTO_INCREMENT,
  `deviceId` INT NOT NULL,

  -- `pending`, `succeeded` or `failed`. A string rather than an ENUM for the
  -- reason every other status column here is one: adding a state must not be an
  -- ALTER on a table the application is writing to.
  `status` VARCHAR(16) NOT NULL DEFAULT 'pending',

  -- How many people the terminal reported. Written on success, beside `readAt`.
  `peopleRead` INT NOT NULL DEFAULT 0,

  `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  -- When the read FINISHED, set only on success — the date in "a dated reading".
  -- Null while pending and null on failure, so nothing can present a half-written
  -- list as a reading of the terminal. `startedAt` is kept separately because a
  -- pending row that has been running for an hour is what an operator needs to see.
  `readAt` DATETIME(3) NULL,

  -- Why the attempt failed, in the driver's own words.
  `error` VARCHAR(500) NULL,

  -- Who asked for the read. Deliberately NOT a foreign key, following
  -- `device_enrolments.confirmedBy`: the row is disposable and superseded by the
  -- next pull, so a dangling account id costs nothing and this saves a guarded
  -- constraint block below.
  `requestedBy` INT NULL,

  PRIMARY KEY (`id`)
) ENGINE = InnoDB
  DEFAULT CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `device_roster_people` (
  `id`        INT NOT NULL AUTO_INCREMENT,
  `readingId` INT NOT NULL,

  -- The identifier as it exists on that terminal. 32 characters because that is
  -- the terminal's own limit, the same ceiling `device_enrolments` uses.
  `deviceEmployeeNo` VARCHAR(32) NOT NULL,

  -- The terminal's own name field. Editable at the keypad, neither unique nor
  -- trustworthy: a search hint for whoever reviews the list, never a match.
  `deviceName` VARCHAR(128) NULL,

  `numOfFace` INT NOT NULL DEFAULT 0,
  `numOfFp`   INT NOT NULL DEFAULT 0,
  `numOfCard` INT NOT NULL DEFAULT 0,

  PRIMARY KEY (`id`)
) ENGINE = InnoDB
  DEFAULT CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- CASCADE, like `device_snapshots` and for the same reason.
--
-- These rows describe a device. If the device row goes they describe nothing, and
-- keeping them would leave a user list on file for a terminal that no longer
-- exists. `removal.ts` deletes them by name anyway, before the device, so the
-- cascade is the backstop rather than the mechanism.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA    = DATABASE()
       AND TABLE_NAME      = 'device_roster_readings'
       AND CONSTRAINT_NAME = 'device_roster_readings_deviceId_fkey') = 0,
  'ALTER TABLE `device_roster_readings`
     ADD CONSTRAINT `device_roster_readings_deviceId_fkey`
     FOREIGN KEY (`deviceId`) REFERENCES `devices` (`id`)
     ON DELETE CASCADE ON UPDATE CASCADE',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- Both halves of every query against this table: the current reading for one
-- device, and the pending-guard lookup that refuses a second pull.
--
-- Guarded separately from the CREATE above, because a half-applied first run
-- would leave the table present and this missing — and `CREATE TABLE IF NOT
-- EXISTS` would then report success without ever creating it.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'device_roster_readings'
       AND INDEX_NAME   = 'device_roster_readings_deviceId_status_idx') = 0,
  'CREATE INDEX `device_roster_readings_deviceId_status_idx`
     ON `device_roster_readings` (`deviceId`, `status`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- The people rows belong to the reading, so they go when it is superseded.
--
-- This cascade is the mechanism rather than a backstop: a successful pull deletes
-- the previous reading, and a thousand person rows going with it is the supersede.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA    = DATABASE()
       AND TABLE_NAME      = 'device_roster_people'
       AND CONSTRAINT_NAME = 'device_roster_people_readingId_fkey') = 0,
  'ALTER TABLE `device_roster_people`
     ADD CONSTRAINT `device_roster_people_readingId_fkey`
     FOREIGN KEY (`readingId`) REFERENCES `device_roster_readings` (`id`)
     ON DELETE CASCADE ON UPDATE CASCADE',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- One identifier appears at most once in one reading.
--
-- Not a nicety: the write is batched with `skipDuplicates`, which needs this
-- constraint to have anything to skip against. A protocol iterator that repeats a
-- record would otherwise turn one person into two rows in the list somebody is
-- reviewing, and they would have no way to tell which was real.
--
-- Also serves every lookup by `readingId`, which is the leading column, so no
-- separate index on that column is created and the schema declares none. The
-- same reason `device_enrolments` indexes `staffId` and not `deviceId`.
-- ---------------------------------------------------------------------------
SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'device_roster_people'
       AND INDEX_NAME   = 'device_roster_people_readingId_deviceEmployeeNo_key') = 0,
  'CREATE UNIQUE INDEX `device_roster_people_readingId_deviceEmployeeNo_key`
     ON `device_roster_people` (`readingId`, `deviceEmployeeNo`)',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
