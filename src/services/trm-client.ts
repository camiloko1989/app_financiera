// TRM del día desde datos abiertos (datos.gov.co, dataset 32sa-8pi3 "TRM histórica").
// Solo trae el dato: la caché y el respaldo manual viven en application/trm.ts.

export const TRM_URL =
  'https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=1';

export const TRM_TIMEOUT_MS = 8_000;

export interface TrmQuote {
  /** centavos de peso por USD */
  cents: number;
  /** fecha desde la que rige (ISO 'YYYY-MM-DD') */
  date: string;
}

export type TrmFetcher = () => Promise<TrmQuote>;

/** Lee la respuesta del dataset: `[{ valor: "3495.77", vigenciadesde: "2026-12-01T00:00:00.000", ... }]`. */
export function parseTrmResponse(body: unknown): TrmQuote {
  const row = Array.isArray(body) ? body[0] : undefined;
  const valor = Number(row?.valor);
  const date = typeof row?.vigenciadesde === 'string' ? row.vigenciadesde.slice(0, 10) : '';
  if (!Number.isFinite(valor) || valor <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Respuesta de TRM inválida');
  }
  return { cents: Math.round(valor * 100), date };
}

export const fetchTrm: TrmFetcher = async () => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRM_TIMEOUT_MS);
  try {
    const res = await fetch(TRM_URL, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`TRM: HTTP ${res.status}`);
    return parseTrmResponse(await res.json());
  } finally {
    clearTimeout(timer);
  }
};
