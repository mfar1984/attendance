import { ArrowLeft } from 'lucide-react';
import { groupByDomain } from '@attendance/shared';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { InfoTip } from '../components/InfoTip';
import {
  COLUMNS,
  FIELD,
  Field,
  Outcome,
  Row,
  SaveBar,
  SheetButton,
  SheetPage,
  StateText,
  StateWord,
} from '../components/SettingsSheet';
import { Note, sameSet } from '../components/SheetForm';
import { useAuth } from '../lib/auth';
import {
  rolesApi,
  screenActions,
  sectionProgress,
  type PermissionMatrix,
  type RoleRow,
  type ScreenPermission,
} from '../lib/settings-api';
import { T, TEnum, useLabels } from '../lib/translation';
import { Spinner } from './SettingsPage';

/**
 * Role editor.
 *
 * One page rather than a dialog. Thirty-five screens and up to nine actions each makes
 * a grid that needs the width of the viewport, and the section a row belongs to has to
 * stay visible while its checkbox is being ticked.
 *
 * Read-only mode reuses the same page. A separate viewer would be a second place for
 * the matrix layout to drift from what the editor shows.
 */
export function RoleEditorPage(): ReactNode {
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  const [query] = useSearchParams();
  const { t, tEnum } = useLabels();
  const { can } = useAuth();

  const roleId = params.id !== undefined && params.id !== 'baharu' ? Number(params.id) : null;
  /*
    Read-only when asked for, and also when the account cannot write what it opened. The list hides
    the pencil from a viewer, but the address still opens here — and an editable matrix whose save
    answers 403 is a screen that lets somebody do twenty minutes of ticking for nothing.
  */
  const readOnly =
    query.get('baca') === '1' || !can('settings.roles', roleId === null ? 'create' : 'edit');

  const [matrix, setMatrix] = useState<PermissionMatrix | null>(null);
  const [role, setRole] = useState<RoleRow | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [permissions, setPermissions] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    async function load(): Promise<void> {
      try {
        const definition = await rolesApi.matrix();
        setMatrix(definition);

        if (roleId !== null) {
          const existing = await rolesApi.get(roleId);
          if (!existing) {
            setLoadError(t('roles.editor.error.notFound'));
            return;
          }
          setRole(existing);
          setName(existing.name);
          setDescription(existing.description ?? '');
          setStatus(existing.status);
          setPermissions(existing.permissions);
        }
      } catch (cause) {
        setLoadError(cause instanceof Error ? cause.message : t('roles.editor.error.load'));
      }
    }
    void load();
  }, [roleId, t]);

  const granted = useMemo(() => {
    if (!matrix) return 0;
    return matrix.sections.reduce(
      (running, section) => running + sectionProgress(section, permissions).granted,
      0,
    );
  }, [matrix, permissions]);

  /**
   * Sections in domain order, each carrying the heading it should be introduced by.
   *
   * Flattened to one list rather than nested, because the matrix is a table: a domain wrapper
   * element would have to be a `tbody`, and nesting one inside another is not valid. So the
   * heading rides on the first section of its domain instead.
   *
   * A section whose label maps to no domain — Dashboard, which summarises all of them — keeps
   * its place at the top with no heading, exactly as it does in the rail.
   */
  const orderedSections = useMemo(() => {
    if (!matrix) return [];

    const { ungrouped, domains } = groupByDomain(matrix.sections, (section) => section.labelKey);

    return [
      ...ungrouped.map((section) => ({ ...section, domainLabelKey: undefined })),
      ...domains.flatMap((domain) =>
        domain.groups.map((section, index) => ({
          ...section,
          // Only the first section of a domain introduces it.
          domainLabelKey: index === 0 ? domain.labelKey : undefined,
        })),
      ),
    ];
  }, [matrix]);

  /**
   * One checkbox, kept valid against the server's rule that every other grant needs view.
   *
   * Ticking edit alone used to be allowed here and refused on save, naming the screen in an error
   * strip at the top of a forty-row matrix — so the row had to be found again and fixed by hand.
   * Now ticking any other action brings view with it, and unticking view clears the row: the grants
   * left behind would describe an account that cannot open the screen they apply to.
   */
  const toggle = useCallback((screen: ScreenPermission, action: string): void => {
    setPermissions((current) => {
      const held = current[screen.key] ?? [];
      const gated = screen.actions.includes('view');

      let next: string[];
      if (held.includes(action)) {
        next = gated && action === 'view' ? [] : held.filter((entry) => entry !== action);
      } else {
        next = [...held, action];
        if (gated && action !== 'view' && !next.includes('view')) next.push('view');
      }
      return { ...current, [screen.key]: next };
    });
  }, []);

  /**
   * Ticking a row implies view.
   *
   * A grant to change a record without the ability to open it describes an account that
   * cannot use the permission it holds, and the server refuses it. Adding view here
   * means the row does not have to be fixed after the save fails.
   */
  const setRow = useCallback((screen: ScreenPermission, on: boolean): void => {
    setPermissions((current) => ({
      ...current,
      [screen.key]: on ? screenActions(screen) : [],
    }));
  }, []);

  const setAll = useCallback(
    (on: boolean): void => {
      if (!matrix) return;
      const next: Record<string, string[]> = {};
      for (const section of matrix.sections) {
        for (const screen of section.screens) {
          next[screen.key] = on ? screenActions(screen) : [];
        }
      }
      setPermissions(next);
    },
    [matrix],
  );

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      // Empty rows are dropped so the stored shape reads as a list of what the role can
      // do rather than every screen with mostly empty arrays.
      const cleaned = Object.fromEntries(
        Object.entries(permissions).filter(([, actions]) => actions.length > 0),
      );

      if (roleId !== null) {
        await rolesApi.update(roleId, {
          ...(role?.systemRole === true ? {} : { name: name.trim(), status }),
          description: description.trim(),
          permissions: cleaned,
        });
      } else {
        await rolesApi.create({
          name: name.trim(),
          description: description.trim(),
          status,
          permissions: cleaned,
        });
      }
      void navigate('/tetapan/peranan');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('roles.editor.error.save'));
    } finally {
      setBusy(false);
    }
  }

  const title =
    roleId === null ? t('roles.action.new') : loadError !== null ? '' : (role?.name ?? '');

  const pristine = {
    name: role?.name ?? '',
    description: role?.description ?? '',
    status: role?.status ?? 'active',
    permissions: role?.permissions ?? {},
  };
  const dirty =
    name !== pristine.name ||
    description !== pristine.description ||
    status !== pristine.status ||
    !samePermissions(permissions, pristine.permissions);

  function discard(): void {
    setName(pristine.name);
    setDescription(pristine.description);
    setStatus(pristine.status);
    setPermissions(pristine.permissions);
    setError(null);
  }

  const ready = matrix !== null && (roleId === null || role !== null);
  const locked = role?.systemRole === true;
  const span = (matrix?.standardActions.length ?? 0) + 3;

  return (
    <SheetPage
      heading={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink />
          {title}
          {role !== null && (
            <span className="text-[13px] font-normal text-slate-700">
              <StateText state={role.status === 'active' ? 'ok' : 'off'}>
                <T k={role.status === 'active' ? 'app.status.active' : 'app.status.inactive'} />
              </StateText>
            </span>
          )}
        </span>
      }
      {...(role === null
        ? {}
        : {
            note: [
              ...(locked ? [t('roles.detail.systemRole')] : []),
              t('roles.editor.affected', { count: role.accountCount }),
            ].join(' · '),
          })}
    >
      {(actions) => (
        <>
          {ready && !readOnly && (
            <SaveBar
              slot={actions}
              dirty={dirty}
              busy={busy}
              incomplete={name.trim().length === 0}
              onDiscard={discard}
              onSave={() => void submit()}
            />
          )}
          <Outcome error={loadError ?? error} />

          {!ready && loadError === null && <Spinner />}

          {ready && (
            <>
              <Row title="roles.editor.details">
                <div className={COLUMNS}>
                  <Field
                    id="role-name"
                    label="roles.editor.name"
                    {...(locked ? { help: t('roles.editor.name.locked') } : {})}
                  >
                    <input
                      id="role-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder={t('roles.editor.name.placeholder')}
                      disabled={readOnly || locked}
                      className={FIELD}
                    />
                  </Field>
                  <Field id="role-description" label="roles.editor.description">
                    <input
                      id="role-description"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder={t('roles.editor.description.placeholder')}
                      disabled={readOnly}
                      className={FIELD}
                    />
                  </Field>
                  <Field id="role-status" label="roles.editor.status">
                    <select
                      id="role-status"
                      value={status}
                      onChange={(event) => setStatus(event.target.value as typeof status)}
                      disabled={readOnly || locked}
                      className={FIELD}
                    >
                      <option value="active">{t('app.status.active')}</option>
                      <option value="inactive">{t('app.status.inactive')}</option>
                    </select>
                  </Field>
                  {/* Said only while it is true: everybody holding the role is locked out. */}
                  {status === 'inactive' && (
                    <Note tone="danger">
                      <T k="roles.editor.status.warning" />
                    </Note>
                  )}
                  {!readOnly && granted === matrix.total && (
                    <Note tone="danger">
                      <T k="roles.editor.fullAccess" />
                    </Note>
                  )}
                </div>
              </Row>

              <section className="border-t border-slate-200 px-4 py-5 md:px-6">
                <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <h2 className="flex items-center gap-0.5 text-sm font-semibold text-slate-800">
                    <T k="roles.editor.matrix.title" />
                    <InfoTip
                      label={t('roles.editor.matrix.title')}
                      text={`${t('roles.editor.matrix.subtitle')} ${t('roles.editor.hint')}`}
                    />
                  </h2>
                  <span className="text-[13px] text-slate-500 tabular-nums">
                    <T k="roles.editor.matrix.granted" vars={{ granted, total: matrix.total }} />
                  </span>
                  {!readOnly && (
                    <span className="ml-auto flex gap-2">
                      <SheetButton onClick={() => setAll(false)}>
                        <T k="roles.editor.clearAll" />
                      </SheetButton>
                      <SheetButton onClick={() => setAll(true)}>
                        <T k="roles.editor.selectAll" />
                      </SheetButton>
                    </span>
                  )}
                </div>

                {/* `relative`, so the hidden column name scrolls with the table and not off the page. */}
                <div className="relative overflow-x-auto">
                  <table className="w-full text-[13px] text-slate-800">
                    <caption className="sr-only">
                      <T k="roles.editor.matrix.caption" />
                    </caption>
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th scope="col" className="py-2 pr-4 font-medium">
                          <T k="roles.editor.matrix.column.screen" />
                        </th>
                        {matrix.standardActions.map((action) => (
                          <th
                            key={action}
                            scope="col"
                            className="w-16 px-2 py-2 text-center font-medium"
                          >
                            <TEnum k={matrix.actionLabels[action]} fallback={action} />
                          </th>
                        ))}
                        <th scope="col" className="py-2 pr-4 pl-6 font-medium">
                          <T k="roles.editor.matrix.column.others" />
                        </th>
                        <th scope="col" className="w-20 py-2">
                          <span className="sr-only">
                            <T k="roles.editor.matrix.column.fullRow" />
                          </span>
                        </th>
                      </tr>
                    </thead>

                    {/*
                      Partitioned by the same shared mapping the sidebar uses, in its order: one
                      grants access to the screens the other navigates to, and a role editor whose
                      sections disagreed with the sidebar would be asking somebody to grant in one
                      arrangement and check the result in another.
                    */}
                    {orderedSections.map((section) => {
                      const progress = sectionProgress(section, permissions);
                      const complete = progress.granted === progress.total;

                      return (
                        <tbody key={section.key}>
                          {/* In the section's own `tbody`, so a page is never broken between the
                              domain's heading and the first row it introduces. */}
                          {section.domainLabelKey !== undefined && (
                            <tr>
                              <th
                                scope="colgroup"
                                colSpan={span}
                                className="pt-6 pb-2 text-left text-sm font-semibold"
                              >
                                <T k={section.domainLabelKey} />
                              </th>
                            </tr>
                          )}

                          <tr className="border-t border-slate-200 bg-slate-100">
                            <th scope="colgroup" colSpan={span} className="px-3 py-1.5 text-left">
                              <span className="flex flex-wrap items-center gap-x-3">
                                <span className="font-semibold">
                                  <T k={section.labelKey} />
                                </span>
                                <span className="font-normal text-slate-500 tabular-nums">
                                  {progress.granted} / {progress.total}
                                </span>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      for (const screen of section.screens) {
                                        setRow(screen, !complete);
                                      }
                                    }}
                                    className="ml-auto font-medium text-slate-600 hover:text-slate-900 hover:underline"
                                  >
                                    <T
                                      k={
                                        complete
                                          ? 'roles.editor.section.clear'
                                          : 'roles.editor.section.select'
                                      }
                                    />
                                  </button>
                                )}
                              </span>
                            </th>
                          </tr>

                          {section.screens.map((screen) => {
                            const held = new Set(permissions[screen.key] ?? []);
                            const full = screenActions(screen).every((action) => held.has(action));
                            /*
                              Where the screen is in the sidebar, when the row it sits behind has a
                              different name: the sidebar lists jobs and this lists screens.
                            */
                            const about = [
                              ...(screen.menuKey === undefined
                                ? []
                                : [`${t('roles.editor.screen.menu')} ${t(screen.menuKey)}.`]),
                              ...(screen.noteKey === undefined ? [] : [t(screen.noteKey)]),
                            ].join(' ');

                            return (
                              <tr
                                key={screen.key}
                                className="border-t border-slate-200 hover:bg-slate-50"
                              >
                                <th
                                  scope="row"
                                  className="min-w-48 py-1.5 pr-4 pl-3 text-left font-normal"
                                >
                                  <span className="flex min-h-6 items-center gap-0.5">
                                    <T k={screen.labelKey} />
                                    {about !== '' && (
                                      <InfoTip label={t(screen.labelKey)} text={about} />
                                    )}
                                    {screen.planned === true && (
                                      <span className="ml-2 text-slate-500">
                                        <StateWord>
                                          <T k="roles.editor.screen.planned" />
                                        </StateWord>
                                      </span>
                                    )}
                                  </span>
                                </th>

                                {matrix.standardActions.map((action) => (
                                  <td key={action} className="px-2 py-1.5 text-center">
                                    {screen.actions.includes(action) ? (
                                      <input
                                        type="checkbox"
                                        checked={held.has(action)}
                                        disabled={readOnly}
                                        onChange={() => toggle(screen, action)}
                                        aria-label={t('roles.editor.checkbox.aria', {
                                          action: tEnum(matrix.actionLabels[action], action),
                                          screen: t(screen.labelKey),
                                        })}
                                        className="size-4 align-middle"
                                      />
                                    ) : (
                                      <span
                                        className="text-slate-400"
                                        aria-label={t('roles.editor.notApplicable')}
                                      >
                                        —
                                      </span>
                                    )}
                                  </td>
                                ))}

                                <td className="py-1.5 pr-4 pl-6">
                                  <span className="flex flex-wrap gap-x-5 gap-y-1">
                                    {(screen.custom ?? []).map((action) => (
                                      <label
                                        key={action.id}
                                        title={
                                          action.noteKey === undefined
                                            ? undefined
                                            : t(action.noteKey)
                                        }
                                        className="inline-flex items-center gap-2"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={held.has(action.id)}
                                          disabled={readOnly}
                                          onChange={() => toggle(screen, action.id)}
                                          className="size-4 shrink-0"
                                        />
                                        <T k={action.labelKey} />
                                      </label>
                                    ))}
                                  </span>
                                </td>

                                <td className="py-1.5 pr-3 text-right">
                                  {!readOnly && (
                                    <button
                                      type="button"
                                      onClick={() => setRow(screen, !full)}
                                      className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
                                    >
                                      <T
                                        k={full ? 'roles.editor.row.clear' : 'roles.editor.row.all'}
                                      />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      );
                    })}
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </SheetPage>
  );
}

/** The same grants, whatever order they were ticked in. A row with none is no row. */
function samePermissions(left: Record<string, string[]>, right: Record<string, string[]>): boolean {
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
    sameSet(left[key] ?? [], right[key] ?? []),
  );
}

function BackLink(): ReactNode {
  const navigate = useNavigate();
  const { t } = useLabels();
  return (
    <button
      type="button"
      onClick={() => void navigate('/tetapan/peranan')}
      aria-label={t('roles.editor.back.aria')}
      className="-ml-1.5 grid size-8 place-items-center rounded-[1px] text-slate-600 hover:bg-slate-200/70"
    >
      <ArrowLeft className="size-4" aria-hidden />
    </button>
  );
}
