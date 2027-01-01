/**
 * The two steps of signing in, kept apart from the page so they can be tested without a browser.
 *
 * Step one asks for the email and password only. The code field appears only once the server has
 * answered `totp_required`, which it does only after the password was checked and found right, and
 * only for an account that has an authenticator. So the page never tells a visitor who has not
 * proved the password anything about 2FA, and it never needs to know which 2FA policy is in force:
 * the same two steps serve "required" and "optional" alike.
 *
 * Nothing here relaxes a check. The server verifies the password again on the second request, a
 * wrong code still counts towards the lockout, and the lockout still answers the same way.
 */

export type LoginStep = 'credentials' | 'code';

export interface LoginFlow {
  step: LoginStep;
  /** The plain (not red) notice asking for the code, shown on the code step. */
  askForCode: boolean;
}

export const LOGIN_START: LoginFlow = { step: 'credentials', askForCode: false };

/** The server's code for "password right, now the second factor". */
export const TOTP_REQUIRED = 'totp_required';

/**
 * What the page does with a refused sign-in.
 *
 * `totp_required` moves to the code step and is not an error. Anything else (wrong password,
 * wrong code, locked account, unreachable server) keeps the step the visitor was on and shows the
 * server's message as an error: on the code step that keeps the email and password in place, so a
 * mistyped code is simply typed again.
 */
export function afterRefusal(flow: LoginFlow, code: string | undefined): { flow: LoginFlow; showError: boolean } {
  if (code === TOTP_REQUIRED) return { flow: { step: 'code', askForCode: true }, showError: false };
  return { flow, showError: true };
}

/**
 * Editing the email or the password goes back to step one.
 *
 * The code belongs to the account that was just checked; a different email or password must be
 * checked again before a code is asked for, and the page must not keep a code field that the new
 * account may not need.
 */
export function afterCredentialEdit(flow: LoginFlow): LoginFlow {
  return flow.step === 'code' ? LOGIN_START : flow;
}

/** What is sent: no code on step one, the code on step two. */
export function loginPayload(
  flow: LoginFlow,
  input: { email: string; password: string; totp: string },
): { email: string; password: string; totp?: string } {
  return flow.step === 'code'
    ? { email: input.email, password: input.password, totp: input.totp }
    : { email: input.email, password: input.password };
}
