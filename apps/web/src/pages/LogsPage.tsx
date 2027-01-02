import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { InfoTip } from '../components/InfoTip';
import {
  COLUMNS,
  EmptyList,
  Fact,
  FilterBar,
  FilterDate,
  FilterSelect,
  IconAction,
  Outcome,
  Pager,
  SheetActions,
  SheetPage,
  SheetTable,
  StateFilter,
  StateText,
  StateWord,
  Toolbar,
  type SheetProps,
  type SheetState,
} from '../components/SettingsSheet';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/operations-api';
import {
  AUDIT_ACTION_LABELS,
  CATEGORY_LABELS,
  ENTITY_LABELS,
  LEVEL_LABELS,
  SOURCE_LABELS,
  logsApi,
  type ActivityFilters,
  type ActivityLogPage,
  type ActivityLogRow,
  type ActorFacet,
  type AuditFilters,
  type AuditLogPage,
  type AuditLogRow,
  type LogLevel,
} from '../lib/settings-api';
import { T, TEnum, useLabels } from '../lib/translation';

const ACTIVITY_SCREEN = 'settings.logs.activity';
const AUDIT_SCREEN = 'settings.logs.audit';

/**
 * Activity and audit logs.
 *
 * Two logs kept apart on purpose. Activity records what people did, including
 * reads. Audit records what changed and to what. Merged into one stream, the
 * handful of entries that actually settle a payroll dispute sit buried under
 * thousands of logins.
 *
 * Each is its own permission, so each tab is offered only to somebody who can open it — a tab
 * that answers 403 teaches people the log is broken rather than that it is not theirs to read.
 */
export function LogsPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();

  const tabs = [
    ...(can(ACTIVITY_SCREEN, 'view')
      ? ([{ id: 'activity', label: 'logs.tab.activity' }] as const)
      : []),
    ...(can(AUDIT_SCREEN, 'view') ? ([{ id: 'audit', label: 'logs.tab.audit' }] as const) : []),
  ];

  const [chosen, setChosen] = useState<string | null>(null);
  // The first tab this account can open, until one is chosen.
  const tab = chosen ?? tabs[0]?.id ?? 'activity';

  return (
    <SheetPage
      title="logs.title"
      help={t('logs.subtitle')}
      tabsLabel={t('logs.tabs.aria')}
      active={tab}
      onTab={setChosen}
      tabs={tabs}
    >
      {(actions) =>
        tab === 'activity' ? <ActivityPanel actions={actions} /> : <AuditPanel actions={actions} />
      }
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

/** Red is for an error. A warning is the same colour but hollow: it is there to be looked at. */
const LEVEL_STATES: Record<LogLevel, SheetState> = {
  info: 'off',
  warn: 'attention',
  error: 'bad',
  debug: 'waiting',
};

function ActivityPanel({ actions }: SheetProps): ReactNode {
  const [filters, setFilters] = useState<ActivityFilters>({ page: 1, pageSize: 30 });
  const [search, setSearch] = useState('');
  const [data, setData] = useState<ActivityLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { t, tEnum } = useLabels();
  const { can } = useAuth();

  // Debounced so typing in the search box does not fire a query per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setFilters((current) => ({ ...current, search, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await logsApi.activity(filters));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('logs.activity.error.load'));
    } finally {
      setLoading(false);
    }
  }, [filters, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = useCallback((patch: Partial<ActivityFilters>): void => {
    setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));
  }, []);

  const dirty =
    filters.level !== undefined ||
    filters.category !== undefined ||
    filters.source !== undefined ||
    filters.accountId !== undefined ||
    filters.from !== undefined ||
    filters.to !== undefined ||
    search.length > 0;

  return (
    <>
      {can(ACTIVITY_SCREEN, 'export') && (
        <ExportLink slot={actions} href={logsApi.activityExportUrl(filters)} />
      )}
      <Outcome error={error} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('logs.activity.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={filters.level}
          onChange={(id) => set({ level: id as LogLevel | undefined })}
          options={(Object.keys(LEVEL_LABELS) as LogLevel[]).map((level) => ({
            id: level,
            state: LEVEL_STATES[level],
            label: <T k={LEVEL_LABELS[level]} />,
            count: data?.levels[level] ?? 0,
          }))}
        />
        <InfoTip label={t('logs.tab.activity')} text={t('logs.activity.subtitle')} />
      </Toolbar>

      <FilterBar
        dirty={dirty}
        onReset={() => {
          setSearch('');
          setFilters({ page: 1, pageSize: filters.pageSize });
        }}
      >
        {/* `<option>` cannot hold a node, so every facet label resolves to plain text. */}
        <FilterSelect
          label={t('logs.filter.allCategories')}
          value={filters.category ?? ''}
          onChange={(value) => set({ category: value === '' ? undefined : value })}
          options={(data?.categories ?? []).map((facet) => ({
            value: facet.key,
            label: t('logs.facet.withCount', {
              label: tEnum(CATEGORY_LABELS[facet.key], facet.key),
              count: facet.count,
            }),
          }))}
        />
        <FilterSelect
          label={t('logs.filter.allSources')}
          value={filters.source ?? ''}
          onChange={(value) => set({ source: value === '' ? undefined : value })}
          options={Object.entries(SOURCE_LABELS).map(([value, key]) => ({
            value,
            label: tEnum(key, value),
          }))}
        />
        <ActorSelect
          actors={data?.actors ?? []}
          value={filters.accountId}
          onChange={(accountId) => set({ accountId })}
        />
        <DateRange from={filters.from} to={filters.to} onChange={set} />
      </FilterBar>

      <div className="px-4 pb-4 md:px-6">
        {(data?.rows.length ?? 0) === 0 ? (
          <EmptyList loading={loading}>
            <T k="logs.activity.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'logs.activity.column.time', className: 'w-44' },
              { label: 'logs.activity.column.level', className: 'w-28' },
              { label: 'logs.activity.column.category', className: 'w-32' },
              { label: 'logs.activity.column.message' },
              { label: 'logs.activity.column.actor', className: 'w-48' },
              { label: 'logs.activity.column.ip', className: 'w-32' },
              { label: 'panel.column.actions', className: 'w-16 text-right' },
            ]}
          >
            {(data?.rows ?? []).map((row) => (
              <ActivityRow
                key={row.id}
                row={row}
                expanded={open === row.id}
                onToggle={() => setOpen(open === row.id ? null : row.id)}
              />
            ))}
          </SheetTable>
        )}
      </div>

      <Pager
        shown={data?.rows.length ?? 0}
        total={data?.total ?? 0}
        page={filters.page}
        pageSize={filters.pageSize}
        readAt={data?.generatedAt}
        onPage={(page) => setFilters((current) => ({ ...current, page }))}
        onPageSize={(pageSize) => set({ pageSize })}
      />
    </>
  );
}

function ActivityRow({
  row,
  expanded,
  onToggle,
}: {
  row: ActivityLogRow;
  expanded: boolean;
  onToggle: () => void;
}): ReactNode {
  const { t } = useLabels();

  return (
    <>
      <tr className="align-top">
        <td className="whitespace-nowrap tabular-nums">{formatDateTime(row.createdAt)}</td>
        <td>
          <StateText state={LEVEL_STATES[row.level] ?? 'off'}>
            <T k={LEVEL_LABELS[row.level]} />
          </StateText>
        </td>
        <td className="text-slate-600">
          <TEnum k={CATEGORY_LABELS[row.category]} fallback={row.category} />
        </td>
        <td className="min-w-56">
          <span className={cn(!expanded && 'line-clamp-1')}>{row.detail ?? row.action}</span>
        </td>
        {/* Truncated with the full value in the tooltip: emails are long and the
            column has to stay narrow enough to leave the message room. */}
        <td className="text-slate-600" title={row.actorLabel}>
          <span className="block max-w-44 truncate">{row.actorLabel}</span>
        </td>
        <td className="text-slate-600 tabular-nums">{row.ipAddress ?? '—'}</td>
        <td>
          <Expander label={t('logs.activity.row.expand')} expanded={expanded} onClick={onToggle} />
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50">
          <td colSpan={7} className="px-4!">
            <div className={cn(COLUMNS, 'py-2')}>
              <Fact label="logs.activity.detail.action" value={row.action} />
              <Fact
                label="logs.activity.detail.source"
                value={<TEnum k={SOURCE_LABELS[row.source]} fallback={row.source} />}
              />
              <Fact label="logs.activity.detail.path" value={row.path ?? '—'} />
              <Fact
                label="logs.activity.detail.accountId"
                value={
                  row.accountId === null ? t('logs.activity.detail.system') : String(row.accountId)
                }
              />
              <Fact label="logs.activity.detail.entryId" value={row.id} />
              <Fact label="logs.activity.detail.fullTime" value={row.createdAt} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

function AuditPanel({ actions }: SheetProps): ReactNode {
  const [filters, setFilters] = useState<AuditFilters>({ page: 1, pageSize: 30 });
  const [search, setSearch] = useState('');
  const [data, setData] = useState<AuditLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { t, tEnum } = useLabels();
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setFilters((current) => ({ ...current, search, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await logsApi.audit(filters));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('logs.audit.error.load'));
    } finally {
      setLoading(false);
    }
  }, [filters, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = useCallback((patch: Partial<AuditFilters>): void => {
    setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));
  }, []);

  const dirty =
    filters.action !== undefined ||
    filters.entityType !== undefined ||
    filters.accountId !== undefined ||
    filters.from !== undefined ||
    filters.to !== undefined ||
    search.length > 0;

  return (
    <>
      {can(AUDIT_SCREEN, 'export') && (
        <ExportLink slot={actions} href={logsApi.auditExportUrl(filters)} />
      )}
      <Outcome error={error} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('logs.audit.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={filters.action}
          onChange={(id) => set({ action: id })}
          options={['create', 'update', 'delete'].map((action) => ({
            id: action,
            label: <TEnum k={AUDIT_ACTION_LABELS[action]} fallback={action} />,
            count: data?.actions[action] ?? 0,
          }))}
        />
        {/* What this log is, and why some values in it read `[redacted]`. */}
        <InfoTip
          label={t('logs.tab.audit')}
          text={t('logs.audit.appendOnly', { redacted: t('logs.audit.redacted') })}
        />
      </Toolbar>

      <FilterBar
        dirty={dirty}
        onReset={() => {
          setSearch('');
          setFilters({ page: 1, pageSize: filters.pageSize });
        }}
      >
        <FilterSelect
          label={t('logs.filter.allEntities')}
          value={filters.entityType ?? ''}
          onChange={(value) => set({ entityType: value === '' ? undefined : value })}
          options={(data?.entityTypes ?? []).map((facet) => ({
            value: facet.key,
            label: t('logs.facet.withCount', {
              label: tEnum(ENTITY_LABELS[facet.key], facet.key),
              count: facet.count,
            }),
          }))}
        />
        <ActorSelect
          actors={data?.actors ?? []}
          value={filters.accountId}
          onChange={(accountId) => set({ accountId })}
        />
        <DateRange from={filters.from} to={filters.to} onChange={set} />
      </FilterBar>

      <div className="px-4 pb-4 md:px-6">
        {(data?.rows.length ?? 0) === 0 ? (
          <EmptyList loading={loading}>
            <T k="logs.audit.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'logs.activity.column.time', className: 'w-44' },
              { label: 'logs.audit.column.action', className: 'w-24' },
              { label: 'logs.audit.column.record', className: 'w-44' },
              { label: 'logs.audit.column.changes' },
              { label: 'logs.audit.column.actor', className: 'w-48' },
              { label: 'logs.activity.column.ip', className: 'w-32' },
              { label: 'panel.column.actions', className: 'w-16 text-right' },
            ]}
          >
            {(data?.rows ?? []).map((row) => (
              <AuditRow
                key={row.id}
                row={row}
                expanded={open === row.id}
                onToggle={() => setOpen(open === row.id ? null : row.id)}
              />
            ))}
          </SheetTable>
        )}
      </div>

      <Pager
        shown={data?.rows.length ?? 0}
        total={data?.total ?? 0}
        page={filters.page}
        pageSize={filters.pageSize}
        readAt={data?.generatedAt}
        onPage={(page) => setFilters((current) => ({ ...current, page }))}
        onPageSize={(pageSize) => set({ pageSize })}
      />
    </>
  );
}

function AuditRow({
  row,
  expanded,
  onToggle,
}: {
  row: AuditLogRow;
  expanded: boolean;
  onToggle: () => void;
}): ReactNode {
  const { t } = useLabels();
  const fields = Object.entries(row.changes ?? {});

  return (
    <>
      <tr className="align-top">
        <td className="whitespace-nowrap tabular-nums">{formatDateTime(row.createdAt)}</td>
        <td>
          <StateWord>
            <TEnum k={AUDIT_ACTION_LABELS[row.action]} fallback={row.action} />
          </StateWord>
        </td>
        <td>
          <TEnum k={ENTITY_LABELS[row.entityType]} fallback={row.entityType} />
          <span className="text-slate-500"> #{row.entityId}</span>
        </td>
        {/* One line in the row; the full before-and-after grid lives in the
            expansion, where it has the width to be read. */}
        <td className="min-w-56">
          {fields.length === 0 ? (
            '—'
          ) : (
            <span className="line-clamp-1">
              {fields.map(([field]) => field).join(', ')}{' '}
              <span className="text-slate-500">
                <T k="logs.audit.fieldCount" vars={{ count: fields.length }} />
              </span>
            </span>
          )}
        </td>
        <td className="text-slate-600" title={row.actorLabel}>
          <span className="block max-w-44 truncate">{row.actorLabel}</span>
        </td>
        <td className="text-slate-600 tabular-nums">{row.ipAddress ?? '—'}</td>
        <td>
          <Expander label={t('logs.audit.row.expand')} expanded={expanded} onClick={onToggle} />
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50">
          <td colSpan={7} className="px-4!">
            {fields.length === 0 ? (
              <p className="py-2 text-slate-500">
                <T k="logs.audit.noFields" />
              </p>
            ) : (
              <SheetTable
                columns={[
                  { label: 'logs.audit.change.field', className: 'w-56' },
                  { label: 'logs.audit.change.before' },
                  { label: 'logs.audit.change.after' },
                ]}
              >
                {fields.map(([field, movement]) => (
                  <tr key={field} className="align-top">
                    <td className="break-all text-slate-600">{field}</td>
                    <td className="w-2/5 break-all text-slate-500">
                      {renderValue(movement.before, t)}
                    </td>
                    <td className="w-2/5 font-medium break-all">
                      {renderValue(movement.after, t)}
                    </td>
                  </tr>
                ))}
              </SheetTable>
            )}

            <div className={cn(COLUMNS, 'border-t border-slate-200 py-2')}>
              <Fact label="logs.audit.detail.reason" value={row.reason ?? '—'} />
              <Fact
                label="logs.activity.detail.accountId"
                value={
                  row.accountId === null ? t('logs.activity.detail.system') : String(row.accountId)
                }
              />
              <Fact label="logs.activity.detail.entryId" value={row.id} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Expander({
  label,
  expanded,
  onClick,
}: {
  label: string;
  expanded: boolean;
  onClick: () => void;
}): ReactNode {
  const { t } = useLabels();
  return (
    <span className="flex justify-end">
      <IconAction
        label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', { label })}
        expanded={expanded}
        onClick={onClick}
      >
        <ChevronDown className={cn('size-4', expanded && 'rotate-180')} aria-hidden />
      </IconAction>
    </span>
  );
}

/** Drawn only with the grant: an export that answers 403 reads as a broken report. */
function ExportLink({ slot, href }: { slot: HTMLElement | null; href: string }): ReactNode {
  return (
    <SheetActions slot={slot}>
      <a
        href={href}
        className="inline-flex h-9 items-center rounded-[1px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <T k="panel.export" />
      </a>
    </SheetActions>
  );
}

function DateRange({
  from,
  to,
  onChange,
}: {
  from: string | undefined;
  to: string | undefined;
  onChange: (patch: { from?: string | undefined; to?: string | undefined }) => void;
}): ReactNode {
  const { t } = useLabels();
  return (
    <>
      <FilterDate
        label={t('filter.from')}
        value={from ?? ''}
        onChange={(value) => onChange({ from: value || undefined })}
      />
      <FilterDate
        label={t('filter.to')}
        value={to ?? ''}
        onChange={(value) => onChange({ to: value || undefined })}
      />
    </>
  );
}

/** Users who actually appear in the log, ordered by how often. */
function ActorSelect({
  actors,
  value,
  onChange,
}: {
  actors: ActorFacet[];
  value: number | undefined;
  onChange: (accountId: number | undefined) => void;
}): ReactNode {
  const { t } = useLabels();

  return (
    <FilterSelect
      label={t('logs.filter.allActors')}
      value={value === undefined ? '' : String(value)}
      onChange={(next) => onChange(next === '' ? undefined : Number(next))}
      options={actors.map((actor) => ({
        value: String(actor.accountId),
        // The actor's own name is data; only the count wrapper is wording.
        label: t('logs.facet.withCount', { label: actor.label, count: actor.count }),
      }))}
    />
  );
}

/**
 * Compact one-line rendering of any stored JSON value.
 *
 * Takes `t` because it is a plain function. `∅` is a symbol rather than a word, so it is not
 * a label; the two booleans are words and are.
 */
function renderValue(value: unknown, t: (key: LabelKey) => string): string {
  if (value === null || value === undefined) return '∅';
  if (typeof value === 'boolean') return t(value ? 'logs.value.true' : 'logs.value.false');
  if (typeof value === 'object') {
    const text = JSON.stringify(value);
    return text.length > 200 ? `${text.slice(0, 197)}…` : text;
  }
  const text = String(value);
  return text.length === 0 ? '∅' : text;
}
