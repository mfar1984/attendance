/**
 * Removal that follows the database's own foreign keys, for `scripts/data-demo.mts`.
 *
 * The schema decides what goes with a row: a CASCADE child goes with its parent, a RESTRICT or
 * NO ACTION child has to go first, and a SET NULL child stays with its column emptied. Reading
 * those rules from `information_schema` rather than listing tables here means a table added
 * next month is handled the same way, and a dry run can say exactly how many rows of every
 * table a removal would take.
 */
import { db } from '../../apps/server/src/db.js';

interface Fk {
  table: string;
  column: string;
  refTable: string;
  rule: string;
}

export interface RemovalPlan {
  /** Rows removed, per table, including the cascades the database will do itself. */
  removed: Map<string, number>;
  /** Rows that stay but lose a reference (SET NULL), per table. */
  nulled: Map<string, number>;
  /** Explicit deletes, deepest first. A table without an `id` is deleted by its column. */
  steps: Array<{ table: string; ids?: number[]; column?: string; values?: number[]; depth: number }>;
}

let fkCache: Fk[] | null = null;
let idTables: Set<string> | null = null;

async function schema(): Promise<{ fks: Fk[]; withId: Set<string> }> {
  if (fkCache === null || idTables === null) {
    const rows = await db().$queryRawUnsafe<Array<{ t: string; c: string; rt: string; rule: string }>>(
      `SELECT k.TABLE_NAME AS t, k.COLUMN_NAME AS c, k.REFERENCED_TABLE_NAME AS rt, r.DELETE_RULE AS rule
         FROM information_schema.KEY_COLUMN_USAGE k
         JOIN information_schema.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
          AND r.TABLE_NAME = k.TABLE_NAME
        WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL
          AND k.REFERENCED_COLUMN_NAME = 'id'`,
    );
    fkCache = rows.map((row) => ({ table: row.t, column: row.c, refTable: row.rt, rule: row.rule.toUpperCase() }));
    const ids = await db().$queryRawUnsafe<Array<{ t: string }>>(
      `SELECT TABLE_NAME AS t FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'id'`,
    );
    idTables = new Set(ids.map((row) => row.t));
  }
  return { fks: fkCache, withId: idTables };
}

const CHUNK = 500;

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < list.length; index += CHUNK) out.push(list.slice(index, index + CHUNK));
  return out;
}

const quote = (name: string): string => `\`${name.replace(/`/g, '')}\``;

async function idsWhere(table: string, column: string, values: readonly number[]): Promise<number[]> {
  const found: number[] = [];
  for (const part of chunks(values)) {
    const rows = await db().$queryRawUnsafe<Array<{ id: number | bigint }>>(
      `SELECT id FROM ${quote(table)} WHERE ${quote(column)} IN (${part.join(',')})`,
    );
    for (const row of rows) found.push(Number(row.id));
  }
  return found;
}

async function countWhere(table: string, column: string, values: readonly number[]): Promise<number> {
  let total = 0;
  for (const part of chunks(values)) {
    const rows = await db().$queryRawUnsafe<Array<{ n: number | bigint }>>(
      `SELECT COUNT(*) AS n FROM ${quote(table)} WHERE ${quote(column)} IN (${part.join(',')})`,
    );
    total += Number(rows[0]?.n ?? 0);
  }
  return total;
}

/**
 * Works out everything removing `ids` from `table` takes with it. Reads only.
 *
 * Several plans can be merged into one by passing the same `plan`: a row reached twice is
 * counted once.
 */
export async function planRemoval(
  table: string,
  ids: readonly number[],
  plan: RemovalPlan = { removed: new Map(), nulled: new Map(), steps: [] },
): Promise<RemovalPlan> {
  const { fks, withId } = await schema();
  const seen = new Map<string, Set<number>>();
  for (const step of plan.steps) {
    if (step.ids) {
      const set = seen.get(step.table) ?? new Set<number>();
      for (const id of step.ids) set.add(id);
      seen.set(step.table, set);
    }
  }

  const visit = async (current: string, currentIds: number[], depth: number): Promise<void> => {
    const set = seen.get(current) ?? new Set<number>();
    const fresh = currentIds.filter((id) => !set.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) set.add(id);
    seen.set(current, set);
    plan.removed.set(current, (plan.removed.get(current) ?? 0) + fresh.length);
    plan.steps.push({ table: current, ids: fresh, depth });

    for (const fk of fks.filter((item) => item.refTable === current)) {
      if (fk.table === current && fk.rule === 'SET NULL') continue;
      if (fk.rule === 'SET NULL') {
        const n = await countWhere(fk.table, fk.column, fresh);
        if (n > 0) plan.nulled.set(fk.table, (plan.nulled.get(fk.table) ?? 0) + n);
        continue;
      }
      if (withId.has(fk.table)) {
        const childIds = await idsWhere(fk.table, fk.column, fresh);
        if (childIds.length > 0) await visit(fk.table, childIds, depth + 1);
      } else {
        const n = await countWhere(fk.table, fk.column, fresh);
        if (n > 0) {
          plan.removed.set(fk.table, (plan.removed.get(fk.table) ?? 0) + n);
          plan.steps.push({ table: fk.table, column: fk.column, values: fresh, depth: depth + 1 });
        }
      }
    }
  };

  await visit(table, [...new Set(ids)], 0);
  return plan;
}

/**
 * Carries out a plan, deepest rows first, so a RESTRICT child never blocks its parent. Cascade
 * children are deleted explicitly too: the database would do it anyway, and doing it here keeps
 * the order the same whatever rule a later migration gives a key.
 */
type Executor = { $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number> };

export async function executeRemoval(plan: RemovalPlan, client: Executor = db()): Promise<number> {
  let removed = 0;
  const ordered = [...plan.steps].sort((a, b) => b.depth - a.depth);
  for (const step of ordered) {
    if (step.ids) {
      for (const part of chunks(step.ids)) {
        removed += await client.$executeRawUnsafe(`DELETE FROM ${quote(step.table)} WHERE id IN (${part.join(',')})`);
      }
    } else if (step.column && step.values) {
      for (const part of chunks(step.values)) {
        removed += await client.$executeRawUnsafe(
          `DELETE FROM ${quote(step.table)} WHERE ${quote(step.column)} IN (${part.join(',')})`,
        );
      }
    }
  }
  return removed;
}

/** Ids in a table matching a raw condition. The condition is the caller's own SQL, never input. */
export async function idsOf(table: string, condition = '1=1'): Promise<number[]> {
  const rows = await db().$queryRawUnsafe<Array<{ id: number | bigint }>>(
    `SELECT id FROM ${quote(table)} WHERE ${condition}`,
  );
  return rows.map((row) => Number(row.id));
}

export async function tableCount(table: string): Promise<number> {
  const rows = await db().$queryRawUnsafe<Array<{ n: number | bigint }>>(`SELECT COUNT(*) AS n FROM ${quote(table)}`);
  return Number(rows[0]?.n ?? 0);
}

export async function tableExists(table: string): Promise<boolean> {
  const rows = await db().$queryRawUnsafe<Array<{ n: number | bigint }>>(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    table,
  );
  return Number(rows[0]?.n ?? 0) > 0;
}
