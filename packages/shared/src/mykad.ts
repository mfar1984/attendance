/**
 * Reading a date of birth out of a MyKad number, as a SUGGESTION.
 *
 * A MyKad number is `YYMMDD-PB-###G`: the first six digits are the holder's date of birth. The
 * century is not in it, so this has to guess — and a guess is all this function returns. Nothing
 * stores it: the staff form offers it beside the date field, and the date is recorded only when an
 * administrator saves it. A wrong birth date moves the statutory age rules (EPF and SOCSO both
 * change at 60), so the person who confirms it should be a person.
 *
 * The guess: the 2000s, unless that makes somebody younger than 15 — the youngest age anybody may
 * be employed in light work under the Children and Young Persons (Employment) Act — or born in the
 * future, in which case the 1900s.
 */

/** The youngest a person can be and still be suggested a 2000s birth year. */
export const MYKAD_MIN_WORKING_AGE = 15;

/**
 * `YYYY-MM-DD`, or null when the number does not start with a real calendar date.
 *
 * `today` is a `YYYY-MM-DD` key, passed in so the result does not depend on the clock it runs
 * under (and so it can be tested).
 */
export function dateOfBirthFromMyKad(icNo: string | null | undefined, today: string): string | null {
  if (!icNo) return null;
  const digits = icNo.replace(/[\s-]/g, '');
  // Twelve digits is a MyKad. Anything else (a passport, an old IC) suggests nothing.
  if (!/^\d{12}$/.test(digits)) return null;

  const yy = Number(digits.slice(0, 2));
  const mm = Number(digits.slice(2, 4));
  const dd = Number(digits.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1) return null;

  const todayYear = Number(today.slice(0, 4));
  let year = 2000 + yy;
  const key = (y: number): string =>
    `${String(y)}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const youngestBirth = `${String(todayYear - MYKAD_MIN_WORKING_AGE)}${today.slice(4)}`;
  if (key(year) > today || key(year) > youngestBirth) year = 1900 + yy;

  // A real date: 31 April and 29 February outside a leap year are refused, not rolled over.
  const probe = new Date(Date.UTC(year, mm - 1, dd));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== mm - 1 || probe.getUTCDate() !== dd) {
    return null;
  }
  return key(year);
}

/**
 * An account number as it may be shown: every digit but the last four hidden.
 *
 * Four or fewer digits are hidden entirely — showing all of a four-digit value is showing the
 * value. The bullet is a display character, never stored.
 */
export function maskBankAccount(accountNo: string | null | undefined): string | null {
  if (!accountNo) return null;
  const digits = accountNo.replace(/[\s-]/g, '');
  if (digits.length <= 4) return '•'.repeat(digits.length);
  return `${'•'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}
