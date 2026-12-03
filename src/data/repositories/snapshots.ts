// Snapshots y saldos (M2, M5). Un snapshot guardado no se reescribe: cualquier cambio
// posterior queda marcado con `edited_at` (docs/arquitectura.md §4.3).
import { asc, desc, eq, inArray } from 'drizzle-orm';

import { accountBalance, debtBalance, obligation, snapshot, snapshotPendingObligation } from '../schema';
import type { AppDb, Row } from './types';

export type SnapshotRow = Row<typeof snapshot>;
export type AccountBalanceRow = Row<typeof accountBalance>;
export type DebtBalanceRow = Row<typeof debtBalance>;

export interface SnapshotWithBalances extends SnapshotRow {
  accounts: AccountBalanceRow[];
  debts: DebtBalanceRow[];
  /** Σ gastos fijos que faltaban por pagar al cerrar (COP) */
  pendingObligations: number;
}

export interface PendingObligationRow {
  obligationId: number;
  concept: string;
  amount: number;
}

const nowIso = () => new Date().toISOString();

export function getLatestSnapshot(db: AppDb): SnapshotRow | undefined {
  return db.select().from(snapshot).orderBy(desc(snapshot.date), desc(snapshot.id)).get();
}

/** Snapshots en orden cronológico con sus saldos (el último es el actual). */
export function listSnapshotsWithBalances(db: AppDb, limit?: number): SnapshotWithBalances[] {
  const q = db.select().from(snapshot).orderBy(desc(snapshot.date), desc(snapshot.id));
  const rows = (limit ? q.limit(limit) : q).all().reverse();
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const accs = db.select().from(accountBalance).where(inArray(accountBalance.snapshotId, ids)).all();
  const dts = db.select().from(debtBalance).where(inArray(debtBalance.snapshotId, ids)).all();
  const pend = db
    .select()
    .from(snapshotPendingObligation)
    .where(inArray(snapshotPendingObligation.snapshotId, ids))
    .all();
  return rows.map((r) => ({
    ...r,
    accounts: accs.filter((b) => b.snapshotId === r.id),
    debts: dts.filter((b) => b.snapshotId === r.id),
    pendingObligations: pend.filter((p) => p.snapshotId === r.id).reduce((s, p) => s + p.amount, 0),
  }));
}

/** Gastos fijos que quedaron por pagar en un cierre, con su concepto. */
export function listPendingObligations(db: AppDb, snapshotId: number): PendingObligationRow[] {
  return db
    .select({
      obligationId: snapshotPendingObligation.obligationId,
      concept: obligation.concept,
      amount: snapshotPendingObligation.amount,
    })
    .from(snapshotPendingObligation)
    .innerJoin(obligation, eq(obligation.id, snapshotPendingObligation.obligationId))
    .where(eq(snapshotPendingObligation.snapshotId, snapshotId))
    .orderBy(desc(snapshotPendingObligation.amount))
    .all();
}

export function getSnapshotBalances(db: AppDb, snapshotId: number) {
  return {
    accounts: db
      .select()
      .from(accountBalance)
      .where(eq(accountBalance.snapshotId, snapshotId))
      .orderBy(asc(accountBalance.accountId))
      .all(),
    debts: db
      .select()
      .from(debtBalance)
      .where(eq(debtBalance.snapshotId, snapshotId))
      .orderBy(asc(debtBalance.debtId))
      .all(),
  };
}

export interface OpeningBalanceOptions {
  /** fecha del snapshot si hay que crearlo */
  date: string;
  /** TRM si hay que crear el snapshot, o para fijarla si el actual no tiene (0) */
  trmCents?: number;
  /** true después del onboarding: deja constancia en `edited_at` */
  audit: boolean;
}

/**
 * Devuelve el snapshot actual o crea el primero. Si el actual no tiene TRM (0) y llega una,
 * la fija: pasa cuando la primera cuenta en USD se registra después de otras en COP.
 */
function currentOrCreate(db: AppDb, opts: OpeningBalanceOptions): SnapshotRow {
  const latest = getLatestSnapshot(db);
  if (!latest) {
    return db
      .insert(snapshot)
      .values({ date: opts.date, trmCents: opts.trmCents ?? 0 })
      .returning()
      .get();
  }
  if (latest.trmCents === 0 && opts.trmCents) {
    db.update(snapshot).set({ trmCents: opts.trmCents }).where(eq(snapshot.id, latest.id)).run();
    return { ...latest, trmCents: opts.trmCents };
  }
  return latest;
}

function markEdited(db: AppDb, snapshotId: number, audit: boolean) {
  if (audit) db.update(snapshot).set({ editedAt: nowIso() }).where(eq(snapshot.id, snapshotId)).run();
}

/** Saldo inicial de una cuenta: se guarda en el snapshot actual (o crea el primero). */
export function setOpeningAccountBalance(
  db: AppDb,
  accountId: number,
  balance: number,
  opts: OpeningBalanceOptions,
): SnapshotRow {
  return db.transaction((tx) => {
    const snap = currentOrCreate(tx, opts);
    tx.insert(accountBalance)
      .values({ snapshotId: snap.id, accountId, balance })
      .onConflictDoUpdate({
        target: [accountBalance.snapshotId, accountBalance.accountId],
        set: { balance },
      })
      .run();
    markEdited(tx, snap.id, opts.audit);
    return snap;
  });
}

/** Saldo inicial de una deuda: se guarda en el snapshot actual (o crea el primero). */
export function setOpeningDebtBalance(
  db: AppDb,
  debtId: number,
  balance: number,
  opts: OpeningBalanceOptions,
): SnapshotRow {
  return db.transaction((tx) => {
    const snap = currentOrCreate(tx, opts);
    tx.insert(debtBalance)
      .values({ snapshotId: snap.id, debtId, balance })
      .onConflictDoUpdate({ target: [debtBalance.snapshotId, debtBalance.debtId], set: { balance } })
      .run();
    markEdited(tx, snap.id, opts.audit);
    return snap;
  });
}

/** Saldo de cada cuenta en el snapshot actual. */
export function latestAccountBalances(db: AppDb): Map<number, number> {
  const latest = getLatestSnapshot(db);
  if (!latest) return new Map();
  return new Map(getSnapshotBalances(db, latest.id).accounts.map((b) => [b.accountId, b.balance]));
}

/** Saldo de cada deuda en el snapshot actual. */
export function latestDebtBalances(db: AppDb): Map<number, number> {
  const latest = getLatestSnapshot(db);
  if (!latest) return new Map();
  return new Map(getSnapshotBalances(db, latest.id).debts.map((b) => [b.debtId, b.balance]));
}

export function getSnapshot(db: AppDb, id: number): SnapshotRow | undefined {
  return db.select().from(snapshot).where(eq(snapshot.id, id)).get();
}

export interface NewSnapshotInput {
  date: string;
  trmCents: number;
  accounts: { accountId: number; balance: number; contribution?: number | null }[];
  debts: { debtId: number; balance: number }[];
  /** gastos fijos que faltan por pagar, con su valor del mes en COP */
  pendingObligations?: { obligationId: number; amount: number }[];
}

/** Crea un snapshot completo con sus saldos (cierre de mes) en una transacción. */
export function insertSnapshot(db: AppDb, input: NewSnapshotInput): SnapshotRow {
  return db.transaction((tx) => {
    const snap = tx.insert(snapshot).values({ date: input.date, trmCents: input.trmCents }).returning().get();
    if (input.accounts.length) {
      tx.insert(accountBalance)
        .values(
          input.accounts.map((b) => ({
            snapshotId: snap.id,
            accountId: b.accountId,
            balance: b.balance,
            contribution: b.contribution ?? null,
          })),
        )
        .run();
    }
    if (input.debts.length) {
      tx.insert(debtBalance)
        .values(input.debts.map((b) => ({ snapshotId: snap.id, debtId: b.debtId, balance: b.balance })))
        .run();
    }
    if (input.pendingObligations?.length) {
      tx.insert(snapshotPendingObligation)
        .values(input.pendingObligations.map((p) => ({ snapshotId: snap.id, ...p })))
        .run();
    }
    return snap;
  });
}
