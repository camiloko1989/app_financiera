// Cierre de mes (M5): borrador, guardado y resumen (docs/arquitectura.md §4.2 y §6.1).
import {
  getLatestSnapshot,
  getSnapshot,
  insertSnapshot,
  latestAccountBalances,
  latestDebtBalances,
  listAccounts,
  listAdviceForSnapshot,
  listBigExpenses,
  listDebts,
  listDismissedAdvice,
  listGoals,
  replaceActiveAdvice,
  type AdviceRow,
  type AppDb,
  type BigExpenseRow,
  type SnapshotRow,
} from '@/data/repositories';
import { bySeverityThenImpact, isInCooldown, runAdvice } from '@/domain/advice/engine';
import { ALL_RULES } from '@/domain/advice/rules';
import { primaryIncome } from '@/domain/advice/rules/helpers';
import { primaryMonthlyBudget } from '@/domain/household';
import { inferSpending, type InferredSpending } from '@/domain/spending';
import type { Currency, DebtDirection, DebtKind, FinancialContext, Liquidity } from '@/domain/types';

import { loadFinancialContext, todayIso } from './context';

export interface DraftAccount {
  id: number;
  name: string;
  currency: Currency;
  liquidity: Liquidity;
  /** saldo del último snapshot (0 si la cuenta no tenía) */
  previous: number;
  /** aporte sugerido para cuentas volátiles: Σ aportes mensuales de las metas que la usan */
  suggestedContribution?: number;
}

export interface DraftDebt {
  id: number;
  name: string;
  currency: Currency;
  kind: DebtKind;
  direction: DebtDirection;
  previous: number;
}

export interface MonthCloseDraft {
  previousSnapshot?: Pick<SnapshotRow, 'id' | 'date' | 'trmCents'>;
  accounts: DraftAccount[];
  debts: DraftDebt[];
  /** hay saldos en USD: hace falta la TRM */
  needsTrm: boolean;
  /** ya hay un snapshot con la fecha de hoy */
  closedToday: boolean;
}

/** Saldos del snapshot anterior para precargar el cierre (RF-5.2). La TRM la trae refreshTrm. */
export function getMonthCloseDraft(db: AppDb, today = todayIso()): MonthCloseDraft {
  const latest = getLatestSnapshot(db);
  const accBalances = latestAccountBalances(db);
  const debtBalances = latestDebtBalances(db);
  const goals = listGoals(db);

  const accounts = listAccounts(db).map((a): DraftAccount => {
    const suggested =
      a.liquidity === 'volatil'
        ? goals
            .filter((g) => g.accountIds.includes(a.id) && g.monthlyContribution)
            .reduce((s, g) => s + (g.monthlyContribution ?? 0), 0)
        : 0;
    return {
      id: a.id,
      name: a.name,
      currency: a.currency,
      liquidity: a.liquidity,
      previous: accBalances.get(a.id) ?? 0,
      suggestedContribution: suggested > 0 ? suggested : undefined,
    };
  });
  const debts = listDebts(db).map(
    (d): DraftDebt => ({
      id: d.id,
      name: d.name,
      currency: d.currency,
      kind: d.kind,
      direction: d.direction,
      previous: debtBalances.get(d.id) ?? 0,
    }),
  );

  return {
    previousSnapshot: latest ? { id: latest.id, date: latest.date, trmCents: latest.trmCents } : undefined,
    accounts,
    debts,
    needsTrm: accounts.some((a) => a.currency === 'USD') || debts.some((d) => d.currency === 'USD'),
    closedToday: latest?.date === today,
  };
}

export interface MonthCloseInput {
  /** centavos de peso por USD; obligatoria si hay saldos en USD */
  trmCents: number;
  /** saldos nuevos; una cuenta que no llega conserva el saldo anterior */
  accounts: { accountId: number; balance: number; contribution?: number | null }[];
  debts: { debtId: number; balance: number }[];
}

export class MonthCloseError extends Error {}

/** Ahorro planeado del periodo para C03: Σ aportes mensuales de las metas. */
export function plannedSavings(ctx: FinancialContext): number | undefined {
  const total = ctx.goals.reduce((s, g) => s + (g.monthlyContribution ?? 0), 0);
  return total > 0 ? total : undefined;
}

/** Contexto con los datos que solo conoce application (ahorro planeado). */
export function contextFor(db: AppDb, opts: { asOf?: string; upToSnapshotId?: number } = {}): FinancialContext {
  const base = loadFinancialContext(db, { asOf: opts.asOf });
  let snapshots = base.snapshots;
  if (opts.upToSnapshotId !== undefined) {
    const idx = snapshots.findIndex((s) => s.id === opts.upToSnapshotId);
    if (idx >= 0) snapshots = snapshots.slice(0, idx + 1);
  }
  const ctx = { ...base, snapshots };
  return { ...ctx, plannedSavings: plannedSavings(ctx) };
}

export interface MonthCloseResult {
  snapshot: SnapshotRow;
  advice: AdviceRow[];
}

/**
 * Guarda el snapshot y sus saldos → corre el motor de consejos → persiste los consejos,
 * todo en una transacción (RF-5.4). La notificación la reprograma la UI al ver el snapshot nuevo.
 */
export function completeMonthClose(db: AppDb, input: MonthCloseInput, today = todayIso()): MonthCloseResult {
  const draft = getMonthCloseDraft(db, today);
  if (draft.closedToday) throw new MonthCloseError('Ya hay un cierre con la fecha de hoy');
  if (draft.needsTrm && !(input.trmCents > 0)) throw new MonthCloseError('Falta la TRM para los saldos en dólares');

  const newAcc = new Map(input.accounts.map((b) => [b.accountId, b]));
  const newDebt = new Map(input.debts.map((b) => [b.debtId, b]));
  const accounts = draft.accounts.map((a) => {
    const b = newAcc.get(a.id);
    const balance = b?.balance ?? a.previous;
    const contribution = a.liquidity === 'volatil' ? (b?.contribution ?? null) : null;
    if (!Number.isInteger(balance) || balance < 0) throw new MonthCloseError(`El saldo de ${a.name} no es válido`);
    if (contribution !== null && (!Number.isInteger(contribution) || contribution < 0)) {
      throw new MonthCloseError(`El aporte de ${a.name} no es válido`);
    }
    return { accountId: a.id, balance, contribution };
  });
  const debts = draft.debts.map((d) => {
    const balance = newDebt.get(d.id)?.balance ?? d.previous;
    if (!Number.isInteger(balance) || balance < 0) throw new MonthCloseError(`El saldo de ${d.name} no es válido`);
    return { debtId: d.id, balance };
  });
  const trmCents = input.trmCents > 0 ? input.trmCents : (draft.previousSnapshot?.trmCents ?? 0);

  return db.transaction((tx) => {
    const snapshot = insertSnapshot(tx, { date: today, trmCents, accounts, debts });
    const ctx = contextFor(tx, { asOf: today });
    const history = listDismissedAdvice(tx);
    // Se guardan todos los que pasan el enfriamiento; Inicio muestra hasta maxVisibleAdvice.
    const fresh = runAdvice(ctx, ALL_RULES, history)
      .triggered.filter((a) => !isInCooldown(a, history, today, ctx.settings.adviceCooldownDays))
      .sort(bySeverityThenImpact);
    const advice = replaceActiveAdvice(tx, snapshot.id, fresh);
    return { snapshot, advice };
  });
}

export interface MonthCloseSummary {
  snapshot: SnapshotRow;
  previous?: SnapshotRow;
  /** null en el primer snapshot: no hay contra qué comparar */
  spending: InferredSpending | null;
  bigExpenses: BigExpenseRow[];
  /** Σ gastos grandes registrados */
  explained: number;
  /** desviación que queda sin explicar (≥ 0) */
  unexplained: number;
  advice: AdviceRow[];
}

/** Resumen de un cierre (pantallas.md §4.3), recalculado desde los snapshots. */
export function getMonthCloseSummary(db: AppDb, snapshotId: number): MonthCloseSummary | null {
  const snapshot = getSnapshot(db, snapshotId);
  if (!snapshot) return null;
  const ctx = contextFor(db, { asOf: snapshot.date, upToSnapshotId: snapshotId });
  const current = ctx.snapshots.at(-1);
  const prev = ctx.snapshots.at(-2);
  const spending =
    current && prev && ctx.members.length > 0
      ? inferSpending({
          previous: prev,
          current,
          accounts: ctx.accounts,
          debts: ctx.debts,
          periodIncome: Math.round(primaryIncome(ctx)),
          budgetedSpending: Math.round(primaryMonthlyBudget(ctx)),
        })
      : null;
  const bigExpenses = listBigExpenses(db, snapshotId);
  const explained = bigExpenses.reduce((s, e) => s + e.amount, 0);
  const deviation = spending?.deviation ?? 0;
  return {
    snapshot,
    previous: prev ? getSnapshot(db, prev.id) : undefined,
    spending,
    bigExpenses,
    explained,
    unexplained: Math.max(0, deviation - explained),
    advice: listAdviceForSnapshot(db, snapshotId),
  };
}
