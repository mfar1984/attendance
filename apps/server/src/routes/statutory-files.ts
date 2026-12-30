/**
 * Payment files from approved payslips: the bank file through an administrator's template, the
 * templates themselves, and the log of every file generated. Screen `hr.statutoryFiles`. PERKESO's
 * contribution file is in `statutory-perkeso.ts`.
 *
 * Generating a file is its own grant (`generate`), apart from editing templates, because it is the
 * one act here that decrypts bank account numbers. They are decrypted in memory for the file being
 * written and nowhere else: not logged, not stored, not returned by any other route. Every file
 * generated is recorded in `statutory_file_logs` with who, when, how many rows, the total and the
 * file's SHA-256, and in the activity log.
 *
 * Only periods that are approved, paid or closed, and only payslips that are approved or paid: a
 * draft's figures can still change, and a payment file is an instruction to move money.
 */
import { createHash } from 'node:crypto';

import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { decryptSecret } from '../crypto.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import {
  SAMPLE_ROWS,
  TEMPLATE_DELIMITERS,
  TEMPLATE_LAYOUTS,
  TEMPLATE_LINE_ENDINGS,
  TEMPLATE_QUOTING,
  checkLayout,
  renderTemplate,
  templateFileName,
  usesBankAccount,
  type TemplateColumn,
  type TemplateFault,
  type TemplateLayout,
  type TemplateRow,
} from '../hr/statutory/file-template.js';
import { senOf } from '../hr/statutory/sen.js';
import { badRequest, conflict, notFound, parseBody } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { dateOnlyKey, zonedDateOnly } from '../time.js';
import { idParam, userOf } from './statutory.js';

export const FILE_PERIOD_STATUSES = ['approved', 'paid', 'closed'];
export const FILE_PAYSLIP_STATUSES = ['approved', 'paid'];

const columnSchema = z.object({
  source: z.string().max(40),
  value: z.string().max(200).optional(),
  format: z.string().max(20).optional(),
  width: z.union([z.number().int(), z.null()]).optional(),
  align: z.enum(['left', 'right']).optional(),
  pad: z.enum(['space', 'zero']).optional(),
  truncate: z.boolean().optional(),
});

const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  bankName: z.union([z.null(), z.string().trim().max(120)]).default(null).transform((value) => (value ? value : null)),
  sourceDocument: z.string().trim().min(5).max(255),
  layout: z.enum(TEMPLATE_LAYOUTS),
  delimiter: z.union([z.null(), z.enum(TEMPLATE_DELIMITERS)]).default(null),
  quoting: z.enum(TEMPLATE_QUOTING).default('none'),
  lineEnding: z.enum(TEMPLATE_LINE_ENDINGS).default('crlf'),
  fileNamePattern: z.union([z.null(), z.string().trim().max(120)]).default(null).transform((value) => (value ? value : null)),
  header: z.array(z.array(columnSchema).max(60)).max(5).default([]),
  columns: z.array(columnSchema).min(1).max(60),
  footer: z.array(z.array(columnSchema).max(60)).max(5).default([]),
  active: z.boolean().default(true),
});

type TemplateInput = z.infer<typeof templateSchema>;

function layoutOf(input: Pick<TemplateInput, 'layout' | 'delimiter' | 'quoting' | 'lineEnding' | 'header' | 'columns' | 'footer'>): TemplateLayout {
  return {
    layout: input.layout,
    delimiter: input.layout === 'delimited' ? input.delimiter : null,
    quoting: input.quoting,
    lineEnding: input.lineEnding,
    header: input.header as TemplateColumn[][],
    columns: input.columns as TemplateColumn[],
    footer: input.footer as TemplateColumn[][],
  };
}

function layoutOrThrow(input: TemplateInput): TemplateLayout {
  const layout = layoutOf(input);
  const faults = checkLayout(layout);
  if (faults.length > 0) throw badRequest(`Templat tidak sah (${faults.length} masalah)`, faults[0]);
  return layout;
}

type TemplateRowDb = NonNullable<Awaited<ReturnType<ReturnType<typeof db>['statutoryFileTemplate']['findUnique']>>>;

function storedLayout(row: TemplateRowDb): TemplateLayout {
  return {
    layout: row.layout as TemplateLayout['layout'],
    delimiter: row.delimiter,
    quoting: row.quoting as TemplateLayout['quoting'],
    lineEnding: row.lineEnding as TemplateLayout['lineEnding'],
    header: row.headerJson === null ? [] : (JSON.parse(row.headerJson) as TemplateColumn[][]),
    columns: JSON.parse(row.columnsJson) as TemplateColumn[],
    footer: row.footerJson === null ? [] : (JSON.parse(row.footerJson) as TemplateColumn[][]),
  };
}

function templateView(row: TemplateRowDb) {
  const layout = storedLayout(row);
  return {
    id: row.id,
    purpose: row.purpose,
    name: row.name,
    bankName: row.bankName,
    sourceDocument: row.sourceDocument,
    fileNamePattern: row.fileNamePattern,
    active: row.active,
    updatedAt: row.updatedAt.toISOString(),
    ...layout,
  };
}

function storable(input: TemplateInput, layout: TemplateLayout) {
  return {
    name: input.name,
    bankName: input.bankName,
    sourceDocument: input.sourceDocument,
    layout: layout.layout,
    delimiter: layout.delimiter,
    quoting: layout.quoting,
    lineEnding: layout.lineEnding,
    fileNamePattern: input.fileNamePattern,
    headerJson: layout.header.length === 0 ? null : JSON.stringify(layout.header),
    columnsJson: JSON.stringify(layout.columns),
    footerJson: layout.footer.length === 0 ? null : JSON.stringify(layout.footer),
    active: input.active,
  };
}

const FAULT_WORDS: Record<string, string> = {
  missingValue: 'nilai tiada',
  tooLong: 'melebihi lebar lajur',
  characters: 'aksara di luar ASCII',
  needsQuoting: 'mengandungi pemisah; pilih petikan',
  formulaStart: 'bermula dengan = + - atau @; betulkan rekod staf',
  amount: 'amaun tidak sah',
  date: 'tarikh tidak sah',
  source: 'sumber tidak dikenali',
};

function describeFault(fault: TemplateFault): string {
  const where =
    fault.part === 'row'
      ? `rekod ${String(fault.line)}${fault.employeeNo ? ` (staf ${fault.employeeNo})` : ''}`
      : `${fault.part === 'header' ? 'baris kepala' : 'baris kaki'} ${String(fault.line)}`;
  return `${where}, lajur ${String(fault.column)}: ${FAULT_WORDS[fault.fault] ?? fault.fault}`;
}

function today(): string {
  return dateOnlyKey(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE));
}

export async function filePeriod(periodId: number) {
  const period = await db().payrollPeriod.findUnique({
    where: { id: periodId },
    select: { id: true, code: true, status: true, periodYear: true, periodMonth: true, paymentDate: true },
  });
  if (!period) throw notFound('Tempoh payroll tidak dijumpai');
  if (!FILE_PERIOD_STATUSES.includes(period.status)) {
    throw conflict(
      `Tempoh ${period.code} masih "${period.status}". Fail bayaran hanya dijana daripada tempoh yang telah diluluskan.`,
      'period_not_approved',
    );
  }
  return period;
}

export function sendText(reply: FastifyReply, fileName: string, text: string) {
  return reply
    .header('content-type', 'text/plain; charset=us-ascii')
    .header('content-disposition', `attachment; filename="${fileName}"`)
    .header('cache-control', 'no-store')
    .send(Buffer.from(text, 'latin1'));
}

export async function statutoryFileRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- templates

  app.get('/api/statutory/templates', { preHandler: requirePermission('hr.statutoryFiles', 'view') }, async () => {
    const rows = await db().statutoryFileTemplate.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] });
    return jsonSafe({ templates: rows.map(templateView) });
  });

  app.post('/api/statutory/templates', { preHandler: requirePermission('hr.statutoryFiles', 'create') }, async (request) => {
    const user = userOf(request);
    const input = parseBody(templateSchema, request.body);
    const layout = layoutOrThrow(input);
    const clash = await db().statutoryFileTemplate.findUnique({ where: { name: input.name } });
    if (clash) throw conflict('Nama templat sudah digunakan.');
    const row = await db().statutoryFileTemplate.create({
      data: { purpose: 'bank', ...storable(input, layout), createdBy: user.accountId, updatedBy: user.accountId },
    });
    await recordActivity({ request, action: 'statutory.template.created', category: 'settings', detail: input.name });
    return jsonSafe(templateView(row));
  });

  app.put('/api/statutory/templates/:id', { preHandler: requirePermission('hr.statutoryFiles', 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const existing = await db().statutoryFileTemplate.findUnique({ where: { id } });
    if (!existing) throw notFound('Templat tidak dijumpai');
    const input = parseBody(templateSchema, request.body);
    const layout = layoutOrThrow(input);
    const clash = await db().statutoryFileTemplate.findUnique({ where: { name: input.name } });
    if (clash && clash.id !== id) throw conflict('Nama templat sudah digunakan.');
    const row = await db().statutoryFileTemplate.update({
      where: { id },
      data: { ...storable(input, layout), updatedBy: user.accountId },
    });
    await recordActivity({ request, action: 'statutory.template.updated', category: 'settings', detail: input.name });
    return jsonSafe(templateView(row));
  });

  app.delete('/api/statutory/templates/:id', { preHandler: requirePermission('hr.statutoryFiles', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const existing = await db().statutoryFileTemplate.findUnique({ where: { id } });
    if (!existing) throw notFound('Templat tidak dijumpai');
    // The log keeps the template's id and the file's hash, so deleting the layout loses no record.
    await db().statutoryFileTemplate.delete({ where: { id } });
    await recordActivity({ request, action: 'statutory.template.deleted', category: 'settings', detail: existing.name });
    return jsonSafe({ ok: true });
  });

  /** The layout written out over two invented people, so it can be checked without real data. */
  app.post('/api/statutory/templates/preview', { preHandler: requirePermission('hr.statutoryFiles', 'view') }, async (request) => {
    const input = parseBody(templateSchema, request.body);
    const layout = layoutOrThrow(input);
    const rows = [...SAMPLE_ROWS];
    const totalSen = rows.reduce((sum, row) => sum + row.netPaySen, 0);
    const context = { periodCode: 'CONTOH', paymentDate: today(), fileDate: today(), count: rows.length, totalSen };
    const result = renderTemplate(layout, rows, context);
    if ('fault' in result) throw conflict(`Templat tidak dapat ditulis: ${describeFault(result)}`, 'template_fault');
    return jsonSafe({ text: result.text, fileName: templateFileName(input.fileNamePattern, context) });
  });

  // ---------------------------------------------------------------- periods and logs

  app.get('/api/statutory/files/periods', { preHandler: requirePermission('hr.statutoryFiles', 'view') }, async () => {
    const rows = await db().payrollPeriod.findMany({
      where: { status: { in: FILE_PERIOD_STATUSES } },
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }, { id: 'desc' }],
      take: 36,
      select: { id: true, code: true, name: true, status: true, periodYear: true, periodMonth: true, paymentDate: true },
    });
    return jsonSafe({ periods: rows.map((row) => ({ ...row, paymentDate: dateOnlyKey(row.paymentDate) })) });
  });

  app.get('/api/statutory/files/logs', { preHandler: requirePermission('hr.statutoryFiles', 'view') }, async () => {
    const rows = await db().statutoryFileLog.findMany({ orderBy: { generatedAt: 'desc' }, take: 100 });
    const accounts = await db().userAccount.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.generatedBy).filter((id): id is number => id !== null))] } },
      select: { id: true, staff: { select: { fullName: true } } },
    });
    const nameOf = new Map(accounts.map((row) => [row.id, row.staff.fullName]));
    return jsonSafe({
      logs: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        periodId: row.periodId,
        templateId: row.templateId,
        staffId: row.staffId,
        year: row.year,
        fileName: row.fileName,
        rowCount: row.rowCount,
        skipped: row.skipped,
        totalAmount: Number(row.totalAmount),
        sha256: row.sha256,
        note: row.note,
        generatedBy: row.generatedBy === null ? null : (nameOf.get(row.generatedBy) ?? null),
        generatedAt: row.generatedAt.toISOString(),
      })),
    });
  });

  // ---------------------------------------------------------------- bank file

  app.post('/api/statutory/files/bank', { preHandler: requirePermission('hr.statutoryFiles', 'generate') }, async (request, reply) => {
    const user = userOf(request);
    const body = parseBody(
      z.object({
        periodId: z.coerce.number().int().positive(),
        templateId: z.coerce.number().int().positive(),
        skipMissing: z.boolean().default(false),
      }),
      request.body,
    );
    const template = await db().statutoryFileTemplate.findUnique({ where: { id: body.templateId } });
    if (!template || template.purpose !== 'bank') throw notFound('Templat tidak dijumpai');
    if (!template.active) throw conflict('Templat ini tidak aktif.');
    const layout = storedLayout(template);
    if (checkLayout(layout).length > 0) throw conflict('Templat tersimpan tidak sah lagi. Buka dan simpan semula.');
    const period = await filePeriod(body.periodId);

    const payslips = await db().payslip.findMany({
      where: { periodId: period.id, status: { in: FILE_PAYSLIP_STATUSES }, netPay: { gt: 0 } },
      orderBy: { payslipNo: 'asc' },
      select: {
        payslipNo: true,
        netPay: true,
        staff: { select: { employeeNo: true, fullName: true, icNo: true, bankName: true, bankAccountEncrypted: true } },
      },
    });
    if (payslips.length === 0) throw conflict('Tiada slip gaji yang diluluskan dengan gaji bersih dalam tempoh ini.');

    const needsAccount = usesBankAccount(layout);
    const missing = needsAccount ? payslips.filter((row) => row.staff.bankAccountEncrypted === null) : [];
    if (missing.length > 0 && !body.skipMissing) {
      throw conflict(
        `${String(missing.length)} staf tiada nombor akaun bank: ` +
          missing.slice(0, 10).map((row) => row.staff.employeeNo).join(', ') +
          (missing.length > 10 ? ', …' : '') +
          '. Lengkapkan rekod staf, atau jana tanpa mereka dan bayar mereka secara lain.',
        'bank_account_missing',
      );
    }

    const included = payslips.filter((row) => !needsAccount || row.staff.bankAccountEncrypted !== null);
    const rows: TemplateRow[] = included.map((row, index) => ({
      sequence: index + 1,
      employeeNo: row.staff.employeeNo,
      fullName: row.staff.fullName,
      icNo: row.staff.icNo,
      bankName: row.staff.bankName,
      // Decrypted here, for this file, and only when the layout prints it.
      bankAccount: needsAccount && row.staff.bankAccountEncrypted !== null ? decryptSecret(row.staff.bankAccountEncrypted) : null,
      payslipNo: row.payslipNo,
      netPaySen: senOf(row.netPay),
    }));
    const totalSen = rows.reduce((sum, row) => sum + row.netPaySen, 0);
    const context = {
      periodCode: period.code,
      paymentDate: dateOnlyKey(period.paymentDate),
      fileDate: today(),
      count: rows.length,
      totalSen,
    };
    const result = renderTemplate(layout, rows, context);
    if ('fault' in result) throw conflict(`Fail tidak dapat dijana: ${describeFault(result)}`, 'template_fault');

    const fileName = templateFileName(template.fileNamePattern, context);
    const sha256 = createHash('sha256').update(result.text, 'latin1').digest('hex');
    const skipped = payslips.length - included.length;
    await db().statutoryFileLog.create({
      data: {
        kind: 'bank',
        periodId: period.id,
        templateId: template.id,
        fileName,
        rowCount: rows.length,
        totalAmount: totalSen / 100,
        skipped,
        sha256,
        note: skipped > 0 ? `Tanpa akaun: ${missing.map((row) => row.staff.employeeNo).join(', ')}`.slice(0, 500) : null,
        generatedBy: user.accountId,
      },
    });
    await recordActivity({
      request,
      action: 'statutory.bankFile.generated',
      category: 'settings',
      level: 'warn',
      detail:
        `${period.code} · ${template.name}: ${String(rows.length)} rekod, RM${(totalSen / 100).toFixed(2)}` +
        (skipped > 0 ? ` · ${String(skipped)} tanpa akaun dikecualikan` : '') +
        ` · sha256 ${sha256.slice(0, 12)}`,
    });
    return sendText(reply, fileName, result.text);
  });
}
