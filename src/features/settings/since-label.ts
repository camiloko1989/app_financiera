/** Fecha relativa para "Último backup": "Hoy", "Ayer", "Hace 3 días" o "Nunca". */
export function sinceLabel(iso: string | null, now = new Date()): string {
  if (!iso) return 'Nunca';
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  return `Hace ${days} días`;
}
