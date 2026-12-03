// Redacción natural con el LLM (M7 y chat de M8, docs/arquitectura.md §6.1 y §7).
// Nunca bloquea: los números y los mensajes modelo ya están en pantalla; si el proxy falla, se quedan.
// Privacidad: solo se envían los valores que la regla necesita, y los nombres (cuentas, deudas,
// metas, provisiones) viajan como marcadores «nombreN» que se reemplazan de vuelta en el dispositivo.
import { getSetting, listActiveAdvice, setAdviceLlmMessage, type AppDb } from '@/data/repositories';
import { SEVERITY_RANK } from '@/domain/advice/rule';
import type { PurchaseInput, PurchaseResult } from '@/domain/purchase';
import {
  getLlmToken,
  sendToProxy,
  type LlmConfig,
  type LlmRequest,
  type LlmScalar,
  type LlmTransport,
} from '@/services/llm-client';

/** máximo de consejos por solicitud (el proxy acepta hasta 10) */
export const ADVICE_BATCH = 10;
/** después de un fallo, no se reintenta la redacción automática durante este tiempo */
export const RETRY_AFTER_MS = 10 * 60_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reemplaza los textos por marcadores «nombreN»; `names` sirve para restaurarlos. Quedan tal cual
 * los números, las fechas y las claves de `publicKeys` (valores que no identifican nada).
 */
export function anonymize(
  data: Record<string, unknown>,
  names: Map<string, string> = new Map(),
  publicKeys: ReadonlySet<string> = new Set(),
): { data: Record<string, LlmScalar>; names: Map<string, string> } {
  const out: Record<string, LlmScalar> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value;
    } else if (typeof value === 'string') {
      if (ISO_DATE.test(value) || publicKeys.has(key)) {
        out[key] = value;
        continue;
      }
      const existing = [...names].find(([, v]) => v === value)?.[0];
      const token = existing ?? `«nombre${names.size + 1}»`;
      names.set(token, value);
      out[key] = token;
    }
  }
  return { data: out, names };
}

/** Devuelve los nombres reales; null si el texto trae marcadores desconocidos (el modelo los inventó). */
export function restoreNames(text: string, names: Map<string, string>): string | null {
  let result = text;
  for (const [token, value] of names) result = result.split(token).join(value);
  return /«nombre\d+»/.test(result) ? null : result.trim();
}

export async function getLlmConfig(db: AppDb): Promise<LlmConfig | null> {
  const url = getSetting(db, 'llmProxyUrl');
  if (!url || !getSetting(db, 'llmEnabled')) return null;
  const token = await getLlmToken();
  return token ? { url, token } : null;
}

interface Deps {
  transport?: LlmTransport;
  /** para los tests; si no, se lee de Ajustes y Secure Store */
  config?: LlmConfig | null;
  now?: () => number;
}

let lastFailureAt = -Infinity;
let inFlight: Promise<number> | null = null;

/** Para los tests: olvida el último fallo. */
export function resetLlmBackoff() {
  lastFailureAt = -Infinity;
}

/**
 * Pide la redacción de los consejos activos que aún no la tienen y la guarda.
 * Devuelve cuántos consejos quedaron redactados (0 si no hay proxy, nada pendiente o falló).
 */
export function writeAdviceTexts(db: AppDb, deps: Deps = {}): Promise<number> {
  inFlight ??= run(db, deps).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function run(db: AppDb, deps: Deps): Promise<number> {
  const now = deps.now ?? Date.now;
  if (now() - lastFailureAt < RETRY_AFTER_MS) return 0;
  const pending = listActiveAdvice(db)
    .filter((a) => a.llmMessage === null)
    .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.impactCop - a.impactCop)
    .slice(0, ADVICE_BATCH);
  if (!pending.length) return 0;
  const config = deps.config !== undefined ? deps.config : await getLlmConfig(db);
  if (!config) return 0;

  const names = new Map<string, string>();
  const request: LlmRequest = {
    kind: 'advice',
    items: pending.map((a) => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(a.dataJson) as Record<string, unknown>;
      } catch {
        // sin datos legibles el modelo igual recibe la regla
      }
      return { ruleId: a.ruleId, data: anonymize(data, names).data };
    }),
  };

  try {
    const texts = await (deps.transport ?? sendToProxy)(config, request);
    if (texts.length !== pending.length) throw new Error('cantidad de textos distinta');
    let saved = 0;
    pending.forEach((a, i) => {
      const text = restoreNames(texts[i], names);
      // solo si el consejo no cambió mientras se esperaba la respuesta
      if (text && setAdviceLlmMessage(db, a.id, text, a.dataJson)) saved += 1;
    });
    return saved;
  } catch {
    lastFailureAt = now();
    return 0;
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** claves del chat que no son nombres: el semáforo, el tipo, el medio y lo que se quiere comprar */
export const PURCHASE_PUBLIC_KEYS: ReadonlySet<string> = new Set(['semaforo', 'tipo', 'medio', 'compra']);

/** Datos de la evaluación que recibe el chat: números calculados, sin saldos completos. */
export function purchaseChatData(input: PurchaseInput, result: PurchaseResult): Record<string, unknown> {
  const data: Record<string, unknown> = {
    semaforo: result.light,
    tipo: input.kind,
    precio: result.priceCop,
    medio: input.payment.method === 'contado' ? 'contado' : 'tarjeta o crédito',
  };
  if (input.description) data.compra = input.description.slice(0, 80);
  if (input.payment.method === 'credito') {
    data.cuotas = input.payment.installments;
    if (input.payment.interestFree) data.sinIntereses = true;
    data.cuotaMensual = Math.round(result.installmentAmount ?? 0);
    data.intereses = Math.round(result.interest);
    data.interesesPctPrecio = Math.round(result.interestShare * 1000) / 10;
  }
  if (result.cushionAfter !== null) {
    data.colchonMesesDespues = Math.round(result.cushionAfter * 10) / 10;
    const colchon = result.reasons.find((r) => r.code === 'colchon');
    if (colchon?.code === 'colchon') data.colchonMinimo = colchon.minMonths;
  }
  if (result.delayWeeks !== null && result.priorityGoalName) {
    data.metaPrioritaria = result.priorityGoalName;
    data.retrasoSemanas = Math.round(result.delayWeeks * 10) / 10;
  }
  const provision = result.nearProvisions[0];
  if (provision) {
    data.provisionCercana = provision.concept;
    data.provisionFecha = provision.dueDate;
    data.provisionFaltante = provision.annualAmount - provision.savedAmount;
  }
  return data;
}

/** Pregunta de seguimiento sobre una compra ya evaluada. Lanza LlmError si el proxy falla. */
export async function askAboutPurchase(
  config: LlmConfig,
  input: PurchaseInput,
  result: PurchaseResult,
  question: string,
  history: ChatTurn[],
  transport: LlmTransport = sendToProxy,
): Promise<string> {
  const { data, names } = anonymize(purchaseChatData(input, result), new Map(), PURCHASE_PUBLIC_KEYS);
  // la pregunta y el historial también pasan por los marcadores
  const mask = (text: string) => {
    let masked = text;
    for (const [token, value] of names) masked = masked.split(value).join(token);
    return masked;
  };
  const [answer] = await transport(config, {
    kind: 'chat',
    items: [{ ruleId: 'M8', data }],
    question: mask(question.trim()).slice(0, 500),
    history: history.slice(-10).map((t) => ({ role: t.role, text: mask(t.text).slice(0, 1500) })),
  });
  return restoreNames(answer ?? '', names) ?? (answer ?? '').replace(/«nombre\d+»/g, 'tu meta');
}
