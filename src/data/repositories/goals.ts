// Metas y sus cuentas asociadas (M6). La pantalla completa de metas llega en la fase 4;
// aquí está lo que necesita el onboarding.
import { asc, eq, sql } from 'drizzle-orm';

import { goal, goalAccount } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type GoalRow = Row<typeof goal>;
export type GoalInput = Omit<NewRow<typeof goal>, 'id' | 'archived' | 'priority'> & {
  priority?: number;
};

export interface GoalWithAccounts extends GoalRow {
  accountIds: number[];
}

export function listGoals(db: AppDb): GoalWithAccounts[] {
  const rows = db
    .select()
    .from(goal)
    .where(eq(goal.archived, false))
    .orderBy(asc(goal.priority), asc(goal.id))
    .all();
  const links = db.select().from(goalAccount).all();
  return rows.map((g) => ({
    ...g,
    accountIds: links.filter((l) => l.goalId === g.id).map((l) => l.accountId),
  }));
}

export function getEmergencyGoal(db: AppDb): GoalRow | undefined {
  return db
    .select()
    .from(goal)
    .where(sql`${goal.isEmergencyFund} = 1 and ${goal.archived} = 0`)
    .get();
}

/** Crea una meta. Sin prioridad explícita, queda de última. */
export function createGoal(db: AppDb, input: GoalInput, accountIds: number[] = []): GoalRow {
  return db.transaction((tx) => {
    const next = tx
      .select({ n: sql<number>`coalesce(max(${goal.priority}), 0) + 1` })
      .from(goal)
      .where(eq(goal.archived, false))
      .get();
    const row = tx
      .insert(goal)
      .values({ ...input, priority: input.priority ?? next?.n ?? 1 })
      .returning()
      .get();
    if (accountIds.length) {
      tx.insert(goalAccount)
        .values(accountIds.map((accountId) => ({ goalId: row.id, accountId })))
        .run();
    }
    return row;
  });
}

export function updateGoal(
  db: AppDb,
  id: number,
  input: Partial<GoalInput>,
  accountIds?: number[],
): void {
  db.transaction((tx) => {
    tx.update(goal).set(input).where(eq(goal.id, id)).run();
    if (accountIds) {
      tx.delete(goalAccount).where(eq(goalAccount.goalId, id)).run();
      if (accountIds.length) {
        tx.insert(goalAccount)
          .values(accountIds.map((accountId) => ({ goalId: id, accountId })))
          .run();
      }
    }
  });
}

export function archiveGoal(db: AppDb, id: number): void {
  db.update(goal).set({ archived: true }).where(eq(goal.id, id)).run();
}

/**
 * Crea la meta del fondo de emergencia de primera (prioridad 1) si no existe,
 * corriendo las demás un puesto. Su objetivo sale de los ajustes.
 */
export function ensureEmergencyGoal(db: AppDb): GoalRow {
  return db.transaction((tx) => {
    const existing = getEmergencyGoal(tx);
    if (existing) return existing;
    tx.update(goal)
      .set({ priority: sql`${goal.priority} + 1` })
      .where(eq(goal.archived, false))
      .run();
    return tx
      .insert(goal)
      .values({ name: 'Fondo de emergencia', kind: 'acumular', isEmergencyFund: true, priority: 1 })
      .returning()
      .get();
  });
}

/** Nueva prioridad de las metas: la primera de `orderedIds` queda 1. Las que no estén conservan su orden detrás. */
export function setGoalOrder(db: AppDb, orderedIds: number[]): void {
  db.transaction((tx) => {
    const rest = listGoals(tx)
      .map((g) => g.id)
      .filter((id) => !orderedIds.includes(id));
    [...orderedIds, ...rest].forEach((id, i) => {
      tx.update(goal).set({ priority: i + 1 }).where(eq(goal.id, id)).run();
    });
  });
}
