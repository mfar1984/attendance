import { type ReactNode } from 'react';

import { fileSize, myRecordApi } from '../../lib/staff-records-api';
import { T } from '../../lib/translation';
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
