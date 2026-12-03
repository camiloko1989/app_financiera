import { randomBytes } from 'crypto';

import { backupFileName, exportBackup, importBackup, restoreDatabase, SCHEMA_VERSION, serializeDatabase } from '@/application/backup';
import { completeOnboarding, saveAccount, saveDebt } from '@/application/setup';
import {
  createGoal,
  createIncome,
  createMember,
  getSetting,
  listAccounts,
  listGoals,
  listMembers,
  type AppDb,
} from '@/data/repositories';
import { BackupError, bytesToUtf8, decryptBackup, encryptBackup, parseBackupFile, utf8ToBytes } from '@/services/backup-crypto';

import { createTestDb } from '../helpers/test-db';

const random = (n: number) => new Uint8Array(randomBytes(n));
// pocas iteraciones para que los tests sean rápidos; la app usa PBKDF2_ITERATIONS
const fast = { iterations: 1_000 };
const PASS = 'frase de prueba larga';

function seed(db: AppDb) {
  const camilo = createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
  createIncome(db, { memberId: camilo.id, amount: 8_790_000, currency: 'COP', kind: 'fijo' });
  const opening = { date: '2026-12-01', trmCents: 400_000 };
  const nequi = saveAccount(db, { name: 'Nequi', currency: 'COP', liquidity: 'inmediata', ownerMemberId: camilo.id }, { balance: 5_000_000, ...opening });
  saveDebt(db, { name: 'TC Ñu', kind: 'tarjeta_credito', direction: 'debo', currency: 'COP', ownerMemberId: camilo.id }, { balance: 900_000, ...opening });
  createGoal(db, { name: 'Viaje a Japón 🇯🇵', kind: 'acumular', targetAmount: 30_000_000 }, [nequi.id]);
  completeOnboarding(db);
}

describe('cifrado', () => {
  test('UTF-8 propio igual al de la plataforma (ñ, tildes, emojis de 4 bytes)', () => {
    const text = 'Ñandú · Japón 🇯🇵 · €100 · 𝄞';
    expect(utf8ToBytes(text)).toEqual(new Uint8Array(new TextEncoder().encode(text)));
    expect(bytesToUtf8(utf8ToBytes(text))).toBe(text);
  });

  test('ida y vuelta con tildes y emojis', async () => {
    const file = await encryptBackup('{"hola":"Japón 🇯🇵"}', PASS, random, fast);
    expect(file.data).not.toContain('Japón');
    expect(await decryptBackup(parseBackupFile(JSON.stringify(file)), PASS)).toBe('{"hola":"Japón 🇯🇵"}');
  });

  test('frase equivocada o archivo alterado → error "frase"', async () => {
    const file = await encryptBackup('secreto', PASS, random, fast);
    await expect(decryptBackup(file, 'otra frase larga')).rejects.toMatchObject({ code: 'frase' });
    await expect(decryptBackup({ ...file, createdAt: '2020-01-01T00:00:00.000Z' }, PASS)).rejects.toBeInstanceOf(BackupError);
  });

  test('frase corta: no cifra', async () => {
    await expect(encryptBackup('x', 'corta', random, fast)).rejects.toMatchObject({ code: 'frase' });
  });

  test('archivos que no son backups', () => {
    expect(() => parseBackupFile('no es json')).toThrow(BackupError);
    expect(() => parseBackupFile('{"format":"otro"}')).toThrow(BackupError);
  });
});

describe('backup de la base', () => {
  test('exportar e importar en otro dispositivo deja los mismos datos', async () => {
    const source = createTestDb();
    seed(source);
    const text = await exportBackup(source, PASS, random, { ...fast, now: new Date('2026-12-02T15:00:00Z') });
    expect(getSetting(source, 'lastBackupAt')).toBe('2026-12-02T15:00:00.000Z');

    const target = createTestDb();
    const { rows } = await importBackup(target, text, PASS);
    expect(rows).toBeGreaterThan(5);
    expect(serializeDatabase(target)).toEqual(serializeDatabase(source));
    expect(getSetting(target, 'onboardingCompleted')).toBe(true);
    expect(listGoals(target).find((g) => g.name.startsWith('Viaje'))).toMatchObject({ name: 'Viaje a Japón 🇯🇵', accountIds: [listAccounts(target)[0].id] });
  });

  test('importar reemplaza los datos que había', async () => {
    const source = createTestDb();
    seed(source);
    const text = await exportBackup(source, PASS, random, fast);
    const target = createTestDb();
    createMember(target, { name: 'Otra persona', incomeProfile: 'empleado' });
    await importBackup(target, text, PASS);
    expect(listMembers(target).map((m) => m.name)).toEqual(['Camilo']);
  });

  test('con la frase equivocada no toca los datos', async () => {
    const source = createTestDb();
    seed(source);
    const text = await exportBackup(source, PASS, random, fast);
    const target = createTestDb();
    createMember(target, { name: 'Otra persona', incomeProfile: 'empleado' });
    await expect(importBackup(target, text, 'frase equivocada')).rejects.toMatchObject({ code: 'frase' });
    expect(listMembers(target).map((m) => m.name)).toEqual(['Otra persona']);
  });

  test('un backup de un esquema más nuevo se rechaza sin tocar nada', () => {
    const db = createTestDb();
    createMember(db, { name: 'Camilo', incomeProfile: 'contratista' });
    expect(() => restoreDatabase(db, { schemaVersion: SCHEMA_VERSION + 1, tables: {} })).toThrow(BackupError);
    expect(listMembers(db)).toHaveLength(1);
  });

  test('un backup de un esquema anterior sin tablas nuevas se importa', () => {
    const source = createTestDb();
    seed(source);
    const payload = serializeDatabase(source);
    delete payload.tables.purchase_query;
    const target = createTestDb();
    restoreDatabase(target, { ...payload, schemaVersion: SCHEMA_VERSION - 1 });
    expect(listMembers(target)).toHaveLength(1);
  });

  test('nombre del archivo', () => {
    expect(backupFileName(new Date(2026, 11, 2))).toBe('app-financiera-2026-12-02.backup.json');
  });
});
