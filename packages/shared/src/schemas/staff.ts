import { z } from 'zod';

import { DEVICE_LIMITS } from '../limits.js';

/**
 * LINDUNG 24 Jam standings, in the order the form offers them.
 *
 * The server's `LINDUNG_STATUSES` in `hr/payroll.ts` is the same list — that file is import-free
 * by design — and `scripts/test-lindung.mts` fails if the two ever differ.
 */
export const LINDUNG_STATUS_VALUES = ['participating', 'optedOut', 'otherEmployer'] as const;
export type LindungStatusValue = (typeof LINDUNG_STATUS_VALUES)[number];

/** `pr` is a permanent resident: local for LINDUNG 24 Jam, like a citizen. */
export const CITIZENSHIP_VALUES = ['citizen', 'pr', 'foreign'] as const;
export type CitizenshipValue = (typeof CITIZENSHIP_VALUES)[number];

/** The four LHDN distinguishes for PCB. */
export const MARITAL_STATUS_VALUES = ['single', 'married', 'divorced', 'widowed'] as const;
export type MaritalStatusValue = (typeof MARITAL_STATUS_VALUES)[number];

/**
 * A statutory number as an agency prints it: letters, digits, spaces and hyphens.
 *
 * Loose on purpose. EPF numbers, SOCSO numbers (usually the MyKad number) and LHDN tax numbers
 * (`SG 1234567890`, `IG…`) have different shapes, and a strict pattern that refused a real one
 * would leave the field empty, which is worse than a typo somebody can see.
 */
const statutoryNoSchema = z
  .string()
  .trim()
  .min(1)
  .max(20, 'Maksimum 20 aksara')
  .regex(/^[A-Za-z0-9 -]+$/, 'Hanya huruf, nombor, ruang dan sengkang');

/**
 * A bank account number, spaces and hyphens removed. Six to twenty digits: Malaysian accounts run
 * ten to sixteen, and the margin is for the bank somebody has not thought of.
 */
export const bankAccountSchema = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^\d{6,20}$/, 'Nombor akaun mesti 6 hingga 20 digit'));

const dateOfBirthSchema = z.coerce
  .date()
  .refine(
    (value) => value >= new Date('1900-01-01T00:00:00Z') && value <= new Date(),
    'Tarikh lahir mesti antara 1900 dan hari ini',
  );

/**
 * Staff identifier, also used as the terminal's `employeeNo`.
 *
 * The terminal reports `characterType: any`, so letters are allowed, but
 * whitespace is rejected here: this value travels in query strings and in the
 * terminal's own search filters, where a space silently changes the match.
 *
 * The length ceiling is the device's, not ours. Accepting a longer value in the
 * UI would push the failure all the way to enrolment time.
 */
export const employeeNoSchema = z
  .string()
  .trim()
  .min(1, 'No. Staf diperlukan')
  .max(
    DEVICE_LIMITS.employeeNoMaxLength,
    `No. Staf tidak boleh melebihi ${DEVICE_LIMITS.employeeNoMaxLength} aksara (had terminal)`,
  )
  .regex(/^[A-Za-z0-9._-]+$/, 'No. Staf hanya boleh mengandungi huruf, nombor, titik, sengkang');

export const staffNameSchema = z
  .string()
  .trim()
  .min(1, 'Nama diperlukan')
  .max(
    DEVICE_LIMITS.nameMaxLength,
    `Nama tidak boleh melebihi ${DEVICE_LIMITS.nameMaxLength} aksara (had terminal)`,
  );

/**
 * Door PIN pushed to the terminal.
 *
 * Kept separate from any account password on purpose: the terminal returns this
 * value in cleartext from `UserInfo/Search`, so anyone with device credentials
 * can read every PIN. Reusing an account password here would leak it.
 */
export const doorPinSchema = z
  .string()
  .regex(/^\d+$/, 'PIN pintu mesti nombor sahaja')
  .min(DEVICE_LIMITS.passwordLength.min, `PIN pintu minimum ${DEVICE_LIMITS.passwordLength.min} digit`)
  .max(DEVICE_LIMITS.passwordLength.max, `PIN pintu maksimum ${DEVICE_LIMITS.passwordLength.max} digit`);

const deviceValidityBound = z.coerce
  .date()
  .refine(
    (value) =>
      value >= new Date(DEVICE_LIMITS.validityRange.start) &&
      value <= new Date(DEVICE_LIMITS.validityRange.end),
    `Tarikh mesti antara ${DEVICE_LIMITS.validityRange.start.slice(0, 10)} dan ${DEVICE_LIMITS.validityRange.end.slice(0, 10)} (had terminal)`,
  );

/**
 * Field definitions without the cross-field rule.
 *
 * Kept separate because zod refuses `.partial()` on a schema that carries a
 * refinement, and the update variant needs every field optional. Refining the
 * two variants independently also lets the rule stay correct for a partial
 * update, where only one of the two dates may be supplied.
 */
const staffFieldsSchema = z.object({
  employeeNo: employeeNoSchema,
  fullName: staffNameSchema,
  icNo: z.string().trim().max(20).optional(),
  /**
   * `male`, `female`, or `null` to clear it. Omitted leaves it alone.
   *
   * Recorded for one reason: `LeaveType.eligibility` restricts maternity leave to women and
   * paternity leave to men, and an application for a restricted category by somebody with no
   * value here is refused. So this field is what makes those two categories usable.
   *
   * No third option and no free text. The values are compared against `eligibility`, and an
   * unmatched value would be indistinguishable from not recording one — the person would be
   * refused with a message telling them to fill in a field they had already filled in.
   */
  gender: z.union([z.null(), z.enum(['male', 'female'])]).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.email('Emel tidak sah').max(190).optional(),
  departmentId: z.number().int().positive().optional(),
  locationId: z.number().int().positive().optional(),
  /**
   * The person's manager for the organisation chart. `null` clears; omitted leaves alone. The server
   * refuses a choice that would make somebody report to themselves through a chain.
   */
  reportsToId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  hireDate: z.coerce.date().optional(),
  /**
   * Monthly wage, and the only input the overtime hourly rate is derived from
   * (Employment Act 1955 s.60I: monthly ÷ 26 ÷ 8). A wrong figure here misprices
   * every overtime claim this person files.
   *
   * `null` clears it; omitted leaves it alone. Zero is refused rather than stored,
   * because no hourly rate can be made from it and a stored zero would read as a
   * recorded wage while pricing nothing.
   *
   * Gated by the `salary` action on `staff.directory`, not by plain `edit` — see
   * `auth/permissions.ts`.
   */
  basicSalary: z.union([z.null(), z.coerce.number().positive().max(1_000_000)]).optional(),
  /**
   * LINDUNG 24 Jam standing. Omitted leaves it alone.
   *
   * `participating` is the law's default; `optedOut` is a local employee's opt-out as PERKESO
   * recorded it; `otherEmployer` means another employer deducts it. Gated by the same `salary`
   * action as the wage, because it moves a deduction on every payslip.
   */
  lindungStatus: z.enum(LINDUNG_STATUS_VALUES).optional(),
  /** The date that standing took effect; `null` clears it. Months before it are deducted. */
  lindungStatusFrom: z.union([z.null(), z.coerce.date()]).optional(),
  /**
   * Personal details, under plain `edit`. `null` clears; omitted leaves alone.
   *
   * The date of birth is what an administrator saved, never derived: the form offers the MyKad
   * date as a suggestion (`dateOfBirthFromMyKad`) and saving it is the confirmation.
   */
  dateOfBirth: z.union([z.null(), dateOfBirthSchema]).optional(),
  citizenship: z.union([z.null(), z.enum(CITIZENSHIP_VALUES)]).optional(),
  /** The household PCB reads. Under the `salary` grant, with the numbers below. */
  maritalStatus: z.union([z.null(), z.enum(MARITAL_STATUS_VALUES)]).optional(),
  spouseWorking: z.union([z.null(), z.boolean()]).optional(),
  childrenCount: z.union([z.null(), z.coerce.number().int().min(0).max(30)]).optional(),
  /**
   * Payroll identifiers and the bank account, under the `salary` grant like the wage.
   *
   * `bankAccount` is the number in clear on the way in; the server stores only ciphertext and
   * never sends the number back except to the one route that reveals it, which is audited.
   */
  epfNo: z.union([z.null(), statutoryNoSchema]).optional(),
  socsoNo: z.union([z.null(), statutoryNoSchema]).optional(),
  taxNo: z.union([z.null(), statutoryNoSchema]).optional(),
  bankName: z.union([z.null(), z.string().trim().min(1).max(80)]).optional(),
  bankAccount: z.union([z.null(), bankAccountSchema]).optional(),
  validFrom: deviceValidityBound.optional(),
  validTo: deviceValidityBound.optional(),
  doorPin: doorPinSchema.optional(),
  active: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional(),
});

const validityOrder = (value: { validFrom?: Date; validTo?: Date }): boolean =>
  !value.validFrom || !value.validTo || value.validFrom < value.validTo;

/** Built per call: zod expects a mutable `path`, so a shared frozen array fails. */
const validityOrderIssue = (): { message: string; path: PropertyKey[] } => ({
  message: 'Tarikh mula mesti sebelum tarikh tamat',
  path: ['validTo'],
});

export const staffInputSchema = staffFieldsSchema.refine(validityOrder, validityOrderIssue());
export type StaffInput = z.infer<typeof staffInputSchema>;

export const staffUpdateSchema = staffFieldsSchema
  .partial()
  .refine(validityOrder, validityOrderIssue());
export type StaffUpdate = z.infer<typeof staffUpdateSchema>;

/**
 * Query for the staff directory.
 *
 * Paging is mandatory rather than optional. At five thousand records an
 * unpaginated list is the kind of endpoint that works in testing and takes the
 * server down on the first real payroll run.
 */
export const staffQuerySchema = z.object({
  search: z.string().trim().max(128).optional(),
  departmentId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  active: z.stringbool().optional(),
  /**
   * Biometric enrolment state.
   *
   * Tri-state rather than a `missingBiometrics` boolean, because a boolean can only express
   * one of the two things a screen needs to ask. Selecting "enrolled" sent no filter at all
   * and listed everybody — a chip labelled "face enrolled" showing every staff member,
   * which reads as broken rather than as unfiltered.
   *
   * `missing` means active and holding none of the three credentials. Inactive staff are
   * excluded on purpose: they are removed from the terminals anyway, so counting them as
   * unable to scan inflates a figure whose whole job is to name a fixable problem.
   */
  biometrics: z.enum(['missing', 'enrolled']).optional(),
  /**
   * `missing`: active and no gender recorded. Leave limited to one gender cannot be applied for
   * until it is, so HR needs the list of whom to ask.
   */
  gender: z.enum(['missing']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export type StaffQuery = z.infer<typeof staffQuerySchema>;
