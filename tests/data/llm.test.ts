import {
  anonymize,
  askAboutPurchase,
  PURCHASE_PUBLIC_KEYS,
  purchaseChatData,
  resetLlmBackoff,
  restoreNames,
  RETRY_AFTER_MS,
  writeAdviceTexts,
} from '@/application/llm';
import { adviceText, listActiveAdvice, syncActiveAdvice, type AppDb } from '@/data/repositories';
import type { AdviceResult } from '@/domain/advice/rule';
import { evaluatePurchase, type PurchaseInput, type PurchaseResult } from '@/domain/purchase';
import { LlmError, type LlmRequest, type LlmTransport } from '@/services/llm-client';
import { saveAccount } from '@/application/setup';
import { createMember } from '@/data/repositories';

import { DEBT, GOAL, makeContext } from '../fixtures/anexo-a';
import { createTestDb } from '../helpers/test-db';

const config = { url: 'https://proxy.test', token: 'tok' };

let db: AppDb;
let snapshotId: number;
beforeEach(() => {
  resetLlmBackoff();
  db = createTestDb();
  const m = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: m.id }, { balance: 1, date: '2026-12-01', trmCents: 400_000 });
  snapshotId = 1;
});

const c01: AdviceResult = {
  ruleId: 'C01',
  key: 'C01',
  severity: 'alta',
  impactCop: 24_400_000,
  data: { months: 1.5, min: 4, missingCop: 24_400_000 },
  fallbackMessage: 'Tu liquidez cubre 1,5 meses.',
};
const c06: AdviceResult = {
  ruleId: 'C06',
  key: 'C06:account:1',
  severity: 'baja',
  impactCop: 5_000_000,
  data: { account: 'Nequi', amount: 5_000_000, limit: 4_000_000 },
  fallbackMessage: 'Tienes $5.000.000 en Nequi sin rendir.',
};

/** Transporte simulado que devuelve un texto por ítem, repitiendo los marcadores que recibe. */
function echo(calls: LlmRequest[] = []): LlmTransport {
  return async (_config, req) => {
    calls.push(req);
    return req.items.map((it) => `Redactado ${it.ruleId}${it.data.account ? ` en ${it.data.account}` : ''}`);
  };
}

describe('anonimización', () => {
  test('los textos pasan a «nombreN» (el mismo nombre, el mismo marcador); números y fechas quedan', () => {
    const names = new Map<string, string>();
    const a = anonymize({ account: 'Nequi', amount: 5, date: '2026-12-20' }, names);
    const b = anonymize({ debt: 'Nequi', other: 'TC Rappi' }, names);
    expect(a.data).toEqual({ account: '«nombre1»', amount: 5, date: '2026-12-20' });
    expect(b.data).toEqual({ debt: '«nombre1»', other: '«nombre2»' });
    expect(restoreNames('En «nombre1» y «nombre2».', names)).toBe('En Nequi y TC Rappi.');
  });

  test('un marcador que no existe invalida el texto', () => {
    expect(restoreNames('En «nombre9».', new Map([['«nombre1»', 'Nequi']]))).toBeNull();
  });
});

describe('writeAdviceTexts', () => {
  test('redacta los consejos pendientes sin enviar nombres y los guarda', async () => {
    syncActiveAdvice(db, snapshotId, [c01, c06]);
    const calls: LlmRequest[] = [];
    expect(await writeAdviceTexts(db, { config, transport: echo(calls) })).toBe(2);

    expect(JSON.stringify(calls[0])).not.toContain('Nequi');
    expect(calls[0].items.map((i) => i.ruleId)).toEqual(['C01', 'C06']);
    const byRule = Object.fromEntries(listActiveAdvice(db).map((a) => [a.ruleId, adviceText(a)]));
    expect(byRule).toEqual({ C01: 'Redactado C01', C06: 'Redactado C06 en Nequi' });

    // ya redactados: no vuelve a llamar
    expect(await writeAdviceTexts(db, { config, transport: echo(calls) })).toBe(0);
    expect(calls).toHaveLength(1);
  });

  test('si cambian los datos del consejo, vuelve al mensaje modelo y se redacta de nuevo', async () => {
    syncActiveAdvice(db, snapshotId, [c01]);
    await writeAdviceTexts(db, { config, transport: echo() });
    syncActiveAdvice(db, snapshotId, [{ ...c01, data: { ...c01.data, months: 2 }, fallbackMessage: 'Tu liquidez cubre 2 meses.' }]);
    expect(adviceText(listActiveAdvice(db)[0])).toBe('Tu liquidez cubre 2 meses.');
    // misma data: conserva la redacción
    await writeAdviceTexts(db, { config, transport: echo() });
    syncActiveAdvice(db, snapshotId, [{ ...c01, data: { ...c01.data, months: 2 }, fallbackMessage: 'Tu liquidez cubre 2 meses.' }]);
    expect(adviceText(listActiveAdvice(db)[0])).toBe('Redactado C01');
  });

  test('sin proxy configurado no llama', async () => {
    syncActiveAdvice(db, snapshotId, [c01]);
    const calls: LlmRequest[] = [];
    expect(await writeAdviceTexts(db, { config: null, transport: echo(calls) })).toBe(0);
    expect(calls).toHaveLength(0);
  });

  test('si el proxy falla se queda el mensaje modelo y no reintenta durante un rato', async () => {
    syncActiveAdvice(db, snapshotId, [c01]);
    let now = 1_000;
    let calls = 0;
    const failing: LlmTransport = async () => {
      calls += 1;
      throw new LlmError('timeout');
    };
    expect(await writeAdviceTexts(db, { config, transport: failing, now: () => now })).toBe(0);
    expect(adviceText(listActiveAdvice(db)[0])).toBe(c01.fallbackMessage);
    now += RETRY_AFTER_MS - 1;
    await writeAdviceTexts(db, { config, transport: failing, now: () => now });
    expect(calls).toBe(1);
    now += 1;
    expect(await writeAdviceTexts(db, { config, transport: echo(), now: () => now })).toBe(1);
  });

  test('si el modelo devuelve otra cantidad de textos no guarda nada', async () => {
    syncActiveAdvice(db, snapshotId, [c01, c06]);
    const short: LlmTransport = async () => ['uno'];
    expect(await writeAdviceTexts(db, { config, transport: short })).toBe(0);
    expect(listActiveAdvice(db).every((a) => a.llmMessage === null)).toBe(true);
  });
});

describe('chat de la compra', () => {
  const ctx = makeContext({}, { emergencyMinMonths: 1, priorityGoalId: GOAL.japon });
  const input: PurchaseInput = {
    description: 'Celular',
    price: { amount: 2_200_000, currency: 'COP' },
    payment: { method: 'credito', debtId: DEBT.rappi, installments: 12 },
    kind: 'gusto',
  };
  const result = evaluatePurchase(ctx, input) as PurchaseResult;

  test('envía los números de la evaluación y la meta como marcador', () => {
    const { data, names } = anonymize(purchaseChatData(input, result), new Map(), PURCHASE_PUBLIC_KEYS);
    expect(data).toMatchObject({ semaforo: 'rojo', precio: 2_200_000, cuotas: 12, cuotaMensual: 209_311, interesesPctPrecio: 14.2 });
    expect(Object.values(data)).not.toContain('Viaje a Japón');
    expect([...names.values()]).toContain('Viaje a Japón');
  });

  test('enmascara el nombre de la meta en la pregunta y lo restaura en la respuesta', async () => {
    let sent: LlmRequest | undefined;
    const transport: LlmTransport = async (_c, req) => {
      sent = req;
      const token = Object.entries(req.items[0].data).find(([k]) => k === 'metaPrioritaria')?.[1];
      return [`Retrasa ${token} unas 19 semanas.`];
    };
    const answer = await askAboutPurchase(config, input, result, '¿Cuánto retrasa Viaje a Japón?', [], transport);
    expect(sent?.question).not.toContain('Japón');
    expect(answer).toBe('Retrasa Viaje a Japón unas 19 semanas.');
  });
});
