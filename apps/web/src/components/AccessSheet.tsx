import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { useAuth } from '../lib/auth';
import { usersApi, type UserCounts } from '../lib/settings-api';
import { useLabels } from '../lib/translation';
import { OwnSectionTabs } from './layout/SectionTabs';
import { SheetPage } from './SettingsSheet';

const TABS = [
  { id: 'admin', label: 'users.tab.admin', screen: 'settings.users.admin' },
  { id: 'staff', label: 'users.tab.staff', screen: 'settings.users.staff' },
  { id: 'roles', label: 'nav.tab.roles', screen: 'settings.roles' },
  { id: 'apps', label: 'users.tab.apps', screen: 'settings.users.apps' },
  { id: 'mobile', label: 'mobile.tab', screen: 'settings.users.mobile' },
  { id: 'phones', label: 'mobile.section.devices', screen: 'settings.users.mobile' },
  { id: 'punches', label: 'mobile.section.punches', screen: 'settings.users.mobile' },
  { id: 'push', label: 'mobile.section.push', screen: 'settings.users.mobile' },
] as const;

export type AccessTab = (typeof TABS)[number]['id'];

/** The address of each tab. Roles keep the one they have always had. */
function addressOf(tab: AccessTab): string {
  if (tab === 'roles') return '/tetapan/peranan';
  return tab === 'admin' ? '/tetapan/pengguna' : `/tetapan/pengguna?tab=${tab}`;
}

/**
 * Tetapan › Pengguna: accounts, the roles given to them, and the phone app they sign in to.
 *
 * Two routes on one strip, because the work crosses both: a role is created so that an account
 * can be given it. Each tab is its own grant, and only what this account can open is offered.
 */
export function AccessSheet({
  tab,
  children,
}: {
  /** What the address asks for. Falls back to the first tab this account can open. */
  tab: string | null;
  children: (input: {
    tab: AccessTab | null;
    actions: HTMLElement | null;
    recount: () => void;
  }) => ReactNode;
}): ReactNode {
  const navigate = useNavigate();
  const { t } = useLabels();
  const { can } = useAuth();
  const [counts, setCounts] = useState<UserCounts | null>(null);

  const recount = useCallback(() => {
    void usersApi
      .counts()
      .then(setCounts)
      .catch(() => setCounts(null));
  }, []);
  useEffect(recount, [recount]);

  const offered = TABS.filter((entry) => can(entry.screen, 'view'));
  const active = (offered.find((entry) => entry.id === tab) ?? offered[0])?.id ?? null;
  const counted: Partial<Record<AccessTab, number>> = counts ?? {};

  return (
    <>
      <OwnSectionTabs />
      <SheetPage
        title="users.title"
        help={t('users.subtitle')}
        tabsLabel={t('users.title')}
        active={active ?? ''}
        onTab={(next) => void navigate(addressOf(next as AccessTab))}
        tabs={offered.map(({ id, label }) => ({ id, label, count: counted[id] }))}
      >
        {(actions) => children({ tab: active, actions, recount })}
      </SheetPage>
    </>
  );
}
