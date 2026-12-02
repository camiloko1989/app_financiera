import { refreshAdvice } from '@/application/advice';
import { getDashboard } from '@/application/dashboard';
import { getGoals, moveGoal } from '@/application/goals';
import { completeMonthClose } from '@/application/month-close';
import { completeOnboarding, saveAccount, saveDebt } from '@/application/setup';
import {
  createGoal,
  createIncome,
  createMember,
  createObligation,
  dismissAdvice,
  getSetting,
  listActiveAdvice,
  listGoals,
  type AppDb,
} from '@/data/repositories';

import { createTestDb } from '../helpers/test-db';

jest.mock('@/services/notifications', () => ({ scheduleMonthCloseReminders: jest.fn() }));

let db: AppDb;
beforeEach(() => {
  db = createTestDb();
});

const noChanges = { trmCents: 400_000, accounts: [], debts: [] };

/** Hogar mínimo con saldos iniciales del 8 de nov (TRM 4.000). */
function seed() {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  createIncome(db, { memberId: camilo.id, amount: 8_000_000, currency: 'COP', kind: 'fijo' });
  createObligation(db, { concept: 'Arriendo', amount: 3_000_000, payerMemberId: camilo.id });
  const opening = { date: '2026-11-08', trmCents: 400_000 };
  const owner = camilo.id;
  const nequi = saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: owner }, { balance: 5_000_000, ...opening });
  // US$1.000
  const wise = saveAccount(db, { name: 'Wise', currency: 'USD', liquidity: 'inmediata', ownerMemberId: owner }, { balance: 100_000, ...opening });
  const trii = saveAccount(db, { name: 'Trii', currency: 'COP', liquidity: 'volatil', ownerMemberId: owner }, { balance: 2_000_000, ...opening });
  const tc = saveDebt(
    db,
    { name: 'TC Rappi', kind: 'tarjeta_credito', direction: 'debo', currency: 'COP', ownerMemberId: owner },
    { balance: 1_000_000, ...opening },
  );
  const inversiones = createGoal(db, { name: 'Inversiones', kind: 'aporte_recurrente', monthlyContribution: 500_000 }, [trii.id]);
  completeOnboarding(db);
  return { camilo, nequi, wise, trii, tc, inversiones };
}

describe('getDashboard', () => {
  test('sin datos: sin métricas, con lo que falta para activar los consejos', () => {
    const d = getDashboard(db, '2026-11-10');
    expect(d.metrics).toBeNull();
    expect(d.memberName).toBeNull();
    expect(d.advice).toEqual([]);
  });

  test('después del onboarding: patrimonio sin delta y segundo cierre pendiente', () => {
    seed();
    const d = getDashboard(db, '2026-11-10');
    expect(d.memberName).toBe('Camilo');
    // 5.000.000 + US$1.000 × 4.000 + 2.000.000 − 1.000.000
    expect(d.metrics).toMatchObject({
      lastCloseDate: '2026-11-08',
      nextCloseDate: '2026-12-08',
      netWorth: 10_000_000,
      netWorthDelta: null,
      debts: 1_000_000,
      usd: { cents: 100_000, trmCents: 400_000 },
    });
    expect(d.missing.map((m) => m.missing)).toContain('un segundo cierre de mes');
  });

  test('con un cierre: delta del patrimonio y consejos recortados a maxVisibleAdvice', () => {
    const { nequi } = seed();
    completeMonthClose(db, { ...noChanges, accounts: [{ accountId: nequi.id, balance: 6_000_000 }] }, '2026-12-08');
    const d = getDashboard(db, '2026-12-08');
    expect(d.metrics?.netWorthDelta).toBe(1_000_000);
    expect(d.advice.length).toBeLessThanOrEqual(getSetting(db, 'maxVisibleAdvice'));
    expect(d.activeAdviceCount).toBe(listActiveAdvice(db).length);
  });
});

describe('consejos fuera del cierre', () => {
  test('el motor corre al cerrar y luego una vez por semana', () => {
    seed();
    completeMonthClose(db, noChanges, '2026-12-08');
    expect(getSetting(db, 'adviceRunAt')).toBe('2026-12-08');
    expect(refreshAdvice(db, { today: '2026-12-10' })).toBeNull();
    expect(refreshAdvice(db, { today: '2026-12-15' })).not.toBeNull();
    expect(getSetting(db, 'adviceRunAt')).toBe('2026-12-15');
  });

  test('un consejo que sigue vigente conserva su fila; el descartado no vuelve', () => {
    seed();
    const { advice } = completeMonthClose(db, noChanges, '2026-12-08');
    expect(advice.length).toBeGreaterThan(1);
    const [dismissed, kept] = advice;
    dismissAdvice(db, dismissed.id, new Date('2026-12-09T12:00:00Z'));
    refreshAdvice(db, { today: '2026-12-16' });
    const active = listActiveAdvice(db);
    expect(active.some((a) => a.key === dismissed.key)).toBe(false);
    expect(active.find((a) => a.key === kept.key)?.id).toBe(kept.id);
  });

  test('sin onboarding no corre', () => {
    expect(refreshAdvice(db, { today: '2026-12-16', force: true })).toBeNull();
  });
});

describe('getGoals', () => {
  test('el aporte recurrente se cumple con el aporte del cierre y vuelve a PENDIENTE al mes siguiente', () => {
    const { trii } = seed();
    const before = getGoals(db, '2026-11-10').goals.find((g) => g.goal.name === 'Inversiones');
    expect(before).toMatchObject({ kind: 'aporte_recurrente', status: 'pendiente', contributed: 0 });

    completeMonthClose(db, { ...noChanges, accounts: [{ accountId: trii.id, balance: 2_600_000, contribution: 500_000 }] }, '2026-12-08');
    const after = getGoals(db, '2026-12-20').goals.find((g) => g.goal.name === 'Inversiones');
    expect(after).toMatchObject({ status: 'cumplido', contributed: 500_000 });

    const nextMonth = getGoals(db, '2027-01-08').goals.find((g) => g.goal.name === 'Inversiones');
    expect(nextMonth).toMatchObject({ status: 'pendiente', contributed: 0, completionRate: 1 });
  });

  test('el fondo de emergencia va primero y trae los meses de colchón', () => {
    seed();
    const view = getGoals(db, '2026-11-10');
    expect(view.goals[0].goal.isEmergencyFund).toBe(true);
    expect(view.cushion?.minMonths).toBe(getSetting(db, 'emergencyMinMonths'));
  });

  test('moveGoal cambia la prioridad un puesto', () => {
    seed();
    const [first, second] = listGoals(db);
    moveGoal(db, second.id, -1);
    expect(listGoals(db).map((g) => g.id).slice(0, 2)).toEqual([second.id, first.id]);
    // la primera no sube más
    moveGoal(db, second.id, -1);
    expect(listGoals(db)[0].id).toBe(second.id);
  });
});
