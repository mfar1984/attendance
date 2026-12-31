/**
 * Overtime rules, automatic allowances, and their preview before payroll (`/api/ot-allowance`).
 *
 * Three screens behind three existing permissions: the rules under overtime settings
 * (`hr.overtime`), the allowance rules under allowances (`hr.allowances`), and the preview under
 * payroll periods (`hr.payrollPeriods`).
 */
import { api } from './api';

export type RoundMode = 'down' | 'nearest' | 'up';
export const ROUND_MODES: RoundMode[] = ['down', 'nearest', 'up'];

export interface OtRuleSettings {
  enabled: boolean;
  roundBlock: number;
  roundMode: RoundMode;
  minDailyMinutes: number;
  maxDailyMinutes: number;
  maxPeriodMinutes: number;
  earlyEnabled: boolean;
  earlyMinMinutes: number;
  lateOffsetEnabled: boolean;
  midnightEnabled: boolean;
  midnightMultiplier: number | null;
  dinnerEnabled: boolean;
  dinnerFrom: string;
  dinnerTo: string;
  dinnerMinutes: number;
}

export interface OtSettingsReply {
  settings: OtRuleSettings;
  limits: { maxDay: number; maxPeriod: number; maxRound: number };
}

export type AllowanceKind = 'shift' | 'meal' | 'fullAttendance';
export const ALLOWANCE_KINDS: AllowanceKind[] = ['shift', 'meal', 'fullAttendance'];

export interface AllowanceRuleRow {
  id: number;
  code: string;
  name: string;
  kind: AllowanceKind;
  amount: number;
  shiftId: number | null;
  minOtMinutes: number | null;
  onWeekday: boolean;
  onRestDay: boolean;
  onHoliday: boolean;
  epfLiable: boolean;
  active: boolean;
  note: string | null;
  shift: { id: number; code: string; name: string; active: boolean } | null;
  shiftMissing: boolean;
  usedOnPayslips: number;
}

export interface AllowanceRuleInput {
  code: string;
  name: string;
  kind: AllowanceKind;
  amount: number;
  shiftId: number | null;
  minOtMinutes: number | null;
  onWeekday: boolean;
  onRestDay: boolean;
  onHoliday: boolean;
  epfLiable: boolean;
  active: boolean;
  note: string | null;
}

export interface AllowanceRulesReply {
  enabled: boolean;
  rules: AllowanceRuleRow[];
  shifts: Array<{ id: number; code: string; name: string; active: boolean }>;
}

export type OtStepCode =
  | 'early'
  | 'beyondRecord'
  | 'noTimes'
  | 'dinner'
  | 'late'
  | 'belowMinimum'
  | 'round'
  | 'roundUpCapped'
  | 'dailyCap'
  | 'periodCap'
  | 'midnight'
  | 'midnightNotHigher'
  | 'rateUnknown';

export interface OtStep {
  code: OtStepCode;
  minutes: number;
  vars?: Record<string, string | number>;
}

export interface PreviewDay {
  workDate: string;
  approvedMinutes: number;
  approvedAmount: number;
  countedMinutes: number;
  midnightMinutes: number;
  amount: number;
  steps: OtStep[];
}

export interface PreviewAllowance {
  ruleId: number;
  code: string;
  name: string;
  kind: AllowanceKind;
  unitAmount: number;
  count: number;
  amount: number;
  dates: string[];
}

export interface PreviewMiss {
  ruleId: number;
  code: string;
  name: string;
  reason: 'absent' | 'late' | 'unpaidLeave' | 'noWorkedDays';
  count: number;
}

export interface PreviewRow {
  staffId: number;
  employeeNo: string;
  fullName: string;
  departmentName: string | null;
  overtime: {
    approvedMinutes: number;
    approvedAmount: number;
    countedMinutes: number;
    midnightMinutes: number;
    midnightAmount: number;
    amount: number;
    days: PreviewDay[];
  };
  allowances: PreviewAllowance[];
  allowanceAmount: number;
  misses: PreviewMiss[];
  difference: number;
}

export interface PreviewReply {
  period: {
    id: number;
    code: string;
    name: string;
    fromDate: string;
    toDate: string;
    status: string;
    rebuildable: boolean;
  };
  notFinished: boolean;
  applied: { overtime: boolean; allowances: boolean };
  settings: OtRuleSettings;
  ruleCount: number;
  rows: PreviewRow[];
  totals: {
    staffCount: number;
    approvedAmount: number;
    overtimeAmount: number;
    allowanceAmount: number;
    difference: number;
  };
}

export const otAllowanceApi = {
  otSettings: () => api.get<OtSettingsReply>('/api/ot-allowance/ot-settings'),
  saveOtSettings: (input: OtRuleSettings) =>
    api.put<{ settings: OtRuleSettings }>('/api/ot-allowance/ot-settings', input),
  rules: () => api.get<AllowanceRulesReply>('/api/ot-allowance/rules'),
  setRulesEnabled: (enabled: boolean) =>
    api.put<{ enabled: boolean }>('/api/ot-allowance/rules-enabled', { enabled }),
  addRule: (input: AllowanceRuleInput) => api.post<AllowanceRuleRow>('/api/ot-allowance/rules', input),
  saveRule: (id: number, input: Partial<AllowanceRuleInput>) =>
    api.patch<AllowanceRuleRow>(`/api/ot-allowance/rules/${String(id)}`, input),
  removeRule: (id: number) => api.delete<{ ok: true }>(`/api/ot-allowance/rules/${String(id)}`),
  preview: (periodId: number) =>
    api.get<PreviewReply>(`/api/ot-allowance/preview?periodId=${String(periodId)}`),
};

/** Minutes as `H:MM`, for tables of overtime. */
export function hoursText(minutes: number): string {
  const sign = minutes < 0 ? '−' : '';
  const value = Math.abs(Math.round(minutes));
  return `${sign}${String(Math.floor(value / 60))}:${String(value % 60).padStart(2, '0')}`;
}
