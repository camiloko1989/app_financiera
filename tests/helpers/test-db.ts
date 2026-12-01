import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { join } from 'path';

import type { AppDb } from '@/data/repositories';
import * as schema from '@/data/schema';

/** Base SQLite en memoria con todas las migraciones aplicadas, igual que en la app. */
export function createTestDb(): AppDb {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: join(__dirname, '../../src/data/migrations') });
  return db;
}
