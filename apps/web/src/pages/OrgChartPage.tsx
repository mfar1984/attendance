/**
 * The organisation chart, drawn as an indented tree.
 *
 * Indented rather than a boxes-and-lines diagram because it has to read on a phone as well as a
 * laptop: a wide diagram either shrinks to unreadable or scrolls sideways, while an indented list
 * only grows downwards and every name stays at reading size. Each person can be folded to hide the
 * people under them.
 */
import { ChevronDown, ChevronRight, Network, Pencil, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import { FacetSelect, PanelBody, PanelCard, PanelNote, PanelSection } from '../components/RecordPanel';
import { StaffPicker, type PickedStaff } from '../components/StaffPicker';
import { Button } from '../components/ui';
import { staffApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { orgChartApi, type OrgChartNode } from '../lib/hr3b-api';
import { lookupsApi } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

interface TreeNode {
  node: OrgChartNode;
  children: TreeNode[];
  size: number;
}

/** Same rule as the server's `buildOrgTree`: a manager outside the list makes a root, loops break. */
export function buildTree(nodes: OrgChartNode[]): TreeNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<number, OrgChartNode[]>();
  const roots: OrgChartNode[] = [];
  for (const node of nodes) {
    const parent = node.reportsToId;
    if (parent === null || parent === node.id || !byId.has(parent)) roots.push(node);
    else childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), node]);
  }
  const placed = new Set<number>();
  const grow = (node: OrgChartNode): TreeNode => {
    placed.add(node.id);
    const children = (childrenOf.get(node.id) ?? []).filter((child) => !placed.has(child.id)).map(grow);
    return { node, children, size: children.reduce((sum, child) => sum + 1 + child.size, 0) };
  };
  const forest = roots.map(grow);
  for (const node of nodes) if (!placed.has(node.id)) forest.push(grow(node));
  return forest;
}

async function searchStaff(query: string): Promise<PickedStaff[]> {
  const page = await staffApi.list({ page: 1, pageSize: 20, search: query || undefined, active: true });
  return page.rows;
}

export function OrgChartPage(): ReactNode {
  const [nodes, setNodes] = useState<OrgChartNode[]>([]);
  const [unlinked, setUnlinked] = useState(0);
  const [total, setTotal] = useState(0);
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<Array<{ id: number; name: string }>>([]);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<OrgChartNode | 'new' | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const mayEdit = can('staff.directory', 'edit');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await orgChartApi.load(departmentId === '' ? undefined : Number(departmentId));
      setNodes(result.nodes);
      setUnlinked(result.unlinked);
      setTotal(result.total);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setLoading(false);
    }
  }, [departmentId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void lookupsApi
      .load()
      .then((lookups) => setDepartments(lookups.departments))
      .catch(() => setDepartments([]));
  }, []);

  const forest = useMemo(() => buildTree(nodes), [nodes]);

  const toggle = (id: number): void =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const withChildren = nodes.filter((node) => nodes.some((other) => other.reportsToId === node.id)).map((node) => node.id);

  return (
    <PanelCard title={<T k="orgChart.title" />} subtitle={<T k="orgChart.subtitle" />}>
      <PanelSection
        title={<T k="orgChart.title" />}
        icon={<Network className="size-4" aria-hidden />}
        action={
          mayEdit ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="orgChart.action.add" />
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
        <FacetSelect
          label={t('orgChart.allDepartments')}
          value={departmentId}
          onChange={setDepartmentId}
          options={departments.map((department) => ({ value: String(department.id), label: department.name }))}
        />
        <div className="ml-auto flex gap-1.5">
          <Button variant="ghost" onClick={() => setCollapsed(new Set())}>
            <T k="orgChart.expandAll" />
          </Button>
          <Button variant="ghost" onClick={() => setCollapsed(new Set(withChildren))}>
            <T k="orgChart.collapseAll" />
          </Button>
        </div>
      </div>

      <PanelBody>
        <div className="space-y-3">
          <Feedback error={error} notice={notice} />
          {total > 0 && (
            <PanelNote tone="info">
              <T k="orgChart.unlinked" vars={{ count: unlinked, total }} />
            </PanelNote>
          )}
          {!loading && forest.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">
              <T k="orgChart.empty" />
            </p>
          )}
          <ul className="space-y-1" role="tree" aria-label={t('orgChart.title')}>
            {forest.map((tree) => (
              <Branch
                key={tree.node.id}
                tree={tree}
                depth={0}
                collapsed={collapsed}
                onToggle={toggle}
                onEdit={mayEdit ? setEditing : undefined}
              />
            ))}
          </ul>
        </div>
      </PanelBody>

      {editing !== null && (
        <ManagerDialog
          target={editing === 'new' ? null : editing}
          nodes={nodes}
          onClose={() => setEditing(null)}
          onDone={async (message) => {
            setEditing(null);
            setNotice(message);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function Branch({
  tree,
  depth,
  collapsed,
  onToggle,
  onEdit,
}: {
  tree: TreeNode;
  depth: number;
  collapsed: Set<number>;
  onToggle: (id: number) => void;
  onEdit?: (node: OrgChartNode) => void;
}): ReactNode {
  const { t } = useLabels();
  const open = !collapsed.has(tree.node.id);
  const hasChildren = tree.children.length > 0;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? open : undefined}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border bg-white px-2.5 py-2',
          depth === 0 ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200',
        )}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(tree.node.id)}
            aria-label={open ? t('orgChart.collapseAll') : t('orgChart.expandAll')}
            className="grid size-6 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-100"
          >
            {open ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
          </button>
        ) : (
          <span className="size-6 shrink-0" aria-hidden />
        )}
        <span
          className="hidden size-8 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600 sm:grid"
          aria-hidden
        >
          {initials(tree.node.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          {/* Names wrap rather than cut off: on a phone the deeper levels are narrow. */}
          <p className="text-sm font-medium break-words text-slate-800">{tree.node.fullName}</p>
          <p className="text-xs break-words text-slate-500">
            {tree.node.employeeNo}
            {tree.node.department ? ` · ${tree.node.department.name}` : ''}
            {hasChildren ? ` · ${t('orgChart.reports', { count: tree.size })}` : ''}
          </p>
        </div>
        {onEdit !== undefined && (
          <button
            type="button"
            onClick={() => onEdit(tree.node)}
            aria-label={t('orgChart.action.change')}
            title={t('orgChart.action.change')}
            className="grid size-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
      {hasChildren && open && (
        <ul
          role="group"
          className="mt-1 ml-2 space-y-1 border-l-2 border-slate-200 pl-1.5 sm:ml-5 sm:pl-3"
        >
          {tree.children.map((child) => (
            <Branch
              key={child.node.id}
              tree={child}
              depth={depth + 1}
              collapsed={collapsed}
              onToggle={onToggle}
              onEdit={onEdit}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter((part) => /^[A-Za-z]/.test(part));
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function ManagerDialog({
  target,
  nodes,
  onClose,
  onDone,
}: {
  target: OrgChartNode | null;
  nodes: OrgChartNode[];
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const current = target ? nodes.find((node) => node.id === target.reportsToId) : undefined;
  const [staff, setStaff] = useState<PickedStaff | null>(
    target ? { id: target.id, employeeNo: target.employeeNo, fullName: target.fullName, department: target.department } : null,
  );
  const [manager, setManager] = useState<PickedStaff | null>(
    current
      ? { id: current.id, employeeNo: current.employeeNo, fullName: current.fullName, department: current.department }
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (staff === null) return;
    setBusy(true);
    setError(null);
    try {
      await orgChartApi.setManager(staff.id, manager?.id ?? null);
      await onDone(t('orgChart.notice.saved', { name: staff.fullName }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="orgChart.dialog.title" />} titleText={t('orgChart.dialog.title')} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-slate-700">
            <T k="orgChart.dialog.staff" />
          </span>
          {target ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <span className="font-medium text-slate-800">{target.fullName}</span>{' '}
              <span className="text-xs text-slate-500">{target.employeeNo}</span>
            </p>
          ) : (
            <StaffPicker value={staff} onChange={setStaff} search={searchStaff} hint={<T k="orgChart.dialog.staff.hint" />} />
          )}
        </div>
        <div className="space-y-1.5 pb-2">
          <span className="block text-sm font-medium text-slate-700">
            <T k="orgChart.dialog.manager" />
          </span>
          <StaffPicker
            value={manager}
            onChange={setManager}
            search={searchStaff}
            hint={<T k="orgChart.dialog.manager.hint" />}
            unavailable={(candidate) => (staff !== null && candidate.id === staff.id ? '—' : undefined)}
          />
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={staff === null}
          submitLabel={<T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}
