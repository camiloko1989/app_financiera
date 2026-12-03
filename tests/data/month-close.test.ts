import { completeMonthClose, getMonthCloseDraft, getMonthCloseSummary, MonthCloseError } from '@/application/month-close';
import { getDashboard } from '@/application/dashboard';
import { planMonthCloseReminders } from '@/application/reminders';
import { completeOnboarding, saveAccount, saveDebt } from '@/application/setup';
import { refreshTrm } from '@/application/trm';
import {
  createBigExpense,
  createGoal,
  createIncome,
  createMember,
  createObligation,
  dismissAdvice,
  getSetting,
  listActiveAdvice,
  listSnapshotsWithBalances,
  type AppDb,
} from '@/data/repositories';
import { parseTrmResponse } from '@/services/trm-client';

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
  const arriendo = createObligation(db, { concept: 'Arriendo', amount: 3_000_000, payerMemberId: camilo.id });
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
  createGoal(db, { name: 'Inversiones', kind: 'aporte_recurrente', monthlyContribution: 500_000 }, [trii.id]);
  completeOnboarding(db);
  return { camilo, nequi, wise, trii, tc, arriendo };
}

describe('borrador del cierre', () => {
  test('precarga los saldos anteriores y sugiere el aporte de la meta', () => {
    const { trii } = seed();
    const draft = getMonthCloseDraft(db, '2026-12-08');
    expect(draft.previousSnapshot?.date).toBe('2026-11-08');
    expect(draft.needsTrm).toBe(true);
    expect(draft.closedToday).toBe(false);
    expect(draft.accounts.map((a) => [a.name, a.previous])).toEqual([
      ['Nequi', 5_000_000],
      ['Wise', 100_000],
      ['Trii', 2_000_000],
    ]);
    expect(draft.accounts.find((a) => a.id === trii.id)?.suggestedContribution).toBe(500_000);
    expect(draft.debts[0]).toMatchObject({ name: 'TC Rappi', previous: 1_000_000 });
  });
});

describe('completeMonthClose', () => {
  test('guarda el snapshot, calcula el gasto inferido y genera consejos', () => {
    const { nequi, wise, trii, tc, arriendo } = seed();
    const { snapshot, advice } = completeMonthClose(
      db,
      {
        trmCents: 410_000, // el dólar sube 100 pesos
        accounts: [
          { accountId: nequi.id, balance: 6_000_000 },
          { accountId: wise.id, balance: 100_000 },
          { accountId: trii.id, balance: 2_700_000, contribution: 500_000 },
        ],
        debts: [{ debtId: tc.id, balance: 800_000 }],
        paidObligationIds: [arriendo.id],
      },
      '2026-12-08',
    );
    expect(listSnapshotsWithBalances(db)).toHaveLength(2);
    expect(snapshot.trmCents).toBe(410_000);

    const summary = getMonthCloseSummary(db, snapshot.id)!;
    // ΔPN = +1.000.000 (Nequi) +100.000 (Wise por TRM) +700.000 (Trii) +200.000 (TC) = 2.000.000
    expect(summary.spending).toMatchObject({
      netWorthDelta: 2_000_000,
      fxEffect: 100_000,
      investmentReturn: 200_000,
      realSavings: 1_700_000,
      periodIncome: 8_000_000,
      inferredSpending: 6_300_000,
      budgetedSpending: 3_000_000,
      deviation: 3_300_000,
    });
    expect(summary.previous?.date).toBe('2026-11-08');
    expect(summary.advice.map((a) => a.id)).toEqual(advice.map((a) => a.id));
    expect(advice.every((a) => a.key && a.status === 'nuevo')).toBe(true);
  });

  test('lo que no llega conserva el saldo anterior', () => {
    const { nequi } = seed();
    const { snapshot } = completeMonthClose(db, noChanges, '2026-12-08');
    const saved = listSnapshotsWithBalances(db).find((s) => s.id === snapshot.id)!;
    expect(saved.accounts.find((b) => b.accountId === nequi.id)?.balance).toBe(5_000_000);
    expect(saved.debts).toHaveLength(1);
  });

  test('sin TRM con saldos en USD, o dos cierres el mismo día, falla sin guardar', () => {
    seed();
    expect(() => completeMonthClose(db, { ...noChanges, trmCents: 0 }, '2026-12-08')).toThrow(MonthCloseError);
    expect(listSnapshotsWithBalances(db)).toHaveLength(1);
    completeMonthClose(db, noChanges, '2026-12-08');
    expect(() => completeMonthClose(db, noChanges, '2026-12-08')).toThrow('Ya hay un cierre');
  });

  test('un saldo negativo no se guarda', () => {
    const { nequi } = seed();
    expect(() =>
      completeMonthClose(db, { ...noChanges, accounts: [{ accountId: nequi.id, balance: -1 }] }, '2026-12-08'),
    ).toThrow('Nequi');
    expect(listSnapshotsWithBalances(db)).toHaveLength(1);
  });

  test('cada cierre reemplaza los consejos activos y respeta el enfriamiento', () => {
    seed();
    const first = completeMonthClose(db, noChanges, '2026-12-08');
    expect(first.advice.length).toBeGreaterThan(0);
    const dismissed = first.advice[0];
    dismissAdvice(db, dismissed.id, new Date('2026-12-09T12:00:00Z'));

    const second = completeMonthClose(db, noChanges, '2027-01-08');
    const active = listActiveAdvice(db);
    expect(active.every((a) => a.snapshotId === second.snapshot.id)).toBe(true);
    // el descartado no vuelve dentro de los 60 días (misma severidad)
    expect(active.some((a) => a.key === dismissed.key)).toBe(false);
  });
});

describe('gastos fijos pendientes', () => {
  test('el borrador lista los gastos mensuales que paga el principal', () => {
    const { camilo } = seed();
    const cata = createMember(db, { name: 'Cata', incomeProfile: 'empleado' });
    createObligation(db, { concept: 'Internet', amount: 50_000, frequency: 'quincenal', payerMemberId: camilo.id });
    createObligation(db, { concept: 'SOAT', amount: 900_000, frequency: 'anual', payerMemberId: camilo.id });
    createObligation(db, { concept: 'Gimnasio', amount: 150_000, payerMemberId: cata.id });
    const draft = getMonthCloseDraft(db, '2026-12-08');
    expect(draft.obligations.map((o) => [o.concept, o.monthlyAmount])).toEqual([
      ['Arriendo', 3_000_000],
      ['Internet', 100_000],
    ]);
  });

  test('lo que falta por pagar baja la liquidez y cuenta como gasto del mes en que se causa', () => {
    const { nequi, arriendo } = seed();
    const before = getDashboard(db, '2026-12-08').metrics!.available;
    // mismos saldos, arriendo sin pagar
    const first = completeMonthClose(db, noChanges, '2026-12-08');
    expect(getDashboard(db, '2026-12-08').metrics!.available).toBe(before - 3_000_000);
    const s1 = getMonthCloseSummary(db, first.snapshot.id)!;
    expect(s1.pendingObligations).toEqual([{ obligationId: arriendo.id, concept: 'Arriendo', amount: 3_000_000 }]);
    // el ingreso entra y el arriendo no ha salido: aun así se cuenta como gastado
    expect(s1.spending?.inferredSpending).toBe(8_000_000 + 3_000_000);

    // al mes siguiente el arriendo ya salió de Nequi y está pagado: no se cuenta dos veces
    const second = completeMonthClose(
      db,
      { ...noChanges, accounts: [{ accountId: nequi.id, balance: 2_000_000 }], paidObligationIds: [arriendo.id] },
      '2027-01-08',
    );
    const s2 = getMonthCloseSummary(db, second.snapshot.id)!;
    expect(s2.pendingObligations).toEqual([]);
    expect(s2.spending?.inferredSpending).toBe(8_000_000);
    expect(getDashboard(db, '2027-01-08').metrics!.available).toBe(before - 3_000_000);
  });
});

describe('resumen', () => {
  test('los gastos grandes explican parte de la desviación', () => {
    const { nequi, arriendo } = seed();
    const { snapshot } = completeMonthClose(
      db,
      { ...noChanges, accounts: [{ accountId: nequi.id, balance: 4_000_000 }], paidObligationIds: [arriendo.id] },
      '2026-12-08',
    );
    // ahorro real −1.000.000 → gasto 9.000.000 vs. presupuesto 3.000.000 → desviación 6.000.000
    createBigExpense(db, { snapshotId: snapshot.id, description: 'Carro', amount: 2_500_000 });
    const s = getMonthCloseSummary(db, snapshot.id)!;
    expect(s.spending?.deviation).toBe(6_000_000);
    expect(s.explained).toBe(2_500_000);
    expect(s.unexplained).toBe(3_500_000);
  });

  test('el primer snapshot no tiene gasto inferido', () => {
    seed();
    const first = listSnapshotsWithBalances(db)[0];
    expect(getMonthCloseSummary(db, first.id)?.spending).toBeNull();
  });
});

describe('recordatorios', () => {
  test('sin onboarding no hay recordatorios; después, desde el último snapshot', () => {
    expect(planMonthCloseReminders(db, '2026-11-10').dates).toEqual([]);
    seed();
    expect(planMonthCloseReminders(db, '2026-11-10').dates).toEqual(['2026-12-08', '2026-12-10', '2026-12-12']);
    completeMonthClose(db, noChanges, '2026-12-09');
    expect(planMonthCloseReminders(db, '2026-12-09').dates[0]).toBe('2027-01-08');
  });
});

describe('TRM', () => {
  test('lee la respuesta de datos.gov.co', () => {
    expect(parseTrmResponse([{ valor: '3495.77', unidad: 'COP', vigenciadesde: '2026-12-01T00:00:00.000' }])).toEqual({
      cents: 349_577,
      date: '2026-12-01',
    });
    expect(() => parseTrmResponse([])).toThrow();
    expect(() => parseTrmResponse([{ valor: 'abc', vigenciadesde: '2026-12-01' }])).toThrow();
  });

  test('usa la caché por 24 h y, si la API falla, el último valor como desactualizado', async () => {
    const fetcher = jest.fn().mockResolvedValue({ cents: 371_245, date: '2026-12-08' });
    const now = new Date('2026-12-08T12:00:00Z');
    expect(await refreshTrm(db, { fetcher, now })).toMatchObject({ cents: 371_245, source: 'api', stale: false });
    expect(getSetting(db, 'trmCache')?.cents).toBe(371_245);

    const later = new Date('2026-12-08T20:00:00Z');
    expect(await refreshTrm(db, { fetcher, now: later })).toMatchObject({ source: 'cache', stale: false });
    expect(fetcher).toHaveBeenCalledTimes(1);

    const failing = jest.fn().mockRejectedValue(new Error('sin red'));
    const nextDay = new Date('2026-12-09T13:00:00Z');
    expect(await refreshTrm(db, { fetcher: failing, now: nextDay })).toMatchObject({
      cents: 371_245,
      source: 'cache',
      stale: true,
    });
  });

  test('sin caché cae a la TRM del último snapshot', async () => {
    seed();
    const failing = jest.fn().mockRejectedValue(new Error('sin red'));
    expect(await refreshTrm(db, { fetcher: failing })).toMatchObject({ cents: 400_000, source: 'snapshot', stale: true });
  });
});
