import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { Feedback } from '../../components/Dialog';
import { PanelNote } from '../../components/RecordPanel';
import { Button } from '../../components/ui';
import { formatDateOnly, formatDateTime } from '../../lib/operations-api';
import { selfApi, type OwnAppraisal } from '../../lib/self-api';
import { T, useLabels } from '../../lib/translation';
import { ConfirmDialog, EmptyRow, LoadState, SelfCard, SelfPage, SelfTitle, messageOf, useLoad } from './shared';

/**
 * Penilaian Kendiri: the person scores themselves before the reviewer does.
 *
 * Only shown for a period the office has opened for it, which is off unless somebody turns it
 * on. What is entered here is shown to the reviewer beside their own scores and never counts
 * towards the result. Once sent it is fixed, and the reviewer's own scores are never shown here.
 */
export function MyAppraisalPage(): ReactNode {
  const { id } = useParams();
  return id === undefined ? <AppraisalList /> : <AppraisalForm id={Number(id)} />;
}

function AppraisalList(): ReactNode {
  const list = useLoad(() => selfApi.appraisals(), []);

  return (
    <SelfPage>
      <SelfTitle
        title={<T k="nav.self.appraisal" />}
        subtitle={<T k="my.appraisal.subtitle" />}
      />
      <LoadState loading={list.loading && list.data === null} error={list.error} />
      {list.data !== null && (
        <SelfCard>
          <ul className="divide-y divide-slate-100">
            {list.data.rows.length === 0 && (
              <EmptyRow>
                <T k="my.appraisal.none" />
              </EmptyRow>
            )}
            {list.data.rows.map((row) => (
              <li key={row.id}>
                <Link to={`/saya/penilaian/${String(row.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 md:px-6">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800">{row.periodName}</p>
                    <p className="text-xs text-slate-500">
                      {row.templateName} · <T k="my.appraisal.dueOn" vars={{ date: formatDateOnly(row.dueOn) }} />
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    <T
                      k={
                        row.selfStatus === 'submitted'
                          ? 'my.appraisal.state.submitted'
                          : row.editable
                            ? row.selfStatus === 'draft'
                              ? 'my.appraisal.state.draft'
                              : 'my.appraisal.state.todo'
                            : 'my.appraisal.state.closed'
                      }
                    />
                  </span>
                  <ChevronRight className="size-4 text-slate-500" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SelfCard>
      )}
    </SelfPage>
  );
}

interface Answer {
  score: string;
  comment: string;
}

function AppraisalForm({ id }: { id: number }): ReactNode {
  const { t } = useLabels();
  const view = useLoad<OwnAppraisal>(() => selfApi.appraisal(id), [id]);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const form = view.data;

  useEffect(() => {
    if (form === null) return;
    setAnswers(
      Object.fromEntries(
        form.items.map((item) => [
          item.scoreId,
          { score: item.selfScore === null ? '' : String(item.selfScore), comment: item.selfComment ?? '' },
        ]),
      ),
    );
  }, [form]);

  const payload = () =>
    (form?.items ?? []).map((item) => {
      const answer = answers[item.scoreId] ?? { score: '', comment: '' };
      return {
        scoreId: item.scoreId,
        score: answer.score === '' ? null : Number(answer.score),
        comment: answer.comment.trim(),
      };
    });

  const scoreMax = form?.scoreMax ?? 100;
  const outOfRange = payload().some((row) => row.score !== null && (Number.isNaN(row.score) || row.score < 0 || row.score > scoreMax));
  const complete = form !== null && payload().every((row) => row.score !== null);

  /** The weighted total of what is typed now, as the person's own estimate. */
  const preview =
    form === null || !complete || outOfRange
      ? null
      : form.items.reduce((sum, item) => {
          const score = Number(answers[item.scoreId]?.score ?? 0);
          return sum + (score * item.weight) / 100;
        }, 0);

  const save = async (): Promise<void> => {
    await selfApi.saveAppraisal(id, payload());
  };

  return (
    <SelfPage>
      <div className="px-1">
        <Link to="/saya/penilaian" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800">
          <ArrowLeft className="size-4" aria-hidden />
          <T k="my.appraisal.back" />
        </Link>
      </div>

      <LoadState loading={view.loading && form === null} error={view.error} />

      {form !== null && (
        <SelfCard
          title={form.periodName}
          subtitle={
            <>
              {form.templateName} · <T k="my.appraisal.dueOn" vars={{ date: formatDateOnly(form.dueOn) }} />
            </>
          }
        >
          <div className="space-y-4 px-4 py-4 md:px-6">
            <PanelNote tone="info">
              <p>
                <T k="my.appraisal.explain" vars={{ max: String(scoreMax) }} />
              </p>
            </PanelNote>

            {!form.editable && (
              <PanelNote tone={form.selfStatus === 'submitted' ? 'success' : 'warn'}>
                <p>
                  {form.selfStatus === 'submitted' && form.selfSubmittedAt !== null
                    ? t('my.appraisal.sentOn', { when: formatDateTime(form.selfSubmittedAt) })
                    : (form.lockedReason ?? t('my.appraisal.state.closed'))}
                </p>
              </PanelNote>
            )}

            {notice !== null && (
              <PanelNote tone="success">
                <p>{notice}</p>
              </PanelNote>
            )}

            <ol className="space-y-3">
              {form.items.map((item, index) => {
                const answer = answers[item.scoreId] ?? { score: '', comment: '' };
                return (
                  <li key={item.scoreId} className="rounded-[1px] border border-slate-200 p-3 md:p-4">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="flex-1 text-sm font-semibold text-slate-800">
                        {String(index + 1)}. {item.competencyName}
                      </p>
                      <span className="text-xs text-slate-500">
                        <T k="my.appraisal.weight" vars={{ weight: String(item.weight) }} />
                      </span>
                    </div>
                    {item.description !== null && <p className="mt-1 text-xs text-slate-500">{item.description}</p>}
                    <div className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr]">
                      <label className="text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          <T k="my.appraisal.score" vars={{ max: String(scoreMax) }} />
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={scoreMax}
                          step="1"
                          disabled={!form.editable}
                          value={answer.score}
                          onChange={(event) =>
                            setAnswers((current) => ({ ...current, [item.scoreId]: { ...answer, score: event.target.value } }))
                          }
                          className="w-full rounded-[1px] border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-50"
                        />
                      </label>
                      <label className="text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          <T k="my.appraisal.comment" />
                        </span>
                        <textarea
                          rows={2}
                          maxLength={500}
                          disabled={!form.editable}
                          value={answer.comment}
                          onChange={(event) =>
                            setAnswers((current) => ({ ...current, [item.scoreId]: { ...answer, comment: event.target.value } }))
                          }
                          className="w-full rounded-[1px] border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                        />
                      </label>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-slate-700">
                {form.selfTotal !== null && !form.editable
                  ? t('my.appraisal.total', { total: String(form.selfTotal) })
                  : preview !== null
                    ? t('my.appraisal.total', { total: preview.toFixed(2) })
                    : t('my.appraisal.totalPending')}
              </p>
              {form.editable && (
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    disabled={busy || outOfRange}
                    onClick={() => {
                      setBusy(true);
                      setError(null);
                      save()
                        .then(() => {
                          setNotice(t('my.appraisal.saved'));
                          view.reload();
                        })
                        .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
                        .finally(() => setBusy(false));
                    }}
                  >
                    <T k="my.appraisal.saveDraft" />
                  </Button>
                  <Button disabled={busy || !complete || outOfRange} onClick={() => setConfirming(true)}>
                    <T k="my.appraisal.send" />
                  </Button>
                </div>
              )}
            </div>
            {outOfRange && <p className="text-sm text-rose-700">{t('my.appraisal.range', { max: String(scoreMax) })}</p>}
            <Feedback error={error} />
          </div>
        </SelfCard>
      )}

      {confirming && (
        <ConfirmDialog
          title={<T k="my.appraisal.send" />}
          body={
            <p>
              <T k="my.appraisal.sendConfirm" />
            </p>
          }
          confirmLabel={<T k="my.appraisal.send" />}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await save();
            await selfApi.submitAppraisal(id);
            setNotice(t('my.appraisal.sent'));
            view.reload();
          }}
        />
      )}
    </SelfPage>
  );
}
