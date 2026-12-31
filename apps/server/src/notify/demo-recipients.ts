import { db } from '../db.js';

/**
 * Notifications that must never go out because they are about demo data.
 *
 * Demo staff and applicants (`scripts/data-demo.mts`) carry made-up details that look real on
 * screen, and a made-up mobile number may belong to somebody. An approval pressed during a demo
 * would otherwise text that stranger, and post a made-up name into the organisation's real
 * Telegram chat or webhook. So an event about anybody listed in `demo_data_rows` (migration 020)
 * is dropped whole, every channel, and no email goes to a reserved domain (RFC 2606 and
 * RFC 6761), which is what demo addresses use.
 *
 * Every staff event names its person by `recipientStaffId` or by `mobile` (the staff member's or
 * applicant's own number), so those two are what is checked. An event with neither, such as a
 * terminal going offline, is nobody's and goes out as before.
 *
 * Each check answers false when the table is missing (before migration 020) or the read fails:
 * a broken check must not silence real notifications.
 */

const RESERVED_SUFFIXES = ['.example', '.invalid', '.test', '.localhost'];
const RESERVED_DOMAINS = new Set(['example.com', 'example.net', 'example.org', 'localhost']);

/** True when an address can never be delivered, by standard: a demo or placeholder address. */
export function isReservedEmail(address: string): boolean {
  const at = address.lastIndexOf('@');
  if (at < 0) return false;
  const domain = address
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .replace(/>$/, '')
    .replace(/\.$/, '');
  return (
    [...RESERVED_DOMAINS].some((reserved) => domain === reserved || domain.endsWith(`.${reserved}`)) ||
    RESERVED_SUFFIXES.some((suffix) => domain.endsWith(suffix))
  );
}

/** Drops reserved addresses from a recipient list (comma or semicolon); null when none is left. */
export function deliverableRecipients(list: string): string | null {
  const kept = list
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== '' && !isReservedEmail(part));
  return kept.length === 0 ? null : kept.join(', ');
}

export async function isDemoStaff(staffId: number): Promise<boolean> {
  try {
    const row = await db().demoDataRow.findUnique({
      where: { tableName_rowId: { tableName: 'staff', rowId: staffId } },
      select: { id: true },
    });
    return row !== null;
  } catch {
    return false;
  }
}

/** True when a demo staff member or a demo applicant holds this number. */
export async function isDemoMobile(mobile: string): Promise<boolean> {
  try {
    const [staff, applicants] = await Promise.all([
      db().staff.findMany({ where: { phone: mobile }, select: { id: true } }),
      db().jobApplicant.findMany({ where: { phone: mobile }, select: { id: true } }),
    ]);
    const checks = [
      { tableName: 'staff', ids: staff.map((row) => row.id) },
      { tableName: 'job_applicants', ids: applicants.map((row) => row.id) },
    ].filter((check) => check.ids.length > 0);
    if (checks.length === 0) return false;
    const listed = await db().demoDataRow.count({
      where: { OR: checks.map((check) => ({ tableName: check.tableName, rowId: { in: check.ids } })) },
    });
    return listed > 0;
  } catch {
    return false;
  }
}

/** True when the event is about demo data and must not be sent on any channel. */
export async function isDemoEvent(event: {
  recipientStaffId?: number | null;
  mobile?: string | null;
}): Promise<boolean> {
  if (event.recipientStaffId != null && (await isDemoStaff(event.recipientStaffId))) return true;
  if (event.mobile && (await isDemoMobile(event.mobile))) return true;
  return false;
}

/** Every staff member listed as demo data. Empty before migration 020, or with no demo data. */
export async function demoStaffIds(): Promise<number[]> {
  try {
    const rows = await db().demoDataRow.findMany({ where: { tableName: 'staff' }, select: { rowId: true } });
    return rows.map((row) => row.rowId);
  } catch {
    return [];
  }
}
