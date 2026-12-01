// Casos de uso del onboarding (M1) y del alta de cuentas y deudas (M2, M3).
import {
  createAccount,
  createDebt,
  ensureEmergencyGoal,
  getAccount,
  getDebt,
  getLatestSnapshot,
  getPrimaryMember,
  getSetting,
  listAccounts,
  listIncomes,
  removeAccount,
  removeDebt,
  setOpeningAccountBalance,
  setOpeningDebtBalance,
  updateAccount,
  updateDebt,
  updateSetting,
  type AccountInput,
  type AccountRow,
  type AppDb,
  type DebtInput,
  type DebtRow,
} from '@/data/repositories';
import type { Liquidity } from '@/domain/types';

import { todayIso } from './context';

export interface OnboardingStatus {
  completed: boolean;
  hasIncome: boolean;
  hasAccount: boolean;
  /** RF-1.2: ingresos y al menos una cuenta son obligatorios */
  canFinish: boolean;
}

export function getOnboardingStatus(db: AppDb): OnboardingStatus {
  const hasIncome = listIncomes(db).length > 0;
  const hasAccount = listAccounts(db).length > 0;
  return {
    completed: getSetting(db, 'onboardingCompleted'),
    hasIncome,
    hasAccount,
    canFinish: hasIncome && hasAccount,
  };
}

/**
 * Por defecto cuentan como liquidez las cuentas `inmediata` del miembro principal
 * o compartidas (D4). Se puede cambiar por cuenta en Ajustes.
 */
export function defaultCountsAsLiquidity(
  liquidity: Liquidity,
  ownerMemberId: number | null | undefined,
  primaryMemberId: number | undefined,
): boolean {
  if (liquidity !== 'inmediata') return false;
  return ownerMemberId == null || ownerMemberId === primaryMemberId;
}

/** Datos que pide el formulario de cuenta; `countsAsLiquidity` se deduce si no llega. */
export type AccountForm = Omit<AccountInput, 'countsAsLiquidity'> & { countsAsLiquidity?: boolean };

export interface BalanceInput {
  /** saldo en la moneda de la cuenta o deuda (COP en pesos, USD en centavos) */
  balance: number;
  /** TRM en centavos; obligatoria si el saldo está en USD y el snapshot aún no tiene TRM */
  trmCents?: number;
  date?: string;
}

/** ¿Hay que pedir la TRM para guardar un saldo en esta moneda? */
export function needsTrm(db: AppDb, currency: 'COP' | 'USD'): boolean {
  if (currency !== 'USD') return false;
  const latest = getLatestSnapshot(db);
  return !latest || latest.trmCents === 0;
}

function balanceOptions(db: AppDb, currency: 'COP' | 'USD', input: BalanceInput) {
  if (needsTrm(db, currency) && !input.trmCents) {
    throw new Error('Falta la TRM para registrar un saldo en dólares');
  }
  return {
    date: input.date ?? todayIso(),
    trmCents: input.trmCents,
    audit: getSetting(db, 'onboardingCompleted'),
  };
}

export function saveAccount(
  db: AppDb,
  form: AccountForm,
  opening: BalanceInput | null,
  id?: number,
): AccountRow {
  return db.transaction((tx) => {
    const countsAsLiquidity =
      form.countsAsLiquidity ??
      defaultCountsAsLiquidity(form.liquidity, form.ownerMemberId, getPrimaryMember(tx)?.id);
    const data: AccountInput = {
      ...form,
      countsAsLiquidity,
      maturityDate: form.liquidity === 'con_fecha' ? form.maturityDate : null,
    };
    let row: AccountRow;
    if (id === undefined) {
      row = createAccount(tx, data);
    } else {
      updateAccount(tx, id, data);
      row = getAccount(tx, id)!;
    }
    if (opening) setOpeningAccountBalance(tx, row.id, opening.balance, balanceOptions(tx, row.currency, opening));
    return row;
  });
}

export function saveDebt(db: AppDb, form: DebtInput, opening: BalanceInput | null, id?: number): DebtRow {
  return db.transaction((tx) => {
    // Las deudas informales no llevan tasa, cuota ni plazo (D5).
    const data: DebtInput =
      form.kind === 'informal'
        ? { ...form, rateBps: null, rateUnit: null, installment: null, termMonths: null }
        : { ...form, rateUnit: form.rateBps == null ? null : (form.rateUnit ?? 'EM') };
    let row: DebtRow;
    if (id === undefined) {
      row = createDebt(tx, data);
    } else {
      updateDebt(tx, id, data);
      row = getDebt(tx, id)!;
    }
    if (opening) setOpeningDebtBalance(tx, row.id, opening.balance, balanceOptions(tx, row.currency, opening));
    return row;
  });
}

/** Durante el onboarding se borra con su saldo; después se archiva si ya tiene historial. */
export function deleteAccount(db: AppDb, id: number) {
  return removeAccount(db, id, { purge: !getSetting(db, 'onboardingCompleted') });
}

export function deleteDebt(db: AppDb, id: number) {
  return removeDebt(db, id, { purge: !getSetting(db, 'onboardingCompleted') });
}

/** Cierra el asistente: crea la meta del fondo de emergencia y marca el onboarding como hecho. */
export function completeOnboarding(db: AppDb): void {
  const status = getOnboardingStatus(db);
  if (!status.canFinish) {
    throw new Error('Para terminar necesitas al menos un ingreso y una cuenta');
  }
  db.transaction((tx) => {
    ensureEmergencyGoal(tx);
    updateSetting(tx, 'onboardingCompleted', true);
  });
}
