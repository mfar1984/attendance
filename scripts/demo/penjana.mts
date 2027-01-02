/**
 * Writes the demo hospital: everything `scripts/data-demo.mts jana` adds.
 *
 * Straight to the database through Prisma, never through a route, so nothing here raises a
 * notification or a terminal command: those are sent by routes, and no route is called. The
 * attendance engine and the payroll run are called as functions; neither sends anything.
 *
 * Dates are relative to the day it runs, so the dashboard has a normal working day whatever the
 * date: a month and a bit of attendance behind today, rosters four weeks ahead, the previous
 * month paid, requests waiting.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { db } from '../../apps/server/src/db.js';
import { encryptSecret } from '../../apps/server/src/crypto.js';
import { hashPassword } from '../../apps/server/src/auth/password.js';
import { createTotpSecret } from '../../apps/server/src/auth/service.js';
import { fullPermissions } from '../../apps/server/src/auth/permissions.js';
import { recomputeDay, recomputeRange } from '../../apps/server/src/attendance/engine.js';
import { getChain, type ApprovalModule } from '../../apps/server/src/hr/approval.js';
import { runPeriod } from '../../apps/server/src/hr/payroll-run.js';
import { quoteOvertime } from '../../apps/server/src/hr/requests/overtime.js';
import { overtimeAmount } from '../../apps/server/src/hr/overtime.js';
import { highestSequence, nextRequestNo, yearMonthOf } from '../../apps/server/src/hr/request-number.js';
import { complaintRefNo } from '../../apps/server/src/hr/complaints.js';
import { weightedScore } from '../../apps/server/src/hr/kpi.js';
import { renderPdf } from '../../apps/server/src/hr/pdf.js';
import { parsePeriod } from '../../apps/server/src/reports/aggregate.js';
import {
  addDateOnlyDays,
  dateOnlyFromKey,
  dateOnlyKey,
  eachDateOnly,
  timeOnDateOnly,
  zonedDateOnly,
} from '../../apps/server/src/time.js';
import {
  APPLICANTS,
  DEPARTMENTS,
  PEOPLE,
  address,
  bank,
  between,
  emailFor,
  mobile,
  mykad,
  pick,
  rng,
  type DeptCode,
  type DemoLogin,
  type DemoPerson,
} from './data-hospital.mts';
import type { Writer } from './daftar.mts';

export interface Context {
  tz: string;
  now: Date;
  today: Date;
  /**
   * The day the demo is given (`--hari-demo`, default today). Leave, room bookings and training
   * sessions from today onwards are placed around it, so a demo given days after `jana` still has
   * people on leave that day, a leave request waiting for it, and the week's bookings. Everything
   * already past (scans, records, payroll, decisions) stays dated before now.
   */
  demoDay: Date;
  windowStart: Date;
  rosterEnd: Date;
  holidays: Set<string>;
  replaceChains: boolean;
  /**
   * The server's storage folder, absolute (`--storan`, or STORAGE_DIR when that is absolute). Expense
   * receipts are written under its `receipts` folder, the way an upload is stored. Null: no receipts,
   * and the pending expenses cannot be approved in the demo (approval needs a receipt).
   */
  storageDir: string | null;
  warnings: string[];
}

export interface DemoLoginDetail {
  login: DemoLogin;
  role: string;
  name: string;
  email: string;
  password: string;
  totpSecret: string | null;
  otpauthUrl: string | null;
}

type Shift = 'P' | 'S' | 'M';
type DayPlan =
  | { kind: 'work'; shift: Shift | 'O' }
  | { kind: 'rest' }
  | { kind: 'leave'; requestId: number }
  | { kind: 'off' };

interface StaffRow {
  index: number;
  id: number;
  person: DemoPerson;
  email: string;
  phone: string;
  hireDate: Date;
  deptId: number;
  plan: Map<string, DayPlan>;
}

const SHIFT_TIMES: Record<Shift | 'O', { start: string; end: string; nextDay: boolean }> = {
  P: { start: '07:00', end: '14:00', nextDay: false },
  S: { start: '14:00', end: '21:00', nextDay: false },
  M: { start: '21:00', end: '07:00', nextDay: true },
  O: { start: '08:00', end: '17:00', nextDay: false },
};

/**
 * How long after a block's end a check-out still counts, in every demo pattern. Overtime in the
 * simulated days stays inside it: a check-out later than this is not matched to the day, so it
 * was raised as a missing check-out and its overtime was never measured.
 */
export const DEMO_GRACE_AFTER_MINUTES = 120;

const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

const day = (base: Date, offset: number): Date => addDateOnlyDays(base, offset);
/**
 * `offset` days from `base`, moved off a weekend: a meeting or a course falls on a weekday. Past
 * dates move back to the Friday and future ones on to the Monday, so a past one stays past.
 */
const weekday = (base: Date, offset: number): Date => {
  const date = addDateOnlyDays(base, offset);
  const dow = date.getUTCDay();
  if (dow === 6) return addDateOnlyDays(date, offset < 0 ? -1 : 2);
  if (dow === 0) return addDateOnlyDays(date, offset < 0 ? -2 : 1);
  return date;
};
const key = dateOnlyKey;
const minutes = (instant: Date, n: number): Date => new Date(instant.getTime() + n * 60_000);
const isWeekend = (date: Date): boolean => date.getUTCDay() === 0 || date.getUTCDay() === 6;
const EPOCH = Date.UTC(2024, 0, 1);
const dayIndex = (date: Date): number => Math.round((date.getTime() - EPOCH) / 86_400_000);

function hash(a: number, b: number): number {
  const r = rng(a * 7919 + b * 104729 + 17);
  return r();
}

/** A password the security policy accepts: four groups of mixed characters. */
function newPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const any = upper + lower + digits;
  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    digits[randomInt(digits.length)],
    ...Array.from({ length: 11 }, () => any[randomInt(any.length)]),
  ] as string[];
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [chars[index], chars[other]] = [chars[other] as string, chars[index] as string];
  }
  const text = chars.join('');
  return `${text.slice(0, 4)}-${text.slice(4, 9)}-${text.slice(9)}`;
}

export async function generate(w: Writer, ctx: Context): Promise<{ logins: DemoLoginDetail[]; staffIds: number[] }> {
  const prisma = db();
  const { tz, today } = ctx;
  const yesterday = day(today, -1);
  const prevMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const prevMonthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  // ------------------------------------------------------------------ feature switches
  await switchOn(w, ctx, 'otAllow', 'otRulesEnabled', '1');
  await switchOn(w, ctx, 'otAllow', 'otRoundBlock', '30');
  await switchOn(w, ctx, 'otAllow', 'otRoundMode', 'down');
  await switchOn(w, ctx, 'otAllow', 'otMinDaily', '30');
  await switchOn(w, ctx, 'otAllow', 'allowancesEnabled', '1');
  await switchOn(w, ctx, 'shiftLeave', 'flexiEnabled', '1');
  const flexiFrom = await prisma.hrModuleSetting.findUnique({ where: { module_key: { module: 'shiftLeave', key: 'flexiFrom' } } });
  if (!flexiFrom || flexiFrom.value === '' || flexiFrom.value > key(ctx.windowStart)) {
    await switchOn(w, ctx, 'shiftLeave', 'flexiFrom', key(ctx.windowStart));
  }
  await switchOn(w, ctx, 'shiftLeave', 'staffCalendarEnabled', '1');

  // ------------------------------------------------------------------ reference data
  const leaveType = await referenceLeaveTypes(w);
  const claimType = await referenceClaimTypes(w);
  const expenseCategory = await referenceExpenseCategories(w);
  const allowanceTypes = await prisma.allowanceType.findMany({ where: { active: true } });
  const location = await prisma.location.findFirst({ orderBy: { id: 'asc' } });
  const payDayRow = await prisma.hrModuleSetting.findUnique({ where: { module_key: { module: 'payroll', key: 'payDay' } } });
  const payDay = Math.min(28, Math.max(1, Number(payDayRow?.value ?? '25') || 25));

  // ------------------------------------------------------------------ departments
  const deptId = new Map<DeptCode, number>();
  const existingDepts = await prisma.department.findMany();
  for (const dept of DEPARTMENTS) {
    const found = existingDepts.find((row) => row.name.trim().toLowerCase() === dept.name.toLowerCase());
    if (found) {
      deptId.set(dept.code, found.id);
      continue;
    }
    const codeTaken = existingDepts.some((row) => row.code === dept.code);
    deptId.set(dept.code, await w.one('departments', 'department', { name: dept.name, code: codeTaken ? null : dept.code }));
  }

  // ------------------------------------------------------------------ work patterns and shifts
  const pattern = async (name: string, kind: string, start: string, end: string, nextDay: boolean, breakMinutes: number): Promise<number> => {
    const id = await w.one('work_patterns', 'workPattern', { name, kind, active: true });
    await w.one('time_blocks', 'timeBlock', {
      workPatternId: id,
      blockOrder: 1,
      startTime: start,
      endTime: end,
      endsNextDay: nextDay,
      breakMinutes,
      graceBeforeMinutes: 60,
      graceAfterMinutes: DEMO_GRACE_AFTER_MINUTES,
    });
    return id;
  };
  const officePattern = await pattern('Waktu Pejabat 08:00-17:00', 'regular', '08:00', '17:00', false, 60);
  const flexiPattern = await pattern('Waktu Anjal Pentadbiran', 'regular', '08:00', '17:00', false, 60);
  if (!w.dryRun) {
    await prisma.shiftFlexiRule.create({
      data: {
        workPatternId: flexiPattern,
        enabled: true,
        flexStartFrom: '07:30',
        flexStartTo: '09:00',
        coreStart: '09:00',
        coreEnd: '16:00',
        requiredMinutes: 480,
      },
    });
  }
  w.count('shift_flexi_rules');
  const shiftPatterns: Record<Shift, number> = {
    P: await pattern('Syif Pagi 07:00-14:00', 'shift', '07:00', '14:00', false, 0),
    S: await pattern('Syif Petang 14:00-21:00', 'shift', '14:00', '21:00', false, 0),
    M: await pattern('Syif Malam 21:00-07:00', 'shift', '21:00', '07:00', true, 60),
  };
  const takenCodes = new Set((await prisma.shift.findMany({ select: { code: true } })).map((row) => row.code));
  const shiftCode = (code: string): string => {
    let candidate = code;
    let n = 2;
    while (takenCodes.has(candidate)) candidate = `${code}${String(n++)}`;
    takenCodes.add(candidate);
    return candidate;
  };
  const shiftId: Record<Shift, number> = {
    P: await w.one('shifts', 'shift', { code: shiftCode('PAGI'), name: 'Pagi', colour: '#14b8a6', workPatternId: shiftPatterns.P }),
    S: await w.one('shifts', 'shift', { code: shiftCode('PETANG'), name: 'Petang', colour: '#3b82f6', workPatternId: shiftPatterns.S }),
    M: await w.one('shifts', 'shift', { code: shiftCode('MALAM'), name: 'Malam', colour: '#6366f1', workPatternId: shiftPatterns.M }),
  };

  // ------------------------------------------------------------------ staff
  const taken = await identifiersInUse();
  const prefix = employeePrefix(taken.employeeNos);
  const emails = new Set<string>([...taken.emails]);
  const staff: StaffRow[] = [];
  for (const [index, person] of PEOPLE.entries()) {
    const r = rng(1000 + index);
    let ic = mykad(r, person.born, person.gender, person.pb);
    while (taken.icNos.has(ic.icNo)) ic = mykad(r, person.born, person.gender, person.pb);
    taken.icNos.add(ic.icNo);
    let phone = mobile(r);
    while (taken.phones.has(phone)) phone = mobile(r);
    taken.phones.add(phone);
    const email = emailFor(person.name, emails);
    const home = address(r);
    const account = bank(r);
    const hireDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - person.months, between(r, 1, 27)));
    const age = today.getUTCFullYear() - person.born;
    const married = age >= 30 ? r() < 0.75 : r() < 0.3;
    const id = await w.one('staff', 'staff', {
      employeeNo: `${prefix}${String(1001 + index)}`,
      fullName: person.name,
      icNo: ic.icNo,
      phone,
      email,
      gender: person.gender === 'M' ? 'male' : 'female',
      dateOfBirth: ic.dateOfBirth,
      citizenship: 'citizen',
      maritalStatus: married ? 'married' : 'single',
      spouseWorking: married ? r() < 0.6 : null,
      childrenCount: married ? between(r, 0, 4) : 0,
      position: person.position,
      ...home,
      country: 'Malaysia',
      departmentId: deptId.get(person.dept) ?? null,
      locationId: location?.id ?? null,
      hireDate,
      validFrom: hireDate,
      basicSalary: person.salary,
      lindungStatus: 'participating',
      epfNo: String(between(r, 10_000_000, 29_999_999)),
      socsoNo: ic.icNo,
      taxNo: `IG${String(between(r, 1_000_000_000, 9_999_999_999))}0`,
      bankName: account.bankName,
      bankAccountEncrypted: w.dryRun ? null : encryptSecret(account.accountNo),
      workPatternId:
        person.mode === 'O' ? (person.dept === 'PEN' ? flexiPattern : officePattern) : shiftPatterns.P,
      // The face count a terminal reports, shown on screen only. Demo staff have no enrolment, so
      // nothing syncs this to or from a device; without it every one of them read 'cannot scan'.
      numOfFace: 1,
      active: true,
    });
    staff.push({ index, id, person, email, phone, hireDate, deptId: deptId.get(person.dept) ?? 0, plan: new Map() });
  }
  const staffIds = staff.map((row) => row.id);
  const named = (fragment: string): StaffRow => {
    const found = staff.find((row) => row.person.name.includes(fragment));
    if (!found) throw new Error(`Tiada staf demo bernama ${fragment}`);
    return found;
  };

  // Organisation chart: heads report to the director, everyone else to their head.
  const director = staff.find((row) => row.person.director);
  const headOf = new Map<DeptCode, StaffRow>();
  for (const row of staff) if (row.person.head) headOf.set(row.person.dept, row);
  if (!w.dryRun) {
    for (const row of staff) {
      if (row.person.director) continue;
      const boss = row.person.head ? director : (row.person.login === 'hr' ? headOf.get('PEN') : headOf.get(row.person.dept));
      if (boss && boss.id !== row.id) await prisma.staff.update({ where: { id: row.id }, data: { reportsToId: boss.id } });
    }
  }

  // ------------------------------------------------------------------ roles and accounts
  const logins: DemoLoginDetail[] = [];
  const accountOf = new Map<DemoLogin, { id: number; name: string; roleId: number }>();
  const all = fullPermissions() as Record<string, readonly string[]>;
  const hrPermissions = Object.fromEntries(
    Object.entries(all).filter(([section]) => !section.startsWith('settings.') && section !== 'staff.biometrics' && section !== 'staff.mapping'),
  );
  const supervisorSections = [
    'dashboard', 'attendance.monitor', 'attendance.records', 'attendance.exceptions', 'attendance.justifications',
    'schedule.roster', 'schedule.leave', 'hr.overtime', 'hr.claims', 'hr.expenses', 'hr.kpiReviews', 'staff.directory',
    'reports.monthly', 'schedule.roomBookings',
  ];
  const supervisorPermissions = Object.fromEntries(
    supervisorSections
      .filter((section) => all[section] !== undefined)
      .map((section) => [section, (all[section] ?? []).filter((action) => ['view', 'approve', 'edit', 'export', 'create'].includes(action))]),
  );
  const roleNames = new Set((await prisma.role.findMany({ select: { name: true } })).map((row) => row.name));
  const roleName = (name: string): string => (roleNames.has(name) ? `${name} (Demo)` : name);
  const roles: Record<DemoLogin, { name: string; id: number }> = {
    hr: { name: roleName('Pegawai Sumber Manusia'), id: 0 },
    penyelia: { name: roleName('Penyelia Jabatan'), id: 0 },
    staf: { name: roleName('Kakitangan'), id: 0 },
  };
  roles.hr.id = await w.one('roles', 'role', { name: roles.hr.name, description: 'Urusan sumber manusia: staf, cuti, gaji, KPI, pengambilan. Tiada akses tetapan sistem.', permissions: hrPermissions, systemRole: false, status: 'active' });
  roles.penyelia.id = await w.one('roles', 'role', { name: roles.penyelia.name, description: 'Ketua unit: kehadiran pasukan dan kelulusan permohonan.', permissions: supervisorPermissions, systemRole: false, status: 'active' });
  roles.staf.id = await w.one('roles', 'role', { name: roles.staf.name, description: 'Ruang staf sahaja.', permissions: {}, systemRole: false, status: 'active' });
  const accountEmails = new Set((await prisma.userAccount.findMany({ select: { email: true } })).map((row) => row.email.toLowerCase()));
  for (const login of ['hr', 'penyelia', 'staf'] as const) {
    const row = staff.find((item) => item.person.login === login);
    if (!row) continue;
    let email = row.email;
    if (accountEmails.has(email.toLowerCase())) email = email.replace('@', '.demo@');
    const password = newPassword();
    const admin = login !== 'staf';
    const totp = admin && !w.dryRun ? createTotpSecret(email) : null;
    const id = await w.one('user_accounts', 'userAccount', {
      staffId: row.id,
      accountType: admin ? 'admin' : 'staff',
      status: 'active',
      email,
      passwordHash: w.dryRun ? null : await hashPassword(password),
      roleId: roles[login].id,
      totpSecretEncrypted: totp?.encrypted ?? null,
      totpConfirmedAt: totp ? new Date() : null,
    });
    accountOf.set(login, { id, name: row.person.name, roleId: roles[login].id });
    logins.push({ login, role: roles[login].name, name: row.person.name, email, password, totpSecret: totp?.secret ?? null, otpauthUrl: totp?.otpauthUrl ?? null });
  }
  const hr = accountOf.get('hr') ?? { id: 0, name: 'Pegawai Sumber Manusia', roleId: 0 };
  const supervisor = accountOf.get('penyelia') ?? hr;

  // Approval chains: left as they are unless the operator asked for the demo chain.
  if (ctx.replaceChains) await replaceChains(w, roles.penyelia.id, roles.hr.id);
  const chainLength = new Map<ApprovalModule, number>();
  for (const module of ['leave', 'overtime', 'claim', 'expenses', 'applicants'] as const) {
    chainLength.set(module, w.dryRun && ctx.replaceChains ? 2 : (await getChain(module)).length);
  }
  const approvals = async (module: ApprovalModule, applicationId: number, status: string, decidedAt: Date): Promise<number> => {
    if (status !== 'approved' && status !== 'rejected') return 0;
    const levels = status === 'rejected' ? 1 : Math.max(1, chainLength.get(module) ?? 1);
    for (let level = 1; level <= levels; level += 1) {
      const actor = level === 1 ? supervisor : hr;
      await w.one('hr_approval_records', 'hrApprovalRecord', {
        module,
        applicationId,
        level,
        action: status === 'rejected' ? 'rejected' : 'approved',
        actorAccountId: actor.id,
        actorLabel: actor.name,
        remarks: status === 'rejected' ? 'Tidak dapat diluluskan kerana kekurangan staf pada tarikh tersebut.' : null,
        createdAt: minutes(decidedAt, level * 45),
      });
    }
    return levels;
  };

  // ------------------------------------------------------------------ schedules
  for (const row of staff) {
    const offset = (row.index * 3) % 8;
    for (const date of eachDateOnly(ctx.windowStart, ctx.rosterEnd)) {
      const k = key(date);
      let plan: DayPlan;
      if (row.person.mode === 'O') {
        plan = isWeekend(date) ? { kind: 'rest' } : ctx.holidays.has(k) ? { kind: 'off' } : { kind: 'work', shift: 'O' };
      } else if (row.person.mode === 'R') {
        const cycle: Array<Shift | 'R'> = ['P', 'P', 'S', 'S', 'M', 'M', 'R', 'R'];
        const slot = cycle[(dayIndex(date) + offset) % 8] ?? 'R';
        plan = slot === 'R' ? { kind: 'rest' } : { kind: 'work', shift: slot };
      } else {
        const weekday = (date.getUTCDay() + 6) % 7;
        const restStart = row.index % 7;
        const restDay = (weekday - restStart + 7) % 7 < 2;
        const week = Math.floor(dayIndex(date) / 7);
        plan = restDay ? { kind: 'rest' } : { kind: 'work', shift: (week + row.index) % 2 === 0 ? 'P' : 'S' };
      }
      row.plan.set(k, plan);
    }
  }
  const worksOn = (row: StaffRow, date: Date): boolean => row.plan.get(key(date))?.kind === 'work';
  const nextWorkDay = (row: StaffRow, from: Date): Date => {
    let date = from;
    for (let guard = 0; guard < 14 && !worksOn(row, date); guard += 1) date = day(date, 1);
    return date;
  };

  // ------------------------------------------------------------------ leave
  type LeaveSpec = { who: string; code: string; at: number; days: number; status: string; reason: string };
  const leaves: LeaveSpec[] = [
    { who: 'Siti Hajar', code: 'AL', at: -30, days: 3, status: 'approved', reason: 'Balik kampung ke Kuching' },
    { who: 'Suresh', code: 'MC', at: -27, days: 1, status: 'approved', reason: 'Demam dan selsema' },
    { who: 'Wong Mei Ling', code: 'AL', at: -24, days: 2, status: 'approved', reason: 'Urusan keluarga' },
    { who: 'Bujang bin Sapuan', code: 'UL', at: -21, days: 2, status: 'approved', reason: 'Urusan peribadi, cuti tahunan sudah habis' },
    { who: 'Patrick', code: 'MC', at: -19, days: 2, status: 'approved', reason: 'Sakit perut, sijil klinik dilampirkan' },
    { who: 'Aisyah', code: 'AL', at: -16, days: 3, status: 'approved', reason: 'Majlis perkahwinan adik' },
    { who: 'Mohd Rizal', code: 'MC', at: -13, days: 1, status: 'approved', reason: 'Migrain' },
    { who: 'Roslan', code: 'EL', at: -11, days: 1, status: 'approved', reason: 'Anak dimasukkan ke wad' },
    { who: 'Kavitha', code: 'AL', at: -8, days: 2, status: 'approved', reason: 'Cuti bersama keluarga' },
    { who: 'Jerry', code: 'MC', at: -5, days: 1, status: 'approved', reason: 'Batuk dan demam' },
    { who: 'Priya', code: 'AL', at: -3, days: 2, status: 'approved', reason: 'Perayaan keluarga' },
    { who: 'Chieng Jia Hui', code: 'AL', at: 0, days: 3, status: 'approved', reason: 'Pulang ke Miri' },
    { who: 'Norazlina', code: 'AL', at: 0, days: 1, status: 'approved', reason: 'Urusan di pejabat tanah' },
    { who: 'Rosita', code: 'AL', at: 0, days: 2, status: 'approved', reason: 'Menemani ibu ke hospital pakar di Kuching' },
    { who: 'Wong Kah Lok', code: 'MC', at: 0, days: 1, status: 'approved', reason: 'Demam, sijil sakit dari klinik kesihatan' },
    { who: 'Stanley', code: 'AL', at: 5, days: 2, status: 'approved', reason: 'Bercuti bersama keluarga' },
    { who: 'Agnes', code: 'AL', at: 9, days: 3, status: 'approved', reason: 'Gawai keluarga di Belaga' },
    { who: 'Ling Siew Hua', code: 'AL', at: 3, days: 2, status: 'pending', reason: 'Menghadiri majlis konvokesyen adik' },
    { who: 'Nur Syazwani', code: 'AL', at: 7, days: 3, status: 'pending', reason: 'Balik kampung ke Kuala Terengganu' },
    { who: 'Sia Wen Jie', code: 'AL', at: 12, days: 1, status: 'pending', reason: 'Urusan bank' },
    { who: 'Dennis', code: 'MC', at: -2, days: 1, status: 'pending', reason: 'Demam, sijil sakit dari klinik kesihatan' },
    { who: 'Tiong Kah Wei', code: 'AL', at: 15, days: 4, status: 'pending', reason: 'Bercuti ke Semenanjung' },
    { who: 'Alvin', code: 'AL', at: 20, days: 2, status: 'pending', reason: 'Urusan keluarga di Kota Kinabalu' },
    { who: 'Yii Pei Shan', code: 'AL', at: 6, days: 2, status: 'rejected', reason: 'Urusan peribadi' },
    { who: 'Wilson', code: 'AL', at: 10, days: 1, status: 'cancelled', reason: 'Urusan keluarga' },
  ];
  for (const spec of leaves) {
    const row = named(spec.who);
    const type = leaveType.get(spec.code);
    if (!type) continue;
    const from = nextWorkDay(row, day(spec.at >= 0 ? ctx.demoDay : today, spec.at));
    const dates: Date[] = [];
    for (let date = from; dates.length < spec.days && date <= ctx.rosterEnd; date = day(date, 1)) {
      if (worksOn(row, date)) dates.push(date);
      if (dates.length === 0) break;
    }
    if (dates.length === 0) continue;
    const to = dates.at(-1) as Date;
    const submitted = minutes(timeOnDateOnly(day(from, spec.code === 'MC' ? 0 : -7), '09:12', tz), between(rng(row.index + spec.at), 0, 300));
    const createdAt = submitted > ctx.now ? minutes(ctx.now, -180) : submitted;
    const decidedAt = minutes(createdAt, 26 * 60);
    const decided = spec.status === 'approved' || spec.status === 'rejected';
    const id = await w.one('leave_requests', 'leaveRequest', {
      staffId: row.id,
      leaveTypeId: type.id,
      fromDate: from,
      toDate: to,
      days: dates.length,
      reason: spec.reason,
      status: spec.status,
      currentLevel: 0,
      decidedBy: decided ? supervisor.id : null,
      decidedAt: decided ? (decidedAt > ctx.now ? ctx.now : decidedAt) : null,
      decisionNote: spec.status === 'rejected' ? 'Kekurangan staf syif pada tarikh tersebut.' : null,
      replacedRoster: spec.status === 'approved' && row.person.mode !== 'O',
      createdAt,
    });
    const levels = await approvals('leave', id, spec.status, decidedAt > ctx.now ? ctx.now : decidedAt);
    if (levels > 0 && !w.dryRun) await prisma.leaveRequest.update({ where: { id }, data: { currentLevel: levels } });
    if (spec.status === 'approved') for (const date of dates) row.plan.set(key(date), { kind: 'leave', requestId: id });
  }

  // ------------------------------------------------------------------ roster
  const rosterRows: object[] = [];
  for (const row of staff) {
    for (const [dateKey, plan] of row.plan) {
      const workDate = dateOnlyFromKey(dateKey);
      if (plan.kind === 'rest') rosterRows.push({ staffId: row.id, workDate, entryType: 'rest', shiftId: null });
      else if (plan.kind === 'leave') rosterRows.push({ staffId: row.id, workDate, entryType: 'leave', shiftId: null, notes: `Cuti #${String(plan.requestId)}` });
      else if (plan.kind === 'work' && plan.shift !== 'O') rosterRows.push({ staffId: row.id, workDate, entryType: 'work', shiftId: shiftId[plan.shift] });
    }
  }
  await w.many('roster_entries', 'rosterEntry', rosterRows);

  // ------------------------------------------------------------------ scans
  const punches: object[] = [];
  const otDays: Array<{ row: StaffRow; date: Date }> = [];
  const scan = (row: StaffRow, at: Date, direction: 'in' | 'out'): void => {
    if (at > ctx.now) return;
    punches.push({ staffId: row.id, punchAt: at, source: 'terminal', method: 'face', direction, suppressed: false });
  };
  for (const row of staff) {
    for (const date of eachDateOnly(ctx.windowStart, today)) {
      const plan = row.plan.get(key(date));
      if (!plan || plan.kind !== 'work') continue;
      const result = simulateDay(row.index, row.person, date, plan.shift, ctx);
      for (const item of result.scans) scan(row, item.at, item.direction);
      if (result.overtime) otDays.push({ row, date });
    }
  }
  await w.many('punches', 'punch', punches);
  if (!w.dryRun) {
    await w.listWhere('roster_entries', `staffId IN (${staffIds.join(',')})`);
    await w.listWhere('punches', `staffId IN (${staffIds.join(',')})`);
  }

  // ------------------------------------------------------------------ attendance records
  if (!w.dryRun) {
    await recomputeRange(ctx.windowStart, yesterday, staffIds);
    for (const row of staff) {
      const plan = row.plan.get(key(today));
      const started =
        !plan || plan.kind !== 'work' || timeOnDateOnly(today, SHIFT_TIMES[plan.shift].start, tz) <= ctx.now;
      if (started) await recomputeDay(row.id, today, ctx.holidays.has(key(today)));
    }
    await w.listWhere('attendance_records', `staffId IN (${staffIds.join(',')})`);
    await w.listWhere('attendance_exceptions', `staffId IN (${staffIds.join(',')})`);
  } else {
    w.count('attendance_records', staff.length * [...eachDateOnly(ctx.windowStart, today)].length);
  }

  // ------------------------------------------------------------------ overtime requests
  const sequences = new Map<string, number>();
  const nextNo = async (prefix: 'OT' | 'TT' | 'PB', date: Date): Promise<string> => {
    const ym = yearMonthOf(date);
    const mapKey = `${prefix}-${ym}`;
    if (!sequences.has(mapKey)) {
      const like = { startsWith: `${prefix}-${ym}-` };
      const existing =
        prefix === 'OT'
          ? await prisma.overtimeRequest.findMany({ where: { requestNo: like }, select: { requestNo: true } })
          : prefix === 'TT'
            ? await prisma.claimRequest.findMany({ where: { requestNo: like }, select: { requestNo: true } })
            : await prisma.expenseRequest.findMany({ where: { requestNo: like }, select: { requestNo: true } });
      sequences.set(mapKey, highestSequence(existing.map((item) => item.requestNo)));
    }
    const current = sequences.get(mapKey) ?? 0;
    sequences.set(mapKey, current + 1);
    return nextRequestNo(prefix, ym, current);
  };
  const tasks: Record<DeptCode, string[]> = {
    KEC: ['Kes trauma kemalangan jalan raya', 'Menunggu serahan syif kerana kes kritikal', 'Resusitasi pesakit henti jantung'],
    WAD: ['Kemasukan pesakit ramai dari Jabatan Kecemasan', 'Menggantikan rakan syif yang cuti sakit', 'Pemindahan pesakit ke ICU'],
    MAK: ['Ujian darah segera untuk pembedahan kecemasan', 'Penyelenggaraan penganalisis darah', 'Lambakan sampel dari klinik luar'],
    SEL: ['Pembaikan penjana elektrik siap sedia', 'Kerosakan penghawa dingin dewan bedah', 'Kebocoran paip di Wad 4'],
    FAR: ['Penyediaan ubat untuk klinik bergerak', 'Stok ubat tahunan'],
    RAD: ['Imbasan CT kes kecemasan', 'Pemeriksaan X-ray kes trauma'],
    PEN: ['Penyediaan laporan gaji akhir bulan', 'Persediaan audit dalaman'],
  };
  let pendingOt = 0;
  // Not every late finish is claimed: about two in three are.
  const otCandidates = otDays
    .filter((item) => item.date < today && hash(item.row.index, dayIndex(item.date) + 77) < 0.65)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const [n, item] of otCandidates.entries()) {
    const inPrevMonth = item.date >= prevMonthStart && item.date <= prevMonthEnd;
    const recent = dateOnlyKey(item.date) >= dateOnlyKey(day(today, -7));
    let status = inPrevMonth || !recent ? 'approved' : 'pending';
    if (n % 17 === 9) status = 'rejected';
    if (status === 'pending') {
      if (pendingOt >= 7) status = 'approved';
      else pendingOt += 1;
    }
    if (w.dryRun) {
      w.count('overtime_requests');
      continue;
    }
    const quote = await quoteOvertime(item.row.id, item.date);
    if (quote.measuredMinutes < 30 || quote.hourlyRate === null) continue;
    const requested = Math.max(30, Math.floor(quote.measuredMinutes / 30) * 30);
    const submittedAt = minutes(timeOnDateOnly(day(item.date, 1), '10:05', tz), between(rng(n), 0, 200));
    const decidedAt = minutes(submittedAt, 22 * 60);
    const decided = status !== 'pending';
    const id = await w.one('overtime_requests', 'overtimeRequest', {
      requestNo: await nextNo('OT', item.date),
      staffId: item.row.id,
      workDate: item.date,
      measuredMinutes: quote.measuredMinutes,
      requestedMinutes: requested,
      hourlyRate: quote.hourlyRate,
      dayType: quote.dayType,
      overtimeRateId: quote.rateId,
      amount: overtimeAmount(quote.hourlyRate, quote.multiplier, requested),
      task: pick(rng(n + 3), tasks[item.row.person.dept]),
      reason: 'Tugas tidak dapat ditangguhkan ke syif seterusnya.',
      status,
      currentLevel: 0,
      decidedBy: decided ? supervisor.id : null,
      decidedAt: decided ? (decidedAt > ctx.now ? ctx.now : decidedAt) : null,
      decisionNote: status === 'rejected' ? 'Kerja boleh diselesaikan dalam waktu biasa.' : null,
      createdAt: submittedAt > ctx.now ? ctx.now : submittedAt,
    });
    const levels = await approvals('overtime', id, status, decidedAt > ctx.now ? ctx.now : decidedAt);
    if (levels > 0) await prisma.overtimeRequest.update({ where: { id }, data: { currentLevel: levels } });
  }

  // ------------------------------------------------------------------ late and absence reasons
  if (!w.dryRun) {
    const late = await prisma.attendanceRecord.findMany({
      where: { staffId: { in: staffIds }, status: { in: ['late', 'absent'] }, workDate: { gte: day(today, -20), lt: today } },
      orderBy: { workDate: 'desc' },
      take: 12,
    });
    const reasons = {
      late: ['Kesesakan jalan raya di Jalan Oya akibat kemalangan', 'Hujan lebat dan banjir kilat di kawasan rumah', 'Menghantar anak ke klinik sebelum masuk kerja', 'Kenderaan rosak di tengah jalan'],
      absent: ['Demam teruk, tidak sempat ke klinik', 'Kecemasan keluarga di kampung'],
    } as const;
    for (const [n, record] of late.entries()) {
      const kind = record.status === 'absent' ? 'absent' : 'late';
      const status = n < 4 ? 'pending' : n % 3 === 0 ? 'rejected' : 'approved';
      const submittedAt = minutes(timeOnDateOnly(day(record.workDate, 1), '08:40', tz), n * 7);
      await w.one('attendance_justifications', 'attendanceJustification', {
        staffId: record.staffId,
        workDate: record.workDate,
        statusKind: kind,
        reason: pick(rng(n + 40), reasons[kind]),
        status,
        submittedAt: submittedAt > ctx.now ? ctx.now : submittedAt,
        decidedAt: status === 'pending' ? null : minutes(submittedAt, 300) > ctx.now ? ctx.now : minutes(submittedAt, 300),
        decidedBy: status === 'pending' ? null : supervisor.id,
        decisionNote: status === 'rejected' ? 'Sila kemukakan bukti.' : null,
      });
    }
  } else {
    w.count('attendance_justifications', 10);
  }

  // ------------------------------------------------------------------ claims and expenses
  type ClaimSpec = { who: string; code: string; at: number; amount: number; qty?: number; status: string; text: string };
  const claims: ClaimSpec[] = [
    { who: 'Azman', code: 'MLG', at: -28, amount: 0, qty: 86, status: 'approved', text: 'Lawatan tapak ke Klinik Kesihatan Sibu Jaya' },
    { who: 'Stanley', code: 'MLG', at: -24, amount: 0, qty: 54, status: 'approved', text: 'Pembaikan mesin dialisis di Klinik Kanowit' },
    { who: 'Siti Hajar', code: 'MED', at: -22, amount: 85, status: 'approved', text: 'Rawatan pergigian di klinik panel' },
    { who: 'Kavitha', code: 'MED', at: -18, amount: 120, status: 'approved', text: 'Ubat dan rawatan klinik luar' },
    { who: 'Dr. Ravindran', code: 'TRV', at: -15, amount: 412.5, status: 'approved', text: 'Tambang dan penginapan Kursus Trauma di Kuching' },
    { who: 'Awang Iskandar', code: 'ENT', at: -12, amount: 260, status: 'rejected', text: 'Jamuan pelawat dari pejabat kesihatan bahagian' },
    { who: 'Muhammad Hafiz', code: 'MLG', at: -6, amount: 0, qty: 38, status: 'pending', text: 'Pemeriksaan pam air di kuarters hospital' },
    { who: 'Deepa', code: 'TRV', at: -4, amount: 188, status: 'pending', text: 'Tambang bas ke bengkel radiologi di Bintulu' },
    { who: 'Ling Siew Hua', code: 'MED', at: -3, amount: 65, status: 'pending', text: 'Rawatan klinik panel, sakit tekak' },
    { who: 'Roslan', code: 'MLG', at: -2, amount: 0, qty: 112, status: 'pending', text: 'Menghantar sampel ke Hospital Umum Sarawak' },
  ];
  for (const [n, spec] of claims.entries()) {
    const type = claimType.get(spec.code) ?? claimType.get('OTH');
    if (!type) continue;
    const row = named(spec.who);
    const incurredOn = day(today, spec.at);
    const rate = spec.qty !== undefined && type.ratePerUnit !== null ? Number(type.ratePerUnit) : null;
    const amount = rate !== null && spec.qty !== undefined ? Math.round(rate * spec.qty * 100) / 100 : spec.amount || 50;
    const submittedAt = minutes(timeOnDateOnly(day(incurredOn, 1), '11:20', tz), n * 13);
    const decidedAt = minutes(submittedAt, 28 * 60);
    const decided = spec.status !== 'pending';
    const when = (date: Date): Date => (date > ctx.now ? ctx.now : date);
    const id = await w.one('claim_requests', 'claimRequest', {
      requestNo: await nextNo('TT', incurredOn),
      staffId: row.id,
      claimTypeId: type.id,
      incurredOn,
      quantity: rate !== null ? spec.qty : null,
      ratePerUnit: rate,
      amount,
      approvedAmount: spec.status === 'approved' ? amount : 0,
      description: spec.text,
      status: spec.status,
      currentLevel: 0,
      decidedBy: decided ? supervisor.id : null,
      decidedAt: decided ? when(decidedAt) : null,
      decisionNote: spec.status === 'rejected' ? 'Perbelanjaan jamuan perlu kelulusan Pengarah terlebih dahulu.' : null,
      createdAt: when(submittedAt),
    });
    const levels = await approvals('claim', id, spec.status, when(decidedAt));
    if (levels > 0 && !w.dryRun) await prisma.claimRequest.update({ where: { id }, data: { currentLevel: levels } });
  }
  const expenses = [
    { who: 'Hamdi', code: 'PERALATAN', at: -20, amount: 238.9, payee: 'Kedai Elektrik Sinar Jaya', status: 'approved', text: 'Bateri dan lampu suluh untuk stor farmasi' },
    { who: 'Rosita', code: 'ALATTULIS', at: -9, amount: 96.4, payee: 'Syarikat Alat Tulis Rejang', status: 'pending', text: 'Fail dan kertas borang pendaftaran pesakit' },
    { who: 'Yong Chee Keong', code: 'PERALATAN', at: -5, amount: 415, payee: 'Perniagaan Teknik Lanang', status: 'pending', text: 'Suis dan kabel ganti untuk panel elektrik Wad 2' },
    { who: 'Mohd Rizal', code: 'PENGHANTARAN', at: -14, amount: 55, payee: 'Kurier Sibu Ekspres', status: 'rejected', text: 'Penghantaran dokumen ke pejabat bahagian' },
  ];
  for (const [n, spec] of expenses.entries()) {
    const category = expenseCategory.get(spec.code) ?? [...expenseCategory.values()][0];
    if (!category) continue;
    const row = named(spec.who);
    const incurredOn = day(today, spec.at);
    const submittedAt = minutes(timeOnDateOnly(day(incurredOn, 1), '14:10', tz), n * 9);
    const decidedAt = minutes(submittedAt, 30 * 60);
    const decided = spec.status !== 'pending';
    const when = (date: Date): Date => (date > ctx.now ? ctx.now : date);
    const id = await w.one('expense_requests', 'expenseRequest', {
      requestNo: await nextNo('PB', incurredOn),
      staffId: row.id,
      categoryId: category.id,
      incurredOn,
      amount: spec.amount,
      approvedAmount: spec.status === 'approved' ? spec.amount : 0,
      payee: spec.payee,
      description: spec.text,
      status: spec.status,
      currentLevel: 0,
      decidedBy: decided ? supervisor.id : null,
      decidedAt: decided ? when(decidedAt) : null,
      decisionNote: spec.status === 'rejected' ? 'Gunakan perkhidmatan pos rasmi hospital.' : null,
      createdAt: when(submittedAt),
    });
    const levels = await approvals('expenses', id, spec.status, when(decidedAt));
    if (levels > 0 && !w.dryRun) await prisma.expenseRequest.update({ where: { id }, data: { currentLevel: levels } });
    await writeReceipt(w, ctx, id, { payee: spec.payee, date: incurredOn, staff: row.person.name, text: spec.text, amount: spec.amount, serial: 4100 + n * 37 });
  }
  if (ctx.storageDir === null) ctx.warnings.push('Resit perbelanjaan tidak dijana kerana folder storan tidak diketahui (berikan --storan <folder mutlak>). Perbelanjaan yang menunggu tidak boleh diluluskan tanpa resit.');

  // ------------------------------------------------------------------ allowances, loans, advances
  const typeByCode = new Map(allowanceTypes.map((type) => [type.code, type]));
  for (const row of staff) {
    const grant = async (code: string, value: number): Promise<void> => {
      const type = typeByCode.get(code);
      if (!type) return;
      await w.one('staff_allowances', 'staffAllowance', { staffId: row.id, typeId: type.id, value, effectiveFrom: row.hireDate, active: true, createdBy: hr.id });
    };
    await grant('RUMAH', row.person.salary >= 5000 ? 400 : 300);
    if (['KEC', 'WAD'].includes(row.person.dept) && row.person.mode === 'R') await grant('KRITIKAL', 10);
    if (['SEL', 'PEN'].includes(row.person.dept)) await grant('PENGANGKUTAN', 150);
  }
  await w.one('staff_loans', 'staffLoan', {
    loanNo: `PJM-${yearMonthOf(day(today, -150))}-901`,
    staffId: named('Dennis').id,
    principal: 3000,
    monthlyInstalment: 250,
    totalInstalments: 12,
    remainingBalance: 2000,
    paidInstalments: 4,
    issuedOn: day(today, -150),
    startsOn: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 4, 1)),
    purpose: 'Pembelian motosikal untuk ke tempat kerja',
    status: 'active',
    approvedBy: hr.id,
    approvedAt: day(today, -148),
    createdBy: hr.id,
  });
  await w.one('staff_loans', 'staffLoan', {
    loanNo: `PJM-${yearMonthOf(today)}-902`,
    staffId: named('Rachel').id,
    principal: 1500,
    monthlyInstalment: 125,
    totalInstalments: 12,
    remainingBalance: 1500,
    issuedOn: day(today, -2),
    startsOn: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)),
    purpose: 'Yuran pengajian diploma separuh masa',
    status: 'pending',
    createdBy: hr.id,
  });
  await w.one('staff_advances', 'staffAdvance', {
    advanceNo: `PDH-${yearMonthOf(day(today, -40))}-901`,
    staffId: named('Rosita').id,
    principal: 800,
    repaymentMonths: 4,
    monthlyDeduction: 200,
    remainingBalance: 600,
    paidMonths: 1,
    issuedOn: day(today, -40),
    startsOn: prevMonthStart,
    reason: 'Kos rawatan bapa di hospital swasta',
    status: 'active',
    approvedBy: hr.id,
    approvedAt: day(today, -39),
    createdBy: hr.id,
  });

  // Allowance rules for the switch turned on above: a night shift allowance and a meal allowance.
  await w.one('attendance_allowance_rules', 'attendanceAllowanceRule', {
    code: await freeRuleCode('ELAUN-MALAM'),
    name: 'Elaun Syif Malam',
    kind: 'shift',
    amount: 20,
    shiftId: shiftId.M,
    active: true,
    note: 'Setiap syif malam yang dihadiri.',
    createdBy: hr.id,
  });
  await w.one('attendance_allowance_rules', 'attendanceAllowanceRule', {
    code: await freeRuleCode('ELAUN-MAKAN'),
    name: 'Elaun Makan Kerja Lebih Masa',
    kind: 'meal',
    amount: 10,
    minOtMinutes: 120,
    active: true,
    note: 'Kerja lebih masa sekurang-kurangnya dua jam.',
    createdBy: hr.id,
  });

  // ------------------------------------------------------------------ payroll
  const periodCode = (date: Date): string => `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  const periods = await prisma.payrollPeriod.findMany({ select: { code: true, fromDate: true, toDate: true } });
  const overlaps = (from: Date, to: Date): boolean => periods.some((period) => period.fromDate <= to && period.toDate >= from);
  const makePeriod = async (from: Date, to: Date): Promise<number | null> => {
    const code = periodCode(from);
    if (overlaps(from, to)) {
      ctx.warnings.push(`Tempoh gaji ${code} tidak dicipta: sudah ada tempoh yang bertindih (dikekalkan).`);
      return null;
    }
    const month = from.getUTCMonth();
    return w.one('payroll_periods', 'payrollPeriod', {
      code,
      name: `Gaji ${MONTHS[month] ?? ''} ${String(from.getUTCFullYear())}`,
      periodYear: from.getUTCFullYear(),
      periodMonth: month + 1,
      fromDate: from,
      toDate: to,
      paymentDate: new Date(Date.UTC(from.getUTCFullYear(), month, Math.min(payDay, to.getUTCDate()))),
      status: 'draft',
    });
  };
  const paidPeriod = await makePeriod(prevMonthStart, prevMonthEnd);
  if (paidPeriod !== null && !w.dryRun) {
    const range = parsePeriod(key(prevMonthStart), key(prevMonthEnd), tz);
    await runPeriod({ id: paidPeriod, periodYear: prevMonthStart.getUTCFullYear(), periodMonth: prevMonthStart.getUTCMonth() + 1, range }, { staffIds });
    const payment = new Date(Date.UTC(prevMonthStart.getUTCFullYear(), prevMonthStart.getUTCMonth(), Math.min(payDay, prevMonthEnd.getUTCDate())));
    const at = (date: Date, hhmm: string): Date => {
      const instant = timeOnDateOnly(date, hhmm, tz);
      return instant > ctx.now ? ctx.now : instant;
    };
    await prisma.payrollPeriod.update({
      where: { id: paidPeriod },
      data: {
        status: 'paid',
        processedBy: hr.id,
        processedAt: at(day(payment, -6), '10:30'),
        approvedBy: hr.id,
        approvedAt: at(day(payment, -4), '15:10'),
        paidBy: hr.id,
        paidAt: at(payment, '09:00'),
        paymentMethod: 'bank_transfer',
        paymentReference: `IBG-${periodCode(prevMonthStart).replace('-', '')}-001`,
      },
    });
    await prisma.payslip.updateMany({ where: { periodId: paidPeriod }, data: { status: 'paid' } });
    await w.listWhere('payroll_payslips', `periodId = ${String(paidPeriod)}`);
    await w.listWhere('payroll_payslip_lines', `payslipId IN (SELECT id FROM payroll_payslips WHERE periodId = ${String(paidPeriod)})`);
  } else if (paidPeriod !== null) {
    w.count('payroll_payslips', staff.length);
  }
  await makePeriod(monthStart, new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)));

  // ------------------------------------------------------------------ KPI
  await kpi(w, ctx, staff, hr, supervisor);

  // ------------------------------------------------------------------ recruitment and offer letters
  await recruitment(w, ctx, deptId, hr, supervisor, chainLength.get('applicants') ?? 0, approvals);

  // ------------------------------------------------------------------ complaints
  await complaints(w, ctx, named, hr);

  // ------------------------------------------------------------------ training and certificates
  await training(w, ctx, staff, hr);

  // ------------------------------------------------------------------ rooms
  await rooms(w, ctx, named, accountOf, location?.id ?? null);

  // ------------------------------------------------------------------ staff records
  await records(w, ctx, staff, named, hr);

  // ------------------------------------------------------------------ announcements
  await announcements(w, ctx, staff, deptId, hr);

  return { logins, staffIds };
}

// ======================================================================================= scans

/**
 * One person's scans on one working day. Seeded by person and date only, so `sambung` produces
 * exactly the scans `jana` would have, and can fill the days between a rehearsal and the demo.
 */
export function simulateDay(
  index: number,
  person: DemoPerson,
  date: Date,
  shift: Shift | 'O',
  ctx: { tz: string; today: Date },
): { scans: Array<{ at: Date; direction: 'in' | 'out' }>; overtime: boolean; absent: boolean } {
  const { tz } = ctx;
  const roll = hash(index, dayIndex(date));
  // A no-show now and then; a little more likely today, so the dashboard has one or two.
  if (roll < (key(date) === key(ctx.today) ? 0.035 : 0.012)) return { scans: [], overtime: false, absent: true };
  const r = rng(5000 + index * 10007 + dayIndex(date));
  const lateness = index % 9 === 4 ? 0.22 : index % 5 === 2 ? 0.09 : 0.03;
  const times = SHIFT_TIMES[shift];
  const start = timeOnDateOnly(date, times.start, tz);
  const end = timeOnDateOnly(times.nextDay ? day(date, 1) : date, times.end, tz);
  const flexi = person.dept === 'PEN' && shift === 'O';
  let checkIn: Date;
  if (r() < lateness) checkIn = minutes(flexi ? timeOnDateOnly(date, '09:00', tz) : start, between(r, 3, 38));
  else checkIn = flexi ? minutes(timeOnDateOnly(date, '07:30', tz), between(r, 0, 85)) : minutes(start, -between(r, 4, 26));
  let checkOut: Date | null = flexi ? minutes(checkIn, 9 * 60 + between(r, 1, 25)) : minutes(end, between(r, 1, 18));
  let overtime = false;
  const otChance = ['KEC', 'MAK', 'SEL', 'WAD'].includes(person.dept) && shift !== 'O' ? 0.06 : 0.025;
  if (r() < otChance) {
    // Up to ten minutes inside the scan window; one draw, as before, so the later rolls are unchanged.
    checkOut = minutes(flexi ? checkIn : end, (flexi ? 9 * 60 : 0) + between(r, 65, DEMO_GRACE_AFTER_MINUTES - 10));
    overtime = true;
  } else if (r() < 0.015) {
    checkOut = minutes(end, -between(r, 20, 70));
  } else if (r() < 0.01 && key(date) !== key(ctx.today)) {
    checkOut = null;
  }
  const scans: Array<{ at: Date; direction: 'in' | 'out' }> = [{ at: checkIn, direction: 'in' }];
  if (checkOut) scans.push({ at: checkOut, direction: 'out' });
  return { scans, overtime, absent: false };
}

/** Open findings older than this many days are answered in the demo data. */
export const SETTLE_AFTER_DAYS = 7;

/**
 * The kinds the engine derives and clears on every rebuild: only these can be the same finding twice.
 * Two identical rows of another kind (two unreadable faces at one door on one day) are two events.
 */
const DERIVED_KINDS = new Set(['missing_check_out', 'missing_check_in', 'outside_roster']);

const SETTLE_NOTES: Record<string, string> = {
  missing_check_out: 'Disahkan dengan penyelia: staf terlupa mengimbas keluar.',
  missing_check_in: 'Disahkan dengan penyelia: staf terlupa mengimbas masuk.',
};

/**
 * Tidies the demo's review queue: one row per finding, and nothing older than a week left open.
 *
 * Six weeks of simulated days leave a long list of forgotten scans that nobody would still have
 * open in a running hospital; on the screen it read as a queue HR had abandoned. The older ones
 * are answered the way HR answers them, the next working morning, with a note, and the last week
 * stays open to work through live. A resolved finding is not raised again by a rebuild, so the
 * answer holds. Duplicates (the same open finding twice, left by two rebuilds that ran at once
 * before the engine guarded against it) keep their oldest row; only for the kinds the engine derives.
 */
export async function tidyExceptions(
  staffIds: number[],
  resolvedBy: number | null,
  today: Date,
  now: Date,
  tz: string,
): Promise<{ duplicates: number; settled: number; open: number }> {
  if (staffIds.length === 0) return { duplicates: 0, settled: 0, open: 0 };
  const prisma = db();
  const open = await prisma.attendanceException.findMany({
    where: { staffId: { in: staffIds }, resolvedAt: null },
    orderBy: { id: 'asc' },
    select: { id: true, kind: true, staffId: true, workDate: true, detail: true, occurredAt: true },
  });
  const seen = new Set<string>();
  const extra: number[] = [];
  const kept: typeof open = [];
  for (const row of open) {
    const identity = [row.kind, String(row.staffId), row.workDate?.toISOString() ?? '', row.detail ?? ''].join('|');
    if (DERIVED_KINDS.has(row.kind) && seen.has(identity)) extra.push(row.id);
    else {
      seen.add(identity);
      kept.push(row);
    }
  }
  if (extra.length > 0) await prisma.attendanceException.deleteMany({ where: { id: { in: extra } } });

  const cutoff = addDateOnlyDays(today, -SETTLE_AFTER_DAYS);
  let settled = 0;
  for (const row of kept) {
    const workDate = row.workDate ?? zonedDateOnly(row.occurredAt, tz);
    if (workDate >= cutoff) continue;
    const answered = timeOnDateOnly(addDateOnlyDays(workDate, 1), '10:30', tz);
    await prisma.attendanceException.update({
      where: { id: row.id },
      data: {
        resolvedAt: answered > now ? now : answered,
        resolvedBy,
        resolutionNote: SETTLE_NOTES[row.kind] ?? 'Disemak oleh sumber manusia.',
      },
    });
    settled += 1;
  }
  return { duplicates: extra.length, settled, open: kept.length - settled };
}

/** The stored name of a demo receipt, named the way an upload is: `expense-<id>-<ms>.pdf`. */
export const receiptFileName = (expenseId: number, at: number): string => `expense-${String(expenseId)}-${String(at)}.pdf`;

/**
 * Whether a path is one this generator could have written: its own name, directly inside a
 * `receipts` folder. `buang` deletes nothing else, whatever the registry says.
 */
export const isDemoReceiptPath = (file: string): boolean =>
  /^expense-\d+-\d+\.pdf$/.test(basename(file)) && basename(dirname(file)) === 'receipts';

/** The one-page receipt itself, drawn by the server's own PDF writer. */
export function receiptPdf(receipt: { payee: string; date: Date; staff: string; text: string; amount: number; serial: number }): Buffer {
  const d = receipt.date;
  const date = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCFullYear())}`;
  return renderPdf(
    [
      { text: receipt.payee, size: 16, bold: true, align: 'center' },
      { text: 'Sibu, Sarawak', align: 'center', gap: 2 },
      { text: 'RESIT', size: 13, bold: true, align: 'center', gap: 18 },
      { text: `No. resit: ${String(receipt.serial)}`, gap: 18 },
      { text: `Tarikh: ${date}` },
      { text: `Diterima daripada: ${receipt.staff}` },
      { text: `Butiran: ${receipt.text}`, gap: 12 },
      { text: `Jumlah: RM ${receipt.amount.toFixed(2)}`, size: 13, bold: true, gap: 12 },
      { text: 'Dibayar tunai. Terima kasih.', gap: 18 },
    ],
    { title: `Resit ${String(receipt.serial)}` },
  );
}

/**
 * Writes a demo expense's receipt where an upload would be stored, and points the expense at it.
 * Recorded in the registry before the file is written, so `buang` removes the file with the row and
 * no file is ever left unrecorded. Nothing is written in a dry run or without a storage folder.
 */
async function writeReceipt(
  w: Writer,
  ctx: Context,
  expenseId: number,
  receipt: { payee: string; date: Date; staff: string; text: string; amount: number; serial: number },
): Promise<void> {
  if (w.dryRun || ctx.storageDir === null) return;
  const folder = join(ctx.storageDir, 'receipts');
  mkdirSync(folder, { recursive: true });
  const name = receiptFileName(expenseId, Date.now());
  const path = join(folder, name);
  await w.remember(RECEIPT_FILES, expenseId, { path });
  writeFileSync(path, receiptPdf(receipt));
  await db().expenseRequest.update({ where: { id: expenseId }, data: { receiptPath: name } });
}

/** The registry name for receipt files written by the generator; `buang` deletes each one. */
export const RECEIPT_FILES = 'fail#resit';

export { SHIFT_TIMES, dayIndex, weekday };
export type { Shift };

// ======================================================================================= helpers

async function freeRuleCode(base: string): Promise<string> {
  const codes = new Set((await db().attendanceAllowanceRule.findMany({ select: { code: true } })).map((row) => row.code));
  let code = base;
  for (let n = 2; codes.has(code); n += 1) code = `${base.slice(0, 13)}-${String(n)}`;
  return code;
}

async function switchOn(w: Writer, ctx: Context, module: string, settingKey: string, value: string): Promise<void> {
  const prisma = db();
  const existing = await prisma.hrModuleSetting.findUnique({ where: { module_key: { module, key: settingKey } } });
  if (existing?.value === value) return;
  if (w.dryRun) {
    if (!existing) w.count('hr_module_settings');
    ctx.warnings.push(`Suis ${module}.${settingKey}: ${existing ? `'${existing.value}'` : '(tiada)'} → '${value}'`);
    return;
  }
  if (existing) {
    await w.remember('hr_module_settings', existing.id, { value: existing.value });
    await prisma.hrModuleSetting.update({ where: { id: existing.id }, data: { value } });
  } else {
    await w.one('hr_module_settings', 'hrModuleSetting', { module, key: settingKey, value });
  }
}

async function referenceLeaveTypes(w: Writer): Promise<Map<string, { id: number }>> {
  const prisma = db();
  const rows = await prisma.leaveType.findMany();
  const byCode = new Map<string, { id: number }>(rows.map((row) => [row.code, { id: row.id }]));
  const defaults = [
    { code: 'AL', name: 'Cuti Tahunan', annualDays: 14, countedIn: 'working', paid: true, deductPay: false },
    { code: 'MC', name: 'Cuti Sakit', annualDays: 14, countedIn: 'working', paid: true, deductPay: false },
    { code: 'EL', name: 'Cuti Kecemasan', annualDays: 3, countedIn: 'working', paid: true, deductPay: false },
    { code: 'UL', name: 'Cuti Tanpa Gaji', annualDays: 0, countedIn: 'working', paid: false, deductPay: true },
  ];
  for (const item of defaults) {
    if (!byCode.has(item.code)) byCode.set(item.code, { id: await w.one('leave_types', 'leaveType', item) });
  }
  return byCode;
}

async function referenceClaimTypes(w: Writer): Promise<Map<string, { id: number; ratePerUnit: unknown }>> {
  const prisma = db();
  const rows = await prisma.claimType.findMany({ where: { active: true } });
  const byCode = new Map<string, { id: number; ratePerUnit: unknown }>(rows.map((row) => [row.code, { id: row.id, ratePerUnit: row.ratePerUnit }]));
  const defaults = [
    { code: 'MLG', name: 'Perbatuan', ratePerUnit: 0.6, unitLabel: 'km' },
    { code: 'MED', name: 'Perubatan', ratePerUnit: null, unitLabel: null },
    { code: 'TRV', name: 'Perjalanan', ratePerUnit: null, unitLabel: null },
    { code: 'ENT', name: 'Keraian', ratePerUnit: null, unitLabel: null },
  ];
  for (const item of defaults) {
    if (!byCode.has(item.code)) byCode.set(item.code, { id: await w.one('claim_types', 'claimType', item), ratePerUnit: item.ratePerUnit });
  }
  return byCode;
}

async function referenceExpenseCategories(w: Writer): Promise<Map<string, { id: number }>> {
  const prisma = db();
  const rows = await prisma.expenseCategory.findMany({ where: { active: true } });
  const byCode = new Map<string, { id: number }>(rows.map((row) => [row.code, { id: row.id }]));
  if (byCode.size === 0) {
    byCode.set('PERALATAN', { id: await w.one('expense_categories', 'expenseCategory', { code: 'PERALATAN', name: 'Peralatan' }) });
    byCode.set('ALATTULIS', { id: await w.one('expense_categories', 'expenseCategory', { code: 'ALATTULIS', name: 'Alat Tulis' }) });
  }
  return byCode;
}

/** Every identifier a demo row must not reuse: staff, terminal users, applicants, accounts. */
export async function identifiersInUse(): Promise<{ employeeNos: Set<string>; icNos: Set<string>; phones: Set<string>; emails: Set<string> }> {
  const prisma = db();
  const strings = async (sql: string): Promise<string[]> =>
    (await prisma.$queryRawUnsafe<Array<{ v: string | null }>>(sql)).map((row) => row.v ?? '').filter((value) => value !== '');
  const employeeNos = new Set<string>([
    ...(await strings('SELECT employeeNo AS v FROM staff')),
    ...(await strings('SELECT deviceEmployeeNo AS v FROM device_enrolments')),
    ...(await strings('SELECT deviceEmployeeNo AS v FROM device_roster_people')),
    ...(await strings('SELECT deviceEmployeeNo AS v FROM unmapped_device_users')),
    ...(await strings('SELECT DISTINCT employeeNo AS v FROM raw_events')),
  ].map((value) => value.toUpperCase()));
  return {
    employeeNos,
    icNos: new Set(await strings('SELECT icNo AS v FROM staff')),
    phones: new Set([...(await strings('SELECT phone AS v FROM staff')), ...(await strings('SELECT phone AS v FROM job_applicants'))]),
    emails: new Set([...(await strings('SELECT email AS v FROM staff')), ...(await strings('SELECT email AS v FROM user_accounts'))].map((value) => value.toLowerCase())),
  };
}

/** `HS1001`–`HS1060`, or the first prefix of that shape no terminal or staff number uses. */
export function employeePrefix(used: Set<string>): string {
  for (const candidate of ['HS', 'HSB', 'HSD', 'HSX']) {
    let clash = false;
    for (let n = 1001; n <= 1000 + PEOPLE.length; n += 1) if (used.has(`${candidate}${String(n)}`)) clash = true;
    if (!clash) return candidate;
  }
  throw new Error('Nombor staf demo bertembung dengan nombor sedia ada (HS/HSB/HSD/HSX). Hentikan dan semak.');
}

async function replaceChains(w: Writer, supervisorRoleId: number, hrRoleId: number): Promise<void> {
  const prisma = db();
  for (const module of ['leave', 'overtime', 'claim', 'expenses'] as const) {
    if (w.dryRun) {
      w.count('hr_approval_levels', 2);
      continue;
    }
    const old = await prisma.hrApprovalLevel.findMany({ where: { module } });
    for (const row of old) {
      await w.remember('hr_approval_levels#lama', row.id, {
        module: row.module,
        level: row.level,
        approverAccountId: row.approverAccountId,
        approverRoleId: row.approverRoleId,
        active: row.active,
        note: row.note,
      });
    }
    await prisma.hrApprovalLevel.deleteMany({ where: { module } });
    await w.one('hr_approval_levels', 'hrApprovalLevel', { module, level: 1, approverRoleId: supervisorRoleId, active: true, note: 'Penyelia jabatan' });
    await w.one('hr_approval_levels', 'hrApprovalLevel', { module, level: 2, approverRoleId: hrRoleId, active: true, note: 'Sumber manusia' });
  }
}

type Account = { id: number; name: string; roleId: number };

async function kpi(w: Writer, ctx: Context, staff: StaffRow[], hr: Account, supervisor: Account): Promise<void> {
  const prisma = db();
  const year = ctx.today.getUTCMonth() <= 1 ? ctx.today.getUTCFullYear() - 1 : ctx.today.getUTCFullYear();
  const codes = new Set((await prisma.kpiPeriod.findMany({ select: { code: true } })).map((row) => row.code));
  let code = `PRESTASI-${String(year)}`;
  if (codes.has(code)) code = `${code}-D`;
  if (codes.has(code)) {
    ctx.warnings.push(`Tempoh KPI ${code} sudah ada; KPI demo tidak dicipta.`);
    return;
  }
  const competencies = await prisma.kpiCompetency.findMany({ orderBy: { id: 'asc' }, take: 6 });
  const names = competencies.length > 0
    ? competencies.map((row) => ({ id: row.id as number | null, name: row.name }))
    : ['Kualiti Kerja', 'Kuantiti Kerja', 'Kehadiran dan Ketepatan Masa', 'Komunikasi', 'Kerja Berpasukan'].map((name) => ({ id: null, name }));
  const weights = names.map((_, index) => (index < names.length - 1 ? Math.floor(100 / names.length) : 100 - Math.floor(100 / names.length) * (names.length - 1)));
  const templateCodes = new Set((await prisma.kpiTemplate.findMany({ select: { code: true } })).map((row) => row.code));
  let templateCode = `HOSPITAL-${String(year)}`;
  for (let n = 2; templateCodes.has(templateCode); n += 1) templateCode = `HOSPITAL-${String(year)}-${String(n)}`;
  const templateId = await w.one('kpi_templates', 'kpiTemplate', {
    code: templateCode,
    name: `Penilaian Tahunan Staf Hospital ${String(year)}`,
    description: 'Borang penilaian tahunan untuk staf klinikal dan sokongan.',
    active: true,
  });
  for (const [index, item] of names.entries()) {
    await w.one('kpi_template_items', 'kpiTemplateItem', { templateId, competencyId: item.id, competencyName: item.name, weight: weights[index], sortOrder: index + 1 });
  }
  const periodId = await w.one('kpi_periods', 'kpiPeriod', {
    code,
    name: `Penilaian Prestasi Tahun ${String(year)}`,
    fromDate: new Date(Date.UTC(year, 0, 1)),
    toDate: new Date(Date.UTC(year, 11, 31)),
    dueOn: new Date(Date.UTC(year + 1, 0, 31)),
    selfAssessment: true,
    status: 'open',
    openedAt: new Date(Date.UTC(year, 10, 25)),
  });
  const grades = await prisma.kpiGrade.findMany({ orderBy: { minScore: 'desc' } });
  const gradeFor = (score: number): string | null => grades.find((grade) => score >= Number(grade.minScore))?.code ?? null;
  const assessed = staff.filter((row) => !row.person.director && row.person.months >= 6);
  for (const [n, row] of assessed.entries()) {
    const r = rng(9000 + row.index);
    const reviewer = row.person.dept === 'WAD' && row.person.login !== 'penyelia' ? supervisor : hr;
    const status = row.person.login === 'staf' ? 'pending' : n % 4 === 0 ? 'finalised' : n % 4 === 1 ? 'submitted' : n % 4 === 2 ? 'inProgress' : 'pending';
    const scores = names.map(() => between(r, 58, 96));
    const total = Math.round(weightedScore(scores.map((score, index) => ({ score, weight: weights[index] ?? 0 }))) * 100) / 100;
    const decided = status === 'finalised';
    const assignmentId = await w.one('kpi_assignments', 'kpiAssignment', {
      periodId,
      staffId: row.id,
      templateId,
      reviewerAccountId: reviewer.id,
      status,
      selfStatus: status === 'pending' ? null : 'submitted',
      selfSubmittedAt: status === 'pending' ? null : addDateOnlyDays(ctx.today, -between(r, 5, 25)),
      totalScore: status === 'finalised' || status === 'submitted' ? total : null,
      gradeCode: decided ? gradeFor(total) : null,
      submittedAt: status === 'finalised' || status === 'submitted' ? addDateOnlyDays(ctx.today, -between(r, 2, 10)) : null,
      finalisedAt: decided ? addDateOnlyDays(ctx.today, -1) : null,
      decidedBy: decided ? hr.id : null,
    });
    for (const [index, item] of names.entries()) {
      const scored = status !== 'pending' && (status !== 'inProgress' || index < 3);
      await w.one('kpi_scores', 'kpiScore', {
        assignmentId,
        competencyId: item.id,
        competencyName: item.name,
        weight: weights[index],
        score: scored ? scores[index] : null,
        comment: scored && index === 0 ? 'Menunjukkan prestasi yang konsisten sepanjang tahun.' : null,
        selfScore: status === 'pending' ? null : Math.min(100, (scores[index] ?? 70) + between(r, -4, 8)),
        selfComment: null,
        sortOrder: index + 1,
      });
    }
  }
}

async function recruitment(
  w: Writer,
  ctx: Context,
  deptId: Map<DeptCode, number>,
  hr: Account,
  supervisor: Account,
  chain: number,
  approvals: (module: ApprovalModule, id: number, status: string, at: Date) => Promise<number>,
): Promise<void> {
  const prisma = db();
  const t = ctx.today;
  const yy = String(t.getUTCFullYear()).slice(-2);
  const codes = new Set((await prisma.jobPosting.findMany({ select: { code: true } })).map((row) => row.code));
  const code = (base: string): string => {
    let candidate = base;
    let n = 2;
    while (codes.has(candidate)) candidate = `${base}-${String(n++)}`;
    codes.add(candidate);
    return candidate;
  };
  const postings = [
    await w.one('job_postings', 'jobPosting', {
      code: code(`JT-${yy}01`), title: 'Jururawat Terlatih (Wad Perubatan)', departmentId: deptId.get('WAD') ?? null,
      summary: 'Memberi rawatan kejururawatan kepada pesakit wad perubatan mengikut syif.',
      requirements: 'Diploma Kejururawatan, berdaftar dengan Lembaga Jururawat Malaysia, sanggup bekerja syif.',
      positions: 3, employmentType: 'permanent', salaryMin: 2800, salaryMax: 3600,
      openedOn: addDateOnlyDays(t, -21), closesOn: addDateOnlyDays(t, 10), status: 'published', publishedAt: addDateOnlyDays(t, -21),
    }),
    await w.one('job_postings', 'jobPosting', {
      code: code(`JTM-${yy}01`), title: 'Juruteknologi Makmal Perubatan', departmentId: deptId.get('MAK') ?? null,
      summary: 'Menjalankan ujian makmal hematologi dan biokimia klinikal.',
      requirements: 'Diploma Teknologi Makmal Perubatan dan pengalaman sekurang-kurangnya setahun.',
      positions: 1, employmentType: 'contract', salaryMin: 3000, salaryMax: 3800,
      openedOn: addDateOnlyDays(t, -14), closesOn: addDateOnlyDays(t, 16), status: 'published', publishedAt: addDateOnlyDays(t, -14),
    }),
    await w.one('job_postings', 'jobPosting', {
      code: code(`PA-${yy}01`), title: 'Pemandu Ambulans', departmentId: deptId.get('SEL') ?? null,
      summary: 'Memandu ambulans untuk pemindahan pesakit dan panggilan kecemasan.',
      requirements: 'Lesen memandu kelas D dan E, sijil kursus pemandu ambulans.',
      positions: 1, employmentType: 'permanent', salaryMin: 1900, salaryMax: 2500,
      openedOn: addDateOnlyDays(t, -55), closesOn: addDateOnlyDays(t, -20), status: 'closed', publishedAt: addDateOnlyDays(t, -55), closedAt: addDateOnlyDays(t, -20),
    }),
  ];
  const statuses = ['new', 'screening', 'interview', 'interview', 'offered', 'interview', 'new', 'rejected', 'offered', 'rejected', 'withdrawn', 'new'];
  const ym = yearMonthOf(t);
  const existing = await prisma.jobApplicant.findMany({ where: { applicantNo: { startsWith: `PMH-${ym}-` } }, select: { applicantNo: true } });
  let sequence = existing.reduce((max, row) => Math.max(max, Number(row.applicantNo.split('-').at(-1)) || 0), 0);
  const taken = await identifiersInUse();
  const offered: Array<{ id: number; name: string; email: string; posting: number }> = [];
  for (const [n, person] of APPLICANTS.entries()) {
    const r = rng(7000 + n);
    const ic = mykad(r, person.born, person.gender, person.pb);
    let phone = mobile(r);
    while (taken.phones.has(phone)) phone = mobile(r);
    taken.phones.add(phone);
    const email = emailFor(person.name, new Set()).replace('@hospital.example', '@mel.example');
    const status = statuses[n] ?? 'new';
    sequence += 1;
    const decided = status === 'offered' || status === 'rejected';
    const id = await w.one('job_applicants', 'jobApplicant', {
      applicantNo: `PMH-${ym}-${String(sequence).padStart(3, '0')}`,
      postingId: postings[person.posting] ?? postings[0],
      fullName: person.name,
      icNo: ic.icNo,
      email,
      phone,
      coverNote: 'Saya berminat untuk berkhidmat di hospital ini dan bersedia untuk ditemuduga.',
      status,
      currentLevel: decided && status === 'offered' ? Math.max(1, chain) : 0,
      interviewAt: status === 'interview' ? timeOnDateOnly(addDateOnlyDays(t, 2 + n), '10:00', ctx.tz) : null,
      interviewNote: status === 'offered' ? 'Calon berpengalaman dan berkomunikasi dengan baik.' : null,
      decidedBy: decided ? hr.id : null,
      decidedAt: decided ? addDateOnlyDays(t, -3) : null,
      decisionNote: status === 'rejected' ? 'Tidak memenuhi syarat pengalaman.' : null,
      createdAt: addDateOnlyDays(t, -18 + n),
    });
    if (decided) await approvals('applicants', id, status === 'offered' ? 'approved' : 'rejected', addDateOnlyDays(t, -3));
    if (status === 'offered') offered.push({ id, name: person.name, email, posting: person.posting });
  }
  void supervisor;
  const template = await prisma.offerLetterTemplate.findFirst({ where: { active: true }, orderBy: { id: 'asc' } });
  const templateId = template?.id ?? (await w.one('offer_letter_templates', 'offerLetterTemplate', {
    name: 'Tawaran Jawatan Tetap',
    subject: 'Tawaran Pelantikan Jawatan {{position}}',
    body: 'Dengan hormatnya, sukacita dimaklumkan bahawa tuan/puan ditawarkan jawatan {{position}} dengan gaji permulaan RM{{salary}} sebulan, berkuat kuasa {{startDate}}.',
    active: true,
  }));
  const titles = ['Jururawat Terlatih', 'Juruteknologi Makmal Perubatan', 'Pemandu Ambulans'];
  const depts: DeptCode[] = ['WAD', 'MAK', 'SEL'];
  const existingLetters = await prisma.offerLetter.findMany({ where: { letterNo: { startsWith: `ST-${ym}-` } }, select: { letterNo: true } });
  let letterSeq = existingLetters.reduce((max, row) => Math.max(max, Number(row.letterNo.split('-').at(-1)) || 0), 0);
  const letter = async (who: { id: number | null; name: string; email: string; posting: number }, status: string, salary: number): Promise<void> => {
    letterSeq += 1;
    const position = titles[who.posting] ?? 'Jururawat Terlatih';
    const startDate = addDateOnlyDays(t, 30);
    await w.one('offer_letters', 'offerLetter', {
      letterNo: `ST-${ym}-${String(letterSeq).padStart(3, '0')}`,
      applicantId: who.id,
      templateId,
      departmentId: deptId.get(depts[who.posting] ?? 'WAD') ?? null,
      candidateName: who.name,
      candidateEmail: who.email,
      position,
      offeredSalary: salary,
      startDate,
      expiresOn: addDateOnlyDays(t, 12),
      subject: `Tawaran Pelantikan Jawatan ${position}`,
      body:
        `Tuan/Puan ${who.name},\n\nDengan hormatnya, sukacita dimaklumkan bahawa tuan/puan ditawarkan jawatan ${position} ` +
        `dengan gaji permulaan RM${salary.toFixed(2)} sebulan, berkuat kuasa ${dateOnlyKey(startDate)}. ` +
        'Tawaran ini tertakluk kepada pemeriksaan kesihatan dan pengesahan dokumen asal.\n\nSekian, terima kasih.',
      status,
      sentAt: status === 'draft' ? null : addDateOnlyDays(t, -2),
      sentBy: status === 'draft' ? null : hr.id,
      sentTo: status === 'draft' ? null : who.email,
      respondedAt: status === 'accepted' ? addDateOnlyDays(t, -1) : null,
      responseNote: status === 'accepted' ? 'Saya menerima tawaran ini dengan sukacitanya.' : null,
      createdBy: hr.id,
    });
  };
  if (offered[0]) await letter(offered[0], 'sent', 3000);
  if (offered[1]) await letter(offered[1], 'accepted', 3200);
  await letter({ id: null, name: 'Grace anak Jimbun', email: 'grace.jimbun@mel.example', posting: 0 }, 'draft', 2950);
}

async function complaints(w: Writer, ctx: Context, named: (fragment: string) => StaffRow, hr: Account): Promise<void> {
  const prisma = db();
  const t = ctx.today;
  let categories = await prisma.complaintCategory.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } });
  const categoryId = async (name: string): Promise<number | null> => {
    const found = categories.find((row) => row.name.toLowerCase().includes(name.toLowerCase().split(' ')[0] ?? ''));
    if (found) return found.id;
    if (categories.length > 0) return categories[0]?.id ?? null;
    return null;
  };
  if (categories.length === 0) {
    for (const [index, name] of ['Gangguan di Tempat Kerja', 'Keselamatan dan Kesihatan', 'Kemudahan dan Peralatan', 'Lain-lain'].entries()) {
      await w.one('complaint_categories', 'complaintCategory', { name, active: true, sortOrder: index + 1 });
    }
    categories = w.dryRun ? [] : await prisma.complaintCategory.findMany({ where: { active: true } });
  }
  if (hr.id > 0 && !w.dryRun) {
    const handler = await prisma.complaintHandler.findUnique({ where: { accountId: hr.id } });
    if (!handler) await w.one('complaint_handlers', 'complaintHandler', { accountId: hr.id, appointedAt: addDateOnlyDays(t, -60) });
  }
  const specs = [
    { cat: 'Kemudahan', subject: 'Lampu koridor Wad 5 rosak', text: 'Tiga lampu di koridor Wad 5 tidak menyala sejak minggu lepas. Kawasan menjadi gelap semasa syif malam.', who: 'Elizabeth', status: 'new', at: -1 },
    { cat: 'Keselamatan', subject: 'Kekurangan sarung tangan dan pelitup muka semasa syif malam', text: 'Stok PPE di Jabatan Kecemasan sering habis selepas jam 11 malam dan tiada stok ganti di stor.', who: 'Jerry', status: 'in_review', at: -6 },
    { cat: 'Kemudahan', subject: 'Penghawa dingin bilik ubat tidak berfungsi', text: 'Suhu bilik ubat melebihi 27 darjah. Ubat yang sensitif suhu berisiko rosak.', who: 'Kiu Hui Ming', status: 'resolved', at: -15 },
    { cat: 'Gangguan', subject: 'Teguran kasar di hadapan pesakit', text: 'Seorang kakitangan kanan menegur dengan suara tinggi di hadapan pesakit dan waris. Saya mohon perkara ini disiasat secara sulit.', who: null, status: 'in_review', at: -9 },
    { cat: 'Lain', subject: 'Tempat letak kereta staf sentiasa penuh', text: 'Kenderaan pelawat menggunakan petak letak kereta staf pada waktu melawat.', who: 'Mohd Firdaus', status: 'dismissed', at: -20 },
  ];
  for (const spec of specs) {
    const submittedOn = addDateOnlyDays(t, spec.at);
    const closed = spec.status === 'resolved' || spec.status === 'dismissed';
    const id = await w.one('complaints', 'complaint', {
      refNo: `TMP-${randomBytes(4).toString('hex')}`,
      categoryId: await categoryId(spec.cat),
      subject: spec.subject,
      description: spec.text,
      anonymous: spec.who === null,
      complainantStaffId: spec.who === null ? null : named(spec.who).id,
      handlerAccountId: spec.status === 'new' ? null : hr.id,
      status: spec.status,
      submittedOn,
      outcome: spec.status === 'resolved' ? 'Unit penghawa dingin baharu dipasang oleh Unit Penyelenggaraan.' : spec.status === 'dismissed' ? 'Di luar bidang kuasa jabatan; dirujuk kepada pihak pengurusan fasiliti.' : null,
      closedOn: closed ? addDateOnlyDays(submittedOn, 6) : null,
      lastActionAt: timeOnDateOnly(addDateOnlyDays(submittedOn, closed ? 6 : 1), '11:00', ctx.tz),
    });
    if (!w.dryRun) await prisma.complaint.update({ where: { id }, data: { refNo: complaintRefNo(submittedOn.getUTCFullYear(), id) } });
    if (spec.status !== 'new') {
      await w.one('complaint_actions', 'complaintAction', { complaintId: id, kind: 'status', fromStatus: 'new', toStatus: 'in_review', accountId: hr.id, actorLabel: hr.name, onDate: addDateOnlyDays(submittedOn, 1) });
      await w.one('complaint_actions', 'complaintAction', { complaintId: id, kind: 'note', body: 'Aduan diterima dan sedang disemak bersama ketua jabatan.', accountId: hr.id, actorLabel: hr.name, onDate: addDateOnlyDays(submittedOn, 1) });
    }
    if (closed) {
      await w.one('complaint_actions', 'complaintAction', { complaintId: id, kind: 'status', fromStatus: 'in_review', toStatus: spec.status, accountId: hr.id, actorLabel: hr.name, onDate: addDateOnlyDays(submittedOn, 6) });
    }
  }
}

async function training(w: Writer, ctx: Context, staff: StaffRow[], hr: Account): Promise<void> {
  const t = ctx.today;
  const course = async (title: string, months: number | null, description: string): Promise<number> =>
    w.one('training_courses', 'trainingCourse', { title, provider: 'Unit Latihan dan Pembangunan Hospital', description, certificateMonths: months, active: true });
  const bls = await course('Bantuan Hayat Asas (BLS)', 24, 'Resusitasi kardiopulmonari dan penggunaan AED untuk semua staf klinikal.');
  const acls = await course('Bantuan Hayat Kardiak Lanjutan (ACLS)', 24, 'Pengurusan henti jantung lanjutan untuk pegawai perubatan dan jururawat kanan.');
  const infeksi = await course('Kawalan dan Pencegahan Infeksi', 12, 'Amalan kebersihan tangan, PPE dan pengurusan sisa klinikal.');
  const api = await course('Latihan Keselamatan Kebakaran', 12, 'Latihan pemadam api dan pemindahan pesakit semasa kecemasan.');
  const clinical = staff.filter((row) => ['KEC', 'WAD'].includes(row.person.dept));
  const session = async (courseId: number, startsOn: Date, status: string, attendees: StaffRow[], trainer: string, place: string): Promise<number> => {
    const id = await w.one('training_sessions', 'trainingSession', {
      courseId, startsOn, endsOn: startsOn, location: place, trainer, capacity: 12, status,
      note: status === 'scheduled' ? 'Sila hadir 15 minit lebih awal.' : null,
    });
    for (const [n, row] of attendees.entries()) {
      const attended = status === 'completed' ? (n === attendees.length - 1 ? 'absent' : 'attended') : 'registered';
      await w.one('training_attendees', 'trainingAttendee', {
        sessionId: id, staffId: row.id, status: attended,
        markedBy: status === 'completed' ? hr.id : null, markedAt: status === 'completed' ? addDateOnlyDays(startsOn, 1) : null,
      });
      if (attended === 'attended' && (courseId === bls || courseId === infeksi)) {
        const months = courseId === bls ? 24 : 12;
        await w.one('staff_certificates', 'staffCertificate', {
          staffId: row.id, courseId, sessionId: id,
          title: courseId === bls ? 'Sijil Bantuan Hayat Asas' : 'Sijil Kawalan Infeksi',
          certificateNo: `ULP-${String(startsOn.getUTCFullYear())}-${String(id).padStart(3, '0')}-${String(n + 1).padStart(2, '0')}`,
          issuer: 'Unit Latihan dan Pembangunan Hospital', issuedOn: startsOn,
          expiresOn: new Date(Date.UTC(startsOn.getUTCFullYear(), startsOn.getUTCMonth() + months, startsOn.getUTCDate())),
          createdBy: hr.id,
        });
      }
    }
    return id;
  };
  await session(bls, weekday(t, -21), 'completed', clinical.slice(0, 10), 'Dr. Nurul Aina binti Rosli', 'Bilik Latihan Klinikal');
  await session(infeksi, weekday(t, -35), 'completed', staff.filter((row) => row.person.dept === 'MAK' || row.person.dept === 'FAR').slice(0, 8), 'Wong Mei Ling', 'Dewan Kuliah');
  await session(bls, weekday(ctx.demoDay, 7), 'scheduled', clinical.slice(10, 18), 'Dr. Nurul Aina binti Rosli', 'Bilik Latihan Klinikal');
  await session(api, weekday(ctx.demoDay, 12), 'scheduled', staff.filter((row) => row.person.mode === 'O').slice(0, 10), 'Azman bin Hamdan', 'Dewan Kuliah');
  // Certificates from earlier years, some about to run out: the near-expiry list.
  for (const [n, row] of clinical.slice(10).entries()) {
    const expiresOn = addDateOnlyDays(t, n < 6 ? 8 + n * 7 : n < 8 ? -10 - n : 120 + n * 30);
    await w.one('staff_certificates', 'staffCertificate', {
      staffId: row.id, courseId: bls, title: 'Sijil Bantuan Hayat Asas',
      certificateNo: `ULP-${String(expiresOn.getUTCFullYear() - 2)}-BLS-${String(n + 1).padStart(2, '0')}`,
      issuer: 'Unit Latihan dan Pembangunan Hospital',
      issuedOn: new Date(Date.UTC(expiresOn.getUTCFullYear() - 2, expiresOn.getUTCMonth(), expiresOn.getUTCDate())),
      expiresOn, createdBy: hr.id,
    });
  }
  for (const [n, row] of staff.filter((item) => item.person.name.startsWith('Dr.') && item.person.dept === 'KEC').entries()) {
    const expiresOn = addDateOnlyDays(t, 40 + n * 60);
    await w.one('staff_certificates', 'staffCertificate', {
      staffId: row.id, courseId: acls, title: 'Sijil ACLS',
      certificateNo: `ACLS-${String(expiresOn.getUTCFullYear() - 2)}-${String(n + 11)}`,
      issuer: 'Persatuan Perubatan Kecemasan (latihan dalaman)',
      issuedOn: new Date(Date.UTC(expiresOn.getUTCFullYear() - 2, expiresOn.getUTCMonth(), expiresOn.getUTCDate())),
      expiresOn, createdBy: hr.id,
    });
  }
}

async function rooms(
  w: Writer,
  ctx: Context,
  named: (fragment: string) => StaffRow,
  accountOf: Map<DemoLogin, Account>,
  locationId: number | null,
): Promise<void> {
  const prisma = db();
  const t = ctx.today;
  const room = async (name: string, capacity: number, facilities: string): Promise<number> => {
    const found = await prisma.room.findUnique({ where: { name } });
    if (found) return found.id;
    return w.one('rooms', 'room', { name, locationId, capacity, facilities, active: true });
  };
  const utama = await room('Bilik Mesyuarat Utama', 20, 'Projektor, sidang video, papan putih');
  const latihan = await room('Bilik Latihan Klinikal', 14, 'Manekin CPR, projektor, AED latihan');
  const kecil = await room('Bilik Perbincangan Wad', 8, 'Skrin TV, papan putih');
  const hrAccount = accountOf.get('hr')?.id ?? null;
  const bookings: Array<{ room: number; who: string; title: string; at: number; from: string; to: string; people: number; cancelled?: boolean }> = [
    { room: utama, who: 'Lau Ching Hong', title: 'Mesyuarat Pengurusan Mingguan', at: 0, from: '10:00', to: '11:00', people: 12 },
    { room: latihan, who: 'Nurul Aina', title: 'Taklimat Kawalan Infeksi Syif Petang', at: 0, from: '14:30', to: '15:30', people: 10 },
    { room: kecil, who: 'Christina', title: 'Perbincangan Jadual Syif Wad', at: 1, from: '09:00', to: '10:00', people: 6 },
    { room: utama, who: 'Awang Iskandar', title: 'Mesyuarat Jawatankuasa Keselamatan', at: 2, from: '14:00', to: '16:00', people: 15 },
    { room: latihan, who: 'Nurul Aina', title: 'Latihan BLS Kumpulan 2', at: 7, from: '08:30', to: '16:30', people: 12 },
    { room: utama, who: 'Dayang Nurfarhana', title: 'Temu duga Jururawat Terlatih', at: 3, from: '09:30', to: '12:30', people: 4 },
    { room: kecil, who: 'Lee Chun Kiat', title: 'Semakan Prestasi Makmal', at: 4, from: '11:00', to: '12:00', people: 7 },
    { room: utama, who: 'Lau Ching Hong', title: 'Mesyuarat Pengurusan Mingguan', at: -7, from: '10:00', to: '11:00', people: 12 },
    { room: latihan, who: 'Azman', title: 'Taklimat Keselamatan Elektrik', at: -3, from: '15:00', to: '16:00', people: 9 },
    { room: kecil, who: 'Deepa', title: 'Perbincangan Kes Radiologi', at: -2, from: '13:00', to: '14:00', people: 5 },
    { room: utama, who: 'Ngu Kok Leong', title: 'Mesyuarat Stok Ubat Suku Tahunan', at: 5, from: '10:00', to: '12:00', people: 8, cancelled: true },
  ];
  for (const spec of bookings) {
    const date = weekday(spec.at >= 0 ? ctx.demoDay : t, spec.at);
    await w.one('room_bookings', 'roomBooking', {
      roomId: spec.room,
      staffId: named(spec.who).id,
      accountId: hrAccount,
      title: spec.title,
      startsAt: timeOnDateOnly(date, spec.from, ctx.tz),
      endsAt: timeOnDateOnly(date, spec.to, ctx.tz),
      attendees: spec.people,
      status: spec.cancelled ? 'cancelled' : 'confirmed',
      cancelledAt: spec.cancelled ? addDateOnlyDays(t, -1) : null,
      cancelledBy: spec.cancelled ? hrAccount : null,
      cancelReason: spec.cancelled ? 'Ditangguhkan ke minggu hadapan.' : null,
    });
  }
}

async function records(w: Writer, ctx: Context, staff: StaffRow[], named: (fragment: string) => StaffRow, hr: Account): Promise<void> {
  const t = ctx.today;
  const plusMonths = (date: Date, months: number): Date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate()));
  // Probation: everybody who joined in the last year and a half.
  for (const row of staff.filter((item) => item.person.months <= 18)) {
    const end = plusMonths(row.hireDate, 6);
    const extended = row.person.months === 7;
    const confirmed = row.person.months >= 12;
    await w.one('staff_probations', 'staffProbation', {
      staffId: row.id,
      startsOn: row.hireDate,
      endsOn: extended ? plusMonths(row.hireDate, 9) : end,
      originalEndsOn: extended ? end : null,
      status: confirmed ? 'confirmed' : extended ? 'extended' : 'onProbation',
      confirmedOn: confirmed ? end : null,
      note: extended ? 'Dilanjutkan tiga bulan untuk melengkapkan latihan modaliti CT.' : null,
      updatedBy: hr.id,
    });
  }
  // Passports kept on file for staff who travel for courses.
  for (const [n, who] of ['Dr. Ravindran', 'Lee Chun Kiat', 'Deepa'].entries()) {
    const r = rng(300 + n);
    await w.one('staff_permits', 'staffPermit', {
      staffId: named(who).id,
      kind: 'passport',
      numberEncrypted: w.dryRun ? null : encryptSecret(`${pick(r, ['A', 'H', 'K'])}${String(between(r, 10_000_000, 99_999_999))}`),
      issuer: 'Jabatan Imigresen Malaysia',
      issuedOn: addDateOnlyDays(t, -365 * 5 + 40 + n * 30),
      expiresOn: addDateOnlyDays(t, 40 + n * 25),
      note: 'Salinan disimpan untuk urusan kursus luar negara.',
      createdBy: hr.id,
    });
  }
  // Insurance: the group hospitalisation cover and a few personal accident policies.
  for (const [n, row] of staff.filter((item) => item.person.head || item.person.director).entries()) {
    await w.one('staff_insurances', 'staffInsurance', {
      staffId: row.id,
      insurer: 'Kenyalang Takaful Berhad',
      policyNo: `KTB-GHS-${String(t.getUTCFullYear())}-${String(410 + n)}`,
      kind: 'hospitalisation',
      coverage: 'Perlindungan hospital dan pembedahan berkumpulan, had tahunan RM60,000',
      startsOn: new Date(Date.UTC(t.getUTCFullYear(), 0, 1)),
      endsOn: n === 0 ? addDateOnlyDays(t, 25) : new Date(Date.UTC(t.getUTCFullYear(), 11, 31)),
      createdBy: hr.id,
    });
  }
  // Assets and who holds them.
  const assets = [
    { type: 'laptop', tag: 'IT-LT-0112', name: 'Komputer riba Pentadbiran', serial: 'LT5Q2219', who: 'Dayang Nurfarhana', lent: -200, due: null as number | null, back: null as number | null },
    { type: 'laptop', tag: 'IT-LT-0118', name: 'Komputer riba Gaji', serial: 'LT5Q2290', who: 'Ting Sze Yuin', lent: -320, due: null, back: null },
    { type: 'phone', tag: 'TEL-ONCALL-02', name: 'Telefon atas panggilan Kecemasan', serial: '352091188410', who: 'Dr. Tiong Kah Wei', lent: -6, due: 1, back: null },
    { type: 'radio', tag: 'RAD-WT-07', name: 'Radio walkie-talkie Penyelenggaraan', serial: 'WT7-0071', who: 'Yong Chee Keong', lent: -60, due: null, back: null },
    { type: 'key', tag: 'KUNCI-STOR-FAR', name: 'Kunci stor ubat terkawal', serial: null, who: 'Aisyah', lent: -90, due: null, back: null },
    { type: 'tablet', tag: 'IT-TB-0031', name: 'Tablet rekod jururawat Wad 3', serial: 'TB-3310', who: 'Wong Mei Ling', lent: -45, due: -5, back: null },
    { type: 'laptop', tag: 'IT-LT-0099', name: 'Komputer riba latihan', serial: 'LT4P1180', who: 'Nurul Aina', lent: -30, due: -20, back: -19 },
    { type: 'phone', tag: 'TEL-ONCALL-01', name: 'Telefon atas panggilan Makmal', serial: '352091112090', who: 'Suresh', lent: -14, due: -7, back: -7 },
    { type: 'equipment', tag: 'BIO-TST-04', name: 'Penguji keselamatan elektrik perubatan', serial: 'ESA-6120', who: null, lent: 0, due: null, back: null },
    { type: 'laptop', tag: 'IT-LT-0120', name: 'Komputer riba ganti', serial: 'LT5Q2301', who: null, lent: 0, due: null, back: null },
  ];
  for (const asset of assets) {
    const id = await w.one('company_assets', 'companyAsset', { assetType: asset.type, tag: `${asset.tag}`, name: asset.name, serialNo: asset.serial, condition: 'good', status: 'active' });
    if (!asset.who) continue;
    await w.one('asset_loans', 'assetLoan', {
      assetId: id,
      staffId: named(asset.who).id,
      lentOn: addDateOnlyDays(t, asset.lent),
      dueOn: asset.due === null ? null : addDateOnlyDays(t, asset.due),
      lentCondition: 'good',
      lentBy: hr.id,
      lentByLabel: hr.name,
      returnedOn: asset.back === null ? null : addDateOnlyDays(t, asset.back),
      returnCondition: asset.back === null ? null : 'good',
      receivedBy: asset.back === null ? null : hr.id,
      receivedByLabel: asset.back === null ? null : hr.name,
    });
  }
  // Career history: joining, annual increments, three promotions.
  for (const row of staff) {
    const increments = Math.floor(row.person.months / 12);
    const step = Math.round(row.person.salary * 0.03 / 10) * 10;
    let salary = row.person.salary - step * increments;
    await w.one('staff_career_entries', 'staffCareerEntry', {
      staffId: row.id, effectiveOn: row.hireDate, kind: 'start', position: row.person.position, basicSalary: salary,
      source: 'manual', note: 'Pelantikan', createdBy: hr.id, createdByLabel: hr.name,
    });
    for (let year = 1; year <= Math.min(increments, 3); year += 1) {
      const previous = salary;
      salary = row.person.salary - step * (Math.min(increments, 3) - year);
      await w.one('staff_career_entries', 'staffCareerEntry', {
        staffId: row.id, effectiveOn: new Date(Date.UTC(t.getUTCFullYear() - (Math.min(increments, 3) - year), 0, 1)), kind: 'increment',
        position: row.person.position, basicSalary: salary, previousSalary: previous, source: 'manual', note: 'Kenaikan gaji tahunan', createdBy: hr.id, createdByLabel: hr.name,
      });
    }
  }
  for (const who of ['Wong Mei Ling', 'Awang Iskandar', 'Christina']) {
    const row = named(who);
    await w.one('staff_career_entries', 'staffCareerEntry', {
      staffId: row.id, effectiveOn: new Date(Date.UTC(t.getUTCFullYear() - 1, 6, 1)), kind: 'promotion', position: row.person.position,
      basicSalary: row.person.salary, previousSalary: Math.round(row.person.salary * 0.88), source: 'manual', note: 'Kenaikan pangkat', createdBy: hr.id, createdByLabel: hr.name,
    });
  }
  // Onboarding for the two newest.
  for (const who of ['Farah Hanim', 'Hii Siew Ling']) {
    const row = named(who);
    const done = who === 'Hii Siew Ling';
    const id = await w.one('staff_checklists', 'staffChecklist', {
      staffId: row.id, kind: 'onboarding', title: 'Kemasukan Staf Baharu', referenceDate: row.hireDate,
      status: done ? 'completed' : 'open', createdBy: hr.id, completedAt: done ? addDateOnlyDays(row.hireDate, 10) : null,
    });
    const tasks = ['Serahan kad pekerja dan pas keselamatan', 'Pendaftaran muka di terminal kehadiran', 'Taklimat orientasi hospital', 'Pembukaan akaun KWSP dan PERKESO', 'Serahan pakaian seragam'];
    for (const [n, title] of tasks.entries()) {
      const taskDone = done || n < 3;
      await w.one('staff_checklist_tasks', 'staffChecklistTask', {
        checklistId: id, sortOrder: n + 1, title, assigneeAccountId: hr.id, dueOn: addDateOnlyDays(row.hireDate, n + 1),
        status: taskDone ? 'done' : 'pending', doneAt: taskDone ? addDateOnlyDays(row.hireDate, n + 1) : null, doneBy: taskDone ? hr.id : null,
      });
    }
  }
}

async function announcements(w: Writer, ctx: Context, staff: StaffRow[], deptId: Map<DeptCode, number>, hr: Account): Promise<void> {
  const t = ctx.today;
  const specs = [
    { kind: 'announcement', title: 'Jadual syif musim cuti sekolah', body: 'Jadual syif bagi dua minggu akan datang telah dikemas kini. Sila semak jadual masing-masing di Ruang Staf dan maklumkan penyelia sekiranya terdapat pertembungan.', audience: 'all', ack: false, at: -10, share: 0 },
    { kind: 'memo', title: 'Pemakaian pas keselamatan di kawasan wad', body: 'Berkuat kuasa serta-merta, semua staf wajib memakai pas keselamatan yang kelihatan semasa bertugas di kawasan wad dan Jabatan Kecemasan.', audience: 'selected', ack: true, at: -6, share: 0.72, depts: ['WAD', 'KEC'] as DeptCode[] },
    { kind: 'policy', title: 'Polisi cuti tahunan dan bawa ke hadapan', body: 'Baki cuti tahunan yang tidak digunakan boleh dibawa ke hadapan sehingga had yang ditetapkan. Permohonan cuti melebihi tiga hari hendaklah dikemukakan sekurang-kurangnya tujuh hari lebih awal.', audience: 'all', ack: true, at: -3, share: 0.41 },
    { kind: 'announcement', title: 'Hari Keluarga Hospital', body: 'Draf: butiran aktiviti dan tarikh akan dimaklumkan kemudian.', audience: 'all', ack: false, at: 0, share: 0, draft: true },
  ];
  for (const [n, spec] of specs.entries()) {
    const published = !spec.draft;
    const publishedAt = timeOnDateOnly(addDateOnlyDays(t, spec.at), '09:30', ctx.tz);
    const id = await w.one('announcements', 'announcement', {
      kind: spec.kind, title: spec.title, body: spec.body, audience: spec.audience, requiresAck: spec.ack,
      status: published ? 'published' : 'draft', publishedAt: published ? publishedAt : null, publishedBy: published ? hr.id : null,
      publishedByLabel: published ? hr.name : null, createdBy: hr.id, createdByLabel: hr.name,
    });
    for (const code of spec.depts ?? []) {
      await w.one('announcement_targets', 'announcementTarget', { announcementId: id, departmentId: deptId.get(code) ?? null });
    }
    if (!spec.ack) continue;
    const audience = staff.filter((row) => !spec.depts || spec.depts.includes(row.person.dept));
    for (const row of audience) {
      if (hash(row.index, 900 + n) > spec.share || row.person.login === 'staf') continue;
      await w.one('announcement_acks', 'announcementAck', { announcementId: id, staffId: row.id, acknowledgedAt: minutes(publishedAt, between(rng(row.index * 31 + n), 20, 60 * 48)) });
    }
  }
}

export function newRandomId(): string {
  return randomBytes(6).toString('hex');
}
