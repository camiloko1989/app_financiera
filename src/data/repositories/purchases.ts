// Historial de "¿Lo compro?" (M8): la entrada y el resultado de cada consulta guardada.
import { desc, eq } from 'drizzle-orm';

import { purchaseQuery } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type PurchaseQueryRow = Row<typeof purchaseQuery>;
export type PurchaseQueryInput = Omit<NewRow<typeof purchaseQuery>, 'id' | 'createdAt'>;

export function createPurchaseQuery(db: AppDb, input: PurchaseQueryInput): PurchaseQueryRow {
  return db.insert(purchaseQuery).values(input).returning().get();
}

/** Las más recientes primero. */
export function listPurchaseQueries(db: AppDb, limit = 5): PurchaseQueryRow[] {
  return db.select().from(purchaseQuery).orderBy(desc(purchaseQuery.id)).limit(limit).all();
}

export function deletePurchaseQuery(db: AppDb, id: number): void {
  db.delete(purchaseQuery).where(eq(purchaseQuery.id, id)).run();
}

export function clearPurchaseQueries(db: AppDb): void {
  db.delete(purchaseQuery).run();
}
