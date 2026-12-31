/**
 * The demo registry (`demo_data_rows`, migration 020) and the writer every demo row goes through.
 *
 * A row is created and listed in one transaction, so a run stopped halfway never leaves a demo
 * row the registry does not know about. Bulk rows that belong to a demo staff member (roster
 * days, scans) are inserted together and listed afterwards by their staff id: if the run stops
 * between the two, they still go with that staff member, who is listed.
 *
 * In a dry run nothing is written: each create returns a made-up negative id and is counted, so
 * the same code that writes the data also says how much it would write.
 */
import { db } from '../../apps/server/src/db.js';

type Delegate = { create(args: { data: object; select: { id: true } }): Promise<{ id: number }> };

export class Writer {
  readonly added = new Map<string, number>();
  private fake = -1;

  constructor(readonly dryRun: boolean) {}

  count(table: string, n = 1): void {
    this.added.set(table, (this.added.get(table) ?? 0) + n);
  }

  /** Creates one row through its Prisma model and lists it. Returns its id. */
  async one(table: string, model: string, data: object): Promise<number> {
    this.count(table);
    if (this.dryRun) return this.fake--;
    return db().$transaction(async (tx) => {
      const delegate = (tx as unknown as Record<string, Delegate>)[model];
      if (!delegate) throw new Error(`Model Prisma tidak dikenali: ${model}`);
      const row = await delegate.create({ data, select: { id: true } });
      await tx.demoDataRow.create({ data: { tableName: table, rowId: row.id } });
      return row.id;
    });
  }

  /** Inserts many rows at once; the caller lists them afterwards with `listWhere`. */
  async many(table: string, model: string, rows: object[]): Promise<void> {
    this.count(table, rows.length);
    if (this.dryRun || rows.length === 0) return;
    const delegate = (db() as unknown as Record<string, { createMany(args: { data: object[] }): Promise<unknown> }>)[model];
    if (!delegate) throw new Error(`Model Prisma tidak dikenali: ${model}`);
    for (let index = 0; index < rows.length; index += 1000) {
      await delegate.createMany({ data: rows.slice(index, index + 1000) });
    }
  }

  /** Lists every row of a table matching a condition (the script's own SQL, never input). */
  async listWhere(table: string, condition: string): Promise<number> {
    if (this.dryRun) return 0;
    return db().$executeRawUnsafe(
      `INSERT IGNORE INTO demo_data_rows (tableName, rowId) SELECT '${table}', id FROM \`${table}\` WHERE ${condition}`,
    );
  }

  /**
   * Notes a row the demo changed rather than added, with what it held before, so `buang` can
   * put it back. A row already noted keeps its first payload: that is the original.
   */
  async remember(table: string, rowId: number, payload: object): Promise<void> {
    if (this.dryRun) return;
    const existing = await db().demoDataRow.findUnique({ where: { tableName_rowId: { tableName: table, rowId } } });
    if (existing) return;
    await db().demoDataRow.create({ data: { tableName: table, rowId, payload } });
  }
}

/** The registry, grouped by table. Payload rows are changes to put back, not rows to delete. */
export async function registry(): Promise<{ added: Map<string, number[]>; changed: Array<{ tableName: string; rowId: number; payload: unknown }> }> {
  const rows = await db().demoDataRow.findMany({ orderBy: { id: 'asc' } });
  const added = new Map<string, number[]>();
  const changed: Array<{ tableName: string; rowId: number; payload: unknown }> = [];
  for (const row of rows) {
    if (row.payload !== null) {
      changed.push({ tableName: row.tableName, rowId: row.rowId, payload: row.payload });
      continue;
    }
    const list = added.get(row.tableName) ?? [];
    list.push(row.rowId);
    added.set(row.tableName, list);
  }
  return { added, changed };
}
