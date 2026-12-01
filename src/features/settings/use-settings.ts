import { loadFinancialContext } from '@/application/context';
import { db } from '@/data/db';
import { getSettings, updateSetting, type AppSettings, type SettingKey } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { emergencyBaseMonthly } from '@/domain/metrics';

/** Ajustes actuales y un setter que guarda al instante (pantallas.md §4.7). */
export function useSettings() {
  const settings = useDbQuery(getSettings);
  const set = <K extends SettingKey>(key: K, value: AppSettings[K]) => updateSetting(db, key, value);
  return [settings, set] as const;
}

/**
 * Base mensual del fondo de emergencia con los datos guardados, o null si todavía
 * no hay gastos o no hay un primer snapshot.
 */
export function useEmergencyBase(): number | null {
  return useDbQuery((d) => {
    const ctx = loadFinancialContext(d, { snapshotLimit: 1 });
    if (ctx.snapshots.length === 0 || ctx.members.length === 0) return null;
    const base = emergencyBaseMonthly(ctx);
    return base > 0 ? base : null;
  });
}
