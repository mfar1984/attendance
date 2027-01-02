import { Ban, ChevronDown, CircleCheck, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime } from '../lib/operations-api';
import { appClientsApi, type AppClientRow } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import { RevealSecret } from './RevealSecret';
import {
  COLUMNS,
  EmptyList,
  FIELD,
  Fact,
  Field,
  IconAction,
  Outcome,
  SheetActions,
  SheetButton,
  SheetTable,
  StateFilter,
  StateText,
  Toolbar,
  type SheetProps,
} from './SettingsSheet';

const APPS_SCREEN = 'settings.users.apps';

/** Platform names are proper nouns, shown as the create form offers them. */
const PLATFORM_NAMES: Record<AppClientRow['platform'], string> = {
  android: 'Android',
  ios: 'iOS',
  web: 'Web',
};

/**
 * The builds of the phone app that may sign in.
 *
 * `/api/app/token` needs an active client's Client ID, enforces its platform and minimum version,
 * and a suspended client stops sign-in and token refresh from that build. The secret is not
 * checked by the phone app.
 */
export function AppClientsTab({
  actions,
  onChanged,
}: SheetProps & { onChanged: () => void }): ReactNode {
  const [rows, setRows] = useState<AppClientRow[] | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AppClientRow | null>(null);
  const [suspending, setSuspending] = useState<AppClientRow | null>(null);
  const [rotating, setRotating] = useState<AppClientRow | null>(null);
  const [removing, setRemoving] = useState<AppClientRow | null>(null);
  const [revealed, setRevealed] = useState<{
    clientId: string;
    secret: string;
    note: string;
  } | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await appClientsApi.list());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.apps.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(() => {
    void load();
    onChanged();
  }, [load, onChanged]);

  /** Reactivation only. Suspending goes through its confirmation. */
  async function reactivate(row: AppClientRow): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await appClientsApi.update(row.id, { status: 'active' });
      setNotice(t('users.apps.reactivated', { name: row.name }));
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.status'));
    }
  }

  const all = rows ?? [];
  const needle = search.trim().toLowerCase();
  const searched = all.filter(
    (row) =>
      needle.length === 0 ||
      row.name.toLowerCase().includes(needle) ||
      row.clientId.toLowerCase().includes(needle),
  );
  const filtered =
    statusFilter === undefined ? searched : searched.filter((row) => row.status === statusFilter);

  // Counted over the search but not over the chip, so choosing one does not zero the other.
  const counts = {
    active: searched.filter((row) => row.status === 'active').length,
    suspended: searched.filter((row) => row.status === 'suspended').length,
  };

  return (
    <>
      {can(APPS_SCREEN, 'create') && (
        <SheetActions slot={actions}>
          <SheetButton tone="primary" onClick={() => setCreating(true)}>
            <T k="users.apps.action.add" />
          </SheetButton>
        </SheetActions>
      )}

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('users.apps.search')}
        refreshing={loading}
        onRefresh={refresh}
      >
        <StateFilter
          active={statusFilter}
          onChange={setStatusFilter}
          options={[
            {
              id: 'active',
              state: 'ok',
              label: <T k="app.status.active" />,
              count: counts.active,
            },
            {
              id: 'suspended',
              state: 'off',
              label: <T k="userStatus.suspended" />,
              count: counts.suspended,
            },
          ]}
        />
        <InfoTip
          label={t('users.tab.apps')}
          text={`${t('users.apps.subtitle')} ${t('users.apps.clientNote')}`}
        />
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          <EmptyList loading={loading}>
            <T k="users.apps.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'users.apps.column.name' },
              { label: 'users.apps.column.platform', className: 'w-32' },
              { label: 'users.apps.column.minVersion', className: 'w-36' },
              { label: 'panel.column.created', className: 'w-32' },
              { label: 'panel.column.status', className: 'w-32' },
              { label: 'panel.column.actions', className: 'w-44 text-right' },
            ]}
          >
            {filtered.map((row) => {
              const suspended = row.status === 'suspended';
              const expanded = open === row.id;
              return (
                <Fragment key={row.id}>
                  <tr className={cn('align-top', suspended && 'text-slate-500')}>
                    <td className="min-w-48">
                      <span className="block text-sm font-medium">{row.name}</span>
                      <span className="block break-all text-slate-500">{row.clientId}</span>
                    </td>
                    <td>{PLATFORM_NAMES[row.platform] ?? row.platform}</td>
                    <td className="tabular-nums">{row.minVersion ?? t('users.apps.noLimit')}</td>
                    <td className="whitespace-nowrap tabular-nums">{formatDate(row.createdAt)}</td>
                    <td>
                      <StateText state={suspended ? 'off' : 'ok'}>
                        <T k={suspended ? 'userStatus.suspended' : 'app.status.active'} />
                      </StateText>
                    </td>
                    <td>
                      <span className="flex justify-end">
                        {can(APPS_SCREEN, 'edit') && (
                          <IconAction
                            label={t('users.apps.action.edit')}
                            onClick={() => setEditing(row)}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {can(APPS_SCREEN, 'rotate') && (
                          <IconAction
                            label={t('users.apps.action.rotate')}
                            onClick={() => setRotating(row)}
                          >
                            <RefreshCw className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {can(APPS_SCREEN, suspended ? 'activate' : 'suspend') && (
                          <IconAction
                            label={t(
                              suspended
                                ? 'users.apps.action.reactivate'
                                : 'users.apps.action.suspend',
                            )}
                            onClick={() => (suspended ? void reactivate(row) : setSuspending(row))}
                          >
                            {suspended ? (
                              <CircleCheck className="size-4" aria-hidden />
                            ) : (
                              <Ban className="size-4" aria-hidden />
                            )}
                          </IconAction>
                        )}
                        {can(APPS_SCREEN, 'delete') && (
                          <IconAction
                            danger
                            label={t(
                              suspended ? 'users.apps.action.remove' : 'users.action.suspendFirst',
                            )}
                            disabled={!suspended}
                            onClick={() => setRemoving(row)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        <IconAction
                          label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                            label: t('users.apps.expand'),
                          })}
                          expanded={expanded}
                          onClick={() => setOpen(expanded ? null : row.id)}
                        >
                          <ChevronDown
                            className={cn('size-4', expanded && 'rotate-180')}
                            aria-hidden
                          />
                        </IconAction>
                      </span>
                    </td>
                  </tr>

                  {expanded && (
                    <tr className="bg-slate-50">
                      <td colSpan={6} className="px-4!">
                        <div className={cn(COLUMNS, 'py-2')}>
                          <Fact
                            label="users.detail.created"
                            value={formatDateTime(row.createdAt)}
                          />
                          <Fact
                            label="users.apps.detail.updated"
                            value={formatDateTime(row.updatedAt)}
                          />
                          <Fact
                            label="users.apps.detail.secret"
                            value={t('users.apps.detail.secret.value')}
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </SheetTable>
        )}
      </div>

      {creating && (
        <CreateAppClientDialog
          onClose={() => setCreating(false)}
          onCreated={(secret) => {
            setCreating(false);
            setRevealed(secret);
            refresh();
          }}
        />
      )}

      {editing !== null && (
        <EditAppClientDialog
          client={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setError(null);
            setNotice(t('users.apps.updated', { name: editing.name }));
            refresh();
          }}
        />
      )}

      {revealed !== null && (
        <RevealSecret
          title={t('users.apps.secret.title')}
          identifier={{ label: t('users.apps.secret.clientId'), value: revealed.clientId }}
          label={t('users.apps.secret.secret')}
          value={revealed.secret}
          note={revealed.note}
          onClose={() => setRevealed(null)}
        />
      )}

      {suspending !== null && (
        <RemoveDialog
          title={<T k="users.apps.suspend.title" vars={{ name: suspending.name }} />}
          titleText={t('users.apps.suspend.title', { name: suspending.name })}
          description={<T k="users.apps.suspend.body" />}
          submitLabel={<T k="users.suspend.submit" />}
          onConfirm={async () => {
            await appClientsApi.update(suspending.id, { status: 'suspended' });
            setSuspending(null);
            setError(null);
            setNotice(t('users.apps.suspended', { name: suspending.name }));
            refresh();
          }}
          onClose={() => setSuspending(null)}
        />
      )}

      {rotating !== null && (
        <RemoveDialog
          title={<T k="users.apps.rotate.title" vars={{ name: rotating.name }} />}
          titleText={t('users.apps.rotate.title', { name: rotating.name })}
          description={<T k="users.apps.rotate.body" />}
          submitLabel={<T k="users.apps.rotate.submit" />}
          onConfirm={async () => {
            const outcome = await appClientsApi.update(rotating.id, { rotateSecret: true });
            setRotating(null);
            setError(null);
            if (outcome.secret !== undefined) {
              setRevealed({
                clientId: rotating.clientId,
                secret: outcome.secret,
                note: t(outcome.noteKey ?? 'users.apps.secret.rotated'),
              });
            }
            refresh();
          }}
          onClose={() => setRotating(null)}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="users.apps.remove.title" vars={{ name: removing.name }} />}
          titleText={t('users.apps.remove.title', { name: removing.name })}
          description={<T k="users.apps.remove.body" />}
          onConfirm={async () => {
            await appClientsApi.remove(removing.id);
            setRemoving(null);
            setError(null);
            setNotice(t('users.apps.removed', { name: removing.name }));
            refresh();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

function MinVersionField({
  value,
  onChange,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}): ReactNode {
  const { t } = useLabels();
  return (
    <Field
      id="client-version"
      label="users.apps.create.minVersion"
      help={t('users.apps.create.minVersion.hint')}
    >
      <input
        id="client-version"
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="1.0.0"
        className={FIELD}
      />
    </Field>
  );
}

function CreateAppClientDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (secret: { clientId: string; secret: string; note: string }) => void;
}): ReactNode {
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<AppClientRow['platform']>('android');
  const [minVersion, setMinVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const outcome = await appClientsApi.create({
        name: name.trim(),
        platform,
        minVersion: minVersion.trim(),
      });
      onCreated({
        clientId: outcome.clientId,
        secret: outcome.secret,
        // The key the server sent, resolved here. It used to be read as `note`, which the server
        // no longer sends, so the strip saying this is the only viewing rendered empty.
        note: t(outcome.noteKey),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.apps.error.create'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="users.apps.create.title" />}
      titleText={t('users.apps.create.title')}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        <Field id="client-name" label="users.apps.create.name">
          <input
            id="client-name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('users.apps.create.name.placeholder')}
            className={FIELD}
          />
        </Field>

        <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field id="client-platform" label="users.apps.create.platform">
            <select
              id="client-platform"
              value={platform}
              onChange={(event) => setPlatform(event.target.value as AppClientRow['platform'])}
              className={FIELD}
            >
              {(Object.keys(PLATFORM_NAMES) as Array<AppClientRow['platform']>).map((key) => (
                <option key={key} value={key}>
                  {PLATFORM_NAMES[key]}
                </option>
              ))}
            </select>
          </Field>
          <MinVersionField value={minVersion} onChange={setMinVersion} />
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0}
          submitLabel={<T k="users.apps.create.submit" />}
        />
      </div>
    </Dialog>
  );
}

/**
 * Raises or clears a client's minimum version.
 *
 * The soft form of suspension: builds older than this are refused, which forces an update without
 * cutting anybody off. Only useful after the client exists — which is when the screen had no
 * control for it.
 */
function EditAppClientDialog({
  client,
  onClose,
  onSaved,
}: {
  client: AppClientRow;
  onClose: () => void;
  onSaved: () => void;
}): ReactNode {
  const [minVersion, setMinVersion] = useState(client.minVersion ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await appClientsApi.update(client.id, { minVersion: minVersion.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.apps.error.update'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="users.apps.edit.title" vars={{ name: client.name }} />}
      titleText={t('users.apps.edit.title', { name: client.name })}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        <MinVersionField autoFocus value={minVersion} onChange={setMinVersion} />

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={minVersion.trim() === (client.minVersion ?? '')}
        />
      </div>
    </Dialog>
  );
}
