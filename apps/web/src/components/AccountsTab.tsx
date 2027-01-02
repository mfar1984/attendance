import { Ban, ChevronDown, CircleCheck, KeyRound, Pencil, ShieldOff, Trash2 } from 'lucide-react';
import type { LabelKey } from '@attendance/shared';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime } from '../lib/operations-api';
import {
  USER_STATUS_LABELS,
  usersApi,
  type AccountCandidate,
  type AccountRoleOption,
  type UserPage,
  type UserRow,
  type UserStatus,
} from '../lib/settings-api';
import { T, TEnum, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { InfoTip } from './InfoTip';
import { RemoveDialog } from './RemoveDialog';
import {
  COLUMNS,
  EmptyList,
  FIELD,
  Fact,
  Field,
  FilterSelect,
  IconAction,
  Outcome,
  Pager,
  SheetActions,
  SheetButton,
  SheetTable,
  StateFilter,
  StateText,
  Toolbar,
  type SheetProps,
  type SheetState,
} from './SettingsSheet';
import { Note, Tick } from './SheetForm';
import { StaffPicker } from './StaffPicker';

/** The permission screen for an account type. Each is its own grant on the server. */
function accountScreen(accountType: 'admin' | 'staff'): string {
  return accountType === 'admin' ? 'settings.users.admin' : 'settings.users.staff';
}

/** The policy default, used only until the first list read reports the configured value. */
const DEFAULT_PASSWORD_MIN = 12;

/**
 * Accounts of one type.
 *
 * Split by what the account is for rather than by permission level: an administrator
 * login and a staff app login are the same table row but completely different
 * operational concerns, and mixing a dozen administrators into five thousand app
 * logins makes neither usable.
 */
export function AccountsTab({
  actions,
  accountType,
  onChanged,
}: SheetProps & {
  accountType: 'admin' | 'staff';
  onChanged: () => void;
}): ReactNode {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [status, setStatus] = useState<UserStatus | undefined>(undefined);
  const [roleId, setRoleId] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [data, setData] = useState<UserPage | null>(null);
  const [roles, setRoles] = useState<AccountRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [suspending, setSuspending] = useState<UserRow | null>(null);
  const [removing, setRemoving] = useState<UserRow | null>(null);
  const [resettingTwoFactor, setResettingTwoFactor] = useState<UserRow | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  const screen = accountScreen(accountType);
  const admin = accountType === 'admin';
  const minLength = data?.limits.passwordMinLength ?? DEFAULT_PASSWORD_MIN;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(
        await usersApi.list({
          accountType,
          status,
          ...(roleId !== '' ? { roleId: Number(roleId) } : {}),
          search: debounced.length > 0 ? debounced : undefined,
          page,
          pageSize,
        }),
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.load'));
    } finally {
      setLoading(false);
    }
  }, [accountType, status, roleId, debounced, page, pageSize, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void usersApi
      .roles()
      .then(setRoles)
      .catch(() => setRoles([]));
  }, []);

  const refresh = useCallback(() => {
    void load();
    onChanged();
  }, [load, onChanged]);

  /** Reactivation only. Suspending goes through its confirmation. */
  async function reactivate(row: UserRow): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await usersApi.update(row.id, { status: 'active' });
      setNotice(t('users.reactivated', { email: row.email }));
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.status'));
    }
  }

  const rows = data?.rows ?? [];

  return (
    <>
      {can(screen, 'create') && (
        <SheetActions slot={actions}>
          <SheetButton tone="primary" onClick={() => setCreating(true)}>
            <T k={admin ? 'users.action.newAdmin' : 'users.action.newStaff'} />
          </SheetButton>
        </SheetActions>
      )}

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('users.search')}
        refreshing={loading}
        onRefresh={refresh}
      >
        <StateFilter
          active={status}
          onChange={(id) => {
            setStatus(id as UserStatus | undefined);
            setPage(1);
          }}
          options={(['active', 'pending', 'suspended'] as UserStatus[]).map((key) => ({
            id: key,
            state: STATUS_STATES[key],
            label: <TEnum k={USER_STATUS_LABELS[key]} fallback={key} />,
            count: data?.statuses[key] ?? 0,
          }))}
        />
        <div className="flex items-center gap-0.5">
          <div className="w-52">
            <FilterSelect
              label={t('users.filter.roles')}
              value={roleId}
              onChange={(value) => {
                setRoleId(value);
                setPage(1);
              }}
              options={roles.map((role) => ({ value: String(role.id), label: role.name }))}
            />
          </div>
          <InfoTip
            label={t(admin ? 'users.tab.admin' : 'users.tab.staff')}
            text={t(admin ? 'users.section.admin.subtitle' : 'users.section.staff.subtitle')}
          />
        </div>
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {rows.length === 0 ? (
          <EmptyList loading={loading}>
            <T k={admin ? 'users.empty.admin' : 'users.empty.staff'} />
          </EmptyList>
        ) : (
          <SheetTable
            columns={
              admin
                ? [
                    { label: 'users.column.email' },
                    { label: 'users.column.role', className: 'w-44' },
                    { label: 'users.column.twoFactor', className: 'w-32' },
                    { label: 'users.column.lastLogin', className: 'w-44' },
                    { label: 'panel.column.created', className: 'w-28' },
                    { label: 'panel.column.status', className: 'w-32' },
                    { label: 'panel.column.actions', className: 'w-44 text-right' },
                  ]
                : [
                    { label: 'users.column.email' },
                    { label: 'users.column.staff' },
                    { label: 'users.column.device', className: 'w-32' },
                    { label: 'users.column.lastLogin', className: 'w-44' },
                    { label: 'panel.column.status', className: 'w-32' },
                    { label: 'panel.column.actions', className: 'w-36 text-right' },
                  ]
            }
          >
            {rows.map((row) => (
              <AccountRow
                key={row.id}
                row={row}
                admin={admin}
                screen={screen}
                needsTwoFactor={data?.limits.twoFactorMode === 'required'}
                expanded={open === row.id}
                onToggle={() => setOpen(open === row.id ? null : row.id)}
                onEdit={() => setEditing(row)}
                onReset={() => setResetting(row)}
                onSuspend={() => setSuspending(row)}
                onReactivate={() => void reactivate(row)}
                onDelete={() => setRemoving(row)}
                onResetTwoFactor={() => setResettingTwoFactor(row)}
              />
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

      {creating && (
        <CreateAccountDialog
          accountType={accountType}
          roles={roles}
          minLength={minLength}
          onClose={() => setCreating(false)}
          onSaved={(message) => {
            setCreating(false);
            setError(null);
            setNotice(message);
            refresh();
          }}
        />
      )}

      {editing !== null && (
        <EditAccountDialog
          account={editing}
          roles={roles}
          screen={screen}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setError(null);
            setNotice(message);
            refresh();
          }}
        />
      )}

      {resetting !== null && (
        <ResetPasswordDialog
          account={resetting}
          minLength={minLength}
          onClose={() => setResetting(null)}
          onSaved={(message) => {
            setResetting(null);
            setError(null);
            setNotice(message);
            refresh();
          }}
        />
      )}

      {suspending !== null && (
        <RemoveDialog
          title={<T k="users.suspend.title" vars={{ email: suspending.email }} />}
          titleText={t('users.suspend.title', { email: suspending.email })}
          description={<T k="users.suspend.body" />}
          submitLabel={<T k="users.suspend.submit" />}
          onConfirm={async () => {
            await usersApi.update(suspending.id, { status: 'suspended' });
            setSuspending(null);
            setError(null);
            setNotice(t('users.suspended', { email: suspending.email }));
            refresh();
          }}
          onClose={() => setSuspending(null)}
        />
      )}

      {resettingTwoFactor !== null && (
        <RemoveDialog
          title={<T k="users.twoFactor.reset.title" vars={{ email: resettingTwoFactor.email }} />}
          titleText={t('users.twoFactor.reset.title', { email: resettingTwoFactor.email })}
          description={
            <>
              <T k="users.twoFactor.reset.body" />
              {data?.limits.twoFactorMode === 'required' && (
                <>
                  {' '}
                  <T k="users.twoFactor.reset.bodyRequired" />
                </>
              )}
            </>
          }
          submitLabel={<T k="users.twoFactor.reset.submit" />}
          onConfirm={async () => {
            await usersApi.update(resettingTwoFactor.id, { resetTwoFactor: true });
            setResettingTwoFactor(null);
            setError(null);
            setNotice(t('users.twoFactor.reset.done', { email: resettingTwoFactor.email }));
            refresh();
          }}
          onClose={() => setResettingTwoFactor(null)}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="users.remove.title" vars={{ email: removing.email }} />}
          titleText={t('users.remove.title', { email: removing.email })}
          description={<T k="users.remove.suspended" />}
          onConfirm={async () => {
            await usersApi.remove(removing.id);
            setRemoving(null);
            setError(null);
            setNotice(t('users.removed', { email: removing.email }));
            refresh();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

const STATUS_STATES: Record<UserStatus, SheetState> = {
  active: 'ok',
  pending: 'waiting',
  // A decision somebody made, not a fault to chase.
  suspended: 'off',
};

function AccountRow({
  row,
  admin,
  screen,
  needsTwoFactor,
  expanded,
  onToggle,
  onEdit,
  onReset,
  onSuspend,
  onReactivate,
  onDelete,
  onResetTwoFactor,
}: {
  row: UserRow;
  admin: boolean;
  screen: string;
  /** Where 2FA is required, an administrator without it cannot sign in. */
  needsTwoFactor: boolean;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onReset: () => void;
  onSuspend: () => void;
  onReactivate: () => void;
  onDelete: () => void;
  onResetTwoFactor: () => void;
}): ReactNode {
  const { t } = useLabels();
  const { can, session } = useAuth();
  const locked = row.lockedUntil !== null && new Date(row.lockedUntil) > new Date();
  const suspended = row.status === 'suspended';
  // A login that outlived its person: the directory says gone, the account still opens.
  const orphaned = row.staff !== null && !row.staff.active && !suspended;

  const mayEdit = can(screen, 'edit') || (!admin && can(screen, 'unbind'));
  const mayToggle = can(screen, suspended ? 'activate' : 'suspend');

  return (
    <>
      <tr className={cn('align-top', suspended && 'text-slate-500')}>
        <td className="min-w-52">
          <span className="block text-sm font-medium break-all">{row.email}</span>
          {admin && row.staff !== null && (
            <span className="block text-slate-500">{row.staff.fullName}</span>
          )}
          {orphaned && (
            <span className="block text-rose-700">
              <T k="users.staffInactive" />
            </span>
          )}
        </td>

        {admin ? (
          <>
            <td>{row.role.name}</td>
            <td>
              <StateText
                state={row.twoFactorEnabled ? 'ok' : needsTwoFactor && !suspended ? 'bad' : 'off'}
              >
                <T k={row.twoFactorEnabled ? 'users.twoFactor.on' : 'users.twoFactor.off'} />
              </StateText>
            </td>
          </>
        ) : (
          <>
            <td className="min-w-44">
              {row.staff === null ? (
                '—'
              ) : (
                <>
                  <span className="block">{row.staff.fullName}</span>
                  <span className="block text-slate-500">
                    {row.staff.employeeNo} · {row.staff.department?.name ?? t('users.noDepartment')}
                  </span>
                </>
              )}
            </td>
            <td title={row.boundDeviceId ?? undefined}>
              {row.boundDeviceId === null ? (
                <span className="text-slate-500">
                  <T k="users.device.unclaimed" />
                </span>
              ) : (
                `${row.boundDeviceId.slice(0, 10)}…`
              )}
            </td>
          </>
        )}

        <td className="whitespace-nowrap tabular-nums">
          {row.lastLoginAt === null ? t('users.never') : formatDateTime(row.lastLoginAt)}
        </td>

        {admin && <td className="whitespace-nowrap tabular-nums">{formatDate(row.createdAt)}</td>}

        <td>
          <StateText state={STATUS_STATES[row.status] ?? 'off'}>
            <TEnum k={USER_STATUS_LABELS[row.status]} fallback={row.status} />
          </StateText>
          {locked && (
            <span className="block font-medium text-rose-700">
              <T k="users.locked" />
            </span>
          )}
        </td>

        <td>
          <span className="flex justify-end">
            {mayEdit && (
              <IconAction label={t('users.action.edit')} onClick={onEdit}>
                <Pencil className="size-4" aria-hidden />
              </IconAction>
            )}
            {can(screen, 'reset') && (
              <IconAction label={t('users.action.reset')} onClick={onReset}>
                <KeyRound className="size-4" aria-hidden />
              </IconAction>
            )}
            {/*
              Not on one's own row: turning off your own 2FA is done from Profile, with your
              password. The server refuses it here as well.
            */}
            {admin &&
              row.twoFactorEnabled &&
              can(screen, 'reset') &&
              row.id !== session?.accountId && (
                <IconAction label={t('users.twoFactor.reset')} onClick={onResetTwoFactor}>
                  <ShieldOff className="size-4" aria-hidden />
                </IconAction>
              )}
            {/*
              The suspend toggle. Suspending ends live sessions immediately, which is the whole
              point of it existing next to delete: it stops access now and keeps the record.
            */}
            {mayToggle && (
              <IconAction
                label={t(suspended ? 'users.action.reactivate' : 'users.action.suspend')}
                onClick={suspended ? onReactivate : onSuspend}
              >
                {suspended ? (
                  <CircleCheck className="size-4" aria-hidden />
                ) : (
                  <Ban className="size-4" aria-hidden />
                )}
              </IconAction>
            )}
            {can(screen, 'delete') && (
              <IconAction
                danger
                label={t(suspended ? 'users.action.remove' : 'users.action.suspendFirst')}
                disabled={!suspended}
                onClick={onDelete}
              >
                <Trash2 className="size-4" aria-hidden />
              </IconAction>
            )}
            <IconAction
              label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                label: t('users.expand'),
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
          <td colSpan={admin ? 7 : 6} className="px-4!">
            <div className={cn(COLUMNS, 'py-2')}>
              {orphaned && (
                <div className="col-span-full">
                  <Note tone="danger">
                    <T k="users.detail.staffInactiveWarning" />
                  </Note>
                </div>
              )}
              <Fact label="users.detail.staffName" value={row.staff?.fullName ?? '—'} />
              <Fact label="users.detail.employeeNo" value={row.staff?.employeeNo ?? '—'} />
              <Fact label="users.detail.department" value={row.staff?.department?.name ?? '—'} />
              <Fact label="users.detail.role" value={row.role.name} />
              <Fact
                label="users.detail.appCheckIn"
                value={t(
                  row.allowAppCheckIn
                    ? 'users.detail.appCheckIn.allowed'
                    : 'users.detail.appCheckIn.denied',
                )}
              />
              <Fact
                label="users.detail.boundDevice"
                value={
                  row.boundDeviceId === null
                    ? t('users.device.unclaimed')
                    : t('users.detail.boundDevice.value', {
                        id: row.boundDeviceId,
                        when: formatDateTime(row.boundDeviceAt),
                      })
                }
              />
              <Fact
                label="users.detail.failedLogins"
                value={
                  row.failedLoginCount === 0
                    ? t('users.detail.failedLogins.none')
                    : t('users.detail.failedLogins.count', { count: row.failedLoginCount })
                }
              />
              {locked && (
                <Fact label="users.detail.lockedUntil" value={formatDateTime(row.lockedUntil)} />
              )}
              <Fact label="users.detail.created" value={formatDateTime(row.createdAt)} />
              <Fact label="users.detail.accountId" value={String(row.id)} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** A dialog's name, with what it is for behind the "i". */
function ExplainedTitle({ title, help }: { title: string; help: string }): ReactNode {
  return (
    <span className="flex items-center gap-0.5">
      {title}
      <InfoTip label={title} text={help} />
    </span>
  );
}

function PasswordField({
  label,
  help,
  value,
  onChange,
  minLength,
  autoFocus = false,
}: {
  label: LabelKey;
  help: string;
  value: string;
  onChange: (value: string) => void;
  minLength: number;
  autoFocus?: boolean;
}): ReactNode {
  const { t } = useLabels();
  const short = value.length > 0 && value.length < minLength;
  return (
    <Field id="account-password" label={label} help={help}>
      <input
        id="account-password"
        type="password"
        autoComplete="new-password"
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={short ? true : undefined}
        aria-describedby={short ? 'account-password-error' : undefined}
        className={FIELD}
      />
      {short && (
        <p id="account-password-error" role="alert" className="mt-1 text-[13px] text-rose-700">
          {t('users.create.password.short', { count: minLength - value.length })}
        </p>
      )}
    </Field>
  );
}

/** The edit form's status options. A select option, so its own words rather than the badge's. */
const EDIT_STATUS_LABELS: Record<UserStatus, LabelKey> = {
  active: 'users.edit.status.active',
  pending: 'users.edit.status.pending',
  suspended: 'users.edit.status.suspended',
};

/** One option per role, with how much it grants beside the name. */
function roleOption(role: AccountRoleOption, t: ReturnType<typeof useLabels>['t']): ReactNode {
  return (
    <option key={role.id} value={role.id}>
      {t('users.create.role.option', {
        name: role.name,
        granted: role.permissionCount,
        total: role.permissionTotal,
      })}
    </option>
  );
}

function CreateAccountDialog({
  accountType,
  roles,
  minLength,
  onClose,
  onSaved,
}: {
  accountType: 'admin' | 'staff';
  roles: AccountRoleOption[];
  minLength: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}): ReactNode {
  const [chosen, setChosen] = useState<AccountCandidate | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState<number | null>(null);
  const [allowAppCheckIn, setAllowAppCheckIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  /*
    Active roles only. An inactive role refuses login to everyone holding it, so issuing a new
    account under one creates a login that cannot be used.
  */
  const offered = useMemo(() => roles.filter((role) => role.status === 'active'), [roles]);

  useEffect(() => {
    if (roleId !== null || offered.length === 0) return;
    // Defaults to the least privileged role rather than the first listed, so a
    // mis-click on save does not hand out administration.
    const fewest = [...offered].sort(
      (left, right) => left.permissionCount - right.permissionCount,
    )[0];
    if (fewest) setRoleId(fewest.id);
  }, [roleId, offered]);

  async function submit(): Promise<void> {
    if (chosen === null || roleId === null) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await usersApi.create({
        staffId: chosen.id,
        email: email.trim(),
        accountType,
        roleId,
        password,
        allowAppCheckIn,
      });
      // Two sentences, joined: the server's note, when it sends one, is a sentence of its own.
      onSaved(
        [
          t('users.created', { name: chosen.fullName }),
          ...(outcome.noteKey === undefined ? [] : [t(outcome.noteKey)]),
        ].join(' '),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.create'));
    } finally {
      setBusy(false);
    }
  }

  const titleKey = accountType === 'admin' ? 'users.create.admin' : 'users.create.staff';

  return (
    <Dialog
      title={
        <ExplainedTitle
          title={t(titleKey)}
          help={[
            t(
              accountType === 'admin'
                ? 'users.create.description'
                : 'users.create.description.staff',
            ),
            t('users.create.searchStaff.hint'),
          ].join(' ')}
        />
      }
      titleText={t(titleKey)}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        {/* Name first, then the form — the same two stages as every form that names a person. */}
        <StaffPicker<AccountCandidate>
          value={chosen}
          onChange={(candidate) => {
            setChosen(candidate);
            setEmail(candidate?.email ?? '');
          }}
          search={(query) => usersApi.searchStaff(query)}
          unavailable={(candidate) =>
            candidate.existingAccountEmail === null ? undefined : (
              <T k="users.create.taken" vars={{ email: candidate.existingAccountEmail }} />
            )
          }
        />

        {chosen !== null && (
          <>
            <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field id="account-email" label="users.create.email">
                <input
                  id="account-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={FIELD}
                />
              </Field>
              <PasswordField
                label="users.create.password"
                help={t('users.create.password.hint', { count: minLength })}
                value={password}
                onChange={setPassword}
                minLength={minLength}
              />
              <Field
                id="account-role"
                label="users.create.role"
                {...(accountType === 'admin' ? { help: t('users.create.adminWarning') } : {})}
              >
                <select
                  id="account-role"
                  value={roleId ?? ''}
                  onChange={(event) => setRoleId(Number(event.target.value))}
                  className={FIELD}
                >
                  {offered.map((role) => roleOption(role, t))}
                </select>
              </Field>
              {accountType === 'staff' && (
                <div className="sm:pt-7">
                  <Tick
                    checked={allowAppCheckIn}
                    onChange={setAllowAppCheckIn}
                    label={t('users.create.allowAppCheckIn')}
                    hint={t('users.create.allowAppCheckIn.hint')}
                  />
                </div>
              )}
            </div>

            <DialogFooter
              onClose={onClose}
              onSubmit={() => void submit()}
              busy={busy}
              disabled={email.trim().length === 0 || password.length < minLength || roleId === null}
              submitLabel={<T k="users.create.submit" />}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}

function EditAccountDialog({
  account,
  roles,
  screen,
  onClose,
  onSaved,
}: {
  account: UserRow;
  roles: AccountRoleOption[];
  screen: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}): ReactNode {
  const [roleId, setRoleId] = useState(account.role.id);
  const [status, setStatus] = useState<UserStatus>(account.status);
  const [allowAppCheckIn, setAllowAppCheckIn] = useState(account.allowAppCheckIn);
  const [resetBinding, setResetBinding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  /*
    Each field carries its own permission on the server — role and app check-in need `edit`,
    each status its own verb, the binding `unbind` — so each control is offered only to somebody
    whose save it would not refuse.
  */
  const mayEdit = can(screen, 'edit');
  const statuses = (['active', 'pending', 'suspended'] as UserStatus[]).filter(
    (option) =>
      option === account.status ||
      (option === 'active' && can(screen, 'activate')) ||
      (option === 'suspended' && can(screen, 'suspend')) ||
      (option === 'pending' && mayEdit),
  );
  const mayUnbind = account.accountType === 'staff' && can(screen, 'unbind');
  // The current role stays listed even when inactive, so the select shows what the account holds.
  const offered = roles.filter((role) => role.status === 'active' || role.id === account.role.id);

  const changed =
    roleId !== account.role.id ||
    status !== account.status ||
    allowAppCheckIn !== account.allowAppCheckIn ||
    resetBinding;

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await usersApi.update(account.id, {
        ...(roleId !== account.role.id ? { roleId } : {}),
        ...(status !== account.status ? { status } : {}),
        ...(allowAppCheckIn !== account.allowAppCheckIn ? { allowAppCheckIn } : {}),
        ...(resetBinding ? { resetDeviceBinding: true } : {}),
      });
      onSaved(t('users.updated', { email: account.email }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.update'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={account.email}
      description={account.staff?.fullName}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field id="account-role" label="users.create.role">
            <select
              id="account-role"
              value={roleId}
              onChange={(event) => setRoleId(Number(event.target.value))}
              disabled={!mayEdit}
              className={FIELD}
            >
              {offered.map((role) => roleOption(role, t))}
            </select>
          </Field>

          <Field id="account-status" label="users.edit.status">
            <select
              id="account-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as UserStatus)}
              disabled={statuses.length < 2}
              className={FIELD}
            >
              {statuses.map((option) => (
                <option key={option} value={option}>
                  {t(EDIT_STATUS_LABELS[option])}
                </option>
              ))}
            </select>
          </Field>

          {account.accountType === 'staff' && (
            <Tick
              checked={allowAppCheckIn}
              onChange={setAllowAppCheckIn}
              disabled={!mayEdit}
              label={t('users.create.allowAppCheckIn')}
              hint={t('users.create.allowAppCheckIn.hint')}
            />
          )}
          {account.boundDeviceId !== null && mayUnbind && (
            <Tick
              checked={resetBinding}
              onChange={setResetBinding}
              label={t('users.edit.resetBinding')}
              hint={t('users.edit.resetBinding.hint')}
            />
          )}

          {status === 'suspended' && account.status !== 'suspended' && (
            <Note tone="danger">
              <T k="users.edit.status.warning" />
            </Note>
          )}
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={!changed}
        />
      </div>
    </Dialog>
  );
}

/**
 * Password reset, separated from the edit form.
 *
 * A different permission (`reset`) and a different consequence: it ends every session
 * the person holds. Mixing it into the same dialog as the role dropdown invites it to
 * be changed by accident.
 */
function ResetPasswordDialog({
  account,
  minLength,
  onClose,
  onSaved,
}: {
  account: UserRow;
  minLength: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}): ReactNode {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await usersApi.update(account.id, { password });
      onSaved(t('users.reset.done', { email: account.email }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('users.error.password'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="users.reset.title" />}
      titleText={t('users.reset.title')}
      description={
        <T
          k="users.reset.description"
          vars={{ email: account.email, name: account.staff?.fullName ?? '—' }}
        />
      }
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 [&>.sticky]:-bottom-4">
        <Feedback error={error} />

        <PasswordField
          autoFocus
          label="users.reset.password"
          help={t('users.reset.password.hint', { count: minLength })}
          value={password}
          onChange={setPassword}
          minLength={minLength}
        />

        {/* Printed rather than behind the "i": it signs the person out the moment it is pressed. */}
        <Note>
          <T k="users.reset.warning" />
        </Note>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={password.length < minLength}
          submitLabel={<T k="users.reset.submit" />}
        />
      </div>
    </Dialog>
  );
}
