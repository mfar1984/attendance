/**
 * Bulk staff updates: one assignment change applied to many people, previewed first.
 *
 * Only assignment fields: department, location, default work pattern, reporting line. Never a
 * salary, an allowance or a leave balance — those are payroll and entitlement decisions, and a
 * mistake made five hundred times at once is not one somebody notices on the next payslip.
 *
 * The preview is the contract. It returns a hash of who was selected, what was asked and what each
 * person holds now; applying needs that hash back, so a change made by somebody else between the
 * preview and the confirmation is refused rather than silently overwritten.
 */
import { createHash } from 'node:crypto';

import { db } from '../../db.js';
import { reportingRefusal } from '../org-chart.js';

export const BULK_FIELDS = ['departmentId', 'locationId', 'workPatternId', 'reportsToId'] as const;
export type BulkField = (typeof BULK_FIELDS)[number];
export type BulkChanges = Partial<Record<BulkField, number | null>>;
export const BULK_MAX = 500;

export interface BulkRow {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  before: Record<BulkField, number | null>;
  after: Record<BulkField, number | null>;
  changed: BulkField[];
}

export interface BulkRefusal {
  staffId: number | null;
  field: BulkField | null;
  message: string;
}

export interface BulkPreview {
  rows: BulkRow[];
  refusals: BulkRefusal[];
  /** People selected whose values already match: no change, no audit entry. */
  unchanged: number;
  /** Ids asked for that are not staff records. */
  missing: number[];
  hash: string;
}

/** Who is changed by this request and how; validates every target first. */
export async function previewBulk(staffIds: number[], changes: BulkChanges): Promise<BulkPreview> {
  const prisma = db();
  const ids = [...new Set(staffIds)].sort((a, b) => a - b);
  const fields = BULK_FIELDS.filter((field) => field in changes);
  const refusals: BulkRefusal[] = [];

  const staff = await prisma.staff.findMany({
    where: { id: { in: ids } },
    orderBy: { fullName: 'asc' },
    select: { id: true, employeeNo: true, fullName: true, active: true, departmentId: true, locationId: true, workPatternId: true, reportsToId: true },
  });
  const missing = ids.filter((id) => !staff.some((row) => row.id === id));

  if (changes.departmentId != null && !(await prisma.department.findUnique({ where: { id: changes.departmentId }, select: { id: true } }))) {
    refusals.push({ staffId: null, field: 'departmentId', message: 'Jabatan tidak dijumpai.' });
  }
  if (changes.locationId != null && !(await prisma.location.findUnique({ where: { id: changes.locationId }, select: { id: true } }))) {
    refusals.push({ staffId: null, field: 'locationId', message: 'Lokasi tidak dijumpai.' });
  }
  if ('workPatternId' in changes) {
    if (changes.workPatternId === null) {
      refusals.push({ staffId: null, field: 'workPatternId', message: 'Pola kerja tidak boleh dikosongkan secara pukal.' });
    } else {
      const pattern = await prisma.workPattern.findUnique({ where: { id: changes.workPatternId! }, select: { active: true } });
      if (!pattern) refusals.push({ staffId: null, field: 'workPatternId', message: 'Pola kerja tidak dijumpai.' });
      else if (!pattern.active) refusals.push({ staffId: null, field: 'workPatternId', message: 'Pola kerja ini tidak aktif.' });
    }
  }
  if (changes.reportsToId != null) {
    const manager = await prisma.staff.findUnique({ where: { id: changes.reportsToId }, select: { active: true } });
    if (!manager) refusals.push({ staffId: null, field: 'reportsToId', message: 'Ketua yang dipilih tidak dijumpai.' });
    else if (!manager.active) refusals.push({ staffId: null, field: 'reportsToId', message: 'Ketua yang dipilih tidak aktif.' });
    else {
      // Checked against the lines as they would be after the change: everybody selected reports to M.
      const lines = new Map(
        (await prisma.staff.findMany({ where: { reportsToId: { not: null } }, select: { id: true, reportsToId: true } })).map((row) => [row.id, row.reportsToId]),
      );
      const selected = new Set(ids);
      const managerOf = (id: number) => (selected.has(id) ? changes.reportsToId! : (lines.get(id) ?? null));
      for (const person of staff) {
        const refusal = await reportingRefusal(person.id, changes.reportsToId, managerOf);
        if (refusal === 'self') refusals.push({ staffId: person.id, field: 'reportsToId', message: `${person.fullName} tidak boleh melapor kepada dirinya sendiri.` });
        if (refusal === 'cycle') refusals.push({ staffId: person.id, field: 'reportsToId', message: `${person.fullName}: ketua yang dipilih sudah melapor kepadanya, ini membentuk kitaran.` });
      }
    }
  }

  const rows: BulkRow[] = [];
  let unchanged = 0;
  for (const person of staff) {
    const before = { departmentId: person.departmentId, locationId: person.locationId, workPatternId: person.workPatternId, reportsToId: person.reportsToId };
    const after = { ...before };
    for (const field of fields) after[field] = changes[field] ?? null;
    const changed = fields.filter((field) => before[field] !== after[field]);
    if (changed.length === 0) {
      unchanged += 1;
      continue;
    }
    rows.push({ id: person.id, employeeNo: person.employeeNo, fullName: person.fullName, active: person.active, before, after, changed });
  }

  const hash = createHash('sha256')
    .update(JSON.stringify({ ids, changes: fields.map((field) => [field, changes[field] ?? null]), now: staff.map((row) => [row.id, row.departmentId, row.locationId, row.workPatternId, row.reportsToId]) }))
    .digest('hex');
  return { rows, refusals, unchanged, missing, hash };
}
