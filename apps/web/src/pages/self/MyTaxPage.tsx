import { ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { PanelNote } from '../../components/RecordPanel';
import { statutoryApi, type OwnTaxView } from '../../lib/statutory-api';
import { T } from '../../lib/translation';
import { EmptyRow, ListRow, LoadState, SelfCard, SelfPage, ringgit, useLoad } from './shared';

/**
 * Cukai Saya (Agent 3): the TP1 and TP3 details HR has recorded for the person, for one year.
 * Read only — the forms are handed to HR, who enters them. The server answers with the signed-in
 * person's own record and nobody else's.
 */
export function MyTaxPage(): ReactNode {
  const now = new Date().getFullYear();
  const [year, setYear] = useState(now);
  const view = useLoad<OwnTaxView>(() => statutoryApi.ownTax(year), [year]);
  const data = view.data;
  const declaration = data?.declaration ?? null;

  return (
    <SelfPage>
      <div className="flex flex-wrap items-center gap-3 px-1">
        <Link to="/saya/slip-gaji" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800">
          <ArrowLeft className="size-4" aria-hidden />
          <T k="my.payslip.back" />
        </Link>
        <select
          className="ml-auto rounded-[1px] border border-slate-300 bg-white px-3 py-1.5 text-sm"
          value={year}
          onChange={(event) => setYear(Number(event.target.value))}
          aria-label="year"
        >
          {[now, now - 1, now - 2].map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <LoadState loading={view.loading && data === null} error={view.error} />

      {data !== null && (
        <>
          <SelfCard title={<T k="my.statutory.title" vars={{ year: String(data.year) }} />} subtitle={<T k="my.statutory.subtitle" />}>
            <div className="space-y-3 px-4 py-4 md:px-6">
              <PanelNote>
                <T k="my.statutory.note" />
              </PanelNote>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.taxNo" /></dt>
                  <dd className="text-slate-800">{data.staff?.taxNo ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.children" /></dt>
                  <dd className="text-slate-800">{data.staff?.childrenCount ?? '—'}</dd>
                </div>
              </dl>
            </div>
          </SelfCard>

          <SelfCard title={<T k="my.statutory.tp3" />}>
            {declaration === null ? (
              <ul>
                <EmptyRow>
                  <T k="my.statutory.none" />
                </EmptyRow>
              </ul>
            ) : (
              <dl className="grid gap-x-6 gap-y-2 px-4 py-4 text-sm sm:grid-cols-2 md:px-6">
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.prevEmployerName" /></dt>
                  <dd className="text-slate-800">{declaration.prevEmployerName ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.prevGross" /></dt>
                  <dd className="text-slate-800 tabular-nums">{ringgit(declaration.prevGross)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.prevEpf" /></dt>
                  <dd className="text-slate-800 tabular-nums">{ringgit(declaration.prevEpf)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.prevPcb" /></dt>
                  <dd className="text-slate-800 tabular-nums">{ringgit(declaration.prevPcb)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.prevZakat" /></dt>
                  <dd className="text-slate-800 tabular-nums">{ringgit(declaration.prevZakat)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500"><T k="statutory.field.childrenUnder18" /></dt>
                  <dd className="text-slate-800">{declaration.childrenUnder18 ?? '—'}</dd>
                </div>
              </dl>
            )}
          </SelfCard>

          <SelfCard title={<T k="my.statutory.tp1" />}>
            <ul className="divide-y divide-slate-100">
              {data.reliefs.length === 0 && (
                <EmptyRow>
                  <T k="my.statutory.noReliefs" />
                </EmptyRow>
              )}
              {data.reliefs.map((row) => (
                <ListRow
                  key={row.id}
                  title={row.category}
                  meta={
                    <>
                      {String(row.month).padStart(2, '0')}/{data.year} · <T k={`statutory.relief.kind.${row.kind}`} />
                    </>
                  }
                  actions={<span className="text-sm font-medium text-slate-800 tabular-nums">{ringgit(row.amount)}</span>}
                />
              ))}
            </ul>
          </SelfCard>
        </>
      )}
    </SelfPage>
  );
}
