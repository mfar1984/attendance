import { ChevronLeft, ChevronRight, Lock, Plus, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Feedback } from '../../components/Dialog';
import { PanelNote } from '../../components/RecordPanel';
import { Button, Field } from '../../components/ui';
import { roomApi, type OwnBooking } from '../../lib/hr4a-api';
import { formatDateOnly, todayIso } from '../../lib/operations-api';
import { T } from '../../lib/translation';
import { BookingDialog, CancelBookingDialog, addDays, localDay, timeRange, useLabelsWithLocale, weekdayName } from '../RoomPages';
import { EmptyRow, ListRow, LoadState, RowButton, SelfCard, SelfPage, useLoad } from './shared';

/**
 * Tempah Bilik: one day at a time, every room with the time already taken, and the person's own
 * upcoming bookings. Somebody else's booking shows as taken and nothing more.
 */
export function MyRoomsPage(): ReactNode {
  const { t, locale } = useLabelsWithLocale();
  const [day, setDay] = useState(todayIso());
  const [notice, setNotice] = useState<string | null>(null);
  const [booking, setBooking] = useState<{ roomId?: number } | null>(null);
  const [cancelling, setCancelling] = useState<OwnBooking | null>(null);
  const view = useLoad(() => roomApi.mine(day, day), [day]);
  const data = view.data;

  return (
    <SelfPage>
      <SelfCard
        title={<T k="nav.self.rooms" />}
        subtitle={<T k="my.rooms.subtitle" />}
        action={
          data !== null && data.rooms.length > 0 ? (
            <Button onClick={() => setBooking({})}>
              <Plus className="size-4" aria-hidden />
              <T k="room.book" />
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-3 px-4 py-3 md:px-5">
          <div className="flex flex-wrap items-end gap-2">
            <Button variant="ghost" aria-label={t('room.day.prev')} disabled={day <= todayIso()} onClick={() => setDay(addDays(day, -1))}>
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <Field wrapperClassName="w-44" label={<T k="room.book.date" />} type="date" min={todayIso()} value={day} onChange={(event) => event.target.value && setDay(event.target.value)} />
            <Button variant="ghost" aria-label={t('room.day.next')} onClick={() => setDay(addDays(day, 1))}>
              <ChevronRight className="size-4" aria-hidden />
            </Button>
            <span className="pb-2 text-sm text-slate-600">{weekdayName(day, locale)}</span>
          </div>
          <PanelNote tone="info" icon={<Lock className="size-3.5" aria-hidden />}>
            <T k="my.rooms.privacy" />
          </PanelNote>
          <Feedback notice={notice} />
          <LoadState loading={view.loading && data === null} error={view.error} />
          {data !== null && data.rooms.length === 0 && (
            <p className="text-sm text-slate-500">
              <T k="room.noRooms" />
            </p>
          )}
        </div>
        <ul className="divide-y divide-slate-100">
          {data?.rooms.map((room) => {
            const taken = data.busy.filter((slot) => slot.roomId === room.id && localDay(slot.startsAt) <= day && localDay(slot.endsAt) >= day);
            return (
              <ListRow
                key={room.id}
                title={room.name}
                meta={
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {room.capacity !== null && (
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="size-3" aria-hidden />
                        {room.capacity}
                      </span>
                    )}
                    {room.location && <span>· {room.location.name}</span>}
                    {room.facilities && <span>· {room.facilities}</span>}
                  </span>
                }
                note={
                  taken.length === 0 ? (
                    <span className="text-emerald-700">
                      <T k="room.free" />
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {taken.map((slot, index) => (
                        <span
                          key={index}
                          className={`rounded px-1.5 py-0.5 tabular-nums ${slot.mine ? 'bg-sky-100 text-sky-900' : 'bg-slate-100 text-slate-600'}`}
                        >
                          {timeRange(slot.startsAt, slot.endsAt)} · {slot.mine ? slot.title : t('room.busy')}
                        </span>
                      ))}
                    </span>
                  )
                }
                actions={
                  <RowButton onClick={() => setBooking({ roomId: room.id })}>
                    <T k="room.book" />
                  </RowButton>
                }
              />
            );
          })}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.rooms.mine" />}>
        <ul className="divide-y divide-slate-100">
          {data?.mine.length === 0 && (
            <EmptyRow>
              <T k="my.rooms.mine.empty" />
            </EmptyRow>
          )}
          {data?.mine.map((row) => (
            <ListRow
              key={row.id}
              title={row.title}
              status={
                row.status === 'cancelled' ? (
                  <span className="text-xs text-slate-500">
                    <T k="room.booking.cancelled" />
                  </span>
                ) : undefined
              }
              meta={`${row.room.name} · ${formatDateOnly(localDay(row.startsAt))} · ${timeRange(row.startsAt, row.endsAt)}`}
              actions={
                row.status === 'confirmed' ? (
                  <RowButton tone="danger" onClick={() => setCancelling(row)}>
                    <T k="room.booking.cancel" />
                  </RowButton>
                ) : undefined
              }
            />
          ))}
        </ul>
      </SelfCard>

      {booking !== null && data !== null && (
        <BookingDialog
          rooms={data.rooms}
          initialRoomId={booking.roomId}
          initialDate={day}
          onClose={() => setBooking(null)}
          onSubmit={async (input) => {
            await roomApi.book(input);
            setBooking(null);
            setNotice(t('room.notice.booked'));
            if (input.date !== day) setDay(input.date);
            else view.reload();
          }}
        />
      )}
      {cancelling !== null && (
        <CancelBookingDialog
          summary={`${cancelling.room.name} · ${formatDateOnly(localDay(cancelling.startsAt))} ${timeRange(cancelling.startsAt, cancelling.endsAt)} · ${cancelling.title}`}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            await roomApi.cancelOwn(cancelling.id, reason);
            setCancelling(null);
            setNotice(t('room.notice.cancelled'));
            view.reload();
          }}
        />
      )}
    </SelfPage>
  );
}
