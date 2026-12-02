// Programa el recordatorio del cierre (RF-5.1) a partir del último snapshot y los ajustes.
import { getLatestSnapshot, getSettings, type AppDb } from '@/data/repositories';
import { reminderDates } from '@/domain/month-close';
import { scheduleMonthCloseReminders } from '@/services/notifications';

import { todayIso } from './context';

/** Cuántos recordatorios se dejan programados por adelantado (el día y dos reintentos). */
export const REMINDERS_AHEAD = 3;

export interface ReminderPlan {
  dates: string[];
}

export function planMonthCloseReminders(db: AppDb, today = todayIso()): ReminderPlan {
  const s = getSettings(db);
  const latest = getLatestSnapshot(db);
  if (!s.onboardingCompleted || !latest) return { dates: [] };
  return { dates: reminderDates(latest.date, s.monthCloseDay, s.monthCloseRetryDays, today, REMINDERS_AHEAD) };
}

/** Recalcula y reprograma. Se llama al abrir la app, al cerrar un mes y al cambiar el día o el reintento. */
export async function syncMonthCloseReminders(db: AppDb): Promise<number> {
  const { dates } = planMonthCloseReminders(db);
  return scheduleMonthCloseReminders(dates, 'Actualiza tus saldos: toma menos de 2 minutos.');
}
