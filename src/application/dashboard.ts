// Inicio (pantallas.md §4.1): métricas del último cierre y consejos activos.
import { getSetting, listActiveAdvice, type AdviceRow, type AppDb } from '@/data/repositories';
import { runAdvice } from '@/domain/advice/engine';
import { SEVERITY_RANK } from '@/domain/advice/rule';
import { ALL_RULES } from '@/domain/advice/rules';
import { primaryMember } from '@/domain/household';
import {
  availableLiquidity,
  cushionMonths,
  netWorthOf,
  previousSnapshot,
  usdHoldings,
} from '@/domain/metrics';
import { nextCloseDue } from '@/domain/month-close';
import { amountToCop } from '@/domain/money';

import { missingData } from './advice';
import { contextFor, todayIso } from './context';

export interface DashboardMetrics {
  /** fecha del último snapshot */
  lastCloseDate: string;
  /** cuándo toca el próximo cierre */
  nextCloseDate: string;
  netWorth: number;
  /** vs. el snapshot anterior; null si es el primero */
  netWorthDelta: number | null;
  available: number;
  /** null si no hay gastos registrados */
  cushionMonths: number | null;
  emergencyMinMonths: number;
  /** Σ deudas `debo` en COP */
  debts: number;
  /** null si no hay cuentas en USD */
  usd: { cents: number; trmCents: number } | null;
}

export interface Dashboard {
  memberName: string | null;
  /** null hasta el primer snapshot */
  metrics: DashboardMetrics | null;
  /** hasta `maxVisibleAdvice`, por severidad y luego impacto */
  advice: AdviceRow[];
  activeAdviceCount: number;
  /** datos que faltan para activar reglas (RF-1.3) */
  missing: { missing: string; ruleIds: string[] }[];
}

export function getDashboard(db: AppDb, today = todayIso()): Dashboard {
  const ctx = contextFor(db, { asOf: today });
  const memberName = ctx.members.length ? primaryMember(ctx).name : null;
  const active = listActiveAdvice(db).sort(
    (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.impactCop - a.impactCop,
  );
  const missing = ctx.members.length ? missingData(runAdvice(ctx, ALL_RULES).blocked) : [];
  const base = { memberName, advice: active.slice(0, ctx.settings.maxVisibleAdvice), activeAdviceCount: active.length, missing };

  const current = ctx.snapshots.at(-1);
  if (!current || !ctx.members.length) return { ...base, metrics: null };

  const prev = previousSnapshot(ctx);
  const netWorth = netWorthOf(current, ctx.accounts, ctx.debts).netWorth;
  const debtsById = new Map(ctx.debts.map((d) => [d.id, d]));
  const debts = current.debts.reduce((s, b) => {
    const d = debtsById.get(b.debtId);
    return d && d.direction === 'debo' ? s + amountToCop(b.balance, d.currency, current.trmCents) : s;
  }, 0);
  const hasUsd = ctx.accounts.some((a) => a.currency === 'USD' && current.accounts.some((b) => b.accountId === a.id));

  return {
    ...base,
    metrics: {
      lastCloseDate: current.date,
      nextCloseDate: nextCloseDue(current.date, getSetting(db, 'monthCloseDay')),
      netWorth,
      netWorthDelta: prev ? netWorth - netWorthOf(prev, ctx.accounts, ctx.debts).netWorth : null,
      available: availableLiquidity(ctx),
      cushionMonths: cushionMonths(ctx),
      emergencyMinMonths: ctx.settings.emergencyMinMonths,
      debts,
      usd: hasUsd ? { cents: usdHoldings(ctx), trmCents: current.trmCents } : null,
    },
  };
}
