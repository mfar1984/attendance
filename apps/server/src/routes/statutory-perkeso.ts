/**
 * PERKESO's combined contribution text file (SOCSO, EIS and SKBBK / LINDUNG 24 Jam) for ASSIST 2.0,
 * from an approved period's payslips. Screen `hr.statutoryFiles`, action `generate`.
 *
 * The layout is PERKESO's "Combine SOCSO + EIS Contribution Text File Format" v2.1; see
 * `hr/statutory/perkeso-file.ts` for every field and its source page. The figures are the payslips'
 * own: this writes what was deducted, it does not recompute a contribution.
 */
import { createHash } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db } from '../db.js';
import {
  hasPerkesoContribution,
  perkesoIdNumber,
  perkesoLine,
  senOf,
  type PerkesoFault,
} from '../hr/statutory/perkeso-file.js';
import { conflict, parseBody } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { statutorySettings, userOf } from './statutory.js';
import { FILE_PAYSLIP_STATUSES, filePeriod, sendText } from './statutory-files.js';

const PERKESO_FAULT_WORDS: Record<PerkesoFault, string> = {
  employerCode: 'kod majikan PERKESO tidak sah (Tetapan)',
  ssmNo: 'No. MyCoID/SSM tidak sah (Tetapan)',
  idNumber: 'tiada No. KP 12 digit (warganegara/PR) atau No. PERKESO (pekerja asing)',
  name: 'nama kosong atau melebihi 150 aksara',
  nameCharacters: 'nama mengandungi aksara di luar ASCII',
  month: 'bulan caruman tidak sah',
  amount: 'amaun tidak muat dalam medan',
};

export async function statutoryPerkesoRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- PERKESO file

  app.post('/api/statutory/files/perkeso', { preHandler: requirePermission('hr.statutoryFiles', 'generate') }, async (request, reply) => {
    const user = userOf(request);
    const body = parseBody(z.object({ periodId: z.coerce.number().int().positive() }), request.body);
    const period = await filePeriod(body.periodId);
    const settings = await statutorySettings();
    if (!/^[A-Za-z0-9]{1,12}$/.test(settings.perkesoEmployerCode)) {
      throw conflict('Kod majikan PERKESO belum ditetapkan dalam Tetapan.', 'perkeso_employer_code');
    }

    const payslips = await db().payslip.findMany({
      where: { periodId: period.id, status: { in: FILE_PAYSLIP_STATUSES } },
      orderBy: { payslipNo: 'asc' },
      select: {
        contributoryWages: true,
        socsoEmployee: true,
        socsoEmployer: true,
        eisEmployee: true,
        eisEmployer: true,
        lindungEmployee: true,
        staff: { select: { employeeNo: true, fullName: true, icNo: true, socsoNo: true, citizenship: true } },
      },
    });

    const lines: string[] = [];
    const faults: string[] = [];
    let skipped = 0;
    let totalSen = 0;
    for (const row of payslips) {
      const amounts = {
        socsoEmployerSen: senOf(row.socsoEmployer),
        socsoEmployeeSen: senOf(row.socsoEmployee),
        eisEmployerSen: senOf(row.eisEmployer),
        eisEmployeeSen: senOf(row.eisEmployee),
        skbbkEmployeeSen: senOf(row.lindungEmployee),
      };
      if (!hasPerkesoContribution(amounts)) {
        skipped += 1;
        continue;
      }
      const idNumber = perkesoIdNumber(row.staff);
      if (idNumber === null) {
        faults.push(`${row.staff.employeeNo}: ${PERKESO_FAULT_WORDS.idNumber}`);
        continue;
      }
      const result = perkesoLine({
        employerCode: settings.perkesoEmployerCode,
        ssmNo: settings.perkesoSsmNo || null,
        idNumber,
        name: row.staff.fullName,
        year: period.periodYear,
        month: period.periodMonth,
        wagesSen: senOf(row.contributoryWages),
        ...amounts,
      });
      if ('fault' in result) {
        faults.push(`${row.staff.employeeNo}: ${PERKESO_FAULT_WORDS[result.fault]}`);
        continue;
      }
      lines.push(result.line);
      totalSen +=
        amounts.socsoEmployerSen + amounts.socsoEmployeeSen + amounts.eisEmployerSen + amounts.eisEmployeeSen + amounts.skbbkEmployeeSen;
    }
    // A file with somebody silently missing is worse than no file: PERKESO would show them unpaid.
    if (faults.length > 0) {
      throw conflict(
        `${String(faults.length)} rekod tidak dapat ditulis. ${faults.slice(0, 8).join('; ')}${faults.length > 8 ? '; …' : ''}`,
        'perkeso_record_fault',
      );
    }
    if (lines.length === 0) throw conflict('Tiada caruman PERKESO dalam slip gaji tempoh ini.');

    const text = lines.map((line) => `${line}\r\n`).join('');
    const fileName = `perkeso-${period.code.replace(/[^A-Za-z0-9_-]/g, '_')}.txt`;
    const sha256 = createHash('sha256').update(text, 'latin1').digest('hex');
    await db().statutoryFileLog.create({
      data: {
        kind: 'perkeso',
        periodId: period.id,
        fileName,
        rowCount: lines.length,
        totalAmount: totalSen / 100,
        skipped,
        sha256,
        generatedBy: user.accountId,
      },
    });
    await recordActivity({
      request,
      action: 'statutory.perkesoFile.generated',
      category: 'settings',
      level: 'warn',
      detail: `${period.code}: ${String(lines.length)} rekod, caruman RM${(totalSen / 100).toFixed(2)} · sha256 ${sha256.slice(0, 12)}`,
    });
    return sendText(reply, fileName, text);
  });
}
