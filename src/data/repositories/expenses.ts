// Obligaciones, gastos prorrateados y provisiones (M3, RF-3.2 a RF-3.4).
// No tienen historial por snapshot, así que "quitar" es archivar.
import { asc, eq } from 'drizzle-orm';

import { obligation, proratedExpense, provision } from '../schema';
import type { AppDb, NewRow, Row } from './types';

export type ObligationRow = Row<typeof obligation>;
export type ObligationInput = Omit<NewRow<typeof obligation>, 'id' | 'archived'>;
export type ProratedRow = Row<typeof proratedExpense>;
export type ProratedInput = Omit<NewRow<typeof proratedExpense>, 'id' | 'archived'>;
export type ProvisionRow = Row<typeof provision>;
export type ProvisionInput = Omit<NewRow<typeof provision>, 'id' | 'archived'>;

// --- Obligaciones ---

export function listObligations(db: AppDb): ObligationRow[] {
  return db
    .select()
    .from(obligation)
    .where(eq(obligation.archived, false))
    .orderBy(asc(obligation.id))
    .all();
}

export function getObligation(db: AppDb, id: number): ObligationRow | undefined {
  return db.select().from(obligation).where(eq(obligation.id, id)).get();
}

export function createObligation(db: AppDb, input: ObligationInput): ObligationRow {
  return db.insert(obligation).values(input).returning().get();
}

export function updateObligation(db: AppDb, id: number, input: Partial<ObligationInput>): void {
  db.update(obligation).set(input).where(eq(obligation.id, id)).run();
}

export function archiveObligation(db: AppDb, id: number): void {
  db.update(obligation).set({ archived: true }).where(eq(obligation.id, id)).run();
}

// --- Gastos prorrateados ---

export function listProrated(db: AppDb): ProratedRow[] {
  return db
    .select()
    .from(proratedExpense)
    .where(eq(proratedExpense.archived, false))
    .orderBy(asc(proratedExpense.id))
    .all();
}

export function getProrated(db: AppDb, id: number): ProratedRow | undefined {
  return db.select().from(proratedExpense).where(eq(proratedExpense.id, id)).get();
}

export function createProrated(db: AppDb, input: ProratedInput): ProratedRow {
  if (input.durationMonths < 1) throw new Error('La duración debe ser de al menos 1 mes');
  return db.insert(proratedExpense).values(input).returning().get();
}

export function updateProrated(db: AppDb, id: number, input: Partial<ProratedInput>): void {
  if (input.durationMonths !== undefined && input.durationMonths < 1) {
    throw new Error('La duración debe ser de al menos 1 mes');
  }
  db.update(proratedExpense).set(input).where(eq(proratedExpense.id, id)).run();
}

export function archiveProrated(db: AppDb, id: number): void {
  db.update(proratedExpense).set({ archived: true }).where(eq(proratedExpense.id, id)).run();
}

// --- Provisiones ---

export function listProvisions(db: AppDb): ProvisionRow[] {
  return db
    .select()
    .from(provision)
    .where(eq(provision.archived, false))
    .orderBy(asc(provision.dueDate), asc(provision.id))
    .all();
}

export function getProvision(db: AppDb, id: number): ProvisionRow | undefined {
  return db.select().from(provision).where(eq(provision.id, id)).get();
}

export function createProvision(db: AppDb, input: ProvisionInput): ProvisionRow {
  return db.insert(provision).values(input).returning().get();
}

export function updateProvision(db: AppDb, id: number, input: Partial<ProvisionInput>): void {
  db.update(provision).set(input).where(eq(provision.id, id)).run();
}

export function archiveProvision(db: AppDb, id: number): void {
  db.update(provision).set({ archived: true }).where(eq(provision.id, id)).run();
}
