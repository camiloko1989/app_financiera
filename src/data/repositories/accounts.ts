// Cuentas (M2).
import { asc, eq, sql } from 'drizzle-orm';

import { account, accountBalance } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type AccountRow = Row<typeof account>;
export type AccountInput = Omit<NewRow<typeof account>, 'id' | 'sortOrder' | 'archived'>;

export function listAccounts(db: AppDb, opts: { includeArchived?: boolean } = {}): AccountRow[] {
  const q = db.select().from(account);
  return (opts.includeArchived ? q : q.where(eq(account.archived, false)))
    .orderBy(asc(account.sortOrder), asc(account.id))
    .all();
}

export function getAccount(db: AppDb, id: number): AccountRow | undefined {
  return db.select().from(account).where(eq(account.id, id)).get();
}

export function createAccount(db: AppDb, input: AccountInput): AccountRow {
  const next = db
    .select({ n: sql<number>`coalesce(max(${account.sortOrder}), -1) + 1` })
    .from(account)
    .get();
  return db
    .insert(account)
    .values({ ...input, sortOrder: next?.n ?? 0 })
    .returning()
    .get();
}

export function updateAccount(db: AppDb, id: number, input: Partial<AccountInput>): void {
  db.update(account).set(input).where(eq(account.id, id)).run();
}

export function setCountsAsLiquidity(db: AppDb, id: number, value: boolean): void {
  db.update(account).set({ countsAsLiquidity: value }).where(eq(account.id, id)).run();
}

/**
 * Quita una cuenta. Con `purge` (durante el onboarding) se borra junto con su saldo inicial.
 * Si no, y ya tiene saldos en algún snapshot, se archiva para no romper el historial.
 */
export function removeAccount(
  db: AppDb,
  id: number,
  opts: { purge?: boolean } = {},
): 'archived' | 'deleted' {
  return db.transaction((tx) => {
    if (opts.purge) tx.delete(accountBalance).where(eq(accountBalance.accountId, id)).run();
    const used = tx
      .select({ id: accountBalance.accountId })
      .from(accountBalance)
      .where(eq(accountBalance.accountId, id))
      .limit(1)
      .get();
    if (used) {
      tx.update(account).set({ archived: true }).where(eq(account.id, id)).run();
      return 'archived';
    }
    // Un vínculo con una meta no debe impedir borrarla: goal_account tiene cascade.
    tx.delete(account).where(eq(account.id, id)).run();
    return 'deleted';
  });
}
