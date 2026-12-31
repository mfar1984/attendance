import type { LabelKey } from '@attendance/shared';
import { ArrowRight, Check, CircleDashed, CircleDot } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import type { DashboardPayload } from '../lib/api';
import { cn } from '../lib/cn';
import { T, useLabels } from '../lib/translation';

type Step = NonNullable<DashboardPayload['setup']>[number];

/** What each step is called, what it is for, and where it is done. */
const STEPS: Record<string, { title: LabelKey; why: LabelKey; to: string }> = {
  organisation: { title: 'setup.organisation', why: 'setup.organisation.why', to: '/staf/jabatan' },
  staff: { title: 'setup.staff', why: 'setup.staff.why', to: '/staf' },
  terminals: { title: 'setup.terminals', why: 'setup.terminals.why', to: '/tetapan/peranti' },
  mapping: { title: 'setup.mapping', why: 'setup.mapping.why', to: '/staf/pemetaan' },
  schedule: { title: 'setup.schedule', why: 'setup.schedule.why', to: '/jadual/shift' },
  scans: { title: 'setup.scans', why: 'setup.scans.why', to: '/kehadiran/monitor' },
  exceptions: { title: 'setup.exceptions', why: 'setup.exceptions.why', to: '/kehadiran/pengecualian' },
};

/**
 * The order the system has to be set up in, and how far along it is.
 *
 * Each step feeds the next, and a missing one fails silently: a person with no terminal ID can
 * scan for a month and produce no record, and nothing on any screen says why. This is the one
 * place that says "this comes before that".
 *
 * Shown until every step is done, then gone — a finished checklist on the dashboard is clutter.
 *
 * It can also be put away in one browser. A running system can stay short of done for good (a
 * few staff who never scan, say), and then the list is the first thing on the dashboard every day.
 * What is put away is the set of steps unfinished at the time, so a step that becomes unfinished
 * later (a new terminal nobody has mapped, a queue that fills up again) brings the list back.
 */
const HIDDEN_KEY = 'setup.hidden';

function hiddenSteps(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(HIDDEN_KEY) ?? 'null');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function SetupChecklist({ steps }: { steps: Step[] }): ReactNode {
  const { t } = useLabels();
  const [hidden, setHidden] = useState<string[]>(hiddenSteps);
  const unfinished = steps.filter((step) => step.state !== 'done').map((step) => step.id);
  if (unfinished.length === 0) return null;
  if (hidden.length > 0 && unfinished.every((id) => hidden.includes(id))) return null;
  const hide = (): void => {
    try {
      window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(unfinished));
    } catch {
      // Storage refused (a locked-down browser): hidden for this visit only.
    }
    setHidden(unfinished);
  };
  const done = steps.filter((step) => step.state === 'done').length;
  // The first step that is not finished is the one to do now.
  const next = steps.find((step) => step.state !== 'done');

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800">
            <T k="setup.title" />
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            <T k="setup.subtitle" />
          </p>
        </div>
        <div className="flex items-baseline gap-3">
          <span className="text-sm font-medium text-slate-600">
            <T k="setup.progress" vars={{ done, total: steps.length }} />
          </span>
          <button
            type="button"
            onClick={hide}
            title={t('setup.hide.hint')}
            className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <T k="setup.hide" />
          </button>
        </div>
      </header>
      <ol className="divide-y divide-slate-100 border-t border-slate-200">
        {steps.map((step, index) => {
          const copy = STEPS[step.id];
          if (copy === undefined) return null;
          const current = step === next;
          return (
            <li key={step.id}>
              <Link
                to={copy.to}
                className={cn(
                  'flex items-start gap-3 px-5 py-3 hover:bg-slate-50',
                  current && 'bg-brand-50/60',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
                    step.state === 'done' && 'bg-emerald-500 text-white',
                    step.state === 'partial' && 'bg-amber-100 text-amber-700',
                    step.state === 'todo' && 'bg-slate-100 text-slate-400',
                  )}
                >
                  {step.state === 'done' ? (
                    <Check className="size-4" strokeWidth={3} aria-hidden />
                  ) : step.state === 'partial' ? (
                    <CircleDot className="size-4" aria-hidden />
                  ) : (
                    <CircleDashed className="size-4" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block text-sm font-medium',
                      step.state === 'done' ? 'text-slate-500' : 'text-slate-800',
                    )}
                  >
                    {index + 1}. <T k={copy.title} />
                  </span>
                  <span className="block text-xs text-slate-500">
                    {step.state === 'done' ? (
                      <T k={`${copy.title}.done` as LabelKey} vars={{ count: step.count, total: step.total }} />
                    ) : step.state === 'partial' ? (
                      <T k={`${copy.title}.partial` as LabelKey} vars={{ count: step.count, total: step.total }} />
                    ) : (
                      <T k={copy.why} />
                    )}
                  </span>
                </span>
                {step.state !== 'done' && (
                  <span
                    className={cn(
                      'mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs font-medium',
                      current ? 'text-brand-700' : 'text-slate-400',
                    )}
                  >
                    {current && <T k="setup.next" />}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
