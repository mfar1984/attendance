import { maskBankAccount, staffInputSchema, staffUpdateSchema } from '@attendance/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can, type AuthenticatedUser } from '../auth/service.js';
import { decryptSecret, encryptSecret } from '../crypto.js';
import { db, jsonSafe } from '../db.js';
import { conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import {
  assertIdentitiesClaimable,
  mapDeviceUser,
  type PlannedDeviceIdentity,
} from '../identity/resolve.js';
import { recordActivity } from '../logging/activity.js';
import { assertReportingLine } from '../routes/org-chart.js';
import { recordSalaryHistory } from '../routes/staff-records/career.js';
import { enrolFace, readEnrolledFace, removeFace } from './faces.js';
import { getImportJob, importTemplate, previewImport, startImport } from './import.js';
import {
  pushStaffToDevices,
  refreshCredentialCounts,
  removeStaffFromDevices,
} from './sync.js';

/** Terminals to enrol on when creating. Absent means none. */
const createAssignment = z.object({
  deviceIds: z.array(z.number().int().positive()).default([]),
  /**
   * The identifier a terminal already holds for this person, per terminal.
   *
   * Optional, and an empty list is exactly what every caller sent before it existed: the enrolment
   * falls back to `staff.employeeNo`, which is the right number on terminals we populated
   * ourselves. The mobile client and the public API reach this route too, so absence cannot mean
   * anything new.
   *
   * It exists for the opposite case, which is what the roster tab is for: a unit adopted from
   * another tool knows somebody as `680` while this directory knows them as `1001`, and those are
   * two columns in the schema because they are two different things. Sending the identifier here
   * is what lets the staff number be corrected on that form without enrolling a second device user
   * under the corrected value.
   */
  deviceIdentifiers: z
    .array(
      z.object({
        deviceId: z.number().int().positive(),
        /*
         * The same bounds as `POST /api/identity/roster/:deviceId/accept`, which writes this
         * value into the same column. A stricter rule here would refuse an identifier a terminal
         * actually holds, and the terminal is where this value comes from.
         */
        deviceEmployeeNo: z.string().trim().min(1).max(32),
      }),
    )
    .default([]),
});

/**
 * Terminal assignment when updating.
 *
 * No default, and genuinely optional. A default of `[]` here would be read as
 * "assign to no terminals" on any update that does not mention devices, which
 * means editing a phone number would quietly remove that person from every door.
 * Omitting the field must leave the existing assignment alone.
 */
const updateAssignment = z.object({
  deviceIds: z.array(z.number().int().positive()).optional(),
});

export async function staffRoutes(app: FastifyInstance): Promise<void> {
  /**
   * Accepts raw JPEG bodies for face enrolment.
   *
   * Registered on this plugin scope only, so the JSON parser stays the default
   * everywhere else.
   */
  app.addContentTypeParser(
    'image/jpeg',
    { parseAs: 'buffer' },
    (_request, body, done) => done(null, body),
  );

  /** CSV uploads arrive as text rather than JSON. */
  app.addContentTypeParser(
    ['text/csv', 'text/plain'],
    { parseAs: 'string' },
    (_request, body, done) => done(null, body),
  );

  app.get('/api/staff/:id', { preHandler: requirePermission('staff.directory', 'view') }, async (request) => {
    if (!request.user) throw unauthorized();
    const id = idParam(request.params);

    const staff = await db().staff.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        reportsTo: { select: { id: true, employeeNo: true, fullName: true } },
        workPattern: { select: { id: true, name: true } },
        account: { select: { id: true, email: true, status: true, allowAppCheckIn: true } },
        enrolments: {
          include: { device: { select: { id: true, name: true, status: true } } },
        },
      },
    });
    if (!staff) throw notFound('Staf tidak dijumpai');

    // The door PIN is never returned, not even encrypted. Nothing in the UI needs
    // to read it back, and the terminal already exposes it in cleartext on its own
    // search endpoint - one leak is enough.
    const {
      doorPinEncrypted: _omitted,
      bankAccountEncrypted,
      basicSalary,
      lindungStatus,
      lindungStatusFrom,
      epfNo,
      socsoNo,
      taxNo,
      bankName,
      maritalStatus,
      spouseWorking,
      childrenCount,
      ...rest
    } = staff;

    /*
     * The wage is dropped for a caller without the `salary` action rather than sent
     * and hidden by the screen. A field the client is trusted to conceal is a field
     * anybody can read out of the network tab.
     *
     * `canReadSalary` goes with it so the screen can say the figure is withheld
     * instead of showing an empty row that reads as "no wage recorded".
     */
    const canReadSalary = can(request.user, 'staff.directory', 'salary');

    return jsonSafe({
      ...rest,
      ...(canReadSalary
        ? {
            basicSalary: basicSalary === null ? null : Number(basicSalary),
            // Payroll standing travels with the wage and is withheld with it.
            lindungStatus,
            lindungStatusFrom,
            // The household PCB reads, which is why it sits with pay rather than with the name.
            maritalStatus,
            spouseWorking,
            childrenCount,
            epfNo,
            socsoNo,
            taxNo,
            bankName,
            /*
             * Masked, always. The full number has its own route, which is audited; a field
             * the screen is trusted to hide is a field the network tab shows.
             */
            bankAccountMasked: maskedAccount(bankAccountEncrypted),
          }
        : {}),
      canReadSalary,
      hasDoorPin: staff.doorPinEncrypted !== null,
    });
  });

  /**
   * Creates a staff member and enrols them on the chosen terminals.
   *
   * The database write and the device push are deliberately not one transaction:
   * a terminal cannot participate in one. The record is committed first, then each
   * terminal is attempted, and per-terminal failures come back in the response so
   * the operator sees exactly which doors this person cannot yet use.
   */
  app.post('/api/staff', { preHandler: requirePermission('staff.directory', 'create') }, async (request) => {
    if (!request.user) throw unauthorized();

    const body = parseBody(staffInputSchema.and(createAssignment), request.body);
    assertMaySetSalary(request.user, body.basicSalary);
    assertMaySetPayrollStanding(request.user, body);
    assertLindungFitsCitizenship(body.lindungStatus, body.citizenship);

    const clash = await db().staff.findUnique({ where: { employeeNo: body.employeeNo } });
    if (clash) throw conflict(`No. Staf "${body.employeeNo}" sudah digunakan`);
    await assertReportingLine(null, body.reportsToId ?? null);

    /*
     * The terminals' own identifiers are checked here, before the record is written.
     *
     * A refusal after `staff.create` would report a failure over a record that exists, and the
     * retry would then be refused as a duplicate staff number. Dropped along with `deviceIds` for
     * an inactive record, for the same reason: nothing is pushed, so a mapping would name a door
     * this person is not on.
     */
    const claims = body.active
      ? await assertIdentitiesClaimable(body.deviceIds, body.deviceIdentifiers)
      : [];

    const staff = await db().staff.create({
      data: {
        employeeNo: body.employeeNo,
        fullName: body.fullName,
        icNo: body.icNo ?? null,
        gender: body.gender ?? null,
        phone: body.phone ?? null,
        email: body.email ?? null,
        departmentId: body.departmentId ?? null,
        locationId: body.locationId ?? null,
        reportsToId: body.reportsToId ?? null,
        hireDate: body.hireDate ?? null,
        basicSalary: body.basicSalary ?? null,
        ...(body.lindungStatus !== undefined ? { lindungStatus: body.lindungStatus } : {}),
        lindungStatusFrom: body.lindungStatusFrom ?? null,
        dateOfBirth: body.dateOfBirth ?? null,
        citizenship: body.citizenship ?? null,
        maritalStatus: body.maritalStatus ?? null,
        spouseWorking: body.spouseWorking ?? null,
        childrenCount: body.childrenCount ?? null,
        epfNo: body.epfNo ?? null,
        socsoNo: body.socsoNo ?? null,
        taxNo: body.taxNo ?? null,
        bankName: body.bankName ?? null,
        bankAccountEncrypted: body.bankAccount ? encryptSecret(body.bankAccount) : null,
        validFrom: body.validFrom ?? null,
        validTo: body.validTo ?? null,
        doorPinEncrypted: body.doorPin ? encryptSecret(body.doorPin) : null,
        active: body.active,
        notes: body.notes ?? null,
      },
    });

    /*
     * Claimed before the push, which is what makes the push use the terminal's number.
     *
     * `pushStaffToDevices` looks the enrolment up first and only falls back to `staff.employeeNo`
     * when there is none, so writing the mapping here is the whole mechanism — nothing in that
     * function needed changing. Through the same `mapDeviceUser` as the roster tab's accept, so
     * the identifier leaves the unmapped queue and the scans it already made become punches,
     * rather than a second copy of that logic that can drift from it.
     */
    const identities: Array<PlannedDeviceIdentity & { backfilled: number }> = [];
    for (const claim of claims) {
      const mapped = await mapDeviceUser({
        deviceId: claim.deviceId,
        deviceEmployeeNo: claim.deviceEmployeeNo,
        staffId: staff.id,
        confirmedBy: request.user.accountId,
      });
      identities.push({ ...claim, backfilled: mapped.backfilled });
    }

    // A record created inactive goes onto no terminal, for the same reason an edit that switches
    // somebody off takes them off every terminal: inactive must not be able to open a door.
    const sync = staff.active ? await pushStaffToDevices(staff, body.deviceIds) : [];

    // Agent 4: the starting salary opens the rank and salary history, dated from the hire date.
    if (staff.basicSalary !== null) {
      await recordSalaryHistory({
        staffId: staff.id,
        before: null,
        after: Number(staff.basicSalary),
        user: request.user,
        effectiveOn: staff.hireDate,
        log: request.log,
      });
    }

    await writeAudit(request.user, 'create', staff.id, {
      employeeNo: { before: null, after: staff.employeeNo },
      fullName: { before: null, after: staff.fullName },
      // The number itself never reaches the trail, here or on an update.
      ...(body.bankAccount ? { bankAccount: { before: null, after: maskBankAccount(body.bankAccount) } } : {}),
      /*
       * Each claimed identity in the person's own trail, keyed the way `auditMapping` keys one:
       * `Pintu A #680: — → dipetakan`. Without it the only record that this person's enrolment
       * runs under a number other than their staff number is the enrolment row itself, which
       * keeps no history.
       */
      ...Object.fromEntries(
        identities.map((identity) => [
          `${identity.deviceName} #${identity.deviceEmployeeNo}`,
          { before: null, after: 'dipetakan' },
        ]),
      ),
    });

    return jsonSafe({ id: staff.id, sync, identities });
  });

  app.patch('/api/staff/:id', { preHandler: requirePermission('staff.directory', 'edit') }, async (request) => {
    if (!request.user) throw unauthorized();

    const id = idParam(request.params);
    const body = parseBody(staffUpdateSchema.and(updateAssignment), request.body);

    assertMaySetSalary(request.user, body.basicSalary);
    assertMaySetPayrollStanding(request.user, body);

    const existing = await db().staff.findUnique({ where: { id } });
    if (!existing) throw notFound('Staf tidak dijumpai');
    if (body.reportsToId !== undefined && body.reportsToId !== existing.reportsToId) {
      await assertReportingLine(id, body.reportsToId);
    }

    assertLindungFitsCitizenship(
      body.lindungStatus ?? existing.lindungStatus,
      body.citizenship === undefined ? existing.citizenship : body.citizenship,
    );

    /**
     * Renaming the identifier is refused.
     *
     * `employeeNo` is the join key to every terminal and to historical raw events.
     * Changing it would orphan the mapping rows and silently detach the person
     * from their own attendance history. Create a new record instead.
     */
    if (body.employeeNo !== undefined && body.employeeNo !== existing.employeeNo) {
      throw conflict(
        'No. Staf tidak boleh ditukar selepas dicipta kerana ia menjadi kunci ke terminal dan ' +
          'sejarah kehadiran. Cipta rekod baharu jika perlu.',
      );
    }

    const staff = await db().staff.update({
      where: { id },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.icNo !== undefined ? { icNo: body.icNo } : {}),
        ...(body.gender !== undefined ? { gender: body.gender } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.departmentId !== undefined ? { departmentId: body.departmentId } : {}),
        ...(body.locationId !== undefined ? { locationId: body.locationId } : {}),
        ...(body.reportsToId !== undefined ? { reportsToId: body.reportsToId } : {}),
        ...(body.hireDate !== undefined ? { hireDate: body.hireDate } : {}),
        ...(body.basicSalary !== undefined ? { basicSalary: body.basicSalary } : {}),
        ...(body.lindungStatus !== undefined ? { lindungStatus: body.lindungStatus } : {}),
        ...(body.lindungStatusFrom !== undefined
          ? { lindungStatusFrom: body.lindungStatusFrom }
          : {}),
        ...(body.dateOfBirth !== undefined ? { dateOfBirth: body.dateOfBirth } : {}),
        ...(body.citizenship !== undefined ? { citizenship: body.citizenship } : {}),
        ...(body.maritalStatus !== undefined ? { maritalStatus: body.maritalStatus } : {}),
        ...(body.spouseWorking !== undefined ? { spouseWorking: body.spouseWorking } : {}),
        ...(body.childrenCount !== undefined ? { childrenCount: body.childrenCount } : {}),
        ...(body.epfNo !== undefined ? { epfNo: body.epfNo } : {}),
        ...(body.socsoNo !== undefined ? { socsoNo: body.socsoNo } : {}),
        ...(body.taxNo !== undefined ? { taxNo: body.taxNo } : {}),
        ...(body.bankName !== undefined ? { bankName: body.bankName } : {}),
        ...(body.bankAccount !== undefined
          ? {
              bankAccountEncrypted:
                body.bankAccount === null ? null : encryptSecret(body.bankAccount),
            }
          : {}),
        ...(body.validFrom !== undefined ? { validFrom: body.validFrom } : {}),
        ...(body.validTo !== undefined ? { validTo: body.validTo } : {}),
        ...(body.doorPin !== undefined ? { doorPinEncrypted: encryptSecret(body.doorPin) } : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    if (body.fullName !== undefined && body.fullName !== existing.fullName) {
      changes['fullName'] = { before: existing.fullName, after: staff.fullName };
    }
    if (body.active !== undefined && body.active !== existing.active) {
      changes['active'] = { before: existing.active, after: staff.active };
    }
    /*
     * Audited even though it is not an identity field. The wage prices every overtime
     * claim this person files, so a change here moves money and the trail has to name
     * who moved it.
     */
    if (body.basicSalary !== undefined) {
      const before = existing.basicSalary === null ? null : Number(existing.basicSalary);
      const after = staff.basicSalary === null ? null : Number(staff.basicSalary);
      if (before !== after) {
        changes['basicSalary'] = { before, after };
        // Agent 4: the rank and salary history keeps the change too. History only; payroll never reads it.
        await recordSalaryHistory({ staffId: staff.id, before, after, user: request.user, log: request.log });
      }
    }
    // The LINDUNG standing moves a deduction on every payslip from the month it names.
    if (body.lindungStatus !== undefined && body.lindungStatus !== existing.lindungStatus) {
      changes['lindungStatus'] = { before: existing.lindungStatus, after: staff.lindungStatus };
    }
    if (body.lindungStatusFrom !== undefined) {
      const key = (value: Date | null): string | null =>
        value === null ? null : value.toISOString().slice(0, 10);
      const before = key(existing.lindungStatusFrom);
      const after = key(staff.lindungStatusFrom);
      if (before !== after) changes['lindungStatusFrom'] = { before, after };
    }
    /*
     * The personal and statutory fields, by value. The bank account is the exception: its trail
     * shows the masked form before and after, so a change is visible and the number is not.
     */
    const plain = [
      'citizenship',
      'maritalStatus',
      'spouseWorking',
      'childrenCount',
      'epfNo',
      'socsoNo',
      'taxNo',
      'bankName',
    ] as const;
    for (const field of plain) {
      if (body[field] === undefined) continue;
      if (existing[field] !== staff[field]) {
        changes[field] = { before: existing[field], after: staff[field] };
      }
    }
    if (body.dateOfBirth !== undefined) {
      const key = (value: Date | null): string | null =>
        value === null ? null : value.toISOString().slice(0, 10);
      const before = key(existing.dateOfBirth);
      const after = key(staff.dateOfBirth);
      if (before !== after) changes['dateOfBirth'] = { before, after };
    }
    if (body.reportsToId !== undefined && body.reportsToId !== existing.reportsToId) {
      changes['reportsToId'] = { before: existing.reportsToId, after: staff.reportsToId };
    }
    if (body.bankAccount !== undefined) {
      let before: string | null = null;
      if (existing.bankAccountEncrypted !== null) {
        try {
          before = decryptSecret(existing.bankAccountEncrypted);
        } catch {
          // An undecryptable old value is still a change worth recording; its digits are unknown.
          before = '????';
        }
      }
      if (before !== body.bankAccount) {
        changes['bankAccount'] = {
          before: maskBankAccount(before),
          after: maskBankAccount(body.bankAccount),
        };
      }
    }
    if (Object.keys(changes).length > 0) {
      await writeAudit(request.user, 'update', staff.id, changes);
    }

    /**
     * Inactive means off every terminal, whichever way somebody got there.
     *
     * The directory's deactivate action removes the person from each door it served. Unticking
     * "active" in this form did not: the record turned inactive and was then re-pushed to the same
     * terminals below — so a person HR had switched off could still open every door, and nothing on
     * any screen said so. Both paths now end in the same state.
     */
    if (!staff.active) {
      const removal = existing.active ? await removeStaffFromDevices(staff) : [];
      return jsonSafe({ id: staff.id, sync: [], removal });
    }

    const currentDevices = (
      await db().deviceEnrolment.findMany({
        where: { staffId: id },
        select: { deviceId: true },
      })
    ).map((row) => row.deviceId);

    // Re-pushed so a name or validity change reaches the doors, otherwise the
    // terminal keeps showing the old name on its screen.
    const targets = body.deviceIds ?? currentDevices;
    const sync = await pushStaffToDevices(staff, targets);

    /**
     * Un-enrolment only happens when the caller actually sent an assignment.
     *
     * Treating an absent field as an empty assignment would make any unrelated
     * edit remove the person from every terminal, which is both destructive and
     * invisible until they are turned away at the door.
     */
    const removal =
      body.deviceIds === undefined
        ? []
        : await removeStaffFromDevices(
            staff,
            currentDevices.filter((deviceId) => !body.deviceIds!.includes(deviceId)),
          );

    return jsonSafe({ id: staff.id, sync, removal });
  });

  /**
   * The full bank account number, for the one person who needs to read it.
   *
   * Its own route, under the `salary` grant, and every read is written to the person's audit
   * trail with the masked number — so "who has looked at this account" has an answer, and the
   * answer does not itself contain the account.
   */
  app.get(
    '/api/staff/:id/bank-account',
    { preHandler: requirePermission('staff.directory', 'salary') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const id = idParam(request.params);
      const staff = await db().staff.findUnique({
        where: { id },
        select: { id: true, bankName: true, bankAccountEncrypted: true },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');
      if (staff.bankAccountEncrypted === null) throw notFound('Tiada nombor akaun direkodkan');

      const accountNo = decryptSecret(staff.bankAccountEncrypted);
      await writeAudit(request.user, 'view', staff.id, {
        bankAccountViewed: { before: null, after: maskBankAccount(accountNo) },
      });
      return jsonSafe({ bankName: staff.bankName, accountNo });
    },
  );

  /**
   * Deactivates a staff member.
   *
   * A soft delete by default. Hard-deleting would cascade their punches away, and
   * those are the evidence behind pay that has already been issued.
   */
  app.delete('/api/staff/:id', { preHandler: requirePermission('staff.directory', 'delete') }, async (request) => {
    if (!request.user) throw unauthorized();

    const id = idParam(request.params);
    const query = z.object({ removeFromDevices: z.stringbool().default(true) }).parse(request.query);

    const staff = await db().staff.findUnique({ where: { id } });
    if (!staff) throw notFound('Staf tidak dijumpai');

    const removal = query.removeFromDevices ? await removeStaffFromDevices(staff) : [];

    await db().staff.update({ where: { id }, data: { active: false } });

    await writeAudit(request.user, 'update', id, {
      active: { before: staff.active, after: false },
    });

    // No explanatory note in the response: the screen states the same thing in the confirm
    // dialog, from the registry, where it can be translated. Two copies of one sentence is
    // one copy too many, and the one in a route cannot be translated at all.
    return jsonSafe({ id, removal });
  });

  /** Re-reads credential counts from the terminals for one staff member. */
  app.post(
    '/api/staff/:id/refresh-credentials',
    { preHandler: requirePermission('staff.directory', 'view') },
    async (request) => {
      const id = idParam(request.params);
      const staff = await db().staff.findUnique({ where: { id }, select: { id: true } });
      if (!staff) throw notFound('Staf tidak dijumpai');
      return jsonSafe(await refreshCredentialCounts(id));
    },
  );

  /**
   * Everything the terminals reported about one person, and what became of it.
   *
   * Guarded by `attendance.rawLog` rather than `staff.directory`: this serves the untouched
   * device log, which is what settles a dispute over a computed record. Somebody granted the
   * directory so they could correct a phone number has not been granted the evidence table.
   *
   * Two queries merged, because neither alone is the whole story:
   *
   *  - Punches, which include app check-ins and manual entries that have no device event at
   *    all. A raw-events-only view would show nothing for a day somebody clocked in on their
   *    phone, which reads as an absence.
   *  - Raw events that never became a punch — an unmapped identifier, an unrecognised face,
   *    a door event. Those are the ones somebody is looking for when attendance is missing.
   *
   * The raw side is resolved through the person's per-device identifiers, not through
   * `staff.employeeNo`. That is the whole subtlety: the same person routinely carries a
   * different `employeeNo` on each terminal, so filtering by the canonical number would
   * silently drop every scan from the units where it differs.
   */
  app.get(
    '/api/staff/:id/scans',
    { preHandler: requirePermission('attendance.rawLog', 'view') },
    async (request) => {
      const id = idParam(request.params);
      const query = z
        .object({
          from: z.coerce.date().optional(),
          to: z.coerce.date().optional(),
          limit: z.coerce.number().int().min(1).max(500).default(200),
        })
        .parse(request.query);

      const staff = await db().staff.findUnique({
        where: { id },
        select: { id: true, employeeNo: true },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');

      const range = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: endOfDay(query.to) } : {}),
      };
      const hasRange = query.from !== undefined || query.to !== undefined;

      const enrolments = await db().deviceEnrolment.findMany({
        where: { staffId: id },
        select: { deviceId: true, deviceEmployeeNo: true },
      });

      const punches = await db().punch.findMany({
        where: { staffId: id, ...(hasRange ? { punchAt: range } : {}) },
        orderBy: { punchAt: 'desc' },
        take: query.limit,
        include: {
          device: { select: { id: true, name: true } },
          rawEvent: {
            select: {
              id: true,
              serialNo: true,
              major: true,
              minor: true,
              employeeNo: true,
              verifyMode: true,
              deviceDriftS: true,
              arrivedVia: true,
              pictureUrl: true,
            },
          },
        },
      });

      /**
       * Unresolved events, keyed on the exact `(deviceId, employeeNo)` pairs this person
       * holds. An empty enrolment list means there is nothing to match, and an empty `OR`
       * in Prisma matches every row rather than none — so it is skipped outright.
       */
      const orphans =
        enrolments.length === 0
          ? []
          : await db().rawEvent.findMany({
              where: {
                punch: null,
                OR: enrolments.map((row) => ({
                  deviceId: row.deviceId,
                  employeeNo: row.deviceEmployeeNo,
                })),
                ...(hasRange ? { eventTime: range } : {}),
              },
              orderBy: { eventTime: 'desc' },
              take: query.limit,
              select: {
                id: true,
                serialNo: true,
                major: true,
                minor: true,
                eventTime: true,
                employeeNo: true,
                verifyMode: true,
                deviceDriftS: true,
                arrivedVia: true,
                pictureUrl: true,
                device: { select: { id: true, name: true } },
              },
            });

      const timeline = [
        ...punches.map((punch) => ({
          at: punch.punchAt,
          source: punch.source,
          punchId: punch.id,
          method: punch.method,
          direction: punch.direction,
          suppressed: punch.suppressed,
          note: punch.note,
          deviceName: punch.device?.name ?? null,
          rawEventId: punch.rawEvent === null ? null : String(punch.rawEvent.id),
          /**
           * Null-checked on the value, not just on the row.
           *
           * `String(null)` is the string `"null"`, so a terminal whose protocol has no
           * event sequence would print `#null` on the timeline. Callback protocols have
           * no sequence at all, which makes that the normal case rather than an edge one.
           */
          serialNo:
            punch.rawEvent?.serialNo === null || punch.rawEvent?.serialNo === undefined
              ? null
              : String(punch.rawEvent.serialNo),
          deviceEmployeeNo: punch.rawEvent?.employeeNo ?? null,
          major: punch.rawEvent?.major ?? null,
          minor: punch.rawEvent?.minor ?? null,
          verifyMode: punch.rawEvent?.verifyMode ?? null,
          driftSeconds: punch.rawEvent?.deviceDriftS ?? null,
          arrivedVia: punch.rawEvent?.arrivedVia ?? null,
          hasPicture: (punch.rawEvent?.pictureUrl ?? null) !== null,
        })),
        ...orphans.map((event) => ({
          at: event.eventTime,
          source: 'terminal',
          punchId: null,
          method: null,
          direction: null,
          suppressed: false,
          note: null,
          deviceName: event.device.name,
          rawEventId: String(event.id),
          serialNo: event.serialNo === null ? null : String(event.serialNo),
          deviceEmployeeNo: event.employeeNo,
          major: event.major,
          minor: event.minor,
          verifyMode: event.verifyMode,
          driftSeconds: event.deviceDriftS,
          arrivedVia: event.arrivedVia,
          hasPicture: event.pictureUrl !== null,
        })),
      ]
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, query.limit);

      return jsonSafe({
        canonicalEmployeeNo: staff.employeeNo,
        /** The identifiers the raw side was matched on, so the screen can say so. */
        deviceEmployeeNos: [...new Set(enrolments.map((row) => row.deviceEmployeeNo))],
        limit: query.limit,
        /** True when the cap was reached, so a partial list is not read as the whole. */
        truncated: timeline.length >= query.limit,
        rows: timeline,
      });
    },
  );

  /**
   * Uploads a face picture.
   *
   * The body is raw JPEG bytes, not multipart. The browser has already cropped and
   * compressed the image to satisfy the terminal, so wrapping it adds a parsing
   * step and a dependency for no benefit.
   */
  app.post(
    '/api/staff/:id/face',
    {
      preHandler: requirePermission('staff.biometrics', 'create'),
      // Comfortably above the terminal's 200 KB ceiling, so an oversized upload is
      // rejected with a message naming the real limit instead of a bare 413.
      bodyLimit: 2 * 1024 * 1024,
    },
    async (request) => {
      if (!request.user) throw unauthorized();

      const id = idParam(request.params);
      const staff = await db().staff.findUnique({ where: { id } });
      if (!staff) throw notFound('Staf tidak dijumpai');

      const body = request.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw conflict('Badan permintaan mesti mengandungi bait JPEG');
      }

      const results = await enrolFace(staff, body);

      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'update',
          entityType: 'Staff',
          entityId: String(id),
          changes: { face: { before: null, after: 'didaftar' } },
        },
      });

      return jsonSafe({ results });
    },
  );

  app.delete(
    '/api/staff/:id/face',
    { preHandler: requirePermission('staff.biometrics', 'delete') },
    async (request) => {
      if (!request.user) throw unauthorized();

      const id = idParam(request.params);
      const staff = await db().staff.findUnique({ where: { id } });
      if (!staff) throw notFound('Staf tidak dijumpai');

      const results = await removeFace(staff);

      /*
       * Audited, as enrolling is. Removing a face can be what stops somebody scanning at all, and
       * the trail recorded who put one on and never who took it off.
       */
      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'update',
          entityType: 'Staff',
          entityId: String(id),
          changes: { face: { before: 'didaftar', after: null } },
        },
      });

      return jsonSafe({ results });
    },
  );

  /** Returns the enrolled face, read back from a terminal. */
  app.get(
    '/api/staff/:id/face',
    { preHandler: requirePermission('staff.biometrics', 'view') },
    async (request, reply) => {
      const image = await readEnrolledFace(idParam(request.params));
      if (!image) throw notFound('Tiada muka didaftar untuk staf ini');

      return reply
        .header('content-type', 'image/jpeg')
        .header('cache-control', 'private, max-age=300')
        .send(image);
    },
  );

  // ---------------------------------------------------------------------------
  // Bulk import
  // ---------------------------------------------------------------------------

  /** Downloadable template, so the expected columns are never guessed at. */
  app.get(
    '/api/staff/import/template',
    { preHandler: requirePermission('staff.import', 'template') },
    async (request, reply) => {
      if (!request.user) throw unauthorized();
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="template-staf.csv"')
        // A BOM so Excel opens the file as UTF-8 and does not mangle Malay names.
        .send(
          `\uFEFF${importTemplate({
            maySetSalary: can(request.user, 'staff.directory', 'salary'),
          })}\n`,
        );
    },
  );

  /**
   * Validates an upload and reports what would happen, writing nothing.
   *
   * Separate from the commit on purpose: with thousands of rows, a bad column
   * discovered halfway through leaves the directory partly populated.
   */
  app.post(
    '/api/staff/import/preview',
    {
      preHandler: requirePermission('staff.import', 'create'),
      // Roughly 5000 rows of the widest realistic line.
      bodyLimit: 8 * 1024 * 1024,
    },
    async (request) => {
      if (!request.user) throw unauthorized();
      const csv = typeof request.body === 'string' ? request.body : String(request.body ?? '');
      if (csv.trim().length === 0) throw conflict('Fail kosong');
      const preview = await previewImport(csv, {
        maySetSalary: can(request.user, 'staff.directory', 'salary'),
      });

      /*
       * Only what the preview table shows. The full rows carry door PINs and wages, and five
       * thousand of them were echoed back to the browser for a screen that lists names — the
       * commit re-reads the file itself, so nothing downstream needs them from here.
       */
      return jsonSafe({
        ...preview,
        valid: preview.valid.map((row) => ({
          line: row.line,
          employeeNo: row.employeeNo,
          fullName: row.fullName,
          department: row.department ?? null,
          location: row.location ?? null,
        })),
      });
    },
  );

  /** Starts the import in the background and returns a job to poll. */
  app.post(
    '/api/staff/import/commit',
    { preHandler: requirePermission('staff.import', 'create'), bodyLimit: 8 * 1024 * 1024 },
    async (request) => {
      if (!request.user) throw unauthorized();

      const body = parseBody(
        z.object({
          csv: z.string().min(1),
          deviceIds: z.array(z.number().int().positive()).default([]),
          /** Rows already in the directory are skipped, never overwritten. */
          skipExisting: z.boolean().default(true),
        }),
        request.body,
      );

      const preview = await previewImport(body.csv, {
        maySetSalary: can(request.user, 'staff.directory', 'salary'),
      });
      if (preview.problems.length > 0) {
        throw conflict(
          `Fail masih mempunyai ${preview.problems.length} ralat. Betulkan dahulu sebelum import.`,
        );
      }

      const rows = body.skipExisting
        ? preview.valid.filter((row) => !preview.existing.includes(row.employeeNo))
        : preview.valid;

      const job = startImport(rows, body.deviceIds);

      await recordActivity({
        request,
        action: 'staff.import',
        category: 'staff',
        detail: `${rows.length} baris, ${body.deviceIds.length} terminal`,
      });

      return jsonSafe(job);
    },
  );

  app.get(
    '/api/staff/import/status/:jobId',
    { preHandler: requirePermission('staff.import', 'view') },
    async (request) => {
      const params = z.object({ jobId: z.string().min(1) }).parse(request.params);
      const job = getImportJob(params.jobId);
      if (!job) throw notFound('Job import tidak dijumpai atau sudah luput');
      return jsonSafe(job);
    },
  );

  /** Retries a push that previously failed. */
  app.post(
    '/api/staff/:id/resync',
    { preHandler: requirePermission('staff.directory', 'resync') },
    async (request) => {
      const id = idParam(request.params);
      const staff = await db().staff.findUnique({ where: { id } });
      if (!staff) throw notFound('Staf tidak dijumpai');

      const enrolments = await db().deviceEnrolment.findMany({
        where: { staffId: id },
        select: { deviceId: true },
      });

      return jsonSafe({
        sync: await pushStaffToDevices(
          staff,
          enrolments.map((row) => row.deviceId),
        ),
      });
    },
  );
}

/**
 * Records what changed, from what, to what.
 *
 * Only the fields that actually moved are stored. A full before-and-after snapshot
 * buries the one field somebody is asking about, which defeats the purpose of the
 * trail.
 */
async function writeAudit(
  user: { accountId: number; fullName: string },
  action: 'create' | 'update' | 'delete' | 'view',
  staffId: number,
  changes: Record<string, { before: unknown; after: unknown }>,
): Promise<void> {
  await db().auditLog.create({
    data: {
      accountId: user.accountId,
      actorLabel: user.fullName,
      action,
      entityType: 'Staff',
      entityId: String(staffId),
      // Serialised through JSON so Date and other non-primitive values satisfy
      // Prisma's Json input type.
      changes: JSON.parse(JSON.stringify(changes)) as object,
    },
  });
}

/**
 * Refuses a wage from a caller who only holds `edit`.
 *
 * Named rather than stripped. A silently discarded field would leave somebody who
 * typed a salary, saved, and saw the form close believing the figure was recorded —
 * and the next overtime claim priced from a wage that was never stored.
 */
function assertMaySetSalary(
  user: AuthenticatedUser,
  basicSalary: number | null | undefined,
): void {
  if (basicSalary === undefined) return;
  if (can(user, 'staff.directory', 'salary')) return;
  throw forbidden(
    'Gaji bulanan memerlukan kebenaran "Gaji Bulanan" pada Direktori Staf, berasingan ' +
      'daripada Ubah.',
  );
}

/**
 * Refuses a LINDUNG standing from a caller without the `salary` action, for the same reason the
 * wage is refused: it changes what is deducted from somebody's pay.
 */
function assertMaySetPayrollStanding(
  user: AuthenticatedUser,
  body: {
    lindungStatus?: unknown;
    lindungStatusFrom?: unknown;
    maritalStatus?: unknown;
    spouseWorking?: unknown;
    childrenCount?: unknown;
    epfNo?: unknown;
    socsoNo?: unknown;
    taxNo?: unknown;
    bankName?: unknown;
    bankAccount?: unknown;
  },
): void {
  const touched = [
    body.lindungStatus,
    body.lindungStatusFrom,
    body.maritalStatus,
    body.spouseWorking,
    body.childrenCount,
    body.epfNo,
    body.socsoNo,
    body.taxNo,
    body.bankName,
    body.bankAccount,
  ].some((value) => value !== undefined);
  if (!touched) return;
  if (can(user, 'staff.directory', 'salary')) return;
  throw forbidden(
    'Status LINDUNG 24 Jam, taraf perkahwinan dan anak, nombor KWSP, PERKESO dan cukai, dan ' +
      'akaun bank memerlukan kebenaran "Gaji Bulanan" pada Direktori Staf, berasingan daripada Ubah.',
  );
}

/**
 * A foreign worker cannot be recorded as opted out of LINDUNG 24 Jam: for them the scheme is
 * mandatory (PERKESO FAQ 18). Refused here so the record says what the run will do; the run also
 * ignores such an opt-out, in case one reaches the database some other way.
 */
function assertLindungFitsCitizenship(
  lindungStatus: string | null | undefined,
  citizenship: string | null | undefined,
): void {
  if (lindungStatus === 'optedOut' && citizenship === 'foreign') {
    throw conflict(
      'Pekerja asing wajib mencarum LINDUNG 24 Jam dan tidak boleh ditanda menarik diri. ' +
        'Pilih "Menyertai" atau "Dipotong majikan lain".',
    );
  }
}

/** The stored ciphertext as a masked number, or null. A value that will not decrypt says so. */
function maskedAccount(encrypted: string | null): string | null {
  if (encrypted === null) return null;
  try {
    return maskBankAccount(decryptSecret(encrypted));
  } catch {
    return '••••';
  }
}

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Staf tidak dijumpai');
  return parsed.data.id;
}

/**
 * Inclusive upper bound for a date-only filter against a timestamp column.
 *
 * `punchAt` and `eventTime` are instants, so a bare `lte: 2026-09-30` would cut the day off
 * at midnight and lose everything after it.
 */
function endOfDay(date: Date): Date {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end;
}
