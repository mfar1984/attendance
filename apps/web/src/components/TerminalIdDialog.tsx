import type { LabelKey } from '@attendance/shared';
import { TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { identityApi, type StaffCandidate } from '../lib/api';
import { T, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { PanelNote } from './RecordPanel';
import { StaffPicker } from './StaffPicker';

/**
 * Accepting one terminal identifier as somebody's.
 *
 * Lifted out of `IdentityMappingPage`, where it was written, the move `DraftReceipt` and
 * `StaffPicker` already made and for the same reason: two screens now reach this decision — the
 * mapping queues and the Staff Directory's terminal reading — and two copies of the control would
 * diverge. The one that diverged would be the one that says a mapping was written when it was not,
 * and a mapping is the sole link between a scan and a person.
 *
 * Markup, clash check, labels and `submitTitle` wiring are unchanged from that file.
 */

/** The terminal id a dialog acts on, whichever queue it came from. */
export interface MapTarget {
  deviceId: number;
  deviceName: string;
  deviceEmployeeNo: string;
  /** The name typed into the terminal, when there is one. A search hint, never a match. */
  terminalName: string | null;
  /** Set when remapping an automatic match: the person the id is credited to now. */
  current: { id: number; fullName: string } | null;
}

/**
 * Pairs one terminal id with a person, or moves an automatic match to the right one.
 *
 * Two stages, through the shared picker. Choosing a name in the list used to map it on the spot —
 * one click that rewrites past scans into somebody's attendance, with nothing to read between the
 * click and the write. Now the choice lands on a strip and the footer commits it.
 */
export function MapDialog({
  target,
  accept,
  onClose,
  onDone,
}: {
  target: MapTarget;
  /**
   * The write, where it is not `POST /api/identity/map`.
   *
   * The terminal reading accepts through `POST /api/identity/roster/:deviceId/accept`, which makes
   * the same mapping through the same `acceptMapping` on the server and then drops the accepted row
   * from the reading. Same decision, same reply, one extra consequence — so what varies is the
   * call, not the dialog. Optional, so the mapping queues keep passing nothing.
   */
  accept?: (input: {
    deviceId: number;
    deviceEmployeeNo: string;
    staffId: number;
  }) => Promise<{ enrolmentId: number; backfilled: number; noteKey: LabelKey }>;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}): ReactNode {
  const [picked, setPicked] = useState<StaffCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  const remap = target.current !== null;
  /*
   * Flagged before the attempt rather than after being refused: one person holding two ids on a
   * terminal would split their day across both. Holding this very id is not a clash — that is the
   * person an automatic match already credits, and the server accepts it for the same reason.
   */
  const existing = picked?.existingDeviceEmployeeNo ?? null;
  const clash = existing !== null && existing !== target.deviceEmployeeNo ? existing : null;
  const unchanged = picked !== null && picked.id === target.current?.id;

  async function submit(): Promise<void> {
    if (picked === null) return;
    setBusy(true);
    setError(null);
    try {
      const result = await (accept ?? identityApi.map)({
        deviceId: target.deviceId,
        deviceEmployeeNo: target.deviceEmployeeNo,
        staffId: picked.id,
      });
      await onDone(
        t(remap ? 'mapping.remap.done' : 'mapping.dialog.done', {
          name: picked.fullName,
          employeeNo: target.deviceEmployeeNo,
          note: t(result.noteKey, { count: result.backfilled }),
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('mapping.dialog.error'));
      setBusy(false);
    }
  }

  // The remap dialog is titled with the row action that opens it, so the two cannot disagree.
  const titleKey = remap ? 'mapping.remap.action' : 'mapping.dialog.title';
  const blockedReason =
    picked === null
      ? t('mapping.dialog.pickFirst')
      : clash !== null
        ? t('mapping.dialog.clash.reason')
        : unchanged
          ? t('mapping.remap.unchanged')
          : undefined;

  return (
    <Dialog
      title={<T k={titleKey} />}
      titleText={t(titleKey)}
      description={
        target.current !== null ? (
          <T
            k="mapping.remap.description"
            vars={{
              device: target.deviceName,
              employeeNo: target.deviceEmployeeNo,
              name: target.current.fullName,
            }}
          />
        ) : (
          <T
            k={
              target.terminalName !== null
                ? 'mapping.dialog.description.named'
                : 'mapping.dialog.description'
            }
            vars={{
              device: target.deviceName,
              employeeNo: target.deviceEmployeeNo,
              name: target.terminalName ?? '',
            }}
          />
        )
      }
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        <StaffPicker
          value={picked}
          onChange={(staff) => {
            setPicked(staff as StaffCandidate | null);
            setError(null);
          }}
          search={(query) => identityApi.searchStaff(query, target.deviceId)}
          initialQuery={target.terminalName ?? ''}
          hint={<T k="mapping.dialog.pickHint" />}
        />

        {/* The last block before the footer, so it carries the `pb-2`. One note at a time:
            when the choice cannot be saved, why is the only thing worth reading. */}
        <div className="pb-2">
          {clash !== null && picked !== null ? (
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T
                k="mapping.dialog.clash.note"
                vars={{ name: picked.fullName, employeeNo: clash }}
              />
            </PanelNote>
          ) : target.current !== null ? (
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="mapping.remap.note" vars={{ name: target.current.fullName }} />
            </PanelNote>
          ) : (
            <PanelNote tone="success">
              <T k="mapping.dialog.note" />
            </PanelNote>
          )}
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={blockedReason !== undefined}
          {...(blockedReason === undefined ? {} : { submitTitle: blockedReason })}
          submitLabel={<T k={remap ? 'mapping.remap.submit' : 'mapping.dialog.submit'} />}
        />
      </div>
    </Dialog>
  );
}
