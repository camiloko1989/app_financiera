import type { AdviceRow } from '@/data/repositories';
import type { Severity } from '@/domain/types';

export const SEVERITY_LABEL: Record<Severity, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' };

const TITLES: Record<string, string> = {
  C01: 'Fondo de emergencia',
  C02: 'Tarjeta de crédito',
  C03: 'Ahorro bajo el plan',
  C04: 'Carga de deuda',
  C05: 'Provisión cercana',
  C06: 'Plata quieta',
  C07: 'CDT por vencer',
  C08: 'Meta atrasada',
  C09: 'Deuda informal sin movimiento',
};

/** Dato del consejo que lo nombra mejor que el título genérico ("TC Rappi", "Viaje a Japón"). */
const NAME_KEY: Record<string, string> = { C02: 'card', C05: 'provision', C06: 'account', C08: 'goal', C09: 'debt' };

export function adviceTitle(advice: Pick<AdviceRow, 'ruleId' | 'dataJson'>): string {
  const key = NAME_KEY[advice.ruleId];
  if (key) {
    try {
      const name = (JSON.parse(advice.dataJson) as Record<string, unknown>)[key];
      if (typeof name === 'string' && name) return name;
    } catch {
      // datos corruptos: título genérico
    }
  }
  return TITLES[advice.ruleId] ?? 'Consejo';
}

/** Acción principal de cada regla (el link junto a "Descartar"). */
export function adviceAction(advice: Pick<AdviceRow, 'ruleId' | 'snapshotId'>): { label: string; href: string } | null {
  switch (advice.ruleId) {
    case 'C01':
    case 'C08':
      return { label: 'Ver meta', href: '/metas' };
    case 'C02':
    case 'C04':
    case 'C09':
      return { label: 'Ver deudas', href: '/datos/deudas' };
    case 'C03':
      return advice.snapshotId ? { label: 'Ver resumen', href: `/cierre/resumen?id=${advice.snapshotId}` } : null;
    case 'C05':
      return { label: 'Ver provisiones', href: '/datos/gastos' };
    case 'C06':
    case 'C07':
      return { label: 'Ver cuentas', href: '/datos/cuentas' };
    default:
      return null;
  }
}
