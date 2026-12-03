import {
  evaluate,
  getPurchaseSetup,
  listPurchaseHistory,
  savePurchaseQuery,
  setCreditRate,
} from '@/application/purchase';
import { completeOnboarding, saveAccount, saveDebt } from '@/application/setup';
import { clearPurchaseQueries, createIncome, createMember, createObligation, type AppDb } from '@/data/repositories';
import type { PurchaseInput } from '@/domain/purchase';

import { createTestDb } from '../helpers/test-db';

let db: AppDb;
beforeEach(() => {
  db = createTestDb();
});

const TODAY = '2026-12-10';
const opening = { date: '2026-12-01', trmCents: 400_000 };

function seed() {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  createIncome(db, { memberId: camilo.id, amount: 8_790_000, currency: 'COP', kind: 'fijo' });
  createObligation(db, { concept: 'Arriendo', amount: 2_000_000, payerMemberId: camilo.id });
  const owner = camilo.id;
  saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: owner }, { balance: 20_000_000, ...opening });
  const rappi = saveDebt(
    db,
    { name: 'TC Rappi', kind: 'tarjeta_credito', direction: 'debo', currency: 'COP', rateBps: 210, rateUnit: 'EM', ownerMemberId: owner },
    { balance: 0, ...opening },
  );
  const nu = saveDebt(
    db,
    { name: 'TC Nu', kind: 'tarjeta_credito', direction: 'debo', currency: 'COP', ownerMemberId: owner },
    { balance: 0, ...opening },
  );
  saveDebt(db, { name: 'Hipoteca', kind: 'hipoteca', direction: 'debo', currency: 'COP', ownerMemberId: owner }, { balance: 100_000_000, ...opening });
  saveDebt(db, { name: 'Deuda Madre', kind: 'informal', direction: 'debo', currency: 'COP', ownerMemberId: owner }, { balance: 1_000_000, ...opening });
  completeOnboarding(db);
  return { rappi, nu };
}

const rappi12 = (debtId: number, kind: PurchaseInput['kind']): PurchaseInput => ({
  description: 'Celular',
  price: { amount: 2_200_000, currency: 'COP' },
  payment: { method: 'credito', debtId, installments: 12 },
  kind,
});

describe('getPurchaseSetup', () => {
  test('sin datos: no hay contexto para evaluar', () => {
    expect(getPurchaseSetup(db, TODAY).ctx).toBeNull();
  });

  test('medios de pago: solo tarjetas y créditos de consumo (sin hipoteca ni informales)', () => {
    seed();
    const setup = getPurchaseSetup(db, TODAY);
    expect(setup.ctx).not.toBeNull();
    expect(setup.credit.map((c) => c.name)).toEqual(['TC Rappi', 'TC Nu']);
    expect(setup.hasUsd).toBe(false);
  });
});

describe('evaluate', () => {
  test('caso dorado con datos de la base: gusto a 12 cuotas en TC Rappi → rojo por intereses', () => {
    const { rappi } = seed();
    const ctx = getPurchaseSetup(db, TODAY).ctx!;
    const r = evaluate(ctx, rappi12(rappi.id, 'gusto'));
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(Math.round(r.installmentAmount ?? 0)).toBe(209_311);
    expect(r.light).toBe('rojo');
    expect(evaluate(ctx, rappi12(rappi.id, 'necesidad'))).toMatchObject({ light: 'amarillo' });
  });

  test('a 1 cuota no hay intereses', () => {
    const { rappi } = seed();
    const ctx = getPurchaseSetup(db, TODAY).ctx!;
    const r = evaluate(ctx, { ...rappi12(rappi.id, 'gusto'), payment: { method: 'credito', debtId: rappi.id, installments: 1 } });
    expect(r).toMatchObject({ status: 'ok', interest: 0, light: 'verde' });
  });

  test('tarjeta sin tasa: pide la tasa y, al guardarla, evalúa', () => {
    const { nu } = seed();
    let ctx = getPurchaseSetup(db, TODAY).ctx!;
    expect(evaluate(ctx, rappi12(nu.id, 'gusto'))).toEqual({ status: 'falta_tasa', debtId: nu.id });
    setCreditRate(db, nu.id, 212, 'EM');
    ctx = getPurchaseSetup(db, TODAY).ctx!;
    expect(evaluate(ctx, rappi12(nu.id, 'gusto'))).toMatchObject({ status: 'ok', light: 'rojo' });
    expect(getPurchaseSetup(db, TODAY).credit.find((c) => c.debtId === nu.id)).toMatchObject({ rateBps: 212, rateUnit: 'EM' });
  });
});

describe('historial', () => {
  test('guarda la consulta y la devuelve lista para volver a cargarla', () => {
    const { rappi } = seed();
    const ctx = getPurchaseSetup(db, TODAY).ctx!;
    const input = rappi12(rappi.id, 'gusto');
    savePurchaseQuery(db, input, evaluate(ctx, input));
    const cash: PurchaseInput = { price: { amount: 50_000, currency: 'COP' }, payment: { method: 'contado' }, kind: 'necesidad' };
    savePurchaseQuery(db, cash, evaluate(ctx, cash));

    const history = listPurchaseHistory(db);
    expect(history.map((h) => h.input)).toEqual([cash, input]);
    expect(history[1].result).toMatchObject({ light: 'rojo', title: 'Mejor no por ahora', priceCop: 2_200_000 });

    clearPurchaseQueries(db);
    expect(listPurchaseHistory(db)).toEqual([]);
  });

  test('la opción sin intereses se guarda y se vuelve a cargar', () => {
    const { rappi } = seed();
    const ctx = getPurchaseSetup(db, TODAY).ctx!;
    const input: PurchaseInput = {
      ...rappi12(rappi.id, 'gusto'),
      payment: { method: 'credito', debtId: rappi.id, installments: 6, interestFree: true },
    };
    savePurchaseQuery(db, input, evaluate(ctx, input));
    expect(listPurchaseHistory(db)[0]).toMatchObject({ input, result: { interest: 0 } });
  });

  test('no guarda una evaluación sin tasa', () => {
    const { nu } = seed();
    const ctx = getPurchaseSetup(db, TODAY).ctx!;
    const input = rappi12(nu.id, 'gusto');
    expect(savePurchaseQuery(db, input, evaluate(ctx, input))).toBeNull();
  });
});
