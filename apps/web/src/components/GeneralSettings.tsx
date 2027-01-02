import { Loader2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import type { LabelKey } from '@attendance/shared';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { VENDOR_LABELS, formatterLocale } from '../lib/operations-api';
import { asText, settingsApi, type BrandingSlot, type SettingsPayload } from '../lib/settings-api';
import { T, TEnum, useLabels } from '../lib/translation';
import { Spinner, formatBytes, useSettings } from '../pages/SettingsPage';
import { Feedback } from './Dialog';
import { InfoTip } from './InfoTip';

/**
 * Tetapan › Umum.
 *
 * One sheet: the name of each group on the left, its fields on the right in three columns that
 * line up from the first row to the last. Explanations live behind the "i" beside a label rather
 * than under it — the page had grown more explanation than settings.
 */

const FIELD =
  'h-9 w-full rounded-[1px] border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500';
const COLUMNS = 'grid gap-x-6 gap-y-4 lg:grid-cols-3';

const DATE_PATTERNS = ['DD/MM/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'] as const;

interface Form {
  name: string;
  dateFormat: string;
  timeFormat: string;
  weekStart: string;
  dedupSeconds: string;
}

function formFrom(data: SettingsPayload): Form {
  return {
    name: asText(data.values['organisation.name']),
    dateFormat: asText(data.values['organisation.dateFormat'], 'DD/MM/YYYY'),
    timeFormat: asText(data.values['organisation.timeFormat'], '24'),
    weekStart: asText(data.values['organisation.weekStart'], '1'),
    dedupSeconds: asText(data.values['attendance.dedupWindowSeconds'], '60'),
  };
}

export function GeneralSettings({ actions }: { actions: HTMLElement | null }): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const { data, error, busy, reload, save } = useSettings();
  const [form, setForm] = useState<Form | null>(null);
  const stored = useRef<Form | null>(null);

  useEffect(() => {
    if (!data) return;
    const next = formFrom(data);
    const before = stored.current;
    stored.current = next;
    /*
      Uploading a logo reloads the page's data too. Only the fields that still hold what was
      stored are refreshed, so a name somebody is halfway through typing survives the upload.
    */
    setForm((current) => {
      if (current === null || before === null) return next;
      const merged = { ...next };
      for (const key of Object.keys(next) as Array<keyof Form>) {
        if (current[key] !== before[key]) merged[key] = current[key];
      }
      return merged;
    });
  }, [data]);

  if (!data || form === null) {
    return error !== null ? (
      <div className="p-6">
        <Feedback error={error} />
      </div>
    ) : (
      <Spinner />
    );
  }

  const editable = can('settings.general', 'edit');
  const saved = formFrom(data);
  const dirty = (Object.keys(saved) as Array<keyof Form>).some((key) => saved[key] !== form[key]);
  const complete = form.dedupSeconds !== '';
  const change = (patch: Partial<Form>): void => setForm({ ...form, ...patch });
  const limit = formatBytes(data.environment.maxUploadBytes);
  const pictureRules = `${t('settings.upload.hint')} ${t('settings.branding.formats.refusal')}, ${limit}.`;

  return (
    <>
      {actions !== null &&
        editable &&
        createPortal(
          dirty ? (
            <>
              {!complete && (
                <span role="status" className="text-[13px] text-rose-700">
                  <T k="settings.state.invalid" />
                </span>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => setForm(saved)}
                className="h-9 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
              >
                <T k="settings.discard" />
              </button>
              <button
                type="button"
                disabled={busy || !complete}
                onClick={() =>
                  void save({
                    'organisation.name': form.name,
                    'organisation.dateFormat': form.dateFormat,
                    'organisation.timeFormat': form.timeFormat,
                    'organisation.weekStart': form.weekStart,
                    'attendance.dedupWindowSeconds': Number(form.dedupSeconds),
                  })
                }
                className="bg-brand-700 inline-flex h-9 items-center gap-2 rounded-[1px] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                <T k="settings.save" />
              </button>
            </>
          ) : (
            <span role="status" className="text-[13px] text-slate-500">
              <T k="settings.state.saved" />
            </span>
          ),
          actions,
        )}

      {error !== null && (
        <div className="px-6 pt-4">
          <Feedback error={error} />
        </div>
      )}

      <Row title="settings.org.group">
        <div className={COLUMNS}>
          <Field id="org-name" label="settings.org.name" help={t('settings.org.name.hint')} wide>
            <input
              id="org-name"
              value={form.name}
              onChange={(event) => change({ name: event.target.value })}
              placeholder={t('settings.org.name.placeholder')}
              disabled={!editable}
              className={FIELD}
            />
          </Field>
          <Field id="dedup" label="settings.dedup.label" help={t('settings.dedup.hint')}>
            <div className="flex items-center gap-2">
              <input
                id="dedup"
                inputMode="numeric"
                value={form.dedupSeconds}
                onChange={(event) => change({ dedupSeconds: event.target.value.replace(/\D/g, '') })}
                disabled={!editable}
                className={cn(FIELD, 'max-w-20')}
              />
              <span className="text-[13px] text-slate-500">
                <T k="settings.dedup.unit" />
              </span>
            </div>
          </Field>
        </div>
      </Row>

      <Row
        title="settings.datetime.group"
        help={`${t('settings.datetime.subtitle')} ${t('settings.datetime.note')}`}
      >
        <div className={COLUMNS}>
          <Field id="date-format" label="settings.dateFormat.label">
            {/* The pattern is the stored value, so it is shown as it is in every language. */}
            <select
              id="date-format"
              value={form.dateFormat}
              onChange={(event) => change({ dateFormat: event.target.value })}
              disabled={!editable}
              className={FIELD}
            >
              {DATE_PATTERNS.map((pattern) => (
                <option key={pattern} value={pattern}>
                  {pattern}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="settings.timeFormat.label"
            help={`${t('settings.timeFormat.hint')} ${t('settings.timeFormat.note')}`}
          >
            <div
              role="group"
              aria-label={t('settings.timeFormat.label')}
              className="grid h-9 grid-cols-2 gap-0.5 rounded-[1px] bg-slate-100 p-[3px]"
            >
              {(
                [
                  ['24', 'settings.datetime.clock24'],
                  ['12', 'settings.datetime.clock12'],
                ] as const
              ).map(([value, key]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.timeFormat === value}
                  disabled={!editable}
                  onClick={() => change({ timeFormat: value })}
                  className={cn(
                    'rounded-[1px] text-sm font-medium',
                    form.timeFormat === value
                      ? 'text-brand-700 bg-white shadow-sm'
                      : 'text-slate-600 enabled:hover:text-slate-900',
                  )}
                >
                  <T k={key} />
                </button>
              ))}
            </div>
          </Field>
          <Field id="week-start" label="settings.weekStart.label">
            <select
              id="week-start"
              value={form.weekStart}
              onChange={(event) => change({ weekStart: event.target.value })}
              disabled={!editable}
              className={FIELD}
            >
              {/* Day names come from the shared weekday map, keyed by `getUTCDay()`. */}
              <option value="1">{t('weekday.1')}</option>
              <option value="0">{t('weekday.0')}</option>
            </select>
          </Field>
        </div>
        <p className="mt-3 text-[13px] text-slate-500">
          <T
            k="settings.datetime.example"
            vars={{
              sample: (
                <span className="font-medium text-slate-800">
                  {sampleOf(form.dateFormat, form.timeFormat === '12')}
                </span>
              ),
            }}
          />
        </p>
      </Row>

      <Row title="settings.branding.group">
        <div className={COLUMNS}>
          <Field
            label="settings.branding.logo"
            help={`${t('settings.branding.logo.hint')} ${pictureRules}`}
            wide
          >
            <Picture
              slot="logo"
              label={t('settings.branding.logo')}
              current={data.branding.logo}
              maxBytes={data.environment.maxUploadBytes}
              editable={editable}
              onChanged={reload}
            />
          </Field>
          <Field
            label="settings.branding.favicon"
            help={`${t('settings.branding.favicon.hint')} ${pictureRules}`}
          >
            <Picture
              slot="favicon"
              label={t('settings.branding.favicon')}
              current={data.branding.favicon}
              maxBytes={data.environment.maxUploadBytes}
              editable={editable}
              onChanged={reload}
            />
          </Field>
        </div>
      </Row>

      {/* Fixed at deploy time, or set on another screen: shown, never editable here. */}
      <Row title="settings.server.group" help={t('settings.env.subtitle')}>
        <div className={COLUMNS}>
          <Fact label="settings.env.timezone" value={data.environment.timezone} />
          <Fact
            label="settings.env.driftWarn"
            help={t('settings.server.clock.hint')}
            value={`${String(data.environment.driftWarnSeconds)} ${t('settings.dedup.unit')}`}
          />
          <Fact
            label="settings.env.require2fa"
            help={data.environment.requireAdmin2fa ? undefined : t('settings.env.twoFactorOptional')}
            value={t(
              data.environment.requireAdmin2fa
                ? 'settings.server.twoFactor.on'
                : 'settings.server.twoFactor.off',
            )}
          />
        </div>
      </Row>

      <Row title="settings.brands.group" help={t('settings.brands.hint')}>
        <Brands rows={data.environment.brands} />
      </Row>
    </>
  );
}

// ---------------------------------------------------------------------------

function Row({
  title,
  help,
  children,
}: {
  title: LabelKey;
  help?: string;
  children: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  return (
    <section className="grid gap-x-6 gap-y-3 border-t border-slate-200 px-4 py-5 first:border-t-0 md:px-6 xl:grid-cols-[180px_minmax(0,1fr)]">
      <h2 className="flex h-6 items-center gap-0.5 text-sm font-semibold text-slate-800">
        <T k={title} />
        {help !== undefined && <InfoTip label={t(title)} text={help} />}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Field({
  id,
  label,
  help,
  wide,
  children,
}: {
  /** Omitted for a control that names itself, such as a button group or a picture. */
  id?: string;
  label: LabelKey;
  help?: string;
  wide?: boolean;
  children: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  return (
    <div className={cn('min-w-0', wide === true && 'lg:col-span-2')}>
      <div className="mb-1 flex min-h-6 items-center gap-0.5 text-[13px] font-medium text-slate-700">
        {id !== undefined ? (
          <label htmlFor={id}>
            <T k={label} />
          </label>
        ) : (
          <span>
            <T k={label} />
          </span>
        )}
        {help !== undefined && <InfoTip label={t(label)} text={help} />}
      </div>
      {children}
    </div>
  );
}

function Fact({ label, help, value }: { label: LabelKey; help?: string | undefined; value: string }): ReactNode {
  const { t } = useLabels();
  return (
    <div className="min-w-0">
      <p className="flex min-h-6 items-center gap-0.5 text-[13px] text-slate-500">
        <T k={label} />
        {help !== undefined && <InfoTip label={t(label)} text={help} />}
      </p>
      <p className="text-sm break-words text-slate-800">{value}</p>
    </div>
  );
}

function Brands({ rows }: { rows: SettingsPayload['environment']['brands'] }): ReactNode {
  const { t } = useLabels();
  const none = t('settings.brands.none');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px] whitespace-nowrap">
        <thead>
          <tr className="text-slate-500">
            {(
              [
                'settings.brands.name',
                'settings.brands.status',
                'settings.brands.path',
                'settings.brands.scans',
                'settings.brands.clock',
              ] as const
            ).map((key) => (
              <th key={key} scope="col" className="pr-4 pb-2 font-medium">
                <T k={key} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ vendor, link }) => (
            <tr
              key={vendor}
              className={cn(
                'border-t border-slate-200 *:py-2.5 *:pr-4',
                link === null ? 'text-slate-500' : 'text-slate-800',
              )}
            >
              <td className="font-medium text-slate-800">
                <TEnum k={VENDOR_LABELS[vendor]} fallback={vendor} />
              </td>
              <td>
                <T k={link === null ? 'settings.brands.unsupported' : 'settings.brands.supported'} />
              </td>
              <td>{link?.path ?? none}</td>
              <td>
                {link === null
                  ? none
                  : t(
                      link.delivery === 'reconciled'
                        ? 'settings.brands.reconciled'
                        : 'settings.brands.pushed',
                      { seconds: link.seconds },
                    )}
              </td>
              <td>
                {link === null
                  ? none
                  : t(link.readsClock ? 'settings.brands.clock.yes' : 'settings.brands.clock.no')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Now, written the way the chosen formats will write it. */
function sampleOf(pattern: string, hour12: boolean): string {
  const now = new Date();
  const locale = formatterLocale();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  const date =
    pattern === 'YYYY-MM-DD'
      ? `${year}-${month}-${day}`
      : pattern === 'DD MMM YYYY'
        ? `${day} ${now.toLocaleDateString(locale, { month: 'short' })} ${year}`
        : `${day}/${month}/${year}`;
  return `${date}, ${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12 })}`;
}

// ---------------------------------------------------------------------------

/**
 * One picture. The box is the button: pressing it chooses a file, and choosing one saves it.
 *
 * Saved on selection rather than with the form. A file input holds a handle to something on the
 * operator's disk, and carrying it through a save that might fail for an unrelated field is how
 * an upload silently does not happen.
 *
 * Deleting asks nothing first, because it can be taken back: the picture is read into memory
 * before it is removed, and Undo uploads it again. If it cannot be read, it is not removed.
 */
function Picture({
  slot,
  label,
  current,
  maxBytes,
  editable,
  onChanged,
}: {
  slot: 'logo' | 'favicon';
  label: string;
  current: BrandingSlot;
  maxBytes: number;
  editable: boolean;
  onChanged: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<LabelKey | null>(null);
  const [removed, setRemoved] = useState<File | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const shown = current.set && current.url !== null;

  async function run(work: () => Promise<void>, fallback: LabelKey): Promise<void> {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await work();
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(fallback));
    } finally {
      setBusy(false);
    }
  }

  const upload = (file: File): Promise<void> =>
    run(async () => {
      // Checked here as well as on the server, so a 4 MB photo is refused before it is sent.
      if (file.size > maxBytes) {
        throw new Error(
          t('settings.upload.tooLarge', { size: formatBytes(file.size), limit: formatBytes(maxBytes) }),
        );
      }
      await settingsApi.uploadBranding(slot, file);
      setRemoved(null);
      setDone('settings.upload.done');
    }, 'settings.upload.error');

  const remove = (): Promise<void> =>
    run(async () => {
      const response = await fetch(current.url!, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(t('app.error.remove'));
      const copy = await response.blob();
      await settingsApi.removeBranding(slot);
      setRemoved(new File([copy], slot, { type: copy.type }));
      setDone('settings.upload.deleted');
    }, 'app.error.remove');

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="relative shrink-0">
        <button
          type="button"
          disabled={!editable || busy}
          onClick={() => input.current?.click()}
          aria-label={t('settings.upload.pick', { label })}
          className={cn(
            'grid h-14 place-items-center overflow-hidden rounded-[1px] border p-2 text-slate-500',
            slot === 'logo' ? 'w-50' : 'w-14',
            shown ? 'border-slate-300 bg-white' : 'border-dashed border-slate-400 bg-slate-50',
            editable && !busy && 'hover:border-brand-600 hover:text-brand-700 cursor-pointer',
          )}
        >
          {busy ? (
            <Loader2 className="size-5 animate-spin" aria-label={t('settings.upload.busy')} />
          ) : shown ? (
            <img
              src={current.url!}
              alt={t('settings.upload.currentAlt', { label })}
              className="max-h-10 max-w-full object-contain"
            />
          ) : (
            <Upload className="size-5" aria-hidden />
          )}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/x-icon,.ico"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Reset so choosing the same file twice still fires a change.
            event.target.value = '';
            if (file) void upload(file);
          }}
          className="hidden"
        />
        {shown && editable && !busy && (
          <button
            type="button"
            onClick={() => void remove()}
            aria-label={t('settings.upload.delete', { label })}
            title={t('settings.upload.delete', { label })}
            className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm after:absolute after:-inset-1 hover:border-rose-600 hover:bg-rose-600 hover:text-white"
          >
            <X className="size-3" strokeWidth={3} aria-hidden />
          </button>
        )}
      </div>

      <span role="status" className="text-[13px] text-slate-500">
        {done !== null && <T k={done} />}
      </span>
      {removed !== null && !shown && !busy && (
        <button
          type="button"
          onClick={() => void upload(removed)}
          className="text-brand-700 -ml-2 text-[13px] font-medium hover:underline"
        >
          <T k="settings.upload.undo" />
        </button>
      )}
      {error !== null && (
        <p role="alert" className="w-full text-[13px] text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
