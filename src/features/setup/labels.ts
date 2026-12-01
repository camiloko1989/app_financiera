// Textos de las enumeraciones del esquema para la UI.
import { formatPercent } from '@/domain/money';
import type { DebtKind, Frequency, Liquidity, RateUnit } from '@/domain/types';

export const CURRENCY_OPTIONS = [
  { value: 'COP', label: 'COP' },
  { value: 'USD', label: 'USD' },
] as const;

export const INCOME_PROFILE_OPTIONS = [
  { value: 'empleado', label: 'Empleado' },
  { value: 'contratista', label: 'Contratista' },
  { value: 'independiente', label: 'Independiente' },
] as const;

export const INCOME_KIND_OPTIONS = [
  { value: 'fijo', label: 'Fijo' },
  { value: 'variable', label: 'Variable' },
] as const;

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  mensual: 'Mensual',
  quincenal: 'Quincenal',
  bimestral: 'Bimestral',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const FREQUENCY_OPTIONS = (Object.keys(FREQUENCY_LABEL) as Frequency[]).map((value) => ({
  value,
  label: FREQUENCY_LABEL[value],
}));

export const LIQUIDITY_LABEL: Record<Liquidity, string> = {
  inmediata: 'Inmediata',
  con_fecha: 'Con fecha (CDT)',
  volatil: 'Volátil (acciones, cripto)',
};

export const LIQUIDITY_OPTIONS = [
  { value: 'inmediata', label: 'Inmediata' },
  { value: 'con_fecha', label: 'Con fecha' },
  { value: 'volatil', label: 'Volátil' },
] as const;

export const LIQUIDITY_HINT: Record<Liquidity, string> = {
  inmediata: 'Disponible hoy: Nequi, cuentas de ahorro, Wise, efectivo.',
  con_fecha: 'Tiene fecha de vencimiento, como un CDT.',
  volatil: 'Su valor sube y baja: Trii, acciones, cripto.',
};

export const DEBT_KIND_LABEL: Record<DebtKind, string> = {
  tarjeta_credito: 'Tarjeta de crédito',
  hipoteca: 'Hipoteca',
  credito_consumo: 'Crédito de consumo',
  informal: 'Informal (familia o amigos)',
};

export const DEBT_KIND_OPTIONS = [
  { value: 'tarjeta_credito', label: 'Tarjeta' },
  { value: 'hipoteca', label: 'Hipoteca' },
  { value: 'credito_consumo', label: 'Crédito' },
  { value: 'informal', label: 'Informal' },
] as const;

export const DEBT_DIRECTION_OPTIONS = [
  { value: 'debo', label: 'Yo debo' },
  { value: 'me_deben', label: 'Me deben' },
] as const;

export const RATE_UNIT_OPTIONS = [
  { value: 'EM', label: '% mensual (EM)' },
  { value: 'EA', label: '% anual (EA)' },
] as const;

/** "2,1% mensual" / "28,32% anual" */
export function rateLabel(rateBps: number | null, unit: RateUnit | null): string | undefined {
  if (rateBps == null) return undefined;
  const pct = formatPercent(rateBps / 10_000, 2).replace(/(,\d*?)0+%$/, '$1%').replace(',%', '%');
  return `${pct} ${unit === 'EA' ? 'anual' : 'mensual'}`;
}
