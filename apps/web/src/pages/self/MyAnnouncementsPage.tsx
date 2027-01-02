/**
 * Pengumuman in Saya: the announcements, memos and policies published for the person signed in,
 * with "Saya sudah baca". The list is the server's answer for the session's own staff id; the
 * acknowledgement records who and when and cannot be taken back here.
 */
import { CheckCircle2, ChevronRight, Megaphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Badge, Button } from '../../components/ui';
import { fileSize, myAnnouncementApi, type OwnAnnouncement } from '../../lib/staff-records-api';
import { T } from '../../lib/translation';
import { AnnouncementKindBadge } from '../staff-records/announcements';
import { formatStamp, useMessage } from '../staff-records/shared';
import { EmptyRow, FileLink, LoadState, SelfCard, SelfPage, SelfTitle, useLoad } from './shared';

export function MyAnnouncementsPage(): ReactNode {
  const view = useLoad(() => myAnnouncementApi.list(), []);
  const data = view.data;
  const [acknowledged, setAcknowledged] = useState<Record<number, string>>({});
  const items = (data?.items ?? []).map((row) => ({ ...row, acknowledgedAt: row.acknowledgedAt ?? acknowledged[row.id] ?? null }));
  const pending = items.filter((row) => row.requiresAck && row.acknowledgedAt === null).length;

  return (
    <SelfPage>
      <SelfTitle
        title={<T k="my.staffRec.announcements" />}
        subtitle={pending > 0 ? <T k="my.staffRec.announcements.pending" vars={{ count: pending }} /> : <T k="my.staffRec.announcements.hint" />}
      />
      <LoadState loading={view.loading && data === null} error={view.error} />
      <SelfCard>
        <ul className="divide-y divide-slate-100">
          {data !== null && items.length === 0 && (
            <EmptyRow>
              <T k="my.staffRec.announcements.empty" />
            </EmptyRow>
          )}
          {items.map((row) => (
            <AnnouncementItem key={row.id} row={row} onAcknowledged={(when) => setAcknowledged((current) => ({ ...current, [row.id]: when }))} />
          ))}
        </ul>
      </SelfCard>
    </SelfPage>
  );
}

function AnnouncementItem({ row, onAcknowledged }: { row: OwnAnnouncement; onAcknowledged: (when: string) => void }): ReactNode {
  const message = useMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const acknowledge = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      onAcknowledged((await myAnnouncementApi.acknowledge(row.id)).acknowledgedAt);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li id={`pengumuman-${String(row.id)}`} className="space-y-2 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <AnnouncementKindBadge kind={row.kind} />
        <p className="text-sm font-semibold text-slate-800">{row.title}</p>
        {row.requiresAck && row.acknowledgedAt === null && (
          <Badge tone="warning">
            <T k="my.staffRec.announcements.unread" />
          </Badge>
        )}
      </div>
      <p className="text-xs text-slate-500">
        {formatStamp(row.publishedAt)}
        {row.publishedByLabel ? ` · ${row.publishedByLabel}` : ''}
      </p>
      <div className="text-sm whitespace-pre-wrap text-slate-700">{row.body}</div>
      <div className="flex flex-wrap items-center gap-2">
        {row.attachmentName !== null && (
          <FileLink href={myAnnouncementApi.fileUrl(row.id)}>
            {row.attachmentName} · {fileSize(row.attachmentBytes ?? 0)}
          </FileLink>
        )}
        {row.requiresAck &&
          (row.acknowledgedAt === null ? (
            <Button onClick={() => void acknowledge()} disabled={busy}>
              <CheckCircle2 className="size-4" aria-hidden />
              <T k="my.staffRec.announcements.ack" />
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-800">
              <CheckCircle2 className="size-4" aria-hidden />
              <T k="my.staffRec.announcements.acked" vars={{ when: formatStamp(row.acknowledgedAt) }} />
            </span>
          ))}
      </div>
      {error !== null && <p className="text-xs text-rose-700">{error}</p>}
    </li>
  );
}

/**
 * For Utama: the newest few, with how many still want "Saya sudah baca". Draws nothing when there
 * is nothing published for the person, so the home page looks as before.
 */
export function AnnouncementsHomeCard(): ReactNode {
  const view = useLoad(() => myAnnouncementApi.list(), []);
  const data = view.data;
  if (data === null || data.items.length === 0) return null;
  return (
    <SelfCard
      title={<T k="my.staffRec.announcements" />}
      subtitle={data.pending > 0 ? <T k="my.staffRec.announcements.pending" vars={{ count: data.pending }} /> : <T k="my.staffRec.announcements.hint" />}
      action={
        <Link to="/saya/pengumuman" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          <T k="my.staffRec.announcements.all" />
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      }
    >
      <ul className="divide-y divide-slate-100">
        {data.items.slice(0, 3).map((row) => (
          <li key={row.id}>
            <Link to={`/saya/pengumuman#pengumuman-${String(row.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 md:px-6">
              <Megaphone className="size-4 shrink-0 text-slate-500" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{row.title}</span>
              {row.requiresAck && row.acknowledgedAt === null && (
                <Badge tone="warning">
                  <T k="my.staffRec.announcements.unread" />
                </Badge>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </SelfCard>
  );
}
