/**
 * Delegate approvers: A names B to decide, from one date to another, what would wait for A.
 *
 * ## What B receives
 *
 * Only A's own places on the module's approval chain: a rung naming A's account, or a role rung
 * for A's role. B does not receive A's `configure` override, and does not receive what somebody
 * else delegated to A — delegation is one step, never a chain. B must already hold the module's
 * `approve` action; delegation decides whose turn B may take, not whether B may approve at all.
 *
 * ## What still holds
 *
 * Nobody decides their own request: not B (checked by the route as before), and not B on behalf of
 * A when the request is A's. Nobody signs one request twice: once A or B has signed a request, B may
 * not sign it again as A's delegate, and B may not sign it on their own account after signing it
 * as a delegate. Every decision B takes for A is written to the trail with A's name and the
 * delegation it came from.
 *
 * With no chain configured, anybody holding `approve` decides anything, and a delegation changes
 * nothing.
 */
import { checkApproverTurn, type ApprovalModule } from '../approval.js';
import { can } from '../../auth/service.js';
import { db } from '../../db.js';
import { todayInZone } from './settings.js';

/** Modules a delegation can be made for. Leave only, for now. */
export const DELEGATION_MODULES = ['leave'] as const;
export type DelegationModule = (typeof DELEGATION_MODULES)[number];

/** The screen whose `approve` action a delegate must already hold. */
export const DELEGATION_SCREEN: Record<DelegationModule, string> = {
  leave: 'schedule.leave',
};

export interface Principal {
  accountId: number;
  label: string;
  delegationId: number;
}

export interface TurnResult {
  refusal: string | null;
  /** Set when the decision is taken as somebody's delegate. */
  onBehalfOf: Principal | null;
}

export function accountLabel(account: { email: string; staff: { fullName: string } | null }): string {
  return account.staff?.fullName ?? account.email;
}

/** Whether a role's permission map grants an action on a screen. */
export function roleGrants(permissions: unknown, screen: string, action: string): boolean {
  if (permissions === null || typeof permissions !== 'object') return false;
  return can({ permissions: permissions as Record<string, string[]> }, screen, action);
}

/** Delegations naming this account as delegate that are in force on a day. */
export async function delegationsInForce(module: DelegationModule, delegateAccountId: number, day: Date) {
  return db().approvalDelegation.findMany({
    where: {
      module,
      delegateAccountId,
      status: 'active',
      fromDate: { lte: day },
      toDate: { gte: day },
    },
    orderBy: { id: 'asc' },
  });
}

/**
 * Whether this person may decide the request now, and if so whether as somebody's delegate.
 *
 * Their own turn first: a delegation never takes the place of a turn they have of their own.
 */
export async function resolveApproverTurn(options: {
  module: DelegationModule & ApprovalModule;
  applicationId: number;
  applicantStaffId: number;
  currentLevel: number;
  user: { accountId: number; roleId: number };
  /** Holder of the module's `configure` action. Never passed on to a delegate's principal. */
  mayOverride: boolean;
}): Promise<TurnResult> {
  const prisma = db();
  const own = await checkApproverTurn({
    module: options.module,
    currentLevel: options.currentLevel,
    accountId: options.user.accountId,
    roleId: options.user.roleId,
    mayOverride: options.mayOverride,
  });
  if (own === null) {
    if (!options.mayOverride) {
      const signedAsDelegate = await prisma.hrApprovalRecord.count({
        where: {
          module: options.module,
          applicationId: options.applicationId,
          actorAccountId: options.user.accountId,
          onBehalfOfAccountId: { not: null },
        },
      });
      if (signedAsDelegate > 0) {
        return {
          refusal: 'Anda sudah menandatangani permohonan ini sebagai pelulus ganti. Seorang tidak boleh menandatanganinya dua kali.',
          onBehalfOf: null,
        };
      }
    }
    return { refusal: null, onBehalfOf: null };
  }

  const delegations = await delegationsInForce(options.module, options.user.accountId, todayInZone());
  for (const delegation of delegations) {
    const principal = await prisma.userAccount.findUnique({
      where: { id: delegation.delegatorAccountId },
      select: { id: true, roleId: true, staffId: true, status: true, email: true, staff: { select: { fullName: true } } },
    });
    if (!principal || principal.status !== 'active') continue;
    // A's own request: B cannot settle it on A's behalf any more than A could.
    if (principal.staffId === options.applicantStaffId) continue;
    const turn = await checkApproverTurn({
      module: options.module,
      currentLevel: options.currentLevel,
      accountId: principal.id,
      roleId: principal.roleId,
      mayOverride: false,
    });
    if (turn !== null) continue;

    const ids = [options.user.accountId, principal.id];
    const signed = await prisma.hrApprovalRecord.count({
      where: {
        module: options.module,
        applicationId: options.applicationId,
        OR: [{ actorAccountId: { in: ids } }, { onBehalfOfAccountId: { in: ids } }],
      },
    });
    if (signed > 0) {
      return {
        refusal: `Anda atau ${accountLabel(principal)} sudah menandatangani permohonan ini. Pelulus ganti tidak boleh menandatanganinya sekali lagi.`,
        onBehalfOf: null,
      };
    }
    return {
      refusal: null,
      onBehalfOf: { accountId: principal.id, label: accountLabel(principal), delegationId: delegation.id },
    };
  }
  return { refusal: own, onBehalfOf: null };
}

/** `Siti (bagi pihak Ahmad)`, cut to the trail column's width. */
export function delegateActorLabel(actor: string, principal: Principal | null): string {
  return (principal === null ? actor : `${actor} (bagi pihak ${principal.label})`).slice(0, 150);
}

/**
 * Why a new delegation cannot be made, or null.
 *
 * `existing` is every active delegation overlapping the proposed dates, in the same module.
 */
export function delegationRefusal(input: {
  delegatorAccountId: number;
  delegateAccountId: number;
  existing: Array<{ delegatorAccountId: number; delegateAccountId: number }>;
}): 'self' | 'delegatorBusy' | 'delegateAway' | 'delegatorActing' | null {
  if (input.delegatorAccountId === input.delegateAccountId) return 'self';
  for (const row of input.existing) {
    // A already has somebody standing in for those days.
    if (row.delegatorAccountId === input.delegatorAccountId) return 'delegatorBusy';
    // B has handed their own decisions to somebody else for those days: B is away.
    if (row.delegatorAccountId === input.delegateAccountId) return 'delegateAway';
    // A is standing in for somebody else for those days: passing that on would be a chain.
    if (row.delegateAccountId === input.delegatorAccountId) return 'delegatorActing';
  }
  return null;
}
