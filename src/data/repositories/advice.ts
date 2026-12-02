// Consejos generados por el motor (M7) y su estado.
import { and, desc, eq, inArray } from 'drizzle-orm';

import { SEVERITY_RANK, type AdviceResult } from '@/domain/advice/rule';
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
 * Deja como activos exactamente los consejos de `results` (RF M7):
 * - el que ya estaba activo con la misma clave se actualiza (conserva su estado, salvo que
 *   suba de severidad: entonces vuelve a `nuevo`);
 * - el que no estaba se crea como `nuevo`;
 * - el activo que ya no se dispara queda `resuelto`.
 * Todos quedan asociados a `snapshotId`. Devuelve las filas en el orden de `results`.
 */
export function syncActiveAdvice(db: AppDb, snapshotId: number, results: AdviceResult[]): AdviceRow[] {
  return db.transaction((tx) => {
    const active = new Map(
      tx
        .select()
        .from(advice)
        .where(inArray(advice.status, [...ACTIVE]))
        .all()
        .map((a) => [a.key || a.ruleId, a]),
    );
    const rows: AdviceRow[] = [];
    for (const r of results) {
      const values = {
        ruleId: r.ruleId,
        key: r.key,
        snapshotId,
        severity: r.severity,
        impactCop: Math.round(r.impactCop),
        dataJson: JSON.stringify(r.data),
        message: r.fallbackMessage,
      };
      const prev = active.get(r.key);
      if (prev) {
        active.delete(r.key);
        const escalated = SEVERITY_RANK[r.severity] > SEVERITY_RANK[prev.severity];
        // con otros números la redacción del LLM ya no sirve
        const changed = prev.dataJson !== values.dataJson || prev.message !== values.message;
        rows.push(
          tx
            .update(advice)
            .set({ ...values, status: escalated ? 'nuevo' : prev.status, ...(changed ? { llmMessage: null } : {}) })
            .where(eq(advice.id, prev.id))
            .returning()
            .get(),
        );
      } else {
        rows.push(tx.insert(advice).values(values).returning().get());
      }
    }
    const gone = [...active.values()].map((a) => a.id);
    if (gone.length) tx.update(advice).set({ status: 'resuelto' }).where(inArray(advice.id, gone)).run();
    return rows;
  });
}

export function dismissAdvice(db: AppDb, id: number, now = new Date()): void {
  db.update(advice)
    .set({ status: 'descartado', dismissedAt: now.toISOString() })
    .where(and(eq(advice.id, id), inArray(advice.status, [...ACTIVE])))
    .run();
}

/**
 * Guarda la redacción natural del LLM de un consejo, solo si sus datos siguen siendo los que
 * se enviaron (`dataJson`). Devuelve true si la guardó.
 */
export function setAdviceLlmMessage(db: AppDb, id: number, text: string, dataJson: string): boolean {
  const updated = db
    .update(advice)
    .set({ llmMessage: text })
    .where(and(eq(advice.id, id), eq(advice.dataJson, dataJson)))
    .returning({ id: advice.id })
    .all();
  return updated.length > 0;
}

/** Texto que se muestra: la redacción del LLM si existe, si no el mensaje modelo. */
export const adviceText = (a: Pick<AdviceRow, 'message' | 'llmMessage'>): string => a.llmMessage ?? a.message;
