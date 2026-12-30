import { type ReactNode } from 'react';

import { Badge } from '../../components/ui';
import { formatDateOnly } from '../../lib/operations-api';
import { fileSize, myRecordApi } from '../../lib/staff-records-api';
import { T } from '../../lib/translation';
import { ExpiryBadge, ExpiryKindLabel } from '../staff-records/expiry';
import { formatStamp } from '../staff-records/shared';
import { EmptyRow, FileLink, ListRow, LoadState, SelfCard, SelfPage, useLoad } from './shared';

/**
 * Rekod Saya: what the company keeps about the person signed in, read-only. Every list is the
 * server's answer for the session's own staff id; nothing here names anybody else.
 */
export function MyRecordsPage(): ReactNode {
  const view = useLoad(() => myRecordApi.get(), []);
  const data = view.data;

  return (
    <SelfPage>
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
