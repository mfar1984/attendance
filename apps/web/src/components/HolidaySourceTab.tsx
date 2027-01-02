import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { STATES, parseStateCodes, stateLabel } from '@attendance/shared';

import { formatDateOnly, formatDateTime } from '../lib/operations-api';
import {
  asText,
  holidayApi,
  type HolidayListPayload,
  type SettingsPayload,
} from '../lib/settings-api';
import { T, intlLocale, useLabels } from '../lib/translation';
import { Outcome, SaveBar, SheetButton, SheetTable, type SheetProps } from './SettingsSheet';
import {
  Note,
  SelectControl,
  SettingRow,
  SettingsGroup,
  Switch,
  TickGrid,
  UnitControl,
} from './SheetForm';

/**
 * Public holidays: sync settings, the office list, and the synced result.
 *
 * This tab used to hold a single box for an iCal feed URL that nothing fetched. The list itself was
 * whatever somebody had typed in by hand on `/jadual/cuti-umum`, which for 2026 alone is about
 * twenty rows a year, every year, transcribed off a gazette.
 *
 * `Aktifkan` and `Auto-sync` are two switches because they answer two questions. Turning the first
 * off stops leave treating gazetted days as holidays at all; turning the second off only stops the
 * list refreshing and leaves it exactly as it stands. One switch would mean somebody stopping the
 * nightly refresh silently changed how every leave request is counted.
 */
export function HolidaySourceTab({
  actions,
  data,
  busy,
  save,
}: SheetProps & {
  data: SettingsPayload;
  busy: boolean;
  save: (values: Record<string, string | number | boolean | null>) => Promise<void>;
}): ReactNode {
  const { t, locale } = useLabels();
  const [enabled, setEnabled] = useState(false);
  const [autoSync, setAutoSync] = useState(false);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [cacheMinutes, setCacheMinutes] = useState('1440');
  const [states, setStates] = useState<string[]>([]);

  const [list, setList] = useState<HolidayListPayload | null>(null);
  const [listYear, setListYear] = useState(String(new Date().getFullYear()));
  const [showAll, setShowAll] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listNotice, setListNotice] = useState<string | null>(null);

  const fill = useCallback(() => {
    setEnabled(data.values['integration.holidays.enabled'] === true);
    setAutoSync(data.values['integration.holidays.autoSync'] === true);
    const storedYear = asText(data.values['integration.holidays.syncYear']);
    setYear(storedYear.length > 0 ? storedYear : String(new Date().getFullYear()));
    const storedCache = asText(data.values['integration.holidays.cacheMinutes']);
    setCacheMinutes(storedCache.length > 0 ? storedCache : '1440');
    // Parsed rather than taken as text: the stored value is a JSON array of letter codes.
    setStates(parseStateCodes(data.values['integration.holidays.includeStates']));
  }, [data]);

  useEffect(fill, [fill]);

  const loadList = useCallback(async () => {
    try {
      setList(await holidayApi.list(Number(listYear), showAll ? 'all' : 'offices'));
      setListError(null);
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : t('integration.holiday.error.list'));
    }
  }, [listYear, showAll, t]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  /*
   * True when the ticks on screen differ from what is stored. Sync reads the saved list, so running
   * it against unsaved ticks writes holidays for the old selection and the screen then shows a
   * result nobody asked for. Refused with the reason rather than silently saving first.
   */
  const storedStates = parseStateCodes(data.values['integration.holidays.includeStates']);
  const dirtyStates =
    storedStates.length !== states.length || storedStates.some((code) => !states.includes(code));

  /**
   * Syncs the year the list is showing, not the year in the settings above.
   *
   * It used to sync the stored `syncYear`, which put two year controls on one screen where the
   * button was wired to the far one. With the list set to 2027 the button read "Sync 2026" and
   * pulled 2026 — correct to the code and wrong to anybody looking at it. The dropdown beside the
   * button is now the year it acts on, so the button needs no number of its own.
   *
   * The stored `syncYear` keeps its job: it is the year the scheduled refresh pulls, with nobody
   * watching.
   */
  async function runSync(): Promise<void> {
    setSyncing(true);
    setListError(null);
    setListNotice(null);
    try {
      const result = await holidayApi.sync(Number(listYear));
      setListNotice(
        t('integration.holiday.synced', { count: result.written, year: String(result.year) }),
      );
      await loadList();
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : t('integration.holiday.error.sync'));
    } finally {
      setSyncing(false);
    }
  }

  const lastSync = asText(data.values['integration.holidays.lastSync']);
  const stored = {
    year: asText(data.values['integration.holidays.syncYear']),
    cache: asText(data.values['integration.holidays.cacheMinutes']),
  };
  const dirty =
    dirtyStates ||
    enabled !== (data.values['integration.holidays.enabled'] === true) ||
    autoSync !== (data.values['integration.holidays.autoSync'] === true) ||
    (stored.year !== '' && year !== stored.year) ||
    (stored.cache !== '' && cacheMinutes !== stored.cache) ||
    (stored.year === '' && year !== String(new Date().getFullYear())) ||
    (stored.cache === '' && cacheMinutes !== '1440');

  return (
    <>
      <SaveBar
        slot={actions}
        dirty={dirty}
        busy={busy}
        incomplete={states.length === 0 || cacheMinutes === ''}
        onDiscard={fill}
        onSave={() =>
          void save({
            'integration.holidays.enabled': enabled,
            'integration.holidays.autoSync': autoSync,
            'integration.holidays.syncYear': Number(year),
            'integration.holidays.cacheMinutes': Number(cacheMinutes),
            'integration.holidays.includeStates': JSON.stringify(states),
          })
        }
      />

      <SettingsGroup
        title={<T k="integration.holiday.title" />}
        subtitle={
          <>
            <T k="integration.holiday.subtitle" />{' '}
            <T k="integration.holiday.timezone" vars={{ timezone: data.environment.timezone }} />
          </>
        }
      >
        <SettingRow
          label={<T k="integration.holiday.enabled" />}
          hint={<T k="integration.holiday.enabled.hint" />}
        >
          <Switch
            checked={enabled}
            onChange={setEnabled}
            label={t('integration.holiday.enabled')}
          />
        </SettingRow>
        <SettingRow
          label={<T k="integration.holiday.autoSync" />}
          hint={<T k="integration.holiday.autoSync.hint" />}
        >
          <Switch
            checked={autoSync}
            onChange={setAutoSync}
            label={t('integration.holiday.autoSync')}
          />
        </SettingRow>
        <SettingRow
          label={<T k="integration.holiday.cache" />}
          hint={<T k="integration.holiday.cache.hint" />}
        >
          <UnitControl
            label={t('integration.holiday.cache')}
            unit={<T k="security.unit.minutes" />}
            value={cacheMinutes}
            onChange={setCacheMinutes}
          />
        </SettingRow>
        <SettingRow
          label={<T k="integration.holiday.year" />}
          hint={<T k="integration.holiday.year.hint" />}
        >
          <SelectControl
            label={t('integration.holiday.year')}
            value={year}
            onChange={(event) => setYear(event.target.value)}
            className="max-w-32"
          >
            {yearOptions().map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectControl>
        </SettingRow>
      </SettingsGroup>

      {/*
        Sixteen boxes rather than a multi-select: the set is short enough to show, and "which of
        these do we have an office in" is answered by looking down a list.
      */}
      <SettingsGroup
        title={<T k="integration.holiday.offices" />}
        subtitle={
          <>
            <T k="integration.holiday.offices.note" /> <T k="integration.holiday.offices.warning" />
          </>
        }
        action={<T k="integration.holiday.offices.count" vars={{ count: states.length }} />}
      >
        <TickGrid
          options={STATES.map((state) => ({ id: state.code, label: state.label }))}
          selected={states}
          onChange={setStates}
        />
      </SettingsGroup>

      <SettingsGroup
        title={
          <T
            k="integration.holiday.list.title"
            vars={{ year: listYear, count: list?.rows.length ?? 0 }}
          />
        }
        subtitle={
          <T
            k="integration.holiday.managed"
            vars={{ link: <T k="integration.holiday.managed.link" /> }}
          />
        }
        action={
          <>
            {lastSync === '' ? <T k="integration.holiday.never" /> : formatDateTime(lastSync)}
            <br />
            <Link to="/jadual/cuti-umum" className="text-brand-700 hover:underline">
              <T k="integration.holiday.managed.link" />
            </Link>
          </>
        }
      >
        <SettingRow label={<T k="integration.holiday.list.year" />}>
          <SelectControl
            label={t('integration.holiday.list.year')}
            value={listYear}
            onChange={(event) => setListYear(event.target.value)}
          >
            {yearOptions().map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectControl>
        </SettingRow>
        <SettingRow label={<T k="integration.holiday.list.scope" />}>
          <SelectControl
            label={t('integration.holiday.list.scope')}
            value={showAll ? 'all' : 'offices'}
            onChange={(event) => setShowAll(event.target.value === 'all')}
          >
            <option value="offices">{t('integration.holiday.list.scope.offices')}</option>
            <option value="all">{t('integration.holiday.list.scope.all')}</option>
          </SelectControl>
        </SettingRow>
        {/* No year on the button: the field beside it is the year it acts on. */}
        <div className="lg:pt-7">
          <SheetButton busy={syncing} disabled={busy || dirtyStates} onClick={() => void runSync()}>
            <T k="integration.holiday.sync" />
          </SheetButton>
        </div>

        {dirtyStates && (
          <Note>
            <T k="integration.holiday.dirty" />
          </Note>
        )}
        {(listError !== null || listNotice !== null) && (
          <div className="col-span-full">
            <Outcome flush error={listError} notice={listNotice} />
          </div>
        )}

        <div className="col-span-full">
          {(list?.rows.length ?? 0) === 0 ? (
            list !== null && (
              <p className="border-t border-slate-200 py-8 text-center text-sm text-slate-500">
                <T k="integration.holiday.list.empty" />
              </p>
            )
          ) : (
            <SheetTable
              columns={[
                { label: 'integration.holiday.column.date', className: 'w-32' },
                { label: 'integration.holiday.column.day', className: 'w-28' },
                { label: 'integration.holiday.column.name' },
                { label: 'integration.holiday.column.type', className: 'w-28' },
                { label: 'integration.holiday.column.states', className: 'w-52' },
              ]}
            >
              {(list?.rows ?? []).map((row) => (
                <tr key={row.id} className="align-top">
                  {/* `formatDateOnly`: these are calendar dates with no zone. */}
                  <td className="whitespace-nowrap tabular-nums">{formatDateOnly(row.date)}</td>
                  <td>{weekdayOf(row.date, intlLocale(locale))}</td>
                  <td className="min-w-40 font-medium">{row.name}</td>
                  <td>
                    <T
                      k={
                        row.companyDeclared
                          ? 'integration.holiday.type.company'
                          : row.allOffices
                            ? 'integration.holiday.type.national'
                            : 'integration.holiday.type.state'
                      }
                    />
                  </td>
                  <td>
                    {row.allOffices ? (
                      <T k="integration.holiday.allStates" />
                    ) : (
                      row.states.map((code) => stateLabel(code)).join(', ')
                    )}
                  </td>
                </tr>
              ))}
            </SheetTable>
          )}
          {(list?.hidden ?? 0) > 0 && (
            <p className="border-t border-slate-200 pt-2 text-[13px] text-slate-500">
              <T k="integration.holiday.list.hidden" vars={{ count: list?.hidden ?? 0 }} />
            </p>
          )}
        </div>
      </SettingsGroup>
    </>
  );
}

/** Two years back, three forward — the range somebody realistically syncs. */
function yearOptions(): string[] {
  const now = new Date().getFullYear();
  const out: string[] = [];
  for (let year = now - 2; year <= now + 3; year += 1) out.push(String(year));
  return out;
}

/**
 * Weekday name for a calendar date.
 *
 * Built from the date parts rather than parsed as an instant: `new Date(iso)` on a date-only value
 * lands on the previous day for anyone west of the server, and the day name would be wrong by one.
 */
function weekdayOf(iso: string, locale: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return '—';
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, {
    weekday: 'long',
    timeZone: 'UTC',
  });
}
