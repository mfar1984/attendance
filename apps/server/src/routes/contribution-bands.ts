/**
 * The official contribution band tables: what is in them, what they would change, and the switch.
 *
 * Three things, in the order an administrator needs them:
 *
 *   1. The tables in force for a month, each with the official document it came from.
 *   2. The comparison: every salaried person's SOCSO, EIS and LINDUNG under the percentage
 *      settings today and under the tables, plus three worked examples. Nothing is written.
 *   3. The switch, which only an administrator may touch: "reviewed" first, by hand, then "on".
 *      Turning "reviewed" off turns the tables off with it.
 *
 * EPF is not here. The KWSP Third Schedule could not be downloaded, so EPF stays on the
 * percentage settings and the screen says which file is needed.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import {
  bandFigures,
  bandsForMonth,
  statutoryStanding,
  type StatutoryNote,
  type StatutoryStanding,
} from '../hr/contribution-bands.js';
import { loadLindungSchedule } from '../hr/lindung.js';
import { toSen } from '../hr/money.js';
import {
  allowanceValue,
  computePayslip,
  lindungDecision,
  parseStatutory,
  type LindungRateRow,
  type LindungTerms,
  type PayslipMath,
  type StatutoryRates,
} from '../hr/payroll.js';
import { bandsState, loadContributionBands, payrollSettings } from '../hr/payroll-run.js';
import { conflict, forbidden, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { dateOnlyFromKey, dateOnlyKey, zonedDateOnly } from '../time.js';

/** The official documents behind the rows, and the one still missing. */
export const BAND_SOURCES = [
  {
    schemes: ['socso', 'lindung'],
    title: 'PERKESO — Akta 4: Kadar caruman baharu merangkumi SKBBK (Jadual Caruman Akta 4)',
    url: 'https://perkeso.gov.my/images/lindung/lindung-24-jam/JadualCarumanBaharuTermasukSKBBK.pdf',
  },
  {
    schemes: ['eis'],
    title: 'PERKESO — Kadar Caruman Sistem Insurans Pekerjaan (Akta 800)',
    url: 'https://perkeso.gov.my/images/dokumen/101024%20-%20Kadar%20Caruman%20Akta%20800.pdf',
  },
  {
    schemes: ['lindung'],
    title: 'PERKESO — Soalan Lazim LINDUNG 24 Jam, Ver2.3/FAQL24/JUN26 (fasa dan tarikh)',
    url: 'https://www.perkeso.gov.my/images/lindung/lindung-24-jam/FAQ_LINDUNG24Jam_v_2.3%20.pdf',
  },
  {
    schemes: ['socso', 'eis'],
    title: 'PERKESO — Caruman (Jenis Pertama, Jenis Kedua, liputan SIP mengikut umur)',
    url: 'https://perkeso.gov.my/perkhidmatan-kami/majikan-pekerja/caruman.html',
  },
] as const;

/** The KWSP file the EPF table needs, which could not be downloaded from here. */
export const KWSP_NEEDED = {
  title: 'KWSP — Jadual Ketiga, Akta KWSP 1991 (versi berkuat kuasa Oktober 2025)',
  url: 'https://www.kwsp.gov.my/documents/d/guest/jadual-ketiga-bm-1-okt-2025',
} as const;

/** The three salaries the comparison always shows, whatever the staff list holds. */
export const EXAMPLE_WAGES = [1700, 3000, 6500] as const;

interface Figures {
  epfEmployee: number;
  socsoEmployee: number;
  socsoEmployer: number;
  eisEmployee: number;
  eisEmployer: number;
  lindungEmployee: number;
  /** Everything taken from the employee: EPF, SOCSO, EIS, LINDUNG. */
  employeeTotal: number;
  /** EPF, SOCSO and EIS paid by the employer. */
  employerTotal: number;
  netPay: number;
}

const figuresOf = (math: PayslipMath): Figures => ({
  epfEmployee: math.epfEmployee,
  socsoEmployee: math.socsoEmployee,
  socsoEmployer: math.socsoEmployer,
  eisEmployee: math.eisEmployee,
  eisEmployer: math.eisEmployer,
  lindungEmployee: math.lindungEmployee,
  employeeTotal: toSen(math.epfEmployee + math.socsoEmployee + math.eisEmployee + math.lindungEmployee),
  employerTotal: math.employerCost,
  netPay: math.netPay,
});

/**
 * One payslip's statutory figures both ways: the percentage settings as the run uses them today,
 * and the tables. Only basic and allowances: what the tables change does not depend on the rest.
 */
export function compareOne(
  earnings: { basicSalary: number; allowanceEpfLiable: number; allowanceExempt: number },
  standing: Pick<StatutoryStanding, 'socso' | 'eis'>,
  lindungTerms: LindungTerms | null,
  rates: StatutoryRates,
  monthRows: Parameters<typeof bandFigures>[0],
): { before: Figures; after: Figures; notes: StatutoryNote[] } {
  const before = computePayslip(earnings, {}, rates, lindungTerms);
  const figures = bandFigures(
    monthRows,
    toSen(earnings.basicSalary + earnings.allowanceEpfLiable),
    standing,
    lindungTerms !== null,
  );
  const after = computePayslip(earnings, {}, rates, lindungTerms, 0, {
    ...(figures.socso === null ? {} : { socso: figures.socso }),
    ...(figures.eis === null ? {} : { eis: figures.eis }),
    ...(figures.lindung === null ? {} : { lindung: figures.lindung }),
  });
  return { before: figuresOf(before), after: figuresOf(after), notes: figures.notes };
}

/** An administrator account that may also change payroll settings. */
export function isPayrollAdmin(request: FastifyRequest): boolean {
  const user = request.user;
  if (!user) return false;
  return (
    user.accountType === 'admin' &&
    can(user, 'hr.payrollSettings', 'edit')
  );
}

export async function contributionBandRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/payroll/contribution-bands',
    { preHandler: requirePermission('hr.payrollSettings', 'view') },
    async (request) => {
      const query = z
        .object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() })
        .parse(request.query);
      const today = dateOnlyKey(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE));
      const month = query.month ?? today.slice(0, 7);
      const fromKey = `${month}-01`;
      const toDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
      const toKey = toDate.toISOString().slice(0, 10);

      const settings = await payrollSettings();
      const rates = parseStatutory(settings);
      const state = bandsState(settings as Record<string, string | undefined>);
      const all = await loadContributionBands();
      const monthRows = bandsForMonth(all, fromKey);
      const schedule: LindungRateRow[] = await loadLindungSchedule();
      const termsFor = (person: { status: string; statusFrom: string | null; citizenship: string | null }) => {
        const decision = lindungDecision(month, schedule, person);
        return 'terms' in decision ? decision.terms : null;
      };

      // The tables in force that month, one block per scheme and category.
      const tables = new Map<string, { scheme: string; category: string; effectiveFrom: string; effectiveTo: string | null; source: string; rows: Array<{ wageFrom: number; wageTo: number | null; employer: number; employee: number }> }>();
      for (const row of monthRows) {
        const key = `${row.scheme}:${row.category}`;
        const block = tables.get(key) ?? {
          scheme: row.scheme,
          category: row.category,
          effectiveFrom: row.effectiveFrom,
          effectiveTo: row.effectiveTo,
          source: (row.source ?? '').replace(/, baris \d+$/, ''),
          rows: [],
        };
        block.rows.push({ wageFrom: row.wageFrom, wageTo: row.wageTo, employer: row.employer, employee: row.employee });
        tables.set(key, block);
      }

      const examples = EXAMPLE_WAGES.map((wages) => ({
        wages,
        ...compareOne(
          { basicSalary: wages, allowanceEpfLiable: 0, allowanceExempt: 0 },
          { socso: 'first', eis: true },
          termsFor({ status: 'participating', statusFrom: null, citizenship: 'citizen' }),
          rates,
          monthRows,
        ),
      }));

      // Every salaried person, as the run would see them this month.
      const staff = await db().staff.findMany({
        where: { active: true, basicSalary: { gt: 0 } },
        orderBy: [{ fullName: 'asc' }],
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          basicSalary: true,
          dateOfBirth: true,
          hireDate: true,
          citizenship: true,
          lindungStatus: true,
          lindungStatusFrom: true,
        },
      });
      const allowances = await db().staffAllowance.findMany({
        where: {
          staffId: { in: staff.map((row) => row.id) },
          active: true,
          effectiveFrom: { lte: dateOnlyFromKey(toKey) },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: dateOnlyFromKey(fromKey) } }],
        },
        select: { staffId: true, value: true, type: { select: { calcMode: true, epfLiable: true } } },
      });

      const people = staff.map((person) => {
        const basic = toSen(Number(person.basicSalary));
        let liable = 0;
        let exempt = 0;
        for (const row of allowances.filter((entry) => entry.staffId === person.id)) {
          const amount = allowanceValue(row.type.calcMode, Number(row.value), basic);
          if (row.type.epfLiable) liable = toSen(liable + amount);
          else exempt = toSen(exempt + amount);
        }
        const standing = statutoryStanding(
          {
            dateOfBirth: person.dateOfBirth === null ? null : dateOnlyKey(person.dateOfBirth),
            citizenship: person.citizenship,
            hireDate: person.hireDate === null ? null : dateOnlyKey(person.hireDate),
          },
          fromKey,
          toKey,
        );
        const compared = compareOne(
          { basicSalary: basic, allowanceEpfLiable: liable, allowanceExempt: exempt },
          standing,
          termsFor({
            status: person.lindungStatus,
            statusFrom: person.lindungStatusFrom === null ? null : dateOnlyKey(person.lindungStatusFrom),
            citizenship: person.citizenship,
          }),
          rates,
          monthRows,
        );
        return {
          staffId: person.id,
          employeeNo: person.employeeNo,
          fullName: person.fullName,
          wages: toSen(basic + liable),
          socsoCategory: standing.socso,
          eis: standing.eis,
          age: standing.age,
          notes: [...new Set([...standing.notes, ...compared.notes])],
          before: compared.before,
          after: compared.after,
          diffEmployee: toSen(compared.after.employeeTotal - compared.before.employeeTotal),
          diffEmployer: toSen(compared.after.employerTotal - compared.before.employerTotal),
        };
      });

      const schemesInMonth = new Set(monthRows.map((row) => row.scheme));
      return jsonSafe({
        month,
        enabled: state.enabled,
        reviewed: state.reviewed,
        isAdmin: isPayrollAdmin(request),
        sources: BAND_SOURCES,
        kwspNeeded: KWSP_NEEDED,
        missing: ['epf', ...['socso', 'eis', 'lindung'].filter((scheme) => !schemesInMonth.has(scheme))],
        tables: [...tables.values()],
        examples,
        staff: people,
        totals: {
          diffEmployee: toSen(people.reduce((sum, row) => sum + row.diffEmployee, 0)),
          diffEmployer: toSen(people.reduce((sum, row) => sum + row.diffEmployer, 0)),
          withNotes: people.filter((row) => row.notes.length > 0).length,
        },
      });
    },
  );

  /**
   * The switch. An administrator only, and "reviewed" by hand before "on".
   *
   * Nothing marks the tables reviewed on its own: not a migration, not a seed, not a run. Turning
   * "reviewed" off turns the tables off too, so they can never be on unreviewed.
   */
  app.put(
    '/api/payroll/contribution-bands/state',
    { preHandler: requirePermission('hr.payrollSettings', 'edit') },
    async (request) => {
      if (!request.user) throw unauthorized();
      if (!isPayrollAdmin(request)) {
        throw forbidden('Hanya pentadbir boleh menanda jadual caruman sudah disemak atau menghidupkannya.');
      }
      const body = parseBody(
        z.object({ reviewed: z.boolean().optional(), enabled: z.boolean().optional() }),
        request.body,
      );
      const current = bandsState((await payrollSettings()) as Record<string, string | undefined>);
      const reviewed = body.reviewed ?? current.reviewed;
      if (body.enabled === true && !reviewed) {
        throw conflict('Tandakan "kadar jadual sudah disemak" dahulu, selepas menyemak perbandingan.');
      }
      const enabled = reviewed ? (body.enabled ?? current.enabled) : false;

      for (const [key, value] of [
        ['bandsReviewed', reviewed ? '1' : '0'],
        ['contributionBands', enabled ? '1' : '0'],
      ] as const) {
        await db().hrModuleSetting.upsert({
          where: { module_key: { module: 'payroll', key } },
          create: { module: 'payroll', key, value, updatedBy: request.user.accountId ?? null },
          update: { value, updatedBy: request.user.accountId ?? null },
        });
      }

      await recordActivity({
        request,
        action: 'payroll.bands.state',
        category: 'settings',
        level: 'warn',
        detail: `Jadual caruman: disemak ${reviewed ? 'YA' : 'TIDAK'}, digunakan ${enabled ? 'HIDUP' : 'MATI'}`,
      });

      return { reviewed, enabled };
    },
  );
}
