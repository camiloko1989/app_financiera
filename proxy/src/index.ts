// Proxy del LLM (docs/arquitectura.md §7): recibe números ya calculados, arma el prompt y devuelve texto.
// No guarda nada. La llave de la API vive como secreto del Worker; la app se autentica con un token.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

export interface Env {
  /** secreto: llave de la API de Claude */
  ANTHROPIC_API_KEY: string;
  /** secreto: tokens de instalación aceptados, separados por coma */
  APP_TOKENS: string;
  /** modelo; por defecto uno rápido y económico */
  MODEL?: string;
  /** solicitudes por token y por hora (por instancia del Worker) */
  RATE_LIMIT_PER_HOUR?: string;
}

export const DEFAULT_MODEL = 'claude-haiku-5-5';
const DEFAULT_RATE_LIMIT = 60;

// ---------- Contrato ----------

const scalar = z.union([z.number().finite(), z.string().max(80)]);

export const RequestSchema = z.object({
  kind: z.enum(['advice', 'purchase', 'chat']),
  items: z
    .array(z.object({ ruleId: z.string().max(10), data: z.record(z.string().max(40), scalar) }))
    .min(1)
    .max(10),
  question: z.string().min(1).max(500).optional(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1500) }))
    .max(10)
    .optional(),
  locale: z.literal('es-CO').default('es-CO'),
});

export type TextRequest = z.infer<typeof RequestSchema>;

const OutputSchema = z.object({ texts: z.array(z.string()) });

/** Genera los textos; se inyecta en los tests. */
export type Generate = (req: TextRequest, env: Env) => Promise<string[]>;

// ---------- Prompt ----------

export const SYSTEM_PROMPT = `Eres el redactor de una app de finanzas personales para un hogar en Colombia.
Escribes en español de Colombia, en segunda persona (tú), con tono directo, cálido y sin rodeos.

Reglas:
- Solo usas los números que recibes. No calculas, no estimas ni inventas cifras nuevas.
- Los montos ya vienen en pesos colombianos (COP); escríbelos con punto de miles: $1.240.000.
- Los textos entre «» (por ejemplo «nombre1») son nombres privados: cópialos tal cual, sin cambiarlos.
- No recomiendas productos de inversión, bancos ni entidades específicas. Es educación financiera, no asesoría.
- Cada texto es breve: máximo 2 frases y 45 palabras.`;

const RULE_HINTS: Record<string, string> = {
  C01: 'fondo de emergencia por debajo del mínimo (months = meses que cubre, min = mínimo, missingCop = faltante)',
  C02: 'tarjeta de crédito creciendo o alta frente al ingreso',
  C03: 'ahorro real del mes por debajo del plan',
  C04: 'cuotas de deuda altas frente al ingreso',
  C05: 'provisión anual atrasada (impuestos, SOAT, etc.)',
  C06: 'plata quieta en una cuenta sin rendimiento',
  C07: 'CDT por vencer',
  C08: 'meta atrasada al ritmo actual de aporte',
  C09: 'deuda informal sin movimiento',
  M8: 'evaluación de una compra con semáforo (rojo, amarillo, verde)',
};

export function buildUserMessage(req: TextRequest): string {
  const items = req.items
    .map((it, i) => `${i + 1}. [${it.ruleId}] ${RULE_HINTS[it.ruleId] ?? ''}\n   datos: ${JSON.stringify(it.data)}`)
    .join('\n');
  switch (req.kind) {
    case 'advice':
      return `Redacta un consejo por cada ítem, en el mismo orden (${req.items.length} textos). Cada uno dice qué pasa, con su número, y qué hacer.\n\n${items}`;
    case 'purchase':
      return `Explica en un solo texto el resultado de esta evaluación de compra y el costo de oportunidad.\n\n${items}`;
    case 'chat':
      return `Resultado de la evaluación de compra (calculado por la app):\n${items}\n\nResponde en un solo texto la pregunta del usuario usando solo estos datos. Si la pregunta pide algo que los datos no dicen, dilo y sugiere qué revisar en la app.\n\nPregunta: ${req.question ?? ''}`;
  }
}

export const generateWithClaude: Generate = async (req, env) => {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 20_000 });
  const history: Anthropic.MessageParam[] = (req.history ?? []).map((h) => ({ role: h.role, content: h.text }));
  // la conversación debe empezar con el usuario
  while (history.length && history[0].role !== 'user') history.shift();
  const response = await client.messages.parse({
    model: env.MODEL || DEFAULT_MODEL,
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    output_config: { effort: 'low', format: zodOutputFormat(OutputSchema) },
    messages: [...history, { role: 'user', content: buildUserMessage(req) }],
  });
  if (response.stop_reason === 'refusal') throw new ProxyError(502, 'refusal');
  if (response.stop_reason === 'max_tokens') throw new ProxyError(502, 'truncated');
  const texts = response.parsed_output?.texts;
  if (!texts) throw new ProxyError(502, 'bad_output');
  return texts.map((t) => t.trim());
};

// ---------- HTTP ----------

export class ProxyError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

/** Comparación en tiempo constante para no filtrar el token por tiempos. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isAuthorized(header: string | null, tokens: string): boolean {
  const token = header?.match(/^Bearer\s+(.+)$/)?.[1]?.trim();
  if (!token) return false;
  return tokens
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .some((t) => safeEqual(t, token));
}

/** Límite por token y por hora. Vive en la memoria de la instancia: es un freno, no una garantía. */
export class RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();
  constructor(private now: () => number = Date.now) {}

  allow(key: string, limit: number): boolean {
    const t = this.now();
    const w = this.windows.get(key);
    if (!w || t - w.start >= 3_600_000) {
      this.windows.set(key, { start: t, count: 1 });
      return true;
    }
    if (w.count >= limit) return false;
    w.count += 1;
    return true;
  }
}

const limiter = new RateLimiter();

export async function handleRequest(
  request: Request,
  env: Env,
  deps: { generate?: Generate; limiter?: RateLimiter } = {},
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/health') return json(200, { ok: true });
  if (url.pathname !== '/v1/advice-text') return json(404, { error: 'not_found' });
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const auth = request.headers.get('authorization');
  if (!env.APP_TOKENS || !isAuthorized(auth, env.APP_TOKENS)) return json(401, { error: 'unauthorized' });

  const limit = Number(env.RATE_LIMIT_PER_HOUR) || DEFAULT_RATE_LIMIT;
  if (!(deps.limiter ?? limiter).allow(auth!, limit)) return json(429, { error: 'rate_limited' });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return json(400, { error: 'invalid_request' });
  const req = parsed.data;
  if (req.kind === 'chat' && !req.question) return json(400, { error: 'missing_question' });

  try {
    const texts = await (deps.generate ?? generateWithClaude)(req, env);
    const expected = req.kind === 'advice' ? req.items.length : 1;
    if (texts.length !== expected || texts.some((t) => !t)) return json(502, { error: 'bad_output' });
    return json(200, { texts });
  } catch (e) {
    if (e instanceof ProxyError) return json(e.status, { error: e.code });
    if (e instanceof Anthropic.RateLimitError) return json(503, { error: 'upstream_rate_limited' });
    if (e instanceof Anthropic.AuthenticationError) return json(502, { error: 'upstream_auth' });
    if (e instanceof Anthropic.APIConnectionError) return json(504, { error: 'upstream_unreachable' });
    if (e instanceof Anthropic.APIError) return json(502, { error: 'upstream_error' });
    return json(500, { error: 'internal' });
  }
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
};
