/**
 * Staf › Rekod Staf › Aset: the register of company assets, lending and taking back, the history
 * of each asset, and what is still out with people who are leaving. Also the assets section of a
 * person's "Rekod" tab.
 */
import { ArrowDownToLine, ArrowUpFromLine, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { ChipBar, FilterRow, PanelBody, PanelCard, PanelNote, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { StaffPicker } from '../../components/StaffPicker';
import { Badge, Button, Field, SelectField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { formatDateOnly, todayIso } from '../../lib/operations-api';
import {
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  assetApi,
  staffRecordApi,
  type AssetCondition,
  type AssetFilter,
  type AssetLoan,
  type AssetRow,
  type AssetStatus,
  type StaffRef,
} from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { useMessage } from './shared';

const CONDITION_TONE: Record<AssetCondition, 'success' | 'info' | 'warning' | 'danger'> = {
  new: 'success',
  good: 'info',
  fair: 'warning',
  damaged: 'danger',
};

export function ConditionBadge({ condition }: { condition: AssetCondition }): ReactNode {
  return (
    <Badge tone={CONDITION_TONE[condition]}>
      <T k={`staffRec.asset.condition.${condition}`} />
    </Badge>
  );
}

type View = AssetFilter | 'leavers';

export function StaffAssetsPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const location = useLocation();
  const [view, setView] = useState<View | undefined>(() =>
    new URLSearchParams(location.search).get('paparan') === 'berhenti' ? 'leavers' : undefined,
  );
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<AssetRow[]>([]);
  const [leaverLoans, setLeaverLoans] = useState<AssetLoan[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [leavers, setLeavers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<AssetRow | 'new' | null>(null);
  const [lending, setLending] = useState<AssetRow | null>(null);
  const [returning, setReturning] = useState<AssetLoan | null>(null);
  const [historyOf, setHistoryOf] = useState<AssetRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const filter = view === undefined || view === 'leavers' ? undefined : view;
      const [result, out] = await Promise.all([
        assetApi.list({ status: filter, search: search.trim() || undefined }),
        view === 'leavers' ? assetApi.leavers() : Promise.resolve({ items: [] as AssetLoan[] }),
      ]);
      setRows(result.items);
      setCounts(result.counts);
      setLeavers(result.leavers);
      setLeaverLoans(out.items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [view, search, message]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search.length > 0 ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  const saved = async (text: string): Promise<void> => {
    setEditing(null);
    setLending(null);
    setReturning(null);
    setNotice(text);
    await load();
  };

  return (
    <PanelCard title={<T k="staffRec.assets.title" />} subtitle={<T k="staffRec.assets.subtitle" />}>
      <PanelSection
        title={<T k="staffRec.assets.count" vars={{ count: counts.active ?? 0 }} />}
        action={
          can('staff.assets', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.assets.add" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={[
          { id: 'available', label: <T k="staffRec.asset.view.available" />, count: counts.available ?? 0, dot: 'bg-emerald-500' },
          { id: 'onLoan', label: <T k="staffRec.asset.view.onLoan" />, count: counts.onLoan ?? 0, dot: 'bg-sky-500' },
          { id: 'overdue', label: <T k="staffRec.asset.view.overdue" />, count: counts.overdue ?? 0, dot: 'bg-rose-500' },
          { id: 'leavers', label: <T k="staffRec.asset.view.leavers" />, count: leavers, dot: 'bg-amber-500' },
          { id: 'retired', label: <T k="staffRec.asset.status.retired" />, count: counts.retired ?? 0, dot: 'bg-slate-300' },
          { id: 'lost', label: <T k="staffRec.asset.status.lost" />, count: counts.lost ?? 0, dot: 'bg-slate-500' },
        ]}
        active={view}
        onChange={(id) => setView(id as View | undefined)}
      />
      {view !== 'leavers' && (
        <FilterRow
          search={search}
          onSearch={setSearch}
          placeholder={t('staffRec.assets.search')}
          dirty={search.length > 0 || view !== undefined}
          onReset={() => {
            setSearch('');
            setView(undefined);
          }}
        />
      )}
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      {view === 'leavers' ? (
        <>
          <PanelBody className="pb-0">
            <PanelNote tone="info">
              <T k="staffRec.asset.leavers.hint" />
            </PanelNote>
          </PanelBody>
          <LoanTable loans={leaverLoans} loading={loading} showStaff onReturn={can('staff.assets', 'edit') ? setReturning : undefined} />
        </>
      ) : (
        <RecordTable
          framed
          loading={loading}
          rowCount={rows.length}
          empty={<T k="staffRec.assets.empty" />}
          columns={[
            { header: <T k="staffRec.asset.column.asset" /> },
            { header: <T k="staffRec.asset.column.condition" />, width: 'w-28' },
            { header: <T k="staffRec.asset.column.holder" />, width: 'w-64' },
            { header: <T k="panel.column.actions" />, width: 'w-32', align: 'right' },
          ]}
        >
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
              <td className="px-5 py-2.5">
                <span className="block font-medium text-slate-800">
                  <span className="font-mono text-xs text-slate-500">{row.tag}</span> {row.name}
                </span>
                <span className="text-xs text-slate-500">
                  {row.assetType}
                  {row.serialNo ? ` · ${row.serialNo}` : ''}
                </span>
              </td>
              <td className="px-2 py-2.5">
                <ConditionBadge condition={row.condition} />
              </td>
              <td className="px-2 py-2.5 text-xs">
                {row.status !== 'active' ? (
                  <Badge tone="neutral">
                    <T k={`staffRec.asset.status.${row.status}`} />
                  </Badge>
                ) : row.loan === null ? (
                  <span className="text-emerald-700">
                    <T k="staffRec.asset.view.available" />
                  </span>
                ) : (
                  <>
                    <Link to={`/staf/${String(row.loan.staffId)}`} className="block font-medium text-slate-800 hover:text-brand-600 hover:underline">
                      {row.loan.staff?.fullName}
                    </Link>
                    <span className="text-slate-500">
                      <T k="staffRec.asset.since" vars={{ date: formatDateOnly(row.loan.lentOn) }} />
                      {row.loan.dueOn && (
                        <>
                          {' · '}
                          <T k="staffRec.asset.due" vars={{ date: formatDateOnly(row.loan.dueOn) }} />
                        </>
                      )}
                    </span>
                    {row.loan.overdue && (
                      <Badge tone="danger" className="ml-1">
                        <T k="staffRec.asset.view.overdue" />
                      </Badge>
                    )}
                  </>
                )}
              </td>
              <td className="px-2 py-2.5">
                <RowActions>
                  {can('staff.assets', 'edit') && row.status === 'active' && row.loan === null && (
                    <RowAction icon={<ArrowUpFromLine className="size-3.5" aria-hidden />} label={t('staffRec.asset.lend')} tone="success" onClick={() => setLending(row)} />
                  )}
                  {can('staff.assets', 'edit') && row.loan !== null && (
                    <RowAction icon={<ArrowDownToLine className="size-3.5" aria-hidden />} label={t('staffRec.asset.return')} tone="warn" onClick={() => setReturning(row.loan)} />
                  )}
                  <RowAction icon={<History className="size-3.5" aria-hidden />} label={t('staffRec.asset.history')} onClick={() => setHistoryOf(row)} />
                  {can('staff.assets', 'edit') && (
                    <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                  )}
                </RowActions>
              </td>
            </tr>
          ))}
        </RecordTable>
      )}

      {editing !== null && <AssetDialog asset={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={saved} />}
      {lending !== null && <LendDialog asset={lending} onClose={() => setLending(null)} onSaved={saved} />}
      {returning !== null && <ReturnDialog loan={returning} onClose={() => setReturning(null)} onSaved={saved} />}
      {historyOf !== null && <HistoryDialog asset={historyOf} onClose={() => setHistoryOf(null)} />}
    </PanelCard>
  );
}

/** Loans in a table: one person's (no staff column) or the leavers' list. */
function LoanTable({
  loans,
  loading,
  showStaff,
  onReturn,
}: {
  loans: AssetLoan[];
  loading: boolean;
  showStaff?: boolean;
  onReturn?: (loan: AssetLoan) => void;
}): ReactNode {
  const { t } = useLabels();
  return (
    <RecordTable
      framed
      loading={loading}
      rowCount={loans.length}
      empty={<T k="staffRec.asset.loans.empty" />}
      columns={[
        ...(showStaff ? [{ header: <T k="staffRec.column.staff" />, width: 'w-56' }] : []),
        { header: <T k="staffRec.asset.column.asset" /> },
        { header: <T k="staffRec.asset.column.lent" />, width: 'w-40' },
        { header: <T k="staffRec.asset.column.returned" />, width: 'w-44' },
        ...(onReturn ? [{ header: <T k="panel.column.actions" />, width: 'w-20', align: 'right' as const }] : []),
      ]}
    >
      {loans.map((loan) => (
        <tr key={loan.id} className="border-b border-slate-100 hover:bg-slate-50/70">
          {showStaff && (
            <td className="px-5 py-2.5">
              <Link to={`/staf/${String(loan.staffId)}`} className="block font-medium text-slate-800 hover:text-brand-600 hover:underline">
                {loan.staff?.fullName}
              </Link>
              <span className="text-xs text-slate-500">
                {loan.staff?.employeeNo}
                {loan.staff && !loan.staff.active && (
                  <>
                    {' · '}
                    <T k="app.status.inactive" />
                  </>
                )}
              </span>
            </td>
          )}
          <td className={showStaff ? 'px-2 py-2.5' : 'px-5 py-2.5'}>
            <span className="block text-slate-800">
              <span className="font-mono text-xs text-slate-500">{loan.asset?.tag}</span> {loan.asset?.name}
            </span>
            <span className="text-xs text-slate-500">{loan.asset?.assetType}</span>
          </td>
          <td className="px-2 py-2.5 text-xs text-slate-600">
            {formatDateOnly(loan.lentOn)} <ConditionBadge condition={loan.lentCondition} />
            {loan.dueOn && (
              <span className="block text-slate-500">
                <T k="staffRec.asset.due" vars={{ date: formatDateOnly(loan.dueOn) }} />
                {loan.overdue && (
                  <Badge tone="danger" className="ml-1">
                    <T k="staffRec.asset.view.overdue" />
                  </Badge>
                )}
              </span>
            )}
          </td>
          <td className="px-2 py-2.5 text-xs text-slate-600">
            {loan.returnedOn === null ? (
              <Badge tone="info">
                <T k="staffRec.asset.view.onLoan" />
              </Badge>
            ) : (
              <>
                {formatDateOnly(loan.returnedOn)} {loan.returnCondition && <ConditionBadge condition={loan.returnCondition} />}
                {loan.receivedByLabel && <span className="block text-slate-400">{loan.receivedByLabel}</span>}
              </>
            )}
          </td>
          {onReturn && (
            <td className="px-2 py-2.5">
              <RowActions>
                {loan.returnedOn === null && (
                  <RowAction icon={<ArrowDownToLine className="size-3.5" aria-hidden />} label={t('staffRec.asset.return')} tone="warn" onClick={() => onReturn(loan)} />
                )}
              </RowActions>
            </td>
          )}
        </tr>
      ))}
    </RecordTable>
  );
}

function AssetDialog({ asset, onClose, onSaved }: { asset: AssetRow | null; onClose: () => void; onSaved: (message: string) => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [assetType, setAssetType] = useState(asset?.assetType ?? '');
  const [tag, setTag] = useState(asset?.tag ?? '');
  const [name, setName] = useState(asset?.name ?? '');
  const [serialNo, setSerialNo] = useState(asset?.serialNo ?? '');
  const [condition, setCondition] = useState<AssetCondition>(asset?.condition ?? 'good');
  const [status, setStatus] = useState<AssetStatus>(asset?.status ?? 'active');
  const [note, setNote] = useState(asset?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const title = t(asset === null ? 'staffRec.assets.add' : 'staffRec.assets.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input = { assetType: assetType.trim(), tag: tag.trim(), name: name.trim(), serialNo: serialNo.trim() || null, condition, note: note.trim() || null };
      if (asset === null) await assetApi.add(input);
      else await assetApi.save(asset.id, { ...input, status });
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="staffRec.asset.tag" />} value={tag} maxLength={60} onChange={(event) => setTag(event.target.value)} />
          <Field label={<T k="staffRec.asset.type" />} value={assetType} maxLength={60} hint={<T k="staffRec.asset.typeHint" />} onChange={(event) => setAssetType(event.target.value)} />
          <Field label={<T k="staffRec.asset.name" />} value={name} maxLength={190} onChange={(event) => setName(event.target.value)} />
          <Field label={<T k="staffRec.asset.serial" />} value={serialNo} maxLength={80} onChange={(event) => setSerialNo(event.target.value)} />
          <SelectField label={<T k="staffRec.asset.column.condition" />} value={condition} onChange={(event) => setCondition(event.target.value as AssetCondition)}>
            {ASSET_CONDITIONS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.asset.condition.${value}`)}
              </option>
            ))}
          </SelectField>
          {asset !== null && (
            <SelectField label={<T k="panel.column.status" />} value={status} onChange={(event) => setStatus(event.target.value as AssetStatus)}>
              {ASSET_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`staffRec.asset.status.${value}`)}
                </option>
              ))}
            </SelectField>
          )}
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={tag.trim() === '' || name.trim() === '' || assetType.trim() === ''}
          secondary={
            asset !== null && asset.loanCount === 0 && can('staff.assets', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && asset !== null && (
        <RemoveDialog
          title={<T k="staffRec.assets.remove" />}
          titleText={t('staffRec.assets.remove')}
          description={`${asset.tag} · ${asset.name}`}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await assetApi.remove(asset.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

function LendDialog({ asset, onClose, onSaved }: { asset: AssetRow; onClose: () => void; onSaved: (message: string) => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [staff, setStaff] = useState<StaffRef | null>(null);
  const [lentOn, setLentOn] = useState(todayIso());
  const [dueOn, setDueOn] = useState('');
  const [condition, setCondition] = useState<AssetCondition>(asset.condition);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = staff?.id ?? null;
  const title = t('staffRec.asset.lendTitle', { tag: asset.tag });

  const submit = async (): Promise<void> => {
    if (target === null) return;
    setBusy(true);
    setError(null);
    try {
      await assetApi.lend(asset.id, { staffId: target, lentOn, dueOn: dueOn || null, condition, note: note.trim() || null });
      await onSaved(t('staffRec.asset.lent'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <p className="text-sm text-slate-700">
          {asset.name} <span className="text-slate-500">· {asset.assetType}</span>
        </p>
        <StaffPicker<StaffRef>
          value={staff}
          onChange={setStaff}
          search={staffRecordApi.searchStaff}
          hint={<T k="staffRec.staffHint" />}
          unavailable={(candidate) => (candidate.active === false ? t('app.status.inactive') : undefined)}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={<T k="staffRec.asset.lentOn" />} type="date" value={lentOn} max={todayIso()} onChange={(event) => setLentOn(event.target.value)} />
          <Field label={<T k="staffRec.asset.dueOn" />} type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
          <SelectField label={<T k="staffRec.asset.column.condition" />} value={condition} onChange={(event) => setCondition(event.target.value as AssetCondition)}>
            {ASSET_CONDITIONS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.asset.condition.${value}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={target === null || lentOn === ''} submitLabel={<T k="staffRec.asset.lend" />} />
      </div>
    </Dialog>
  );
}

function ReturnDialog({ loan, onClose, onSaved }: { loan: AssetLoan; onClose: () => void; onSaved: (message: string) => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [returnedOn, setReturnedOn] = useState(todayIso());
  const [condition, setCondition] = useState<AssetCondition>(loan.lentCondition);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = t('staffRec.asset.return');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await assetApi.giveBack(loan.id, { returnedOn, condition, note: note.trim() || null });
      await onSaved(t('staffRec.asset.returned'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="md" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <p className="text-sm text-slate-700">
          <T k="staffRec.asset.since" vars={{ date: formatDateOnly(loan.lentOn) }} /> · <ConditionBadge condition={loan.lentCondition} />
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="staffRec.asset.returnedOn" />} type="date" value={returnedOn} max={todayIso()} onChange={(event) => setReturnedOn(event.target.value)} />
          <SelectField label={<T k="staffRec.asset.column.condition" />} value={condition} onChange={(event) => setCondition(event.target.value as AssetCondition)}>
            {ASSET_CONDITIONS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.asset.condition.${value}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={returnedOn === ''} submitLabel={<T k="staffRec.asset.return" />} />
      </div>
    </Dialog>
  );
}

function HistoryDialog({ asset, onClose }: { asset: AssetRow; onClose: () => void }): ReactNode {
  const message = useMessage();
  const [loans, setLoans] = useState<AssetLoan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    assetApi
      .history(asset.id)
      .then((result) => setLoans(result.loans.map((loan) => ({ ...loan, asset: { id: asset.id, tag: asset.tag, name: asset.name, assetType: asset.assetType } }))))
      .catch((cause: unknown) => setError(message(cause)));
  }, [asset, message]);
  const title = `${asset.tag} · ${asset.name}`;
  return (
    <Dialog title={title} titleText={title} width="2xl" onClose={onClose}>
      <div className="space-y-3">
        <Feedback error={error} />
        <LoanTable loans={loans ?? []} loading={loans === null && error === null} showStaff />
        <DialogFooter onClose={onClose} />
      </div>
    </Dialog>
  );
}

/** One person's loans, for the "Rekod" tab on their page. */
export function AssetLoansPanel({ staffId }: { staffId: number }): ReactNode {
  const { can } = useAuth();
  const message = useMessage();
  const [loans, setLoans] = useState<AssetLoan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [returning, setReturning] = useState<AssetLoan | null>(null);

  const load = useCallback(async () => {
    try {
      setLoans((await assetApi.loansOf(staffId)).items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [staffId, message]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PanelSection title={<T k="staffRec.asset.loans.title" />} />
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <LoanTable loans={loans ?? []} loading={loans === null && error === null} onReturn={can('staff.assets', 'edit') ? setReturning : undefined} />
      {returning !== null && (
        <ReturnDialog
          loan={returning}
          onClose={() => setReturning(null)}
          onSaved={async (text) => {
            setReturning(null);
            setNotice(text);
            await load();
          }}
        />
      )}
    </>
  );
}
