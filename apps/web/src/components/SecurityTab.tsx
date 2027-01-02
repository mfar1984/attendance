import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { useAuth } from '../lib/auth';
import {
  apiAdminApi,
  type SecurityConfig,
  type SecurityPolicy,
  type TwoFactorMode,
} from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Spinner } from '../pages/SettingsPage';
import { Outcome, SaveBar, SheetActions, SheetButton, type SheetProps } from './SettingsSheet';
import {
  Note,
  SelectControl,
  SettingRow,
  SettingsGroup,
  StaticControl,
  UnitControl,
} from './SheetForm';

/**
 * Authentication policy and the live security posture.
 *
 * Every control here is one the server actually reads. The fixtures that are decided at
 * deploy time — how long a session lasts, the connector mode — are shown but not editable:
 * they are read once at boot, so a switch for them would be a control that silently does
 * nothing, which is worse than no control at all. Whether administrators must use a second
 * factor is read on every login, so it is a real control here; the deploy-time value is only
 * its default until somebody chooses.
 *
 * Separate from the API tab on purpose. Deciding the lockout policy and deciding who may
 * mint API tokens are different jobs, and they are held by different people.
 */
export function SecurityTab({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [data, setData] = useState<SecurityConfig | null>(null);
  /** As typed, so a field can be emptied on the way to another number. */
  const [form, setForm] = useState<Draft | null>(null);
  const [mode, setMode] = useState<TwoFactorMode>('required');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await apiAdminApi.security();
      setData(current);
      setForm(toDraft(current.policy));
      setMode(current.twoFactor.mode);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('security.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (data === null || form === null) return loading ? <Spinner /> : <Outcome error={error} />;

  const editable = can('settings.security', 'edit');
  const policy = toPolicy(form);
  const policyChanged = FIELDS.some(({ key }) => form[key] !== String(data.policy[key]));
  const modeChanged = mode !== data.twoFactor.mode;
  const outOfRange = (field: PolicyField): boolean =>
    form[field.key] === '' || policy[field.key] < field.min || policy[field.key] > field.max;
  const { posture, twoFactor, environment, defaults } = data;
  const modeLabel = (value: TwoFactorMode): string =>
    t(
      value === 'required'
        ? 'security.twoFactor.mode.required'
        : 'security.twoFactor.mode.optional',
    );

  /**
   * One button, two requests. Whether 2FA is required is a different act from changing a number,
   * and the server records it as one. Each is sent only if it changed.
   */
  async function save(stored: SecurityConfig): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (policyChanged) {
        await apiAdminApi.saveSecurity(policy);
        // So that a refusal of the second request does not leave the first looking unsaved.
        setData({ ...stored, policy });
      }
      if (modeChanged) await apiAdminApi.saveTwoFactor(mode);
      await load();
      setNotice(t(policyChanged ? 'security.saved' : 'security.twoFactor.saved'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  const number = (key: keyof SecurityPolicy, extra?: LabelKey): ReactNode => {
    const field = FIELDS.find((entry) => entry.key === key);
    if (field === undefined) return null;
    return (
      <SettingRow
        label={<T k={field.label} />}
        hint={
          <>
            <T k={field.hint} />{' '}
            {extra !== undefined && (
              <>
                <T k={extra} />{' '}
              </>
            )}
            <T k="security.range" vars={{ min: field.min, max: field.max, value: defaults[key] }} />
          </>
        }
      >
        <UnitControl
          label={t(field.label)}
          unit={<T k={field.unit} />}
          value={form[key]}
          invalid={outOfRange(field)}
          disabled={!editable}
          onChange={(value) => setForm({ ...form, [key]: value })}
        />
      </SettingRow>
    );
  };

  const count = (label: LabelKey, value: number, alarm: boolean): ReactNode => (
    <SettingRow label={<T k={label} />}>
      <StaticControl value={value} tone={alarm ? 'danger' : 'neutral'} />
    </SettingRow>
  );

  return (
    <>
      {editable && (
        <>
          {FIELDS.some(({ key }) => form[key] !== String(defaults[key])) && (
            <SheetActions slot={actions}>
              <SheetButton disabled={busy} onClick={() => setForm(toDraft(defaults))}>
                <T k="security.action.reset" />
              </SheetButton>
            </SheetActions>
          )}
          <SaveBar
            slot={actions}
            dirty={policyChanged || modeChanged}
            busy={busy}
            invalid={FIELDS.some(outOfRange) ? t('settings.state.check') : null}
            onDiscard={() => {
              setForm(toDraft(data.policy));
              setMode(twoFactor.mode);
              setError(null);
            }}
            onSave={() => void save(data)}
          />
        </>
      )}
      <Outcome error={error} notice={notice} />

      {/* Worth opening even when nothing is being changed. Red where somebody has to look. */}
      <SettingsGroup
        title={<T k="security.group.posture" />}
        subtitle={<T k="security.group.posture.subtitle" />}
      >
        {count('security.posture.locked', posture.lockedAccounts, posture.lockedAccounts > 0)}
        {count(
          'security.posture.failed',
          posture.failedLoginsLastDay,
          posture.failedLoginsLastDay > 20,
        )}
        {count('security.posture.webhooks', posture.webhooksFailing, posture.webhooksFailing > 0)}
        {count('security.posture.tokens', posture.activeTokens, false)}
        {count(
          'security.posture.expiring',
          posture.tokensExpiringSoon,
          posture.tokensExpiringSoon > 0,
        )}
      </SettingsGroup>

      <SettingsGroup
        title={<T k="security.group.login" />}
        subtitle={<T k="security.group.login.subtitle" />}
      >
        {number('maxFailedLogins')}
        {number('lockoutMinutes')}
        {number('passwordMinLength', 'security.passwordMinLength.note')}
      </SettingsGroup>

      <SettingsGroup
        title={<T k="security.group.twoFactor" />}
        subtitle={<T k="security.group.twoFactor.subtitle" />}
      >
        <SettingRow
          label={<T k="security.twoFactor.mode" />}
          hint={
            <>
              <T k="security.twoFactor.mode.hint" />{' '}
              {twoFactor.source === 'setting' ? (
                <T k="security.twoFactor.source.setting" />
              ) : (
                <T
                  k="security.twoFactor.source.environment"
                  vars={{ mode: modeLabel(twoFactor.environmentMode) }}
                />
              )}
            </>
          }
        >
          <SelectControl
            label={t('security.twoFactor.mode')}
            value={mode}
            disabled={!editable || busy}
            onChange={(event) => setMode(event.target.value as TwoFactorMode)}
          >
            <option value="required">{modeLabel('required')}</option>
            <option value="optional">{modeLabel('optional')}</option>
          </SelectControl>
        </SettingRow>
        <SettingRow label={<T k="security.twoFactor.without" />}>
          <StaticControl value={twoFactor.adminsWithout} />
        </SettingRow>
        {/* Printed before it is saved: this is what the change will do. */}
        {modeChanged && mode === 'optional' && (
          <Note tone="danger">
            <T k="security.twoFactor.warning" />
          </Note>
        )}
        {modeChanged && mode === 'required' && twoFactor.adminsWithout > 0 && (
          <Note tone="danger">
            <T k="security.twoFactor.requiredWarning" />
          </Note>
        )}
      </SettingsGroup>

      <SettingsGroup
        title={<T k="security.group.tokens" />}
        subtitle={
          <T
            k="security.rotation.note"
            vars={{ emphasis: <T k="security.rotation.note.emphasis" /> }}
          />
        }
      >
        {number('tokenDefaultDays')}
        {number('rotationGraceHours')}
      </SettingsGroup>

      {/* Read once at boot, so a switch here would disagree with the running server. */}
      <SettingsGroup
        title={<T k="security.group.env" />}
        subtitle={<T k="security.env.note" vars={{ envFile: '.env' }} />}
      >
        <SettingRow label={<T k="security.env.require2faDefault" />}>
          <StaticControl value={modeLabel(environment.requireAdmin2fa ? 'required' : 'optional')} />
        </SettingRow>
        <SettingRow label={<T k="security.env.sessionTtl" />}>
          <StaticControl
            value={
              <T k="security.env.sessionTtl.value" vars={{ hours: environment.sessionTtlHours }} />
            }
          />
        </SettingRow>
        <SettingRow label={<T k="security.env.connectorMode" />}>
          <StaticControl value={environment.connectorMode} />
        </SettingRow>
        <SettingRow label={<T k="security.env.nodeEnv" />}>
          <StaticControl value={environment.nodeEnv} />
        </SettingRow>
      </SettingsGroup>
    </>
  );
}

type Draft = Record<keyof SecurityPolicy, string>;

interface PolicyField {
  key: keyof SecurityPolicy;
  label: LabelKey;
  hint: LabelKey;
  unit: LabelKey;
  /** The server's own limits. */
  min: number;
  max: number;
}

const FIELDS: readonly PolicyField[] = [
  {
    key: 'maxFailedLogins',
    label: 'security.maxFailedLogins',
    hint: 'security.maxFailedLogins.hint',
    unit: 'security.unit.attempts',
    min: 3,
    max: 50,
  },
  {
    key: 'lockoutMinutes',
    label: 'security.lockoutMinutes',
    hint: 'security.lockoutMinutes.hint',
    unit: 'security.unit.minutes',
    min: 1,
    max: 1440,
  },
  {
    key: 'passwordMinLength',
    label: 'security.passwordMinLength',
    hint: 'security.passwordMinLength.hint',
    unit: 'security.unit.characters',
    min: 8,
    max: 128,
  },
  {
    key: 'tokenDefaultDays',
    label: 'security.tokenDefaultDays',
    hint: 'security.tokenDefaultDays.hint',
    unit: 'security.unit.days',
    min: 0,
    max: 3650,
  },
  {
    key: 'rotationGraceHours',
    label: 'security.rotationGraceHours',
    hint: 'security.rotationGraceHours.hint',
    unit: 'security.unit.hours',
    min: 1,
    max: 720,
  },
];

function toDraft(policy: SecurityPolicy): Draft {
  return Object.fromEntries(FIELDS.map(({ key }) => [key, String(policy[key])])) as Draft;
}

function toPolicy(draft: Draft): SecurityPolicy {
  return Object.fromEntries(
    FIELDS.map(({ key }) => [key, Number(draft[key])]),
  ) as unknown as SecurityPolicy;
}
