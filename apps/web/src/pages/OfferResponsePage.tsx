/**
 * The candidate's answer page, reached from the link in the offer.
 *
 * Outside the application shell and with no session: the candidate has no account here, and the
 * token in the address is the only thing that ties them to the letter. Every word on it comes from
 * `offerPublic.*`, which the server releases without a session.
 */
import { CheckCircle2, FileDown, Loader2, TriangleAlert, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';

import { ApiError } from '../lib/api';
import { formatRinggit } from '../lib/claims-api';
import { offerApi, type PublicOffer } from '../lib/hr3b-api';
import { formatDateOnly } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

type Loaded = PublicOffer | { state: 'invalid' };

export function OfferResponsePage(): ReactNode {
  const { token = '' } = useParams();
  const [offer, setOffer] = useState<Loaded | null>(null);
  const [confirming, setConfirming] = useState<'accept' | 'decline' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  const load = useCallback(async () => {
    try {
      setOffer(await offerApi.publicView(token));
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) setOffer({ state: 'invalid' });
      else setError(cause instanceof Error ? cause.message : t('offerPublic.error'));
    }
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (choice: 'accept' | 'decline'): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await offerApi.publicAnswer(token, choice, note.trim() || undefined);
      setConfirming(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('offerPublic.error'));
      // The server may have refused because it is already answered or lapsed; show that state.
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-6 sm:py-10">
      <main className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-200 px-5 py-4">
          {/* A link nobody recognises carries no organisation; the heading alone says what this is. */}
          {offer !== null && 'organisation' in offer && offer.organisation ? (
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{offer.organisation}</p>
          ) : null}
          <h1 className="mt-0.5 text-lg font-semibold text-slate-800">
            <T k="offerPublic.title" />
          </h1>
          {offer !== null && 'letterNo' in offer && (
            <p className="mt-0.5 text-xs text-slate-500">
              <T k="offerPublic.ref" vars={{ letterNo: offer.letterNo }} />
            </p>
          )}
        </header>

        <div className="space-y-4 px-5 py-5">
          {error !== null && (
            <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>
          )}

          {offer === null && error === null && (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              <T k="offerPublic.loading" />
            </p>
          )}

          {offer !== null && offer.state === 'invalid' && (
            <StateNote tone="warn">
              <T k="offerPublic.invalid" />
            </StateNote>
          )}
          {offer !== null && offer.state === 'withdrawn' && (
            <StateNote tone="warn">
              <T k="offerPublic.withdrawn" />
            </StateNote>
          )}
          {offer !== null && (offer.state === 'expired' || offer.state === 'notSent') && (
            <StateNote tone="warn">
              <T k="offerPublic.expired" />
            </StateNote>
          )}

          {offer !== null && 'body' in offer && (
            <>
              {offer.state === 'accepted' && (
                <StateNote tone="success">
                  <T k="offerPublic.accepted" />
                </StateNote>
              )}
              {offer.state === 'declined' && (
                <StateNote tone="neutral">
                  <T k="offerPublic.declined" />
                </StateNote>
              )}

              <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm sm:grid-cols-2">
                <Fact label={<T k="offerPublic.position" />} value={offer.position} />
                <Fact label={<T k="offerPublic.department" />} value={offer.department ?? '—'} />
                <Fact label={<T k="offerPublic.salary" />} value={formatRinggit(offer.offeredSalary)} />
                <Fact label={<T k="offerPublic.start" />} value={formatDateOnly(offer.startDate)} />
                {offer.state === 'open' && (
                  <Fact label={<T k="offerPublic.expires" />} value={formatDateOnly(offer.expiresOn)} />
                )}
              </dl>

              <article className="rounded-lg border border-slate-200 px-4 py-4 text-sm leading-relaxed text-slate-700">
                <h2 className="mb-3 font-semibold text-slate-800">{offer.subject}</h2>
                <p className="whitespace-pre-wrap">{offer.body}</p>
              </article>

              <a
                href={offerApi.publicPdfUrl(token)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="size-4" aria-hidden />
                <T k="offerPublic.pdf" />
              </a>

              {offer.state === 'open' && (
                <section className="space-y-3 border-t border-slate-200 pt-4">
                  <h2 className="text-sm font-semibold text-slate-800">
                    <T k="offerPublic.answer.title" />
                  </h2>
                  <p className="text-xs text-slate-500">
                    <T k="offerPublic.answer.once" />
                  </p>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">
                      <T k="offerPublic.note" />
                    </span>
                    <textarea
                      value={note}
                      maxLength={500}
                      rows={3}
                      onChange={(event) => setNote(event.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>

                  {confirming === null ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => setConfirming('accept')}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="size-4" aria-hidden />
                        <T k="offerPublic.accept" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming('decline')}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <XCircle className="size-4" aria-hidden />
                        <T k="offerPublic.decline" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-3">
                      <p className="text-sm font-medium text-amber-900">
                        <T k={confirming === 'accept' ? 'offerPublic.confirm.accept' : 'offerPublic.confirm.decline'} />
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void answer(confirming)}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
                        >
                          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          <T k="offerPublic.confirm.yes" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirming(null)}
                          className="inline-flex flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <T k="offerPublic.confirm.no" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          <p className="border-t border-slate-200 pt-3 text-xs text-slate-500">
            <T k="offerPublic.contact" />
          </p>
        </div>
      </main>
    </div>
  );
}

function StateNote({ tone, children }: { tone: 'warn' | 'success' | 'neutral'; children: ReactNode }): ReactNode {
  const styles = {
    warn: 'border-amber-300 bg-amber-50 text-amber-900',
    success: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    neutral: 'border-slate-300 bg-slate-50 text-slate-700',
  } as const;
  return (
    <p className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${styles[tone]}`}>
      {tone === 'warn' && <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
      {tone === 'success' && <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>{children}</span>
    </p>
  );
}

function Fact({ label, value }: { label: ReactNode; value: ReactNode }): ReactNode {
  return (
    <div>
      <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-800">{value}</dd>
    </div>
  );
}
