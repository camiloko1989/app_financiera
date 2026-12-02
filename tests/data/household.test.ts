import { getHouseholdSplit, householdBalance } from '@/application/household';
import { saveAccount } from '@/application/setup';
import { createIncome, createMember, createObligation, updateSetting, type AppDb } from '@/data/repositories';
import type { MemberSplit } from '@/domain/household';

import { createTestDb } from '../helpers/test-db';

let db: AppDb;
beforeEach(() => {
  db = createTestDb();
});

const TODAY = '2026-12-10';

/** Anexo A: Camilo 8.790.000 · Cata 5.100.000 + bono 500.000 · compartidos 7.160.000. */
function seed() {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  const cata = createMember(db, { name: 'Cata', incomeProfile: 'empleado' });
  createIncome(db, { memberId: camilo.id, amount: 8_790_000, currency: 'COP', kind: 'fijo' });
  createIncome(db, { memberId: cata.id, amount: 5_100_000, currency: 'COP', kind: 'fijo' });
  createIncome(db, { memberId: cata.id, concept: 'Bono', amount: 500_000, currency: 'COP', kind: 'variable' });
  saveAccount(
    db,
    { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id },
    { balance: 1_000_000, date: '2026-12-01', trmCents: 400_000 },
  );
  const shared = (concept: string, amount: number, payerMemberId: number) =>
    createObligation(db, { concept, amount, payerMemberId, shared: true });
  shared('Cuota hipotecaria', 3_050_000, camilo.id);
  shared('Administración', 640_000, camilo.id);
  shared('Servicios', 800_000, camilo.id);
  shared('Salidas', 1_500_000, cata.id);
  shared('Mercado', 1_170_000, cata.id);
  // personal: no entra al reparto
  createObligation(db, { concept: 'Gimnasio', amount: 200_000, payerMemberId: camilo.id });
  return { camilo, cata };
}

describe('getHouseholdSplit', () => {
  test('sin miembros ni saldos: null', () => {
    expect(getHouseholdSplit(db, TODAY)).toBeNull();
  });

  test('Anexo A: reparto 61/39 → 4.367.600 / 2.792.400 y Cata le debe a Camilo', () => {
    const { camilo, cata } = seed();
    const view = getHouseholdSplit(db, TODAY)!;
    expect(view.month).toBe('2026-12-01');
    expect(view.totalShared).toBe(7_160_000);
    expect(view.members.map((m) => [m.name, m.percent, m.share, m.paid, m.incomeCount])).toEqual([
      ['Camilo', 61, 4_367_600, 4_490_000, 1],
      ['Cata', 39, 2_792_400, 2_670_000, 2],
    ]);
    expect(view.balance).toEqual({
      kind: 'deuda',
      debtorId: cata.id,
      debtorName: 'Cata',
      creditorId: camilo.id,
      creditorName: 'Camilo',
      amount: 122_400,
    });
    expect(view.balanceFavorsPrimary).toBe(true);
  });

  test('gastos agrupados por pagador, de mayor a menor, sin los personales', () => {
    seed();
    const view = getHouseholdSplit(db, TODAY)!;
    expect(view.byPayer.map((g) => [g.name, g.total, g.expenses.map((e) => e.concept)])).toEqual([
      ['Camilo', 4_490_000, ['Cuota hipotecaria', 'Servicios', 'Administración']],
      ['Cata', 2_670_000, ['Salidas', 'Mercado']],
    ]);
  });

  test('reparto manual: usa los porcentajes guardados y avisa si no suman 100', () => {
    const { camilo, cata } = seed();
    updateSetting(db, 'splitMode', 'manual');
    updateSetting(db, 'splitManual', { [camilo.id]: 50, [cata.id]: 50 });
    let view = getHouseholdSplit(db, TODAY)!;
    expect(view.mode).toBe('manual');
    expect(view.members.map((m) => m.share)).toEqual([3_580_000, 3_580_000]);
    expect(view.manualIncomplete).toBe(false);
    // el miembro principal pagó 4.490.000 y le tocan 3.580.000: le deben 910.000
    expect(view.balance).toMatchObject({ kind: 'deuda', debtorName: 'Cata', amount: 910_000 });

    updateSetting(db, 'splitManual', { [camilo.id]: 50 });
    view = getHouseholdSplit(db, TODAY)!;
    expect(view.manualIncomplete).toBe(true);
  });
});

describe('householdBalance', () => {
  const m = (memberId: number, balance: number): MemberSplit => ({
    memberId,
    name: `M${memberId}`,
    percent: 0,
    income: 0,
    paid: 0,
    share: 0,
    balance,
    personalBudget: 0,
  });

  test('un solo miembro: sin balance', () => {
    expect(householdBalance([m(1, 0)])).toBeNull();
  });

  test('a paz y salvo cuando nadie debe', () => {
    expect(householdBalance([m(1, 0), m(2, 0)])).toEqual({ kind: 'paz_y_salvo' });
  });

  test('el miembro principal debe: deudor y acreedor', () => {
    expect(householdBalance([m(1, -300), m(2, 300)])).toMatchObject({ debtorId: 1, creditorId: 2, amount: 300 });
  });

  test('tres miembros: el que más debe frente al que más le deben', () => {
    expect(householdBalance([m(1, 500), m(2, -200), m(3, -300)])).toMatchObject({
      debtorId: 3,
      creditorId: 1,
      amount: 300,
    });
  });
});
