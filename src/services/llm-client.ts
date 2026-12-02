// Cliente del proxy del LLM (docs/arquitectura.md §4.4 y §7). Solo transporta: qué se envía
// (y qué no) lo decide application/llm.ts. Si falla, la UI usa los mensajes modelo.
import * as SecureStore from 'expo-secure-store';

export const LLM_TIMEOUT_MS = 8_000;
const TOKEN_KEY = 'llm-proxy-token';

export type LlmKind = 'advice' | 'purchase' | 'chat';
export type LlmScalar = number | string;

export interface LlmRequest {
  kind: LlmKind;
  items: { ruleId: string; data: Record<string, LlmScalar> }[];
  question?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
}

export interface LlmConfig {
  url: string;
  token: string;
}

export class LlmError extends Error {
  constructor(
    message: string,
    /** código HTTP o 0 si no hubo respuesta */
    readonly status = 0,
  ) {
    super(message);
  }
}

/** Envía una solicitud al proxy; recibe los textos o lanza LlmError. */
export type LlmTransport = (config: LlmConfig, request: LlmRequest) => Promise<string[]>;

/** `https://x.workers.dev` o `https://x.workers.dev/` → `https://x.workers.dev/v1/advice-text`. */
export function endpointFor(url: string): string {
  return `${url.trim().replace(/\/+$/, '')}/v1/advice-text`;
}

export const sendToProxy: LlmTransport = async (config, request) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(endpointFor(config.url), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ ...request, locale: 'es-CO' }),
    });
    const body = (await res.json().catch(() => null)) as { texts?: unknown; error?: unknown } | null;
    if (!res.ok) throw new LlmError(typeof body?.error === 'string' ? body.error : `HTTP ${res.status}`, res.status);
    const texts = body?.texts;
    if (!Array.isArray(texts) || texts.some((t) => typeof t !== 'string')) throw new LlmError('bad_output', res.status);
    return texts as string[];
  } catch (e) {
    if (e instanceof LlmError) throw e;
    throw new LlmError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
};

/** Comprueba que el proxy responde (sin gastar llamadas al modelo). */
export async function checkProxyHealth(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch(`${url.trim().replace(/\/+$/, '')}/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Token de instalación (Secure Store) ----------

export async function getLlmToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setLlmToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function deleteLlmToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
