/**
 * The administrator's screens: every tenant, the administrators, and who entered which tenant.
 */
import { STATES, type LabelKey } from '@attendance/shared';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { Dialog } from '../components/Dialog';
import {
  COLUMNS,
  EmptyList,
  Fact,
  Field,
  FIELD,
  Outcome,
  Pager,
  Row,
  SheetActions,
  SheetButton,
  SheetPage,
  StateFilter,
  StateText,
  Toolbar,
  type SheetState,
} from '../components/SettingsSheet';
import {
  adminApi,
  TENANT_TYPES,
  type Invitation,
  type TenantDetail,
  type TenantStatus,
  type TenantType,
  type Visit,
} from '../lib/admin-api';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDate, formatShortTime } from '../lib/operations-api';
import { intlLocale, T, useLabels } from '../lib/translation';

const STATUSES: ReadonlyArray<{ id: TenantStatus; state: SheetState; label: LabelKey }> = [
  { id: 'active', state: 'ok', label: 'admin.status.active' },
  { id: 'pending', state: 'waiting', label: 'admin.status.pending' },
  { id: 'suspended', state: 'bad', label: 'admin.status.suspended' },
];

function Status({ status }: { status: TenantStatus }): ReactNode {
  const shown = STATUSES.find((each) => each.id === status) ?? STATUSES[1]!;
  return (
    <StateText state={shown.state}>
      <T k={shown.label} />
    </StateText>
  );
}

/** Something read once and again on request, with the message when it could not be. */
function useLoaded<Value>(read: () => Promise<Value>): {
  value: Value | null;
  busy: boolean;
  error: string | null;
  reload: () => void;
} {
  const { t } = useLabels();
  const [value, setValue] = useState<Value | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    setBusy(true);
    read()
      .then(
        (result) => {
          if (!current) return;
          setValue(result);
          setError(null);
        },
        (cause: unknown) => {
          if (current) setError(cause instanceof Error ? cause.message : t('admin.error.load'));
        },
      )
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
    // `t` changes when the dictionary arrives, which is no reason to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, turn]);

  return { value, busy, error, reload: useCallback(() => setTurn((n) => n + 1), []) };
}

function When({ at, empty }: { at: string | null; empty: LabelKey }): ReactNode {
  return at === null ? (
    <T k={empty} />
  ) : (
    <span className="tabular-nums">
      {formatDate(at)}, {formatShortTime(at)}
    </span>
  );
}

/** A list across the whole sheet. Scrolls sideways on a phone rather than squeezing its columns. */
function List({
  columns,
  minWidth,
  children,
}: {
  columns: ReadonlyArray<{ label: LabelKey; end?: boolean; hidden?: boolean }>;
  minWidth: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="relative overflow-x-auto px-4 md:px-6">
      <table
        className={cn(
          'w-full text-left text-sm text-slate-800 [&_:is(td,th)]:pr-5 [&_:is(td,th):last-child]:pr-0 [&_td]:py-3 [&_tbody_th]:py-3 [&_tbody>tr]:border-t [&_tbody>tr]:border-slate-200',
          minWidth,
        )}
      >
        <thead>
          <tr className="text-[13px] text-slate-500">
            {columns.map(({ label, end, hidden }) => (
              <th key={label} scope="col" className={cn('py-2.5 font-medium whitespace-nowrap', end && 'text-right')}>
                <span className={hidden ? 'sr-only' : undefined}>
                  <T k={label} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function BackToTenants(): ReactNode {
  const { t } = useLabels();
  return (
    <Link
      to="/pusat"
      aria-label={t('admin.back')}
      title={t('admin.back')}
      className="mr-2 grid size-9 shrink-0 place-items-center rounded-[1px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
    >
      <ArrowLeft className="size-4" aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------------------

export function TenantsPage(): ReactNode {
  const { t, locale } = useLabels();
  const navigate = useNavigate();
  const { value, busy, error, reload } = useLoaded(adminApi.tenants);
  const [status, setStatus] = useState<TenantStatus | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [entering, setEntering] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const number = new Intl.NumberFormat(intlLocale(locale));
  const tenants = value?.tenants ?? [];
  const wanted = search.trim().toLowerCase();
  const shown = tenants.filter(
    (tenant) =>
      (status === undefined || tenant.status === status) &&
      `${tenant.name} ${tenant.ownerName} ${tenant.ownerEmail}`.toLowerCase().includes(wanted),
  );

  async function manage(id: number): Promise<void> {
    setEntering(id);
    setFailed(null);
    try {
      await adminApi.enter(id);
    } catch (cause) {
      setFailed(cause instanceof Error ? cause.message : t('admin.error.load'));
      setEntering(null);
    }
  }

  return (
    <SheetPage title="admin.tenants" help={t('admin.tenants.help')}>
      {(slot) => (
        <>
          <SheetActions slot={slot}>
            <SheetButton tone="primary" onClick={() => void navigate('/pusat/baharu')}>
              <T k="admin.new" />
            </SheetButton>
          </SheetActions>
          <Toolbar
            search={search}
            onSearch={setSearch}
            placeholder={t('admin.search')}
            refreshing={busy}
            onRefresh={reload}
          >
            <StateFilter
              active={status}
              onChange={(id) => setStatus(id as TenantStatus | undefined)}
              options={STATUSES.map(({ id, state, label }) => ({
                id,
                state,
                label: <T k={label} />,
                count: tenants.filter((tenant) => tenant.status === id).length,
              }))}
            />
          </Toolbar>
          <Outcome error={failed ?? error} />
          {shown.length === 0 ? (
            <div className="px-4 md:px-6">
              <EmptyList loading={busy && value === null}>
                <T k="admin.empty" />
              </EmptyList>
            </div>
          ) : (
            <List
              minWidth="min-w-[860px]"
              columns={[
                { label: 'admin.column.tenant' },
                { label: 'admin.column.owner' },
                { label: 'admin.column.staff', end: true },
                { label: 'admin.column.terminals', end: true },
                { label: 'admin.column.activity' },
                { label: 'admin.column.status' },
                { label: 'admin.column.actions', hidden: true },
              ]}
            >
              {shown.map((tenant) => (
                <tr key={tenant.id}>
                  <th scope="row" className="font-normal">
                    <Link
                      to={`/pusat/tenant/${String(tenant.id)}`}
                      className="font-semibold break-words text-slate-900 hover:underline"
                    >
                      {tenant.name}
                    </Link>
                    <span className="block text-[13px] text-slate-500">
                      <T k={TENANT_TYPES[tenant.type]} />
                    </span>
                  </th>
                  <td className="break-all">{tenant.ownerEmail}</td>
                  {tenant.staff === null ? (
                    <td colSpan={3} className="text-rose-700">
                      <T k="admin.unknown" />
                    </td>
                  ) : (
                    <>
                      <td className="text-right tabular-nums">{number.format(tenant.staff)}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {tenant.terminals === 0 ? (
                          <T k="admin.none" />
                        ) : (
                          `${String(tenant.terminalsOnline)} / ${String(tenant.terminals)}`
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <When at={tenant.lastActivityAt} empty="admin.never" />
                      </td>
                    </>
                  )}
                  <td>
                    <Status status={tenant.status} />
                  </td>
                  <td className="text-right">
                    <SheetButton
                      busy={entering === tenant.id}
                      disabled={entering !== null}
                      aria-label={`${t('admin.manage')}: ${tenant.name}`}
                      onClick={() => void manage(tenant.id)}
                    >
                      <T k="admin.manage" />
                    </SheetButton>
                  </td>
                </tr>
              ))}
            </List>
          )}
          <p className="border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500 tabular-nums md:px-6">
            {t('panel.footer.showing', { shown: number.format(shown.length), total: number.format(tenants.length) })}
          </p>
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------

type Problems = Partial<Record<'name' | 'ownerName' | 'ownerEmail', string>>;

export function NewTenantPage(): ReactNode {
  const { t } = useLabels();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    type: 'company' as TenantType,
    registrationNo: '',
    locale: 'en' as 'ms' | 'en',
    ownerName: '',
    ownerEmail: '',
    leaveTypes: true,
    holidayState: '',
  });
  const [problems, setProblems] = useState<Problems>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function change<Key extends keyof typeof form>(key: Key, value: (typeof form)[Key]): void {
    setForm((current) => ({ ...current, [key]: value }));
    setProblems((current) => ({ ...current, [key]: undefined }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const found: Problems = {
      ...(form.name.trim() === '' ? { name: t('admin.error.name') } : {}),
      ...(form.ownerName.trim() === '' ? { ownerName: t('admin.error.owner') } : {}),
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.ownerEmail.trim()) ? {} : { ownerEmail: t('admin.error.email') }),
    };
    setProblems(found);
    setError(null);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const made = await adminApi.create({
        ...form,
        ownerEmail: form.ownerEmail.trim(),
        holidayState: form.holidayState === '' ? null : form.holidayState,
      });
      // Carried in the page's own state: the link is shown once and is nowhere else.
      void navigate(`/pusat/tenant/${String(made.tenant.id)}`, { replace: true, state: made.invitation });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : t('admin.error.load');
      const code = cause instanceof ApiError ? cause.code : undefined;
      if (code === 'name_used') setProblems({ name: message });
      else if (code === 'email_used') setProblems({ ownerEmail: message });
      else setError(message);
      setBusy(false);
    }
  }

  const text = (key: 'name' | 'registrationNo' | 'ownerName' | 'ownerEmail', max: number): ReactNode => {
    const problem = key === 'registrationNo' ? undefined : problems[key];
    return (
      <>
        <input
          id={key}
          type={key === 'ownerEmail' ? 'email' : 'text'}
          autoComplete="off"
          maxLength={max}
          value={form[key]}
          disabled={busy}
          onChange={(event) => change(key, event.target.value)}
          aria-invalid={problem !== undefined || undefined}
          aria-describedby={problem !== undefined ? `${key}-problem` : undefined}
          className={FIELD}
        />
        {problem !== undefined && (
          <p id={`${key}-problem`} role="alert" className="mt-1 text-[13px] text-rose-700">
            {problem}
          </p>
        )}
      </>
    );
  };

  return (
    <SheetPage
      heading={
        <>
          <BackToTenants />
          <T k="admin.new" />
        </>
      }
    >
      {(slot) => (
        <form id="tenant-baharu" noValidate onSubmit={(event) => void submit(event)}>
          <SheetActions slot={slot}>
            <SheetButton disabled={busy} onClick={() => void navigate('/pusat')}>
              <T k="admin.cancel" />
            </SheetButton>
            <SheetButton tone="primary" type="submit" form="tenant-baharu" busy={busy}>
              <T k="admin.create" />
            </SheetButton>
          </SheetActions>
          <Outcome error={error} />
          <Row title="admin.group.organisation">
            <div className={COLUMNS}>
              <Field id="name" label="admin.field.name" span={2}>
                {text('name', 160)}
              </Field>
              <Field id="type" label="admin.field.type">
                <select
                  id="type"
                  value={form.type}
                  disabled={busy}
                  onChange={(event) => change('type', event.target.value as TenantType)}
                  className={FIELD}
                >
                  {Object.entries(TENANT_TYPES).map(([type, label]) => (
                    <option key={type} value={type}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="registrationNo" label="admin.field.registration.optional" span={2}>
                {text('registrationNo', 64)}
              </Field>
              <Field id="locale" label="admin.field.language">
                <select
                  id="locale"
                  value={form.locale}
                  disabled={busy}
                  onChange={(event) => change('locale', event.target.value as 'ms' | 'en')}
                  className={FIELD}
                >
                  <option value="en">English</option>
                  <option value="ms">Bahasa Melayu</option>
                </select>
              </Field>
            </div>
          </Row>
          <Row title="admin.group.owner" help={t('admin.group.owner.help')}>
            <div className={COLUMNS}>
              <Field id="ownerName" label="admin.field.fullName" span={2}>
                {text('ownerName', 120)}
              </Field>
              <Field id="ownerEmail" label="admin.field.email">
                {text('ownerEmail', 190)}
              </Field>
            </div>
          </Row>
          <Row title="admin.group.data" help={t('admin.group.data.help')}>
            <div className={COLUMNS}>
              <Field id="holidayState" label="admin.field.holidays">
                <select
                  id="holidayState"
                  value={form.holidayState}
                  disabled={busy}
                  onChange={(event) => change('holidayState', event.target.value)}
                  className={FIELD}
                >
                  <option value="">{t('admin.field.holidays.none')}</option>
                  {STATES.map((state) => (
                    <option key={state.code} value={state.code}>
                      {state.label}
                    </option>
                  ))}
                </select>
              </Field>
              <label className="flex items-center gap-2.5 self-end text-sm text-slate-800 lg:h-9">
                <input
                  type="checkbox"
                  checked={form.leaveTypes}
                  disabled={busy}
                  onChange={(event) => change('leaveTypes', event.target.checked)}
                  className="accent-brand-700 size-4"
                />
                <T k="admin.field.leaveTypes" />
              </label>
            </div>
          </Row>
        </form>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------

function size(bytes: number): string {
  const megabytes = bytes / 1024 / 1024;
  if (bytes === 0) return '0 MB';
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(1)} GB` : `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB`;
}

export function TenantPage(): ReactNode {
  const { t, locale } = useLabels();
  const id = Number(useParams()['id']);
  const location = useLocation();
  const read = useCallback(() => adminApi.tenant(id), [id]);
  const { value: tenant, busy, error, reload } = useLoaded<TenantDetail>(read);
  const [invitation, setInvitation] = useState<Invitation | null>(
    (location.state as Invitation | null) ?? null,
  );
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const closeDialog = useCallback(() => setAsking(false), []);

  async function run(work: () => Promise<unknown>): Promise<void> {
    setWorking(true);
    setFailed(null);
    try {
      await work();
      reload();
    } catch (cause) {
      setFailed(cause instanceof Error ? cause.message : t('admin.error.load'));
    } finally {
      setWorking(false);
      setAsking(false);
    }
  }

  if (tenant === null) {
    return (
      <SheetPage heading={<BackToTenants />}>
        {() => (error !== null ? <Outcome error={error} /> : <EmptyList loading={busy}>{null}</EmptyList>)}
      </SheetPage>
    );
  }

  return (
    <SheetPage
      heading={
        <>
          <BackToTenants />
          <span className="min-w-0 break-words">{tenant.name}</span>
          <span className="ml-3 text-sm font-normal">
            <Status status={tenant.status} />
          </span>
        </>
      }
    >
      {(slot) => (
        <>
          <SheetActions slot={slot}>
            <SheetButton tone="primary" busy={working} onClick={() => void run(() => adminApi.enter(id))}>
              <T k="admin.manage" />
            </SheetButton>
          </SheetActions>
          <Outcome error={failed ?? error} />
          <Row title="admin.group.organisation">
            <div className={COLUMNS}>
              <Fact label="admin.field.type" value={<T k={TENANT_TYPES[tenant.type]} />} />
              <Fact label="admin.field.registration" value={tenant.registrationNo ?? <T k="admin.notGiven" />} />
              <Fact label="admin.field.language" value={tenant.locale === 'ms' ? 'Bahasa Melayu' : 'English'} />
              <Fact label="admin.field.created" value={formatDate(tenant.createdAt)} />
            </div>
          </Row>
          <Row title="admin.group.owner">
            <div className={COLUMNS}>
              <Fact label="admin.field.fullName" value={tenant.ownerName} />
              <Fact label="admin.field.email" value={tenant.ownerEmail} span={2} />
            </div>
            {tenant.status === 'pending' && (
              <div className="mt-4 space-y-3">
                {invitation !== null && <InvitationResult invitation={invitation} email={tenant.ownerEmail} />}
                <SheetButton
                  busy={working}
                  onClick={() => void run(async () => setInvitation(await adminApi.invite(id)))}
                >
                  <T k="admin.invite.again" />
                </SheetButton>
              </div>
            )}
          </Row>
          <Row title="admin.group.usage">
            <div className={COLUMNS}>
              <Fact
                label="admin.column.staff"
                value={
                  tenant.staff === null ? (
                    <T k="admin.unknown" />
                  ) : (
                    new Intl.NumberFormat(intlLocale(locale)).format(tenant.staff)
                  )
                }
              />
              <Fact
                label="admin.field.terminals"
                value={
                  tenant.terminals === null ? (
                    <T k="admin.unknown" />
                  ) : tenant.terminals === 0 ? (
                    <T k="admin.none" />
                  ) : (
                    `${String(tenant.terminalsOnline)} / ${String(tenant.terminals)}`
                  )
                }
              />
              <Fact label="admin.column.activity" value={<When at={tenant.lastActivityAt} empty="admin.never" />} />
              <Fact label="admin.field.files" value={size(tenant.storedBytes)} />
              <Fact label="admin.field.backup" value={<When at={tenant.lastBackupAt} empty="admin.notYet" />} />
            </div>
          </Row>
          <Row title="admin.group.access" help={t('admin.group.access.help')}>
            {tenant.status === 'suspended' ? (
              <SheetButton busy={working} onClick={() => void run(() => adminApi.restore(id))}>
                <T k="admin.restore" />
              </SheetButton>
            ) : (
              <SheetButton tone="danger" disabled={working} onClick={() => setAsking(true)}>
                <T k="admin.suspend" />
              </SheetButton>
            )}
          </Row>
          {asking && (
            <Dialog title={t('admin.suspend.title', { name: tenant.name })} onClose={closeDialog}>
              <p className="text-sm text-slate-700">
                <T k="admin.group.access.help" />
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <SheetButton disabled={working} onClick={closeDialog}>
                  <T k="admin.cancel" />
                </SheetButton>
                <SheetButton tone="danger" busy={working} onClick={() => void run(() => adminApi.suspend(id))}>
                  <T k="admin.suspend" />
                </SheetButton>
              </div>
            </Dialog>
          )}
        </>
      )}
    </SheetPage>
  );
}

function InvitationResult({ invitation, email }: { invitation: Invitation; email: string }): ReactNode {
  const { t } = useLabels();
  const [copied, setCopied] = useState(false);
  if (invitation.sent) {
    return (
      <p role="status" className="text-sm text-slate-700">
        <T k="admin.invite.sent" vars={{ email }} />
      </p>
    );
  }
  return (
    <div role="status" className="max-w-2xl border-l-2 border-slate-400 pl-3 text-sm text-slate-700">
      <p>
        <T k="admin.invite.link" vars={{ email }} />
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          readOnly
          aria-label={t('admin.invite.copy')}
          value={invitation.link}
          onFocus={(event) => event.target.select()}
          className={cn(FIELD, 'min-w-0 flex-1 basis-60')}
        />
        <SheetButton
          onClick={() => {
            // Refused on a page not served over HTTPS; the address can still be selected and copied.
            void navigator.clipboard?.writeText(invitation.link).then(
              () => setCopied(true),
              () => undefined,
            );
          }}
        >
          <T k={copied ? 'admin.invite.copied' : 'admin.invite.copy'} />
        </SheetButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function AdministratorsPage(): ReactNode {
  const { t } = useLabels();
  const { value, busy, error } = useLoaded(adminApi.administrators);
  return (
    <SheetPage title="admin.administrators" help={t('admin.administrators.help')}>
      {() =>
        value === null ? (
          error !== null ? <Outcome error={error} /> : <EmptyList loading={busy}>{null}</EmptyList>
        ) : (
          <List
            minWidth="min-w-[620px]"
            columns={[
              { label: 'admin.column.name' },
              { label: 'admin.column.email' },
              { label: 'admin.column.twoFactor' },
              { label: 'admin.column.lastLogin' },
            ]}
          >
            {value.administrators.map((each) => (
              <tr key={each.id}>
                <th scope="row" className="font-semibold text-slate-900">
                  {each.name}
                </th>
                <td className="break-all">{each.email}</td>
                <td>
                  <StateText state={each.twoFactor ? 'ok' : 'bad'}>
                    <T k={each.twoFactor ? 'admin.on' : 'admin.off'} />
                  </StateText>
                </td>
                <td className="whitespace-nowrap">
                  <When at={each.lastLoginAt} empty="admin.never" />
                </td>
              </tr>
            ))}
          </List>
        )
      }
    </SheetPage>
  );
}

export function VisitsPage(): ReactNode {
  const { t } = useLabels();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const read = useCallback(() => adminApi.visits(page, pageSize), [page, pageSize]);
  const { value, busy, error } = useLoaded<{ total: number; visits: Visit[] }>(read);
  return (
    <SheetPage title="admin.visits" help={t('admin.visits.help')}>
      {() => (
        <>
          <Outcome error={error} />
          {value === null || value.visits.length === 0 ? (
            error === null && (
              <div className="px-4 md:px-6">
                <EmptyList loading={busy && value === null}>
                  <T k="admin.visits.empty" />
                </EmptyList>
              </div>
            )
          ) : (
            <>
              <List
                minWidth="min-w-[720px]"
                columns={[
                  { label: 'admin.column.administrator' },
                  { label: 'admin.column.tenant' },
                  { label: 'admin.column.entered' },
                  { label: 'admin.column.left' },
                  { label: 'admin.column.changes', end: true },
                ]}
              >
                {value.visits.map((visit) => (
                  <tr key={visit.id}>
                    <th scope="row" className="font-semibold text-slate-900">
                      {visit.administrator}
                    </th>
                    <td>{visit.tenant ?? '—'}</td>
                    <td className="whitespace-nowrap">
                      <When at={visit.enteredAt} empty="admin.never" />
                    </td>
                    <td className="whitespace-nowrap">
                      <When at={visit.leftAt} empty="admin.inside" />
                    </td>
                    <td className="text-right tabular-nums">{visit.changes}</td>
                  </tr>
                ))}
              </List>
              <Pager
                shown={value.visits.length}
                total={value.total}
                page={page}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </>
          )}
        </>
      )}
    </SheetPage>
  );
}
