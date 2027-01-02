import { type ReactNode } from 'react';

import { Badge } from '../../components/ui';
import { trainingApi } from '../../lib/hr4a-api';
import { formatDateOnly } from '../../lib/operations-api';
import { T } from '../../lib/translation';
import { CertificateStateBadge } from '../TrainingPages';
import { EmptyRow, ListRow, LoadState, SelfCard, SelfPage, SelfTitle, useLoad } from './shared';

/** Latihan Saya: the person's own certificates, soonest to lapse first, and their sessions. */
export function MyTrainingPage(): ReactNode {
  const view = useLoad(() => trainingApi.mine(), []);
  const data = view.data;

  return (
    <SelfPage>
      <SelfTitle title={<T k="nav.self.training" />} />
      <LoadState loading={view.loading && data === null} error={view.error} />
      <SelfCard title={<T k="my.training.certificates" />} subtitle={data ? <T k="my.training.expiringNote" vars={{ count: data.warnDays }} /> : undefined}>
        <ul className="divide-y divide-slate-100">
          {data?.certificates.length === 0 && (
            <EmptyRow>
              <T k="my.training.certificates.empty" />
            </EmptyRow>
          )}
          {data?.certificates.map((row) => (
            <ListRow
              key={row.id}
              title={row.title}
              status={<CertificateStateBadge state={row.state} daysLeft={row.daysLeft} />}
              meta={[
                row.certificateNo,
                row.issuer,
                `${formatDateOnly(row.issuedOn)} – ${row.expiresOn ? formatDateOnly(row.expiresOn) : '∞'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.training.sessions" />}>
        <ul className="divide-y divide-slate-100">
          {data?.sessions.length === 0 && (
            <EmptyRow>
              <T k="my.training.sessions.empty" />
            </EmptyRow>
          )}
          {data?.sessions.map((row) => (
            <ListRow
              key={row.id}
              title={row.course.title}
              status={
                row.sessionStatus === 'cancelled' ? (
                  <Badge>
                    <T k="training.session.status.cancelled" />
                  </Badge>
                ) : (
                  <Badge tone={row.status === 'attended' ? 'success' : row.status === 'absent' ? 'danger' : 'info'}>
                    <T k={`training.attendee.status.${row.status}`} />
                  </Badge>
                )
              }
              meta={[
                row.startsOn.slice(0, 10) === row.endsOn.slice(0, 10)
                  ? formatDateOnly(row.startsOn)
                  : `${formatDateOnly(row.startsOn)} – ${formatDateOnly(row.endsOn)}`,
                row.location,
                row.trainer,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </ul>
      </SelfCard>
    </SelfPage>
  );
}
