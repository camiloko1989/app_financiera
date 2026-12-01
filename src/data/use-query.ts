import { addDatabaseChangeListener } from 'expo-sqlite';
import { useMemo, useSyncExternalStore } from 'react';

import { db } from './db';
import type { AppDb } from './repositories';

// Versión global de la base: sube con cada escritura (la base se abre con enableChangeListener).
let version = 0;
const listeners = new Set<() => void>();
let subscription: { remove: () => void } | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  subscription ??= addDatabaseChangeListener(() => {
    version += 1;
    listeners.forEach((l) => l());
  });
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = null;
    }
  };
}

const getVersion = () => version;

/**
 * Lee de la base con un repositorio y vuelve a leer cuando cambian los datos.
 * Las consultas son síncronas y pequeñas (un hogar), así que corren en el render.
 */
export function useDbQuery<T>(query: (db: AppDb) => T): T {
  const v = useSyncExternalStore(subscribe, getVersion);
  // `v` va en las dependencias a propósito: es la señal de que hay datos nuevos.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => query(db), [query, v]);
}
