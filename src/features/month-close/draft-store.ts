// Borrador del cierre de mes (pantallas.md §4.2): si sales y vuelves el mismo día, retomas donde ibas.
import { create } from 'zustand';

/** Clave de una fila: 'a:{id}' para cuentas, 'd:{id}' para deudas. */
export type RowKey = `a:${number}` | `d:${number}`;

interface DraftState {
  /** día del borrador (ISO); si cambia, el borrador se descarta */
  date: string | null;
  /** texto escrito en cada fila; sin entrada = saldo anterior */
  values: Partial<Record<RowKey, string>>;
  /** aporte de cuentas volátiles: null = "No", texto = "Sí" con ese monto */
  contributions: Record<number, string | null>;
  /** TRM escrita a mano; null = la de la API */
  trm: string | null;
  /** cambios grandes ya confirmados */
  confirmed: Partial<Record<RowKey, boolean>>;
  /** gastos fijos marcados como ya pagados (por id de obligación) */
  paid: Record<number, boolean>;
  start: (date: string) => void;
  setValue: (key: RowKey, text: string) => void;
  setContribution: (accountId: number, text: string | null) => void;
  setTrm: (text: string | null) => void;
  confirm: (key: RowKey) => void;
  setPaid: (obligationId: number, paid: boolean) => void;
  payAll: (obligationIds: number[]) => void;
  reset: () => void;
}

const empty = { date: null, values: {}, contributions: {}, trm: null, confirmed: {}, paid: {} };

export const useMonthCloseDraft = create<DraftState>()((set, get) => ({
  ...empty,
  start: (date) => {
    if (get().date !== date) set({ ...empty, date });
  },
  setValue: (key, text) =>
    set((s) => ({ values: { ...s.values, [key]: text }, confirmed: { ...s.confirmed, [key]: false } })),
  setContribution: (accountId, text) => set((s) => ({ contributions: { ...s.contributions, [accountId]: text } })),
  setTrm: (trm) => set({ trm }),
  confirm: (key) => set((s) => ({ confirmed: { ...s.confirmed, [key]: true } })),
  setPaid: (obligationId, paid) => set((s) => ({ paid: { ...s.paid, [obligationId]: paid } })),
  payAll: (ids) => set((s) => ({ paid: { ...s.paid, ...Object.fromEntries(ids.map((id) => [id, true])) } })),
  reset: () => set(empty),
}));
