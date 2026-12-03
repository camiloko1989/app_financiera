import type { Currency, Money } from './types';

export const cop = (amount: number): Money => ({ amount, currency: 'COP' });
/** USD en centavos */
export const usd = (cents: number): Money => ({ amount: cents, currency: 'USD' });

/** Convierte a pesos. USD en centavos × TRM en centavos de peso → pesos (redondeado). */
export function toCop(money: Money, trmCents: number): number {
  return amountToCop(money.amount, money.currency, trmCents);
}

export function amountToCop(amount: number, currency: Currency, trmCents: number): number {
  if (currency === 'COP') return amount;
  return Math.round((amount * trmCents) / 10_000);
}

/** Pesos → centavos de USD (redondeado). */
export function copToUsdCents(pesos: number, trmCents: number): number {
  return Math.round((pesos * 10_000) / trmCents);
}

const MINUS = '−';

function groupThousands(n: number): string {
  return Math.trunc(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function compactMillions(abs: number): string {
  const tenths = Math.round(abs / 100_000); // décimas de millón
  const whole = Math.trunc(tenths / 10);
  const dec = tenths % 10;
  return `${groupThousands(whole)}${dec ? `,${dec}` : ''}M`;
}

/**
 * Formato de dinero (docs/pantallas.md §1.3):
 * COP `$28.669.300` · compacto `$24,4M` · USD `US$11.259`.
 */
export function formatMoney(money: Money, opts: { compact?: boolean } = {}): string {
  const units = money.currency === 'USD' ? Math.round(money.amount / 100) : Math.round(money.amount);
  const sign = units < 0 ? MINUS : '';
  const abs = Math.abs(units);
  const prefix = money.currency === 'USD' ? 'US$' : '$';
  const body = opts.compact && abs >= 1_000_000 ? compactMillions(abs) : groupThousands(abs);
  return `${sign}${prefix}${body}`;
}

/** Variación con signo explícito: `+$1.240.000`, `−$320.000`. */
export function formatSignedMoney(money: Money, opts: { compact?: boolean } = {}): string {
  const text = formatMoney(money, opts);
  return money.amount > 0 ? `+${text}` : text;
}

/** Porcentaje con coma decimal: formatPercent(0.61) → `61%`, formatPercent(0.0212, 2) → `2,12%`. */
export function formatPercent(fraction: number, decimals = 0): string {
  return `${(fraction * 100).toFixed(decimals).replace('.', ',')}%`;
}

/** Número con coma decimal y un decimal: 1.54 → `1,5`. */
export function formatDecimal(n: number, decimals = 1): string {
  return n.toFixed(decimals).replace('.', ',');
}

/**
 * Lee un monto escrito por el usuario en formato colombiano ("3.000.000", "1.234,56").
 * Devuelve pesos (COP) o centavos (USD), o null si no es un número válido.
 * El punto es separador de miles; la coma, decimal (solo cuenta en USD).
 */
export function parseMoneyInput(text: string, currency: Currency): number | null {
  const clean = text.replace(/[\s$US]/g, '');
  if (!/^-?[\d.]*(,\d*)?$/.test(clean) || !/\d/.test(clean)) return null;
  const [intPart, decPart = ''] = clean.replace(/\./g, '').split(',');
  const units = Number(intPart || '0');
  if (currency === 'COP') return units;
  const cents = Math.round(Number(`0.${decPart || '0'}`) * 100);
  return intPart.startsWith('-') ? units * 100 - cents : units * 100 + cents;
}

/** Monto para precargar un campo: COP `3.000.000`, USD `1.234,56` (sin decimales si son 0). */
export function formatMoneyInput(amount: number, currency: Currency): string {
  if (currency === 'COP') return groupThousands(amount);
  const units = Math.trunc(amount / 100);
  const cents = Math.abs(amount % 100);
  return `${groupThousands(units)}${cents ? `,${String(cents).padStart(2, '0')}` : ''}`;
}

/**
 * Formatea un monto mientras se escribe: agrega los puntos de miles ("1500000" → "1.500.000").
 * En USD admite hasta 2 decimales con coma; un punto escrito al final se toma como la coma decimal
 * (algunos teclados solo tienen punto). El resultado siempre lo lee parseMoneyInput.
 */
export function formatMoneyTyping(text: string, currency: Currency): string {
  let t = text.replace(/[^\d.,-]/g, '');
  const negative = t.startsWith('-');
  if (currency === 'USD' && t.endsWith('.') && !t.includes(',')) t = `${t.slice(0, -1)},`;
  const comma = t.indexOf(',');
  const digits = (comma < 0 ? t : t.slice(0, comma)).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = negative ? '-' : '';
  if (currency === 'COP' || comma < 0) return sign + grouped;
  const decimals = t.slice(comma + 1).replace(/\D/g, '').slice(0, 2);
  return `${sign}${grouped || '0'},${decimals}`;
}

/** Lee un decimal con coma o punto ("2,1" → 2.1). null si no es válido. */
export function parseDecimalInput(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}
