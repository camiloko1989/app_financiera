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
