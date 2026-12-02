// Reglas puras del cierre de mes (M5): cuándo toca y qué cambios piden confirmación.
import { addMonths, daysBetween } from './dates';

/**
 * Días mínimos entre un snapshot y el siguiente cierre. Un cierre hecho pocos días antes
 * del día configurado cuenta para ese mes: el 5 de dic con día 8 → el próximo es el 8 de ene.
 */
export const MIN_DAYS_BETWEEN_CLOSES = 7;

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Próxima fecha de cierre: el primer día `closeDay` después del último snapshot
 * que esté al menos a MIN_DAYS_BETWEEN_CLOSES días de él.
 */
export function nextCloseDue(lastSnapshotDate: string, closeDay: number): string {
  const day = Math.min(Math.max(Math.trunc(closeDay), 1), 28);
  let candidate = `${lastSnapshotDate.slice(0, 7)}-${pad(day)}`;
  while (daysBetween(lastSnapshotDate, candidate) < MIN_DAYS_BETWEEN_CLOSES) {
    candidate = addMonths(candidate, 1);
  }
  return candidate;
}

/** ¿Ya toca hacer el cierre? */
export function isCloseDue(lastSnapshotDate: string, closeDay: number, today: string): boolean {
  return daysBetween(nextCloseDue(lastSnapshotDate, closeDay), today) >= 0;
}

/**
 * Fechas de los recordatorios pendientes (RF-5.1): el día del cierre y, si no se hace,
 * cada `retryDays` días. Devuelve las `count` próximas que sean hoy o después.
 */
export function reminderDates(
  lastSnapshotDate: string,
  closeDay: number,
  retryDays: number,
  today: string,
  count = 3,
): string[] {
  const due = nextCloseDue(lastSnapshotDate, closeDay);
  const step = Math.max(1, Math.trunc(retryDays));
  const late = daysBetween(due, today);
  // primer reintento que no haya pasado
  let k = late > 0 ? Math.ceil(late / step) : 0;
  const result: string[] = [];
  while (result.length < count) {
    result.push(addDays(due, k * step));
    k += 1;
  }
  return result;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Umbral de cambio que pide confirmación en el cierre (pantallas.md §4.2). */
export const LARGE_CHANGE_RATIO = 0.5;

/** ¿El saldo cambió más de ±50% frente al anterior? Un saldo anterior en 0 no pide confirmar. */
export function isLargeChange(previous: number, next: number): boolean {
  if (previous === 0) return false;
  return Math.abs(next - previous) / Math.abs(previous) > LARGE_CHANGE_RATIO;
}

const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** '2026-12-08' → 'diciembre'. */
export function monthName(iso: string): string {
  return MONTH_NAMES[Number(iso.slice(5, 7)) - 1];
}
