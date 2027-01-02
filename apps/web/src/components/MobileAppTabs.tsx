import type { LabelKey } from '@attendance/shared';
import { Ban, Camera } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import {
  mobileApi,
  type AppPunchRow,
  type BoundDeviceRow,
  type MobileNumberKey,
  type MobileSettings,
  type MobileSettingsReply,
  type Paged,
  type PushProviderKey,
  type PushReply,
} from '../lib/mobile-api';
import { EXCEPTION_LABELS, formatDateTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';
import { Dialog, DialogFooter } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import {
  EmptyList,
  IconAction,
  Outcome,
  Pager,
  SaveBar,
  SheetTable,
  StateFilter,
  StateText,
  Toolbar,
  type SheetProps,
} from './SettingsSheet';
import { SettingRow, SettingsGroup, SecretControl, Switch, TextControl } from './SheetForm';

/*
 * The phone app's tabs under Tetapan › Pengguna: its switches, the phones accounts are bound to,
 * punches that came from the app, and the push providers. Everything here starts off.
 */

const SCREEN = 'settings.users.mobile';
const PLATFORMS: Record<string, string> = { android: 'Android', ios: 'iOS' };

const errorText = (cause: unknown, fallback: string): string =>
  cause instanceof Error ? cause.message : fallback;

/** What is typed, once typing stops, so a search does not ask the server per keystroke. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled.trim();
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const TOKEN_FIELDS: MobileNumberKey[] = ['accessTtlMinutes', 'refreshTtlDays'];
const CHECK_FIELDS: MobileNumberKey[] = [
  'minAccuracyM',
  'offlineMaxAgeHours',
  'futureToleranceSeconds',
  'clockDriftWarnSeconds',
  'maxSpeedKmh',
];
const NUMBER_FIELDS = [...TOKEN_FIELDS, ...CHECK_FIELDS, 'selfieRetentionDays' as const];

type NumberText = Record<MobileNumberKey, string>;
type SwitchKey = 'enabled' | 'selfieEnabled' | 'pushEnabled';

/** Numbers are held as typed, so a box can be emptied on the way to another figure. */
const textOf = (settings: MobileSettings): NumberText =>
  Object.fromEntries(NUMBER_FIELDS.map((key) => [key, String(settings[key])])) as NumberText;

export function MobileSettingsTab({ actions }: SheetProps): ReactNode {
  const [reply, setReply] = useState<MobileSettingsReply | null>(null);
  const [draft, setDraft] = useState<MobileSettings | null>(null);
  const [numbers, setNumbers] = useState<NumberText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const editable = can(SCREEN, 'edit');

  const show = useCallback((next: MobileSettingsReply): void => {
    setReply(next);
    setDraft(next.settings);
    setNumbers(textOf(next.settings));
  }, []);

  useEffect(() => {
    mobileApi
      .settings()
      .then(show)
      .catch((cause: unknown) => setError(errorText(cause, t('mobile.error.load'))));
  }, [show, t]);

  if (reply === null || draft === null || numbers === null) {
    return error !== null ? <Outcome error={error} /> : <EmptyList loading>{null}</EmptyList>;
  }

  const stored = reply.settings;
  const wrong = (key: MobileNumberKey): boolean => {
    const { min, max } = reply.rules[key];
    return numbers[key] === '' || Number(numbers[key]) < min || Number(numbers[key]) > max;
  };
  const invalid = NUMBER_FIELDS.find(wrong);
  const dirty =
    (['enabled', 'selfieEnabled', 'pushEnabled'] as const).some(
      (key) => draft[key] !== stored[key],
    ) || NUMBER_FIELDS.some((key) => numbers[key] !== String(stored[key]));
  const range = (key: MobileNumberKey): string =>
    t('mobile.settings.range', { min: reply.rules[key].min, max: reply.rules[key].max });

  async function save(): Promise<void> {
    if (draft === null || numbers === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      show(
        await mobileApi.saveSettings({
          ...draft,
          ...Object.fromEntries(NUMBER_FIELDS.map((key) => [key, Number(numbers[key])])),
        }),
      );
      setNotice(t('mobile.settings.saved'));
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.save')));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (key: SwitchKey): ReactNode => (
    <SettingRow
      label={<T k={`mobile.settings.${key}`} />}
      hint={<T k={`mobile.settings.${key}.hint`} />}
    >
      <Switch
        checked={draft[key]}
        disabled={!editable}
        label={t(`mobile.settings.${key}`)}
        onChange={(checked) => setDraft({ ...draft, [key]: checked })}
      />
    </SettingRow>
  );

  const number = (key: MobileNumberKey): ReactNode => (
    <SettingRow key={key} label={<T k={`mobile.settings.${key}`} />} hint={range(key)}>
      <TextControl
        label={t(`mobile.settings.${key}`)}
        inputMode="numeric"
        value={numbers[key]}
        disabled={!editable}
        aria-invalid={wrong(key) ? true : undefined}
        onChange={(event) =>
          setNumbers({ ...numbers, [key]: event.target.value.replace(/\D/g, '') })
        }
        className="max-w-24"
      />
    </SettingRow>
  );

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={dirty}
          busy={busy}
          invalid={
            invalid === undefined ? null : `${t(`mobile.settings.${invalid}`)}: ${range(invalid)}`
          }
          onDiscard={() => show(reply)}
          onSave={() => void save()}
        />
      )}
      <Outcome error={error} notice={notice} />
      <SettingsGroup
        title={<T k="mobile.tab" />}
        subtitle={
          <>
            <T k="mobile.settings.subtitle" /> <T k="mobile.settings.note" />
          </>
        }
      >
        {toggle('enabled')}
        {toggle('pushEnabled')}
      </SettingsGroup>
      <SettingsGroup title={<T k="mobile.group.tokens" />}>
        {TOKEN_FIELDS.map(number)}
      </SettingsGroup>
      <SettingsGroup title={<T k="mobile.group.checks" />}>
        {CHECK_FIELDS.map(number)}
      </SettingsGroup>
      <SettingsGroup title={<T k="mobile.column.selfie" />}>
        {toggle('selfieEnabled')}
        {number('selfieRetentionDays')}
      </SettingsGroup>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bound phones
// ---------------------------------------------------------------------------

export function BoundPhonesTab(): ReactNode {
  const [data, setData] = useState<Paged<BoundDeviceRow> | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<BoundDeviceRow | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const settled = useSettled(search);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await mobileApi.devices({ search: settled, page, pageSize }));
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.load')));
    } finally {
      setLoading(false);
    }
  }, [settled, page, pageSize, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = data?.rows ?? [];
  return (
    <>
      <Outcome error={error} notice={notice} />
      <Toolbar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('mobile.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <span className="flex items-center gap-0.5 text-sm font-semibold text-slate-800">
          <T k="mobile.section.devices" />
          <InfoTip
            label={t('mobile.section.devices')}
            text={`${t('mobile.devices.subtitle')} ${t('mobile.devices.note')}`}
          />
        </span>
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {rows.length === 0 ? (
          <EmptyList loading={loading}>
            <T k="mobile.devices.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'mobile.column.staff' },
              { label: 'mobile.column.phone' },
              { label: 'mobile.column.lastSeen', className: 'w-44' },
              { label: 'mobile.column.state', className: 'w-32' },
              { label: 'panel.column.actions', className: 'w-20 text-right' },
            ]}
          >
            {rows.map((row) => (
              <tr key={row.accountId} className="align-top">
                <td className="min-w-48">
                  <span className="block text-sm font-medium">{row.staff.fullName}</span>
                  <span className="block text-slate-500">
                    {row.staff.employeeNo} · {row.email}
                  </span>
                </td>
                <td className="min-w-40">
                  <span className="block">
                    {[
                      row.platform === null ? '—' : (PLATFORMS[row.platform] ?? row.platform),
                      row.appVersion,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </span>
                  <span className="block break-all text-slate-500">
                    {[row.deviceName, row.installation].filter(Boolean).join(' · ')}
                  </span>
                </td>
                <td className="whitespace-nowrap tabular-nums">{formatDateTime(row.lastSeenAt)}</td>
                <td>
                  <StateText state={row.signedIn ? 'ok' : 'off'}>
                    <T k={row.signedIn ? 'mobile.devices.signedIn' : 'mobile.devices.signedOut'} />
                  </StateText>
                </td>
                <td>
                  <span className="flex justify-end">
                    {can(SCREEN, 'suspend') && (
                      <IconAction
                        label={t('mobile.devices.revoke')}
                        disabled={!row.signedIn}
                        onClick={() => setRevoking(row)}
                      >
                        <Ban className="size-4" aria-hidden />
                      </IconAction>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </SheetTable>
        )}
      </div>

      <Pager
        shown={rows.length}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        readAt={data?.generatedAt}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />

      {revoking !== null && (
        <RemoveDialog
          title={<T k="mobile.devices.revoke.title" vars={{ name: revoking.staff.fullName }} />}
          titleText={t('mobile.devices.revoke.title', { name: revoking.staff.fullName })}
          description={<T k="mobile.devices.revoke.body" />}
          submitLabel={<T k="mobile.devices.revoke.submit" />}
          onConfirm={async () => {
            await mobileApi.revoke(revoking.accountId);
            setNotice(t('mobile.devices.revoked', { name: revoking.staff.fullName }));
            setRevoking(null);
            await load();
          }}
          onClose={() => setRevoking(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Punches from the app
// ---------------------------------------------------------------------------

export function AppPunchesTab(): ReactNode {
  const [data, setData] = useState<Paged<AppPunchRow> | null>(null);
  const [search, setSearch] = useState('');
  const [flagged, setFlagged] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<AppPunchRow | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const maySeeSelfie = can(SCREEN, 'selfie');
  const settled = useSettled(search);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(
        await mobileApi.punches({
          search: settled,
          ...(flagged === undefined ? {} : { flagged: flagged === 'flagged' ? '1' : '0' }),
          page,
          pageSize,
        }),
      );
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.load')));
    } finally {
      setLoading(false);
    }
  }, [settled, flagged, page, pageSize, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = data?.rows ?? [];
  // The server counts only what it was asked for, so a choice has a figure once it is chosen.
  const countOf = (id: string): number | undefined => (flagged === id ? data?.total : undefined);

  return (
    <>
      <Outcome error={error} />
      <Toolbar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('mobile.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={flagged}
          onChange={(id) => {
            setFlagged(id);
            setPage(1);
          }}
          options={[
            {
              id: 'flagged',
              state: 'attention',
              label: <T k="mobile.punches.flagged" />,
              count: countOf('flagged'),
            },
            {
              id: 'clean',
              state: 'ok',
              label: <T k="mobile.punches.clean" />,
              count: countOf('clean'),
            },
          ]}
        />
        <InfoTip
          label={t('mobile.section.punches')}
          text={`${t('mobile.punches.subtitle')} ${t('mobile.punches.note')}`}
        />
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {rows.length === 0 ? (
          <EmptyList loading={loading}>
            <T k="mobile.punches.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'mobile.column.staff' },
              { label: 'mobile.column.time', className: 'w-44' },
              { label: 'mobile.column.distance', className: 'w-36' },
              { label: 'mobile.column.flags' },
              { label: 'mobile.column.selfie', className: 'w-28 text-right' },
            ]}
          >
            {rows.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="min-w-44">
                  <span className="block text-sm font-medium">{row.staff.fullName}</span>
                  <span className="block text-slate-500">{row.staff.employeeNo}</span>
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {formatDateTime(row.punchAt)}
                  {!row.counted && (
                    <span className="block text-rose-700">
                      <T k="mobile.punches.notCounted" />
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {row.distanceM === null ? '—' : `${String(row.distanceM)} m`}
                  {row.radiusM !== null && (
                    <span className="text-slate-500"> / {row.radiusM} m</span>
                  )}
                  {row.accuracyM !== null && (
                    <span className="block text-slate-500">± {row.accuracyM} m</span>
                  )}
                </td>
                <td className="min-w-40">
                  {row.flags.length === 0
                    ? '—'
                    : row.flags.map((flag) => {
                        const key = EXCEPTION_LABELS[flag];
                        return (
                          <span key={flag} className="block">
                            <StateText state="attention">
                              {key === undefined ? flag : <T k={key} />}
                            </StateText>
                          </span>
                        );
                      })}
                </td>
                <td>
                  <span className="flex justify-end text-right text-slate-500">
                    {row.selfie === 'stored' && (
                      <IconAction
                        label={t(
                          maySeeSelfie ? 'mobile.punches.viewSelfie' : 'mobile.punches.hasSelfie',
                        )}
                        disabled={!maySeeSelfie}
                        onClick={() => setViewing(row)}
                      >
                        <Camera className="size-4" aria-hidden />
                      </IconAction>
                    )}
                    {row.selfie === 'deleted' && <T k="mobile.punches.selfieDeleted" />}
                  </span>
                </td>
              </tr>
            ))}
          </SheetTable>
        )}
      </div>

      <Pager
        shown={rows.length}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        readAt={data?.generatedAt}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
      {viewing !== null && <SelfieDialog row={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

function SelfieDialog({ row, onClose }: { row: AppPunchRow; onClose: () => void }): ReactNode {
  const [log, setLog] = useState<Array<{ action: string; actorLabel: string; createdAt: string }>>(
    [],
  );
  const { t } = useLabels();
  const name = row.staff.fullName;

  // The image request is what writes the "view" entry, so the log is read once it has loaded.
  const loadLog = useCallback(() => {
    void mobileApi
      .selfieLog(row.id)
      .then((reply) => setLog(reply.rows))
      .catch(() => setLog([]));
  }, [row.id]);

  const actionLabel: Record<string, LabelKey> = {
    upload: 'mobile.selfie.action.upload',
    view: 'mobile.selfie.action.view',
    purge: 'mobile.selfie.action.purge',
  };

  return (
    <Dialog
      title={<T k="mobile.selfie.title" vars={{ name }} />}
      titleText={t('mobile.selfie.title', { name })}
      onClose={onClose}
    >
      <div className="space-y-3">
        <img
          src={mobileApi.selfieUrl(row.id)}
          alt={t('mobile.selfie.title', { name })}
          className="mx-auto max-h-80 border border-slate-200"
          onLoad={loadLog}
          onError={loadLog}
        />
        <p className="text-xs text-slate-500">
          {formatDateTime(row.punchAt)} · <T k="mobile.selfie.note" />
        </p>
        <div>
          <p className="text-xs font-medium text-slate-700">
            <T k="mobile.selfie.log" />
          </p>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
            {log.map((entry, index) => (
              <li key={`${entry.createdAt}-${String(index)}`}>
                {formatDateTime(entry.createdAt)} ·{' '}
                {actionLabel[entry.action] ? <T k={actionLabel[entry.action]!} /> : entry.action} ·{' '}
                {entry.actorLabel}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <DialogFooter onClose={onClose} />
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Push providers
// ---------------------------------------------------------------------------

const PROVIDER_LABELS: Record<PushProviderKey, LabelKey> = {
  fcm: 'mobile.push.provider.fcm',
  apns: 'mobile.push.provider.apns',
  hms: 'mobile.push.provider.hms',
};
const FIELD_LABELS: Record<string, LabelKey> = {
  projectId: 'mobile.push.field.projectId',
  clientEmail: 'mobile.push.field.clientEmail',
  privateKey: 'mobile.push.field.privateKey',
  teamId: 'mobile.push.field.teamId',
  keyId: 'mobile.push.field.keyId',
  bundleId: 'mobile.push.field.bundleId',
  sandbox: 'mobile.push.field.sandbox',
  appId: 'mobile.push.field.appId',
  clientSecret: 'mobile.push.field.clientSecret',
};

interface PushDraft {
  enabled: boolean;
  values: Record<string, string | boolean | null>;
  /** Only what was typed: a stored secret is never sent back to the page. */
  secrets: Record<string, string>;
}

const plain = (value: string | boolean | null | undefined): string | boolean => value ?? '';

export function PushTab({ actions }: SheetProps): ReactNode {
  const [reply, setReply] = useState<PushReply | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<PushProviderKey, PushDraft>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const editable = can(SCREEN, 'edit');

  useEffect(() => {
    mobileApi
      .push()
      .then(setReply)
      .catch((cause: unknown) => setError(errorText(cause, t('mobile.error.load'))));
  }, [t]);

  if (reply === null) {
    return error !== null ? <Outcome error={error} /> : <EmptyList loading>{null}</EmptyList>;
  }

  const draftOf = (state: PushReply['providers'][number]): PushDraft =>
    drafts[state.provider] ?? { enabled: state.enabled, values: state.values, secrets: {} };
  const changed = reply.providers.filter((state) => {
    const draft = draftOf(state);
    return (
      draft.enabled !== state.enabled ||
      Object.values(draft.secrets).some((secret) => secret !== '') ||
      reply.fields[state.provider].plain.some(
        (key) => plain(draft.values[key]) !== plain(state.values[key]),
      )
    );
  });

  /** One at a time, as the server takes them. One refused keeps its edits; the others are saved. */
  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const saved: PushProviderKey[] = [];
    const refused: string[] = [];
    for (const state of changed) {
      const { enabled, values, secrets } = draftOf(state);
      try {
        await mobileApi.savePush(state.provider, { enabled, values: { ...values, ...secrets } });
        saved.push(state.provider);
      } catch (cause) {
        refused.push(
          `${t(PROVIDER_LABELS[state.provider])}: ${errorText(cause, t('mobile.error.save'))}`,
        );
      }
    }
    try {
      setReply(await mobileApi.push());
    } catch (cause) {
      refused.push(errorText(cause, t('mobile.error.load')));
    }
    setDrafts((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !saved.includes(key as PushProviderKey)),
      ),
    );
    if (saved.length > 0) {
      setNotice(
        saved.map((key) => t('mobile.push.saved', { provider: t(PROVIDER_LABELS[key]) })).join(' '),
      );
    }
    if (refused.length > 0) setError(refused.join(' '));
    setBusy(false);
  }

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={changed.length > 0}
          busy={busy}
          onDiscard={() => setDrafts({})}
          onSave={() => void save()}
        />
      )}
      <Outcome error={error} notice={notice} />
      {reply.providers.map((state) => {
        const draft = draftOf(state);
        const edit = (patch: Partial<PushDraft>): void =>
          setDrafts((current) => ({ ...current, [state.provider]: { ...draft, ...patch } }));
        const name = (key: string): string => {
          const label = FIELD_LABELS[key];
          return label === undefined ? key : t(label);
        };
        const fields = reply.fields[state.provider];

        return (
          <SettingsGroup
            key={state.provider}
            title={<T k={PROVIDER_LABELS[state.provider]} />}
            subtitle={<T k="mobile.push.note" />}
            action={
              <T k="mobile.push.devices" vars={{ count: reply.devices[state.provider] ?? 0 }} />
            }
          >
            <SettingRow label={<T k="mobile.push.enable" />}>
              <Switch
                checked={draft.enabled}
                disabled={!editable}
                label={`${t('mobile.push.enable')}: ${t(PROVIDER_LABELS[state.provider])}`}
                onChange={(enabled) => edit({ enabled })}
              />
            </SettingRow>
            {fields.plain.map((key) => (
              <SettingRow key={key} label={name(key)}>
                {key === 'sandbox' ? (
                  <Switch
                    checked={draft.values[key] === true}
                    disabled={!editable}
                    label={name(key)}
                    onChange={(checked) => edit({ values: { ...draft.values, [key]: checked } })}
                  />
                ) : (
                  <TextControl
                    label={name(key)}
                    autoComplete="off"
                    value={typeof draft.values[key] === 'string' ? draft.values[key] : ''}
                    disabled={!editable}
                    onChange={(event) =>
                      edit({ values: { ...draft.values, [key]: event.target.value } })
                    }
                  />
                )}
              </SettingRow>
            ))}
            {fields.secret.map((key) => (
              <SettingRow key={key} label={name(key)}>
                <SecretControl
                  label={name(key)}
                  value={draft.secrets[key] ?? ''}
                  disabled={!editable}
                  stored={state.secretsSet[key] === true}
                  storedText={t('mobile.push.secretSet')}
                  onChange={(value) => edit({ secrets: { ...draft.secrets, [key]: value } })}
                />
              </SettingRow>
            ))}
          </SettingsGroup>
        );
      })}
    </>
  );
}
