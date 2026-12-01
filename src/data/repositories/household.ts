// Miembros del hogar e ingresos (M1, M4).
import { asc, eq } from 'drizzle-orm';

import { income, member } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type MemberRow = Row<typeof member>;
export type IncomeRow = Row<typeof income>;
export type MemberInput = Omit<NewRow<typeof member>, 'id'>;
export type IncomeInput = Omit<NewRow<typeof income>, 'id'>;

export function listMembers(db: AppDb): MemberRow[] {
  return db.select().from(member).orderBy(asc(member.id)).all();
}

export function getPrimaryMember(db: AppDb): MemberRow | undefined {
  return db.select().from(member).where(eq(member.isPrimary, true)).get();
}

/** Crea un miembro. El primero que se crea queda como principal si nadie más lo es. */
export function createMember(db: AppDb, input: MemberInput): MemberRow {
  return db.transaction((tx) => {
    const hasPrimary = getPrimaryMember(tx) !== undefined;
    if (input.isPrimary && hasPrimary) tx.update(member).set({ isPrimary: false }).run();
    return tx
      .insert(member)
      .values({ ...input, isPrimary: input.isPrimary ?? !hasPrimary })
      .returning()
      .get();
  });
}

export function updateMember(db: AppDb, id: number, input: Partial<MemberInput>): void {
  db.transaction((tx) => {
    if (input.isPrimary) tx.update(member).set({ isPrimary: false }).run();
    tx.update(member).set(input).where(eq(member.id, id)).run();
  });
}

/** Borra el miembro y sus ingresos. Falla si es dueño o pagador de algo (llaves foráneas). */
export function deleteMember(db: AppDb, id: number): void {
  db.delete(member).where(eq(member.id, id)).run();
}

export function listIncomes(db: AppDb, memberId?: number): IncomeRow[] {
  const q = db.select().from(income);
  return (memberId === undefined ? q : q.where(eq(income.memberId, memberId)))
    .orderBy(asc(income.id))
    .all();
}

export function createIncome(db: AppDb, input: IncomeInput): IncomeRow {
  return db.insert(income).values(input).returning().get();
}

export function updateIncome(db: AppDb, id: number, input: Partial<IncomeInput>): void {
  db.update(income).set(input).where(eq(income.id, id)).run();
}

export function deleteIncome(db: AppDb, id: number): void {
  db.delete(income).where(eq(income.id, id)).run();
}
