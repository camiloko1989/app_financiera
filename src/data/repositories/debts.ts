// Deudas en ambas direcciones (M3, RF-3.1).
import { asc, eq } from 'drizzle-orm';

import { debt, debtBalance } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type DebtRow = Row<typeof debt>;
export type DebtInput = Omit<NewRow<typeof debt>, 'id' | 'archived'>;

export function listDebts(db: AppDb, opts: { includeArchived?: boolean } = {}): DebtRow[] {
  const q = db.select().from(debt);
  return (opts.includeArchived ? q : q.where(eq(debt.archived, false))).orderBy(asc(debt.id)).all();
}

export function getDebt(db: AppDb, id: number): DebtRow | undefined {
  return db.select().from(debt).where(eq(debt.id, id)).get();
}

export function createDebt(db: AppDb, input: DebtInput): DebtRow {
  return db.insert(debt).values(input).returning().get();
}

export function updateDebt(db: AppDb, id: number, input: Partial<DebtInput>): void {
  db.update(debt).set(input).where(eq(debt.id, id)).run();
}

/** Igual que `removeAccount`: con `purge` se borra con su saldo; si tiene historial, se archiva. */
export function removeDebt(db: AppDb, id: number, opts: { purge?: boolean } = {}): 'archived' | 'deleted' {
  return db.transaction((tx) => {
    if (opts.purge) tx.delete(debtBalance).where(eq(debtBalance.debtId, id)).run();
    const used = tx
      .select({ id: debtBalance.debtId })
      .from(debtBalance)
      .where(eq(debtBalance.debtId, id))
      .limit(1)
      .get();
    if (used) {
      tx.update(debt).set({ archived: true }).where(eq(debt.id, id)).run();
      return 'archived';
    }
    tx.delete(debt).where(eq(debt.id, id)).run();
    return 'deleted';
  });
}
