/**
 * First-run installer.
 *
 * Idempotent: safe to re-run. Creates the roles, the first administrator, a
 * default work pattern, and registers the terminal from .env.
 *
 *   npm run seed --workspace @attendance/server
 */
import { generateSync } from 'otplib';
import { randomBytes } from 'node:crypto';

import { createTotpSecret, hashPassword } from './auth/service.js';
import { encryptSecret } from './crypto.js';
import { db, disconnectDb } from './db.js';
import { checkDevice } from './devices/health.js';
import { installDefaultPattern, installLeaveTypes, installStartingData, printProgress } from './starting-data.js';

async function main(): Promise<void> {
  const prisma = db();

  printProgress();
  await installStartingData();
  await installLeaveTypes();

  const location = await prisma.location.upsert({
    where: { id: 1 },
    create: { name: 'Hospital Sibu', geofenceRadiusM: 200 },
    update: {},
  });

  const patternId = await installDefaultPattern();

  /**
   * A night shift is seeded from the start because this is a hospital and the
   * midnight-crossing case is the one most likely to be modelled wrongly.
   */
  await prisma.workPattern.upsert({
    where: { id: 2 },
    create: {
      name: 'Shift Malam 22:00-07:00',
      kind: 'shift',
      timeBlocks: {
        create: [
          {
            blockOrder: 1,
            startTime: '22:00',
            endTime: '07:00',
            endsNextDay: true,
            breakMinutes: 45,
            graceBeforeMinutes: 45,
            graceAfterMinutes: 90,
          },
        ],
      },
    },
    update: {},
  });

  // ---- First administrator -------------------------------------------------
  // Created as a staff record and an account together. Every login is bound to a
  // person in the directory, and the installer is not an exception to that.
  const superAdmin = await prisma.role.findUniqueOrThrow({ where: { name: 'Super Admin' } });
  const adminEmail = 'faizan@hospital.local';

  const existing = await prisma.userAccount.findUnique({ where: { email: adminEmail } });

  if (existing) {
    console.log(`Administrator ${adminEmail} already exists; left untouched.`);
  } else {
    const staff = await prisma.staff.upsert({
      where: { employeeNo: '1' },
      create: {
        employeeNo: '1',
        fullName: 'Mohamad Faizan Bin Abdul Rahman',
        locationId: location.id,
        workPatternId: patternId,
        active: true,
      },
      update: {},
    });

    // Generated rather than defaulted, so no installation ships with a password
    // that is already public knowledge.
    const password = randomBytes(9).toString('base64url');
    const totp = createTotpSecret(adminEmail);

    await prisma.userAccount.create({
      data: {
        staffId: staff.id,
        accountType: 'admin',
        status: 'active',
        email: adminEmail,
        passwordHash: await hashPassword(password),
        roleId: superAdmin.id,
        totpSecretEncrypted: totp.encrypted,
        totpConfirmedAt: new Date(),
      },
    });

    console.log('\n--- Administrator created -------------------------------');
    console.log(`  Email     : ${adminEmail}`);
    console.log(`  Password  : ${password}`);
    console.log(`  TOTP key  : ${totp.secret}`);
    console.log(`  Auth URI  : ${totp.otpauthUrl}`);
    console.log(`  Code now  : ${generateSync({ secret: totp.secret })}  (rotates every 30s)`);
    console.log('  Record these now - the password is not recoverable.');
    console.log('--------------------------------------------------------\n');
  }

  // ---- Terminal ------------------------------------------------------------
  // Registered from .env when present, so a fresh install lands with the real
  // terminal already probed rather than an empty device list.
  const hikHost = process.env['HIK_HOST'];
  if (hikHost && process.env['HIK_USERNAME'] && process.env['HIK_PASSWORD']) {
    const parsed = new URL(hikHost);
    const useHttps = parsed.protocol === 'https:';
    const port = parsed.port ? Number(parsed.port) : useHttps ? 443 : 80;

    const device = await prisma.device.upsert({
      where: { id: 1 },
      create: {
        name: 'Rumah Mayat',
        host: parsed.hostname,
        port,
        useHttps,
        verifyTls: process.env['HIK_VERIFY_TLS'] === 'true',
        username: process.env['HIK_USERNAME'] as string,
        passwordEncrypted: encryptSecret(process.env['HIK_PASSWORD'] as string),
        locationId: location.id,
      },
      update: {},
    });

    await prisma.deviceSyncState.upsert({
      where: { deviceId: device.id },
      create: { deviceId: device.id },
      update: {},
    });

    console.log(`Terminal registered: ${parsed.hostname}:${port}`);

    const health = await checkDevice(device);
    console.log(`  status  : ${health.status}`);
    console.log(`  drift   : ${health.clockDriftSeconds ?? '?'}s (${health.clockMode ?? '?'})`);
    console.log(`  enrolled: ${health.enrolled ?? '?'} / ${health.faceCapacity ?? '?'}`);
    for (const warning of health.warnings) console.log(`  warn    : ${warning}`);
    if (health.error) console.log(`  error   : ${health.error}`);
  }

  console.log('\nSeed complete.');
}

try {
  await main();
} finally {
  await disconnectDb();
}
