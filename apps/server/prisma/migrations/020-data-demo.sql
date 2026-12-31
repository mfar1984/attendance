-- ---------------------------------------------------------------------------
-- Demo data registry.
--
-- Additive only: one new table. Nothing is dropped, no type is changed, no
-- existing column is added to and no existing row is rewritten.
--
-- ## demo_data_rows
--
-- One row for every row `scripts/data-demo.mts` inserts (staff, departments,
-- work patterns, requests, payroll periods, accounts, roles, settings rows it
-- adds, and so on). It is the internal mark that says "this is demo data": no
-- column on the demo rows themselves changes, nothing on screen says DEMO, and
-- `data-demo.mts buang` removes exactly the rows listed here and nothing else.
--
-- `payload` holds what a row looked like before the script changed it, for the
-- few rows it changes rather than adds (an approval chain replaced only when
-- the operator asks for it). `buang` writes those back.
--
-- The notification dispatcher reads this table too: no SMS and no app push is
-- sent to a staff member listed here, so a made-up phone number that happens
-- to belong to somebody real never receives a message.
--
-- ## Re-running this is safe
--
-- `CREATE TABLE IF NOT EXISTS`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `demo_data_rows` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tableName` VARCHAR(64) NOT NULL,
  `rowId` INT NOT NULL,
  `payload` JSON NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `demo_data_rows_tableName_rowId_key` (`tableName`, `rowId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
