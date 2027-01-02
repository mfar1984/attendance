import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { attendanceApi, daysAgoIso, formatDateTime, todayIso } from '../lib/operations-api';
import {
  asText,
  logsApi,
  maintenanceApi,
  retentionApi,
  type ActivityLogRow,
  type RetentionPreview,
  type SettingsPayload,
  type SystemHealth,
} from '../lib/settings-api';
import { T, useLabels, type LabelVars } from '../lib/translation';
import { Spinner, formatBytes, useSettings } from '../pages/SettingsPage';
import { Switch } from './ChannelForm';
import { Dialog, DialogFooter } from './Dialog';
import { PanelNote } from './RecordPanel';
import {
  COLUMNS,
  FIELD,
  Fact,
  Field,
  HourSelect,
  NumberInput,
  Outcome,
  Row,
  SaveBar,
  SheetButton,
  SheetTable,
  type SheetProps,
} from './SettingsSheet';

interface Form {
  'maintenance.enabled': boolean;
  'maintenance.message': string;
  'maintenance.allowIps': string;
  'logging.level': string;
  'logging.retentionDays': string;
  'retention.rawEventMonths': string;
  'retention.pictureMonths': string;
  'retention.autoPurgeEnabled': boolean;
  'retention.purgeHour': string;
}

const NUMBERS: ReadonlySet<string> = new Set([
  'logging.retentionDays',
  'retention.rawEventMonths',
  'retention.pictureMonths',
  'retention.purgeHour',
]);

function formFrom({ values }: SettingsPayload): Form {
  return {
    'maintenance.enabled': values['maintenance.enabled'] === true,
    'maintenance.message': asText(values['maintenance.message']),
    'maintenance.allowIps': asText(values['maintenance.allowIps']),
    'logging.level': asText(values['logging.level'], 'info'),
    'logging.retentionDays': asText(values['logging.retentionDays'], '90'),
    'retention.rawEventMonths': asText(values['retention.rawEventMonths'], '24'),
    'retention.pictureMonths': asText(values['retention.pictureMonths'], '6'),
    'retention.autoPurgeEnabled': values['retention.autoPurgeEnabled'] === true,
    'retention.purgeHour': asText(values['retention.purgeHour'], '3'),
  };
}

/** What a button that does one thing has to say about how it went. */
interface Result {
  error?: string;
  notice?: string;
}

/**
 * Maintenance, logging, retention, cache and health.
 *
 * Everything that is stored is one form with one Save beside the page title. Everything that acts
 * at once — purge, trim, clear, recompute — is a button in its own row, and answers in that row.
 */
export function MaintenanceTab({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const { data, error, busy, save } = useSettings();
  const [form, setForm] = useState<Form | null>(null);
  const [preview, setPreview] = useState<RetentionPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (data) setForm(formFrom(data));
  }, [data]);

  const reloadPreview = useCallback(async () => {
    try {
      setPreview(await retentionApi.preview());
      setPreviewError(null);
    } catch (cause) {
      setPreviewError(
        cause instanceof Error ? cause.message : t('maintenance.retention.error.load'),
      );
    }
  }, [t]);

  useEffect(() => {
    void reloadPreview();
  }, [reloadPreview]);

  if (!data || form === null) return error !== null ? <Outcome error={error} /> : <Spinner />;

  const editable = can('settings.maintenance', 'edit');
  const saved = formFrom(data);
  const changed = (Object.keys(saved) as Array<keyof Form>).filter((key) => saved[key] !== form[key]);
  const change = (patch: Partial<Form>): void => setForm({ ...form, ...patch });

  const minimumMonths = preview?.minimumRawEventMonths ?? 1;
  const logDaysLow = Number(form['logging.retentionDays']) < 7;
  const monthsLow = Number(form['retention.rawEventMonths']) < minimumMonths;
  const picturesLow = Number(form['retention.pictureMonths']) < 1;
  const turningOn = form['maintenance.enabled'] && !saved['maintenance.enabled'];

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={changed.length > 0}
          busy={busy}
          invalid={logDaysLow || monthsLow || picturesLow ? t('settings.state.check') : null}
          onDiscard={() => setForm(saved)}
          onSave={() => {
            const values: Record<string, string | number | boolean> = {};
            for (const key of changed) {
              const value = form[key];
              values[key] =
                typeof value === 'boolean' ? value : NUMBERS.has(key) ? Number(value) : value.trim();
            }
            void save(values).then(reloadPreview);
          }}
        />
      )}

      <Outcome error={error} />

      <Row
        title="maintenance.mode.group"
        help={`${t('maintenance.mode.subtitle')} ${t('maintenance.mode.ingestNote', {
          never: t('maintenance.mode.ingestNote.never'),
        })}`}
      >
        <div className={COLUMNS}>
          <Field label="maintenance.mode.enable" help={t('maintenance.mode.enable.hint')}>
            <div className="flex h-9 items-center">
              <Switch
                checked={form['maintenance.enabled']}
                onChange={(value) => change({ 'maintenance.enabled': value })}
                label={t('maintenance.mode.enable.switch')}
                disabled={!editable}
              />
            </div>
          </Field>
          <Field
            id="allow-ips"
            label="maintenance.mode.allowIps"
            help={[
              t('maintenance.mode.allowIps.hint'),
              t('maintenance.mode.lockoutWarning'),
              t('maintenance.mode.allowIps.loopback', { ipv4: '127.0.0.1', ipv6: '::1' }),
            ].join(' ')}
            span={2}
          >
            <input
              id="allow-ips"
              value={form['maintenance.allowIps']}
              onChange={(event) => change({ 'maintenance.allowIps': event.target.value })}
              disabled={!editable}
              placeholder="127.0.0.1, 192.168.1.*"
              className={FIELD}
            />
          </Field>
          <Field
            id="maintenance-message"
            label="maintenance.mode.message"
            help={t('maintenance.mode.message.hint')}
            span={3}
          >
            <input
              id="maintenance-message"
              value={form['maintenance.message']}
              onChange={(event) => change({ 'maintenance.message': event.target.value })}
              disabled={!editable}
              placeholder={t('maintenance.mode.message.placeholder')}
              className={FIELD}
            />
          </Field>
        </div>
        {/* Printed, not behind the "i": pressing Save with this on stops everybody else working. */}
        {(turningOn || saved['maintenance.enabled']) && (
          <p role="status" className="mt-3 text-[13px] font-medium text-rose-700">
            <T k={turningOn ? 'maintenance.save.hint' : 'maintenance.state.under'} />
          </p>
        )}
      </Row>

      <Row
        title="maintenance.log.group"
        help={`${t('maintenance.log.subtitle')} ${t('maintenance.log.auditNote', {
          emphasis: t('maintenance.log.auditNote.emphasis'),
        })}`}
      >
        <LogSettings form={form} change={change} editable={editable} daysLow={logDaysLow} />
      </Row>

      <Row title="maintenance.retention.title" help={t('maintenance.retention.subtitle')}>
        <div className={COLUMNS}>
          <Field
            id="raw-months"
            label="maintenance.retention.raw"
            help={t('maintenance.retention.raw.hint')}
          >
            <NumberInput
              id="raw-months"
              value={form['retention.rawEventMonths']}
              onChange={(value) => change({ 'retention.rawEventMonths': value })}
              unit="maintenance.retention.months"
              invalid={
                monthsLow ? t('maintenance.retention.raw.floor', { months: minimumMonths }) : null
              }
              disabled={!editable}
            />
          </Field>
          <Field
            id="picture-months"
            label="maintenance.retention.pictures"
            help={t('maintenance.retention.pictures.hint')}
          >
            <NumberInput
              id="picture-months"
              value={form['retention.pictureMonths']}
              onChange={(value) => change({ 'retention.pictureMonths': value })}
              unit="maintenance.retention.months"
              invalid={
                picturesLow ? t('maintenance.retention.pictures.minimum') : null
              }
              disabled={!editable}
            />
          </Field>
          {/*
            Opt-in. A system that begins deleting payroll evidence because a default value said
            twenty-four months is a system nobody should trust with the evidence.
          */}
          <Field
            label="maintenance.retention.auto"
            help={`${t('maintenance.retention.auto.hint')} ${t('maintenance.retention.hour.hint')}`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex h-9 items-center">
                <Switch
                  checked={form['retention.autoPurgeEnabled']}
                  onChange={(value) => change({ 'retention.autoPurgeEnabled': value })}
                  label={t('maintenance.retention.auto.switch')}
                  disabled={!editable}
                />
              </div>
              {form['retention.autoPurgeEnabled'] && (
                <div className="flex items-center gap-2">
                  <label htmlFor="purge-hour" className="whitespace-nowrap text-[13px] text-slate-500">
                    <T k="maintenance.retention.hour" />
                  </label>
                  <HourSelect
                    id="purge-hour"
                    value={form['retention.purgeHour']}
                    onChange={(value) => change({ 'retention.purgeHour': value })}
                    disabled={!editable}
                  />
                </div>
              )}
            </div>
          </Field>
        </div>
      </Row>

      <PurgeRow preview={preview} error={previewError} reload={reloadPreview} />
      <RecomputeRow />
      <CacheRow />
      <HealthRow />
      <RecentLogs />
    </>
  );
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------

function LogSettings({
  form,
  change,
  editable,
  daysLow,
}: {
  form: Form;
  change: (patch: Partial<Form>) => void;
  editable: boolean;
  daysLow: boolean;
}): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>({});

  async function trim(): Promise<void> {
    setBusy(true);
    setResult({});
    try {
      const outcome = await maintenanceApi.trimLogs();
      setResult({
        notice: [
          t('maintenance.retention.trim.result', {
            count: outcome.deleted.toLocaleString('ms-MY'),
            cutoff: formatDateTime(outcome.cutoff),
          }),
          t(outcome.noteKey),
        ].join(' '),
      });
    } catch (cause) {
      setResult({
        error: cause instanceof Error ? cause.message : t('maintenance.retention.error.trim'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className={COLUMNS}>
        {/* The list stops at WARN: a control that can discard the record of a purge is not a
            verbosity control. */}
        <Field
          id="log-level"
          label="maintenance.log.level"
          help={`${t('maintenance.log.level.hint')} ${t('maintenance.log.floorNote', {
            warn: t('logLevel.warn'),
            error: t('logLevel.error'),
          })}`}
        >
          <select
            id="log-level"
            value={form['logging.level']}
            onChange={(event) => change({ 'logging.level': event.target.value })}
            disabled={!editable}
            className={FIELD}
          >
            <option value="debug">{t('maintenance.log.level.debug')}</option>
            <option value="info">{t('maintenance.log.level.info')}</option>
            <option value="warn">{t('maintenance.log.level.warn')}</option>
          </select>
        </Field>
        <Field
          id="log-days"
          label="maintenance.log.retention"
          help={t('maintenance.log.retention.hint')}
        >
          <NumberInput
            id="log-days"
            value={form['logging.retentionDays']}
            onChange={(value) => change({ 'logging.retentionDays': value })}
            unit="maintenance.log.retention.unit"
            invalid={daysLow ? t('maintenance.log.retention.minimum') : null}
            disabled={!editable}
          />
        </Field>
        {can('settings.maintenance', 'purge') && (
          <Field label="maintenance.health.logs" help={t('maintenance.retention.trim.hint')}>
            <SheetButton busy={busy} onClick={() => void trim()}>
              <T k="maintenance.retention.trim" />
            </SheetButton>
          </Field>
        )}
      </div>
      <Outcome {...result} flush />
    </>
  );
}

// ---------------------------------------------------------------------------
// Purge
// ---------------------------------------------------------------------------

/**
 * What the saved policy would remove, and the button that removes it.
 *
 * The figures are printed beside the button. "Older than 24 months" is an abstraction until it
 * reads as 180,000 rows.
 */
function PurgeRow({
  preview,
  error,
  reload,
}: {
  preview: RetentionPreview | null;
  error: string | null;
  reload: () => Promise<void>;
}): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<Result>({});

  async function run(): Promise<void> {
    setConfirming(false);
    setRunning(true);
    setResult({});
    try {
      const outcome = await retentionApi.run();
      // The "ran out of time" clause is a sentence of its own, so it can be absent.
      setResult({
        notice: [
          t('maintenance.retention.purge.result', {
            scans: outcome.rawEventsDeleted.toLocaleString('ms-MY'),
            pictures: outcome.picturesCleared.toLocaleString('ms-MY'),
            links: outcome.exceptionLinksCleared.toLocaleString('ms-MY'),
            seconds: (outcome.durationMs / 1000).toFixed(1),
          }),
          outcome.noteKey === undefined ? null : t(outcome.noteKey),
        ]
          .filter((part): part is string => part !== null)
          .join(' '),
      });
      await reload();
    } catch (cause) {
      setResult({
        error: cause instanceof Error ? cause.message : t('maintenance.retention.error.purge'),
      });
    } finally {
      setRunning(false);
    }
  }

  const number = new Intl.NumberFormat('ms-MY');
  const due = preview !== null && (preview.rawEventsDue > 0 || preview.picturesDue > 0);

  return (
    <Row
      title="maintenance.retention.preview.group"
      help={`${t('maintenance.retention.preview.subtitle')} ${t('maintenance.retention.auditNote')}`}
      {...(due && can('settings.maintenance', 'purge')
        ? {
            action: (
              <SheetButton tone="danger" busy={running} onClick={() => setConfirming(true)}>
                <T k={running ? 'maintenance.retention.purge.busy' : 'maintenance.retention.purge'} />
              </SheetButton>
            ),
          }
        : {})}
    >
      {preview === null ? (
        error === null && <Spinner />
      ) : (
        <>
          <div className={COLUMNS}>
            <Fact
              label="maintenance.retention.preview.total"
              value={number.format(preview.totalRawEvents)}
            />
            <Fact
              label="maintenance.retention.preview.oldest"
              value={preview.oldestEventAt === null ? '—' : formatDateTime(preview.oldestEventAt)}
            />
            <Fact
              label="maintenance.retention.preview.cutoff"
              value={formatDateTime(preview.rawCutoff)}
            />
            <Fact
              label="maintenance.retention.preview.lastPurge"
              value={
                preview.policy.lastPurgeAt === null
                  ? t('maintenance.retention.preview.never')
                  : formatDateTime(preview.policy.lastPurgeAt)
              }
            />
          </div>
          <p className={cn('mt-3 text-[13px]', due ? 'text-rose-700' : 'text-slate-500')}>
            {due ? (
              <T
                k="maintenance.retention.due"
                vars={{
                  scans: t('maintenance.retention.due.scans', {
                    count: number.format(preview.rawEventsDue),
                  }),
                  pictures: number.format(preview.picturesDue),
                  // The space is added here: the seed trims stored translations.
                  punches:
                    preview.punchesAffected > 0
                      ? ` ${t('maintenance.retention.due.punches', {
                          count: number.format(preview.punchesAffected),
                        }).trim()}`
                      : '',
                }}
              />
            ) : (
              <T k="maintenance.retention.nothingDue" />
            )}
          </p>
        </>
      )}
      <Outcome error={result.error ?? error} notice={result.notice ?? null} flush />

      {confirming && preview !== null && (
        <Dialog
          title={<T k="maintenance.retention.confirm.title" />}
          titleText={t('maintenance.retention.confirm.title')}
          onClose={() => setConfirming(false)}
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              <T
                k="maintenance.retention.confirm.body"
                vars={{
                  count: number.format(preview.rawEventsDue),
                  cutoff: <strong>{formatDateTime(preview.rawCutoff)}</strong>,
                }}
              />
            </p>
            <PanelNote tone="danger">
              <T k="maintenance.retention.confirm.note" />
            </PanelNote>
            <DialogFooter
              onClose={() => setConfirming(false)}
              onSubmit={() => void run()}
              submitLabel={<T k="maintenance.retention.confirm.submit" />}
            />
          </div>
        </Dialog>
      )}
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Recompute
// ---------------------------------------------------------------------------

function RecomputeRow(): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result>({});

  async function recompute(): Promise<void> {
    setRunning(true);
    setResult({});
    try {
      const outcome = await attendanceApi.recompute(from, to);
      setResult({
        notice: t('maintenance.recompute.result', {
          records: outcome.recordsWritten,
          staff: outcome.staffProcessed,
          exceptions: outcome.exceptionsRaised,
        }),
      });
    } catch (cause) {
      setResult({ error: cause instanceof Error ? cause.message : t('maintenance.recompute.error') });
    } finally {
      setRunning(false);
    }
  }

  if (!can('settings.maintenance', 'recompute')) return null;

  return (
    <Row
      title="maintenance.recompute.title"
      help={[
        t('maintenance.recompute.subtitle'),
        t('maintenance.recompute.note'),
        t('maintenance.recompute.futureNote'),
      ].join(' ')}
    >
      <div className={cn(COLUMNS, 'items-end')}>
        <Field id="recompute-from" label="filter.from">
          <input
            id="recompute-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className={FIELD}
          />
        </Field>
        <Field id="recompute-to" label="filter.to">
          <input
            id="recompute-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className={FIELD}
          />
        </Field>
        <div>
          <SheetButton busy={running} onClick={() => void recompute()}>
            <T k="maintenance.recompute.action" />
          </SheetButton>
        </div>
      </div>
      <Outcome {...result} flush />
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

type CacheScope = 'config' | 'devices' | 'all';

const CACHES: ReadonlyArray<{ scope: CacheScope; label: LabelKey; detail: LabelKey }> = [
  {
    scope: 'config',
    label: 'maintenance.cache.config',
    detail: 'maintenance.cache.config.detail',
  },
  {
    scope: 'devices',
    label: 'maintenance.cache.devices',
    detail: 'maintenance.cache.devices.detail',
  },
  { scope: 'all', label: 'maintenance.cache.all', detail: 'maintenance.cache.all.detail' },
];

function CacheRow(): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [busy, setBusy] = useState<CacheScope | null>(null);
  const [result, setResult] = useState<Result>({});

  async function clear(scope: CacheScope): Promise<void> {
    setBusy(scope);
    setResult({});
    try {
      const outcome = await maintenanceApi.clearCache(scope);
      setResult({
        notice: [
          t('maintenance.cache.result', {
            items: outcome.cleared.map((key) => t(key)).join(', '),
          }),
          t(outcome.noteKey),
        ].join(' '),
      });
    } catch (cause) {
      setResult({ error: cause instanceof Error ? cause.message : t('maintenance.cache.error') });
    } finally {
      setBusy(null);
    }
  }

  if (!can('settings.maintenance', 'clearCache')) return null;

  return (
    <Row
      title="maintenance.cache.title"
      help={`${t('maintenance.cache.subtitle')} ${t('maintenance.cache.leftAlone')}`}
    >
      <div className={COLUMNS}>
        {CACHES.map(({ scope, label, detail }) => (
          <Field key={scope} label={label} help={t(detail)}>
            <SheetButton
              busy={busy === scope}
              disabled={busy !== null}
              onClick={() => void clear(scope)}
              aria-label={`${t('maintenance.cache.action')}: ${t(label)}`}
            >
              <T k="maintenance.cache.action" />
            </SheetButton>
          </Field>
        ))}
      </div>
      <Outcome {...result} flush />
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

/**
 * What the system believes about itself.
 *
 * Each line is measured rather than read from configuration: the database with a query, the
 * storage directory with a real write, the backup from the file's own timestamp. A health panel
 * that reports what the settings say stays green through an outage.
 */
function HealthRow(): ReactNode {
  const { t } = useLabels();
  const [data, setData] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await maintenanceApi.health());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('maintenance.health.error'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <Row
      title="maintenance.health.title"
      help={t('maintenance.health.subtitle')}
      refresh={{ busy: loading, run: () => void reload() }}
    >
      {data === null ? (
        error === null && <Spinner />
      ) : (
        <div className={COLUMNS}>
          <Fact
            label="maintenance.health.database"
            value={
              data.database.ok
                ? t('maintenance.health.database.ok', { latency: data.database.latencyMs ?? 0 })
                : t('maintenance.health.database.fail')
            }
            detail={data.database.ok ? undefined : data.database.detail}
            state={data.database.ok ? 'ok' : 'bad'}
          />
          <Fact
            label="maintenance.health.storage"
            value={t(
              data.storage.ok
                ? 'maintenance.health.storage.ok'
                : 'maintenance.health.storage.fail',
            )}
            detail={data.storage.ok ? undefined : data.storage.detail}
            state={data.storage.ok ? 'ok' : 'bad'}
          />
          <Fact
            label="maintenance.health.mode"
            value={t(data.maintenanceMode.active ? 'maintenance.mode.on' : 'maintenance.mode.off')}
            state={data.maintenanceMode.active ? 'bad' : 'ok'}
          />
          <Fact
            label="maintenance.health.backup"
            help={t(
              data.backup.scheduled
                ? 'maintenance.health.backup.scheduled'
                : 'maintenance.health.backup.unscheduled',
            )}
            value={
              data.backup.lastAt === null
                ? t('maintenance.retention.preview.never')
                : t('maintenance.health.backup.value', {
                    count: data.backup.count,
                    days: data.backup.staleDays ?? 0,
                  })
            }
            // A schedule switched on is not evidence it ran, so the age is what decides.
            state={data.backup.lastAt !== null && (data.backup.staleDays ?? 99) <= 7 ? 'ok' : 'bad'}
          />
          <Fact
            label="maintenance.health.email"
            value={t('maintenance.health.email.value', { count: data.email.activeProfiles })}
            state={data.email.activeProfiles > 0 ? 'ok' : 'bad'}
          />
          <Fact
            label="maintenance.health.logs"
            help={t('maintenance.health.logs.detail', {
              audit: data.logs.auditRows.toLocaleString('ms-MY'),
              days: data.logs.retentionDays,
            })}
            value={t('maintenance.health.logs.value', {
              count: data.logs.activityRows.toLocaleString('ms-MY'),
            })}
            state="ok"
          />
          <Fact
            label="maintenance.health.memory"
            help={t('maintenance.health.memory.detail', {
              rss: formatBytes(data.process.rssBytes),
              version: data.process.nodeVersion,
            })}
            value={t('maintenance.health.memory.value', {
              used: formatBytes(data.process.heapUsedBytes),
              total: formatBytes(data.process.heapTotalBytes),
            })}
            state="ok"
          />
          <Fact
            label="maintenance.health.uptime"
            value={formatUptime(data.process.uptimeSeconds, t)}
            state="ok"
          />
          {data.branding.orphanedFiles > 0 && (
            <Fact
              label="maintenance.health.orphans"
              help={t('maintenance.health.orphans.detail')}
              value={String(data.branding.orphanedFiles)}
              state="bad"
            />
          )}
        </div>
      )}
      <Outcome error={error} flush />
    </Row>
  );
}

// ---------------------------------------------------------------------------
// Recent logs
// ---------------------------------------------------------------------------

/** The last few entries, so this tab can be judged without leaving it. */
function RecentLogs(): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [rows, setRows] = useState<ActivityLogRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const allowed = can('settings.logs.activity', 'view');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await logsApi.activity({ page: 1, pageSize: 25 });
      setRows(page.rows);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allowed) void reload();
  }, [allowed, reload]);

  if (!allowed) return null;

  return (
    <Row
      title="maintenance.recentLogs.title"
      help={t('maintenance.recentLogs.subtitle')}
      refresh={{ busy: loading, run: () => void reload() }}
    >
      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <p className="text-[13px] leading-6 text-slate-500">
          <T k="maintenance.recentLogs.empty" />
        </p>
      ) : (
        // Focusable so the keyboard can scroll it.
        <div tabIndex={0} className="max-h-80 overflow-y-auto pr-2">
          <SheetTable
            columns={[
              { label: 'logs.activity.column.time', className: 'w-40' },
              { label: 'logs.activity.column.level', className: 'w-20' },
              { label: 'logs.activity.column.message' },
              { label: 'logs.activity.column.actor', className: 'w-44' },
            ]}
          >
            {rows.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="whitespace-nowrap text-slate-500 tabular-nums">
                  {formatDateTime(row.createdAt)}
                </td>
                <td
                  className={cn(
                    'uppercase',
                    row.level === 'error' || row.level === 'warn'
                      ? 'font-medium text-rose-700'
                      : 'text-slate-500',
                  )}
                >
                  {row.level}
                </td>
                <td className="min-w-60">
                  <span className="break-all">{row.action}</span>
                  {row.detail !== null && (
                    <span className="block break-words text-slate-500">{row.detail}</span>
                  )}
                </td>
                <td className="whitespace-nowrap">{row.actorLabel}</td>
              </tr>
            ))}
          </SheetTable>
        </div>
      )}
    </Row>
  );
}

/**
 * Uptime in the largest two units that apply.
 *
 * Takes `t` rather than calling the hook: it is a plain function, and the unit letters are
 * words in their own right — a language that abbreviates days differently needs them
 * through the registry like anything else.
 */
function formatUptime(seconds: number, t: (key: LabelKey, vars?: LabelVars) => string): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return t('maintenance.uptime.days', { days, hours });
  if (hours > 0) return t('maintenance.uptime.hours', { hours, minutes });
  return t('maintenance.uptime.minutes', { minutes });
}
