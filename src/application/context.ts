// Arma el FinancialContext del dominio a partir de la base (docs/arquitectura.md §4.2).
import {
  getSetting,
  getSettings,
  listAccounts,
  listDebts,
  listGoals,
  listIncomes,
  listMembers,
  listObligations,
  listProrated,
  listProvisions,
  listSnapshotsWithBalances,
  type AppDb,
} from '@/data/repositories';
import { goalContributionHistory } from '@/domain/goals';
import { isCloseDue } from '@/domain/month-close';
import type { FinancialContext } from '@/domain/types';

const opt = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

/** Fecha local de hoy en ISO 'YYYY-MM-DD'. */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function loadFinancialContext(
  db: AppDb,
  opts: { asOf?: string; snapshotLimit?: number } = {},
): FinancialContext {
  const settings = getSettings(db);
  return {
    asOf: opts.asOf ?? todayIso(),
    settings,
    members: listMembers(db).map((m) => ({ id: m.id, name: m.name, isPrimary: m.isPrimary })),
    incomes: listIncomes(db).map((i) => ({
      memberId: i.memberId,
      amount: { amount: i.amount, currency: i.currency },
      frequency: i.frequency,
    })),
    // Las archivadas siguen en el contexto para valorar los snapshots viejos.
    accounts: listAccounts(db, { includeArchived: true }).map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      liquidity: a.liquidity,
      ownerMemberId: a.ownerMemberId,
      isInvestment: a.isInvestment,
      maturityDate: opt(a.maturityDate),
      countsAsLiquidity: a.countsAsLiquidity,
    })),
    debts: listDebts(db, { includeArchived: true }).map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      direction: d.direction,
      currency: d.currency,
      rateBps: opt(d.rateBps),
      rateUnit: opt(d.rateUnit),
      installment: opt(d.installment),
      ownerMemberId: d.ownerMemberId,
    })),
    obligations: listObligations(db).map((o) => ({
      id: o.id,
      concept: o.concept,
      amount: { amount: o.amount, currency: o.currency },
      frequency: o.frequency,
      payerMemberId: o.payerMemberId,
      shared: o.shared,
    })),
    proratedExpenses: listProrated(db).map((p) => ({
      id: p.id,
      concept: p.concept,
      cost: p.cost,
      durationMonths: p.durationMonths,
      ownerMemberId: p.ownerMemberId,
      startDate: opt(p.startDate),
    })),
    provisions: listProvisions(db).map((p) => ({
      id: p.id,
      concept: p.concept,
      annualAmount: p.annualAmount,
      dueDate: p.dueDate,
      savedAmount: p.savedAmount,
    })),
    goals: listGoals(db).map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind,
      priority: g.priority,
      targetAmount: opt(g.targetAmount),
      targetDate: opt(g.targetDate),
      monthlyContribution: opt(g.monthlyContribution),
      manualProgress: opt(g.manualProgress),
      accountIds: g.accountIds,
      isEmergencyFund: g.isEmergencyFund,
    })),
    snapshots: listSnapshotsWithBalances(db, opts.snapshotLimit).map((s) => ({
      id: s.id,
      date: s.date,
      trmCents: s.trmCents,
      accounts: s.accounts.map((b) => ({
        accountId: b.accountId,
        balance: b.balance,
        contribution: opt(b.contribution),
      })),
      debts: s.debts.map((b) => ({ debtId: b.debtId, balance: b.balance })),
      pendingObligations: s.pendingObligations,
    })),
  };
}

/** Ahorro planeado del periodo para C03: Σ aportes mensuales de las metas. */
export function plannedSavings(ctx: FinancialContext): number | undefined {
  const total = ctx.goals.reduce((s, g) => s + (g.monthlyContribution ?? 0), 0);
  return total > 0 ? total : undefined;
}

/**
 * Aportes de las metas recurrentes: el último cierre cuenta para el periodo actual hasta que
 * toca el siguiente; desde ese día el periodo empieza en cero (PENDIENTE).
 */
function withRecurringContributions(ctx: FinancialContext, closeDay: number): FinancialContext {
  const latest = ctx.snapshots.at(-1);
  if (!latest) return ctx;
  const periodClosed = !isCloseDue(latest.date, closeDay, ctx.asOf);
  return {
    ...ctx,
    goals: ctx.goals.map((g) => {
      if (g.kind !== 'aporte_recurrente') return g;
      const history = goalContributionHistory(ctx, g);
      return periodClosed && history.length
        ? { ...g, contributedThisPeriod: history.at(-1), contributionHistory: history.slice(0, -1) }
        : { ...g, contributedThisPeriod: 0, contributionHistory: history };
    }),
  };
}

/**
 * Contexto completo para los casos de uso: el de la base más lo que solo conoce application
 * (ahorro planeado, aportes de las metas recurrentes). `upToSnapshotId` corta el historial
 * para ver un cierre viejo.
 */
export function contextFor(db: AppDb, opts: { asOf?: string; upToSnapshotId?: number } = {}): FinancialContext {
  const base = loadFinancialContext(db, { asOf: opts.asOf });
  let snapshots = base.snapshots;
  if (opts.upToSnapshotId !== undefined) {
    const idx = snapshots.findIndex((s) => s.id === opts.upToSnapshotId);
    if (idx >= 0) snapshots = snapshots.slice(0, idx + 1);
  }
  const ctx = withRecurringContributions({ ...base, snapshots }, getSetting(db, 'monthCloseDay'));
  return { ...ctx, plannedSavings: plannedSavings(ctx) };
}
