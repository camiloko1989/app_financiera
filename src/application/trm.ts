// refreshTrm (docs/arquitectura.md §4.2): TRM del día con caché de 24 h y respaldo.
import { getLatestSnapshot, getSetting, updateSetting, type AppDb } from '@/data/repositories';
import { fetchTrm, type TrmFetcher } from '@/services/trm-client';

export const TRM_CACHE_MS = 24 * 60 * 60 * 1000;

export type TrmSource = 'api' | 'cache' | 'snapshot' | 'none';

export interface TrmResult {
  /** centavos de peso por USD; 0 si no hay ninguna */
  cents: number;
  /** fecha de vigencia, si se conoce */
  date?: string;
  source: TrmSource;
  /** true si la API falló y se usa un valor viejo: la UI muestra "TRM sin actualizar" */
  stale: boolean;
}

/** Último valor conocido sin ir a la red: caché o TRM del último snapshot. */
function fallback(db: AppDb): TrmResult {
  const cache = getSetting(db, 'trmCache');
  if (cache) return { cents: cache.cents, date: cache.date, source: 'cache', stale: true };
  const latest = getLatestSnapshot(db);
  if (latest && latest.trmCents > 0) {
    return { cents: latest.trmCents, date: latest.date, source: 'snapshot', stale: true };
  }
  return { cents: 0, source: 'none', stale: true };
}

export async function refreshTrm(
  db: AppDb,
  opts: { fetcher?: TrmFetcher; now?: Date; force?: boolean } = {},
): Promise<TrmResult> {
  const now = opts.now ?? new Date();
  const cache = getSetting(db, 'trmCache');
  if (!opts.force && cache && now.getTime() - Date.parse(cache.fetchedAt) < TRM_CACHE_MS) {
    return { cents: cache.cents, date: cache.date, source: 'cache', stale: false };
  }
  try {
    const quote = await (opts.fetcher ?? fetchTrm)();
    updateSetting(db, 'trmCache', { ...quote, fetchedAt: now.toISOString() });
    return { ...quote, source: 'api', stale: false };
  } catch {
    return fallback(db);
  }
}
