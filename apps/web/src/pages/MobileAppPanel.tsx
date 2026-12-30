import type { LabelKey } from '@attendance/shared';
import { Ban, Camera, Info, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  ChipBar,
  FilterRow,
  PanelBody,
  PanelFooter,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from '../components/RecordPanel';
import { Badge, Button, CheckCard, Field } from '../components/ui';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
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

const SCREEN = 'settings.users.mobile';
const PLATFORMS: Record<string, string> = { android: 'Android', ios: 'iOS' };

type Section = 'settings' | 'devices' | 'punches' | 'push';
const SECTIONS: Array<{ id: Section; label: LabelKey }> = [
  { id: 'settings', label: 'mobile.section.settings' },
  { id: 'devices', label: 'mobile.section.devices' },
  { id: 'punches', label: 'mobile.section.punches' },
  { id: 'push', label: 'mobile.section.push' },
];

const errorText = (cause: unknown, fallback: string): string => (cause instanceof Error ? cause.message : fallback);

/**
 * Tetapan › Pengguna › Aplikasi Telefon: the phone app's switches, the phones accounts are bound
 * to, punches that came from the app, and the push providers. Everything here starts off.
 */
export function MobileAppPanel(): ReactNode {
  const [section, setSection] = useState<Section>('settings');
  const { t } = useLabels();
  return (
    <>
      <PanelBody className="pb-0">
        <div role="tablist" aria-label={t('mobile.tab')} className="flex flex-wrap gap-2">
          {SECTIONS.map((entry) => (
            <Button
              key={entry.id}
              role="tab"
              aria-selected={section === entry.id}
              variant={section === entry.id ? 'primary' : 'ghost'}
              className="px-3 py-1.5"
              onClick={() => setSection(entry.id)}
            >
              <T k={entry.label} />
            </Button>
          ))}
        </div>
      </PanelBody>
      {section === 'settings' && <SettingsSection />}
      {section === 'devices' && <DevicesSection />}
      {section === 'punches' && <PunchesSection />}
      {section === 'push' && <PushSection />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const NUMBER_FIELDS: Array<{ key: MobileNumberKey; label: LabelKey }> = [
  { key: 'accessTtlMinutes', label: 'mobile.settings.accessTtlMinutes' },
  { key: 'refreshTtlDays', label: 'mobile.settings.refreshTtlDays' },
  { key: 'minAccuracyM', label: 'mobile.settings.minAccuracyM' },
  { key: 'offlineMaxAgeHours', label: 'mobile.settings.offlineMaxAgeHours' },
  { key: 'futureToleranceSeconds', label: 'mobile.settings.futureToleranceSeconds' },
  { key: 'clockDriftWarnSeconds', label: 'mobile.settings.clockDriftWarnSeconds' },
  { key: 'maxSpeedKmh', label: 'mobile.settings.maxSpeedKmh' },
  { key: 'selfieRetentionDays', label: 'mobile.settings.selfieRetentionDays' },
];

function SettingsSection(): ReactNode {
  const [reply, setReply] = useState<MobileSettingsReply | null>(null);
  const [draft, setDraft] = useState<MobileSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const editable = can(SCREEN, 'edit');

  const load = useCallback(async () => {
    try {
      const next = await mobileApi.settings();
      setReply(next);
      setDraft(next.settings);
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.load')));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    if (draft === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await mobileApi.saveSettings(draft);
      setReply(next);
      setDraft(next.settings);
      setNotice(t('mobile.settings.saved'));
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.save')));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (key: 'enabled' | 'selfieEnabled' | 'pushEnabled', title: LabelKey, hint: LabelKey) =>
    draft === null ? null : (
      <CheckCard
        checked={draft[key]}
        disabled={!editable}
        onChange={(checked) => setDraft({ ...draft, [key]: checked })}
        title={<T k={title} />}
        hint={<T k={hint} />}
      />
    );

  return (
    <>
      <PanelSection title={<T k="mobile.section.settings" />} subtitle={<T k="mobile.settings.subtitle" />} />
      <PanelBody className="space-y-4">
        <Feedback error={error} notice={notice} />
        <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
          <T k="mobile.settings.note" />
        </PanelNote>
        {draft !== null && reply !== null && (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              {toggle('enabled', 'mobile.settings.enabled', 'mobile.settings.enabled.hint')}
              {toggle('selfieEnabled', 'mobile.settings.selfieEnabled', 'mobile.settings.selfieEnabled.hint')}
              {toggle('pushEnabled', 'mobile.settings.pushEnabled', 'mobile.settings.pushEnabled.hint')}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {NUMBER_FIELDS.map((field) => {
                const rule = reply.rules[field.key];
                return (
                  <Field
                    key={field.key}
                    type="number"
                    label={<T k={field.label} />}
                    min={rule.min}
                    max={rule.max}
                    value={String(draft[field.key])}
                    disabled={!editable}
                    hint={<T k="mobile.settings.range" vars={{ min: rule.min, max: rule.max }} />}
                    onChange={(event) => setDraft({ ...draft, [field.key]: Number(event.target.value) })}
                  />
                );
              })}
            </div>
            {editable && (
              <div className="flex justify-end">
                <Button disabled={busy} onClick={() => void save()}>
                  <T k="mobile.settings.save" />
                </Button>
              </div>
            )}
          </>
        )}
      </PanelBody>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bound phones
// ---------------------------------------------------------------------------

function DevicesSection(): ReactNode {
  const [data, setData] = useState<Paged<BoundDeviceRow> | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<BoundDeviceRow | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useLabels();
  const { can } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await mobileApi.devices({ search: search.trim(), page, pageSize }));
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.load')));
    } finally {
      setLoading(false);
    }
  }, [search, page, pageSize, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(row: BoundDeviceRow): Promise<void> {
    setBusy(true);
    try {
      await mobileApi.revoke(row.accountId);
      setNotice(t('mobile.devices.revoked', { name: row.staff.fullName }));
      setRevoking(null);
      void load();
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.save')));
    } finally {
      setBusy(false);
    }
  }

  const rows = data?.rows ?? [];
  return (
    <>
      <PanelSection title={<T k="mobile.section.devices" />} subtitle={<T k="mobile.devices.subtitle" />} />
      <FilterRow
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('mobile.search')}
        dirty={search.length > 0}
        onReset={() => setSearch('')}
      />
      <PanelBody className="space-y-2 pb-0">
        <Feedback error={error} notice={notice} />
        <PanelNote icon={<Smartphone className="size-3.5" aria-hidden />}>
          <T k="mobile.devices.note" />
        </PanelNote>
      </PanelBody>
      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="mobile.devices.empty" />}
        columns={[
          { header: <T k="mobile.column.staff" /> },
          { header: <T k="mobile.column.phone" />, width: 'w-48' },
          { header: <T k="mobile.column.lastSeen" />, width: 'w-40' },
          { header: <T k="mobile.column.state" />, width: 'w-32' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.accountId} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.staff.fullName}</span>
              <span className="block text-[11px] text-slate-400">
                {row.staff.employeeNo} · {row.email}
              </span>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">
              <span className="block">
                {row.platform === null ? '—' : (PLATFORMS[row.platform] ?? row.platform)} {row.appVersion ?? ''}
              </span>
              <span className="block font-mono text-[11px] text-slate-400">
                {row.deviceName ?? ''} {row.installation ?? ''}
              </span>
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap text-slate-500">
              {row.lastSeenAt === null ? '—' : formatDateTime(row.lastSeenAt)}
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={row.signedIn ? 'success' : 'neutral'}>
                <T k={row.signedIn ? 'mobile.devices.signedIn' : 'mobile.devices.signedOut'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5 pr-4">
              <RowActions>
                {can(SCREEN, 'suspend') && (
                  <RowAction
                    icon={<Ban className="size-4" aria-hidden />}
                    label={t('mobile.devices.revoke')}
                    tone="warn"
                    disabled={!row.signedIn}
                    onClick={() => setRevoking(row)}
                  />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      <PanelFooter
        shown={rows.length}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        generatedAt={data?.generatedAt ?? null}
        loading={loading}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onRefresh={() => void load()}
      />
      {revoking !== null && (
        <Dialog
          title={<T k="mobile.devices.revoke.title" vars={{ name: revoking.staff.fullName }} />}
          titleText={t('mobile.devices.revoke.title', { name: revoking.staff.fullName })}
          onClose={() => setRevoking(null)}
        >
          <p className="text-sm text-slate-600">
            <T k="mobile.devices.revoke.body" />
          </p>
          <DialogFooter
            onClose={() => setRevoking(null)}
            onSubmit={() => void revoke(revoking)}
            busy={busy}
            submitLabel={<T k="mobile.devices.revoke.submit" />}
          />
        </Dialog>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Punches from the app
// ---------------------------------------------------------------------------

function PunchesSection(): ReactNode {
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(
        await mobileApi.punches({
          search: search.trim(),
          flagged: flagged === 'flagged' ? '1' : flagged === 'clean' ? '0' : undefined,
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
  }, [search, flagged, page, pageSize, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = data?.rows ?? [];
  return (
    <>
      <PanelSection title={<T k="mobile.section.punches" />} subtitle={<T k="mobile.punches.subtitle" />} />
      <ChipBar
        active={flagged}
        onChange={(id) => {
          setFlagged(id);
          setPage(1);
        }}
        chips={[
          { id: 'flagged', label: <T k="mobile.punches.flagged" />, count: flagged === 'flagged' ? (data?.total ?? 0) : 0, dot: 'bg-amber-500' },
          { id: 'clean', label: <T k="mobile.punches.clean" />, count: flagged === 'clean' ? (data?.total ?? 0) : 0, dot: 'bg-emerald-500' },
        ]}
      />
      <FilterRow
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('mobile.search')}
        dirty={search.length > 0 || flagged !== undefined}
        onReset={() => {
          setSearch('');
          setFlagged(undefined);
        }}
      />
      <PanelBody className="space-y-2 pb-0">
        <Feedback error={error} />
        <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
          <T k="mobile.punches.note" />
        </PanelNote>
      </PanelBody>
      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="mobile.punches.empty" />}
        columns={[
          { header: <T k="mobile.column.staff" /> },
          { header: <T k="mobile.column.time" />, width: 'w-40' },
          { header: <T k="mobile.column.distance" />, width: 'w-32' },
          { header: <T k="mobile.column.flags" />, width: 'w-56' },
          { header: <T k="mobile.column.selfie" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className={cn('border-b border-slate-100', row.flags.length > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50/70')}>
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.staff.fullName}</span>
              <span className="block text-[11px] text-slate-400">{row.staff.employeeNo}</span>
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap text-slate-600">
              <span className="block">{formatDateTime(row.punchAt)}</span>
              {!row.counted && (
                <Badge tone="warning">
                  <T k="mobile.punches.notCounted" />
                </Badge>
              )}
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">
              {row.distanceM === null ? '—' : `${String(row.distanceM)} m`}
              {row.radiusM !== null && <span className="text-slate-400"> / {row.radiusM} m</span>}
              {row.accuracyM !== null && <span className="block text-[11px] text-slate-400">± {row.accuracyM} m</span>}
            </td>
            <td className="px-2 py-2.5">
              <span className="flex flex-wrap gap-1">
                {row.flags.map((flag) => {
                  const key = EXCEPTION_LABELS[flag];
                  return (
                    <Badge key={flag} tone="warning">
                      {key === undefined ? flag : <T k={key} />}
                    </Badge>
                  );
                })}
              </span>
            </td>
            <td className="px-2 py-2.5 pr-4">
              <RowActions>
                {row.selfie === 'stored' && maySeeSelfie && (
                  <RowAction
                    icon={<Camera className="size-4" aria-hidden />}
                    label={t('mobile.punches.viewSelfie')}
                    tone="edit"
                    onClick={() => setViewing(row)}
                  />
                )}
                {row.selfie === 'stored' && !maySeeSelfie && <Camera className="size-4 text-slate-300" aria-label={t('mobile.punches.hasSelfie')} />}
                {row.selfie === 'deleted' && (
                  <span className="text-[11px] text-slate-400">
                    <T k="mobile.punches.selfieDeleted" />
                  </span>
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      <PanelFooter
        shown={rows.length}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        generatedAt={data?.generatedAt ?? null}
        loading={loading}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onRefresh={() => void load()}
      />
      {viewing !== null && <SelfieDialog row={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

function SelfieDialog({ row, onClose }: { row: AppPunchRow; onClose: () => void }): ReactNode {
  const [log, setLog] = useState<Array<{ action: string; actorLabel: string; createdAt: string }>>([]);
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
    <Dialog title={<T k="mobile.selfie.title" vars={{ name }} />} titleText={t('mobile.selfie.title', { name })} onClose={onClose}>
      <div className="space-y-3">
        <img
          src={mobileApi.selfieUrl(row.id)}
          alt={t('mobile.selfie.title', { name })}
          className="mx-auto max-h-80 rounded-lg border border-slate-200"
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
                {formatDateTime(entry.createdAt)} · {actionLabel[entry.action] ? <T k={actionLabel[entry.action]!} /> : entry.action} ·{' '}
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

function PushSection(): ReactNode {
  const [reply, setReply] = useState<PushReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { t } = useLabels();

  const load = useCallback(async () => {
    try {
      setReply(await mobileApi.push());
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('mobile.error.load')));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PanelSection title={<T k="mobile.section.push" />} subtitle={<T k="mobile.push.subtitle" />} />
      <PanelBody className="space-y-3">
        <Feedback error={error} notice={notice} />
        <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
          <T k="mobile.push.note" />
        </PanelNote>
        {reply?.providers.map((state) => (
          <ProviderCard
            key={state.provider}
            state={state}
            fields={reply.fields[state.provider]}
            devices={reply.devices[state.provider] ?? 0}
            onSaved={(message) => {
              setNotice(message);
              setError(null);
              void load();
            }}
            onError={(message) => {
              setError(message);
              setNotice(null);
            }}
          />
        ))}
      </PanelBody>
    </>
  );
}

function ProviderCard({
  state,
  fields,
  devices,
  onSaved,
  onError,
}: {
  state: PushReply['providers'][number];
  fields: { plain: string[]; secret: string[] };
  devices: number;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}): ReactNode {
  const [enabled, setEnabled] = useState(state.enabled);
  const [values, setValues] = useState<Record<string, string | boolean | null>>(state.values);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { t } = useLabels();
  const { can } = useAuth();
  const editable = can(SCREEN, 'edit');

  async function save(): Promise<void> {
    setBusy(true);
    try {
      await mobileApi.savePush(state.provider, { enabled, values: { ...values, ...secrets } });
      setSecrets({});
      onSaved(t('mobile.push.saved', { provider: t(PROVIDER_LABELS[state.provider]) }));
    } catch (cause) {
      onError(errorText(cause, t('mobile.error.save')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">
          <T k={PROVIDER_LABELS[state.provider]} />
        </p>
        <span className="flex items-center gap-2 text-xs text-slate-500">
          <T k="mobile.push.devices" vars={{ count: devices }} />
          <Badge tone={state.enabled ? 'success' : 'neutral'}>
            <T k={state.enabled ? 'mobile.push.on' : 'mobile.push.off'} />
          </Badge>
        </span>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {fields.plain.map((key) =>
          key === 'sandbox' ? (
            <CheckCard
              key={key}
              checked={values[key] === true}
              disabled={!editable}
              onChange={(checked) => setValues({ ...values, [key]: checked })}
              title={<T k={FIELD_LABELS[key] ?? 'mobile.push.field.sandbox'} />}
            />
          ) : (
            <Field
              key={key}
              label={FIELD_LABELS[key] ? <T k={FIELD_LABELS[key]} /> : key}
              value={typeof values[key] === 'string' ? (values[key] as string) : ''}
              disabled={!editable}
              autoComplete="off"
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
            />
          ),
        )}
        {fields.secret.map((key) => (
          <Field
            key={key}
            type="password"
            label={FIELD_LABELS[key] ? <T k={FIELD_LABELS[key]} /> : key}
            value={secrets[key] ?? ''}
            disabled={!editable}
            autoComplete="new-password"
            placeholder={state.secretsSet[key] ? t('mobile.push.secretSet') : ''}
            onChange={(event) => setSecrets({ ...secrets, [key]: event.target.value })}
          />
        ))}
      </div>
      {editable && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <CheckCard checked={enabled} onChange={setEnabled} title={<T k="mobile.push.enable" />} />
          <Button disabled={busy} onClick={() => void save()}>
            <T k="mobile.push.save" />
          </Button>
        </div>
      )}
    </div>
  );
}
