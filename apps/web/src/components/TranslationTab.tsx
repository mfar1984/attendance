import {
  ArrowLeft,
  Ban,
  CircleCheck,
  Languages,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { LabelBadge, T, useLabels, useTranslation } from '../lib/translation';
import {
  translationApi,
  type TranslationLabel,
  type TranslationLabelsPayload,
  type TranslationLocale,
  type TranslationLocalesPayload,
} from '../lib/settings-api';
import { Spinner } from '../pages/SettingsPage';
import { Switch } from './ChannelForm';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import {
  FIELD,
  Field,
  IconAction,
  Outcome,
  Row,
  SaveBar,
  SheetButton,
  SheetTable,
  type SheetProps,
} from './SettingsSheet';
import { Field as DialogField } from './ui';

/**
 * Interface wording.
 *
 * Two views in one tab: the list of languages, and the editor for one of them. The editor replaces
 * the list rather than expanding a row — it is a column of inputs, one per label, and eventually
 * there will be hundreds.
 *
 * Malay is the source, not a translation of itself. Its wording lives in the code, so the editor
 * refuses to open for it: a stored Malay copy would be a second place the wording is defined, and
 * it would win over any later correction made in the source.
 */
export function TranslationTab({ actions }: SheetProps): ReactNode {
  const [editing, setEditing] = useState<string | null>(null);

  return editing === null ? (
    <LocaleList onOpen={setEditing} />
  ) : (
    <LabelEditor actions={actions} code={editing} onBack={() => setEditing(null)} />
  );
}

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------

function LocaleList({ onOpen }: { onOpen: (code: string) => void }): ReactNode {
  const { can, refreshDisplay } = useAuth();
  const { t } = useLabels();
  const { showNumbers, setShowNumbers } = useTranslation();
  const [data, setData] = useState<TranslationLocalesPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<TranslationLocale | null>(null);
  const [removing, setRemoving] = useState<TranslationLocale | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await translationApi.locales());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.error.load'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function setActive(locale: TranslationLocale, active: boolean): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await translationApi.updateLocale(locale.code, { active });
      setNotice(
        t(active ? 'translation.notice.enabled' : 'translation.notice.disabled', {
          name: locale.name,
        }),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.error.status'));
    }
  }

  async function makeDefault(locale: TranslationLocale): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await translationApi.updateLocale(locale.code, { isDefault: true });
      // The session carries the default, so refreshing it is what makes the change real for this
      // browser rather than only in the table.
      await refreshDisplay();
      setNotice(t('translation.notice.default', { name: locale.name }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.error.default'));
    }
  }

  if (data === null) return error !== null ? <Outcome error={error} /> : <Spinner />;

  const editable = can('settings.translation', 'edit');

  return (
    <>
      <Outcome error={error} notice={notice} />

      <Row
        title="translation.count"
        vars={{ count: data.locales.length }}
        help={`${t('translation.subtitle')} ${t('translation.note.fallback')}`}
        {...(editable
          ? {
              action: (
                <SheetButton onClick={() => setAdding(true)}>
                  <T k="translation.action.add" />
                </SheetButton>
              ),
            }
          : {})}
      >
        <SheetTable
          columns={[
            { label: 'translation.column.language' },
            { label: 'translation.column.code', className: 'w-20' },
            { label: 'translation.column.translated', className: 'w-44' },
            { label: 'panel.column.status', className: 'w-36' },
            { label: 'panel.column.actions', className: 'w-44 text-right' },
          ]}
        >
          {data.locales.map((locale) => (
            <LocaleRow
              key={locale.code}
              locale={locale}
              total={data.labelCount}
              editable={editable}
              onOpen={() => onOpen(locale.code)}
              onDefault={() => void makeDefault(locale)}
              onRename={() => setRenaming(locale)}
              onActive={(active) => void setActive(locale, active)}
              onRemove={() => setRemoving(locale)}
            />
          ))}
        </SheetTable>
      </Row>

      {/* A setting of this browser tab, not of the installation, so it has nothing to save. */}
      <Row title="translation.numbers.group">
        <Field label="translation.numbers.label" help={t('translation.numbers.hint')}>
          <div className="flex min-h-9 flex-wrap items-center gap-x-6 gap-y-2">
            <Switch
              checked={showNumbers}
              onChange={setShowNumbers}
              label={t(showNumbers ? 'translation.numbers.state.on' : 'translation.numbers.state.off')}
            />
          </div>
        </Field>
        {showNumbers && (
          /*
            The three badges are specimens, so they travel as nodes inside one sentence. Split into
            fragments, a translator could not reorder the clauses around them.
          */
          <p className="mt-2 max-w-3xl text-[13px] text-slate-500">
            <T
              k="translation.numbers.legend"
              vars={{
                source: <LabelBadge tone="source">#1</LabelBadge>,
                translated: <LabelBadge tone="translated">#1</LabelBadge>,
                unregistered: <LabelBadge tone="unregistered">#–</LabelBadge>,
              }}
            />
          </p>
        )}
      </Row>

      {adding && (
        <LocaleDialog
          onClose={() => setAdding(false)}
          onSaved={(name) => {
            setAdding(false);
            setNotice(t('translation.notice.added', { name }));
            void load();
          }}
        />
      )}

      {renaming !== null && (
        <RenameDialog
          locale={renaming}
          onClose={() => setRenaming(null)}
          onSaved={() => {
            setRenaming(null);
            void load();
          }}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="translation.remove.title" vars={{ name: removing.name }} />}
          titleText={t('translation.remove.title', { name: removing.name })}
          description={
            removing.translated > 0 ? (
              <>
                <T k="translation.remove.withTranslations" vars={{ count: removing.translated }} />{' '}
                <T k="translation.remove.hint" />
              </>
            ) : (
              <T k="translation.remove.empty" />
            )
          }
          onConfirm={async () => {
            const outcome = await translationApi.removeLocale(removing.code);
            setRemoving(null);
            setError(null);
            setNotice(
              outcome.removed > 0
                ? t('translation.notice.removed.withTranslations', {
                    name: removing.name,
                    count: outcome.removed,
                  })
                : t('translation.notice.removed', { name: removing.name }),
            );
            await load();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/**
 * One language. Every action stays in its place whichever row it is: one that cannot be taken is
 * greyed, and its tooltip says why, rather than being left out and moving the others along.
 */
function LocaleRow({
  locale,
  total,
  editable,
  onOpen,
  onDefault,
  onRename,
  onActive,
  onRemove,
}: {
  locale: TranslationLocale;
  total: number;
  editable: boolean;
  onOpen: () => void;
  onDefault: () => void;
  onRename: () => void;
  onActive: (active: boolean) => void;
  onRemove: () => void;
}): ReactNode {
  const { t } = useLabels();
  const complete = locale.isSource || locale.translated >= total;

  return (
    <tr>
      <td className="whitespace-nowrap">
        <button type="button" onClick={onOpen} className="hover:text-brand-700 font-medium hover:underline">
          {locale.name}
        </button>
        {locale.isDefault && (
          <span className="ml-2 text-slate-500">
            <T k="translation.row.default" />
          </span>
        )}
      </td>
      <td>{locale.code}</td>
      <td className="whitespace-nowrap tabular-nums">
        {locale.isSource ? (
          <T k="translation.row.all" vars={{ count: total }} />
        ) : (
          <T k="translation.row.progress" vars={{ translated: locale.translated, total }} />
        )}
      </td>
      <td className="whitespace-nowrap">
        <span className={locale.active ? undefined : 'text-slate-500'}>
          <T k={locale.active ? 'app.status.active' : 'app.status.inactive'} />
        </span>
        {/* Switched on while incomplete: the screen is half one language, half another. */}
        {locale.active && !complete && (
          <span className="ml-2 text-rose-700">
            <T k="translation.row.incomplete" />
          </span>
        )}
      </td>
      <td>
        <span className="flex justify-end">
          <IconAction
            label={
              locale.isSource
                ? t('translation.row.viewSource')
                : t('translation.row.edit', { name: locale.name })
            }
            onClick={onOpen}
          >
            <Languages className="size-4" aria-hidden />
          </IconAction>
          {editable && (
            <>
              {/* An inactive language cannot be the default: the default is what every user opens. */}
              <IconAction
                label={
                  locale.isDefault
                    ? t('translation.row.alreadyDefault', { name: locale.name })
                    : !locale.active
                      ? t('translation.row.needsActive')
                      : t('translation.row.makeDefault', { name: locale.name })
                }
                disabled={locale.isDefault || !locale.active}
                onClick={onDefault}
              >
                <Star className={cn('size-4', locale.isDefault && 'fill-current')} aria-hidden />
              </IconAction>
              <IconAction
                label={t(
                  locale.isSource ? 'translation.row.sourceNameLocked' : 'translation.row.rename',
                )}
                disabled={locale.isSource}
                onClick={onRename}
              >
                <Pencil className="size-4" aria-hidden />
              </IconAction>
              <IconAction
                label={
                  locale.isSource
                    ? t('translation.row.sourceAlwaysActive')
                    : locale.isDefault
                      ? t('translation.row.defaultLocked')
                      : t(locale.active ? 'translation.row.disable' : 'translation.row.enable')
                }
                disabled={locale.isSource || (locale.isDefault && locale.active)}
                onClick={() => onActive(!locale.active)}
              >
                {locale.active ? (
                  <Ban className="size-4" aria-hidden />
                ) : (
                  <CircleCheck className="size-4" aria-hidden />
                )}
              </IconAction>
              <IconAction
                danger
                label={
                  locale.isSource
                    ? t('translation.row.sourceUndeletable')
                    : locale.isDefault
                      ? t('translation.row.defaultLocked')
                      : t('translation.row.remove', { name: locale.name })
                }
                disabled={locale.isSource || locale.isDefault}
                onClick={onRemove}
              >
                <Trash2 className="size-4" aria-hidden />
              </IconAction>
            </>
          )}
        </span>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------

function LocaleDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (name: string) => void;
}): ReactNode {
  const { t } = useLabels();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await translationApi.addLocale({ code: code.trim(), name: name.trim() });
      onSaved(name.trim());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.add.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="translation.add.title" />}
      titleText={t('translation.add.title')}
      description={<T k="translation.add.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        {/* The last block before the footer, so it carries the `pb-2`. Name first, then its code. */}
        <div className="grid items-start gap-4 pb-2 sm:grid-cols-[1fr_9rem]">
          <DialogField
            label={<T k="translation.field.name" />}
            hint={<T k="translation.field.name.hint" />}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('translation.field.name.placeholder')}
            autoFocus
          />
          <DialogField
            label={<T k="translation.field.code" />}
            hint={<T k="translation.field.code.hint" />}
            value={code}
            onChange={(event) => setCode(event.target.value.toLowerCase().replace(/[^a-z-]/g, ''))}
            placeholder={t('translation.field.code.placeholder')}
          />
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0 || code.trim().length < 2}
          submitLabel={<T k="translation.add.submit" />}
        />
      </div>
    </Dialog>
  );
}

function RenameDialog({
  locale,
  onClose,
  onSaved,
}: {
  locale: TranslationLocale;
  onClose: () => void;
  onSaved: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState(locale.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await translationApi.updateLocale(locale.code, { name: name.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.rename.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="translation.rename.title" vars={{ name: locale.name }} />}
      titleText={t('translation.rename.title', { name: locale.name })}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        {/* The last block before the footer, so it carries the `pb-2`. The code is the key and part
            of the URL, so it is shown but not editable. */}
        <div className="grid items-start gap-4 pb-2 sm:grid-cols-[1fr_9rem]">
          <DialogField
            label={<T k="translation.field.name" />}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
          <DialogField
            label={<T k="translation.field.code.short" />}
            hint={<T k="translation.field.code.locked" />}
            value={locale.code}
            readOnly
          />
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0 || name.trim() === locale.name}
        />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

/**
 * One language's wording, one row per label.
 *
 * Label on the left, input on the right — the same shape as every other settings form here, so a
 * long column of these reads as a form rather than as a spreadsheet.
 *
 * The label id is shown beside each row. It is the number an operator can write down and quote,
 * and it is assigned once per label key and never reused, so it stays the same when labels are
 * added.
 */
function LabelEditor({
  actions,
  code,
  onBack,
}: SheetProps & { code: string; onBack: () => void }): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [data, setData] = useState<TranslationLabelsPayload | null>(null);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const payload = await translationApi.labels(code);
      setData(payload);
      setDraft(Object.fromEntries(payload.labels.map((label) => [label.id, label.text])));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('translation.editor.error.load'));
    }
  }, [code, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    if (data === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const outcome = await translationApi.saveLabels(
        code,
        // Only what changed. There are thousands of labels and the server takes two thousand at once.
        data.labels
          .filter((label) => (draft[label.id] ?? '') !== label.text)
          .map((label) => ({ id: label.id, text: draft[label.id] ?? '' })),
      );
      setNotice(
        outcome.cleared > 0
          ? t('translation.editor.saved.cleared', {
              count: outcome.written,
              cleared: outcome.cleared,
            })
          : t('translation.editor.saved', { count: outcome.written }),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  if (data === null) return error !== null ? <Outcome error={error} /> : <Spinner />;

  const editable = can('settings.translation', 'edit') && !data.locale.isSource;
  const dirty = data.labels.some((label) => (draft[label.id] ?? '') !== label.text);
  const done = data.labels.filter((label) => (draft[label.id] ?? '').trim().length > 0).length;

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={dirty}
          busy={busy}
          onDiscard={() =>
            setDraft(Object.fromEntries(data.labels.map((entry) => [entry.id, entry.text])))
          }
          onSave={() => void save()}
        />
      )}

      <Outcome error={error} notice={notice} />

      <section className="px-4 py-5 md:px-6">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <SheetButton onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden />
            <T k="translation.editor.back" />
          </SheetButton>
          <h2 className="flex items-center gap-0.5 text-sm font-semibold text-slate-800">
            {data.locale.name}
            <InfoTip
              label={data.locale.name}
              text={
                data.locale.isSource
                  ? t('translation.editor.subtitle.source')
                  : [
                      t('translation.editor.subtitle'),
                      t('translation.editor.group.subtitle'),
                      t('translation.editor.hint'),
                    ].join(' ')
              }
            />
          </h2>
          <span className="text-[13px] text-slate-500 tabular-nums">
            <T k="translation.editor.progress" vars={{ done, total: data.labels.length }} />
          </span>
        </div>

        {data.labels.map((label) => (
          <LabelRow
            key={label.id}
            label={label}
            value={draft[label.id] ?? ''}
            editable={editable}
            onChange={(text) => setDraft((current) => ({ ...current, [label.id]: text }))}
          />
        ))}
      </section>
    </>
  );
}

function LabelRow({
  label,
  value,
  editable,
  onChange,
}: {
  label: TranslationLabel;
  value: string;
  editable: boolean;
  onChange: (text: string) => void;
}): ReactNode {
  const { t } = useLabels();
  return (
    /*
      Number, then the source wording, then its translation, on one line. Nothing else. Where the
      label sits in the application is on the number's tooltip: with a column of these, printing it
      would push apart the two things being compared.
    */
    <div className="grid items-center gap-x-6 gap-y-1.5 border-t border-slate-200 py-2 lg:grid-cols-2">
      <p className="flex min-w-0 items-baseline gap-3 text-[13px] text-slate-800">
        <span
          title={label.context ?? undefined}
          className="w-11 shrink-0 text-right text-slate-500 tabular-nums"
        >
          {label.id}
        </span>
        <span className="min-w-0 break-words">{label.sourceText}</span>
      </p>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={!editable}
        placeholder={label.sourceText}
        aria-label={t('translation.editor.row.aria', { source: label.sourceText })}
        className={FIELD}
      />
    </div>
  );
}
