import { Ban, ChevronDown, RefreshCw, Trash2 } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { cn } from '../lib/cn';
import { useAuth } from '../lib/auth';
import { formatDate, formatDateTime } from '../lib/operations-api';
import { intlLocale, T, TEnum, useLabels } from '../lib/translation';
import {
  apiAdminApi,
  type ApiScope,
  type ApiTokenRow,
  type ApiTokenStatus,
  type IssuedApiToken,
} from '../lib/settings-api';
import { Spinner } from '../pages/SettingsPage';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import { RevealSecret } from './RevealSecret';
import {
  COLUMNS,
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
  type SheetState,
} from './SettingsSheet';

/**
 * API tokens.
 *
 * Read-only scopes only. A write scope would let a token change attendance with no person attached
 * to the change, and the audit trail is built on there always being one.
 *
 * The reference design had a "rotate daily" switch. That is not implemented here and the omission
 * is deliberate: rotating a static credential on a timer breaks every integration holding it,
 * silently, at whatever hour the timer fires. Rotation is an explicit action with a grace window
 * instead, so a deployment can pick up the new value on its own schedule and the old one stops
 * afterwards.
 */

/** Registry keys, not words. Upper case comes from the badge's class. */
const STATUS_LABELS: Record<ApiTokenStatus, LabelKey> = {
  active: 'tokenStatus.active',
  grace: 'tokenStatus.grace',
  superseded: 'tokenStatus.superseded',
  expired: 'tokenStatus.expired',
  revoked: 'tokenStatus.revoked',
};

/** Revoked is a decision somebody made, not a fault to chase. */
const STATUS_STATES: Record<ApiTokenStatus, SheetState> = {
  active: 'ok',
  grace: 'attention',
  superseded: 'off',
  expired: 'off',
  revoked: 'off',
};

/** Only two actions are offerable as scopes, so the map is two entries. */
const SCOPE_ACTIONS: Record<string, LabelKey> = {
  view: 'action.view',
  export: 'action.export',
};

export function ApiTokenList({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t, locale } = useLabels();
  const [rows, setRows] = useState<ApiTokenRow[] | null>(null);
  const [scopes, setScopes] = useState<ApiScope[]>([]);
  const [graceHours, setGraceHours] = useState(24);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<ApiTokenRow | null>(null);
  const [revoking, setRevoking] = useState<ApiTokenRow | null>(null);
  const [rotating, setRotating] = useState<ApiTokenRow | null>(null);
  const [revealed, setRevealed] = useState<{ value: IssuedApiToken; rotated: boolean } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiAdminApi.tokens();
      setRows(payload.tokens);
      setScopes(payload.scopes);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('token.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  // Only for the figure quoted when a token is rotated, so a failure is not worth a message.
  const maySeePolicy = can('settings.security', 'view');
  useEffect(() => {
    if (!maySeePolicy) return;
    apiAdminApi
      .security()
      .then((config) => setGraceHours(config.policy.rotationGraceHours))
      .catch(() => undefined);
  }, [maySeePolicy]);

  const all = rows ?? [];
  const needle = search.trim().toLowerCase();
  const matches = (row: ApiTokenRow): boolean =>
    needle.length === 0 ||
    row.name.toLowerCase().includes(needle) ||
    row.prefix.toLowerCase().includes(needle);
  const searched = all.filter(matches);
  const filtered = searched.filter((row) => {
    if (statusFilter === undefined) return true;
    // Superseded tokens are past their grace window, so they sit with the expired ones.
    if (statusFilter === 'expired') return row.status === 'expired' || row.status === 'superseded';
    return row.status === statusFilter;
  });

  // Counted over the search but not over the chip, so selecting one does not zero the others.
  const counts = {
    active: searched.filter((row) => row.status === 'active').length,
    grace: searched.filter((row) => row.status === 'grace').length,
    revoked: searched.filter((row) => row.status === 'revoked').length,
    expired: searched.filter((row) => row.status === 'expired' || row.status === 'superseded')
      .length,
  };
  const number = new Intl.NumberFormat(intlLocale(locale));

  return (
    <>
      {can('settings.integration.api', 'create') && (
        <SheetActions slot={actions}>
          <SheetButton tone="primary" onClick={() => setCreating(true)}>
            <T k="token.action.new" />
          </SheetButton>
        </SheetActions>
      )}

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('token.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={statusFilter}
          onChange={setStatusFilter}
          options={(['active', 'grace', 'revoked', 'expired'] as const).map((status) => ({
            id: status,
            state: STATUS_STATES[status],
            label: <T k={STATUS_LABELS[status]} />,
            count: counts[status],
          }))}
        />
        {/* A lost value cannot be read back, and rotating is what replaces it. */}
        <InfoTip
          label={t('integration.tab.tokens')}
          text={`${t('token.subtitle')} ${t('token.hashNote', { rotate: t('token.hashNote.rotate') })}`}
        />
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          loading ? (
            <Spinner />
          ) : (
            <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
              <T k="token.empty" />
            </p>
          )
        ) : (
          <SheetTable
            columns={[
              { label: 'token.column.name' },
              { label: 'token.column.scopes', className: 'w-20' },
              { label: 'token.column.lastUsed', className: 'w-44' },
              { label: 'token.column.expires', className: 'w-32' },
              { label: 'panel.column.status', className: 'w-36' },
              { label: 'panel.column.actions', className: 'w-36 text-right' },
            ]}
          >
            {filtered.map((row) => {
              const expanded = open === row.id;
              const expiringSoon =
                row.status === 'active' &&
                row.expiresAt !== null &&
                new Date(row.expiresAt).getTime() - Date.now() < 14 * 86_400_000;

              return (
                <Fragment key={row.id}>
                  <tr
                    className={cn('align-top', STATUS_STATES[row.status] === 'off' && 'opacity-60')}
                  >
                    <td className="min-w-48">
                      <span className="block text-sm font-medium">{row.name}</span>
                      <span className="block text-slate-500">{row.prefix}</span>
                    </td>
                    <td className="tabular-nums">{row.scopes.length}</td>
                    <td className="whitespace-nowrap tabular-nums">
                      {row.lastUsedAt === null ? (
                        <T k="token.row.neverUsed" />
                      ) : (
                        formatDateTime(row.lastUsedAt)
                      )}
                    </td>
                    <td
                      className={cn(
                        'whitespace-nowrap tabular-nums',
                        expiringSoon && 'font-medium text-rose-700',
                      )}
                    >
                      {row.expiresAt === null ? (
                        <T k="token.row.noExpiry" />
                      ) : (
                        formatDate(row.expiresAt)
                      )}
                    </td>
                    <td>
                      <StateText state={STATUS_STATES[row.status]}>
                        <TEnum k={STATUS_LABELS[row.status]} fallback={row.status} />
                      </StateText>
                    </td>
                    <td>
                      <span className="flex justify-end">
                        {can('settings.integration.api', 'create') && (
                          <IconAction
                            label={t(
                              row.status === 'active'
                                ? 'token.row.rotate'
                                : 'token.row.rotate.blocked',
                            )}
                            disabled={row.status !== 'active'}
                            onClick={() => setRotating(row)}
                          >
                            <RefreshCw className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {can('settings.integration.api', 'edit') && (
                          <IconAction
                            label={t(
                              row.revokedAt === null ? 'token.row.revoke' : 'token.row.revoke.done',
                            )}
                            disabled={row.revokedAt !== null}
                            onClick={() => setRevoking(row)}
                          >
                            <Ban className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {can('settings.integration.api', 'delete') && (
                          <IconAction
                            danger
                            label={t(
                              row.revokedAt === null
                                ? 'token.row.remove.blocked'
                                : 'token.row.remove',
                            )}
                            disabled={row.revokedAt === null}
                            onClick={() => setRemoving(row)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        <IconAction
                          label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                            label: t('token.row.expand'),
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
                            label="panel.column.created"
                            value={formatDateTime(row.createdAt)}
                          />
                          <Fact
                            label="token.detail.requests"
                            value={number.format(row.requestCount)}
                          />
                          <Fact
                            label="token.detail.rate"
                            value={
                              row.rateWindow === null
                                ? t('token.detail.rate.none')
                                : t('token.detail.rate.count', { count: row.rateWindow.count })
                            }
                          />
                          <Fact label="token.detail.lastIp" value={row.lastUsedIp ?? '—'} />
                          {row.supersededAt !== null && (
                            <>
                              <Fact
                                label="token.detail.rotatedAt"
                                value={formatDateTime(row.supersededAt)}
                              />
                              <Fact
                                label="token.detail.rotatedTo"
                                value={row.rotatedToPrefix ?? '—'}
                              />
                              <Fact
                                label="token.detail.graceEnds"
                                value={formatDateTime(row.graceUntil)}
                              />
                            </>
                          )}
                          {row.revokedAt !== null && (
                            <Fact
                              label="token.detail.revokedAt"
                              value={formatDateTime(row.revokedAt)}
                            />
                          )}
                          <div className="lg:col-span-3">
                            <Fact label="token.detail.scopes" value={row.scopes.join(', ')} />
                          </div>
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
        <CreateTokenDialog
          scopes={scopes}
          onClose={() => setCreating(false)}
          onCreated={(issued) => {
            setCreating(false);
            setRevealed({ value: issued, rotated: false });
            void load();
          }}
        />
      )}

      {/*
        Rotating and revoking used to happen on the click. Revoking breaks every integration holding
        the token on its next request and cannot be undone; rotating starts the old token's
        countdown. Both now say so before they happen.
      */}
      {rotating !== null && (
        <RemoveDialog
          title={<T k="token.rotate.title" vars={{ name: rotating.name }} />}
          titleText={t('token.rotate.title', { name: rotating.name })}
          description={
            <T k="token.rotate.body" vars={{ prefix: rotating.prefix, hours: graceHours }} />
          }
          submitLabel={<T k="token.rotate.submit" />}
          onConfirm={async () => {
            const issued = await apiAdminApi.rotateToken(rotating.id);
            setRotating(null);
            setError(null);
            setNotice(null);
            setRevealed({ value: issued, rotated: true });
            await load();
          }}
          onClose={() => setRotating(null)}
        />
      )}

      {revoking !== null && (
        <RemoveDialog
          title={<T k="token.revoke.title" vars={{ name: revoking.name }} />}
          titleText={t('token.revoke.title', { name: revoking.name })}
          description={<T k="token.revoke.body" vars={{ prefix: revoking.prefix }} />}
          submitLabel={<T k="token.revoke.submit" />}
          onConfirm={async () => {
            await apiAdminApi.revokeToken(revoking.id);
            setRevoking(null);
            setError(null);
            setNotice(t('token.notice.revoked', { prefix: revoking.prefix }));
            await load();
          }}
          onClose={() => setRevoking(null)}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="token.remove.title" vars={{ name: removing.name }} />}
          titleText={t('token.remove.title', { name: removing.name })}
          description={
            <T
              k="token.remove.body"
              vars={{ prefix: <span className="font-mono">{removing.prefix}</span> }}
            />
          }
          onConfirm={async () => {
            await apiAdminApi.deleteToken(removing.id);
            setRemoving(null);
            setError(null);
            setNotice(t('token.notice.removed', { prefix: removing.prefix }));
            await load();
          }}
          onClose={() => setRemoving(null)}
        />
      )}

      {revealed !== null && (
        <RevealSecret
          title={t(revealed.rotated ? 'token.reveal.rotated' : 'token.reveal.new')}
          label={t('token.reveal.label')}
          value={revealed.value.token}
          note={
            revealed.rotated
              ? revealed.value.graceUntil === undefined
                ? t('token.reveal.note.rotated')
                : t('token.reveal.note.rotated.until', {
                    until: formatDateTime(revealed.value.graceUntil),
                  })
              : t('token.reveal.note.new')
          }
          hint={
            <T
              k="token.reveal.hint"
              vars={{
                bearer: (
                  <code className="font-mono text-xs">Authorization: Bearer &lt;token&gt;</code>
                ),
                apiKey: <code className="font-mono text-xs">X-Api-Key: &lt;token&gt;</code>,
              }}
            />
          }
          onClose={() => setRevealed(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

/** Groups scopes by their screen prefix, so eighty checkboxes are navigable. */
function groupScopes(scopes: ApiScope[]): Array<{ group: string; entries: ApiScope[] }> {
  const groups = new Map<string, ApiScope[]>();

  for (const entry of scopes) {
    const group = (entry.scope.split(':')[0] ?? '').split('.')[0] ?? 'lain';
    const existing = groups.get(group);
    if (existing === undefined) groups.set(group, [entry]);
    else existing.push(entry);
  }

  return [...groups].map(([group, entries]) => ({ group, entries }));
}

function CreateTokenDialog({
  scopes,
  onClose,
  onCreated,
}: {
  scopes: ApiScope[];
  onClose: () => void;
  onCreated: (issued: IssuedApiToken) => void;
}): ReactNode {
  const { t, tEnum } = useLabels();
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [neverExpires, setNeverExpires] = useState(false);
  const [days, setDays] = useState('90');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(scope: string): void {
    setChosen((current) =>
      current.includes(scope) ? current.filter((entry) => entry !== scope) : [...current, scope],
    );
  }

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await apiAdminApi.createToken({
          name: name.trim(),
          scopes: chosen,
          expiresInDays: neverExpires ? null : Number(days),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('token.error.create'));
    } finally {
      setBusy(false);
    }
  }

  const daysValid = neverExpires || (Number(days) >= 1 && Number(days) <= 3650);

  return (
    <Dialog
      title={<T k="token.create.title" />}
      titleText={t('token.create.title')}
      description={<T k="token.create.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        {/* Identity first: what the token is for, then how long it lives. */}
        <div className="grid items-end gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field id="token-name" label="token.create.name" help={t('token.create.name.hint')}>
            <input
              id="token-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('token.create.name.placeholder')}
              className={FIELD}
            />
          </Field>
          <div className="flex items-end gap-6">
            <Field id="token-days" label="token.create.days">
              <input
                id="token-days"
                inputMode="numeric"
                value={neverExpires ? '' : days}
                onChange={(event) => setDays(event.target.value.replace(/\D/g, ''))}
                disabled={neverExpires}
                className={cn(FIELD, 'max-w-24')}
              />
            </Field>
            <span className="flex h-9 items-center gap-0.5">
              <label className="flex items-center gap-2 text-sm whitespace-nowrap text-slate-700">
                <input
                  type="checkbox"
                  checked={neverExpires}
                  onChange={(event) => setNeverExpires(event.target.checked)}
                  className="size-4 accent-brand-700"
                />
                <T k="token.create.neverExpires" />
              </label>
              <InfoTip
                label={t('token.create.neverExpires')}
                text={t('token.create.validity.hint')}
              />
            </span>
          </div>
        </div>

        {/* The last block before the footer, so it carries the `pb-2`. */}
        <div className="pb-2">
          <div className="flex min-h-6 items-center gap-0.5 text-[13px] font-medium text-slate-700">
            <T k="token.detail.scopes" />
            <InfoTip
              label={t('token.detail.scopes')}
              text={t('token.create.scopes.note', {
                view: t('action.view'),
                export: t('action.export'),
              })}
            />
            <span className="ml-auto font-normal text-slate-500">
              <T k="token.create.scopes.chosen" vars={{ count: chosen.length }} />
            </span>
          </div>

          <div className="mt-1 max-h-64 overflow-y-auto border border-slate-200">
            {groupScopes(scopes).map(({ group, entries }) => (
              <div
                key={group}
                className="grid gap-x-6 border-b border-slate-200 px-3 py-1.5 last:border-b-0 sm:grid-cols-2"
              >
                {entries.map((entry) => (
                  <label
                    key={entry.scope}
                    title={entry.scope}
                    className="flex min-h-8 cursor-pointer items-center gap-2 text-[13px] text-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={chosen.includes(entry.scope)}
                      onChange={() => toggle(entry.scope)}
                      className="size-4 shrink-0 accent-brand-700"
                    />
                    {/* Screen name and action composed here: the dash belongs to the label, and
                        the server has no reader to resolve either half for. */}
                    <T
                      k="token.scope.label"
                      vars={{
                        screen: t(entry.labelKey),
                        action: tEnum(SCOPE_ACTIONS[entry.action], entry.action),
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0 || chosen.length === 0 || !daysValid}
          submitLabel={<T k="token.create.submit" />}
        />
      </div>
    </Dialog>
  );
}
