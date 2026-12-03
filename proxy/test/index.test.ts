import { describe, expect, test, vi } from 'vitest';

import {
  buildUserMessage,
  handleRequest,
  isAuthorized,
  ProxyError,
  RateLimiter,
  RequestSchema,
  type Env,
  type Generate,
} from '../src/index';

const env: Env = { ANTHROPIC_API_KEY: 'sk-test', APP_TOKENS: 'tok-a, tok-b' };

const adviceBody = {
  kind: 'advice',
  items: [
    { ruleId: 'C01', data: { months: 1.5, min: 4, missingCop: 24_400_000 } },
    { ruleId: 'C02', data: { card: '«nombre1»', from: 900_000, to: 1_200_000 } },
  ],
  locale: 'es-CO',
};

function post(body: unknown, token = 'tok-a', path = '/v1/advice-text') {
  return new Request(`https://proxy.test${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const fixed = (texts: string[]): Generate => vi.fn(async () => texts);
const fresh = () => ({ limiter: new RateLimiter() });

describe('auth', () => {
  test('acepta cualquiera de los tokens configurados', () => {
    expect(isAuthorized('Bearer tok-b', 'tok-a, tok-b')).toBe(true);
    expect(isAuthorized('Bearer tok-c', 'tok-a, tok-b')).toBe(false);
    expect(isAuthorized(null, 'tok-a')).toBe(false);
    expect(isAuthorized('tok-a', 'tok-a')).toBe(false);
  });

  test('401 sin token válido y sin llamar al modelo', async () => {
    const generate = fixed(['x']);
    const res = await handleRequest(post(adviceBody, 'otro'), env, { generate, ...fresh() });
    expect(res.status).toBe(401);
    expect(generate).not.toHaveBeenCalled();
  });

  test('401 si el Worker no tiene tokens configurados', async () => {
    const res = await handleRequest(post(adviceBody), { ...env, APP_TOKENS: '' }, { generate: fixed(['x']), ...fresh() });
    expect(res.status).toBe(401);
  });
});

describe('contrato', () => {
  test('advice: un texto por ítem', async () => {
    const res = await handleRequest(post(adviceBody), env, { generate: fixed(['uno', 'dos']), ...fresh() });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ texts: ['uno', 'dos'] });
  });

  test('502 si el modelo devuelve otra cantidad de textos', async () => {
    const res = await handleRequest(post(adviceBody), env, { generate: fixed(['solo uno']), ...fresh() });
    expect(res.status).toBe(502);
  });

  test('chat sin pregunta → 400', async () => {
    const res = await handleRequest(post({ kind: 'chat', items: [{ ruleId: 'M8', data: { light: 'rojo' } }] }), env, {
      generate: fixed(['x']),
      ...fresh(),
    });
    expect(res.status).toBe(400);
  });

  test('rechaza JSON inválido, textos largos y rutas o métodos desconocidos', async () => {
    const deps = { generate: fixed(['x']), ...fresh() };
    expect((await handleRequest(post('{no es json'), env, deps)).status).toBe(400);
    const long = { kind: 'advice', items: [{ ruleId: 'C06', data: { cuenta: 'x'.repeat(200) } }] };
    expect((await handleRequest(post(long), env, deps)).status).toBe(400);
    expect((await handleRequest(post(adviceBody, 'tok-a', '/otra'), env, deps)).status).toBe(404);
    expect((await handleRequest(new Request('https://proxy.test/v1/advice-text'), env, deps)).status).toBe(405);
    expect((await handleRequest(new Request('https://proxy.test/health'), env, deps)).status).toBe(200);
  });

  test('un rechazo del modelo se devuelve como 502 para que la app use el mensaje modelo', async () => {
    const generate: Generate = async () => {
      throw new ProxyError(502, 'refusal');
    };
    const res = await handleRequest(post(adviceBody), env, { generate, ...fresh() });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'refusal' });
  });

  test('un error inesperado es 500 sin detalles', async () => {
    const generate: Generate = async () => {
      throw new Error('boom con datos');
    };
    const res = await handleRequest(post(adviceBody), env, { generate, ...fresh() });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal' });
  });
});

describe('límite de solicitudes', () => {
  test('429 al pasar el límite por hora; la ventana se reinicia', async () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    const limited = { ...env, RATE_LIMIT_PER_HOUR: '2' };
    const deps = { generate: fixed(['a', 'b']), limiter };
    expect((await handleRequest(post(adviceBody), limited, deps)).status).toBe(200);
    expect((await handleRequest(post(adviceBody), limited, deps)).status).toBe(200);
    expect((await handleRequest(post(adviceBody), limited, deps)).status).toBe(429);
    // otro token tiene su propio límite
    expect((await handleRequest(post(adviceBody, 'tok-b'), limited, deps)).status).toBe(200);
    now = 3_600_000;
    expect((await handleRequest(post(adviceBody), limited, deps)).status).toBe(200);
  });
});

describe('prompt', () => {
  test('incluye los datos y la cantidad de textos esperada; los nombres van como «marcadores»', () => {
    const msg = buildUserMessage(RequestSchema.parse(adviceBody));
    expect(msg).toContain('(2 textos)');
    expect(msg).toContain('"missingCop":24400000');
    expect(msg).toContain('«nombre1»');
  });

  test('chat incluye la pregunta', () => {
    const msg = buildUserMessage(
      RequestSchema.parse({ kind: 'chat', items: [{ ruleId: 'M8', data: { light: 'rojo' } }], question: '¿Y si espero un mes?' }),
    );
    expect(msg).toContain('Pregunta: ¿Y si espero un mes?');
  });
});
