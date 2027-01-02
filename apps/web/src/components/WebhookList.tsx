import {
  Ban,
  ChevronDown,
  CircleCheck,
  KeyRound,
  Loader2,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/operations-api';
import {
  apiAdminApi,
  type NotificationTrigger,
  type WebhookDelivery,
  type WebhookRow,
  type WebhookSignatureDoc,
} from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Spinner } from '../pages/SettingsPage';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import { RevealSecret } from './RevealSecret';
import {
  Fact,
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
import { Note, SettingRow, Switch, TextControl, TriggerPicker } from './SheetForm';

/**
 * Outbound webhook subscriptions.
 *
 * Two things make these safe. The signature, so a receiver can prove a request came from
 * us and was not replayed — the difference between a webhook and an unauthenticated POST
 * anybody can forge once they learn the URL. And the target check, because a webhook is
 * the one feature that makes this server issue requests to an address somebody chooses.
 */
export function WebhookList({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [rows, setRows] = useState<WebhookRow[] | null>(null);
  const [triggers, setTriggers] = useState<NotificationTrigger[]>([]);
  const [signature, setSignature] = useState<WebhookSignatureDoc | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<WebhookRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<WebhookRow | null>(null);
  const [regenerating, setRegenerating] = useState<WebhookRow | null>(null);
  const [revealed, setRevealed] = useState<{ secret: string; regenerated: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiAdminApi.webhooks();
      setRows(payload.webhooks);
      setTriggers(payload.triggers);
      setSignature(payload.signature);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('webhook.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runTest(row: WebhookRow): Promise<void> {
    setTesting(row.id);
    setError(null);
    setNotice(null);
    try {
      const outcome = await apiAdminApi.testWebhook(row.id);
      if (outcome.ok) {
        setNotice(
          t('webhook.test.ok', {
            name: row.name,
            // Both are nullable on the wire even for a success, so a dash rather than the word
            // "null" reaching a notice somebody reads.
            status: outcome.httpStatus ?? '—',
            duration: outcome.durationMs ?? '—',
          }),
        );
      } else {
        setError(
          t('webhook.test.failed', {
            name: row.name,
            attempt: outcome.attempt,
            // The receiver's own wording when it gave one: it names what to fix.
            reason: outcome.error ?? t('webhook.test.unknownReason'),
          }),
        );
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('webhook.error.test'));
    } finally {
      setTesting(null);
    }
  }

  async function setActive(row: WebhookRow, active: boolean): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await apiAdminApi.updateWebhook(row.id, { active });
      setNotice(
        active
          ? t('webhook.enabled', { name: row.name })
          : t('webhook.disabled', { name: row.name }),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('webhook.error.status'));
    }
  }

  const all = rows ?? [];
  const needle = search.trim().toLowerCase();
  const stateOf = (row: WebhookRow): string =>
    row.active ? 'active' : row.disabledReason === null ? 'off' : 'broken';
  const searched = all.filter(
    (row) =>
      needle.length === 0 ||
      row.name.toLowerCase().includes(needle) ||
      row.url.toLowerCase().includes(needle),
  );
  const filtered =
    statusFilter === undefined ? searched : searched.filter((row) => stateOf(row) === statusFilter);

  // Counted over the search but not over the chip, so selecting one does not zero the others.
  const counts = {
    active: searched.filter((row) => stateOf(row) === 'active').length,
    off: searched.filter((row) => stateOf(row) === 'off').length,
    broken: searched.filter((row) => stateOf(row) === 'broken').length,
  };

  const may = (action: 'create' | 'edit' | 'delete' | 'test'): boolean =>
    can('settings.integration.api', action);

  return (
    <>
      {may('create') && (
        <SheetActions slot={actions}>
          <SheetButton tone="primary" onClick={() => setEditing('new')}>
            <T k="webhook.action.add" />
          </SheetButton>
        </SheetActions>
      )}

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('webhook.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={statusFilter}
          onChange={setStatusFilter}
          options={[
            {
              id: 'active',
              state: 'ok',
              label: <T k="webhook.chip.active" />,
              count: counts.active,
            },
            { id: 'off', state: 'off', label: <T k="webhook.chip.off" />, count: counts.off },
            {
              id: 'broken',
              state: 'bad',
              label: <T k="webhook.chip.broken" />,
              count: counts.broken,
            },
          ]}
        />
        {/* How a receiver proves a request is ours, which is what it is built against. */}
        {signature !== null && (
          <InfoTip
            label={t('integration.tab.webhooks')}
            text={`${t('webhook.subtitle')} ${t('webhook.signature', {
              header: signature.header,
              format: signature.format,
              payload: signature.signedPayload,
              seconds: signature.toleranceSeconds,
            })}`}
          />
        )}
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          loading ? (
            <Spinner />
          ) : (
            <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
              <T k="webhook.empty" />
            </p>
          )
        ) : (
          <SheetTable
            columns={[
              { label: 'webhook.column.name' },
              { label: 'webhook.column.events', className: 'w-20' },
              { label: 'webhook.column.lastSent', className: 'w-52' },
              { label: 'panel.column.status', className: 'w-44' },
              { label: 'panel.column.actions', className: 'w-48 text-right' },
            ]}
          >
            {filtered.map((row) => {
              const expanded = open === row.id;
              const autoOff = !row.active && row.disabledReason !== null;
              const failing = row.active && row.failureCount > 0;
              const refused =
                row.lastStatus !== null && (row.lastStatus < 200 || row.lastStatus >= 300);

              return (
                <Fragment key={row.id}>
                  <tr className={cn('align-top', !row.active && !autoOff && 'opacity-60')}>
                    <td className="min-w-48">
                      <span className="block text-sm font-medium">{row.name}</span>
                      <span className="block break-all text-slate-500">{row.url}</span>
                    </td>
                    <td className="tabular-nums">{row.events.length}</td>
                    <td className="whitespace-nowrap tabular-nums">
                      {row.lastDeliveryAt === null ? (
                        <T k="webhook.never" />
                      ) : (
                        <>
                          {formatDateTime(row.lastDeliveryAt)}
                          {row.lastStatus !== null && (
                            <span className={cn('ml-2', refused && 'font-medium text-rose-700')}>
                              {row.lastStatus}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td>
                      <StateText
                        state={autoOff ? 'bad' : failing ? 'attention' : row.active ? 'ok' : 'off'}
                      >
                        <T
                          k={
                            autoOff
                              ? 'webhook.status.autoOff'
                              : row.active
                                ? 'webhook.status.active'
                                : 'webhook.status.off'
                          }
                        />
                      </StateText>
                      {failing && (
                        <span className="block text-rose-700">
                          <T k="webhook.failures" vars={{ count: row.failureCount }} />
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="flex justify-end">
                        {may('test') && (
                          <IconAction
                            label={t('webhook.action.test')}
                            disabled={testing !== null}
                            onClick={() => void runTest(row)}
                          >
                            {testing === row.id ? (
                              <Loader2 className="size-4 animate-spin" aria-hidden />
                            ) : (
                              <Send className="size-4" aria-hidden />
                            )}
                          </IconAction>
                        )}
                        {may('edit') && (
                          <>
                            <IconAction
                              label={t('webhook.action.edit')}
                              onClick={() => setEditing(row)}
                            >
                              <Pencil className="size-4" aria-hidden />
                            </IconAction>
                            <IconAction
                              label={t('webhook.action.regenerate')}
                              onClick={() => setRegenerating(row)}
                            >
                              <KeyRound className="size-4" aria-hidden />
                            </IconAction>
                            <IconAction
                              label={t(
                                row.active ? 'webhook.action.disable' : 'webhook.action.enable',
                              )}
                              onClick={() => void setActive(row, !row.active)}
                            >
                              {row.active ? (
                                <Ban className="size-4" aria-hidden />
                              ) : (
                                <CircleCheck className="size-4" aria-hidden />
                              )}
                            </IconAction>
                          </>
                        )}
                        {may('delete') && (
                          <IconAction
                            danger
                            label={t('webhook.action.remove')}
                            onClick={() => setRemoving(row)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        <IconAction
                          label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                            label: t('webhook.expand'),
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
                      <td colSpan={5} className="px-4!">
                        <WebhookDetail row={row} triggers={triggers} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </SheetTable>
        )}
      </div>

      {editing !== null && (
        <WebhookDialog
          row={editing === 'new' ? null : editing}
          triggers={triggers}
          onClose={() => setEditing(null)}
          onSaved={(secret) => {
            setEditing(null);
            if (secret !== null) setRevealed({ secret, regenerated: false });
            void load();
          }}
        />
      )}

      {revealed !== null && (
        <RevealSecret
          title={
            revealed.regenerated
              ? t('webhook.secret.titleRegenerated')
              : t('webhook.secret.titleNew')
          }
          label={t('webhook.secret.label')}
          value={revealed.secret}
          note={
            revealed.regenerated ? t('webhook.secret.noteRegenerated') : t('webhook.secret.noteNew')
          }
          hint={<T k="webhook.secret.hint" />}
          onClose={() => setRevealed(null)}
        />
      )}

      {/*
        A new key used to be issued on the click. The receiver keeps verifying against the old one,
        so every delivery from that moment fails its signature check until somebody updates it —
        said before it happens, not discovered in the delivery log.
      */}
      {regenerating !== null && (
        <RemoveDialog
          title={<T k="webhook.regenerate.title" vars={{ name: regenerating.name }} />}
          titleText={t('webhook.regenerate.title', { name: regenerating.name })}
          description={<T k="webhook.regenerate.body" />}
          submitLabel={<T k="webhook.regenerate.submit" />}
          onConfirm={async () => {
            const outcome = await apiAdminApi.regenerateWebhookSecret(regenerating.id);
            setRegenerating(null);
            setError(null);
            setNotice(null);
            setRevealed({ secret: outcome.secret, regenerated: true });
            await load();
          }}
          onClose={() => setRegenerating(null)}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="webhook.remove.title" vars={{ name: removing.name }} />}
          titleText={t('webhook.remove.title', { name: removing.name })}
          description={<T k="webhook.remove.body" />}
          onConfirm={async () => {
            await apiAdminApi.deleteWebhook(removing.id);
            setRemoving(null);
            setError(null);
            setNotice(t('webhook.removed', { name: removing.name }));
            await load();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

/** The expanded row: what it is subscribed to, and what actually happened. */
function WebhookDetail({
  row,
  triggers,
}: {
  row: WebhookRow;
  triggers: NotificationTrigger[];
}): ReactNode {
  const { t } = useLabels();
  const [deliveries, setDeliveries] = useState<WebhookDelivery[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiAdminApi
      .deliveries(row.id, 15)
      .then((payload) => setDeliveries(payload.deliveries))
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : t('webhook.error.deliveries')),
      );
    // `t` is deliberately absent from the deps: refetching the log because the dictionary
    // loaded would replay the request for no new information.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id, row.lastDeliveryAt]);

  // Resolved through the registry: the catalogue carries keys, not words.
  const labelFor = (key: string): string => {
    const trigger = triggers.find((entry) => entry.key === key);
    if (trigger === undefined) return key;
    // Marked, or a subscription to something nothing raises yet reads as one that never fires.
    return trigger.wired
      ? t(trigger.labelKey)
      : `${t(trigger.labelKey)} (${t('trigger.notWired')})`;
  };

  return (
    <div className="space-y-4 py-2">
      {row.disabledReason !== null && <Note tone="danger">{row.disabledReason}</Note>}

      <Fact label="webhook.detail.subscribed" value={row.events.map(labelFor).join(', ')} />

      <div>
        <p className="flex min-h-6 items-center gap-0.5 text-[13px] text-slate-500">
          <T k="webhook.detail.recent" />
          {/* Why one failure shows one attempt and another shows three. */}
          <InfoTip
            label={t('webhook.detail.recent')}
            text={t('webhook.retry.note', {
              noRetry: t('webhook.retry.note.noRetry'),
              retried: t('webhook.retry.note.retried'),
            })}
          />
        </p>

        {error !== null && <p className="text-rose-700">{error}</p>}
        {error === null && (deliveries === null || deliveries.length === 0) && (
          <p>
            <T k={deliveries === null ? 'webhook.detail.loading' : 'webhook.detail.none'} />
          </p>
        )}

        {deliveries !== null && deliveries.length > 0 && (
          <ul className="divide-y divide-slate-200 border-y border-slate-200">
            {deliveries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline gap-x-4 py-1.5">
                <span className={cn('w-12 shrink-0', !entry.ok && 'font-medium text-rose-700')}>
                  {entry.httpStatus ?? t('webhook.detail.error')}
                </span>
                <span>{entry.event}</span>
                <span className="text-slate-500">
                  <T k="webhook.detail.attempt" vars={{ count: entry.attempt }} />
                </span>
                {entry.durationMs !== null && (
                  <span className="text-slate-500">
                    <T k="webhook.detail.duration" vars={{ ms: entry.durationMs }} />
                  </span>
                )}
                <span className="ml-auto whitespace-nowrap text-slate-500 tabular-nums">
                  {formatDateTime(entry.createdAt)}
                </span>
                {entry.error !== null && (
                  <span className="w-full break-words text-rose-700">{entry.error}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function WebhookDialog({
  row,
  triggers,
  onClose,
  onSaved,
}: {
  row: WebhookRow | null;
  triggers: NotificationTrigger[];
  onClose: () => void;
  /** Carries the signing key on creation, since that is the only moment it exists. */
  onSaved: (secret: string | null) => void;
}): ReactNode {
  const [name, setName] = useState(row?.name ?? '');
  const [url, setUrl] = useState(row?.url ?? '');
  const [events, setEvents] = useState<string[]>(row?.events ?? []);
  const [active, setActive] = useState(row?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      if (row === null) {
        const created = await apiAdminApi.createWebhook({
          name: name.trim(),
          url: url.trim(),
          events,
          active,
        });
        onSaved(created.secret);
      } else {
        await apiAdminApi.updateWebhook(row.id, {
          name: name.trim(),
          url: url.trim(),
          events,
          active,
        });
        onSaved(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('webhook.error.save'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={
        row === null ? (
          <T k="webhook.form.titleNew" />
        ) : (
          <T k="webhook.form.titleEdit" vars={{ name: row.name }} />
        )
      }
      titleText={
        row === null ? t('webhook.form.titleNew') : t('webhook.form.titleEdit', { name: row.name })
      }
      description={<T k="webhook.form.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
          <SettingRow
            label={<T k="webhook.form.name" />}
            hint={<T k="webhook.form.name.hint" />}
            required
          >
            <TextControl
              label={t('webhook.form.name.aria')}
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('webhook.form.name.placeholder')}
            />
          </SettingRow>
          <SettingRow
            label={<T k="webhook.form.active" />}
            hint={<T k="webhook.form.active.hint" />}
          >
            <Switch checked={active} onChange={setActive} label={t('webhook.form.active.switch')} />
          </SettingRow>
          <SettingRow
            wide
            label={<T k="webhook.form.url" />}
            hint={
              <>
                <T k="webhook.form.url.hint" />{' '}
                <T k="webhook.form.ssrf" vars={{ address: '169.254.169.254' }} />
              </>
            }
            required
          >
            <TextControl
              label={t('webhook.form.url')}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://portal.hospital.local/webhook/kehadiran"
            />
          </SettingRow>
        </div>

        <div className="pb-2">
          <SettingRow
            label={
              <>
                <T k="webhook.form.events" />{' '}
                <span className="font-normal text-slate-500">
                  (<T k="webhook.form.events.count" vars={{ count: events.length }} />)
                </span>
              </>
            }
            required
          >
            <div className="max-h-72 overflow-y-auto border border-slate-200 px-3 py-1.5">
              <TriggerPicker triggers={triggers} selected={events} onChange={setEvents} />
            </div>
          </SettingRow>
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0 || url.trim().length === 0 || events.length === 0}
          submitLabel={row === null ? <T k="webhook.form.submitNew" /> : <T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}
