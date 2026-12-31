import { LABELS, type LabelKey } from '@attendance/shared';
import type { FastifyInstance } from 'fastify';

import { requireAuth } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { attendanceTuning } from '../attendance/tuning.js';
import { loadEnv } from '../env.js';
import { unauthorized } from '../http.js';
import { zonedDateOnly } from '../time.js';

/**
 * What currently needs somebody's attention.
 *
 * There is no notification table and this does not pretend to be an inbox. Nothing here is
 * marked as read, because nothing here is a message — each item is a live count of a
 * condition that is either true right now or is not. An unread flag would let somebody
 * dismiss an offline terminal and have the badge go quiet while the terminal stayed
 * offline, which is worse than no badge.
 *
 * Filtered by permission, so the bell never counts something the person cannot open. A
 * badge that leads to a 403 teaches people to ignore the badge.
 */

export type AlertTone = 'danger' | 'warn' | 'info';

type Vars = Record<string, string | number>;

export interface Alert {
  id: string;
  tone: AlertTone;
  /** Malay, for whatever reads the payload directly. The screen shows `titleKey` in the reader's language. */
  title: string;
  detail: string;
  titleKey: LabelKey;
  titleVars: Vars;
  detailKey: LabelKey;
  detailVars: Vars;
  count: number;
  /** Where the badge takes you. Always a screen the caller may open. */
  to: string;
}

/**
 * The title and detail of one alert, from the label registry.
 *
 * The bell showed Malay on an English screen (31 Dec 2026), because the words were written here.
 * Each is now a label: `title` and `detail` are the Malay wording filled in, exactly as before,
 * and the keys with their values go along so the screen can say it in the reader's language.
 */
function words(titleKey: LabelKey, titleVars: Vars, detailKey: LabelKey, detailVars: Vars = {}): Pick<
  Alert,
  'title' | 'detail' | 'titleKey' | 'titleVars' | 'detailKey' | 'detailVars'
> {
  const fill = (key: LabelKey, vars: Vars): string =>
    LABELS[key].replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
  return { title: fill(titleKey, titleVars), detail: fill(detailKey, detailVars), titleKey, titleVars, detailKey, detailVars };
}

export async function alertRoutes(app: FastifyInstance): Promise<void> {
  const env = loadEnv();

  app.get('/api/alerts', { preHandler: requireAuth }, async (request) => {
    if (!request.user) throw unauthorized();
    const user = request.user;

    const alerts: Alert[] = [];
    const prisma = db();

    if (can(user, 'settings.devices', 'view')) {
      const devices = await prisma.device.findMany({
        select: { name: true, status: true, clockDriftS: true, clockMode: true },
      });

      const offline = devices.filter((device) => device.status === 'offline');
      if (offline.length > 0) {
        alerts.push({
          id: 'device.offline',
          tone: 'danger',
          // Said in terms of the consequence, not the status. "Offline" is a state; losing
          // scans is what the person reading this needs to act on.
          ...words(
            offline.length === 1 ? 'shell.alert.deviceOffline.one' : 'shell.alert.deviceOffline.many',
            { count: offline.length },
            'shell.alert.deviceOffline.detail',
            { devices: offline.map((device) => device.name).join(', ') },
          ),
          count: offline.length,
          to: '/tetapan/peranti',
        });
      }

      const { driftWarnSeconds } = await attendanceTuning();
      const drifting = devices.filter(
        (device) =>
          device.clockDriftS !== null && Math.abs(device.clockDriftS) > driftWarnSeconds,
      );
      if (drifting.length > 0) {
        alerts.push({
          id: 'device.drift',
          tone: 'danger',
          /**
           * The one fault that corrupts every record while producing no error anywhere.
           * The terminal keeps working, scans keep arriving, and the timestamps are simply
           * wrong — so it is stated first and in full.
           */
          ...words(
            drifting.length === 1 ? 'shell.alert.deviceDrift.one' : 'shell.alert.deviceDrift.many',
            { count: drifting.length },
            'shell.alert.deviceDrift.detail',
            {
              devices: drifting
                .map((device) => `${device.name} (${String(device.clockDriftS)}s${device.clockMode === 'manual' ? ', manual' : ''})`)
                .join(', '),
            },
          ),
          count: drifting.length,
          to: '/tetapan/peranti',
        });
      }
    }

    if (can(user, 'attendance.exceptions', 'view')) {
      const unresolved = await prisma.attendanceException.count({ where: { resolvedAt: null } });
      if (unresolved > 0) {
        alerts.push({
          id: 'attendance.exceptions',
          tone: 'warn',
          ...words('shell.alert.exceptions.title', { count: unresolved }, 'shell.alert.exceptions.detail'),
          count: unresolved,
          to: '/kehadiran/pengecualian',
        });
      }
    }

    if (can(user, 'schedule.leave', 'view')) {
      const pending = await prisma.leaveRequest.count({ where: { status: 'pending' } });
      if (pending > 0) {
        alerts.push({
          id: 'leave.pending',
          tone: 'warn',
          ...words('shell.alert.leavePending.title', { count: pending }, 'shell.alert.leavePending.detail'),
          count: pending,
          to: '/jadual/permohonan',
        });
      }
    }

    if (can(user, 'staff.biometrics', 'view')) {
      const missing = await prisma.staff.count({
        where: { active: true, numOfFace: 0, numOfFp: 0, numOfCard: 0 },
      });
      if (missing > 0) {
        alerts.push({
          id: 'staff.biometrics',
          tone: 'info',
          ...words('shell.alert.biometrics.title', { count: missing }, 'shell.alert.biometrics.detail'),
          count: missing,
          to: '/staf/biometrik',
        });
      }
    }

    if (can(user, 'staff.directory', 'view')) {
      const limited = await prisma.leaveType.findMany({
        where: { active: true, eligibility: { not: 'all' } },
        select: { name: true },
        orderBy: { code: 'asc' },
      });
      const noGender =
        limited.length === 0 ? 0 : await prisma.staff.count({ where: { active: true, gender: null } });
      if (noGender > 0) {
        alerts.push({
          id: 'staff.genderMissing',
          tone: 'warn',
          ...words('shell.alert.genderMissing.title', { count: noGender }, 'shell.alert.genderMissing.detail', {
            types: limited.map((type) => type.name).join(', '),
          }),
          count: noGender,
          to: '/staf?jantina=tiada',
        });
      }
    }

    /*
     * Checklist tasks assigned to this person. Only theirs: somebody else's overdue task is that
     * person's alert, and a manager who wants the whole picture opens the screen.
     */
    if (can(user, 'staff.checklists', 'view')) {
      const mine = await prisma.staffChecklistTask.findMany({
        where: { assigneeAccountId: user.accountId, status: 'pending', checklist: { status: 'open' } },
        select: { dueOn: true },
      });
      if (mine.length > 0) {
        const todayKey = zonedDateOnly(new Date(), env.ORG_TIMEZONE).toISOString().slice(0, 10);
        const late = mine.filter((task) => task.dueOn !== null && task.dueOn.toISOString().slice(0, 10) < todayKey).length;
        alerts.push({
          id: 'checklist.mine',
          tone: late > 0 ? 'warn' : 'info',
          ...words(
            'shell.alert.checklist.title',
            { count: mine.length },
            late > 0 ? 'shell.alert.checklist.late' : 'shell.alert.checklist.detail',
            { late },
          ),
          count: mine.length,
          to: '/staf/mula-berhenti?saya=1',
        });
      }
    }

    /*
     * Complaints: a count and nothing else, so the bell never names a complaint, a complainant or
     * the person complained about. Only an appointed handler is counted in.
     */
    {
      const { complaintsWithoutHandler, newComplaintsFor } = await import('./complaints.js');
      const fresh = await newComplaintsFor(user);
      if (fresh > 0) {
        alerts.push({
          id: 'complaint.new',
          tone: 'warn',
          ...words('shell.alert.complaintNew.title', { count: fresh }, 'shell.alert.complaintNew.detail'),
          count: fresh,
          to: '/staf/aduan',
        });
      }
      if (can(user, 'staff.complaintSettings', 'view')) {
        const unhandled = await complaintsWithoutHandler();
        if (unhandled > 0) {
          alerts.push({
            id: 'complaint.unhandled',
            tone: 'danger',
            ...words('shell.alert.complaintUnhandled.title', { count: unhandled }, 'shell.alert.complaintUnhandled.detail'),
            count: unhandled,
            to: '/staf/aduan/tetapan',
          });
        }
      }
    }

    {
      const { certificateWarnDays, expiringCertificates } = await import('./training.js');
      if (can(user, 'hr.certificates', 'view')) {
        const expiring = await expiringCertificates();
        if (expiring > 0) {
          alerts.push({
            id: 'certificate.expiring',
            tone: 'warn',
            ...words('shell.alert.certificateExpiring.title', { count: expiring }, 'shell.alert.certificateExpiring.detail', {
              days: await certificateWarnDays(),
            }),
            count: expiring,
            to: '/hr/latihan/sijil?keadaan=expiring',
          });
        }
      }
      const mine = await expiringCertificates(user.staffId);
      if (mine > 0) {
        alerts.push({
          id: 'certificate.mine',
          tone: 'warn',
          ...words('shell.alert.certificateMine.title', { count: mine }, 'shell.alert.certificateMine.detail'),
          count: mine,
          to: '/saya/latihan',
        });
      }
    }

    // Agent 4: staff-record expiry dates (passport, permit, visa, probation, insurance). Counts only,
    // never names; certificates stay with the training alerts above.
    {
      const { expiryCounts } = await import('./staff-records/expiry.js');
      if (can(user, 'staff.records', 'view')) {
        const { expired, expiring } = await expiryCounts({ withCertificates: false, includeProbation: true });
        if (expired > 0) {
          alerts.push({
            id: 'staffRec.expired',
            tone: 'danger',
            ...words('shell.alert.recordsExpired.title', { count: expired }, 'shell.alert.recordsExpired.detail'),
            count: expired,
            to: '/staf/rekod/tarikh-tamat?keadaan=expired',
          });
        }
        if (expiring > 0) {
          alerts.push({
            id: 'staffRec.expiring',
            tone: 'warn',
            ...words('shell.alert.recordsExpiring.title', { count: expiring }, 'shell.alert.recordsExpiring.detail'),
            count: expiring,
            to: '/staf/rekod/tarikh-tamat?keadaan=expiring',
          });
        }
      }
      const mine = await expiryCounts({ staffId: user.staffId, withCertificates: false, includeProbation: false });
      if (mine.expired + mine.expiring > 0) {
        alerts.push({
          id: 'staffRec.mine',
          tone: mine.expired > 0 ? 'danger' : 'warn',
          ...words('shell.alert.recordsMine.title', { count: mine.expired + mine.expiring }, 'shell.alert.recordsMine.detail'),
          count: mine.expired + mine.expiring,
          to: '/saya/rekod',
        });
      }
    }

    // Agent 4: company assets still out with somebody who has left or is leaving. A count only.
    if (can(user, 'staff.assets', 'view')) {
      const { outstandingForLeaversCount } = await import('./staff-records/assets.js');
      const outstanding = await outstandingForLeaversCount();
      if (outstanding > 0) {
        alerts.push({
          id: 'staffRec.assetsLeavers',
          tone: 'warn',
          ...words('shell.alert.assetsLeavers.title', { count: outstanding }, 'shell.alert.assetsLeavers.detail'),
          count: outstanding,
          to: '/staf/rekod/aset?paparan=berhenti',
        });
      }
    }

    // Agent 4: announcements, memos and policies this person has still to acknowledge. In the app
    // only — nothing is emailed or pushed.
    {
      const { unacknowledgedCount } = await import('./staff-records/announcements.js');
      const unread = await unacknowledgedCount(user.staffId);
      if (unread > 0) {
        alerts.push({
          id: 'staffRec.announcements',
          tone: 'info',
          ...words('shell.alert.announcements.title', { count: unread }, 'shell.alert.announcements.detail'),
          count: unread,
          to: '/saya/pengumuman',
        });
      }
    }

    if (can(user, 'settings.backup', 'view')) {
      const { listBackups } = await import('./backup.js');
      const files = await listBackups().catch(() => []);
      const newest = files[0];
      const ageDays =
        newest === undefined
          ? null
          : Math.floor((Date.now() - new Date(newest.createdAt).getTime()) / 86_400_000);

      if (newest === undefined) {
        alerts.push({
          id: 'backup.missing',
          tone: 'danger',
          ...words('shell.alert.backupMissing.title', {}, 'shell.alert.backupMissing.detail'),
          count: 1,
          to: '/tetapan/umum',
        });
      } else if (ageDays !== null && ageDays > 7) {
        alerts.push({
          id: 'backup.stale',
          tone: 'warn',
          ...words('shell.alert.backupStale.title', { days: ageDays }, 'shell.alert.backupStale.detail'),
          count: 1,
          to: '/tetapan/umum',
        });
      }
    }

    return jsonSafe({
      alerts,
      // Counted as conditions, not as rows: five offline terminals is one thing to go and
      // deal with, and a badge reading "47" for the same fault is a badge people stop
      // reading.
      total: alerts.length,
      worst: alerts.some((alert) => alert.tone === 'danger')
        ? 'danger'
        : alerts.some((alert) => alert.tone === 'warn')
          ? 'warn'
          : alerts.length > 0
            ? 'info'
            : null,
      generatedAt: new Date().toISOString(),
    });
  });
}
