/**
 * Joining and leaving checklists: the rules that do not need the database.
 *
 * A template is a list of tasks HR prepares once. Starting one for a person copies the tasks, with
 * each due date counted from a reference date — the first working day for a joiner, the last day
 * for a leaver — so later edits to the template do not move a list already under way.
 *
 * Nothing here touches the staff record. Finishing a leaving checklist does not deactivate anybody
 * and deletes nothing; those stay deliberate actions on the staff screen.
 */
import { addDateOnlyDays } from '../time.js';

export const CHECKLIST_KINDS = ['onboarding', 'offboarding'] as const;
export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];

export const CHECKLIST_STATUSES = ['open', 'completed', 'cancelled'] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];

export const TASK_STATUSES = ['pending', 'done', 'skipped'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** A task's due date: the reference date moved by the template's offset (may be negative). */
export function taskDueOn(referenceDate: Date, offsetDays: number): Date {
  return addDateOnlyDays(referenceDate, offsetDays);
}

/**
 * The checklist's status after a task changes.
 *
 * Every task done or skipped closes it; any task back to pending reopens it. A cancelled list stays
 * cancelled — it was stopped on purpose and ticking a task should not revive it.
 */
export function rolledUpStatus(
  current: string,
  tasks: Array<{ status: string }>,
): ChecklistStatus {
  if (current === 'cancelled') return 'cancelled';
  if (tasks.length > 0 && tasks.every((task) => task.status === 'done' || task.status === 'skipped')) {
    return 'completed';
  }
  return 'open';
}

/** A pending task past its due date, given today's date-only value. */
export function taskOverdue(task: { status: string; dueOn: Date | null }, today: Date): boolean {
  if (task.status !== 'pending' || task.dueOn === null) return false;
  return task.dueOn.toISOString().slice(0, 10) < today.toISOString().slice(0, 10);
}

export function progress(tasks: Array<{ status: string }>): { done: number; total: number } {
  return {
    done: tasks.filter((task) => task.status === 'done' || task.status === 'skipped').length,
    total: tasks.length,
  };
}
