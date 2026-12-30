/**
 * Settings of the statutory payroll module, held in `hr_module_settings` under module `statutory`.
 *
 * Import-free so the tests run this exact source. Every switch that can change pay starts OFF:
 * a missing row reads as the default, and the default for `pcbEnabled` is `'0'`.
 */

export const STATUTORY_MODULE = 'statutory';

export const STATUTORY_SETTING_DEFAULTS = {
  /**
   * Whether the PCB screen may calculate suggestions and write an accepted one onto a payslip.
   *
   * Off by default. Even on, nothing is calculated until an implementation of the LHDN
   * specification for the period's year exists (`pcbEngineFor`), and nothing reaches a payslip
   * until the payroll officer accepts or overrides it. Manual entry on the payslip is unaffected.
   */
  pcbEnabled: '0',
  /** The employer's LHDN reference (No. E), printed on the yearly statement. */
  employerTaxNo: '',
  /**
   * PERKESO employer code, 12 characters (Combine SOCSO + EIS Text File Format v2.1, page 2,
   * field 1). PERKESO checks its check digit; this module checks only length and characters.
   */
  perkesoEmployerCode: '',
  /** MyCoID / SSM number, up to 20 characters, optional (same document, field 2). */
  perkesoSsmNo: '',
  /** KWSP employer number, for the contribution file once KWSP's format is obtained. */
  employerEpfNo: '',
} as const;

export type StatutorySettingKey = keyof typeof STATUTORY_SETTING_DEFAULTS;
export type StatutorySettings = Record<StatutorySettingKey, string>;

export const STATUTORY_SETTING_KEYS = Object.keys(STATUTORY_SETTING_DEFAULTS) as StatutorySettingKey[];

/** Stored rows over the defaults. Unknown keys are ignored. */
export function parseStatutorySettings(rows: Array<{ key: string; value: string }>): StatutorySettings {
  const result: StatutorySettings = { ...STATUTORY_SETTING_DEFAULTS };
  for (const row of rows) {
    if ((STATUTORY_SETTING_KEYS as string[]).includes(row.key)) {
      result[row.key as StatutorySettingKey] = row.value;
    }
  }
  return result;
}

export function pcbIsOn(settings: Pick<StatutorySettings, 'pcbEnabled'>): boolean {
  return settings.pcbEnabled === '1';
}

/** Field faults as label keys; empty means the input may be saved. */
export function checkStatutorySettings(
  input: Partial<Record<StatutorySettingKey, string>>,
): Partial<Record<StatutorySettingKey, string>> {
  const faults: Partial<Record<StatutorySettingKey, string>> = {};
  const pattern = (key: StatutorySettingKey, regex: RegExp): void => {
    const value = input[key];
    if (value !== undefined && value !== '' && !regex.test(value)) {
      faults[key] = `statutory.settings.fault.${key}`;
    }
  };
  if (input.pcbEnabled !== undefined && input.pcbEnabled !== '0' && input.pcbEnabled !== '1') {
    faults.pcbEnabled = 'statutory.settings.fault.pcbEnabled';
  }
  // Field 1: 12 characters, alphanumeric. Shorter codes are padded on the right by the file writer.
  pattern('perkesoEmployerCode', /^[A-Za-z0-9]{1,12}$/);
  // Field 2: up to 20 characters, alphanumeric (ROB, ROC). A hyphen is allowed for old ROC numbers.
  pattern('perkesoSsmNo', /^[A-Za-z0-9-]{1,20}$/);
  pattern('employerTaxNo', /^[A-Za-z0-9 ]{1,20}$/);
  pattern('employerEpfNo', /^[A-Za-z0-9]{1,20}$/);
  return faults;
}
