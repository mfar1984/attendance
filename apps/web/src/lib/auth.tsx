import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { ApiError, authApi, type Administrator, type DisplayPreferences, type SessionUser, type SignedIn } from './api';
import { setClockFormat } from './operations-api';

interface AuthContextValue {
  session: SessionUser | null;
  /** Signed in over every tenant rather than in one. Null for everybody else. */
  administrator: Administrator | null;
  /** The tenant that administrator is inside, where `session` is the account the visit acts through. */
  managing: { id: number; name: string } | null;
  /** The organisation's last day of access, once it is near and for those who run the system. */
  endsOn: string | null;
  /** How this deployment writes dates, times and the organisation's own name. */
  display: DisplayPreferences | null;
  /** True until the initial session probe finishes. */
  loading: boolean;
  signIn: (input: { email: string; password: string; totp?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  can: (module: string, action: string) => boolean;
  /** Called after the settings screen saves, so the change shows without a reload. */
  refreshDisplay: () => Promise<void>;
  /** Reads the signed-in account again, after it was changed on a screen. */
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const [session, setSession] = useState<SessionUser | null>(null);
  const [administrator, setAdministrator] = useState<Administrator | null>(null);
  const [managing, setManaging] = useState<AuthContextValue['managing']>(null);
  const [endsOn, setEndsOn] = useState<string | null>(null);
  const [display, setDisplayState] = useState<DisplayPreferences | null>(null);
  const [loading, setLoading] = useState(true);

  /**
   * Applies the deployment's display preferences.
   *
   * `setClockFormat` writes a module-level value the date formatters read, so it has to
   * run before anything renders a time. Kept in state as well, so a screen that needs to
   * show which format is in force does not have to ask the formatter.
   */
  const setDisplay = useCallback((value: DisplayPreferences | undefined) => {
    if (value === undefined) return;
    setClockFormat(value.timeFormat);
    setDisplayState(value);
  }, []);

  const accept = useCallback(
    (result: SignedIn) => {
      setSession(result.user);
      setAdministrator(result.administrator ?? null);
      setManaging(result.managing ?? null);
      setEndsOn(result.endsOn ?? null);
      setDisplay(result.display);
    },
    [setDisplay],
  );

  /**
   * Restores the session on load.
   *
   * The token lives in an http-only cookie, so the client cannot read it and has
   * to ask the server who it is. A 401 here is the expected answer for a visitor
   * who is simply not logged in, not an error worth surfacing.
   */
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const result = await authApi.me();
        if (!cancelled) accept(result);
      } catch (error) {
        if (!cancelled && !(error instanceof ApiError && error.status === 401)) {
          console.error('Session probe failed', error);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (input: { email: string; password: string; totp?: string }) => {
      const result = await authApi.login(input);
      accept(result);
    },
    [accept],
  );

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // Cleared regardless: if the call failed the cookie may still be gone, and
      // leaving a stale session on screen is worse than an extra login.
      setSession(null);
      setAdministrator(null);
      setManaging(null);
    }
  }, []);

  const can = useCallback(
    (module: string, action: string) => {
      const granted = session?.permissions[module];
      return Array.isArray(granted) && granted.includes(action);
    },
    [session],
  );

  const refreshDisplay = useCallback(async () => {
    try {
      setDisplay((await authApi.me()).display);
    } catch {
      // A stale clock format is not worth an error strip on a screen that just saved.
    }
  }, [setDisplay]);

  const refreshAccount = useCallback(async () => accept(await authApi.me()), [accept]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      administrator,
      managing,
      endsOn,
      display,
      loading,
      signIn,
      signOut,
      can,
      refreshDisplay,
      refreshAccount,
    }),
    [session, administrator, managing, endsOn, display, loading, signIn, signOut, can, refreshDisplay, refreshAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
