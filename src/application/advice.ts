// Motor de consejos fuera del cierre (M7): "una vez por semana para lo que depende de fechas".
import {
  getLatestSnapshot,
  getSetting,
  listDismissedAdvice,
  syncActiveAdvice,
  updateSetting,
  type AdviceRow,
  type AppDb,
} from '@/data/repositories';
import { bySeverityThenImpact, isInCooldown, runAdvice, type BlockedRule } from '@/domain/advice/engine';
import { ALL_RULES } from '@/domain/advice/rules';
import { daysBetween } from '@/domain/dates';
import type { FinancialContext } from '@/domain/types';

import { contextFor, todayIso } from './context';

/** días entre corridas del motor cuando no hay cierre */
export const ADVICE_REFRESH_DAYS = 7;

/** Consejos que se disparan hoy y pasan el enfriamiento, ordenados (severidad, impacto). */
export function freshAdvice(db: AppDb, ctx: FinancialContext) {
  const history = listDismissedAdvice(db);
  const run = runAdvice(ctx, ALL_RULES, history);
  const fresh = run.triggered
    .filter((a) => !isInCooldown(a, history, ctx.asOf, ctx.settings.adviceCooldownDays))
    .sort(bySeverityThenImpact);
  return { fresh, blocked: run.blocked };
}

/**
 * Vuelve a correr el motor con la fecha de hoy si pasó una semana desde la última corrida
 * (o si `force`). Así C05 y C07, que dependen de fechas, aparecen sin esperar al cierre.
 * Devuelve los consejos activos si corrió, o null si no hacía falta.
 */
export function refreshAdvice(db: AppDb, opts: { today?: string; force?: boolean } = {}): AdviceRow[] | null {
  const today = opts.today ?? todayIso();
  if (!getSetting(db, 'onboardingCompleted')) return null;
  const latest = getLatestSnapshot(db);
  if (!latest) return null;
  const lastRun = getSetting(db, 'adviceRunAt');
  if (!opts.force && lastRun && daysBetween(lastRun, today) < ADVICE_REFRESH_DAYS) return null;
  return db.transaction((tx) => {
    const { fresh } = freshAdvice(tx, contextFor(tx, { asOf: today }));
    const rows = syncActiveAdvice(tx, latest.id, fresh);
    updateSetting(tx, 'adviceRunAt', today);
    return rows;
  });
}

/** Reglas sin datos, agrupadas por dato faltante: "Completa {dato} para activar este análisis" (RF-1.3). */
export function missingData(blocked: BlockedRule[]): { missing: string; ruleIds: string[] }[] {
  const byMissing = new Map<string, string[]>();
  for (const b of blocked) {
    for (const m of b.missing) byMissing.set(m, [...(byMissing.get(m) ?? []), b.ruleId]);
  }
  return [...byMissing].map(([missing, ruleIds]) => ({ missing, ruleIds }));
}
