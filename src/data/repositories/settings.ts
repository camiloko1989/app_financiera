// Parámetros configurables (diseño funcional §5.0). Cada uno se guarda como una fila
// key → JSON; lo que no está guardado toma el valor por defecto.
import { eq } from 'drizzle-orm';

import { DEFAULT_SETTINGS, type Settings } from '@/domain/types';

import { setting } from '../schema';
import type { AppDb } from './types';

export interface AppSettings extends Settings {
  /** día del mes del cierre (1–28) */
  monthCloseDay: number;
  /** días para volver a recordar el cierre (1–7) */
  monthCloseRetryDays: number;
  /** el asistente inicial ya terminó */
  onboardingCompleted: boolean;
  /** última TRM traída de la API (caché de 24 h) */
  trmCache: TrmCache | null;
  /** última vez que corrió el motor de consejos (ISO 'YYYY-MM-DD'); corre al cerrar y cada semana */
  adviceRunAt: string | null;
  /** URL del proxy del LLM (Cloudflare Worker); el token va en Secure Store */
  llmProxyUrl: string | null;
  /** usar la redacción natural del LLM cuando hay proxy configurado */
  llmEnabled: boolean;
  /** pedir huella o PIN del dispositivo al abrir la app (fase 8) */
  lockEnabled: boolean;
  /** fecha y hora (ISO) del último backup exportado */
  lastBackupAt: string | null;
}

export interface TrmCache {
  /** centavos de peso por USD */
  cents: number;
  /** fecha de vigencia de la TRM (ISO) */
  date: string;
  /** cuándo se trajo (ISO con hora) */
  fetchedAt: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  ...DEFAULT_SETTINGS,
  // opcional, pero tiene que existir como clave para que getSettings la lea
  splitManual: undefined,
  monthCloseDay: 8,
  monthCloseRetryDays: 2,
  onboardingCompleted: false,
  trmCache: null,
  adviceRunAt: null,
  llmProxyUrl: null,
  llmEnabled: true,
  lockEnabled: false,
  lastBackupAt: null,
};

export type SettingKey = keyof AppSettings;

export function getSettings(db: AppDb): AppSettings {
  const result: AppSettings = { ...DEFAULT_APP_SETTINGS };
  const writable = result as unknown as Record<string, unknown>;
  for (const row of db.select().from(setting).all()) {
    if (!(row.key in DEFAULT_APP_SETTINGS)) continue; // claves viejas o desconocidas
    try {
      writable[row.key] = JSON.parse(row.valueJson);
    } catch {
      // un valor corrupto no debe tumbar la app: se queda el default
    }
  }
  return result;
}

export function getSetting<K extends SettingKey>(db: AppDb, key: K): AppSettings[K] {
  const row = db.select().from(setting).where(eq(setting.key, key)).get();
  if (!row) return DEFAULT_APP_SETTINGS[key];
  try {
    return JSON.parse(row.valueJson) as AppSettings[K];
  } catch {
    return DEFAULT_APP_SETTINGS[key];
  }
}

export function updateSetting<K extends SettingKey>(db: AppDb, key: K, value: AppSettings[K]): void {
  const valueJson = JSON.stringify(value ?? null);
  db.insert(setting)
    .values({ key, valueJson })
    .onConflictDoUpdate({ target: setting.key, set: { valueJson } })
    .run();
}
