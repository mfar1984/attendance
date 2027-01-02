import { Download, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { formatDateTime } from '../lib/operations-api';
import { backupApi, type BackupPayload } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Spinner, formatBytes, useSettings } from '../pages/SettingsPage';
import { Switch } from './ChannelForm';
import { RemoveDialog } from './RemoveDialog';
import {
  COLUMNS,
  Fact,
  Field,
  HourSelect,
  IconAction,
  IconLink,
  NumberInput,
  Outcome,
  Row,
  SaveBar,
  SheetButton,
  SheetTable,
  type SheetProps,
} from './SettingsSheet';

interface Policy {
  enabled: boolean;
  hour: string;
  keepCount: string;
}

function policyFrom(data: BackupPayload): Policy {
  return {
    enabled: data.policy.enabled,
    hour: String(data.policy.hour),
    keepCount: String(data.policy.keepCount),
  };
}

/**
 * Database backup.
 *
 * The terminal is not a fallback copy of anything. Its internal log is capped and overwrites the
 * oldest records once full, so this database is the only place the attendance history exists, and
 * it is what payroll is computed from. That is why a missing or old backup is printed in red here
 * rather than left to the "i".
 *
 * What this screen does not have, and why: there is no push to FTP, SFTP or object storage. A dump
 * holds every attendance record and every password hash in the system, and shipping it to a remote
 * host unattended means storing credentials for that host and adding a new way for the 2 a.m. job
 * to fail. Until that is built properly, the honest arrangement is a scheduled local dump plus a
 * download the operator takes off the machine.
 */
export function BackupTab({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  // Only for writing the `backup.*` keys; the file list has its own endpoint.
  const { save, error: saveError, busy: savingPolicy } = useSettings();

  const [data, setData] = useState<BackupPayload | null>(null);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  /** The files alone, so a backup taken halfway through a change does not undo the change. */
  const reload = useCallback(async () => {
    try {
      const payload = await backupApi.load();
      setData(payload);
      setPolicy((current) => current ?? policyFrom(payload));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('backup.error.load'));
    }
  }, [t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function run(): Promise<void> {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const outcome = await backupApi.run();
      // Three complete sentences joined, so the pruning one can be absent without leaving a gap in
      // the middle of the other two.
      setNotice(
        [
          t('backup.run.result', {
            name: outcome.name,
            size: formatBytes(outcome.bytes),
            seconds: (outcome.durationMs / 1000).toFixed(1),
          }),
          outcome.pruned.length > 0
            ? t('backup.run.pruned', { count: outcome.pruned.length })
            : null,
          t(outcome.noteKey),
        ]
          .filter((part): part is string => part !== null)
          .join(' '),
      );
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('backup.error.run'));
    } finally {
      setRunning(false);
    }
  }

  if (data === null || policy === null) return error !== null ? <Outcome error={error} /> : <Spinner />;

  const editable = can('settings.backup', 'edit');
  const saved = policyFrom(data);
  const dirty =
    saved.enabled !== policy.enabled ||
    saved.hour !== policy.hour ||
    saved.keepCount !== policy.keepCount;
  const keepTooLow = Number(policy.keepCount) < 2;

  const newest = data.files[0];
  const staleDays =
    newest === undefined
      ? null
      : Math.floor((Date.now() - new Date(newest.createdAt).getTime()) / 86_400_000);
  const overdue = staleDays === null || staleDays > 7;
  const onlyOne = data.files.length <= 1;

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={dirty}
          busy={savingPolicy}
          invalid={keepTooLow ? t('settings.state.check') : null}
          onDiscard={() => setPolicy(saved)}
          onSave={() => {
            setNotice(null);
            void save({
              'backup.autoEnabled': policy.enabled,
              'backup.hour': Number(policy.hour),
              'backup.keepCount': Number(policy.keepCount),
            }).then(reload);
          }}
        />
      )}

      {/* No dump tool means no backup of any kind, which also explains why the button is grey. */}
      <Outcome
        error={
          saveError ?? error ?? (data.toolAvailable ? null : t('backup.tool.missing', { tool: 'mysqldump' }))
        }
        notice={notice}
      />

      <Row title="backup.auto.group" help={`${t('backup.auto.note')} ${t('backup.schedule.hint')}`}>
        <div className={COLUMNS}>
          <Field label="backup.schedule.label">
            <div className="flex h-9 items-center">
              <Switch
                checked={policy.enabled}
                onChange={(enabled) => setPolicy({ ...policy, enabled })}
                label={t('backup.schedule.switch')}
                disabled={!editable}
              />
            </div>
          </Field>
          <Field id="backup-hour" label="backup.hour.label" help={t('backup.hour.hint')}>
            <HourSelect
              id="backup-hour"
              value={policy.hour}
              onChange={(hour) => setPolicy({ ...policy, hour })}
              disabled={!policy.enabled || !editable}
            />
          </Field>
          <Field
            id="backup-keep"
            label="backup.keep.label"
            help={`${t('backup.keep.hint')} ${t('backup.policy.hint')}`}
          >
            <NumberInput
              id="backup-keep"
              value={policy.keepCount}
              onChange={(keepCount) => setPolicy({ ...policy, keepCount })}
              unit="backup.keep.unit"
              invalid={keepTooLow ? t('backup.keep.minimum') : null}
              disabled={!editable}
            />
          </Field>
        </div>
      </Row>

      <Row
        title="backup.destination.group"
        help={t('backup.destination.warning', { sameDisk: t('backup.destination.warning.sameDisk') })}
      >
        <div className={COLUMNS}>
          <Fact
            label="backup.destination.last"
            value={
              newest === undefined ? t('backup.destination.never') : formatDateTime(newest.createdAt)
            }
            state={overdue ? 'bad' : 'ok'}
            help={
              staleDays === null
                ? t('backup.empty.warning')
                : overdue
                  ? t('backup.stale.warning', { days: staleDays })
                  : undefined
            }
          />
          <Fact label="backup.destination.spaceUsed" value={formatBytes(data.totalBytes)} />
          <Fact label="backup.destination.directory" value={data.directory} />
        </div>
      </Row>

      <Row
        title="backup.files.count"
        vars={{ count: data.files.length }}
        help={t('backup.files.subtitle')}
        {...(can('settings.backup', 'create')
          ? {
              action: (
                <SheetButton
                  busy={running}
                  onClick={() => void run()}
                  disabled={!data.toolAvailable}
                  {...(data.toolAvailable ? {} : { title: t('backup.run.unavailable') })}
                >
                  <T k={running ? 'backup.run.busy' : 'backup.run.action'} />
                </SheetButton>
              ),
            }
          : {})}
      >
        {data.files.length === 0 ? (
          <p className="text-[13px] leading-6 text-slate-500">
            <T k="backup.files.empty" />
          </p>
        ) : (
          <SheetTable
            columns={[
              { label: 'backup.column.file' },
              { label: 'backup.column.size', className: 'w-28' },
              { label: 'panel.column.created', className: 'w-48' },
              { label: 'panel.column.actions', className: 'w-20 text-right' },
            ]}
          >
            {data.files.map((file, index) => (
              <tr key={file.name}>
                <td className="whitespace-nowrap">
                  {file.name}
                  {index === 0 && (
                    <span className="ml-2 text-slate-500">
                      <T k="backup.row.newest" />
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">{formatBytes(file.bytes)}</td>
                <td className="whitespace-nowrap tabular-nums">{formatDateTime(file.createdAt)}</td>
                <td>
                  <span className="flex justify-end">
                    {can('settings.backup', 'download') && (
                      // A plain link: the browser handles the download and the filename from
                      // content-disposition, which a fetch would have to redo for a file that
                      // should never sit in a tab's memory.
                      <IconLink
                        href={backupApi.downloadUrl(file.name)}
                        label={t('backup.row.download', { name: file.name })}
                      >
                        <Download className="size-4" aria-hidden />
                      </IconLink>
                    )}
                    {can('settings.backup', 'delete') && (
                      <IconAction
                        danger
                        label={
                          onlyOne
                            ? t('backup.row.onlyCopy')
                            : t('backup.row.remove', { name: file.name })
                        }
                        disabled={onlyOne}
                        onClick={() => setRemoving(file.name)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconAction>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </SheetTable>
        )}
      </Row>

      {/*
        Restore is shown as a command rather than a button. It overwrites every attendance record in
        one action, and the right moment to run it is with the server stopped, which a web request
        cannot arrange for itself. Its warning is printed: it is the one thing here with no way back.
      */}
      <Row
        title="backup.restore.title"
        help={`${t('backup.restore.subtitle')} ${t('backup.restore.lead')}`}
      >
        <p className="text-[13px] leading-6 text-rose-700">
          <T k={data.restoreWarningKey} />
        </p>
        <pre className="mt-2 overflow-x-auto rounded-[1px] border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-800">
          <code>{data.restoreHint}</code>
        </pre>
      </Row>

      {removing !== null && (
        <RemoveDialog
          title={<T k="backup.remove.title" />}
          titleText={t('backup.remove.title')}
          description={
            <T
              k="backup.remove.body"
              vars={{ name: <span className="font-mono text-xs">{removing}</span> }}
            />
          }
          onConfirm={async () => {
            await backupApi.remove(removing);
            setRemoving(null);
            setError(null);
            setNotice(t('backup.notice.removed', { name: removing }));
            await reload();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
