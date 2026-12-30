/**
 * Whether an account sees the staff menu rather than the back office.
 *
 * True when the role grants no action on any screen. Such an account still has a session and a
 * staff record, so it can do everything about itself — its attendance, its applications, its
 * payslips, its profile — and nothing about anybody else, which is what the staff menu offers.
 *
 * Decided from the permissions rather than `accountType`. `accountType` says how somebody signs in
 * (an administrator needs a second factor; a staff app login is bound to a phone), not what they
 * may see. A supervisor who signs in with a staff login and was granted the leave screen needs the
 * back office for it; a clerk whose role was emptied does not.
 *
 * One function in the shared package so the web, the server and a mobile client draw the line in
 * the same place.
 */
export function isSelfServiceOnly(permissions: Record<string, readonly string[] | undefined>): boolean {
  return Object.values(permissions).every((actions) => actions === undefined || actions.length === 0);
}
