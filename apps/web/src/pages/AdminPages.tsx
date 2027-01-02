/**
 * The administrator's screens over all tenants: the list, a new one, and the log.
 */
import { STATES, type LabelKey } from '@attendance/shared';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';

import { List, useLoaded, When } from '../components/AdminParts';
import {
  BackToTenants,
  EndsOn,
  LetterFields,
  NO_LETTER,
  PeriodFields,
  Status,
  STATUSES,
  today,
  wrongOrder,
  yearFrom,
  type LetterDraft,
  type TenantArrival,
} from '../components/TenantParts';
import {
  COLUMNS,
  EmptyList,
  Field,
  FIELD,
  Outcome,
  Pager,
  Row,
  SheetActions,
  SheetButton,
  SheetPage,
  StateFilter,
  Toolbar,
} from '../components/SettingsSheet';
import { adminApi, TENANT_TYPES, type Action, type TenantStatus, type TenantType, type Visit } from '../lib/admin-api';
import { ApiError } from '../lib/api';
import { intlLocale, T, useLabels } from '../lib/translation';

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
              options={STATUSES.filter(
                ({ id, usual }) => usual || status === id || tenants.some((tenant) => tenant.status === id),
              ).map(({ id, state, label }) => ({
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
              minWidth="min-w-[980px]"
              columns={[
                { label: 'admin.column.tenant' },
                { label: 'admin.column.owner' },
                { label: 'admin.column.staff', end: true },
                { label: 'admin.column.terminals', end: true },
                { label: 'admin.column.activity' },
                { label: 'admin.column.ends' },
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
                  <td className="whitespace-nowrap">
                    <EndsOn date={tenant.endsOn} />
                  </td>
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
            {t('panel.footer.showing', {
              shown: number.format(shown.length),
              total: number.format(tenants.length),
            })}
          </p>
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------

type Problems = Partial<Record<'name' | 'ownerName' | 'ownerEmail' | 'endsOn', string>>;

export function NewTenantPage(): ReactNode {
  const { t } = useLabels();
  const navigate = useNavigate();
  const [letter, setLetter] = useState<LetterDraft>(NO_LETTER);
  const [form, setForm] = useState({
    startsOn: today(),
    endsOn: yearFrom(today()),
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
      ...(wrongOrder(form) ? { endsOn: t('error.tenant.period') } : {}),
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
        startsOn: form.startsOn || null,
        endsOn: form.endsOn || null,
      });
      let letterProblem: string | null = null;
      if (letter.file !== null) {
        // The tenant exists by now, so a letter that fails is reported on its page, to be added there.
        await adminApi.addLetter(made.tenant.id, { ...letter, file: letter.file }).catch((cause: unknown) => {
          letterProblem = cause instanceof Error ? cause.message : t('admin.error.load');
        });
      }
      // Carried in the page's own state: the link is shown once and is nowhere else.
      void navigate(`/pusat/tenant/${String(made.tenant.id)}`, {
        replace: true,
        state: {
          invitation: made.invitation,
          letterProblem,
        } satisfies TenantArrival,
      });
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
          <Row title="admin.group.period" help={t('admin.group.period.help')}>
            <div className={COLUMNS}>
              <PeriodFields
                startsOn={form.startsOn}
                endsOn={form.endsOn}
                disabled={busy}
                problem={problems.endsOn}
                onChange={change}
              />
            </div>
          </Row>
          <Row title="admin.group.letters" help={t('admin.group.letters.help')}>
            <div className={COLUMNS}>
              <LetterFields value={letter} onChange={setLetter} disabled={busy} />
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

const ACTIONS: Record<string, LabelKey> = {
  'tenant.create': 'admin.action.tenant.create',
  'tenant.edit': 'admin.action.tenant.edit',
  'tenant.invite': 'admin.action.tenant.invite',
  'tenant.suspend': 'admin.action.tenant.suspend',
  'tenant.restore': 'admin.action.tenant.restore',
  'tenant.delete': 'admin.action.tenant.delete',
  'letter.add': 'admin.action.letter.add',
  'letter.remove': 'admin.action.letter.remove',
  'administrator.invite': 'admin.action.administrator.invite',
  'administrator.off': 'admin.action.administrator.off',
  'mail.change': 'admin.action.mail.change',
  'account.password': 'admin.action.account.password',
  'account.twoFactor': 'admin.action.account.twoFactor',
};

export function LogPage(): ReactNode {
  const { t } = useLabels();
  const [tab, setTab] = useState('lawatan');
  return (
    <SheetPage
      title="admin.visits"
      help={t('admin.visits.help')}
      tabsLabel={t('admin.log.tabs')}
      tabs={[
        { id: 'lawatan', label: 'admin.log.visits' },
        { id: 'tindakan', label: 'admin.log.actions' },
      ]}
      active={tab}
      onTab={setTab}
    >
      {() => (tab === 'lawatan' ? <Visits /> : <Actions />)}
    </SheetPage>
  );
}

function Actions(): ReactNode {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const read = useCallback(() => adminApi.actions(page, pageSize), [page, pageSize]);
  const { value, busy, error } = useLoaded<{
    total: number;
    actions: Action[];
  }>(read);
  if (value === null || value.actions.length === 0) {
    return error !== null ? (
      <Outcome error={error} />
    ) : (
      <div className="px-4 md:px-6">
        <EmptyList loading={busy && value === null}>
          <T k="admin.actions.empty" />
        </EmptyList>
      </div>
    );
  }
  return (
    <>
      <Outcome error={error} />
      <List
        minWidth="min-w-[640px]"
        columns={[
          { label: 'admin.column.administrator' },
          { label: 'admin.column.action' },
          { label: 'admin.column.subject' },
          { label: 'admin.column.at' },
        ]}
      >
        {value.actions.map((each) => {
          const label = ACTIONS[each.action];
          return (
            <tr key={each.id}>
              <th scope="row" className="font-semibold text-slate-900">
                {each.administrator}
              </th>
              <td>{label === undefined ? each.action : <T k={label} />}</td>
              <td className="break-words">{each.subject ?? '—'}</td>
              <td className="whitespace-nowrap">
                <When at={each.at} empty="admin.never" />
              </td>
            </tr>
          );
        })}
      </List>
      <Pager
        shown={value.actions.length}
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
  );
}

function Visits(): ReactNode {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const read = useCallback(() => adminApi.visits(page, pageSize), [page, pageSize]);
  const { value, busy, error } = useLoaded<{ total: number; visits: Visit[] }>(read);
  return (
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
  );
}
