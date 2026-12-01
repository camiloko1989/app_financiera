// Arma el FinancialContext del dominio a partir de la base (docs/arquitectura.md §4.2).
import {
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
    })),
  };
}
