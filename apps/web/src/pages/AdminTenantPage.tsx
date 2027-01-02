/** One tenant: what it is, until when it may be used, its letters, and what can be done to it. */
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';

import { InvitationResult, ProofDialog, useLoaded, When } from '../components/AdminParts';
import { Dialog } from '../components/Dialog';
import {
  COLUMNS,
  EmptyList,
  Fact,
  Field,
  FIELD,
  Outcome,
  Row,
  SheetActions,
  SheetButton,
  SheetPage,
} from '../components/SettingsSheet';
import {
  BackToTenants,
  EndsOn,
  LetterFields,
  NO_LETTER,
  PeriodFields,
  Status,
  wrongOrder,
  type LetterDraft,
  type TenantArrival,
} from '../components/TenantParts';
import {
  adminApi,
  LETTER_KINDS,
  TENANT_TYPES,
  type Invitation,
  type Letter,
  type TenantDetail,
  type TenantType,
} from '../lib/admin-api';
import { ApiError } from '../lib/api';
import { formatDate, formatDateOnly } from '../lib/operations-api';
import { intlLocale, T, useLabels } from '../lib/translation';

function size(bytes: number): string {
  const megabytes = bytes / 1024 / 1024;
  if (bytes === 0) return '0 MB';
  if (megabytes < 0.1) return `${String(Math.ceil(bytes / 1024))} KB`;
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(1)} GB` : `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB`;
}

export function TenantPage(): ReactNode {
  const id = Number(useParams()['id']);
  const arrival = useLocation().state as TenantArrival | null;
  const read = useCallback(() => adminApi.tenant(id), [id]);
  const { value: tenant, busy, error, reload } = useLoaded<TenantDetail>(read);
  const [invitation, setInvitation] = useState<Invitation | null>(arrival?.invitation ?? null);
  const [editing, setEditing] = useState(false);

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
      {(slot) =>
        editing ? (
          <TenantEditor
            slot={slot}
            tenant={tenant}
            onClose={() => setEditing(false)}
            onSaved={(sent) => {
              if (sent !== null) setInvitation(sent);
              setEditing(false);
              reload();
            }}
          />
        ) : (
          <TenantView
            slot={slot}
            tenant={tenant}
            error={error}
            letterProblem={arrival?.letterProblem ?? null}
            invitation={invitation}
            onInvitation={setInvitation}
            onEdit={() => setEditing(true)}
            reload={reload}
          />
        )
      }
    </SheetPage>
  );
}

function TenantView({
  slot,
  tenant,
  error,
  letterProblem,
  invitation,
  onInvitation,
  onEdit,
  reload,
}: {
  slot: HTMLElement | null;
  tenant: TenantDetail;
  error: string | null;
  letterProblem: string | null;
  invitation: Invitation | null;
  onInvitation: (invitation: Invitation) => void;
  onEdit: () => void;
  reload: () => void;
}): ReactNode {
  const { t, locale } = useLabels();
  const navigate = useNavigate();
  const { id } = tenant;
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(
    letterProblem === null ? null : t('admin.letter.failed', { reason: letterProblem }),
  );
  const [asking, setAsking] = useState<'suspend' | 'delete' | null>(null);
  const [typed, setTyped] = useState('');
  const closeDialog = useCallback(() => setAsking(null), []);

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
      setAsking(null);
    }
  }

  return (
    <>
      <SheetActions slot={slot}>
        <SheetButton disabled={working} onClick={onEdit}>
          <T k="admin.edit" />
        </SheetButton>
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
      <Row title="admin.group.period" help={t('admin.group.period.help')}>
        <div className={COLUMNS}>
          <Fact
            label="admin.field.starts"
            value={tenant.startsOn === null ? <T k="admin.noLimit" /> : formatDateOnly(tenant.startsOn)}
          />
          <Fact label="admin.field.ends" value={<EndsOn date={tenant.endsOn} />} />
        </div>
      </Row>
      <Row title="admin.group.owner">
        <div className={COLUMNS}>
          <Fact label="admin.field.fullName" value={tenant.ownerName} />
          <Fact label="admin.field.email" value={tenant.ownerEmail} span={2} />
        </div>
        {!tenant.accepted && (
          <div className="mt-4 space-y-3">
            {invitation !== null && <InvitationResult invitation={invitation} email={tenant.ownerEmail} />}
            <SheetButton busy={working} onClick={() => void run(async () => onInvitation(await adminApi.invite(id)))}>
              <T k="admin.invite.again" />
            </SheetButton>
          </div>
        )}
      </Row>
      <Row title="admin.group.letters" help={t('admin.group.letters.help')}>
        <Letters tenant={tenant} reload={reload} />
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
        <div className="flex flex-wrap gap-2">
          {tenant.status === 'suspended' ? (
            <>
              <SheetButton busy={working} onClick={() => void run(() => adminApi.restore(id))}>
                <T k="admin.restore" />
              </SheetButton>
              {tenant.removable && (
                <SheetButton
                  tone="danger"
                  disabled={working}
                  onClick={() => {
                    setTyped('');
                    setAsking('delete');
                  }}
                >
                  <T k="admin.delete" />
                </SheetButton>
              )}
            </>
          ) : (
            <SheetButton tone="danger" disabled={working} onClick={() => setAsking('suspend')}>
              <T k="admin.suspend" />
            </SheetButton>
          )}
        </div>
      </Row>
      {asking === 'suspend' && (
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
      {asking === 'delete' && (
        <ProofDialog
          title={t('admin.delete.title', { name: tenant.name })}
          submit="admin.delete"
          danger
          ready={typed.trim() === tenant.name}
          onClose={closeDialog}
          onSubmit={async (proof) => {
            await adminApi.remove(id, { ...proof, name: typed.trim() });
            void navigate('/pusat', { replace: true });
          }}
        >
          <p className="text-sm text-slate-700">
            <T k="admin.delete.body" />
          </p>
          <div>
            <label htmlFor="nama-tenant" className="mb-1 block text-[13px] font-medium break-words text-slate-700">
              <T
                k="admin.delete.type"
                vars={{
                  name: <strong className="font-semibold">{tenant.name}</strong>,
                }}
              />
            </label>
            <input
              id="nama-tenant"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className={FIELD}
            />
          </div>
        </ProofDialog>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

type Problems = Partial<Record<'name' | 'ownerName' | 'ownerEmail' | 'endsOn', string>>;

function TenantEditor({
  slot,
  tenant,
  onClose,
  onSaved,
}: {
  slot: HTMLElement | null;
  tenant: TenantDetail;
  onClose: () => void;
  onSaved: (invitation: Invitation | null) => void;
}): ReactNode {
  const { t } = useLabels();
  const [form, setForm] = useState({
    name: tenant.name,
    type: tenant.type,
    registrationNo: tenant.registrationNo ?? '',
    startsOn: tenant.startsOn ?? '',
    endsOn: tenant.endsOn ?? '',
    ownerName: tenant.ownerName,
    ownerEmail: tenant.ownerEmail,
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
      const { invitation } = await adminApi.edit(tenant.id, {
        name: form.name.trim(),
        type: form.type,
        registrationNo: form.registrationNo.trim(),
        startsOn: form.startsOn || null,
        endsOn: form.endsOn || null,
        owner: tenant.accepted ? null : { name: form.ownerName.trim(), email: form.ownerEmail.trim() },
      });
      onSaved(invitation);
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
    <form id="tenant-ubah" noValidate onSubmit={(event) => void submit(event)}>
      <SheetActions slot={slot}>
        <SheetButton disabled={busy} onClick={onClose}>
          <T k="admin.cancel" />
        </SheetButton>
        <SheetButton tone="primary" type="submit" form="tenant-ubah" busy={busy}>
          <T k="admin.save" />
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
      {!tenant.accepted && (
        <Row title="admin.group.owner" help={t('admin.edit.owner.help')}>
          <div className={COLUMNS}>
            <Field id="ownerName" label="admin.field.fullName" span={2}>
              {text('ownerName', 120)}
            </Field>
            <Field id="ownerEmail" label="admin.field.email">
              {text('ownerEmail', 190)}
            </Field>
          </div>
        </Row>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------

function Letters({ tenant, reload }: { tenant: TenantDetail; reload: () => void }): ReactNode {
  const { t } = useLabels();
  const [draft, setDraft] = useState<LetterDraft | null>(null);
  const [removing, setRemoving] = useState<Letter | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeDialog = useCallback(() => setRemoving(null), []);

  async function run(work: () => Promise<unknown>): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.error.load'));
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }

  return (
    <div className="space-y-4">
      {tenant.letters.length === 0 ? (
        draft === null && (
          <p className="text-sm text-slate-500">
            <T k="admin.letter.none" />
          </p>
        )
      ) : (
        <ul className="divide-y divide-slate-200 text-sm text-slate-800">
          {tenant.letters.map((letter) => (
            <li key={letter.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 first:pt-0">
              <span className="min-w-0 flex-1 basis-56">
                <span className="font-semibold text-slate-900">
                  <T k={LETTER_KINDS[letter.kind]} />
                </span>
                <span className="block text-[13px] break-words text-slate-500">
                  {[
                    letter.referenceNo,
                    letter.letterDate === null ? null : formatDateOnly(letter.letterDate),
                    size(letter.bytes),
                  ]
                    .filter((each) => each !== null)
                    .join(', ')}
                </span>
              </span>
              <a
                href={adminApi.letterUrl(tenant.id, letter.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center rounded-[1px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <T k="admin.letter.open" />
              </a>
              <SheetButton tone="danger" disabled={busy} onClick={() => setRemoving(letter)}>
                <T k="admin.letter.remove" />
              </SheetButton>
            </li>
          ))}
        </ul>
      )}
      {draft !== null && (
        <div className={COLUMNS}>
          <LetterFields value={draft} onChange={setDraft} disabled={busy} />
        </div>
      )}
      <Outcome flush error={error} />
      {draft === null ? (
        <SheetButton onClick={() => setDraft(NO_LETTER)}>
          <T k="admin.letter.add" />
        </SheetButton>
      ) : (
        <div className="flex gap-2">
          <SheetButton
            tone="primary"
            busy={busy}
            onClick={() => {
              const { file } = draft;
              if (file === null) setError(t('admin.letter.noFile'));
              else void run(() => adminApi.addLetter(tenant.id, { ...draft, file }));
            }}
          >
            <T k="admin.letter.upload" />
          </SheetButton>
          <SheetButton
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setError(null);
            }}
          >
            <T k="admin.cancel" />
          </SheetButton>
        </div>
      )}
      {removing !== null && (
        <Dialog title={t('admin.letter.remove.title')} onClose={closeDialog}>
          <p className="text-sm text-slate-700">
            <T k="admin.letter.remove.body" />
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <SheetButton disabled={busy} onClick={closeDialog}>
              <T k="admin.cancel" />
            </SheetButton>
            <SheetButton
              tone="danger"
              busy={busy}
              onClick={() => void run(() => adminApi.removeLetter(tenant.id, removing.id))}
            >
              <T k="admin.letter.remove" />
            </SheetButton>
          </div>
        </Dialog>
      )}
    </div>
  );
}
