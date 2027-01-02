import { ChevronDown, Eye, Pencil, Trash2 } from 'lucide-react';
import { groupByDomain, type LabelKey } from '@attendance/shared';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime } from '../lib/operations-api';
import {
  rolesApi,
  screenActions,
  sectionProgress,
  type PermissionMatrix,
  type RoleRow,
} from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import {
  COLUMNS,
  EmptyList,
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

const SCREEN = 'settings.roles';

/**
 * Roles list.
 *
 * The matrix lives on its own page rather than in a dialog: it needs the width of the viewport,
 * and the section a row belongs to has to stay visible while its checkbox is being ticked.
 */
export function RolesTab({ actions }: SheetProps): ReactNode {
  const navigate = useNavigate();
  const { t } = useLabels();
  const { can } = useAuth();
  const [rows, setRows] = useState<RoleRow[] | null>(null);
  const [matrix, setMatrix] = useState<PermissionMatrix | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [removing, setRemoving] = useState<RoleRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, definition] = await Promise.all([rolesApi.list(), rolesApi.matrix()]);
      setRows(list);
      setMatrix(definition);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('roles.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const searched = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (row) =>
        needle.length === 0 ||
        row.name.toLowerCase().includes(needle) ||
        (row.description ?? '').toLowerCase().includes(needle),
    );
  }, [rows, search]);
  const filtered =
    status === undefined ? searched : searched.filter((row) => row.status === status);

  // Counted over the search but not over the chip, so choosing one does not zero the other.
  const count = (state: RoleRow['status']): number =>
    searched.filter((row) => row.status === state).length;

  return (
    <>
      {can(SCREEN, 'create') && (
        <SheetActions slot={actions}>
          <SheetButton tone="primary" onClick={() => void navigate('/tetapan/peranan/baharu')}>
            <T k="roles.action.new" />
          </SheetButton>
        </SheetActions>
      )}

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('roles.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <StateFilter
          active={status}
          onChange={setStatus}
          options={[
            {
              id: 'active',
              state: 'ok',
              label: <T k="app.status.active" />,
              count: count('active'),
            },
            {
              id: 'inactive',
              state: 'off',
              label: <T k="app.status.inactive" />,
              count: count('inactive'),
            },
          ]}
        />
        <InfoTip label={t('nav.tab.roles')} text={t('roles.section.subtitle')} />
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          <EmptyList loading={loading}>
            <T k="roles.empty" />
          </EmptyList>
        ) : (
          <SheetTable
            columns={[
              { label: 'roles.column.name' },
              { label: 'roles.column.description' },
              { label: 'roles.column.accounts', className: 'w-24' },
              { label: 'roles.column.permissions', className: 'w-28' },
              { label: 'panel.column.created', className: 'w-28' },
              { label: 'panel.column.status', className: 'w-28' },
              { label: 'panel.column.actions', className: 'w-36 text-right' },
            ]}
          >
            {filtered.map((role) => (
              <RoleRowView
                key={role.id}
                role={role}
                matrix={matrix}
                mayEdit={can(SCREEN, 'edit')}
                mayRemove={can(SCREEN, 'delete')}
                expanded={open === role.id}
                onToggle={() => setOpen(open === role.id ? null : role.id)}
                onView={() => void navigate(`/tetapan/peranan/${String(role.id)}?baca=1`)}
                onEdit={() => void navigate(`/tetapan/peranan/${String(role.id)}`)}
                onDelete={() => setRemoving(role)}
              />
            ))}
          </SheetTable>
        )}
      </div>

      {removing !== null && (
        <RemoveDialog
          title={<T k="roles.remove.title" vars={{ name: removing.name }} />}
          titleText={t('roles.remove.title', { name: removing.name })}
          description={<T k="roles.remove.safe" />}
          onConfirm={async () => {
            await rolesApi.remove(removing.id);
            setRemoving(null);
            setError(null);
            setNotice(t('roles.notice.removed', { name: removing.name }));
            await load();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

function RoleRowView({
  role,
  matrix,
  mayEdit,
  mayRemove,
  expanded,
  onToggle,
  onView,
  onEdit,
  onDelete,
}: {
  role: RoleRow;
  matrix: PermissionMatrix | null;
  mayEdit: boolean;
  mayRemove: boolean;
  expanded: boolean;
  onToggle: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}): ReactNode {
  const { t } = useLabels();
  const inactive = role.status === 'inactive';

  return (
    <>
      <tr className={cn('align-top', inactive && 'text-slate-500')}>
        <td className="min-w-44">
          <button
            type="button"
            onClick={mayEdit ? onEdit : onView}
            className="text-left text-sm font-medium hover:underline"
          >
            {role.name}
          </button>
          {role.systemRole && (
            <span className="block text-slate-500">
              <T k="roles.detail.systemRole" />
            </span>
          )}
        </td>
        <td className="min-w-48 text-slate-600">{role.description ?? '—'}</td>
        <td className="tabular-nums">{role.accountCount}</td>
        {/* Against the total: it says at a glance whether a role is narrow or nearly unrestricted. */}
        <td
          className="whitespace-nowrap tabular-nums"
          aria-label={t('roles.coverage.aria', {
            granted: role.permissionCount,
            total: role.permissionTotal,
          })}
        >
          {role.permissionCount}
          <span className="text-slate-500"> / {role.permissionTotal}</span>
        </td>
        <td className="whitespace-nowrap tabular-nums">{formatDate(role.createdAt)}</td>
        <td>
          <StateText state={inactive ? 'off' : 'ok'}>
            <T k={inactive ? 'app.status.inactive' : 'app.status.active'} />
          </StateText>
        </td>
        <td>
          <span className="flex justify-end">
            <IconAction label={t('roles.row.view')} onClick={onView}>
              <Eye className="size-4" aria-hidden />
            </IconAction>
            {mayEdit && (
              <IconAction label={t('roles.row.edit')} onClick={onEdit}>
                <Pencil className="size-4" aria-hidden />
              </IconAction>
            )}
            {/*
              Absent rather than disabled for system roles: the seed and operator habit both refer
              to them by name, so there is no state in which this should act.
            */}
            {mayRemove && !role.systemRole && (
              <IconAction
                danger
                label={
                  role.accountCount > 0
                    ? t('roles.row.locked', { count: role.accountCount })
                    : t('roles.row.remove')
                }
                disabled={role.accountCount > 0}
                onClick={onDelete}
              >
                <Trash2 className="size-4" aria-hidden />
              </IconAction>
            )}
            <IconAction
              label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                label: t('roles.row.expand'),
              })}
              expanded={expanded}
              onClick={onToggle}
            >
              <ChevronDown className={cn('size-4', expanded && 'rotate-180')} aria-hidden />
            </IconAction>
          </span>
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50">
          <td colSpan={7} className="px-4!">
            <div className={cn(COLUMNS, 'py-2')}>
              {matrix !== null && <Coverage matrix={matrix} role={role} />}
              <Fact label="roles.detail.updated" value={formatDateTime(role.updatedAt)} />
              <Fact label="roles.detail.id" value={String(role.id)} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Coverage per section rather than a list of every grant, which belongs on the editor page. What
 * is useful here is which areas the role reaches at all.
 *
 * Clustered by domain, in the order the sidebar and the matrix use: "covers all of Operations,
 * none of People" is the shape of a role. The home screen belongs to no domain and comes first.
 */
function Coverage({ matrix, role }: { matrix: PermissionMatrix; role: RoleRow }): ReactNode {
  const { t } = useLabels();
  const { ungrouped, domains } = groupByDomain(matrix.sections, (section) => section.labelKey);
  const clusters: Array<{ key: string; label: LabelKey; sections: typeof matrix.sections }> = [
    ...ungrouped.map((section) => ({
      key: section.key,
      label: section.labelKey,
      sections: [section],
    })),
    ...domains.map((domain) => ({
      key: domain.key as string,
      label: domain.labelKey,
      sections: domain.groups,
    })),
  ];

  // Screens the role can open but not change, which is the common source of confusion.
  const viewOnly = matrix.sections
    .flatMap((section) => section.screens)
    .filter((screen) => {
      const held = role.permissions[screen.key] ?? [];
      if (!held.includes('view')) return false;
      const writes = screenActions(screen).filter(
        (action) => action !== 'view' && action !== 'export',
      );
      return writes.length > 0 && writes.every((action) => !held.includes(action));
    });

  return (
    <>
      {clusters.map((cluster) => (
        <div key={cluster.key} className="min-w-0">
          <p className="flex min-h-6 items-center text-slate-500">
            <T k={cluster.label} />
          </p>
          <ul>
            {cluster.sections.map((section) => {
              const { granted, total } = sectionProgress(section, role.permissions);
              return (
                <li
                  key={section.key}
                  className={cn(
                    'flex justify-between gap-4 py-0.5 text-sm',
                    granted === 0 && 'text-slate-500',
                  )}
                >
                  <T k={section.labelKey} />
                  <span className="tabular-nums">
                    {granted} / {total}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {viewOnly.length > 0 && (
        <div className="col-span-full">
          <p className="flex min-h-6 items-center text-slate-500">
            <T k="roles.viewOnly.heading" vars={{ count: viewOnly.length }} />
          </p>
          <p className="text-sm">{viewOnly.map((screen) => t(screen.labelKey)).join(' · ')}</p>
        </div>
      )}
    </>
  );
}
