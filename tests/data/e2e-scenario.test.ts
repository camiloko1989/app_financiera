// Mantiene honestos los flujos de Maestro (e2e/): reproduce los datos de subflows/onboarding-minimo.yaml
// y verifica lo que esos flujos esperan ver en pantalla.
import { refreshAdvice } from '@/application/advice';
import { getDashboard } from '@/application/dashboard';
import { evaluate, getPurchaseSetup } from '@/application/purchase';
import { completeOnboarding, saveAccount } from '@/application/setup';
import { createIncome, createMember, createObligation, dismissAdvice, type AppDb } from '@/data/repositories';

import { createTestDb } from '../helpers/test-db';

const TODAY = '2026-12-02';

function onboardingMinimo(db: AppDb) {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'empleado' });
  createIncome(db, { memberId: camilo.id, amount: 8_000_000, currency: 'COP', kind: 'fijo' });
  saveAccount(
    db,
    { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id },
    { balance: 3_000_000, date: TODAY, trmCents: 0 },
  );
  createObligation(db, { concept: 'Arriendo', amount: 2_500_000, payerMemberId: camilo.id });
  completeOnboarding(db);
}

test('escenario de los flujos E2E', () => {
  const db = createTestDb();
  onboardingMinimo(db);
  refreshAdvice(db, { today: TODAY });

  const d = getDashboard(db, TODAY);
  expect(d.memberName).toBe('Camilo');
  expect(d.metrics).not.toBeNull();
  // descartar-consejo.yaml: un solo consejo (C01) y, al descartarlo, "Todo en orden este mes"
  expect(d.advice.map((a) => a.ruleId)).toEqual(['C01']);
  dismissAdvice(db, d.advice[0].id);
  expect(getDashboard(db, TODAY).advice).toEqual([]);

  // lo-compro.yaml: 1.200.000 de contado, gusto → rojo ("Mejor no por ahora")
  const ctx = getPurchaseSetup(db, TODAY).ctx!;
  const r = evaluate(ctx, { price: { amount: 1_200_000, currency: 'COP' }, payment: { method: 'contado' }, kind: 'gusto' });
  expect(r).toMatchObject({ status: 'ok', light: 'rojo', texts: { title: 'Mejor no por ahora' } });
});
