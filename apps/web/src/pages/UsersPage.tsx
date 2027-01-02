import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { AccessSheet, type AccessTab } from '../components/AccessSheet';
import { AccountsTab } from '../components/AccountsTab';
import { AppClientsTab } from '../components/AppClientsTab';
import {
  AppPunchesTab,
  BoundPhonesTab,
  MobileSettingsTab,
  PushTab,
} from '../components/MobileAppTabs';
import { RolesTab } from '../components/RolesTab';

/** Accounts, roles and the phone app. The tab is in the address, so it can be linked to. */
export function UsersPage({ tab: fixed }: { tab?: AccessTab }): ReactNode {
  const [query] = useSearchParams();

  return (
    <AccessSheet tab={fixed ?? query.get('tab')}>
      {({ tab, actions, recount }) => (
        <>
          {(tab === 'admin' || tab === 'staff') && (
            <AccountsTab key={tab} actions={actions} accountType={tab} onChanged={recount} />
          )}
          {tab === 'roles' && <RolesTab actions={actions} />}
          {tab === 'apps' && <AppClientsTab actions={actions} onChanged={recount} />}
          {tab === 'mobile' && <MobileSettingsTab actions={actions} />}
          {tab === 'phones' && <BoundPhonesTab />}
          {tab === 'punches' && <AppPunchesTab />}
          {tab === 'push' && <PushTab actions={actions} />}
        </>
      )}
    </AccessSheet>
  );
}
