-- ---------------------------------------------------------------------------
-- LINDUNG 24 Jam: when each rate's phase ends, so the screen can warn before it does.
--
-- Additive only: one nullable column. Nothing is dropped and no existing value
-- is changed. The one statement that writes fills the NEW column on the seeded
-- phase 1 row, and only while it is still empty, so a date finance has since
-- corrected is never put back.
--
-- ## Why a date and not the next row
--
-- Phase 2 is announced "tertakluk kepada ketetapan dan tarikh kuat kuasanya"
-- (FAQ PERKESO Ver2.3/FAQL24/JUN26), so its row is not entered until the rate
-- and date are fixed. Until then the phase 1 row is the last row, and the run
-- keeps using it after the phase is over. The end date is what lets the screen
-- say so ahead of time instead of the shortfall being found afterwards.
--
--   Phase 1: 0.75% from 1 Jun 2026 to 31 May 2028 (same FAQ).
--
-- ## Re-running this is safe
--
-- The column is guarded through `information_schema`; the fill only touches a
-- row whose new column is still NULL.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_lindung_rates'
       AND COLUMN_NAME  = 'phaseEndsOn') = 0,
  'ALTER TABLE `payroll_lindung_rates` ADD COLUMN `phaseEndsOn` DATE NULL AFTER `wageCeiling`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Phase 1's end, on the phase 1 row only, and only into the empty new column.
UPDATE `payroll_lindung_rates`
   SET `phaseEndsOn` = '2028-05-31'
 WHERE `effectiveFrom` = '2026-06-01'
   AND `phaseEndsOn` IS NULL;
