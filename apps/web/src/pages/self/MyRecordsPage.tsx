import { type ReactNode } from 'react';

import { Badge } from '../../components/ui';
import { formatDateOnly } from '../../lib/operations-api';
import { fileSize, myRecordApi } from '../../lib/staff-records-api';
import { T } from '../../lib/translation';
import { ConditionBadge } from '../staff-records/assets';
import { SalaryChange } from '../staff-records/career';
import { ExpiryBadge, ExpiryKindLabel } from '../staff-records/expiry';
import { beneficiaryText } from '../staff-records/insurance';
import { formatStamp } from '../staff-records/shared';
import { EmptyRow, FileLink, ListRow, LoadState, SelfCard, SelfPage, SelfTitle, ringgit, useLoad } from './shared';

/**
 * Rekod Saya: what the company keeps about the person signed in, read-only. Every list is the
 * server's answer for the session's own staff id; nothing here names anybody else.
 */
export function MyRecordsPage(): ReactNode {
  const view = useLoad(() => myRecordApi.get(), []);
  const data = view.data;

  return (
    <SelfPage>
      <SelfTitle title={<T k="nav.self.records" />} />
      <LoadState loading={view.loading && data === null} error={view.error} />

      <SelfCard title={<T k="my.staffRec.expiries" />} subtitle={<T k="my.staffRec.expiries.hint" />}>
        <ul className="divide-y divide-slate-100">
          {data?.expiries.items.length === 0 && data.expiries.probation === null && (
            <EmptyRow>
              <T k="my.staffRec.expiries.empty" />
            </EmptyRow>
          )}
          {data?.expiries.probation && data.expiries.probation.status !== 'onProbation' && data.expiries.probation.status !== 'extended' && (
            <ListRow
              title={<T k="staffRec.kind.probation" />}
              status={
                <Badge tone={data.expiries.probation.status === 'confirmed' ? 'success' : 'neutral'}>
                  <T k={`staffRec.probation.status.${data.expiries.probation.status}`} />
                </Badge>
              }
              meta={formatDateOnly(data.expiries.probation.confirmedOn ?? data.expiries.probation.endsOn)}
            />
          )}
          {data?.expiries.items.map((row) => (
            <ListRow
              key={`${row.kind}-${String(row.sourceId)}`}
              title={<ExpiryKindLabel kind={row.kind} />}
              status={<ExpiryBadge state={row.state} daysLeft={row.daysLeft} />}
              meta={
                row.kind === 'probation' ? (
                  <>
                    <T k={`staffRec.probation.status.${row.label as 'onProbation' | 'extended'}`} /> · {formatDateOnly(row.expiresOn)}
                  </>
                ) : (
                  [row.label, formatDateOnly(row.expiresOn)].filter((part) => part !== '').join(' · ')
                )
              }
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.staffRec.insurance" />} subtitle={<T k="my.staffRec.insurance.hint" />}>
        <ul className="divide-y divide-slate-100">
          {data?.insurances.length === 0 && (
            <EmptyRow>
              <T k="my.staffRec.insurance.empty" />
            </EmptyRow>
          )}
          {data?.insurances.map((row) => (
            <ListRow
              key={row.id}
              title={
                <>
                  {row.insurer} <span className="font-mono text-xs text-slate-500">{row.policyNo}</span>
                </>
              }
              status={<ExpiryBadge state={row.state} daysLeft={row.daysLeft} />}
              meta={
                <>
                  <T k={`staffRec.insurance.kind.${row.kind}`} />
                  {row.coverage ? ` · ${row.coverage}` : ''} · {formatDateOnly(row.startsOn)} – {row.endsOn ? formatDateOnly(row.endsOn) : '∞'}
                </>
              }
              note={
                row.beneficiaries !== null && row.beneficiaries.length > 0 ? (
                  <>
                    <T k="staffRec.insurance.beneficiaries" />: {beneficiaryText(row.beneficiaries)}
                  </>
                ) : undefined
              }
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.staffRec.assets" />} subtitle={<T k="my.staffRec.assets.hint" />}>
        <ul className="divide-y divide-slate-100">
          {data?.assets.length === 0 && (
            <EmptyRow>
              <T k="my.staffRec.assets.empty" />
            </EmptyRow>
          )}
          {data?.assets.map((row) => (
            <ListRow
              key={row.id}
              title={
                <>
                  {row.asset.name} <span className="font-mono text-xs text-slate-500">{row.asset.tag}</span>
                </>
              }
              status={
                row.returnedOn === null ? (
                  <Badge tone={row.overdue ? 'danger' : 'info'}>
                    <T k={row.overdue ? 'staffRec.asset.view.overdue' : 'my.staffRec.assets.withYou'} />
                  </Badge>
                ) : (
                  <Badge tone="neutral">
                    <T k="my.staffRec.assets.returned" vars={{ date: formatDateOnly(row.returnedOn) }} />
                  </Badge>
                )
              }
              meta={
                <>
                  {row.asset.assetType}
                  {row.asset.serialNo ? ` · ${row.asset.serialNo}` : ''} · <T k="staffRec.asset.since" vars={{ date: formatDateOnly(row.lentOn) }} />
                  {row.dueOn && (
                    <>
                      {' · '}
                      <T k="staffRec.asset.due" vars={{ date: formatDateOnly(row.dueOn) }} />
                    </>
                  )}
                </>
              }
              actions={<ConditionBadge condition={row.returnCondition ?? row.lentCondition} />}
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.staffRec.career" />} subtitle={<T k="my.staffRec.career.hint" />}>
        <ul className="divide-y divide-slate-100">
          {data?.career.length === 0 && (
            <EmptyRow>
              <T k="my.staffRec.career.empty" />
            </EmptyRow>
          )}
          {data?.career.map((row) => (
            <ListRow
              key={row.id}
              title={<T k={`staffRec.career.kind.${row.kind}`} />}
              meta={[formatDateOnly(row.effectiveOn), row.position, row.grade].filter(Boolean).join(' · ')}
              actions={
                row.basicSalary != null ? (
                  <span className="text-sm tabular-nums text-slate-700">
                    {ringgit(row.basicSalary)} <SalaryChange change={row.change} />
                  </span>
                ) : undefined
              }
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.staffRec.documents" />} subtitle={<T k="my.staffRec.documents.hint" />}>
        <ul className="divide-y divide-slate-100">
          {data?.documents.length === 0 && (
            <EmptyRow>
              <T k="my.staffRec.documents.empty" />
            </EmptyRow>
          )}
          {data?.documents.map((row) => (
            <ListRow
              key={row.id}
              title={row.title}
              meta={
                <>
                  <T k={`staffRec.category.${row.category}`} /> · {fileSize(row.sizeBytes)} · {formatStamp(row.createdAt)}
                </>
              }
              actions={
                <FileLink href={myRecordApi.documentUrl(row.id)}>
                  <T k="my.staffRec.open" />
                </FileLink>
              }
            />
          ))}
        </ul>
      </SelfCard>
    </SelfPage>
  );
}
