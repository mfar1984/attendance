/**
 * The "Rekod" tab on a person's page: each staff-records section the viewer's role grants, for
 * this one person. A section the role does not grant is not drawn at all.
 */
import type { ReactNode } from 'react';

import { useAuth } from '../../lib/auth';
import { T } from '../../lib/translation';
import { AssetLoansPanel } from './assets';
import { CareerPanel } from './career';
import { DocumentsPanel } from './documents';
import { PermitsPanel, PersonExpiryList, ProbationPanel } from './expiry';
import { InsurancePanel } from './insurance';

function Block({ title, children }: { title: ReactNode; children: ReactNode }): ReactNode {
  return (
    <section className="border-t border-slate-200 first:border-t-0">
      <h3 className="bg-slate-50/80 px-5 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</h3>
      {children}
    </section>
  );
}

export function StaffRecordTab({ staffId }: { staffId: number }): ReactNode {
  const { can } = useAuth();
  const sections: ReactNode[] = [];
  if (can('staff.records', 'view')) {
    sections.push(
      <Block key="expiry" title={<T k="staffRec.records.title" />}>
        <PersonExpiryList staffId={staffId} />
        <ProbationPanel staffId={staffId} />
        <PermitsPanel staffId={staffId} />
        <InsurancePanel staffId={staffId} />
      </Block>,
    );
    sections.push(
      <Block key="career" title={<T k="staffRec.career.title" />}>
        <CareerPanel staffId={staffId} />
      </Block>,
    );
  }
  if (can('staff.documents', 'view')) {
    sections.push(
      <Block key="documents" title={<T k="staffRec.documents.title" />}>
        <DocumentsPanel staffId={staffId} />
      </Block>,
    );
  }
  if (can('staff.assets', 'view')) {
    sections.push(
      <Block key="assets" title={<T k="staffRec.assets.title" />}>
        <AssetLoansPanel staffId={staffId} />
      </Block>,
    );
  }
  if (sections.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-sm text-slate-500">
        <T k="staffRec.tab.none" />
      </p>
    );
  }
  return <div>{sections}</div>;
}

/** Whether the viewer may see any part of the tab, so the tab itself is only drawn when it holds something. */
export function useStaffRecordTabVisible(): boolean {
  const { can } = useAuth();
  return ['staff.documents', 'staff.records', 'staff.assets'].some((screen) => can(screen, 'view'));
}
