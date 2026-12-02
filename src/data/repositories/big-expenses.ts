// Gastos grandes registrados desde el resumen del cierre (pantallas.md §4.3).
import { asc, eq } from 'drizzle-orm';

import { bigExpense } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type BigExpenseRow = Row<typeof bigExpense>;
export type BigExpenseInput = Omit<NewRow<typeof bigExpense>, 'id' | 'createdAt'>;

export function listBigExpenses(db: AppDb, snapshotId: number): BigExpenseRow[] {
  return db.select().from(bigExpense).where(eq(bigExpense.snapshotId, snapshotId)).orderBy(asc(bigExpense.id)).all();
}

export function createBigExpense(db: AppDb, input: BigExpenseInput): BigExpenseRow {
  return db.insert(bigExpense).values(input).returning().get();
}

export function deleteBigExpense(db: AppDb, id: number): void {
  db.delete(bigExpense).where(eq(bigExpense.id, id)).run();
}
