// "¿Lo compro?" (M8, pantallas.md §4.4): contexto, evaluación en vivo e historial.
import {
  createPurchaseQuery,
  listDebts,
  listPurchaseQueries,
  updateDebt,
  type AppDb,
  type PurchaseQueryRow,
} from '@/data/repositories';
import { evaluatePurchase, type PurchaseEvaluation, type PurchaseInput, type TrafficLight } from '@/domain/purchase';
import type { FinancialContext, RateUnit } from '@/domain/types';

import { contextFor, todayIso } from './context';

/** Cuotas que ofrece el selector (pantallas.md §4.4). */
export const INSTALLMENT_OPTIONS = [1, 3, 6, 12, 24, 36] as const;
export const DEFAULT_INSTALLMENTS = 12;

export interface CreditOption {
  debtId: number;
  name: string;
  rateBps: number | null;
  rateUnit: RateUnit | null;
}

export interface PurchaseSetup {
  /** null mientras no haya miembros ni un saldo (no hay TRM ni liquidez que evaluar) */
  ctx: FinancialContext | null;
  /** tarjetas y créditos de consumo activos: los medios de pago además de "Contado" */
  credit: CreditOption[];
  /** hay cuentas en USD: se ofrece el precio en dólares */
  hasUsd: boolean;
}

export function getPurchaseSetup(db: AppDb, today = todayIso()): PurchaseSetup {
  const ctx = contextFor(db, { asOf: today });
  const ready = ctx.members.length > 0 && ctx.snapshots.length > 0;
  const credit = listDebts(db)
    .filter((d) => d.direction === 'debo' && (d.kind === 'tarjeta_credito' || d.kind === 'credito_consumo'))
    .map((d) => ({ debtId: d.id, name: d.name, rateBps: d.rateBps, rateUnit: d.rateUnit }));
  const hasUsd = ctx.accounts.some((a) => a.currency === 'USD');
  return { ctx: ready ? ctx : null, credit, hasUsd };
}

/** Evaluación determinista: la UI la llama en cada cambio de un campo. */
export function evaluate(ctx: FinancialContext, input: PurchaseInput): PurchaseEvaluation {
  return evaluatePurchase(ctx, input);
}

/** Guarda la tasa de una tarjeta pedida en línea ("Tarjeta sin tasa configurada"). */
export function setCreditRate(db: AppDb, debtId: number, rateBps: number, rateUnit: RateUnit): void {
  updateDebt(db, debtId, { rateBps, rateUnit });
}

export interface StoredPurchaseResult {
  light: TrafficLight;
  title: string;
  reasons: string[];
  alternative: string | null;
  priceCop: number;
  interest: number;
}

export function savePurchaseQuery(db: AppDb, input: PurchaseInput, result: PurchaseEvaluation): PurchaseQueryRow | null {
  if (result.status !== 'ok') return null;
  const stored: StoredPurchaseResult = {
    light: result.light,
    title: result.texts.title,
    reasons: result.texts.reasons,
    alternative: result.texts.alternative,
    priceCop: result.priceCop,
    interest: Math.round(result.interest),
  };
  return createPurchaseQuery(db, {
    description: input.description?.trim() || null,
    price: input.price.amount,
    currency: input.price.currency,
    paymentMethod: input.payment.method === 'contado' ? 'contado' : String(input.payment.debtId),
    installments: input.payment.method === 'credito' ? input.payment.installments : null,
    interestFree: input.payment.method === 'credito' && !!input.payment.interestFree,
    kind: input.kind,
    resultJson: JSON.stringify(stored),
  });
}

export interface PurchaseHistoryItem {
  id: number;
  createdAt: string;
  input: PurchaseInput;
  result: StoredPurchaseResult | null;
}

/** Consultas recientes, con la entrada lista para volver a cargarla en el formulario. */
export function listPurchaseHistory(db: AppDb, limit = 5): PurchaseHistoryItem[] {
  return listPurchaseQueries(db, limit).map((q) => {
    let result: StoredPurchaseResult | null = null;
    try {
      result = JSON.parse(q.resultJson) as StoredPurchaseResult;
    } catch {
      // un resultado ilegible no impide volver a cargar la entrada
    }
    const debtId = Number(q.paymentMethod);
    return {
      id: q.id,
      createdAt: q.createdAt,
      input: {
        description: q.description ?? undefined,
        price: { amount: q.price, currency: q.currency },
        payment:
          q.paymentMethod === 'contado' || !Number.isInteger(debtId)
            ? { method: 'contado' }
            : {
                method: 'credito',
                debtId,
                installments: q.installments ?? DEFAULT_INSTALLMENTS,
                interestFree: q.interestFree || undefined,
              },
        kind: q.kind,
      },
      result,
    };
  });
}
