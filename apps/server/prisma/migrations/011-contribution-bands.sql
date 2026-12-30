-- ---------------------------------------------------------------------------
-- Statutory contribution BAND tables (SOCSO, EIS, LINDUNG 24 Jam) as data.
--
-- Additive only: one new table, filled here, and two new payslip columns.
-- Nothing is dropped, no type is changed, no existing row is rewritten.
--
-- ## Not in use until an administrator turns it on
--
-- The payroll run keeps its percentage arithmetic until the setting
-- `contributionBands` is '1', and that can only be set by an administrator
-- after ticking `bandsReviewed` (see routes/payroll.ts). Payslips already
-- approved, paid or closed are never rebuilt, so they do not change.
--
-- ## Where every row comes from
--
-- Each row's `source` names the official document and its row number:
--   - socso (first, second) and lindung: PERKESO, "Akta Keselamatan Sosial
--     Pekerja 1969 (Akta 4): Kadar caruman baharu merangkumi Skim Kemalangan
--     Bukan Bencana Kerja (SKBBK)", the file linked as "Jadual Caruman Akta 4"
--     on perkeso.gov.my "Kadar Caruman":
--     https://perkeso.gov.my/images/lindung/lindung-24-jam/JadualCarumanBaharuTermasukSKBBK.pdf
--     Jenis Pertama: employer, employee (keilatan), employee (SKBBK).
--     Jenis Kedua: employer, employee (SKBBK). The SKBBK share is LINDUNG 24 Jam.
--   - eis: PERKESO, "Kadar Caruman Sistem Insurans Pekerjaan (Akta 800)",
--     linked as "Jadual Caruman Akta 800" on the same page:
--     https://perkeso.gov.my/images/dokumen/101024%20-%20Kadar%20Caruman%20Akta%20800.pdf
--
-- ## Dates
--
--   - socso and lindung from 2026-06-01: the Act 4 table includes the SKBBK
--     share, which starts with LINDUNG phase 1 on 1 June 2026. The document
--     itself carries no date, so no earlier month is claimed for it.
--   - lindung until 2028-05-31: phase 1 at 0.75% (FAQ PERKESO
--     Ver2.3/FAQL24/JUN26). Phase 2 is not entered: no official band table
--     for it has been published.
--   - eis from 2024-10-01: the RM6,000 wage ceiling, per perkeso.gov.my
--     "Kadar Caruman" ("Bermula 1 Oktober 2024 ... RM6,000 sebulan").
--
-- ## KWSP is NOT here
--
-- The KWSP Third Schedule could not be downloaded (kwsp.gov.my refused the
-- request). EPF stays on the percentage settings until the official file is
-- supplied. No KWSP figure was taken from anywhere else.
--
-- ## Bands
--
-- A wage belongs to the row with wageFrom < wage <= wageTo. `wageTo` NULL is
-- the top row ("melebihi RM6,000"). Row 1 is "gaji hingga RM30": wageFrom 0.
--
-- ## Re-running this is safe
--
-- CREATE TABLE IF NOT EXISTS, INSERT IGNORE on a unique key, and each payslip
-- column guarded through `information_schema`.
--
-- Back up first, every time:
--   mysqldump -u <user> -p <database> > pre-migration-$(date +%F).sql
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `payroll_contribution_bands` (
  `id`            INT NOT NULL AUTO_INCREMENT,
  `scheme`        VARCHAR(12)   NOT NULL,
  `category`      VARCHAR(12)   NOT NULL,
  `effectiveFrom` DATE          NOT NULL,
  `effectiveTo`   DATE          NULL,
  `wageFrom`      DECIMAL(12,2) NOT NULL,
  `wageTo`        DECIMAL(12,2) NULL,
  `employer`      DECIMAL(10,2) NOT NULL,
  `employee`      DECIMAL(10,2) NOT NULL,
  `source`        VARCHAR(255)  NOT NULL,
  `createdAt`     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payroll_contribution_bands_band_key` (`scheme`, `category`, `effectiveFrom`, `wageFrom`),
  KEY `payroll_contribution_bands_lookup_idx` (`scheme`, `effectiveFrom`)
) ENGINE = InnoDB
  DEFAULT CHARACTER SET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

INSERT IGNORE INTO `payroll_contribution_bands`
  (`scheme`, `category`, `effectiveFrom`, `effectiveTo`, `wageFrom`, `wageTo`, `employer`, `employee`, `source`)
VALUES
('socso','first','2026-06-01',NULL,0.00,30.00,0.40,0.10,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 1'),
('socso','second','2026-06-01',NULL,0.00,30.00,0.30,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 1'),
('lindung','all','2026-06-01','2028-05-31',0.00,30.00,0.00,0.20,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 1'),
('eis','all','2024-10-01',NULL,0.00,30.00,0.05,0.05,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 1'),
('socso','first','2026-06-01',NULL,30.00,50.00,0.70,0.20,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 2'),
('socso','second','2026-06-01',NULL,30.00,50.00,0.50,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 2'),
('lindung','all','2026-06-01','2028-05-31',30.00,50.00,0.00,0.30,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 2'),
('eis','all','2024-10-01',NULL,30.00,50.00,0.10,0.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 2'),
('socso','first','2026-06-01',NULL,50.00,70.00,1.10,0.30,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 3'),
('socso','second','2026-06-01',NULL,50.00,70.00,0.80,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 3'),
('lindung','all','2026-06-01','2028-05-31',50.00,70.00,0.00,0.50,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 3'),
('eis','all','2024-10-01',NULL,50.00,70.00,0.15,0.15,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 3'),
('socso','first','2026-06-01',NULL,70.00,100.00,1.50,0.40,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 4'),
('socso','second','2026-06-01',NULL,70.00,100.00,1.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 4'),
('lindung','all','2026-06-01','2028-05-31',70.00,100.00,0.00,0.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 4'),
('eis','all','2024-10-01',NULL,70.00,100.00,0.20,0.20,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 4'),
('socso','first','2026-06-01',NULL,100.00,140.00,2.10,0.60,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 5'),
('socso','second','2026-06-01',NULL,100.00,140.00,1.50,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 5'),
('lindung','all','2026-06-01','2028-05-31',100.00,140.00,0.00,0.90,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 5'),
('eis','all','2024-10-01',NULL,100.00,140.00,0.25,0.25,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 5'),
('socso','first','2026-06-01',NULL,140.00,200.00,2.95,0.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 6'),
('socso','second','2026-06-01',NULL,140.00,200.00,2.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 6'),
('lindung','all','2026-06-01','2028-05-31',140.00,200.00,0.00,1.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 6'),
('eis','all','2024-10-01',NULL,140.00,200.00,0.35,0.35,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 6'),
('socso','first','2026-06-01',NULL,200.00,300.00,4.35,1.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 7'),
('socso','second','2026-06-01',NULL,200.00,300.00,3.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 7'),
('lindung','all','2026-06-01','2028-05-31',200.00,300.00,0.00,1.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 7'),
('eis','all','2024-10-01',NULL,200.00,300.00,0.50,0.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 7'),
('socso','first','2026-06-01',NULL,300.00,400.00,6.15,1.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 8'),
('socso','second','2026-06-01',NULL,300.00,400.00,4.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 8'),
('lindung','all','2026-06-01','2028-05-31',300.00,400.00,0.00,2.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 8'),
('eis','all','2024-10-01',NULL,300.00,400.00,0.70,0.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 8'),
('socso','first','2026-06-01',NULL,400.00,500.00,7.85,2.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 9'),
('socso','second','2026-06-01',NULL,400.00,500.00,5.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 9'),
('lindung','all','2026-06-01','2028-05-31',400.00,500.00,0.00,3.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 9'),
('eis','all','2024-10-01',NULL,400.00,500.00,0.90,0.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 9'),
('socso','first','2026-06-01',NULL,500.00,600.00,9.65,2.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 10'),
('socso','second','2026-06-01',NULL,500.00,600.00,6.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 10'),
('lindung','all','2026-06-01','2028-05-31',500.00,600.00,0.00,4.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 10'),
('eis','all','2024-10-01',NULL,500.00,600.00,1.10,1.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 10'),
('socso','first','2026-06-01',NULL,600.00,700.00,11.35,3.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 11'),
('socso','second','2026-06-01',NULL,600.00,700.00,8.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 11'),
('lindung','all','2026-06-01','2028-05-31',600.00,700.00,0.00,4.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 11'),
('eis','all','2024-10-01',NULL,600.00,700.00,1.30,1.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 11'),
('socso','first','2026-06-01',NULL,700.00,800.00,13.15,3.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 12'),
('socso','second','2026-06-01',NULL,700.00,800.00,9.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 12'),
('lindung','all','2026-06-01','2028-05-31',700.00,800.00,0.00,5.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 12'),
('eis','all','2024-10-01',NULL,700.00,800.00,1.50,1.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 12'),
('socso','first','2026-06-01',NULL,800.00,900.00,14.85,4.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 13'),
('socso','second','2026-06-01',NULL,800.00,900.00,10.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 13'),
('lindung','all','2026-06-01','2028-05-31',800.00,900.00,0.00,6.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 13'),
('eis','all','2024-10-01',NULL,800.00,900.00,1.70,1.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 13'),
('socso','first','2026-06-01',NULL,900.00,1000.00,16.65,4.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 14'),
('socso','second','2026-06-01',NULL,900.00,1000.00,11.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 14'),
('lindung','all','2026-06-01','2028-05-31',900.00,1000.00,0.00,7.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 14'),
('eis','all','2024-10-01',NULL,900.00,1000.00,1.90,1.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 14'),
('socso','first','2026-06-01',NULL,1000.00,1100.00,18.35,5.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 15'),
('socso','second','2026-06-01',NULL,1000.00,1100.00,13.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 15'),
('lindung','all','2026-06-01','2028-05-31',1000.00,1100.00,0.00,7.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 15'),
('eis','all','2024-10-01',NULL,1000.00,1100.00,2.10,2.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 15'),
('socso','first','2026-06-01',NULL,1100.00,1200.00,20.15,5.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 16'),
('socso','second','2026-06-01',NULL,1100.00,1200.00,14.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 16'),
('lindung','all','2026-06-01','2028-05-31',1100.00,1200.00,0.00,8.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 16'),
('eis','all','2024-10-01',NULL,1100.00,1200.00,2.30,2.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 16'),
('socso','first','2026-06-01',NULL,1200.00,1300.00,21.85,6.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 17'),
('socso','second','2026-06-01',NULL,1200.00,1300.00,15.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 17'),
('lindung','all','2026-06-01','2028-05-31',1200.00,1300.00,0.00,9.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 17'),
('eis','all','2024-10-01',NULL,1200.00,1300.00,2.50,2.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 17'),
('socso','first','2026-06-01',NULL,1300.00,1400.00,23.65,6.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 18'),
('socso','second','2026-06-01',NULL,1300.00,1400.00,16.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 18'),
('lindung','all','2026-06-01','2028-05-31',1300.00,1400.00,0.00,10.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 18'),
('eis','all','2024-10-01',NULL,1300.00,1400.00,2.70,2.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 18'),
('socso','first','2026-06-01',NULL,1400.00,1500.00,25.35,7.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 19'),
('socso','second','2026-06-01',NULL,1400.00,1500.00,18.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 19'),
('lindung','all','2026-06-01','2028-05-31',1400.00,1500.00,0.00,10.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 19'),
('eis','all','2024-10-01',NULL,1400.00,1500.00,2.90,2.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 19'),
('socso','first','2026-06-01',NULL,1500.00,1600.00,27.15,7.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 20'),
('socso','second','2026-06-01',NULL,1500.00,1600.00,19.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 20'),
('lindung','all','2026-06-01','2028-05-31',1500.00,1600.00,0.00,11.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 20'),
('eis','all','2024-10-01',NULL,1500.00,1600.00,3.10,3.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 20'),
('socso','first','2026-06-01',NULL,1600.00,1700.00,28.85,8.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 21'),
('socso','second','2026-06-01',NULL,1600.00,1700.00,20.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 21'),
('lindung','all','2026-06-01','2028-05-31',1600.00,1700.00,0.00,12.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 21'),
('eis','all','2024-10-01',NULL,1600.00,1700.00,3.30,3.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 21'),
('socso','first','2026-06-01',NULL,1700.00,1800.00,30.65,8.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 22'),
('socso','second','2026-06-01',NULL,1700.00,1800.00,21.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 22'),
('lindung','all','2026-06-01','2028-05-31',1700.00,1800.00,0.00,13.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 22'),
('eis','all','2024-10-01',NULL,1700.00,1800.00,3.50,3.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 22'),
('socso','first','2026-06-01',NULL,1800.00,1900.00,32.35,9.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 23'),
('socso','second','2026-06-01',NULL,1800.00,1900.00,23.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 23'),
('lindung','all','2026-06-01','2028-05-31',1800.00,1900.00,0.00,13.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 23'),
('eis','all','2024-10-01',NULL,1800.00,1900.00,3.70,3.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 23'),
('socso','first','2026-06-01',NULL,1900.00,2000.00,34.15,9.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 24'),
('socso','second','2026-06-01',NULL,1900.00,2000.00,24.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 24'),
('lindung','all','2026-06-01','2028-05-31',1900.00,2000.00,0.00,14.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 24'),
('eis','all','2024-10-01',NULL,1900.00,2000.00,3.90,3.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 24'),
('socso','first','2026-06-01',NULL,2000.00,2100.00,35.85,10.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 25'),
('socso','second','2026-06-01',NULL,2000.00,2100.00,25.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 25'),
('lindung','all','2026-06-01','2028-05-31',2000.00,2100.00,0.00,15.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 25'),
('eis','all','2024-10-01',NULL,2000.00,2100.00,4.10,4.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 25'),
('socso','first','2026-06-01',NULL,2100.00,2200.00,37.65,10.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 26'),
('socso','second','2026-06-01',NULL,2100.00,2200.00,26.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 26'),
('lindung','all','2026-06-01','2028-05-31',2100.00,2200.00,0.00,16.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 26'),
('eis','all','2024-10-01',NULL,2100.00,2200.00,4.30,4.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 26'),
('socso','first','2026-06-01',NULL,2200.00,2300.00,39.35,11.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 27'),
('socso','second','2026-06-01',NULL,2200.00,2300.00,28.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 27'),
('lindung','all','2026-06-01','2028-05-31',2200.00,2300.00,0.00,16.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 27'),
('eis','all','2024-10-01',NULL,2200.00,2300.00,4.50,4.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 27'),
('socso','first','2026-06-01',NULL,2300.00,2400.00,41.15,11.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 28'),
('socso','second','2026-06-01',NULL,2300.00,2400.00,29.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 28'),
('lindung','all','2026-06-01','2028-05-31',2300.00,2400.00,0.00,17.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 28'),
('eis','all','2024-10-01',NULL,2300.00,2400.00,4.70,4.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 28'),
('socso','first','2026-06-01',NULL,2400.00,2500.00,42.85,12.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 29'),
('socso','second','2026-06-01',NULL,2400.00,2500.00,30.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 29'),
('lindung','all','2026-06-01','2028-05-31',2400.00,2500.00,0.00,18.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 29'),
('eis','all','2024-10-01',NULL,2400.00,2500.00,4.90,4.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 29'),
('socso','first','2026-06-01',NULL,2500.00,2600.00,44.65,12.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 30'),
('socso','second','2026-06-01',NULL,2500.00,2600.00,31.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 30'),
('lindung','all','2026-06-01','2028-05-31',2500.00,2600.00,0.00,19.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 30'),
('eis','all','2024-10-01',NULL,2500.00,2600.00,5.10,5.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 30'),
('socso','first','2026-06-01',NULL,2600.00,2700.00,46.35,13.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 31'),
('socso','second','2026-06-01',NULL,2600.00,2700.00,33.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 31'),
('lindung','all','2026-06-01','2028-05-31',2600.00,2700.00,0.00,19.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 31'),
('eis','all','2024-10-01',NULL,2600.00,2700.00,5.30,5.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 31'),
('socso','first','2026-06-01',NULL,2700.00,2800.00,48.15,13.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 32'),
('socso','second','2026-06-01',NULL,2700.00,2800.00,34.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 32'),
('lindung','all','2026-06-01','2028-05-31',2700.00,2800.00,0.00,20.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 32'),
('eis','all','2024-10-01',NULL,2700.00,2800.00,5.50,5.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 32'),
('socso','first','2026-06-01',NULL,2800.00,2900.00,49.85,14.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 33'),
('socso','second','2026-06-01',NULL,2800.00,2900.00,35.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 33'),
('lindung','all','2026-06-01','2028-05-31',2800.00,2900.00,0.00,21.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 33'),
('eis','all','2024-10-01',NULL,2800.00,2900.00,5.70,5.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 33'),
('socso','first','2026-06-01',NULL,2900.00,3000.00,51.65,14.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 34'),
('socso','second','2026-06-01',NULL,2900.00,3000.00,36.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 34'),
('lindung','all','2026-06-01','2028-05-31',2900.00,3000.00,0.00,22.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 34'),
('eis','all','2024-10-01',NULL,2900.00,3000.00,5.90,5.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 34'),
('socso','first','2026-06-01',NULL,3000.00,3100.00,53.35,15.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 35'),
('socso','second','2026-06-01',NULL,3000.00,3100.00,38.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 35'),
('lindung','all','2026-06-01','2028-05-31',3000.00,3100.00,0.00,22.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 35'),
('eis','all','2024-10-01',NULL,3000.00,3100.00,6.10,6.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 35'),
('socso','first','2026-06-01',NULL,3100.00,3200.00,55.15,15.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 36'),
('socso','second','2026-06-01',NULL,3100.00,3200.00,39.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 36'),
('lindung','all','2026-06-01','2028-05-31',3100.00,3200.00,0.00,23.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 36'),
('eis','all','2024-10-01',NULL,3100.00,3200.00,6.30,6.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 36'),
('socso','first','2026-06-01',NULL,3200.00,3300.00,56.85,16.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 37'),
('socso','second','2026-06-01',NULL,3200.00,3300.00,40.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 37'),
('lindung','all','2026-06-01','2028-05-31',3200.00,3300.00,0.00,24.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 37'),
('eis','all','2024-10-01',NULL,3200.00,3300.00,6.50,6.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 37'),
('socso','first','2026-06-01',NULL,3300.00,3400.00,58.65,16.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 38'),
('socso','second','2026-06-01',NULL,3300.00,3400.00,41.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 38'),
('lindung','all','2026-06-01','2028-05-31',3300.00,3400.00,0.00,25.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 38'),
('eis','all','2024-10-01',NULL,3300.00,3400.00,6.70,6.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 38'),
('socso','first','2026-06-01',NULL,3400.00,3500.00,60.35,17.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 39'),
('socso','second','2026-06-01',NULL,3400.00,3500.00,43.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 39'),
('lindung','all','2026-06-01','2028-05-31',3400.00,3500.00,0.00,25.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 39'),
('eis','all','2024-10-01',NULL,3400.00,3500.00,6.90,6.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 39'),
('socso','first','2026-06-01',NULL,3500.00,3600.00,62.15,17.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 40'),
('socso','second','2026-06-01',NULL,3500.00,3600.00,44.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 40'),
('lindung','all','2026-06-01','2028-05-31',3500.00,3600.00,0.00,26.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 40'),
('eis','all','2024-10-01',NULL,3500.00,3600.00,7.10,7.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 40'),
('socso','first','2026-06-01',NULL,3600.00,3700.00,63.85,18.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 41'),
('socso','second','2026-06-01',NULL,3600.00,3700.00,45.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 41'),
('lindung','all','2026-06-01','2028-05-31',3600.00,3700.00,0.00,27.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 41'),
('eis','all','2024-10-01',NULL,3600.00,3700.00,7.30,7.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 41'),
('socso','first','2026-06-01',NULL,3700.00,3800.00,65.65,18.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 42'),
('socso','second','2026-06-01',NULL,3700.00,3800.00,46.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 42'),
('lindung','all','2026-06-01','2028-05-31',3700.00,3800.00,0.00,28.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 42'),
('eis','all','2024-10-01',NULL,3700.00,3800.00,7.50,7.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 42'),
('socso','first','2026-06-01',NULL,3800.00,3900.00,67.35,19.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 43'),
('socso','second','2026-06-01',NULL,3800.00,3900.00,48.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 43'),
('lindung','all','2026-06-01','2028-05-31',3800.00,3900.00,0.00,28.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 43'),
('eis','all','2024-10-01',NULL,3800.00,3900.00,7.70,7.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 43'),
('socso','first','2026-06-01',NULL,3900.00,4000.00,69.15,19.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 44'),
('socso','second','2026-06-01',NULL,3900.00,4000.00,49.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 44'),
('lindung','all','2026-06-01','2028-05-31',3900.00,4000.00,0.00,29.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 44'),
('eis','all','2024-10-01',NULL,3900.00,4000.00,7.90,7.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 44'),
('socso','first','2026-06-01',NULL,4000.00,4100.00,70.85,20.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 45'),
('socso','second','2026-06-01',NULL,4000.00,4100.00,50.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 45'),
('lindung','all','2026-06-01','2028-05-31',4000.00,4100.00,0.00,30.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 45'),
('eis','all','2024-10-01',NULL,4000.00,4100.00,8.10,8.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 45'),
('socso','first','2026-06-01',NULL,4100.00,4200.00,72.65,20.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 46'),
('socso','second','2026-06-01',NULL,4100.00,4200.00,51.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 46'),
('lindung','all','2026-06-01','2028-05-31',4100.00,4200.00,0.00,31.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 46'),
('eis','all','2024-10-01',NULL,4100.00,4200.00,8.30,8.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 46'),
('socso','first','2026-06-01',NULL,4200.00,4300.00,74.35,21.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 47'),
('socso','second','2026-06-01',NULL,4200.00,4300.00,53.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 47'),
('lindung','all','2026-06-01','2028-05-31',4200.00,4300.00,0.00,31.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 47'),
('eis','all','2024-10-01',NULL,4200.00,4300.00,8.50,8.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 47'),
('socso','first','2026-06-01',NULL,4300.00,4400.00,76.15,21.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 48'),
('socso','second','2026-06-01',NULL,4300.00,4400.00,54.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 48'),
('lindung','all','2026-06-01','2028-05-31',4300.00,4400.00,0.00,32.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 48'),
('eis','all','2024-10-01',NULL,4300.00,4400.00,8.70,8.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 48'),
('socso','first','2026-06-01',NULL,4400.00,4500.00,77.85,22.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 49'),
('socso','second','2026-06-01',NULL,4400.00,4500.00,55.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 49'),
('lindung','all','2026-06-01','2028-05-31',4400.00,4500.00,0.00,33.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 49'),
('eis','all','2024-10-01',NULL,4400.00,4500.00,8.90,8.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 49'),
('socso','first','2026-06-01',NULL,4500.00,4600.00,79.65,22.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 50'),
('socso','second','2026-06-01',NULL,4500.00,4600.00,56.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 50'),
('lindung','all','2026-06-01','2028-05-31',4500.00,4600.00,0.00,34.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 50'),
('eis','all','2024-10-01',NULL,4500.00,4600.00,9.10,9.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 50'),
('socso','first','2026-06-01',NULL,4600.00,4700.00,81.35,23.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 51'),
('socso','second','2026-06-01',NULL,4600.00,4700.00,58.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 51'),
('lindung','all','2026-06-01','2028-05-31',4600.00,4700.00,0.00,34.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 51'),
('eis','all','2024-10-01',NULL,4600.00,4700.00,9.30,9.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 51'),
('socso','first','2026-06-01',NULL,4700.00,4800.00,83.15,23.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 52'),
('socso','second','2026-06-01',NULL,4700.00,4800.00,59.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 52'),
('lindung','all','2026-06-01','2028-05-31',4700.00,4800.00,0.00,35.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 52'),
('eis','all','2024-10-01',NULL,4700.00,4800.00,9.50,9.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 52'),
('socso','first','2026-06-01',NULL,4800.00,4900.00,84.85,24.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 53'),
('socso','second','2026-06-01',NULL,4800.00,4900.00,60.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 53'),
('lindung','all','2026-06-01','2028-05-31',4800.00,4900.00,0.00,36.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 53'),
('eis','all','2024-10-01',NULL,4800.00,4900.00,9.70,9.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 53'),
('socso','first','2026-06-01',NULL,4900.00,5000.00,86.65,24.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 54'),
('socso','second','2026-06-01',NULL,4900.00,5000.00,61.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 54'),
('lindung','all','2026-06-01','2028-05-31',4900.00,5000.00,0.00,37.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 54'),
('eis','all','2024-10-01',NULL,4900.00,5000.00,9.90,9.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 54'),
('socso','first','2026-06-01',NULL,5000.00,5100.00,88.35,25.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 55'),
('socso','second','2026-06-01',NULL,5000.00,5100.00,63.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 55'),
('lindung','all','2026-06-01','2028-05-31',5000.00,5100.00,0.00,37.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 55'),
('eis','all','2024-10-01',NULL,5000.00,5100.00,10.10,10.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 55'),
('socso','first','2026-06-01',NULL,5100.00,5200.00,90.15,25.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 56'),
('socso','second','2026-06-01',NULL,5100.00,5200.00,64.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 56'),
('lindung','all','2026-06-01','2028-05-31',5100.00,5200.00,0.00,38.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 56'),
('eis','all','2024-10-01',NULL,5100.00,5200.00,10.30,10.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 56'),
('socso','first','2026-06-01',NULL,5200.00,5300.00,91.85,26.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 57'),
('socso','second','2026-06-01',NULL,5200.00,5300.00,65.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 57'),
('lindung','all','2026-06-01','2028-05-31',5200.00,5300.00,0.00,39.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 57'),
('eis','all','2024-10-01',NULL,5200.00,5300.00,10.50,10.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 57'),
('socso','first','2026-06-01',NULL,5300.00,5400.00,93.65,26.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 58'),
('socso','second','2026-06-01',NULL,5300.00,5400.00,66.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 58'),
('lindung','all','2026-06-01','2028-05-31',5300.00,5400.00,0.00,40.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 58'),
('eis','all','2024-10-01',NULL,5300.00,5400.00,10.70,10.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 58'),
('socso','first','2026-06-01',NULL,5400.00,5500.00,95.35,27.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 59'),
('socso','second','2026-06-01',NULL,5400.00,5500.00,68.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 59'),
('lindung','all','2026-06-01','2028-05-31',5400.00,5500.00,0.00,40.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 59'),
('eis','all','2024-10-01',NULL,5400.00,5500.00,10.90,10.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 59'),
('socso','first','2026-06-01',NULL,5500.00,5600.00,97.15,27.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 60'),
('socso','second','2026-06-01',NULL,5500.00,5600.00,69.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 60'),
('lindung','all','2026-06-01','2028-05-31',5500.00,5600.00,0.00,41.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 60'),
('eis','all','2024-10-01',NULL,5500.00,5600.00,11.10,11.10,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 60'),
('socso','first','2026-06-01',NULL,5600.00,5700.00,98.85,28.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 61'),
('socso','second','2026-06-01',NULL,5600.00,5700.00,70.60,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 61'),
('lindung','all','2026-06-01','2028-05-31',5600.00,5700.00,0.00,42.35,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 61'),
('eis','all','2024-10-01',NULL,5600.00,5700.00,11.30,11.30,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 61'),
('socso','first','2026-06-01',NULL,5700.00,5800.00,100.65,28.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 62'),
('socso','second','2026-06-01',NULL,5700.00,5800.00,71.90,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 62'),
('lindung','all','2026-06-01','2028-05-31',5700.00,5800.00,0.00,43.15,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 62'),
('eis','all','2024-10-01',NULL,5700.00,5800.00,11.50,11.50,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 62'),
('socso','first','2026-06-01',NULL,5800.00,5900.00,102.35,29.25,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 63'),
('socso','second','2026-06-01',NULL,5800.00,5900.00,73.10,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 63'),
('lindung','all','2026-06-01','2028-05-31',5800.00,5900.00,0.00,43.85,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 63'),
('eis','all','2024-10-01',NULL,5800.00,5900.00,11.70,11.70,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 63'),
('socso','first','2026-06-01',NULL,5900.00,6000.00,104.15,29.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 64'),
('socso','second','2026-06-01',NULL,5900.00,6000.00,74.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 64'),
('lindung','all','2026-06-01','2028-05-31',5900.00,6000.00,0.00,44.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 64'),
('eis','all','2024-10-01',NULL,5900.00,6000.00,11.90,11.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 64'),
('socso','first','2026-06-01',NULL,6000.00,NULL,104.15,29.75,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 65'),
('socso','second','2026-06-01',NULL,6000.00,NULL,74.40,0.00,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 65'),
('lindung','all','2026-06-01','2028-05-31',6000.00,NULL,0.00,44.65,'PERKESO, Akta 4: Kadar caruman baharu merangkumi SKBBK (JadualCarumanBaharuTermasukSKBBK.pdf), baris 65'),
('eis','all','2024-10-01',NULL,6000.00,NULL,11.90,11.90,'PERKESO, Akta 800: Kadar Caruman Sistem Insurans Pekerjaan (101024 - Kadar Caruman Akta 800.pdf), baris 65');

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_payslips'
       AND COLUMN_NAME  = 'statutoryBasis') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `statutoryBasis` VARCHAR(12) NOT NULL DEFAULT ''percent'' AFTER `eisEmployer`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'payroll_payslips'
       AND COLUMN_NAME  = 'statutoryNotes') = 0,
  'ALTER TABLE `payroll_payslips` ADD COLUMN `statutoryNotes` VARCHAR(500) NULL AFTER `statutoryBasis`',
  'DO 0'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
