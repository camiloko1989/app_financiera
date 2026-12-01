import { loadFinancialContext } from '@/application/context';
import {
  completeOnboarding,
  deleteAccount,
  getOnboardingStatus,
  needsTrm,
  saveAccount,
  saveDebt,
} from '@/application/setup';
import {
  archiveObligation,
  createGoal,
  createIncome,
  createMember,
  createObligation,
  createProrated,
  createProvision,
  ensureEmergencyGoal,
  getLatestSnapshot,
  getPrimaryMember,
  getSettings,
  listAccounts,
  listGoals,
  listMembers,
  listObligations,
  listSnapshotsWithBalances,
  updateMember,
  updateSetting,
  type AppDb,
} from '@/data/repositories';
import { availableLiquidity, netWorthOf } from '@/domain/metrics';
import { householdSplit } from '@/domain/household';

import { createTestDb } from '../helpers/test-db';

let db: AppDb;
beforeEach(() => {
  db = createTestDb();
});

function seedHousehold() {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  const cata = createMember(db, { name: 'Cata', incomeProfile: 'empleado' });
  createIncome(db, { memberId: camilo.id, amount: 8_790_000, currency: 'COP', kind: 'fijo' });
  createIncome(db, { memberId: cata.id, amount: 5_100_000, currency: 'COP', kind: 'fijo' });
  return { camilo, cata };
}

describe('miembros', () => {
  test('el primero queda como principal y solo puede haber uno', () => {
    const { camilo, cata } = seedHousehold();
    expect(getPrimaryMember(db)?.id).toBe(camilo.id);
    updateMember(db, cata.id, { isPrimary: true });
    expect(listMembers(db).filter((m) => m.isPrimary).map((m) => m.id)).toEqual([cata.id]);
  });
});

describe('ajustes', () => {
  test('sin filas devuelve los defaults y guarda al instante', () => {
    expect(getSettings(db).emergencyMinMonths).toBe(4);
    expect(getSettings(db).monthCloseDay).toBe(8);
    updateSetting(db, 'emergencyMinMonths', 6);
    updateSetting(db, 'splitManual', { 1: 60, 2: 40 });
    const s = getSettings(db);
    expect(s.emergencyMinMonths).toBe(6);
    expect(s.splitManual?.[1]).toBe(60);
  });
});

describe('cuentas y saldo inicial', () => {
  test('la primera cuenta crea el primer snapshot; las siguientes se suman a él', () => {
    const { camilo, cata } = seedHousehold();
    saveAccount(
      db,
      { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id },
      { balance: 3_000_000, date: '2026-11-08' },
    );
    saveAccount(
      db,
      { name: 'Davivienda Cata', currency: 'COP', liquidity: 'inmediata', ownerMemberId: cata.id },
      { balance: 1_000_000, date: '2026-11-09' },
    );
    const snaps = listSnapshotsWithBalances(db);
    expect(snaps).toHaveLength(1);
    expect(snaps[0].date).toBe('2026-11-08');
    expect(snaps[0].accounts.map((b) => b.balance)).toEqual([3_000_000, 1_000_000]);
    expect(snaps[0].editedAt).toBeNull();
  });

  test('por defecto solo cuentan como liquidez las inmediatas del principal o compartidas (D4)', () => {
    const { camilo, cata } = seedHousehold();
    const own = saveAccount(db, { name: 'A', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id }, null);
    const shared = saveAccount(db, { name: 'B', currency: 'COP', liquidity: 'inmediata', ownerMemberId: null }, null);
    const other = saveAccount(db, { name: 'C', currency: 'COP', liquidity: 'inmediata', ownerMemberId: cata.id }, null);
    const trii = saveAccount(db, { name: 'Trii', currency: 'COP', liquidity: 'volatil', ownerMemberId: camilo.id }, null);
    expect([own, shared, other, trii].map((a) => a.countsAsLiquidity)).toEqual([true, true, false, false]);
  });

  test('un saldo en USD exige la TRM si el snapshot no la tiene', () => {
    seedHousehold();
    saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata' }, { balance: 100 });
    expect(needsTrm(db, 'USD')).toBe(true);
    expect(() =>
      saveAccount(db, { name: 'Wise', currency: 'USD', liquidity: 'inmediata' }, { balance: 100_00 }),
    ).toThrow(/TRM/);
    expect(listAccounts(db)).toHaveLength(1); // la transacción se revirtió
    saveAccount(
      db,
      { name: 'Wise', currency: 'USD', liquidity: 'inmediata' },
      { balance: 100_00, trmCents: 400_000 },
    );
    expect(getLatestSnapshot(db)?.trmCents).toBe(400_000);
    expect(needsTrm(db, 'USD')).toBe(false);
  });

  test('borrar en el onboarding quita la cuenta y su saldo; después se archiva', () => {
    seedHousehold();
    const a = saveAccount(db, { name: 'A', currency: 'COP', liquidity: 'inmediata' }, { balance: 5 });
    expect(deleteAccount(db, a.id)).toBe('deleted');
    expect(listSnapshotsWithBalances(db)[0].accounts).toHaveLength(0);

    const b = saveAccount(db, { name: 'B', currency: 'COP', liquidity: 'inmediata' }, { balance: 5 });
    completeOnboarding(db);
    expect(deleteAccount(db, b.id)).toBe('archived');
    expect(listAccounts(db)).toHaveLength(0);
    expect(listAccounts(db, { includeArchived: true })).toHaveLength(1);
  });

  test('después del onboarding, un saldo nuevo marca el snapshot como editado', () => {
    seedHousehold();
    saveAccount(db, { name: 'A', currency: 'COP', liquidity: 'inmediata' }, { balance: 5 });
    completeOnboarding(db);
    saveAccount(db, { name: 'B', currency: 'COP', liquidity: 'inmediata' }, { balance: 7 });
    expect(getLatestSnapshot(db)?.editedAt).not.toBeNull();
  });
});

describe('deudas', () => {
  test('las informales se guardan sin tasa ni cuota (D5) y la tasa queda en EM por defecto', () => {
    seedHousehold();
    const madre = saveDebt(
      db,
      { name: 'Deuda Madre', kind: 'informal', direction: 'debo', rateBps: 100, installment: 50 },
      { balance: 2_000_000 },
    );
    const rappi = saveDebt(db, { name: 'TC Rappi', kind: 'tarjeta_credito', direction: 'debo', rateBps: 210 }, null);
    expect([madre.rateBps, madre.installment]).toEqual([null, null]);
    expect(rappi.rateUnit).toBe('EM');
  });
});

describe('onboarding', () => {
  test('no se puede terminar sin ingreso y cuenta (RF-1.2)', () => {
    expect(getOnboardingStatus(db).canFinish).toBe(false);
    expect(() => completeOnboarding(db)).toThrow();
    seedHousehold();
    expect(getOnboardingStatus(db)).toMatchObject({ hasIncome: true, hasAccount: false });
    saveAccount(db, { name: 'A', currency: 'COP', liquidity: 'inmediata' }, { balance: 1 });
    completeOnboarding(db);
    expect(getOnboardingStatus(db).completed).toBe(true);
  });

  test('crea el fondo de emergencia de primero y corre las demás metas', () => {
    seedHousehold();
    saveAccount(db, { name: 'A', currency: 'COP', liquidity: 'inmediata' }, { balance: 1 });
    createGoal(db, { name: 'Japón', kind: 'acumular', targetAmount: 30_000_000 });
    completeOnboarding(db);
    ensureEmergencyGoal(db); // idempotente
    expect(listGoals(db).map((g) => [g.name, g.priority])).toEqual([
      ['Fondo de emergencia', 1],
      ['Japón', 2],
    ]);
  });
});

describe('contexto financiero', () => {
  test('el dominio funciona sobre lo que se guardó (reparto del Anexo A)', () => {
    const { camilo, cata } = seedHousehold();
    createIncome(db, { memberId: cata.id, amount: 500_000, currency: 'COP', kind: 'variable' });
    saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id }, { balance: 10_000_000 });
    saveDebt(db, { name: 'TC Nu', kind: 'tarjeta_credito', direction: 'debo', ownerMemberId: camilo.id }, { balance: 1_500_000 });
    createObligation(db, { concept: 'Compartidos', amount: 7_160_000, payerMemberId: camilo.id, shared: true });
    const tmp = createObligation(db, { concept: 'Vieja', amount: 1, payerMemberId: camilo.id });
    archiveObligation(db, tmp.id);
    createProrated(db, { concept: 'Piloskin', cost: 90_000, durationMonths: 4, ownerMemberId: camilo.id });
    createProvision(db, { concept: 'Renta', annualAmount: 1_200_000, dueDate: '2027-08-10' });

    expect(listObligations(db)).toHaveLength(1);
    const ctx = loadFinancialContext(db, { asOf: '2026-11-30' });
    const split = householdSplit(ctx);
    expect(split.members.map((m) => m.share)).toEqual([4_367_600, 2_792_400]);
    expect(availableLiquidity(ctx)).toBe(8_500_000);
    expect(netWorthOf(ctx.snapshots[0], ctx.accounts, ctx.debts).netWorth).toBe(8_500_000);
  });

  test('createProrated valida la duración', () => {
    const { camilo } = seedHousehold();
    expect(() =>
      createProrated(db, { concept: 'x', cost: 1, durationMonths: 0, ownerMemberId: camilo.id }),
    ).toThrow();
  });
});
