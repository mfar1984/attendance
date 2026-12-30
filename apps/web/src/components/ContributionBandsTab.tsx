import type { LabelKey } from '@attendance/shared';
import { ChevronDown, ChevronRight, CircleCheck, ExternalLink, Info, Scale, TriangleAlert } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import { cn } from '../lib/cn';
import { payrollApi, type BandFigures, type ContributionBandsPayload } from '../lib/payroll-api';
import { T, useLabels } from '../lib/translation';
import { SettingRow, Switch } from './ChannelForm';
import { Feedback } from './Dialog';
import { PanelBody, PanelNote, PanelSection, RecordTable, SettingsGroup, SettingsStack } from './RecordPanel';
import { Badge, Field } from './ui';

const ringgit = (value: number): string =>
  `RM${value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const signed = (value: number): string => (value > 0 ? `+${ringgit(value)}` : value < 0 ? `−${ringgit(-value)}` : ringgit(0));

/** The note codes a payslip or a comparison row can carry, as label keys. */
export const STATUTORY_NOTE_LABELS: Record<string, LabelKey> = {
  noDob: 'pay.bands.note.noDob',
  noCitizenship: 'pay.bands.note.noCitizenship',
  joinedAfter55: 'pay.bands.note.joinedAfter55',
  joinedAfter57: 'pay.bands.note.joinedAfter57',
  foreignNoEis: 'pay.bands.note.foreignNoEis',
  categoryNotApplied: 'pay.bands.note.categoryNotApplied',
  noBandsSocso: 'pay.bands.note.noBandsSocso',
  noBandsEis: 'pay.bands.note.noBandsEis',
  noBandsLindung: 'pay.bands.note.noBandsLindung',
};

/** The example rows, in payslip order. */
const EXAMPLE_LINES: Array<{ key: keyof BandFigures; label: LabelKey; strong?: boolean }> = [
  { key: 'epfEmployee', label: 'pay.bands.line.epfEmployee' },
  { key: 'socsoEmployee', label: 'pay.bands.line.socsoEmployee' },
  { key: 'eisEmployee', label: 'pay.bands.line.eisEmployee' },
  { key: 'lindungEmployee', label: 'pay.bands.line.lindungEmployee' },
  { key: 'employeeTotal', label: 'pay.bands.line.employeeTotal', strong: true },
  { key: 'netPay', label: 'pay.bands.line.netPay', strong: true },
  { key: 'socsoEmployer', label: 'pay.bands.line.socsoEmployer' },
  { key: 'eisEmployer', label: 'pay.bands.line.eisEmployer' },
  { key: 'employerTotal', label: 'pay.bands.line.employerTotal', strong: true },
];

/**
 * The official contribution band tables: the switch, the comparison, and the tables themselves.
 *
 * The comparison comes before the switch on purpose: an administrator reads what changes for
 * whom, ticks "reviewed" by hand, and only then may turn the tables on. Nothing on this screen
 * ticks anything by itself.
 */
export function ContributionBandsTab(): ReactNode {
  const [month, setMonth] = useState('');
  const [payload, setPayload] = useState<ContributionBandsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openTables, setOpenTables] = useState<Set<string>>(new Set());
  const { t } = useLabels();

  const load = useCallback(async (which: string) => {
    setLoading(true);
    try {
      const result = await payrollApi.contributionBands(which || undefined);
      setPayload(result);
      if (!which) setMonth(result.month);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('pay.bands.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load('');
  }, [load]);

  async function change(input: { reviewed?: boolean; enabled?: boolean }): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const state = await payrollApi.setBandsState(input);
      setNotice(
        t(state.enabled ? 'pay.bands.saved.on' : state.reviewed ? 'pay.bands.saved.reviewed' : 'pay.bands.saved.off'),
      );
      await load(month);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  const isAdmin = payload?.isAdmin ?? false;

  return (
    <>
      <PanelSection
        icon={<Scale className="size-4" aria-hidden />}
        title={<T k="pay.bands.title" />}
        subtitle={<T k="pay.bands.subtitle" />}
      />
      <PanelBody className="space-y-2">
        <Feedback error={error} notice={notice} />
        <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
          <T k="pay.bands.intro" />
        </PanelNote>
        {payload !== null && (
          // KWSP: said plainly, with the file that is needed.
          <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T k="pay.bands.kwspMissing" />{' '}
            <a className="font-medium underline" href={payload.kwspNeeded.url} target="_blank" rel="noreferrer">
              {payload.kwspNeeded.title}
            </a>
          </PanelNote>
        )}
      </PanelBody>

      <PanelBody>
        <SettingsStack>
          <SettingsGroup
            title={<T k="pay.bands.group.state" />}
            icon={
              payload?.enabled ? (
                <CircleCheck className="size-3.5" aria-hidden />
              ) : (
                <TriangleAlert className="size-3.5" aria-hidden />
              )
            }
            action={
              <Badge tone={payload?.enabled ? 'success' : 'neutral'} className="uppercase">
                <T k={payload?.enabled ? 'pay.bands.state.on' : 'pay.bands.state.off'} />
              </Badge>
            }
          >
            <SettingRow label={<T k="pay.bands.reviewed" />} hint={<T k="pay.bands.reviewed.hint" />}>
              <Switch
                checked={payload?.reviewed ?? false}
                onChange={(value) => void change({ reviewed: value })}
                disabled={!isAdmin || busy || loading}
                label={t('pay.bands.reviewed')}
                showLabel={false}
              />
            </SettingRow>
            <SettingRow label={<T k="pay.bands.enabled" />} hint={<T k="pay.bands.enabled.hint" />}>
              <Switch
                checked={payload?.enabled ?? false}
                onChange={(value) => void change({ enabled: value })}
                disabled={!isAdmin || busy || loading || !(payload?.reviewed ?? false)}
                label={t('pay.bands.enabled')}
                showLabel={false}
              />
            </SettingRow>
            {!isAdmin && !loading && (
              <div className="pt-2">
                <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
                  <T k="pay.bands.adminOnly" />
                </PanelNote>
              </div>
            )}
          </SettingsGroup>
        </SettingsStack>
      </PanelBody>

      {/* The three worked examples, both ways, with every changed figure marked. */}
      <PanelSection title={<T k="pay.bands.examples.title" />} subtitle={<T k="pay.bands.examples.subtitle" />} />
      <RecordTable
        framed
        loading={loading}
        rowCount={payload === null ? 0 : EXAMPLE_LINES.length}
        empty={<T k="pay.bands.empty" />}
        columns={[
          { header: <T k="pay.bands.col.item" /> },
          ...(payload?.examples ?? []).flatMap((example) => [
            { header: <span>{`${ringgit(example.wages)} · ${t('pay.bands.col.before')}`}</span>, align: 'right' as const, width: 'w-32' },
            { header: <span>{t('pay.bands.col.after')}</span>, align: 'right' as const, width: 'w-28' },
          ]),
        ]}
      >
        {payload !== null &&
          EXAMPLE_LINES.map((line) => (
            <tr key={line.key} className="border-b border-slate-100">
              <td className={cn('px-5 py-2 text-slate-700', line.strong && 'font-semibold text-slate-800')}>
                <T k={line.label} />
              </td>
              {payload.examples.map((example) => {
                const before = example.before[line.key];
                const after = example.after[line.key];
                const changed = Math.round(before * 100) !== Math.round(after * 100);
                return (
                  <Fragment key={example.wages}>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-500">{ringgit(before)}</td>
                    <td
                      className={cn(
                        'px-2 py-2 text-right tabular-nums',
                        changed ? 'font-semibold text-amber-700' : 'text-slate-800',
                        line.strong && 'font-semibold',
                      )}
                    >
                      {ringgit(after)}
                    </td>
                  </Fragment>
                );
              })}
            </tr>
          ))}
      </RecordTable>

      {/* Every salaried person, for the month picked. */}
      <PanelSection
        title={<T k="pay.bands.staff.title" />}
        subtitle={<T k="pay.bands.staff.subtitle" />}
        action={
          <div className="w-40">
            <Field
              label={<span className="sr-only">{t('pay.bands.month')}</span>}
              type="month"
              value={month}
              onChange={(event) => {
                setMonth(event.target.value);
                if (/^\d{4}-\d{2}$/.test(event.target.value)) void load(event.target.value);
              }}
            />
          </div>
        }
      />
      {payload !== null && (
        <PanelBody className="pb-0">
          <PanelNote
            tone={payload.totals.withNotes > 0 ? 'warn' : 'info'}
            icon={<Info className="size-3.5" aria-hidden />}
          >
            <T
              k="pay.bands.staff.totals"
              vars={{
                employee: signed(payload.totals.diffEmployee),
                employer: signed(payload.totals.diffEmployer),
                notes: payload.totals.withNotes,
              }}
            />
          </PanelNote>
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={payload?.staff.length ?? 0}
        empty={<T k="pay.bands.staff.empty" />}
        columns={[
          { header: <T k="pay.bands.col.staff" /> },
          { header: <T k="pay.bands.col.wages" />, width: 'w-28', align: 'right' },
          { header: <T k="pay.bands.col.category" />, width: 'w-36' },
          { header: <T k="pay.bands.col.employeeBefore" />, width: 'w-32', align: 'right' },
          { header: <T k="pay.bands.col.employeeAfter" />, width: 'w-32', align: 'right' },
          { header: <T k="pay.bands.col.diff" />, width: 'w-28', align: 'right' },
          { header: <T k="pay.bands.col.employerDiff" />, width: 'w-28', align: 'right' },
        ]}
      >
        {(payload?.staff ?? []).map((row) => (
          <Fragment key={row.staffId}>
          <tr className={cn('align-top', row.notes.length === 0 && 'border-b border-slate-100')}>
            <td className="px-5 py-2">
              <span className="font-medium text-slate-800">{row.fullName}</span>
              <span className="ml-2 font-mono text-xs text-slate-400">{row.employeeNo}</span>
            </td>
            <td className="px-2 py-2 text-right tabular-nums">{ringgit(row.wages)}</td>
            <td className="px-2 py-2 text-xs text-slate-600">
              <T k={row.socsoCategory === 'second' ? 'pay.bands.category.second' : 'pay.bands.category.first'} />
              <span className="block text-slate-400">
                <T k={row.eis ? 'pay.bands.eis.yes' : 'pay.bands.eis.no'} />
              </span>
            </td>
            <td className="px-2 py-2 text-right tabular-nums text-slate-500">{ringgit(row.before.employeeTotal)}</td>
            <td className="px-2 py-2 text-right tabular-nums text-slate-800">{ringgit(row.after.employeeTotal)}</td>
            <td
              className={cn(
                'px-2 py-2 text-right tabular-nums',
                row.diffEmployee === 0 ? 'text-slate-400' : 'font-medium text-amber-700',
              )}
            >
              {signed(row.diffEmployee)}
            </td>
            <td
              className={cn(
                'px-2 py-2 pr-5 text-right tabular-nums',
                row.diffEmployer === 0 ? 'text-slate-400' : 'text-slate-700',
              )}
            >
              {signed(row.diffEmployer)}
            </td>
          </tr>
          {row.notes.length > 0 && (
            // What the run had to assume about this person, across the whole row so it reads.
            <tr className="border-b border-slate-100">
              <td colSpan={7} className="px-5 pb-2">
                <ul className="space-y-0.5">
                  {row.notes.map((code) => (
                    <li key={code} className="flex items-start gap-1 text-xs text-amber-700">
                      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                      <T k={STATUTORY_NOTE_LABELS[code] ?? 'pay.bands.note.unknown'} />
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          )}
          </Fragment>
        ))}
      </RecordTable>

      {/* The tables themselves, each with the document it was taken from. */}
      <PanelSection title={<T k="pay.bands.tables.title" />} subtitle={<T k="pay.bands.tables.subtitle" />} />
      <PanelBody className="space-y-2">
        <ul className="space-y-1 text-xs">
          {(payload?.sources ?? []).map((source) => (
            <li key={source.url}>
              <a className="inline-flex items-center gap-1 text-brand-700 underline" href={source.url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3" aria-hidden />
                {source.title}
              </a>
            </li>
          ))}
        </ul>
        {(payload?.missing ?? []).filter((scheme) => scheme !== 'epf').length > 0 && (
          <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T
              k="pay.bands.missingMonth"
              vars={{ schemes: (payload?.missing ?? []).filter((scheme) => scheme !== 'epf').join(', ') }}
            />
          </PanelNote>
        )}
      </PanelBody>
      {(payload?.tables ?? []).map((table) => {
        const key = `${table.scheme}:${table.category}`;
        const open = openTables.has(key);
        return (
          <Fragment key={key}>
            <PanelBody className="pb-1">
              <button
                type="button"
                className="inline-flex items-center gap-1 text-left text-sm"
                aria-expanded={open}
                onClick={() =>
                  setOpenTables((current) => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
              >
                {open ? (
                  <ChevronDown className="size-4 text-slate-400" aria-hidden />
                ) : (
                  <ChevronRight className="size-4 text-slate-400" aria-hidden />
                )}
                <span className="font-medium text-slate-800">
                  <T k={`pay.bands.table.${table.scheme}.${table.category}` as LabelKey} />
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  <T
                    k="pay.bands.table.meta"
                    vars={{
                      rows: table.rows.length,
                      from: table.effectiveFrom,
                      to: table.effectiveTo ?? t('pay.bands.table.noEnd'),
                    }}
                  />
                </span>
              </button>
            </PanelBody>
            {open && (
              <RecordTable
                framed
                loading={false}
                rowCount={table.rows.length}
                empty={<T k="pay.bands.empty" />}
                columns={[
                  { header: <T k="pay.bands.col.band" /> },
                  { header: <T k="pay.bands.col.employer" />, width: 'w-32', align: 'right' },
                  { header: <T k="pay.bands.col.employee" />, width: 'w-32', align: 'right' },
                ]}
              >
                {table.rows.map((row) => (
                  <tr key={row.wageFrom} className="border-b border-slate-100 text-xs">
                    <td className="px-5 py-1.5 tabular-nums text-slate-700">
                      {row.wageTo === null ? (
                        <T k="pay.bands.band.above" vars={{ from: ringgit(row.wageFrom) }} />
                      ) : row.wageFrom === 0 ? (
                        <T k="pay.bands.band.upTo" vars={{ to: ringgit(row.wageTo) }} />
                      ) : (
                        <T k="pay.bands.band.between" vars={{ from: ringgit(row.wageFrom), to: ringgit(row.wageTo) }} />
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{ringgit(row.employer)}</td>
                    <td className="px-2 py-1.5 pr-5 text-right tabular-nums">{ringgit(row.employee)}</td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
