import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { syncMonthCloseReminders } from '@/application/reminders';
import { db } from '@/data/db';
import { getLatestSnapshot, getSettings, type AppDb } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { subscribeToReminderTaps } from '@/services/notifications';

/** Lo que cambia las fechas del recordatorio: si nada de esto cambia, no se reprograma. */
function reminderKey(d: AppDb): string {
  const s = getSettings(d);
  return [s.onboardingCompleted, s.monthCloseDay, s.monthCloseRetryDays, getLatestSnapshot(d)?.id ?? 0].join('|');
}

/**
 * Mantiene programado el recordatorio del cierre (RF-5.1): al abrir la app, al hacer un cierre
 * y al cambiar el día o el reintento. Tocar la notificación abre /cierre.
 */
export function useMonthCloseReminders(enabled: boolean) {
  const router = useRouter();
  const key = useDbQuery(reminderKey);

  useEffect(() => {
    syncMonthCloseReminders(db).catch((e) => console.warn('No se pudo programar el recordatorio', e));
  }, [key]);

  const open = useCallback((url: string) => router.push(url as '/cierre'), [router]);
  useEffect(() => (enabled ? subscribeToReminderTaps(open) : undefined), [enabled, open]);
}
