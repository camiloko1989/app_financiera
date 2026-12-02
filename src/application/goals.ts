// Metas (M6, pantallas.md §4.5): avance, proyección y estado en orden de prioridad.
import { listGoals, setGoalOrder, type AppDb } from '@/data/repositories';
import { goalProgress, goalsByPriority, type GoalProgress } from '@/domain/goals';
import { cushionMonths } from '@/domain/metrics';

import { contextFor, todayIso } from './context';

export interface GoalsView {
  goals: GoalProgress[];
  /** para la tarjeta del fondo de emergencia ("1,5 de 4 meses") */
  cushion: { months: number | null; minMonths: number } | null;
}

export function getGoals(db: AppDb, today = todayIso()): GoalsView {
  const ctx = contextFor(db, { asOf: today });
  const goals = goalsByPriority(ctx).map((g) => goalProgress(ctx, g));
  const cushion =
    ctx.snapshots.length && ctx.members.length
      ? { months: cushionMonths(ctx), minMonths: ctx.settings.emergencyMinMonths }
      : null;
  return { goals, cushion };
}

/** Sube (−1) o baja (+1) una meta un puesto en la prioridad. */
export function moveGoal(db: AppDb, id: number, direction: -1 | 1): void {
  const ids = listGoals(db).map((g) => g.id);
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  setGoalOrder(db, ids);
}
