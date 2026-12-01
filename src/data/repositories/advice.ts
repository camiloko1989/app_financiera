// Consejos generados por el motor (M7) y su estado.
import { and, desc, eq, inArray } from 'drizzle-orm';

import type { AdviceResult } from '@/domain/advice/rule';
import type { DismissedAdvice } from '@/domain/advice/engine';

import { advice } from '../schema';
import type { AppDb, Row } from './types';

export type AdviceRow = Row<typeof advice>;

const ACTIVE = ['nuevo', 'visto'] as const;

/** Consejos activos (nuevos o vistos), del más reciente al más viejo. */
export function listActiveAdvice(db: AppDb): AdviceRow[] {
  return db
    .select()
    .from(advice)
    .where(inArray(advice.status, [...ACTIVE]))
    .orderBy(desc(advice.createdAt), desc(advice.id))
    .all();
}

export function listAdviceForSnapshot(db: AppDb, snapshotId: number): AdviceRow[] {
  return db.select().from(advice).where(eq(advice.snapshotId, snapshotId)).orderBy(advice.id).all();
}

/** Historial de descartados para el enfriamiento (fecha ISO 'YYYY-MM-DD'). */
export function listDismissedAdvice(db: AppDb): DismissedAdvice[] {
  return db
    .select()
    .from(advice)
    .where(eq(advice.status, 'descartado'))
    .all()
    .filter((a) => a.dismissedAt)
    .map((a) => ({ key: a.key || a.ruleId, severity: a.severity, dismissedAt: a.dismissedAt!.slice(0, 10) }));
}

/**
 * Reemplaza los consejos activos por los de un cierre nuevo: los anteriores quedan
 * `resuelto` (si el problema sigue, el cierre nuevo lo vuelve a generar).
 */
export function replaceActiveAdvice(db: AppDb, snapshotId: number, results: AdviceResult[]): AdviceRow[] {
  return db.transaction((tx) => {
    tx.update(advice)
      .set({ status: 'resuelto' })
      .where(inArray(advice.status, [...ACTIVE]))
      .run();
    if (results.length === 0) return [];
    return tx
      .insert(advice)
      .values(
        results.map((r) => ({
          ruleId: r.ruleId,
          key: r.key,
          snapshotId,
          severity: r.severity,
          impactCop: Math.round(r.impactCop),
          dataJson: JSON.stringify(r.data),
          message: r.fallbackMessage,
        })),
      )
      .returning()
      .all();
  });
}

export function dismissAdvice(db: AppDb, id: number, now = new Date()): void {
  db.update(advice)
    .set({ status: 'descartado', dismissedAt: now.toISOString() })
    .where(and(eq(advice.id, id), inArray(advice.status, [...ACTIVE])))
    .run();
}
