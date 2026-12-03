// Hogar (M4, pantallas.md §4.6): reparto proporcional, balance y gastos compartidos por pagador.
import { householdSplit, monthlyCop, primaryMember, type MemberSplit } from '@/domain/household';
import type { Settings } from '@/domain/types';
import type { AppDb } from '@/data/repositories';

import { contextFor, todayIso } from './context';

export interface SharedExpenseLine {
  obligationId: number;
  concept: string;
  /** valor mensual en COP */
  monthly: number;
}

export interface PayerGroup {
  memberId: number;
  name: string;
  total: number;
  /** de mayor a menor */
  expenses: SharedExpenseLine[];
}

/** Quién le debe a quién este mes (RF-4.3). */
export type HouseholdBalance =
  | { kind: 'paz_y_salvo' }
  | { kind: 'deuda'; debtorId: number; debtorName: string; creditorId: number; creditorName: string; amount: number };

export interface MemberSplitView extends MemberSplit {
  /** cuántos ingresos suma (para "incluye 2 ingresos") */
  incomeCount: number;
}

export interface HouseholdView {
  /** primer día del mes que se muestra (ISO) */
  month: string;
  mode: Settings['splitMode'];
  primaryMemberId: number;
  totalShared: number;
  members: MemberSplitView[];
  /** null con un solo miembro */
  balance: HouseholdBalance | null;
  /** el balance favorece al miembro principal (o están a paz y salvo) */
  balanceFavorsPrimary: boolean;
  byPayer: PayerGroup[];
  /** el reparto manual no suma 100% (p. ej. se agregó un miembro después) */
  manualIncomplete: boolean;
}

/**
 * Balance del hogar. Con dos miembros es "A le debe X a B"; con más, el miembro que más debe
 * frente al que más le deben (los demás se ven en la tabla Pagó / Le toca).
 */
export function householdBalance(members: MemberSplit[]): HouseholdBalance | null {
  if (members.length < 2) return null;
  const debtor = members.reduce((a, b) => (b.balance < a.balance ? b : a));
  const creditor = members.reduce((a, b) => (b.balance > a.balance ? b : a));
  const amount = Math.min(-debtor.balance, creditor.balance);
  if (amount <= 0 || debtor.memberId === creditor.memberId) return { kind: 'paz_y_salvo' };
  return {
    kind: 'deuda',
    debtorId: debtor.memberId,
    debtorName: debtor.name,
    creditorId: creditor.memberId,
    creditorName: creditor.name,
    amount,
  };
}

/** null mientras no haya miembros ni un snapshot (la TRM sale del último). */
export function getHouseholdSplit(db: AppDb, today = todayIso()): HouseholdView | null {
  const ctx = contextFor(db, { asOf: today });
  const trm = ctx.snapshots.at(-1)?.trmCents;
  if (!ctx.members.length || trm === undefined) return null;

  const split = householdSplit(ctx);
  const primary = primaryMember(ctx);
  const balance = householdBalance(split.members);

  const byPayer = ctx.members
    .map((m): PayerGroup => {
      const expenses = ctx.obligations
        .filter((o) => o.shared && o.payerMemberId === m.id)
        .map((o) => ({ obligationId: o.id, concept: o.concept, monthly: Math.round(monthlyCop(o.amount, o.frequency, trm)) }))
        .sort((a, b) => b.monthly - a.monthly);
      return { memberId: m.id, name: m.name, total: expenses.reduce((s, e) => s + e.monthly, 0), expenses };
    })
    .filter((g) => g.expenses.length > 0);

  const manual = ctx.settings.splitMode === 'manual' ? ctx.settings.splitManual : undefined;
  const manualIncomplete =
    !!manual && ctx.members.reduce((s, m) => s + (manual[m.id] ?? 0), 0) !== 100;

  return {
    month: `${today.slice(0, 7)}-01`,
    mode: ctx.settings.splitMode,
    primaryMemberId: primary.id,
    totalShared: split.totalShared,
    members: split.members.map((m) => ({
      ...m,
      incomeCount: ctx.incomes.filter((i) => i.memberId === m.memberId).length,
    })),
    balance,
    balanceFavorsPrimary: !balance || balance.kind === 'paz_y_salvo' || balance.debtorId !== primary.id,
    byPayer,
    manualIncomplete,
  };
}
