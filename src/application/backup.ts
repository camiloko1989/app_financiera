// Backup (docs/arquitectura.md §4.2 exportBackup / importBackup): la base completa como JSON cifrado.
// El destino (compartir el archivo, Drive, correo) lo elige el usuario desde la hoja de compartir.
import { getTableName } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import journal from '@/data/migrations/meta/_journal.json';
import { getSetting, updateSetting, type AppDb } from '@/data/repositories';
import * as schema from '@/data/schema';
import {
  BackupError,
  decryptBackup,
  encryptBackup,
  parseBackupFile,
  type RandomBytes,
} from '@/services/backup-crypto';

/** Versión del esquema = migraciones aplicadas. Un backup de un esquema más nuevo no se importa. */
export const SCHEMA_VERSION = journal.entries.length;

/** Tablas en orden de llaves foráneas: se insertan en este orden y se borran al revés. */
const TABLES: SQLiteTable[] = [
  schema.member,
  schema.income,
  schema.account,
  schema.snapshot,
  schema.accountBalance,
  schema.debt,
  schema.debtBalance,
  schema.obligation,
  schema.snapshotPendingObligation,
  schema.proratedExpense,
  schema.provision,
  schema.goal,
  schema.goalAccount,
  schema.advice,
  schema.bigExpense,
  schema.purchaseQuery,
  schema.setting,
];

export interface BackupPayload {
  schemaVersion: number;
  tables: Record<string, Record<string, unknown>[]>;
}

export function serializeDatabase(db: AppDb): BackupPayload {
  const tables: BackupPayload['tables'] = {};
  for (const t of TABLES) tables[getTableName(t)] = db.select().from(t).all() as Record<string, unknown>[];
  return { schemaVersion: SCHEMA_VERSION, tables };
}

/** Reemplaza todos los datos por los del backup, en una transacción (o todo o nada). */
export function restoreDatabase(db: AppDb, payload: BackupPayload): { rows: number } {
  if (!payload || typeof payload !== 'object' || typeof payload.tables !== 'object') {
    throw new BackupError('datos', 'El backup no tiene datos legibles');
  }
  if (payload.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('version', 'Este backup es de una versión más nueva de la app. Actualiza la app primero.');
  }
  return db.transaction((tx) => {
    for (const t of [...TABLES].reverse()) tx.delete(t).run();
    let rows = 0;
    for (const t of TABLES) {
      // un backup de un esquema anterior puede no traer tablas nuevas: quedan vacías
      for (const row of payload.tables[getTableName(t)] ?? []) {
        tx.insert(t).values(row as never).run();
        rows += 1;
      }
    }
    return { rows };
  });
}

/** Texto del archivo de backup cifrado. Marca la fecha del último backup. */
export async function exportBackup(
  db: AppDb,
  passphrase: string,
  random: RandomBytes,
  opts: { now?: Date; iterations?: number } = {},
): Promise<string> {
  const now = opts.now ?? new Date();
  const previous = getSetting(db, 'lastBackupAt');
  // la fecha va dentro del backup: al restaurarlo, Ajustes muestra cuándo se hizo
  updateSetting(db, 'lastBackupAt', now.toISOString());
  try {
    const payload = serializeDatabase(db);
    const file = await encryptBackup(JSON.stringify(payload), passphrase, random, { now, iterations: opts.iterations });
    return JSON.stringify(file);
  } catch (e) {
    updateSetting(db, 'lastBackupAt', previous);
    throw e;
  }
}

/** Descifra y restaura. Lanza BackupError con un mensaje para el usuario si algo falla. */
export async function importBackup(db: AppDb, fileText: string, passphrase: string): Promise<{ rows: number }> {
  const file = parseBackupFile(fileText);
  const plain = await decryptBackup(file, passphrase);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(plain) as BackupPayload;
  } catch {
    throw new BackupError('datos', 'El backup no tiene datos legibles');
  }
  return restoreDatabase(db, payload);
}

/** Nombre del archivo: app-financiera-2026-12-02.backup.json */
export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `app-financiera-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.backup.json`;
}
